import { useEffect,useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { CalendarDays } from 'lucide-react'
import { ManagementWork,type ManagementActions } from './ManagementWork'
import { id,today,workspacesFor,type State } from './model'

type Meeting={id:string;date:string;title:string;workspace:string;agenda:string;discussion:string;aob:string;tasks:string[]}
const blank=(workspace='',tasks:string[]=[]):Meeting=>({id:id(),date:today(),title:'',workspace,agenda:'',discussion:'',aob:'',tasks})

export function MeetingRoom({state,actions,storageKey,capture,db}:{state:State;actions:ManagementActions;storageKey:string;db?:SupabaseClient;capture?:(text:string,workspace:string,parent?:string)=>Promise<string>|string}){
  const key='centurian-meetings:'+storageKey
  const [history,setHistory]=useState<Meeting[]>(()=>{
    try{const saved=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(saved)?saved:[]}catch{return []}
  })
  const [draft,setDraft]=useState(()=>blank())
  const [task,setTask]=useState('')
  const [saved,setSaved]=useState('')
  const [shared,setShared]=useState<Meeting[]>([])
  const [busy,setBusy]=useState(false)
  const [revision,setRevision]=useState(0)
  const availableWorkspaces=workspacesFor(state.directory).filter(item=>!item.id.startsWith('legacy:'))
  const workspace=draft.workspace
  const authorized=!workspace||availableWorkspaces.some(item=>item.id===workspace)
  useEffect(()=>{
    if(!authorized){setDraft(blank());setShared([]);setTask('');setSaved('Workspace access is no longer available.')}
  },[authorized])
  useEffect(()=>{
    if(!db||!workspace||!authorized)return
    let active=true
    void db.from('centurian_workspace_meetings').select('id,workspace,date,title,agenda,discussion,aob,centurian_workspace_meeting_actions(task_id)')
      .eq('workspace',workspace).order('date',{ascending:false}).limit(100).then(({data,error})=>{
      if(!active)return
      if(error)setSaved('Could not load workspace meeting history.')
      setShared((data||[]).map(({centurian_workspace_meeting_actions:links,...row})=>({...row,tasks:links.map(link=>link.task_id)})))
    })
    return ()=>{active=false}
  },[db,workspace,revision,authorized])
  async function save(){
    if(busy)return
    if(!db||!workspace){
      setHistory(current=>[draft,...current.filter(item=>item.id!==draft.id)]);setSaved('Meeting saved in this browser.');return
    }
    setBusy(true)
    try{
      const result=await db.rpc('save_workspace_meeting',{p_id:draft.id,p_workspace:workspace,p_date:draft.date,p_title:draft.title,
        p_agenda:draft.agenda,p_discussion:draft.discussion,p_aob:draft.aob,p_tasks:draft.tasks.filter(id=>state.tasks[id]?.workspace===workspace)})
      if(result.error)setSaved(result.error.message)
      else{setSaved('Meeting saved to this workspace.');setRevision(value=>value+1)}
    }finally{setBusy(false)}
  }
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(history))}catch{/* The editor remains available without browser storage. */}},[history,key])
  function change(values:Partial<Meeting>){
    setSaved('');setDraft(current=>({...current,...values}))
  }
  const relevant=Object.values(state.tasks).filter(task=>!draft.workspace||task.workspace===draft.workspace)
  return <section className="meeting-room" aria-label="Meetings">
    <header className="section-heading"><CalendarDays aria-hidden="true"/><div><h1>Meetings</h1><p>Review actions and keep a dated meeting record.</p></div></header>
    <div className="meeting-layout">
      <div>
        <div className="meeting-context">
          <label>Meeting workspace<select value={draft.workspace} onChange={event=>{setDraft(blank(event.target.value));setSaved('');setShared([]);setTask('')}}>
            <option value="">People across projects</option>{availableWorkspaces.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label>Meeting date<input type="date" value={draft.date} onChange={event=>change({date:event.target.value})}/></label>
        </div>
        <ManagementWork state={state} actions={actions} key={draft.workspace} workspace={draft.workspace||undefined} saveAction={capture?(text,parent)=>capture(text,draft.workspace,parent):undefined}/>
      </div>
      <div className="meeting-paper">
        <h2>Meeting notes</h2><p>{db&&workspace?'Shared with authorized workspace members':'Personal notes · this browser'}</p>
        <label>Topic<input value={draft.title} onChange={event=>change({title:event.target.value})} placeholder="What are we reviewing?"/></label>
        <label>Agenda<textarea value={draft.agenda} onChange={event=>change({agenda:event.target.value})}/></label>
        <label>Discussion<textarea value={draft.discussion} onChange={event=>change({discussion:event.target.value})}/></label>
        <label>Any other business<textarea value={draft.aob} onChange={event=>change({aob:event.target.value})}/></label>
        <label>Link existing action<select value={task} onChange={event=>setTask(event.target.value)}>
          <option value="">Choose an action</option>{relevant.map(item=><option key={item.id} value={item.id}>{item.text}</option>)}
        </select></label>
        <button type="button" disabled={!task} onClick={()=>{change({tasks:[...new Set([...draft.tasks,task])]});setTask('')}}>Link action</button>
        <ul>{draft.tasks.filter(id=>state.tasks[id]).map(id=><li key={id}><button onClick={()=>actions.open(id)}>{state.tasks[id].text}</button></li>)}</ul>
        <div className="button-pair">
          <button type="button" className="primary" disabled={busy||!draft.title.trim()||!draft.date} onClick={()=>void save()}>Save meeting</button>
          <button type="button" onClick={()=>{setDraft(blank(draft.workspace));setSaved('')}}>New meeting</button>
          <button type="button" disabled={!draft.tasks.length} onClick={()=>{
            setDraft(blank(draft.workspace,draft.tasks.filter(id=>state.tasks[id]&&!state.tasks[id].done)));setSaved('')
          }}>Carry open actions forward</button>
        </div>
        {saved&&<p role="status">{saved}</p>}
        <h3>Meeting history</h3>
        <ul>{(db&&workspace?shared.filter(item=>item.workspace===workspace):history.filter(item=>item.workspace===workspace)).map(item=><li key={item.id}><button type="button" onClick={()=>{setDraft(item);setSaved('')}}>
          {item.date} · {item.title}
        </button></li>)}</ul>
      </div>
    </div>
  </section>
}
