/// <reference types="vite/client" />
import { Bell, BookOpen, BriefcaseBusiness, Inbox as InboxIcon, Search, Undo2 } from 'lucide-react'
import { Avatar } from './Design'
import { Suspense, lazy, createElement, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Desk } from './Desk'
import { Inbox, TaskDrawer, WorkspaceView } from './Collaboration'
import { arrange, editTask, id, inScope, matches, reparent, workspaces, type State, type Task } from './model'
import { load, save } from './storage'
import './style.css'

type View = 'My Work' | 'Workspaces' | 'Inbox'
const viewIcons = {'My Work':BookOpen,Workspaces:BriefcaseBusiness,Inbox:InboxIcon}

function App() {
  const [state,setState]=useState(load)
  const [view,setView]=useState<View>('My Work')
  const [workspace,setWorkspace]=useState(workspaces[0].id)
  const [drawer,setDrawer]=useState('')
  const [mobile,setMobile]=useState(matchMedia('(max-width: 680px)').matches)
  const [alert,setAlert]=useState('')
  const [storageOk,setStorageOk]=useState(true)
  const [undo,setUndo]=useState<State>()
  const drafts=useRef(new Map<string,string>())
  useEffect(()=>setStorageOk(save(state)),[state])
  useEffect(()=>{
    const media=matchMedia('(max-width: 680px)')
    const resize=()=>setMobile(media.matches)
    media.addEventListener('change',resize)
    return ()=>media.removeEventListener('change',resize)
  },[])
  function commit(next: State, message: string) {
    if(next!==state){setUndo(state);setState(next)}
    setAlert(message)
  }
  function revert(){
    if(!undo)return
    // Keep navigation/filter preferences changed after the action being undone.
    setState({...undo,filters:state.filters,scope:state.scope,focus:state.focus,folded:state.folded})
    setUndo(undefined);setAlert('Last change undone.')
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
      workspace:master?.workspace??(pad.mode==='automatic'&&pad.filter.workspace!=='standalone'?pad.filter.workspace:''),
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
  const selected=state.tasks[drawer]
  const unread=state.events.filter(event=>!event.read&&event.kind!=='edit').length
  return <>
    <header className="topbar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">C</span><div><strong>Centurian</strong><span className="next-label">Next</span></div></div>
      <nav aria-label="Primary">
        {(['My Work','Workspaces','Inbox'] as View[]).map(item=><button type="button" key={item}
          aria-current={view===item?'page':undefined} onClick={()=>setView(item)}>{createElement(viewIcons[item],{size:16,'aria-hidden':true})}{item}</button>)}
      </nav>
      <div className="shell-controls"><label className="shell-search"><Search size={17} aria-hidden="true"/>
        <input aria-label="Search" type="search" placeholder={mobile?'Search':'Search tasks or jobs'} value={state.filters.search}
          onChange={event=>{setView('My Work');setState({...state,filters:{...state.filters,search:event.target.value}})}}/>
      </label><button type="button" className="icon-button notification" aria-label={'Notifications · '+unread+' unread'}
        onClick={()=>setView('Inbox')}><Bell size={19} aria-hidden="true"/>{unread>0&&<sup>{unread}</sup>}</button>
      <span role="img" aria-label="Signed in as Me"><Avatar name="Me" size="medium"/></span></div>
    </header>
    <main>
      <div className="feedback"><span role="status" aria-live="polite">{storageOk?(alert||'CN-02 · Synthetic preview'):'Browser storage is unavailable. Changes will reset on reload.'}</span>
        {undo&&<button type="button" className="quiet" onClick={revert}><Undo2 size={14} aria-hidden="true"/>Undo</button>}</div>
      <div hidden={view!=='My Work'} className="desk-view">
        <Desk state={state} mobile={mobile} setState={setState} commit={commit} capture={capture} message={setAlert}
          actions={{update,open:setDrawer,nest:(task,parent)=>{const result=reparent(state,task,parent);commit(result.state,result.message)},
            arrange:(task,source,target,mode)=>{const result=arrange(state,task,source,target,mode);commit(result.state,result.message)},
            remove:(task,pad)=>commit({...state,pads:state.pads.map(item=>item.id===pad?
              {...item,references:item.references.filter(key=>key!==task)}:item)},'Reference removed. Action retained.'),
            fold:(task,pad)=>{const key=pad+':'+task;setState({...state,folded:state.folded.includes(key)?
              state.folded.filter(item=>item!==key):[...state.folded,key]})}}}/>
      </div>
      {view==='Workspaces'&&<WorkspaceView state={state} workspace={workspace} setWorkspace={setWorkspace} open={setDrawer} commit={commit} drafts={drafts.current}/>}
      {view==='Inbox'&&<Inbox state={state} open={setDrawer} commit={commit}/>}
    </main>
    {selected&&<TaskDrawer key={selected.id} task={selected} state={state} open={setDrawer} commit={commit}
      close={()=>setDrawer('')} workspace={id=>{setWorkspace(id);setView('Workspaces');setDrawer('')}} drafts={drafts.current}/>}
  </>
}
const mode=new URLSearchParams(location.search).get('mode')
const live=import.meta.env.MODE==='calm-lake'
const isStaging=mode==='staging'||mode==='desk-staging'
const Staging=lazy(()=>import('./Staging'))
createRoot(document.getElementById('root')!).render(live||isStaging
  ? <Suspense fallback={<p>Opening Centurian…</p>}><Staging live={live} desk={live||mode==='desk-staging'}/></Suspense>
  : <App/>)
