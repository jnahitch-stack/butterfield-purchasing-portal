import { Bell, Download, FileText, Send, X } from 'lucide-react'
import { WorkspaceTabs } from './ConnectedCollaboration'
import { ManagementWork,type ManagementActions } from './ManagementWork'
import { Avatar } from './Design'
import { useEffect, useRef, useState } from 'react'
import { departments, id, people, status, workspacesFor, workspaceName, type Event, type Message, type State, type Task } from './model'

type Props = {state: State; open: (id: string) => void; commit: (state: State, message: string) => void}

function SampleFile({ task }: {task:Task}) {
  function download(){
    const url=URL.createObjectURL(new Blob(['Centurian Next synthetic reference\n'+task.text+'\n'],{type:'text/plain'}))
    const link=document.createElement('a')
    link.href=url;link.download='synthetic-task-reference.txt';link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  return <div className="file-card">
    <FileText size={20} aria-hidden="true"/><div><strong>{task.text}</strong><small>Synthetic reference · Text file</small></div>
    <button type="button" className="chip" onClick={download}><Download size={15} aria-hidden="true"/>Download sample reference</button>
  </div>
}

function Messages({ messages, open, files }: { messages: Message[]; files?:File[]; open: Props['open'] }) {
  return <ol className="messages">{messages.map(message =>
    <li key={message.id}><div className="message-author"><Avatar name={message.author}/><strong>{message.author}</strong></div><p>{message.text}</p>
      {message.attachments?.map(name=>{
        const file=files?.find(item=>item.name===name)
        return file?<button key={name} type="button" onClick={()=>downloadReviewFile(file)}>Attachment: {name}</button>:<small key={name}>{name}</small>
      })}
      {message.task && <button type="button" onClick={() => open(message.task!)}>Open referenced action</button>}</li>)}</ol>
}

function downloadReviewFile(file:File){
  const url=URL.createObjectURL(file)
  const link=document.createElement('a')
  link.href=url
  link.download=file.name
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}

function ReviewFileTray({files,onFiles,onUpload}:{files:File[];onFiles:(files:File[])=>void;onUpload?:(files:File[])=>void}){
  const [fileNotice,setFileNotice]=useState('')
  const [pending,setPending]=useState<File[]>([])
  function addReviewFiles(selected:File[]){
    const next=[...pending]
    let skipped=false
    for(const file of selected){
      if(file.size>5*1024*1024||files.length+next.length>=10){skipped=true;continue}
      next.push(file)
    }
    setPending(next)
    setFileNotice(skipped?'Up to 10 files per review area, with a 5 MB limit per file.':'')
  }
  return <section aria-label="Review files" className="discussion-form"
        onDragOver={event=>{if(event.dataTransfer.types.includes('Files'))event.preventDefault()}}
        onDrop={event=>{if(event.dataTransfer.types.includes('Files')){event.preventDefault();addReviewFiles(Array.from(event.dataTransfer.files))}}}>
        <h2>Try adding a file</h2>
        <p>Drop dummy files here or choose them below. Files stay in this tab and clear on reload.</p>
        <label>Add review files <input type="file" multiple onChange={event=>{
          addReviewFiles(Array.from(event.currentTarget.files||[]))
          event.currentTarget.value=''
        }}/></label>
        {fileNotice&&<p role="status">{fileNotice}</p>}
        {!!pending.length&&<>
          <ul aria-label="Pending files">{pending.map((file,index)=><li key={index}>{file.name}
            <button type="button" aria-label={'Remove pending '+file.name} onClick={()=>setPending(current=>current.filter((_,i)=>i!==index))}>Remove</button>
          </li>)}</ul>
          <div className="button-pair">
            <button type="button" onClick={()=>{onFiles([...files,...pending]);onUpload?.(pending);setPending([])}}>Upload files</button>
            <button type="button" onClick={()=>setPending([])}>Cancel selected files</button>
          </div>
        </>}
        <ul>{files.map((file,index)=><li key={index}>
          <button type="button" onClick={()=>downloadReviewFile(file)}>Download {file.name}</button>
          <button type="button" aria-label={'Remove '+file.name} onClick={()=>onFiles(files.filter((_,i)=>i!==index))}>Remove</button>
        </li>)}</ul>
      </section>
}

export function WorkspaceView({state, open, commit, workspace, setWorkspace, drafts, reviewFiles, onReviewFiles,actions,onCapture,initialTab,taskOpen}: Props & {
  taskOpen?:boolean;initialTab?:'Work'|'Chat'|'Files';actions:ManagementActions;onCapture:(text:string,parent?:string)=>void;workspace: string; setWorkspace: (id: string) => void; drafts: Map<string, string>; reviewFiles?:File[];onReviewFiles?:(files:File[])=>void
}) {
  const [tab, setTab] = useState<'Work'|'Chat'|'Files'|'Programme'|'Details'>('Work')
  useEffect(()=>{if(initialTab)setTab(initialTab)},[initialTab,workspace])
  const [reference, setReference] = useState('')
  const [rail,setRail]=useState(true)
  const [width,setWidth]=useState(38)
  const [newWorkspace,setNewWorkspace]=useState('')
  const [creatingWorkspace,setCreatingWorkspace]=useState(false)
  const [createError,setCreateError]=useState('')
  const [,setRevision] = useState(0)
  const tasks = Object.values(state.tasks).filter(task => task.workspace === workspace)
  const chat = state.chats[workspace] || []
  const workspaces=workspacesFor(state.directory)
  const descriptor = workspaces.find(item => item.id === workspace)
  return <section className="simple-view">
    <label>Workspace <select value={workspace} onChange={event => {setWorkspace(event.target.value);setReference('')}}>
      {workspaces.map(item=><option key={item.id} value={item.id}>{item.name} · {item.detail}</option>)}</select></label>
    {actions.createWorkspace&&<details className="workspace-create">
      <summary>Create workspace</summary>
      <form className="discussion-form" onSubmit={async event=>{
        event.preventDefault()
        if(!newWorkspace.trim()||creatingWorkspace)return
        setCreatingWorkspace(true);setCreateError('')
        try{setWorkspace(await actions.createWorkspace!(newWorkspace.trim()));setTab('Work');setNewWorkspace('')}
        catch(reason){setCreateError(reason instanceof Error?reason.message:'Could not create the workspace.')}
        finally{setCreatingWorkspace(false)}
      }}>
        <label>Workspace name<input value={newWorkspace} maxLength={200} onChange={event=>setNewWorkspace(event.target.value)}/></label>
        <button type="submit" disabled={creatingWorkspace||!newWorkspace.trim()}>Create</button>
      </form>
      {createError&&<p role="alert">{createError}</p>}
    </details>}
    <header className="workspace-heading"><h1>{descriptor?.name}</h1><p>{descriptor?.detail}</p></header>
    <WorkspaceTabs tab={tab} onChange={value=>{setTab(value);if(value!=='Work')setRail(true)}} items={['Work','Chat','Files']}/>
    <button type="button" aria-expanded={rail} onClick={()=>setRail(open=>!open)}>{rail?'Collapse collaboration':'Show collaboration'}</button>
    <div className="workspace-layout" data-rail={rail&&!taskOpen} style={{'--collaboration-width':width+'%'} as React.CSSProperties}>
    <div className="workspace-register">
      <ManagementWork state={state} workspace={workspace} actions={actions} saveAction={(text,parent)=>{onCapture(text,parent);return ''}}/>
    </div>
    <aside className="workspace-collaboration" aria-label="Workspace collaboration" hidden={!rail||taskOpen}>
      <label>Collaboration panel width<input type="range" min={28} max={55} value={width} onChange={event=>setWidth(Number(event.target.value))}/></label>
    {tab==='Files'?<div className="file-list">
      {reviewFiles&&onReviewFiles&&<ReviewFileTray files={reviewFiles} onFiles={onReviewFiles}/>}
      {tasks.map(task=><SampleFile key={task.id} task={task}/>)}
    </div>:<>
      <details className="workspace-threads" aria-label="Project task threads"><summary>Browse task threads</summary>
        <ul>{tasks.map(task=><li key={task.id}><button type="button" onClick={()=>actions.discuss?.(task.id)}>{task.text}</button></li>)}</ul>
      </details>
      <h2>General chat <small className="simulation">Simulated</small></h2><Messages messages={[...chat,...tasks.flatMap(task=>task.discussion.map(message=>({...message,task:task.id})))]
        .sort((a,b)=>(a.at||'').localeCompare(b.at||''))} open={open}/>
      <form className="discussion-form" onSubmit={event=>{
        event.preventDefault()
        const text=drafts.get('workspace:'+workspace)?.trim()
        if(!text)return
        drafts.delete('workspace:'+workspace)
        commit({...state,chats:{...state.chats,[workspace]:[...chat,{id:id(),author:'Me',text,at:new Date().toISOString(),task:reference||undefined}]}},'Workspace message saved in this browser.')
        setReference('')
      }}>
        <ReviewMessageField label="Workspace message" text={drafts.get('workspace:'+workspace)||''}
          change={text=>{drafts.set('workspace:'+workspace,text);setRevision(value=>value+1)}}/>
        <label>Reference an action <select aria-label="Reference an action" value={reference} onChange={event=>setReference(event.target.value)}>
          <option value="">No reference</option>{tasks.map(task=><option key={task.id} value={task.id}>{task.text}</option>)}</select></label>
        <button className="primary" type="submit"><Send size={15} aria-hidden="true"/>Send</button>
      </form>
      {reviewFiles&&onReviewFiles&&<ReviewFileTray files={reviewFiles} onFiles={onReviewFiles}/>}
    </>}
    </aside></div>
  </section>
}

export function Inbox({ state,open,commit }:Props) {
  const [unread,setUnread]=useState(false)
  const [active,setActive]=useState('')
  const [category,setCategory]=useState('')
  const [snoozed,setSnoozed]=useState<string[]>([])
  const items=state.events.filter(event=>event.kind!=='edit'&&(!unread||!event.read)&&!snoozed.includes(event.id)&&
    (!category||category===event.kind||category==='review'&&['escalation','follow-up'].includes(event.kind)))
  const selected=state.events.find(event=>event.id===active)
  const requests=Object.values(state.tasks).filter(task=>task.requester==='Me'&&task.owner!=='Me')
  function mark(event:Event){
    commit({...state,events:state.events.map(item=>item.id===event.id?{...item,read:true}:item)},'Notification marked read.')
  }
  return <section className="simple-view" aria-label="Inbox">
    <header className="section-heading"><Bell size={18} aria-hidden="true"/><div><h1>Inbox</h1>
      <p><span className="simulation">Simulated notifications</span></p></div></header>
    <div className="tabs inbox-categories">{[['','All notifications'],['mention','Messages & Mentions'],['assignment','New Allocations'],
      ['requests','My Requests'],['review','For Review']].map(([value,label])=><button type="button" key={value}
        aria-pressed={category===value} onClick={()=>{setCategory(value);setActive('')}}>{label}</button>)}</div>
    {category==='requests'?<ul className="inbox">{requests.map(task=><li key={task.id}>
      <button type="button" onClick={()=>open(task.id)}>{task.text}</button><span className="chip">{status(state.tasks,task)}</span>
    </li>)}</ul>:<div className="inbox-layout">
      <div>
        <label className="check-label"><input type="checkbox" checked={unread} onChange={event=>setUnread(event.target.checked)}/>Unread only</label>
        {!items.length&&<p>No notifications in this view.</p>}
        <ol className="inbox">{items.map(event=><li key={event.id} data-unread={!event.read} data-selected={event.id===active}>
          <button type="button" onClick={()=>setActive(event.id)}>{event.text} · {state.tasks[event.task]?.text}</button>
          <time dateTime={event.at}>{new Date(event.at).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</time>
        </li>)}</ol>
      </div>
      <section className="inbox-reader" aria-label="Reading pane">
        {selected?<><span className="chip">{selected.kind}</span><h2>{state.tasks[selected.task]?.text||'Task unavailable'}</h2>
          <p>{selected.text}</p><div className="button-pair">
            <button className="primary" type="button" onClick={()=>open(selected.task)}>Open task</button>
            {!selected.read&&<button type="button" onClick={()=>mark(selected)}>Mark read</button>}
            <button type="button" onClick={()=>{setSnoozed(current=>[...current,selected.id]);setActive('')}}>Snooze for this review</button>
          </div></>:<p>Select an item to read it here.</p>}
      </section>
    </div>}
  </section>
}

export function TaskDrawer({ task, state, open, commit, close, workspace, drafts, reviewFiles, onReviewFiles, initialSection, rail }: Props & {
 task:Task; initialSection?:'Details'|'Discussion'; rail?:boolean; close:()=>void; workspace:(id:string)=>void; drafts:Map<string,string>;reviewFiles?:File[];onReviewFiles?:(files:File[])=>void
}) {
  const [tab,setTab]=useState<string>(initialSection||'Discussion')
  const [eventKind,setEventKind]=useState<Event['kind']>('follow-up')
  const [recipient,setRecipient]=useState<Task['owner']>(task.owner==='Unallocated'?'Alex Morgan':task.owner)
  const [reason,setReason]=useState('')
  const [,redraw]=useState(0)
  const closeButton=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    const previous=document.activeElement
    closeButton.current?.focus()
    return ()=>{if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true})}
  },[])
  const send=(message:string,attachments?:string[])=>{
    const text=message.trim()||(attachments?.length?'Shared attachments':'');if(!text)return
    const next={...task,discussion:[...task.discussion,{id:id(),author:'Me',text,at:new Date().toISOString(),attachments}]}
    drafts.delete(task.id)
    commit({...state,tasks:{...state.tasks,[task.id]:next}},'Task message saved in this browser.')
  }
  return <aside className={'drawer'+(rail?' detail-rail':'')} aria-label="Task details" onKeyDown={event=>{if(event.key==='Escape')close()}}>
    <header><span className="eyebrow">{workspaceName(task.workspace)}</span><button ref={closeButton} type="button" aria-label="Close task details" onClick={close}><X size={18} aria-hidden="true"/></button></header>
    <h2>{task.text}</h2>
    <div className="tabs" aria-label="Task detail sections">{['Discussion','Files','Details','History'].map(name=>
      <button type="button" key={name} aria-pressed={tab===name} onClick={()=>setTab(name)}>{name}</button>)}</div>
    {tab==='Discussion'&&<>
      <h3>Task discussion <small className="simulation">Simulated</small></h3>
      {task.workspace&&<button type="button" onClick={()=>workspace(task.workspace)}>Open workspace</button>}
      <Messages messages={task.discussion} open={open} files={reviewFiles}/>
      <form className="discussion-form" onSubmit={event=>{event.preventDefault();send(drafts.get(task.id)||'')}}>
        <ReviewMessageField label="Task discussion message" text={drafts.get(task.id)||''}
          change={text=>{drafts.set(task.id,text);redraw(value=>value+1)}} required/>
        <button type="submit" className="primary"><Send size={15} aria-hidden="true"/>Send reply</button>
      </form>
      {reviewFiles&&onReviewFiles&&<ReviewFileTray files={reviewFiles} onFiles={onReviewFiles}
        onUpload={files=>send(drafts.get(task.id)||'',files.map(file=>file.name))}/>}
      <details className="accountability"><summary>Follow-up, escalation or review</summary>
        <form className="discussion-form" onSubmit={event=>{
          event.preventDefault()
          if(eventKind!=='follow-up'&&!reason.trim())return
          const text=[eventKind+' for '+recipient,reason.trim()].filter(Boolean).join(' · ')
          commit({...state,events:[{id:id(),task:task.id,text,at:new Date().toISOString(),kind:eventKind},...state.events]},
            'Recorded in the simulated inbox.')
          setReason('')
        }}>
          <label>Action<select aria-label="Action" value={eventKind} onChange={event=>setEventKind(event.target.value as Event['kind'])}>
            <option value="follow-up">Follow up</option><option value="escalation">Escalate</option><option value="review">Request review</option>
          </select></label>
          <label>Recipient<select value={recipient} onChange={event=>setRecipient(event.target.value as Task['owner'])}>
            {people.filter(person=>person!=='Unallocated').map(person=><option key={person}>{person}</option>)}</select></label>
          <label>Reason<input required={eventKind!=='follow-up'} value={reason} onChange={event=>setReason(event.target.value)}/></label>
          <button type="submit">Record simulated request</button>
        </form>
      </details>
    </>}
    {tab==='Files'&&<><h3>Files</h3>{reviewFiles&&onReviewFiles&&<ReviewFileTray files={reviewFiles} onFiles={onReviewFiles}/>}<SampleFile task={task}/></>}
    {tab==='Details'&&<><dl>
      <dt>Task ID</dt><dd>{task.id}</dd><dt>Owner</dt><dd>{task.owner}</dd>
      <dt>Requested by</dt><dd>{task.requester}</dd><dt>Status</dt><dd>{status(state.tasks,task)}</dd>
      <dt>Deadline</dt><dd>{task.due||'Undated'}{task.programme?' · Programme controlled':''}</dd>
      <dt>Master</dt><dd>{task.parent?state.tasks[task.parent]?.text||'Unavailable':'None'}</dd>
    </dl><label>Department <select value={task.department} onChange={event=>{
      const department=event.target.value
      commit({...state,tasks:{...state.tasks,[task.id]:{...task,department}},
        events:[{id:id(),task:task.id,kind:'edit',text:'Changed department',at:new Date().toISOString()},...state.events]},'Department saved.')
    }}>{departments.map(name=><option key={name}>{name}</option>)}</select></label></>}
    {tab==='History'&&<><h3>History</h3><ol className="messages">{state.events.filter(event=>event.task===task.id).map(event=><li key={event.id} data-unread={!event.read}>
      <span>{event.text}</span><time dateTime={event.at}>{new Date(event.at).toLocaleString('en-GB')}</time></li>)}</ol></>}
  </aside>
}

function ReviewMessageField({label,text,change,required}:{label:string;text:string;change:(text:string)=>void;required?:boolean}){
  const token=/(?:^|\s)@([^\s@]*)$/.exec(text)
  const options=[...people.filter(name=>name!=='Me'&&name!=='Unallocated').map(name=>({name,department:false})),
    ...departments.map(name=>({name,department:true}))]
  return <>
    <textarea aria-label={label} placeholder="Write a reply…" value={text} onChange={event=>change(event.target.value)} required={required}/>
    {token&&<div className="mention-options" aria-label="Mention a person or department">
      {options.filter(option=>option.name.toLowerCase().includes(token[1].toLowerCase())).map(option=>
        <button key={option.name} type="button" onClick={()=>change(text.slice(0,text.length-token[1].length)+option.name+' ')}>
          {option.name}{option.department?' · Department':''}
        </button>)}
    </div>}
  </>
}
