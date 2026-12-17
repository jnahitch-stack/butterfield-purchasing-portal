import { Avatar } from './Design'
import { today,emptyFilter,type Pad,type State } from './model'
import { useEffect, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react'
import { ManagementWork,type ManagementActions } from './ManagementWork'
import type { SupabaseClient } from '@supabase/supabase-js'
import { attachmentBytes, attachmentLimit, prepareAttachments, spaceBucket, taskBucket, uploadAttachments } from './attachmentGateway'

type Message = {task_id?:string;id:string;author:string;body:string;created_at:string;reply_to:string|null}
type ProjectFile = {bucket?:string;id:string;file_name:string;object_path:string;message_id?:string|null}
type Space = {id:string;name:string}
type Notification = {id:string;created_at:string;read_at:string|null;target:string;kind:'Allocation'|'Mention'|'Task mention'|'Reply';author?:string;space?:string;task?:string}
function useRefreshRevision(enabled:boolean){
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    if(!enabled)return
    const refresh=()=>{if(document.visibilityState==='visible')setRevision(value=>value+1)}
    const timer=window.setInterval(refresh,30000)
    window.addEventListener('focus',refresh)
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[enabled])
  return revision
}

const workspaceTabs=['Work','Chat','Files','Programme','Details'] as const
type WorkspaceTab=typeof workspaceTabs[number]

