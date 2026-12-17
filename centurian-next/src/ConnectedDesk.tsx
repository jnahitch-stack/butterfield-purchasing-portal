import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ConnectedDiscussion, ConnectedInbox, ConnectedTaskHistory, ConnectedWorkspaces } from './ConnectedCollaboration'
import { ApplicationShell,useNavigation,type View } from './ApplicationShell'
import { Administration } from './Administration'
import { Accountability } from './Accountability'
import { useConnectedSearch } from './connectedSearch'
import { Desk } from './Desk'
import { Approvals,Overview } from './PadReview'
import { NotebookSharing } from './NotebookSharing'
import { MeetingRoom } from './MeetingRoom'
import { arrange, defaultCompletion, emptyFilter, findTasks, id, type Pad, type State, type Task } from './model'
import { attachRegisteredTask, captureRegisteredTask, captureSpaceTask, updateRegisteredTask } from './taskGateway'
import type { Register } from './stagingService'

const standardPad:Pad={id:'tasks',name:'My Notebook',mode:'automatic',references:[],filter:emptyFilter(),
  desktop:{x:28,y:26,w:505,h:570},z:1,collapsed:false,colour:'sky'}

function layoutKey(project:string,email:string){return 'centurian-next-stage-layout:'+project+':'+email}
function readLayout(key:string):Pad[]{
  try{
    const value:unknown=JSON.parse(localStorage.getItem(key)||'null')
    if(Array.isArray(value)&&value.every(pad=>pad&&typeof pad.id==='string'&&pad.desktop&&Array.isArray(pad.references)))return value.map((pad:Pad)=>{
      const previous=pad.filter.department.toLowerCase()
      return ['estimating','procurement','purchasing'].includes(previous)?{...pad,filter:{...pad.filter,department:'Commercial'}}:pad
    })
  }catch{/* The task register does not depend on browser layout data. */}
  return [standardPad]
}

