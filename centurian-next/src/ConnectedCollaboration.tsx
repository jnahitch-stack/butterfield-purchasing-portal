import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { attachmentBytes, attachmentLimit, prepareAttachments, spaceBucket, taskBucket, uploadAttachments } from './attachmentGateway'

type Message = {id:string;author:string;body:string;created_at:string;reply_to:string|null}
type ProjectFile = {id:string;file_name:string;object_path:string;message_id?:string|null}
type Space = {id:string;name:string}
type Alert = {id:string;created_at:string;task_id?:string;space_id?:string}

export function ConnectedDiscussion({db,kind,target,email}:{
  db:SupabaseClient;kind:'space'|'task';target:string;email:string
}){
  const [messages,setMessages]=useState<Message[]>()
  const [files,setFiles]=useState<ProjectFile[]>([])
  const [draft,setDraft]=useState('')
  const [reply,setReply]=useState<Message>()
  const [error,setError]=useState('')
  const [pending,setPending]=useState(false)
  const [picked,setPicked]=useState<File[]>([])
  const [retryAttachment,setRetryAttachment]=useState<'send'|'files'>()
  const attachmentBatch=useRef<ReturnType<typeof prepareAttachments>>([])
  const busy=useRef(false)
  const bucket=kind==='space'?spaceBucket:taskBucket
  const locked=pending||Boolean(retryAttachment)
  const submission=useRef<{body:string|null;reply?:string;id:string}|undefined>(undefined)
  const generation=useRef(0)

  async function refresh(){
    const request=++generation.current
    setError('')
    const result=await db.from('centurian_messages').select('id,author,body,created_at,reply_to')
      .eq(kind==='space'?'space_id':'task_id',target).order('created_at',{ascending:false}).order('id').limit(100)
    if(generation.current!==request)return
    if(result.error){setMessages(undefined);setFiles([]);setError('Could not load the discussion.');return}
    setMessages(result.data.reverse())
    if(kind==='space'){
      const listing=await db.from('centurian_project_files').select('id,file_name,object_path,message_id')
        .eq('space_id',target).order('created_at',{ascending:false}).limit(100)
      if(generation.current!==request)return
      if(listing.error){setFiles([]);setError('Could not load workspace files.')}
      else setFiles(listing.data)
    }else{
      const listing=await db.storage.from(bucket).list(target,{limit:100,sortBy:{column:'created_at',order:'desc'}})
      if(generation.current!==request)return
      if(listing.error){setFiles([]);setError('Could not load task attachments.')}
      else setFiles(listing.data.filter(row=>row.id).map(row=>({
        id:row.id,file_name:row.name.replace(/^[0-9a-f-]{36}_/i,''),object_path:target+'/'+row.name
      })))
    }
  }

  useEffect(()=>{
    void refresh()
    return ()=>{generation.current++}
  },[db,kind,target])

  function addFiles(incoming:File[]){
    if(locked||busy.current)return
    const next=[...picked]
    let reason=''
    for(const file of incoming){
      if(file.size>attachmentBytes){reason=file.name+' exceeds the 20 MB limit.';continue}
      if(next.some(item=>item.name===file.name&&item.size===file.size&&item.lastModified===file.lastModified))continue
      if(next.length===attachmentLimit){reason='Select up to 20 files per upload.';break}
      next.push(file)
    }
    setPicked(next)
    setError(reason)
  }

  function drop(event:DragEvent){
    if(!event.dataTransfer.types.includes('Files'))return
    event.preventDefault()
    addFiles(Array.from(event.dataTransfer.files))
  }

  async function send(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const submitter=(event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null
    const mode=retryAttachment||(submitter?.value==='files'?'files':'send')
    const direct=mode==='files'
    const body=direct?null:draft.trim()
    const parent=direct?undefined:reply?.id
    const attached=kind==='space'||direct
    const selected=attached?picked:[]
    if((!body&&!selected.length)||busy.current)return
    if(!submission.current||submission.current.body!==body||submission.current.reply!==parent){
      submission.current={id:crypto.randomUUID(),body,reply:parent}
    }
    const id=submission.current.id
    busy.current=true
    setPending(true)
    setError('')
    try{
      if(selected.length){
        if(!attachmentBatch.current.length){
          let folder=target
          if(kind==='space'){
            const {data,error}=await db.auth.getUser()
            if(error||!data.user)throw new Error('Sign in again to upload files.')
            folder+='/'+data.user.id
          }
          attachmentBatch.current=prepareAttachments(selected,folder,kind==='space'?'-':'_')
        }
        await uploadAttachments(db,bucket,attachmentBatch.current)
      }
      if(kind==='space'){
        const result=await db.rpc('centurian_send_to_space',{p_space:target,p_submission:id,p_body:body,
          p_files:attachmentBatch.current.map(entry=>entry.metadata),p_reply:parent||null})
        if(result.error||result.data!==(direct?null:id))throw result.error||new Error()
      }else if(!direct){
        const result=await db.from('centurian_messages').insert({id,task_id:target,body})
        if(result.error){
          const saved=await db.from('centurian_messages').select('id').eq('id',id).eq('task_id',target)
            .eq('author',email).eq('body',body).maybeSingle()
          if(saved.error||!saved.data)throw result.error
        }
      }
      submission.current=undefined
      attachmentBatch.current=[]
      setRetryAttachment(undefined)
      if(attached)setPicked([])
      if(!direct){setDraft('');setReply(undefined)}
      await refresh()
    }catch{
      if(selected.length){
        setRetryAttachment(mode)
        setError('Could not confirm the upload. Your files are still selected.')
      }else setError('Could not confirm delivery. Your draft is still here.')
    }finally{busy.current=false;setPending(false)}
  }

  async function download(file:ProjectFile){
    const result=await db.storage.from(bucket).download(file.object_path)
    if(result.error){setError('Could not download this file.');return}
    const url=URL.createObjectURL(result.data)
    const link=document.createElement('a')
    link.href=url
    link.download=file.file_name
    link.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),1000)
  }

  return <section aria-label={kind==='space'?'Workspace chat':'Task discussion'}>
    <h3>{kind==='space'?'Workspace chat':'Task discussion'}</h3>
    <button type="button" disabled={pending} onClick={()=>void refresh()}>Refresh discussion</button>
    {error&&<p role="alert">{error}</p>}
    {messages?.length===0&&<p>No messages yet.</p>}
    <ol>{messages?.map(message=><li key={message.id}>
      <strong>{message.author}</strong> <time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString()}</time>
      {message.reply_to&&<small> Reply</small>}
      <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{message.body}</p>
      {files.filter(file=>file.message_id===message.id).map(file=>
        <button type="button" key={file.id} onClick={()=>void download(file)}>{file.file_name}</button>)}
      {kind==='space'&&<button type="button" disabled={locked} onClick={()=>setReply(message)}>Reply</button>}
    </li>)}</ol>
    <form onSubmit={send} onDrop={drop} onDragOver={event=>{
      if(event.dataTransfer.types.includes('Files'))event.preventDefault()
    }}>
      {reply&&<p>Replying to {reply.author} <button type="button" disabled={locked} onClick={()=>setReply(undefined)}>Cancel reply</button></p>}
      <label>Message<textarea aria-label="Message" value={draft} disabled={locked} onChange={event=>setDraft(event.target.value)}/></label>
      <button type="submit" value="send" disabled={locked||(!draft.trim()&&!(kind==='space'&&picked.length))}>Send message</button>
      <section aria-label={kind==='space'?'Workspace files':'Task attachments'}>
        <h3>{kind==='space'?'Workspace files':'Task attachments'}</h3>
        <label>Attach files <input type="file" multiple disabled={locked} onChange={event=>{
          addFiles(Array.from(event.currentTarget.files||[]))
          event.currentTarget.value=''
        }}/></label>
        {picked.length>0&&<ul>{picked.map((file,index)=><li key={index}>{file.name} <button type="button"
          aria-label={'Remove '+file.name} disabled={locked} onClick={()=>setPicked(picked.filter((_,i)=>i!==index))}>Remove</button></li>)}</ul>}
        {retryAttachment?<button type="submit" disabled={pending}>Retry upload</button>:
          <button type="submit" value="files" disabled={pending||!picked.length}>Upload files</button>}
        <ul>{files.map(file=><li key={file.id}><button type="button" onClick={()=>void download(file)}>{file.file_name}</button></li>)}</ul>
      </section>
    </form>
  </section>
}