export function ConnectedDiscussion({db,kind,target,email,messageId,fileName,section='Chat',convert,activityChanged,taskIds,openThread,visible=true}:{
  db:SupabaseClient;kind:'space'|'task';target:string;email:string;messageId?:string;fileName?:string;section?:'Chat'|'Files';convert?:(message:Message)=>void;activityChanged?:()=>void;taskIds?:string[];visible?:boolean;openThread?:(task:string,message:string)=>void
}){
  const threadKey=taskIds?.slice().sort().join(',')||''
  const refreshRevision=useRefreshRevision(visible)
  const threadBatches=Array.from({length:Math.ceil((taskIds?.length||0)/100)},(_,index)=>taskIds!.slice(index*100,index*100+100))
  const [mentionOptions,setMentionOptions]=useState<{token:string;label:string;kind:string}[]>([])
  const [cursor,setCursor]=useState(0)
  function draftToken(position:number){return /(?:^|\s)@([^\s@]*)$/.exec(draft.slice(0,position))}
  const [missingMessage,setMissingMessage]=useState(false)
  const [preview,setPreview]=useState<{name:string;url:string;mime:string}>()
  const [messages,setMessages]=useState<Message[]>()
  const [follows,setFollows]=useState<string[]>([])
  async function toggleFollow(message:Message){
    const followed=follows.includes(message.id)
    const result=followed?await db.from('centurian_discussion_follows').delete().eq('message_id',message.id):
      await db.from('centurian_discussion_follows').insert({message_id:message.id})
    if(result.error)setError('Could not update thread following.')
    else setFollows(current=>followed?current.filter(id=>id!==message.id):[...current,message.id])
  }
  const [files,setFiles]=useState<ProjectFile[]>([])
  const [draft,setDraft]=useState('')
  const at=draftToken(cursor)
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
    const messages=result.data.reverse()
    if(messageId&&!messages.some(row=>row.id===messageId)){
      const linked=await db.from('centurian_messages').select('id,author,body,created_at,reply_to')
        .eq(kind==='space'?'space_id':'task_id',target).eq('id',messageId).maybeSingle()
      if(generation.current!==request)return
      setMissingMessage(Boolean(linked.error||!linked.data))
      if(linked.data)messages.unshift(linked.data)
    }else setMissingMessage(false)
    if(kind==='space'&&threadKey){
      const results=await Promise.all(threadBatches.map(batch=>db.from('centurian_messages').select('id,task_id,author,body,created_at,reply_to')
        .in('task_id',batch).order('created_at',{ascending:false}).limit(100)))
      if(generation.current!==request)return
      const threads=results.flatMap(result=>result.data||[]).sort((a,b)=>b.created_at.localeCompare(a.created_at))
      messages.push(...threads.slice(0,100))
      messages.sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id))
    }
    setMessages(messages)
    if(messages.length){
      const following=await db.from('centurian_discussion_follows').select('message_id').in('message_id',messages.map(message=>message.id))
      if(generation.current!==request)return
      setFollows(following.data?.map(item=>item.message_id)||[])
    }else setFollows([])
    if(kind==='space'){
      const listing=await db.from('centurian_project_files').select('id,file_name,object_path,message_id')
        .eq('space_id',target).order('created_at',{ascending:false}).limit(100)
      if(generation.current!==request)return
      if(listing.error){setFiles([]);setError('Could not load workspace files.')}
      else {
        const threadFiles=await Promise.all(threadBatches.map(batch=>db.from('centurian_task_files').select('object_path,file_name,message_id,created_at')
          .in('task_id',batch).order('created_at',{ascending:false}).limit(100)))
        if(generation.current!==request)return
        setFiles([...listing.data,...threadFiles.flatMap(result=>result.data||[]).sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,100).map(file=>({...file,id:file.object_path,bucket:taskBucket}))])
      }
    }else{
      const listing=await db.storage.from(bucket).list(target,{limit:100,sortBy:{column:'created_at',order:'desc'}})
      if(generation.current!==request)return
      if(listing.error){setFiles([]);setError('Could not load task attachments.')}
      else {
        const metadata=await db.from('centurian_task_files').select('object_path,file_name,message_id')
          .eq('task_id',target).order('created_at',{ascending:false}).limit(100)
        if(generation.current!==request)return
        setFiles([...listing.data.filter(row=>row.id).map(row=>({
          id:row.id,file_name:row.name.replace(/^[0-9a-f-]{36}_/i,''),object_path:target+'/'+row.name
        })),...(metadata.data||[]).map(row=>({...row,id:row.object_path}))])
      }
    }
  }

  useEffect(()=>{
    if(visible)void refresh()
    return ()=>{generation.current++}
  },[db,kind,target,messageId,threadKey,refreshRevision,visible])
  useEffect(()=>{
    if(!at)return
    let active=true
    void db.rpc('discussion_mention_options',{p_space:kind==='space'?target:null,p_task:kind==='task'?target:null})
      .then(({data})=>{if(active)setMentionOptions(data||[])})
    return ()=>{active=false}
  },[db,kind,target,Boolean(at)])
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url)},[preview])
  async function markConversationRead(){
    const newest=messages?.filter(message=>!message.task_id||kind==='task').at(-1)
    if(!newest)return
    const result=kind==='space'?await db.rpc('centurian_mark_space_read',{p_space:target,p_message:newest.id}):
      await db.rpc('mark_task_discussion_read',{p_task:target,p_message:newest.id})
    if(result.error)setError('Could not mark this conversation as read.')
    else{
      await db.from('centurian_discussion_reply_notifications').update({read_at:new Date().toISOString()})
        .is('read_at',null).eq(kind==='space'?'space_id':'task_id',target).lte('created_at',newest.created_at)
      activityChanged?.()
    }
  }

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
    const body=direct?null:draft.trim()||(kind==='task'&&picked.length?'Shared attachments':'')
    const parent=direct?undefined:reply?.id
    const selected=picked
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
          const {data,error}=await db.auth.getUser()
          if(error||!data.user)throw new Error('Sign in again to upload files.')
          folder+=(kind==='space'?'/':'/cn-upload/')+data.user.id
          attachmentBatch.current=prepareAttachments(selected,folder,kind==='space'?'-':'_')
        }
        await uploadAttachments(db,bucket,attachmentBatch.current)
      }
      if(kind==='space'){
        const result=await db.rpc('centurian_send_to_space',{p_space:target,p_submission:id,p_body:body,
          p_files:attachmentBatch.current.map(entry=>entry.metadata),p_reply:parent||null})
        if(result.error||result.data!==(direct?null:id))throw result.error||new Error()
      }else if(selected.length){
        const result=await db.rpc('send_task_attachments',{p_task:target,p_submission:id,p_body:body,
          p_files:attachmentBatch.current.map(entry=>entry.metadata),p_reply:parent||null})
        if(result.error||result.data!==(direct?null:id))throw result.error||new Error()
      }else if(!direct){
        const result=await db.from('centurian_messages').insert({id,task_id:target,body,...(parent?{reply_to:parent}:{})})
        if(result.error){
          const saved=await db.from('centurian_messages').select('id').eq('id',id).eq('task_id',target)
            .eq('author',email).eq('body',body).maybeSingle()
          if(saved.error||!saved.data)throw result.error
        }
      }
      submission.current=undefined
      attachmentBatch.current=[]
      setRetryAttachment(undefined)
      setPicked([])
      if(!direct){setDraft('');setReply(undefined)}
      await refresh()
      activityChanged?.()
    }catch{
      if(selected.length){
        setRetryAttachment(mode)
        setError('Could not confirm the upload. Your files are still selected.')
      }else setError('Could not confirm delivery. Your draft is still here.')
    }finally{busy.current=false;setPending(false)}
  }

  async function cancelRetry(){
    if(busy.current)return
    busy.current=true;setPending(true);setError('')
    try{
      const paths=attachmentBatch.current.map(entry=>entry.metadata.object_path)
      const table=kind==='space'?'centurian_project_files':'centurian_task_files'
      if(paths.length){
        const published=await db.from(table).select('object_path').in('object_path',paths)
        if(published.error)throw published.error
        const committed=new Set(published.data.map(row=>row.object_path))
        const abandoned=paths.filter(path=>!committed.has(path))
        if(abandoned.length){
          const removal=await db.storage.from(bucket).remove(abandoned)
          if(removal.error)throw removal.error
        }
        if(committed.size&&retryAttachment==='send'){setDraft('');setReply(undefined)}
      }
      setPicked([]);setRetryAttachment(undefined);attachmentBatch.current=[];submission.current=undefined
      await refresh()
      activityChanged?.()
    }catch{setError('Could not confirm cancellation. The files remain selected so you can retry.')}
    finally{busy.current=false;setPending(false)}
  }

  async function download(file:ProjectFile,showPreview=false){
    const result=await db.storage.from(file.bucket||bucket).download(file.object_path)
    if(result.error){setError('Could not download this file.');return}
    const mime:Record<string,string>={png:'image/png',jpeg:'image/jpeg',jpg:'image/jpeg',gif:'image/gif',webp:'image/webp',pdf:'application/pdf'}
    const type=mime[file.file_name.split('.').at(-1)?.toLowerCase()||'']
    if(showPreview&&type){
      setPreview({name:file.file_name,url:URL.createObjectURL(new Blob([result.data],{type})),mime:type})
      return
    }
    const url=URL.createObjectURL(result.data)
    const link=document.createElement('a')
    link.href=url
    link.download=file.file_name
    link.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),1000)
  }

  return <section aria-label={kind==='space'?'Workspace chat':'Task discussion'} onDrop={drop} onDragOver={event=>{
    if(event.dataTransfer.types.includes('Files'))event.preventDefault()
  }}>
    <h3>{kind==='space'?'Workspace chat':'Task discussion'}</h3>
    <button type="button" disabled={pending} onClick={()=>void refresh()}>Refresh discussion</button>
    {error&&<p role="alert">{error}</p>}
    {fileName&&files.some(file=>file.file_name===fileName)&&<p role="status">Matching file: {fileName}</p>}
    {missingMessage&&<p role="status">This message is unavailable or you do not have access.</p>}
    {section==='Chat'&&<button type="button" onClick={()=>void markConversationRead()} disabled={!messages?.length}>Mark conversation as read</button>}
    {section==='Chat'&&messages?.length===0&&<p>No messages yet.</p>}
    <ol hidden={section==='Files'} className="messages">{messages?.map(message=><li key={message.id} aria-current={message.id===messageId?'true':undefined}>
      <div className="message-author"><Avatar name={message.author}/><strong>{message.author}</strong></div> <time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString()}</time>
      {message.reply_to&&<small> Reply</small>}
      <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{message.body}</p>
      {files.filter(file=>file.message_id===message.id).map(file=>
        <button type="button" key={file.id} onClick={()=>void download(file)}>{file.file_name}</button>)}
      {kind==='space'&&message.task_id?<button type="button" onClick={()=>openThread?.(message.task_id!,message.id)}>Open task thread</button>:
        <details><summary>Thread and replies</summary>
          <button type="button" aria-pressed={follows.includes(message.id)} onClick={()=>void toggleFollow(message)}>
            {follows.includes(message.id)?'Unfollow thread':'Follow thread'}
          </button>
          {messages?.filter(item=>item.reply_to===message.id).map(item=><p key={item.id}><strong>{item.author}</strong> · {item.body}</p>)}
          <button type="button" disabled={locked} onClick={()=>setReply(message)}>Reply</button>
        </details>}
      {convert&&!message.task_id&&<button type="button" onClick={()=>convert(message)}>Create task from message</button>}
    </li>)}</ol>
    <form className="discussion-form" onSubmit={send}>
      <div hidden={section==='Files'}>{reply&&<p>Replying to {reply.author} <button type="button" disabled={locked} onClick={()=>setReply(undefined)}>Cancel reply</button></p>}
      <label>Message<textarea aria-label="Message" value={draft} disabled={locked}
        onSelect={event=>setCursor(event.currentTarget.selectionStart)}
        onChange={event=>{setDraft(event.target.value);setCursor(event.target.selectionStart)}}/></label>
      {at&&<div className="mention-options" aria-label="Mention a person or department">
        {mentionOptions.filter(option=>(option.token+' '+option.label).toLowerCase().includes(at[1].toLowerCase())).slice(0,10).map(option=>
          <button type="button" key={option.token} onClick={()=>{
            const start=cursor-at[1].length-1
            const token='@'+option.token+' '
            setDraft(draft.slice(0,start)+token+draft.slice(cursor));setCursor(start+token.length)
          }}>{option.label}{option.kind==='department'?' · Department':''}</button>)}
      </div>}
      <button type="submit" value="send" disabled={locked||(!draft.trim()&&!picked.length)}>Send message</button></div>
      <section aria-label={kind==='space'?'Workspace files':'Task attachments'}>
        <h3>{kind==='space'?'Workspace files':'Task attachments'}</h3>
        <label>Attach files <input type="file" multiple disabled={locked} onChange={event=>{
          addFiles(Array.from(event.currentTarget.files||[]))
          event.currentTarget.value=''
        }}/></label>
        {picked.length>0&&<ul>{picked.map((file,index)=><li key={index}>{file.name} <button type="button"
          aria-label={'Remove '+file.name} disabled={locked} onClick={()=>setPicked(picked.filter((_,i)=>i!==index))}>Remove</button></li>)}</ul>}
        {picked.length>0&&!locked&&<button type="button" onClick={()=>{setPicked([]);setError('')}}>Cancel selected files</button>}
        {retryAttachment?<div className="button-pair">
          <button type="submit" disabled={pending}>Retry upload</button>
          <button type="button" disabled={pending} onClick={()=>void cancelRetry()}>Cancel pending upload</button>
        </div>:
          <button type="submit" value="files" disabled={pending||!picked.length}>Upload files</button>}
        <ul>{files.map(file=><li key={file.id} data-selected={file.file_name===fileName}><button type="button" onClick={()=>void download(file,true)}>{file.file_name}</button>
          <button type="button" onClick={()=>void download(file)}>Download {file.file_name}</button></li>)}</ul>
      </section>
    </form>
    {preview&&<section aria-label="Attachment preview"><h3>{preview.name}</h3>
      <button type="button" onClick={()=>setPreview(undefined)}>Close preview</button>
      {preview.mime==='application/pdf'?<iframe title={preview.name} src={preview.url} sandbox=""/>:
        <img src={preview.url} alt={preview.name} style={{maxWidth:'100%'}}/>}
    </section>}
  </section>
}

