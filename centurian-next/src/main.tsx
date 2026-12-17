/// <reference types="vite/client" />
import { Undo2 } from 'lucide-react'
import { ApplicationShell,useNavigation } from './ApplicationShell'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MeetingRoom } from './MeetingRoom'
import { Desk } from './Desk'
import { Inbox, TaskDrawer, WorkspaceView } from './Collaboration'
import { arrange, editTask, findTasks, id, inScope, departments, people, matches, reparent, workspaces, workspacesFor, type State, type Task } from './model'
import { load, save } from './storage'
import './style.css'

const reviewOnly=import.meta.env.MODE==='business-review'

function App() {
  const [storedState,setState]=useState(load)
  const [directory,setDirectory]=useState(storedState.directory)
  const state={...storedState,directory}
  async function createWorkspace(label:string){
    const existing=(directory?.workspaces||workspaces).find(item=>item.name.toLowerCase()===label.toLowerCase())
    if(existing)return existing.id
    const workspaceId=id()
    setDirectory(current=>({
      people:current?.people||people.map(name=>({id:name,name})),
      departments:current?.departments||departments,
      workspaces:[...(current?.workspaces||workspaces),{id:workspaceId,name:label,detail:''}]
    }))
    return workspaceId
  }
  const {route:{view},navigate:setView}=useNavigation()
  const [taskSection,setTaskSection]=useState<'Details'|'Discussion'>('Discussion')
  const [workspace,setWorkspace]=useState(workspaces[0].id)
  const [workspaceSection,setWorkspaceSection]=useState<'Work'|'Chat'|'Files'>()
  const [drawer,setDrawer]=useState('')
  const [mobile,setMobile]=useState(matchMedia('(max-width: 680px)').matches)
  const [alert,setAlert]=useState('')
  const [storageOk,setStorageOk]=useState(true)
  const [undo,setUndo]=useState<State[]>([])
  const drafts=useRef(new Map<string,string>())
  const [reviewFiles,setReviewFiles]=useState<Record<string,File[]>>({})
  useEffect(()=>setStorageOk(save({...storedState,directory})),[storedState,directory])
  useEffect(()=>{
    const media=matchMedia('(max-width: 680px)')
    const resize=()=>setMobile(media.matches)
    media.addEventListener('change',resize)
    return ()=>media.removeEventListener('change',resize)
  },[])
  function commit(next: State, message: string) {
    if(next!==state){setUndo(history=>[...history.slice(-19),state]);setState(next)}
    setAlert(message)
  }
  function revert(){
    const previous=undo.at(-1)
    if(!previous)return
    // Keep navigation/filter preferences changed after the action being undone.
    setState({...previous,completion:state.completion,filters:state.filters,scope:state.scope,focus:state.focus,folded:state.folded})
    setUndo(history=>history.slice(0,-1));setAlert('Last change undone.')
  }
  useEffect(()=>{
    const keys=(event: KeyboardEvent)=>{
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'&&
        !(event.target instanceof Element&&event.target.closest('input,textarea,[contenteditable]'))){
        event.preventDefault();revert()
      }
    }
    window.addEventListener('keydown',keys)
    return ()=>window.removeEventListener('keydown',keys)
  })
  function update(task: Task, values: Partial<Task>, text: string) {
    if(task.programme&&values.due!==undefined){setAlert('This deadline is controlled by the programme.');return}
    commit(editTask(state,task.id,values,values.owner?'assignment':'edit',text),text+'.')
  }
  function capture(pad: State['pads'][number], lines: string[], parent?: string) {
    const text=lines.map(line=>line.trim()).filter(Boolean)
    if(!text.length)return {remainder:''}
    const good=text.filter(line=>line.length<=300), failed=text.filter(line=>line.length>300)
    const master=parent?state.tasks[parent]:undefined
    const tasks=good.map(line=>({id:id(),text:line,owner:'Me',requester:'Me',
      workspace:master?.workspace??pad.workspace??(pad.mode==='automatic'&&pad.filter.workspace!=='standalone'?pad.filter.workspace:''),
      department:master?.department||(pad.mode==='automatic'&&pad.filter.department)||'General',due:'',done:false,priority:'Normal',
      parent:master?.id,discussion:[]} satisfies Task))
    if(!tasks.length){setAlert('Keep each action to 300 characters.');return {remainder:failed.join('\n')}}
    const next={...state,tasks:{...state.tasks,...Object.fromEntries(tasks.map(task=>[task.id,task]))},
      folded:master?state.folded.filter(key=>!key.endsWith(':'+master.id)):state.folded,
      pads:state.pads.map(item=>item.id===pad.id&&pad.mode==='manual'?{...item,references:[...item.references,...tasks.map(task=>task.id)]}:item)}
    const outside=tasks.find(task=>!inScope(task,state.scope)||!matches(next,task,state.filters)||(pad.mode==='automatic'&&!matches(next,task,pad.filter)))
    commit(next,tasks.length+' saved.'+(outside?' An action was saved outside these filters. Open it from the writing line.':'')+
      (failed.length?' '+failed.length+' line(s) still in the box.':''))
    return {remainder:failed.join('\n'),outside:outside?.id}
  }
  const selectTask=(task:string,section:'Details'|'Discussion')=>{setTaskSection(section);setDrawer(task)}
  const meetingActions={update,createWorkspace,open:(id:string)=>selectTask(id,'Details'),discuss:(id:string)=>selectTask(id,'Discussion'),
    nest:(task:string,parent?:string)=>{const result=reparent(state,task,parent);commit(result.state,result.message)}}
  const phrase=state.filters.search.trim().toLowerCase()
  const found=(text:string)=>phrase.length>1&&text.toLowerCase().includes(phrase)
  function openWorkspace(id:string,section:'Work'|'Chat'|'Files'){
    setWorkspace(id);setWorkspaceSection(section);setView('Workspaces');setDrawer('')
    setState({...state,filters:{...state.filters,search:''}})
  }
  const searchResults=[
    ...findTasks(state,state.filters.search).map(task=>({id:task.id,label:task.text,open:()=>selectTask(task.id,'Details')})),
    ...workspacesFor(directory).filter(item=>found(item.name+' '+item.detail)).map(item=>({
      id:'space:'+item.id,label:'Workspace · '+item.name,open:()=>openWorkspace(item.id,'Work')})),
    ...Object.entries(state.chats).flatMap(([space,messages])=>messages.filter(message=>found(message.text)).map(message=>({
      id:'chat:'+message.id,label:'Message · '+message.text.slice(0,105),open:()=>openWorkspace(space,'Chat')}))),
    ...Object.values(state.tasks).flatMap(task=>task.discussion.filter(message=>found(message.text)).map(message=>({
      id:'thread:'+message.id,label:'Task discussion · '+message.text.slice(0,105),open:()=>selectTask(task.id,'Discussion')}))),
    ...Object.entries(reviewFiles).flatMap(([key,files])=>files.filter(file=>found(file.name)).map((file,index)=>({
      id:key+':file:'+index,label:'File · '+file.name,open:()=>key.startsWith('task:')?selectTask(key.slice(5),'Discussion'):openWorkspace(key,'Files')})))
  ].slice(0,30)
  const selected=state.tasks[drawer]
  const unread=state.events.filter(event=>!event.read&&event.kind!=='edit').length
  return <ApplicationShell view={view} navigate={setView} identity="Me" search={state.filters.search}
    setSearch={value=>setState({...state,filters:{...state.filters,search:value}})}
    searchResults={searchResults} unread={unread}
    modeLabel={reviewOnly?'Business review · Synthetic data · This browser only':undefined}
    status={storageOk?(alert||'Synthetic preview'):'Browser storage is unavailable. Changes will reset on reload.'}
    controls={undo.length>0&&<button type="button" className="quiet" onClick={revert}><Undo2 size={14} aria-hidden="true"/>Undo</button>}>
    <div className={'application-body'+(selected&&(view!=='My Work')?' panel-open':'')}>
    <div className="application-content">
      <div className="team-meeting" hidden={view!=='Meetings'}><MeetingRoom state={state} actions={meetingActions} storageKey="offline"
        capture={(text,workspace,parent)=>capture({id:'meeting:'+workspace,mode:'automatic',workspace,filter:state.filters} as State['pads'][number],[text],parent).remainder}/></div>
      <div hidden={view!=='My Work'} className="desk-view">
