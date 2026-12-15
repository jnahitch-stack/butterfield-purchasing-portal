import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

type Request={id:string;task_id:string;recipient:string;requester:string;kind:string;reason:string;
  acknowledged_at:string|null;resolved_at:string|null}

export function Accountability({db,email,task,openTask,onUnread}:{db:SupabaseClient;email:string;task?:string;
  openTask?:(id:string)=>void;onUnread?:(count:number)=>void}){
  const [rows,setRows]=useState<Request[]>([])
  const [options,setOptions]=useState<{token:string;label:string;kind:string}[]>([])
  const [recipient,setRecipient]=useState('')
  const [kind,setKind]=useState('Follow-up')
  const [reason,setReason]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [revision,setRevision]=useState(0)
  const submission=useRef<{id:string;signature:string}|undefined>(undefined)
  const reload=()=>setRevision(value=>value+1)
  useEffect(()=>{
    let active=true
    let query=db.from('centurian_accountability').select('*').order('created_at',{ascending:false})
    query=task?query.eq('task_id',task):query.eq('recipient',email)
    void query.then(({data,error})=>{
      if(!active)return
      if(error){setRows([]);return}
      setRows(data||[])
      onUnread?.((data||[]).filter(row=>!row.acknowledged_at).length)
    })
    return ()=>{active=false}
  },[db,email,task,revision,onUnread])
  useEffect(()=>{
    if(task)return
    const timer=window.setInterval(reload,30000)
    return ()=>window.clearInterval(timer)
  },[task])
  async function send(){
    if(!task||!recipient||!reason.trim()||busy)return
    const signature=JSON.stringify([task,recipient,kind,reason.trim()])
    if(submission.current?.signature!==signature)submission.current={id:crypto.randomUUID(),signature}
    setBusy(true);setError('')
    try{
      const {error}=await db.rpc('request_task_accountability',{p_id:submission.current.id,p_task:task,
        p_recipient:recipient+'@butterfieldsigns.co.uk',p_kind:kind,p_reason:reason.trim()})
      if(error){setError(error.message);return}
      submission.current=undefined
      setReason('');reload()
    }finally{setBusy(false)}
  }
  async function act(row:Request,resolve:boolean){
    setBusy(true);setError('')
    try{
      const {error}=await db.rpc('act_on_task_accountability',{p_id:row.id,p_task:row.task_id,p_resolve:resolve})
      if(error)setError(error.message)
      else reload()
    }finally{setBusy(false)}
  }
  return <section aria-label="Task requests" className="accountability">
    <h3>Task requests</h3>
    {task&&<details onToggle={event=>{
      if(event.currentTarget.open)void db.rpc('discussion_mention_options',{p_task:task,p_space:null}).then(({data,error})=>{
        if(error)setError('Could not load eligible recipients.')
        else setOptions((data||[]).filter((option:{kind:string})=>option.kind==='person'))
      })
    }}>
      <summary>Request follow-up, escalation or review</summary>
      <form className="discussion-form" onSubmit={event=>{event.preventDefault();void send()}}>
        <label>Request type <select value={kind} onChange={event=>setKind(event.target.value)}>
          <option>Follow-up</option><option>Escalation</option><option>Review</option>
        </select></label>
        <label>Request recipient <select value={recipient} onChange={event=>setRecipient(event.target.value)} required>
          <option value="">Choose a person</option>{options.map(option=><option key={option.token} value={option.token}>{option.label}</option>)}
        </select></label>
        <label>Reason<textarea value={reason} maxLength={4000} required onChange={event=>setReason(event.target.value)}/></label>
        <button type="submit" disabled={busy}>Send request</button>
      </form>
    </details>}
    {error&&<p role="alert">{error}</p>}
    {!rows.length&&<p>No requests.</p>}
    {rows.map(row=><article key={row.id} className="file-card">
      <div><strong>{row.kind}</strong> · {row.resolved_at?'Resolved':row.acknowledged_at?'Acknowledged':'Open'}<p>{row.reason}</p>
        <small>{row.requester===email?'To '+row.recipient:'From '+row.requester}</small></div>
      {openTask&&<button type="button" onClick={()=>openTask(row.task_id)}>Open task</button>}
      {row.recipient===email&&!row.resolved_at&&<>
        {!row.acknowledged_at&&<button type="button" disabled={busy} onClick={()=>void act(row,false)}>Acknowledge</button>}
        <button type="button" disabled={busy} onClick={()=>void act(row,true)}>Resolve request</button>
      </>}
    </article>)}
  </section>
}