export function WorkspaceTabs({tab,onChange,items=workspaceTabs,unread=false}:{
  tab:WorkspaceTab;onChange:(tab:WorkspaceTab)=>void;items?:readonly WorkspaceTab[];unread?:boolean
}){
  return <div className="tabs" aria-label="Workspace sections">
    {items.map(name=><button type="button" key={name} aria-pressed={tab===name} onClick={()=>onChange(name)}>{name}{name==='Chat'&&unread&&<span aria-label="Unread chat"> ●</span>}</button>)}
  </div>
}

export function ConnectedWorkspaces({db,email,selected,choose,messageId,fileName,state,taskActions,capture,reload,unread,activityChanged,taskOpen,openThread}:{
  db:SupabaseClient;email:string;selected:string;choose:(id:string)=>void;messageId?:string;fileName?:string;
  state:State;taskActions:ManagementActions;taskOpen?:boolean;openThread?:(task:string,message:string)=>void;unread:boolean;activityChanged:()=>void;
  capture:(pad:Pad,lines:string[],parent?:string,spaceTask?:{space:string;message?:string})=>Promise<{remainder:string}>;reload:()=>Promise<void>
}){
  const [railOpen,setRailOpen]=useState(true)
  const [railWidth,setRailWidth]=useState(38)
  const directoryRevision=state.directory?.workspaces.map(space=>space.id).sort().join(',')
  const [spaces,setSpaces]=useState<Space[]>()
  const [spaceRevision,setSpaceRevision]=useState(0)
  const [visited,setVisited]=useState<string[]>([])
  const [name,setName]=useState('')
  const [creating,setCreating]=useState(false)
  const [createError,setCreateError]=useState('')
  const [canCreate,setCanCreate]=useState(false)
  const workspaceSubmission=useRef<{name:string;id:string}|undefined>(undefined)
  const [members,setMembers]=useState<string[]>([])
  const [admin,setAdmin]=useState(false)
  const [memberEmail,setMemberEmail]=useState('')
  const [memberError,setMemberError]=useState('')
  const [memberRevision,setMemberRevision]=useState(0)
  const [programme,setProgramme]=useState<{id:string;label:string;starts:string|null;finish:string|null}[]>([])
  const [programmeError,setProgrammeError]=useState(false)
  const [search,setSearch]=useState('')
  const [tab,setTab]=useState<WorkspaceTab>('Work')
  const [error,setError]=useState(false)
  const [linked,setLinked]=useState<{space:string;ids:string[]}>()
  const [linkError,setLinkError]=useState(false)
  const [drafts,setDrafts]=useState<Partial<Record<string,{text:string;parent:string;message?:string}>>>({})
  const {text,parent,message}=drafts[selected]||{text:'',parent:''}
  function updateDraft(changes:Partial<{text:string;parent:string;message:string|undefined}>){
    setDrafts(current=>({...current,[selected]:{text:'',parent:'',...current[selected],...changes}}))
  }
  const [busy,setBusy]=useState(false)
  const refreshRevision=useRefreshRevision(true)
  const [linkRevision,setLinkRevision]=useState(0)
  useEffect(()=>{if(fileName)setTab('Files');else if(messageId)setTab('Chat')},[messageId,fileName])
  useEffect(()=>{
    let active=true
    void db.from('centurian_spaces').select('id,name').order('name').then(result=>{
      if(active){setError(Boolean(result.error));setSpaces(result.data||[])}
    })
    return ()=>{active=false}
  },[db,spaceRevision,refreshRevision,directoryRevision])
  useEffect(()=>{
    let active=true
    void Promise.all([db.from('beta_settings').select('creation_enabled').maybeSingle(),db.rpc('task_admin',{}, {get:true})])
      .then(([settings,role])=>{if(active){setCanCreate(settings.data?.creation_enabled===true);setAdmin(role.data===true)}})
    return ()=>{active=false}
  },[db])
  async function createWorkspace(event:FormEvent){
    event.preventDefault()
    const label=name.trim()
    if(!label||creating)return
    if(workspaceSubmission.current?.name!==label)workspaceSubmission.current={name:label,id:crypto.randomUUID()}
    const {id}=workspaceSubmission.current
    setCreating(true);setCreateError('')
    try{
      const result=await db.rpc('create_notebook_workspace',{p_id:id,p_name:label})
      if(result.error||typeof result.data!=='string'){setCreateError(result.error?.message||'Could not confirm workspace creation.');return}
      workspaceSubmission.current=undefined
      setName('');setTab('Work');choose(result.data)
      setSpaceRevision(value=>value+1)
      try{await reload()}catch{setCreateError('Workspace saved. Refresh tasks to access the updated register.')}
    }finally{setCreating(false)}
  }
  const space=spaces?.find(space=>space.id===selected)
  useEffect(()=>{
    if(!space)return
    let active=true
    setLinkError(false)
    void db.from('centurian_space_tasks').select('task_id').eq('space_id',space.id).then(result=>{
      if(active){
        setLinkError(Boolean(result.error))
        setLinked({space:space.id,ids:result.data?.map(row=>row.task_id)||[]})
      }
    })
    return ()=>{active=false}
  },[db,space?.id,linkRevision,refreshRevision,state.tasks&&Object.keys(state.tasks).sort().join(',')])
  useEffect(()=>{
    if(!space)return
    setVisited(current=>current.includes(space.id)?current:[...current,space.id])
  },[space])
  useEffect(()=>{
    if(!space||tab!=='Details')return
    let active=true
    setMembers([]);setMemberError('')
    void db.from('centurian_space_members').select('email').eq('space_id',space.id).order('email').then(result=>{
      if(active){setMemberError(result.error?'Could not load workspace members.':'');setMembers(result.data?.map(row=>row.email)||[])}
    })
    return ()=>{active=false}
  },[db,space,tab,memberRevision])
  async function changeMembership(address:string,remove=false){
    if(!space||!admin||!address)return
    setMemberError('')
    const result=remove?await db.from('centurian_space_members').delete().eq('space_id',space.id).eq('email',address):
      await db.from('centurian_space_members').insert({space_id:space.id,email:address})
    if(result.error){setMemberError(result.error.message);return}
    setMemberEmail('');setMemberRevision(value=>value+1)
  }
  useEffect(()=>{
    if(!space||tab!=='Programme')return
    let active=true
    setProgramme([]);setProgrammeError(false)
    void db.from('beta_programme').select('id,label,starts,finish').eq('project_id',space.id).order('position').then(result=>{
      if(active){setProgrammeError(Boolean(result.error));setProgramme(result.data||[])}
    })
    return ()=>{active=false}
  },[db,space,tab])
  const formal=state.directory?.workspaces.find(item=>item.id===selected)
  const ids=new Set(linked?.space===selected?linked.ids:[])
  const tasks=Object.values(state.tasks).filter(task=>task.workspace===selected||ids.has(task.id))
  return <section className="simple-view" aria-label="Workspaces">
    <h1>Workspaces</h1>
    {canCreate&&<form onSubmit={createWorkspace}>
      <label>New workspace name <input value={name} maxLength={200} disabled={creating} onChange={event=>setName(event.target.value)}/></label>
      <button type="submit" disabled={creating||!name.trim()}>Create workspace</button>
    </form>}
    {createError&&<p role="alert">{createError}</p>}
    <label>Find workspace <input type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label>
    <label>Workspace <select aria-label="Workspace" value={selected} onChange={event=>{choose(event.target.value);setTab('Work')}}>
      <option value="">Choose a workspace</option>
      {spaces?.filter(item=>item.id===selected||item.name.toLowerCase().includes(search.trim().toLowerCase()))
        .map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    {error&&<p role="alert">Could not load workspaces.</p>}
    {spaces&&selected&&!space&&<p role="status">This workspace is unavailable or you do not have access.</p>}
    {space&&<div className="workspace-layout" data-rail={railOpen&&!taskOpen} style={{'--collaboration-width':railWidth+'%'} as React.CSSProperties}><div className="workspace-register">
      <div className="register-tools"><button type="button" aria-expanded={railOpen} onClick={()=>setRailOpen(open=>!open)}>
        {railOpen?'Collapse collaboration':'Show collaboration'}</button></div>
      <header className="workspace-heading"><h2>{formal?.name||space.name}</h2></header><WorkspaceTabs tab={tab} onChange={value=>{setTab(value);if(value==='Chat'||value==='Files')setRailOpen(true)}} unread={unread}/>
      {tab!=='Programme'&&tab!=='Details'&&<>
        {linkError&&<p role="alert">Could not load linked tasks.</p>}
        <ManagementWork key={selected} state={state} actions={taskActions} workspace={selected} taskIds={[...ids]} saveAction={async (line,master)=>{
          const result=await capture({id:'workspace:'+selected,mode:'automatic',filter:{...emptyFilter(),workspace:selected}} as Pad,
            [line],master,!formal?{space:selected}:undefined)
          if(!result.remainder)setLinkRevision(value=>value+1)
          return result.remainder
        }}/>
        {<form className="discussion-form" onSubmit={async event=>{
          event.preventDefault()
          if(busy||!text.trim())return
          setBusy(true)
          try{
            const result=await capture({id:'workspace:'+selected,mode:'automatic',filter:{...emptyFilter(),workspace:selected}} as Pad,
              message?[text.trim()]:text.split(/\r?\n/),parent||undefined,
              !formal||message?{space:selected,message}:undefined)
            updateDraft({text:result.remainder,message:result.remainder?message:undefined})
            setLinkRevision(value=>value+1)
          }finally{setBusy(false)}
        }}>
          <label>Action<textarea aria-label="Action" value={text} disabled={busy} onChange={event=>updateDraft({text:event.target.value})}/></label>
          {message&&<p>Creating from a chat message <button type="button" onClick={()=>updateDraft({message:undefined})}>Remove message reference</button></p>}
          <label>Master task<select value={parent} onChange={event=>updateDraft({parent:event.target.value})}>
            <option value="">New master or standalone task</option>
            {tasks.filter(task=>formal&&!message?task.workspace===selected:ids.has(task.id)).map(task=><option key={task.id} value={task.id}>{task.text}</option>)}
          </select></label><button type="submit" disabled={busy||!text.trim()}>Add action</button>
        </form>}
      </>}
      {tab==='Programme'&&<section aria-label="Programme"><h3>Programme</h3>
        {programmeError?<p role="alert">Could not load the programme.</p>:<ul>
          {programme.map(item=><li key={item.id}>{item.label} · {item.starts||'Undated'} to {item.finish||'Undated'}</li>)}
        </ul>}
        <p>Programme editing is pending in Next.</p>
      </section>}
      {tab==='Details'&&<><p>{formal?.detail||'Project space'}</p><h3>Members</h3>
        {memberError&&<p role="alert">{memberError}</p>}
        <ul>{members.map(member=><li key={member}>{member}{admin&&<button type="button"
          onClick={()=>void changeMembership(member,true)}>Remove {member}</button>}</li>)}</ul>
        {admin&&<form onSubmit={event=>{event.preventDefault();void changeMembership(memberEmail.trim().toLowerCase())}}>
          <label>Member email <input type="email" required value={memberEmail} onChange={event=>setMemberEmail(event.target.value)}/></label>
          <button type="submit">Add member</button>
        </form>}
      </>}
    </div><aside className="workspace-collaboration" aria-label="Workspace collaboration" hidden={!railOpen||taskOpen}>
      <label>Collaboration panel width<input type="range" min={28} max={55} value={railWidth} onChange={event=>setRailWidth(Number(event.target.value))}/></label>
    {tab==='Chat'&&space&&<details open={tasks.length<10} className="workspace-threads" aria-label="Project task threads">
      <summary>Browse task threads</summary>
      <ul>{tasks.map(task=><li key={task.id}><button type="button" onClick={()=>taskActions.discuss?.(task.id)}>{task.text}</button></li>)}</ul>
    </details>}
    {visited.filter(id=>spaces?.some(space=>space.id===id)).map(id=>
      <div key={id} hidden={id!==selected}>
        <ConnectedDiscussion db={db} email={email} kind="space" target={id} visible={id===selected&&railOpen&&!taskOpen} activityChanged={activityChanged} taskIds={id===selected?tasks.map(task=>task.id):undefined} openThread={openThread}
          messageId={id===selected?messageId:undefined} fileName={id===selected?fileName:undefined}
          convert={id===selected?source=>{updateDraft({message:source.id,text:text.trim()?text:source.body});setTab('Work')}:undefined} section={tab==='Files'?'Files':'Chat'}/>
      </div>)}
    </aside></div>}
  </section>
}

async function readNotifications(load:(from:number,to:number)=>PromiseLike<{data:Notification[]|null;error:unknown}>){
  const pageSize=100
  const items:Notification[]=[]
  for(let offset=0;;offset+=pageSize){
    const result=await load(offset,offset+pageSize-1)
    if(result.error||!result.data)throw new Error('Could not load notifications.')
    items.push(...result.data)
    if(result.data.length<pageSize)return items
  }
}

export function ConnectedTaskHistory({db,task}:{db:SupabaseClient;task:string}){
  const [entries,setEntries]=useState<{id:number;actor:string|null;event:string;occurred_at:string;changes:Record<string,unknown>}[]>()
  const [error,setError]=useState(false)
  useEffect(()=>{
    let active=true
    void db.from('task_history').select('id,actor,event,occurred_at,changes').eq('task_id',task)
      .order('occurred_at',{ascending:false}).order('id',{ascending:false}).limit(200).then(result=>{
        if(active){setError(Boolean(result.error));setEntries(result.data||[])}
      })
    return ()=>{active=false}
  },[db,task])
  if(error)return <p role="alert">Task history could not be loaded.</p>
  if(!entries)return <p role="status">Loading task history…</p>
  return entries.length?<ol className="messages">{entries.map(entry=><li key={entry.id}>
    <details><summary>{entry.event} · {entry.actor||'System'} · <time dateTime={entry.occurred_at}>
      {new Date(entry.occurred_at).toLocaleString('en-GB')}</time></summary>
      <dl>{Object.entries(entry.changes||{}).map(([field,value])=><div key={field}><dt>{field}</dt>
        <dd style={{overflowWrap:'anywhere'}}>{JSON.stringify(value)}</dd></div>)}</dl>
    </details>
  </li>)}</ol>:<p>No recorded task history.</p>
}

export function ConnectedInbox({db,email,taskLabels,openTask,openMessage,onUnread,readingRevision,state,review}:{
  db:SupabaseClient;email:string;taskLabels:Map<string,string>;readingRevision:number;state:State;review:ReactNode;openTask:(id:string,message?:string)=>void;
  openMessage:(space:string,message:string)=>void;onUnread:(count:number)=>void
}){
  const [items,setItems]=useState<Notification[]>([])
  const [unreadOnly,setUnreadOnly]=useState(true)
  const [filter,setFilter]=useState('')
  const [selection,setSelection]=useState('')
  const [preview,setPreview]=useState('')
  const [readingFiles,setReadingFiles]=useState<ProjectFile[]>([])
  const [replyDrafts,setReplyDrafts]=useState<Record<string,string>>({})
  const replySubmission=useRef<{message:string;body:string;id:string}|undefined>(undefined)
  const [snoozes,setSnoozes]=useState<Record<string,string>>({})
  const activeItem=items.find(item=>item.kind+item.id===selection&&(!item.task||taskLabels.has(item.task)))
  const [error,setError]=useState(false)
  const [saving,setSaving]=useState('')
  const [revision,setRevision]=useState(0)
  const refresh=()=>setRevision(value=>value+1)
  const refreshRevision=useRefreshRevision(true)
  useEffect(()=>{
    let active=true
    void db.from('centurian_inbox_snoozes').select('notification_key,until_at').then(({data})=>{
      if(active)setSnoozes(Object.fromEntries((data||[]).map(row=>[row.notification_key,row.until_at])))
    })
    return ()=>{active=false}
  },[db,revision,refreshRevision])
  useEffect(()=>{
    if(!activeItem||activeItem.kind==='Allocation')return
    let active=true
    const table=activeItem.space?'centurian_project_files':'centurian_task_files'
    void Promise.all([
      db.from('centurian_messages').select('body').eq('id',activeItem.target).maybeSingle(),
      db.from(table).select('file_name,object_path').eq('message_id',activeItem.target).limit(20)
    ]).then(([message,files])=>{
      if(!active)return
      setPreview(message.data?.body||'Message unavailable')
      setReadingFiles((files.data||[]).map(file=>({...file,id:file.object_path,bucket:activeItem.space?spaceBucket:taskBucket})))
    })
    return ()=>{active=false}
  },[db,activeItem])
  async function downloadReadingFile(file:ProjectFile){
    if(!file.bucket)return
    const {data,error}=await db.storage.from(file.bucket).download(file.object_path)
    if(error){setError(true);return}
    const href=URL.createObjectURL(data)
    const link=document.createElement('a')
    link.href=href;link.download=file.file_name;link.click()
    window.setTimeout(()=>URL.revokeObjectURL(href),1000)
  }
  async function snooze(item:Notification){
    const key=item.kind+item.id
    const until=new Date(Date.now()+3600000).toISOString()
    const {error}=await db.from('centurian_inbox_snoozes').upsert({notification_key:key,until_at:until},{onConflict:'user_id,notification_key'})
    if(error){setError(true);return}
    setSnoozes(current=>({...current,[key]:until}));setSelection('')
  }
  useEffect(()=>{
    let active=true
    void Promise.allSettled([
      readNotifications(async (from,to)=>{
        const result=await db.from('centurian_discussion_reply_notifications').select('message_id,task_id,space_id,author,created_at,read_at')
          .order('created_at',{ascending:false}).order('message_id').range(from,to)
        return {...result,data:result.data?.map(row=>({...row,id:row.message_id,target:row.message_id,
          task:row.task_id||undefined,space:row.space_id||undefined,kind:'Reply' as const}))||null}
      }),
      readNotifications(async (from,to)=>{
        const result=await db.from('task_notifications').select('id,task_id,created_at,read_at').eq('recipient',email)
          .order('created_at',{ascending:false}).order('id').range(from,to)
        return {...result,data:result.data?.map(row=>({...row,target:row.task_id,kind:'Allocation' as const}))||null}
      }),
      readNotifications(async (from,to)=>{
        const result=await db.from('centurian_task_mentions').select('message_id,task_id,author,created_at,read_at').eq('recipient',email)
          .order('created_at',{ascending:false}).order('message_id').range(from,to)
        return {...result,data:result.data?.map(row=>({...row,id:row.message_id,target:row.message_id,task:row.task_id,kind:'Task mention' as const}))||null}
      }),
      readNotifications(async (from,to)=>{
        const result=await db.from('centurian_chat_mentions').select('message_id,space_id,author,created_at,read_at').eq('recipient',email)
          .order('created_at',{ascending:false}).order('message_id').range(from,to)
        return {...result,data:result.data?.map(row=>({...row,id:row.message_id,target:row.message_id,space:row.space_id,kind:'Mention' as const}))||null}
      })
    ]).then(results=>{
      if(!active)return
      setError(results.some(result=>result.status==='rejected'))
      setItems(results.flatMap(result=>result.status==='fulfilled'?result.value:[])
        .sort((a,b)=>b.created_at.localeCompare(a.created_at)))
    })
    return ()=>{active=false}
  },[db,email,revision,refreshRevision,readingRevision])
  useEffect(()=>{
    onUnread(items.filter(item=>!item.read_at&&(!item.task||taskLabels.has(item.task))).length)
  },[items,taskLabels,onUnread])
  async function markRead(item:Notification,read=true){
    setSaving(item.id)
    const read_at=read?new Date().toISOString():null
    const query=item.kind==='Allocation'?db.from('task_notifications').update({read_at}).eq('id',item.id):
      item.kind==='Task mention'?db.from('centurian_task_mentions').update({read_at}).eq('message_id',item.id).eq('task_id',item.task):
      db.from('centurian_chat_mentions').update({read_at}).eq('message_id',item.id).eq('space_id',item.space)
    try{
      const result=item.kind==='Reply'?await db.from('centurian_discussion_reply_notifications').update({read_at})
        .eq('message_id',item.id):await query.eq('recipient',email)
      if(result.error){setError(true);return}
      refresh()
    }finally{setSaving('')}
  }
  async function sendReply(item:Notification){
    const body=replyDrafts[item.id]?.trim()
    if(!body||saving)return
    if(replySubmission.current?.message!==item.id||replySubmission.current.body!==body){
      replySubmission.current={message:item.id,body,id:crypto.randomUUID()}
    }
    const id=replySubmission.current.id
    setSaving(item.id);setError(false)
    try{
      if(item.space){
        const response=await db.rpc('centurian_send_to_space',{p_space:item.space,p_submission:id,p_body:body,p_files:[],p_reply:item.target})
        if(response.error||response.data!==id)throw new Error('Reply delivery could not be confirmed.')
      }else if(item.task){
        const response=await db.from('centurian_messages').insert({id,task_id:item.task,body,reply_to:item.target})
        if(response.error){
          const saved=await db.from('centurian_messages').select('id').eq('id',id).eq('task_id',item.task)
            .eq('author',email).eq('body',body).maybeSingle()
          if(!saved.data||saved.error)throw response.error
        }
      }else return
      replySubmission.current=undefined
      setReplyDrafts(current=>({...current,[item.id]:''}))
    }catch{setError(true)}
    finally{setSaving('')}
  }
  function title(item:Notification){
    if(item.kind==='Reply')return 'Followed reply · '+(taskLabels.get(item.task||'')||item.author||'Workspace')
    return item.kind==='Mention'?'Workspace mention from '+item.author:item.kind==='Task mention'?
      'Task mention · '+(taskLabels.get(item.task||'')||'Task unavailable'):'Task allocation · '+(taskLabels.get(item.target)||'Task unavailable')
  }
  function open(item:Notification){
    if(item.space)openMessage(item.space,item.target)
    else openTask(item.task||item.target,item.task?item.target:undefined)
  }
  const displayed=items.filter(item=>(!item.task||taskLabels.has(item.task))&&(!unreadOnly||!item.read_at)&&
    (!filter||(filter==='Allocation'?item.kind==='Allocation':filter==='Mentions'&&item.kind!=='Allocation'))&&
    (!snoozes[item.kind+item.id]||Date.parse(snoozes[item.kind+item.id])<=Date.now()))
  const requests=Object.values(state.tasks).filter(task=>task.requester==='Me'&&task.owner!=='Me')
  const grouped=new Map<string,Notification[]>()
  for(const item of displayed){
    const key=item.task?'task:'+item.task:item.space?'space:'+item.space:'task:'+item.target
    const group=grouped.get(key)||[]
    group.push(item);grouped.set(key,group)
  }
  function itemRow(item:Notification){
    return <li key={item.kind+item.id} data-unread={!item.read_at} data-selected={selection===item.kind+item.id}>
      <button type="button" onClick={()=>{setPreview('');setReadingFiles([]);setSelection(item.kind+item.id)}}>{title(item)}</button>
      <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</time>
    </li>
  }
  return <section className="simple-view" aria-label="Inbox">
    <header className="section-heading"><div><h1>Inbox</h1><p>Messages, allocations and decisions</p></div><button type="button" onClick={refresh}>Refresh inbox</button></header>
    <div className="tabs inbox-categories">
      {[['','All notifications'],['Mentions','Messages & Mentions'],['Allocation','New Allocations'],['Requests','My Requests'],['Review','For Review']].map(([value,label])=>
        <button type="button" key={value} aria-pressed={filter===value} onClick={()=>{setFilter(value);setSelection('')}}>{label}</button>)}
    </div>
    {error&&<p role="alert">Could not load or update some notifications.</p>}
    <div hidden={filter!=='Review'}>{review}</div>
    {filter==='Review'?null:filter==='Requests'?<ul className="inbox">{requests.map(task=>
      <li key={task.id}><button type="button" onClick={()=>openTask(task.id)}>{task.text}</button>
        <span className={'chip'+(!task.done&&task.due&&task.due<today()?' overdue':'')}>{task.done?'Complete':task.due&&task.due<today()?'Overdue':'Open'}</span></li>)}</ul>:
    <div className="inbox-layout">
      <div>
        <label className="check-label"><input type="checkbox" checked={unreadOnly} onChange={event=>setUnreadOnly(event.target.checked)}/>Unread only</label>
        {!displayed.length&&<p>No notifications in this view.</p>}
        <ol className="inbox">{[...grouped].flatMap(([key,group])=>group.length===1?[itemRow(group[0])]:[
          itemRow(group[0]),
          <li className="inbox-related" key={key}><details><summary>{group.length-1} related events</summary>
            <ol className="inbox">{group.slice(1).map(itemRow)}</ol>
          </details></li>
        ])}</ol>
      </div>
      <section className="inbox-reader" aria-label="Reading pane">
        {activeItem?<><span className="chip">{activeItem.kind}</span><h2>{title(activeItem)}</h2>
          <time dateTime={activeItem.created_at}>{new Date(activeItem.created_at).toLocaleString('en-GB')}</time>
          {activeItem.kind!=='Allocation'&&<><p className="message-body">{preview||'Loading message…'}</p>
            {readingFiles.length>0&&<div className="button-pair" aria-label="Message attachments">{readingFiles.map(file=>
              <button type="button" key={file.id} onClick={()=>void downloadReadingFile(file)}>Download {file.file_name}</button>)}</div>}
            <form className="discussion-form" onSubmit={event=>{event.preventDefault();void sendReply(activeItem)}}>
              <label>Quick reply<textarea value={replyDrafts[activeItem.id]||''} disabled={Boolean(saving)}
                onChange={event=>setReplyDrafts(current=>({...current,[activeItem.id]:event.target.value}))}/></label>
              <button type="submit" disabled={Boolean(saving)||!replyDrafts[activeItem.id]?.trim()}>Send reply</button>
            </form></>}
          <div className="button-pair">
            <button type="button" className="primary" onClick={()=>open(activeItem)}>{activeItem.kind==='Allocation'?'Open task':'Open conversation'}</button>
            <button type="button" disabled={Boolean(saving)} onClick={()=>void markRead(activeItem,!activeItem.read_at)}>
              {activeItem.read_at?'Mark unread':'Mark read'}</button>
            <button type="button" onClick={()=>void snooze(activeItem)}>Snooze for 1 hour</button>
          </div>
        </>:<p>Select an item to read it here.</p>}
      </section>
    </div>}
  </section>
}