<Desk state={state} mobile={mobile} setState={setState} commit={commit} capture={capture} message={setAlert}
          actions={{update,createWorkspace,open:id=>selectTask(id,'Discussion'),nest:(task,parent)=>{const result=reparent(state,task,parent);commit(result.state,result.message)},
            arrange:(task,source,target,mode)=>{const result=arrange(state,task,source,target,mode);commit(result.state,result.message)},
            remove:(task,pad)=>commit({...state,pads:state.pads.map(item=>item.id===pad?
              {...item,references:item.references.filter(key=>key!==task)}:item)},'Reference removed. Action retained.'),
            fold:(task,pad)=>{const key=pad+':'+task;setState({...state,folded:state.folded.includes(key)?
              state.folded.filter(item=>item!==key):[...state.folded,key]})}}}/>
      </div>
      <div className="workspace-view" hidden={view!=='Workspaces'}><WorkspaceView taskOpen={Boolean(selected)} state={state} workspace={workspace} initialTab={workspaceSection} setWorkspace={id=>{setWorkspaceSection(undefined);setWorkspace(id)}} open={id=>selectTask(id,'Discussion')} commit={commit} drafts={drafts.current}
        actions={meetingActions} onCapture={(text,parent)=>capture({id:'workspace:'+workspace,mode:'automatic',workspace,
          filter:state.filters} as State['pads'][number],text.split(/\r?\n/),parent)}
        reviewFiles={reviewOnly?reviewFiles[workspace]||[]:undefined}
        onReviewFiles={items=>setReviewFiles(current=>({...current,[workspace]:items}))}/></div>
      <div className="inbox-view" hidden={view!=='Inbox'}><Inbox state={state} open={setDrawer} commit={commit}/></div>
    </div>
    {selected&&<TaskDrawer key={selected.id+taskSection} task={selected} initialSection={taskSection} rail={view!=='My Work'} state={state} open={setDrawer} commit={commit}
      close={()=>setDrawer('')} workspace={id=>{setWorkspace(id);setView('Workspaces');setDrawer('')}} drafts={drafts.current} reviewFiles={reviewOnly?reviewFiles['task:'+selected.id]||[]:undefined}
      onReviewFiles={items=>setReviewFiles(current=>({...current,['task:'+selected.id]:items}))}/>}
    </div>
  </ApplicationShell>
}
const root=createRoot(document.getElementById('root')!)
if(reviewOnly){
  root.render(<App/>)
}else{
  const mode=new URLSearchParams(location.search).get('mode')
  const fallback=import.meta.env.MODE==='register-recovery'
  const live=fallback||import.meta.env.MODE==='calm-lake'
  const isStaging=mode==='staging'||mode==='desk-staging'||mode==='register-audit'
  if(live||isStaging){
    const Staging=lazy(()=>import('./Staging'))
    root.render(<Suspense fallback={<p>Opening Centurian…</p>}><Staging live={live} desk={!fallback&&(live||mode!=='register-audit')}/></Suspense>)
  }else root.render(<App/>)
}