export default function ConnectedDesk({db,origin,register,reload,notice,status,refresh,logout,busy}:{db:SupabaseClient;origin:string;register:Register;
  reload:()=>Promise<void>;notice:(message:string)=>void;status:string;refresh:()=>void;logout:()=>void;busy:boolean}){
  const key=layoutKey(origin,register.email)
  const [pads,setPads]=useState(()=>readLayout(key))
  const [referenceUndo,setReferenceUndo]=useState<{before:Pad[];after:Pad[]}[]>([])
  const [completion,setCompletion]=useState(()=>{
    try{
      const value=JSON.parse(localStorage.getItem(key+':completion')||'null')
      if(value&&Number.isInteger(value.hours)&&value.hours>=1&&value.hours<=720&&typeof value.show==='boolean')return value as typeof defaultCompletion
    }catch{/* Use the provisional defaults when local preferences cannot be read. */}
    return defaultCompletion
  })
  useEffect(()=>{try{localStorage.setItem(key+':completion',JSON.stringify(completion))}catch{/* Personal view settings only. */}},[key,completion])
  const [canCreate,setCanCreate]=useState(false)
  const [admin,setAdmin]=useState(false)
  useEffect(()=>{
    let active=true
    void db.rpc('task_admin',{}, {get:true}).then(({data})=>{if(active)setAdmin(data===true)})
    return ()=>{active=false}
  },[db,register])
  const workspaceTokens=useRef(new Map<string,string>())
  useEffect(()=>{
    let active=true
    void db.from('beta_settings').select('creation_enabled').maybeSingle().then(({data})=>{
      if(active)setCanCreate(data?.creation_enabled===true)
    })
    return ()=>{active=false}
  },[db])
  async function createWorkspace(label:string){
    const key=label.toLowerCase()
    const submission=workspaceTokens.current.get(key)||id()
    workspaceTokens.current.set(key,submission)
    const {data,error}=await db.rpc('create_notebook_workspace',{p_id:submission,p_name:label})
    if(error||typeof data!=='string')throw new Error(error?.message||'Could not confirm workspace creation.')
    workspaceTokens.current.delete(key)
    await refreshAfterWrite()
    return data as string
  }
  const [draft,setDraft]=useState<Pad>()
  const [scope,setScope]=useState<State['scope']>('My Work')
  const [filters,setFilters]=useState(emptyFilter)
  const matches=useConnectedSearch(db,filters.search)
  const [focus,setFocus]=useState<string>()
  const [folded,setFolded]=useState<string[]>([])
  const {route,navigate}=useNavigation()
  const [visitedTasks,setVisitedTasks]=useState<string[]>([])
  const [counts,setCounts]=useState<Record<string,{messages:number;files:number}>>({})
  const [unreadTasks,setUnreadTasks]=useState<string[]>([])
  const [unreadSpaces,setUnreadSpaces]=useState<string[]>([])
  const [readingRevision,setReadingRevision]=useState(0)
  function activityChanged(){setReadingRevision(value=>value+1)}
  useEffect(()=>{
    let active=true
    const update=()=>void Promise.all([db.rpc('unread_task_discussions'),db.rpc('centurian_unread_spaces'),db.rpc('task_discussion_summary')])
      .then(([tasks,spaces,summary])=>{
        if(!active)return
        setCounts(Object.fromEntries((summary.data||[]).map((row:{task_id:string;messages:number;files:number})=>[row.task_id,row])))
        setUnreadTasks(tasks.data?.map((row:{task_id:string})=>row.task_id)||[])
        setUnreadSpaces(spaces.data?.map((row:{space_id:string})=>row.space_id)||[])
      })
    update()
    const timer=window.setInterval(update,30000)
    return ()=>{active=false;window.clearInterval(timer)}
  },[db,readingRevision])
  const [unread,setUnread]=useState(0)
  const [requestsUnread,setRequestsUnread]=useState(0)
  const [panel,setPanel]=useState<'details'|'discussion'|'files'>('discussion')
  function showTask(task:string,section:'details'|'discussion'|'files'){
    setPanel(section)
    openTask(task)
  }
  const [historyTask,setHistoryTask]=useState('')
  useEffect(()=>{
    if(route.task)setVisitedTasks(current=>current.includes(route.task)?current:[...current,route.task])
  },[route.task])
  function view(view:View){navigate(view,{space:route.space})}
  function openTask(task:string){navigate(route.view,{task,space:route.space,message:route.message})}
  function openMessage(space:string,message:string){navigate('Workspaces',{space,message})}
  const [mobile,setMobile]=useState(matchMedia('(max-width: 680px)').matches)
  const write=useRef(false)
  const retry=useRef(new Map<string,{id:string;line:string}[]>())
  useEffect(()=>{
    const media=matchMedia('(max-width: 680px)')
    const changed=()=>setMobile(media.matches)
    media.addEventListener('change',changed)
    return ()=>media.removeEventListener('change',changed)
  },[])
  useEffect(()=>{
    try{localStorage.setItem(key,JSON.stringify(pads))}catch{/* Task writes are independent of layout persistence. */}
  },[key,pads])
  const books=new Map(register.notebooks.map(book=>[book.id,book]))
  const locked=new Set(register.tasks.filter(t=>t.notebook_private||books.get(t.collaborative_notepad||'')?.confidential).map(t=>t.id))
  const children=new Map<string,string[]>()
  for(const t of register.tasks)if(t.parent_id)children.set(t.parent_id,[...(children.get(t.parent_id)||[]),t.id])
  for(const parent of locked)for(const child of children.get(parent)||[])locked.add(child)
  const legacyWorkspaces=new Map(register.tasks.filter(row=>!row.collaborative_notepad&&!row.project_id&&row.project.trim())
    .map(row=>['legacy:'+row.project,{id:'legacy:'+row.project,name:row.projectLabel,detail:'Existing job'}]))
  const projectForCapture=(workspace:string)=>register.projects.some(project=>project.id===workspace)?workspace:null
  const tasks=Object.fromEntries(register.tasks.map(row=>[row.id,{
    id:row.id,locked:locked.has(row.id),text:row.description,owner:row.owner?.toLowerCase()===register.email?'Me':row.owner?.toLowerCase()||
      (row.personnel_id?'person:'+row.personnel_id:'Unallocated'),
    requester:row.created_by.toLowerCase()===register.email?'Me':row.created_by,department:row.department,
    workspace:row.project_id||(!row.collaborative_notepad&&row.project.trim()?'legacy:'+row.project:''),due:row.due||'',done:row.status==='Complete',completedAt:row.completed_at||undefined,rawStatus:row.status,
    priority:(['Normal','Low','High','Urgent'] as const).find(value=>value===row.priority)||'Normal',
    parent:row.parent_id||undefined,programme:row.follows_programme,discussion:[],unreadDiscussion:unreadTasks.includes(row.id),messageCount:counts[row.id]?.messages,fileCount:counts[row.id]?.files
  } satisfies Task]))
  const directory={people:[{id:'Me',name:'Me'},{id:'Unallocated',name:'Unallocated'},...register.people],
    workspaces:[...register.projects,...legacyWorkspaces.values()],departments:register.departments}

  const connectedPads=pads.filter(pad=>!pad.collaborative||books.has(pad.id)).slice()
  for(const book of register.notebooks){
    const index=connectedPads.findIndex(pad=>pad.id===book.id)
    const pad=connectedPads[index]||{...standardPad,id:book.id,desktop:{...standardPad.desktop,y:26+24*connectedPads.length},references:[]}
    const references=[...new Set([...pad.references,...register.tasks.filter(row=>row.collaborative_notepad===book.id).map(row=>row.id)])]
    const connected:Pad={...pad,name:book.name,mode:'manual',collaborative:true,workspace:undefined,references}
    if(index<0)connectedPads.push(connected)
    else connectedPads[index]=connected
  }
  const state:State={tasks,directory,pads:connectedPads,scope,filters,focus,folded,completion,events:[],chats:{}}
  function storeLayout(next:State){setPads(next.pads);setScope(next.scope);setFilters(next.filters);setFocus(next.focus);setFolded(next.folded);setCompletion(next.completion||defaultCompletion)}
  function editReferences(next:State){
    if(next.pads===pads)return
    setReferenceUndo(history=>[...history.slice(-19),{before:pads,after:next.pads}])
    storeLayout(next)
  }
  function undoReferences(){
    const step=referenceUndo.at(-1)
    if(!step||step.after!==pads)return
    setPads(step.before)
    setReferenceUndo(history=>history.slice(0,-1))
    notice('Personal notebook change undone. Shared task records were not changed.')
  }
  const canonical=register.tasks.find(row=>row.id===route.task)
  async function refreshAfterWrite(){
    try{await reload();return true}catch{notice('Saved in Supabase. Refresh the task register to see the change.');return false}
  }
  async function nest(taskId:string,parent?:string,promotePad?:string){
    if(write.current){notice('Another change is being saved. Please retry.');return}
    const row=register.tasks.find(task=>task.id===taskId)
    if(!row||row.parent_id===(parent||null))return
    write.current=true
    try{
      if(row.collaborative_notepad){
        const {error}=await db.rpc('write_notepad_task',{p_id:row.id,p_version:row.updated_at,p_changes:{parent_id:parent||null}})
        if(error)throw new Error(error.message)
      }else await updateRegisteredTask(db,row,{parent_id:parent||null})
      if(promotePad)setPads(current=>current.map(pad=>pad.id===promotePad&&pad.mode==='manual'?
        {...pad,references:[...new Set([...pad.references,taskId])]}:pad))
      if(await refreshAfterWrite())notice(parent?'Task moved under its new master.':'Task detached from its master.')
    }catch(error){notice(error instanceof Error?error.message:'Could not change the task hierarchy.')}
    finally{write.current=false}
  }
  async function update(task:Task,values:Partial<Task>){
    if(write.current){notice('Another change is being saved. Please retry.');return}
    const row=register.tasks.find(row=>row.id===task.id)
    if(!row)return
    if(row.status==='Cancelled'){notice('Cancelled tasks are read-only.');return}
    write.current=true
    try{
      if(row.collaborative_notepad){
        if(values.workspace!==undefined||values.department!==undefined)throw new Error('This action belongs to its notepad.')
        const owner=values.owner==='Me'?register.email:values.owner==='Unallocated'?null:values.owner
        const {error}=await db.rpc('write_notepad_task',{p_id:row.id,p_version:row.updated_at,p_changes:{
          ...(values.text!==undefined?{description:values.text}:{}),
          ...(values.done!==undefined?{status:values.done?'Complete':'To do'}:{}),
          ...(values.due!==undefined?{due:values.due||null}:{}),
          ...(values.priority!==undefined?{priority:values.priority}:{}),
          ...(owner!==undefined?{owner}:{})
        }})
        if(error)throw new Error(error.message)
      }else if(values.workspace!==undefined){
        if(!values.workspace||values.workspace.startsWith('legacy:'))throw new Error('Choose a linked project to allocate this task.')
        await attachRegisteredTask(db,row,values.workspace)
      }else{
        const owner=values.owner==='Me'?register.email:values.owner==='Unallocated'?null:values.owner
        const personnel=owner?.startsWith('person:')?owner.slice(7):null
        if(personnel&&!register.people.some(person=>person.id===owner))throw new Error('Choose a person from the register.')
        await updateRegisteredTask(db,row,{
          ...(values.text!==undefined?{description:values.text}:{}),
          ...(values.done!==undefined?{status:values.done?'Complete':'To do'}:{}),
          ...(values.due!==undefined?{due:values.due||null}:{}),
          ...(values.priority!==undefined?{priority:values.priority}:{}),
          ...(values.department!==undefined?{department:values.department}:{}),
          ...(owner!==undefined?{owner:personnel?null:owner,personnel_id:personnel}:{})
        })
      }
      if(await refreshAfterWrite())notice('Task saved.')
    }catch(error){notice(error instanceof Error?error.message:'Could not save the task.')}
    finally{write.current=false}
  }
  async function capture(pad:Pad,lines:string[],parent?:string,spaceTask?:{space:string;message?:string},privateTask=false){
    const text=lines.map(line=>line.trim()).filter(Boolean)
    if(!text.length)return {remainder:''}
    if(write.current){notice('Another change is being saved. Please retry.');return {remainder:text.join('\n')}}
    const department=tasks[parent||'']?.department||pad.filter.department||
      (register.departments.includes('General')?'General':register.departments[0])
    if(!department){notice('An active department is required.');return {remainder:text.join('\n')}}
    const binding=pad.workspace
    if(!parent&&binding&&!projectForCapture(binding)){
      notice('This notebook workspace is unavailable. Choose an accessible workspace before capturing.')
      return {remainder:text.join('\n')}
    }
    const batch=pad.id+':'+(parent||'')+':'+(spaceTask?.message||'')
    const previous=retry.current.get(batch)||[]
    const failed:{id:string;line:string}[]=[]
    const saved:string[]=[]
    let reason=''
    write.current=true
    try{
      for(const [index,line] of text.entries()){
        const token=previous[index]?.line===line?previous[index].id:id()
        try{
          if(spaceTask){
            saved.push(await captureSpaceTask(db,{submission:token,space:spaceTask.space,message:spaceTask.message,
              description:line,department,parent}))
            continue
          }
          const book=tasks[parent||'']?register.tasks.find(row=>row.id===parent)?.collaborative_notepad:books.get(pad.id)?.id
          if(book){
            const {error}=await db.rpc('write_notepad_task',{p_id:token,p_book:book,p_parent:parent||null,
              p_department:department,p_description:line,p_private:privateTask})
            if(error)throw new Error(error.message)
          }else await captureRegisteredTask(db,{id:token,description:line,owner:register.email,department,
            parent,project:projectForCapture(binding||(pad.mode==='automatic'?pad.filter.workspace:''))})
          saved.push(token)
        }catch(error){reason=error instanceof Error?error.message:'Capture failed.';failed.push({id:token,line})}
      }
      retry.current.set(batch,failed)
      if(saved.length&&pad.mode==='manual'){
        setPads(current=>current.map(item=>item.id===pad.id?{...item,references:[...new Set([...item.references,...saved])]}:item))
      }
      const refreshed=saved.length?await refreshAfterWrite():true
      if(refreshed)notice(saved.length+' saved.'+(failed.length?' '+failed.length+' remaining. '+reason:''))
      return {remainder:failed.map(entry=>entry.line).join('\n')}
    }finally{write.current=false}
  }
  const taskActions={update,nest,open:(id:string)=>showTask(id,'details'),
    discuss:(id:string)=>showTask(id,'discussion'),createWorkspace:canCreate?createWorkspace:undefined}
  function sharing(pad:Pad,creating=false){
    const book=books.get(pad.id)
    return <NotebookSharing key={pad.id+':'+book?.revision} pad={pad} book={book} register={register} creating={creating} cancel={()=>setDraft(undefined)}
      save={async settings=>{
        const {data,error}=await db.rpc('save_pad',{p_id:pad.id,p_name:settings.name,p_shared:settings.shared,
          p_departments:settings.departments,p_colleagues:settings.colleagues,p_adopt:settings.adopt,
          p_business:settings.business,p_confidential:settings.confidential,p_revision:book?.revision??-1,p_confirm:true})
        if(error)throw new Error(error.message)
        if(data==='pending'){notice('Owner approval recorded. An administrator must convert within 24 hours. Save current settings to cancel.');return}
        setPads(current=>(creating?[...current,pad]:current).map(item=>item.id===pad.id?{...item,collaborative:true}:item))
        if(creating){setDraft(undefined);setFocus(undefined);setFilters(emptyFilter());setScope('My Work')}
        await refreshAfterWrite()
      }}/>
  }
  return <ApplicationShell admin={admin} view={route.view} navigate={view} identity={register.email} search={filters.search}
    setSearch={search=>setFilters(current=>({...current,search}))}
    searchResults={[
      ...findTasks(state,filters.search).map(task=>({id:task.id,label:task.text,open:()=>showTask(task.id,'details')})),
      ...matches.filter(match=>!match.task||tasks[match.task]).map(match=>({id:match.key,label:match.label,open:()=>{
        if(match.task)setPanel(match.file?'files':'discussion')
        navigate(match.space?'Workspaces':route.view,{space:match.space||route.space,task:match.task,message:match.message,file:match.file})
        setFilters(current=>({...current,search:''}))
      }}))
    ]} unread={unread+requestsUnread} status={status?<span role="alert">{status}</span>:'Connected'}
    controls={<div className="button-pair"><button type="button" disabled={busy} onClick={refresh}>Refresh tasks</button><button type="button" onClick={logout}>Sign out</button>
      {referenceUndo.at(-1)?.after===pads&&<button type="button" onClick={undoReferences}>Undo notebook change</button>}</div>}>
    <div className={'application-body'+(canonical&&(route.view!=='My Work')?' panel-open':'')}>
    <div className="application-content">
    {route.view==='Admin'&&(admin?<><Approvals db={db} reload={reload}/><Administration db={db} email={register.email} reload={reload}/></>:
      <p role="status">Administrator access required.</p>)}
    <div className="workspace-view" hidden={route.view!=='Workspaces'}>
      <ConnectedWorkspaces db={db} email={register.email} selected={route.space} messageId={route.task?undefined:route.message} fileName={route.task?undefined:route.file}
        taskOpen={Boolean(canonical)} openThread={(task,message)=>{setPanel('discussion');navigate('Workspaces',{task,message,space:route.space})}}
        choose={id=>navigate('Workspaces',{space:id})} state={state} taskActions={taskActions} unread={unreadSpaces.includes(route.space)} activityChanged={activityChanged} capture={capture} reload={reload}/>
    </div>
    <div className="inbox-view" hidden={route.view!=='Inbox'}>
      <ConnectedInbox db={db} email={register.email} state={state}
        review={<Accountability db={db} email={register.email} openTask={id=>showTask(id,'details')} onUnread={setRequestsUnread}/>} taskLabels={new Map(register.tasks.map(row=>[row.id,row.description]))}
        openTask={(task,message)=>{setPanel('discussion');navigate(route.view,{task,space:route.space,message})}} openMessage={openMessage} onUnread={setUnread} readingRevision={readingRevision}/>

    </div>
    <div className="team-meeting" hidden={route.view!=='Meetings'}><MeetingRoom db={db} state={{...state,tasks:Object.fromEntries(Object.entries(tasks).filter(([key])=>!locked.has(key)))}} actions={taskActions} storageKey={key}
      capture={async(text,workspace,parent)=>(await capture({id:'meeting:'+workspace,mode:'automatic',workspace,filter:emptyFilter()} as Pad,[text],parent)).remainder}/></div>
    <div hidden={route.view!=='My Work'} className="desk-view">
<Overview state={state} change={storeLayout}/>
    {draft&&sharing(draft,true)}
    <Desk startPad={setDraft} state={state} mobile={mobile} setState={storeLayout} commit={(next,text)=>{editReferences(next);notice(text)}}
      capture={(pad,lines,parent,privateTask)=>capture(pad,lines,parent,undefined,privateTask)} message={notice} sharing={pad=>pad.mode==='manual'&&sharing(pad)} actions={{
        update,open:task=>showTask(task,'discussion'),nest,createWorkspace:canCreate?createWorkspace:undefined,
        arrange:(task,source,target,mode)=>{
          if(target.parent||target.promote){
            if(mode==='link'){notice('Use Move to change the shared hierarchy.');return}
            void nest(task,target.parent,target.promote?target.pad:undefined);return
          }
          const result=arrange(state,task,source,target,mode);editReferences(result.state);notice(result.message)
        },
        remove:(task,pad)=>editReferences({...state,pads:connectedPads.map(item=>item.id===pad?{...item,references:item.references.filter(ref=>ref!==task)}:item)}),
        fold:(task,pad)=>{const fold=pad+':'+task;setFolded(current=>current.includes(fold)?current.filter(item=>item!==fold):[...current,fold])}
      }}/>
    </div></div>
    {route.task&&!canonical&&<p role="status">This task is unavailable or you do not have access.</p>}
    {register.tasks.filter(row=>row.id===route.task||visitedTasks.includes(row.id)).map(task=>
      <aside key={task.id} hidden={task.id!==route.task} className={'drawer'+(route.view!=='My Work'?' detail-rail':'')} aria-label="Task details">
      <header><span className="eyebrow">{task.projectLabel}</span>
        <button type="button" onClick={()=>navigate(route.view,{space:route.space,message:route.message})}>Close task details</button>
      </header>
      <h2>{task.description}</h2><p>{task.projectLabel} · {task.ownerLabel}</p>
      <p>{task.status} · {task.priority}{task.due?' · '+task.due:''}</p>
      <div className="tabs" aria-label="Task panel sections">
        <button type="button" aria-pressed={panel==='details'} onClick={()=>setPanel('details')}>Details</button>
        <button type="button" aria-pressed={panel==='discussion'} onClick={()=>setPanel('discussion')}>Discussion</button>
        <button type="button" aria-pressed={panel==='files'} onClick={()=>setPanel('files')}>Files</button>
      </div>
      {panel==='details'&&<>
        <p>Task ID: {task.id}</p>
        {task.collaborative_notepad&&<p>{task.notebook_private?'Private task':'Notepad task'}
          {task.created_by===register.email&&<> <button type="button" onClick={async()=>{
            if(task.notebook_private&&!confirm('Make this task, discussion and files visible to the notebook audience?'))return
            const {error}=await db.rpc('write_notepad_task',{p_id:task.id,p_version:task.updated_at,p_changes:{private:!task.notebook_private}})
            if(error)notice(error.message)
            else await refreshAfterWrite()
          }}>{task.notebook_private?'Use notepad visibility':'Make task private'}</button></>}
        </p>}
        {task.parent_id&&tasks[task.parent_id]&&<p>Master <button type="button" onClick={()=>showTask(task.parent_id!,'details')}>{tasks[task.parent_id].text}</button></p>}
        {Object.values(tasks).some(child=>child.parent===task.id)&&<section aria-label="Child actions"><h3>Child actions</h3>
          <ul>{Object.values(tasks).filter(child=>child.parent===task.id).map(child=><li key={child.id}>
            <button type="button" onClick={()=>showTask(child.id,'details')}>{child.text}</button>
          </li>)}</ul>
        </section>}
      </>}
      <details onToggle={event=>{if(event.currentTarget.open)setHistoryTask(task.id)}}>
        <summary>Task history</summary>
        {historyTask===task.id&&task.id===route.task&&<ConnectedTaskHistory db={db} task={task.id}/>}
      </details>
      {panel==='details'&&task.id===route.task&&<Accountability db={db} email={register.email} task={task.id}/>}
      <div hidden={panel==='details'}><ConnectedDiscussion section={panel==='files'?'Files':'Chat'} key={task.id} db={db} email={register.email} kind="task" target={task.id} visible={task.id===route.task} activityChanged={activityChanged} messageId={task.id===route.task?route.message:undefined} fileName={task.id===route.task?route.file:undefined}/></div>
    </aside>)}
    </div>
  </ApplicationShell>
}