export function ConnectedWorkspaces({db,email}:{db:SupabaseClient;email:string}){
  const [spaces,setSpaces]=useState<Space[]>([])
  const [selected,setSelected]=useState('')
  const [error,setError]=useState(false)
  useEffect(()=>{
    let active=true
    void db.from('centurian_spaces').select('id,name').order('name').then(result=>{
      if(active){setError(Boolean(result.error));setSpaces(result.data||[])}
    })
    return ()=>{active=false}
  },[db])
  return <section aria-label="Workspaces">
    <label>Workspace<select value={selected} onChange={event=>setSelected(event.target.value)}>
      <option value="">Choose a workspace</option>
      {spaces.map(space=><option key={space.id} value={space.id}>{space.name}</option>)}
    </select></label>
    {error&&<p role="alert">Could not load workspaces.</p>}
    {spaces.some(space=>space.id===selected)&&<ConnectedDiscussion key={selected} db={db} email={email} kind="space" target={selected}/>}
  </section>
}

export function ConnectedInbox({db,taskLabels,openTask}:{
  db:SupabaseClient;taskLabels:Map<string,string>;openTask:(id:string)=>void
}){
  const [allocations,setAllocations]=useState<Alert[]>([])
  const [mentions,setMentions]=useState<Alert[]>([])
  const [error,setError]=useState(false)
  useEffect(()=>{
    let active=true
    void Promise.all([
      db.from('task_notifications').select('id,task_id,created_at').is('read_at',null).order('created_at',{ascending:false}).limit(100),
      db.from('centurian_chat_mentions').select('message_id,space_id,created_at').is('read_at',null).order('created_at',{ascending:false}).limit(100)
    ]).then(([tasks,chat])=>{
      if(active){setAllocations(tasks.data||[]);setMentions(chat.data?.map(row=>({...row,id:row.message_id}))||[]);setError(Boolean(tasks.error||chat.error))}
    })
    return ()=>{active=false}
  },[db])
  return <section aria-label="Unread notifications">
    <h3>Unread notifications</h3>
    {error&&<p role="alert">Some notifications could not be loaded.</p>}
    {mentions.length>0&&<p>{mentions.length} unread workspace mentions</p>}
    <ul>{allocations.map(alert=>alert.task_id&&taskLabels.has(alert.task_id)&&
      <li key={alert.id}><button type="button" onClick={()=>openTask(alert.task_id!)}>{taskLabels.get(alert.task_id)}</button></li>)}</ul>
  </section>
}
