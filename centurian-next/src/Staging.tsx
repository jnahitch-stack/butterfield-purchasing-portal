import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import ConnectedDesk from './ConnectedDesk'
import { createStagingClient, readRegister, type Register, type RegisterTask } from './stagingService'

type Filters = {scope:string;person:string;job:string;status:string;query:string}
const initial = {scope:'mine',person:'',job:'',status:'',query:''}
const assignee=(t:RegisterTask)=>t.owner?.toLowerCase()||(t.personnel_id?'person:'+t.personnel_id:'')
const project=(t:RegisterTask)=>t.project_id||'legacy:'+t.project

function RegisterView({register}:{register:Register}) {
  const [filters,setFilters]=useState<Filters>(initial)
  const change=(key:keyof Filters,value:string)=>setFilters(previous=>({...previous,[key]:value}))
  const people=new Map(register.tasks.map(task=>[assignee(task)||'@unallocated',task.ownerLabel]))
  const projects=new Map(register.tasks.map(task=>[project(task),task.projectLabel]))
  const visible=new Map(register.tasks.map(task=>[task.id,task]))
  const term=filters.query.trim().toLowerCase()
  const matching=new Set(register.tasks.filter(task=>
    (filters.scope==='all'||task.owner?.toLowerCase()===register.email)
    &&(!filters.person||(assignee(task)||'@unallocated')===filters.person)
    &&(!filters.job||project(task)===filters.job)
    &&(!filters.status||task.status===filters.status)
    &&(!term||[task.description,task.projectLabel,task.ownerLabel].join(' ').toLowerCase().includes(term))).map(task=>task.id))
  const included=new Set(matching)
  for(const id of matching){
    let parent=visible.get(id)?.parent_id
    while(parent&&visible.has(parent)&&!included.has(parent)){
      included.add(parent);parent=visible.get(parent)?.parent_id
    }
  }
  const tree=new Map<string|null,RegisterTask[]>()
  for(const task of register.tasks.filter(task=>included.has(task.id))){
    const key=task.parent_id&&included.has(task.parent_id)?task.parent_id:null
    const group=tree.get(key)||[];group.push(task);tree.set(key,group)
  }
  const seen=new Set<string>()
  function renderRows(tasks:RegisterTask[],nested=false){
    return <ul className={'staging-tasks'+(nested?' staging-children':'')}>{tasks.map(task=>{
      if(seen.has(task.id))return null
      seen.add(task.id)
      const children=tree.get(task.id)||[]
      const context=!matching.has(task.id)
      return <li key={task.id} data-task-id={task.id}>
        <div className="staging-task"><strong>{task.description}</strong><div className="task-meta">
          <span className="chip">{task.projectLabel}</span>
          <span className="chip">{context?'Master task context':task.ownerLabel}</span>
          {!context&&<><span className="chip">{task.department}</span><span className="chip">{task.status}</span>
          <span className="chip">{task.priority}</span>{(task.due||task.follows_programme)&&
            <span className="chip">{task.due||'Undated'}{task.follows_programme?' · Programme controlled':''}</span>}</>}
        </div></div>
        {children.length>0&&renderRows(children,true)}
      </li>
    })}</ul>
  }
  const roots=renderRows(tree.get(null)||[])
  // A malformed legacy cycle has no natural root; render each remaining row once.
  const remainder=renderRows(register.tasks.filter(task=>included.has(task.id)&&!seen.has(task.id)))
  return <>
    <div className="filters staging-filters">
      <label>Scope<select aria-label="Scope" value={filters.scope} onChange={event=>change('scope',event.target.value)}>
        <option value="mine">My work</option><option value="all">All visible tasks</option></select></label>
      <label>Person<select aria-label="Person" value={filters.person} onChange={event=>change('person',event.target.value)}>
        <option value="">Everyone</option>{[...people].sort((a,b)=>a[1].localeCompare(b[1])).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
      <label>Project<select aria-label="Project" value={filters.job} onChange={event=>change('job',event.target.value)}>
        <option value="">All projects</option>{[...projects].sort((a,b)=>a[1].localeCompare(b[1])).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
      <label>Status<select aria-label="Status" value={filters.status} onChange={event=>change('status',event.target.value)}>
        <option value="">All statuses</option>{[...new Set(register.tasks.map(task=>task.status))].sort().map(status=><option key={status}>{status}</option>)}</select></label>
      <label>Search tasks<input type="search" value={filters.query} onChange={event=>change('query',event.target.value)}/></label>
      <button type="button" onClick={()=>setFilters(initial)}>Clear filters</button>
    </div>
    <section className="staging-register" aria-label="Staging task register">
      <header><h2>My Notebook</h2><span className="chip">{matching.size} matching</span></header>
      {matching.size?<>{roots}{remainder}</>:<p className="quiet-copy">No tasks match this scope or filter.</p>}
    </section>
  </>
}

export default function Staging({desk=false,live=false}:{desk?:boolean;live?:boolean}){
  const [client,setClient]=useState<SupabaseClient>()
  const origin=useRef('')
  const [register,setRegister]=useState<Register>()
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [setup,setSetup]=useState('Connecting to Centurian…')
  const [invite,setInvite]=useState(()=>live?new URLSearchParams(location.hash.slice(1)).get('invite'):null)
  const [recovery,setRecovery]=useState(false)
  const [requestReset,setRequestReset]=useState(false)
  const operation=useRef(0)
  const loadVersion=useRef(0)
  const refreshingInBackground=useRef(false)
  useEffect(()=>{
    let active=true
    createStagingClient(live).then(async result=>{
      const callback=new URL(location.href)
      const code=live&&callback.searchParams.get('recover')==='1'?callback.searchParams.get('code'):null
      if(code){
        const exchanged=await result.db.auth.exchangeCodeForSession(code)
        callback.searchParams.delete('code')
        callback.searchParams.delete('recover')
        history.replaceState(null,'',callback)
        if(active){
          if(exchanged.error||!('redirectType' in exchanged.data)||exchanged.data.redirectType!=='PASSWORD_RECOVERY')setNotice('This recovery link is unavailable. Request a new link from this browser.')
          else setRecovery(true)
        }
      }
      if(live&&!invite&&!code&&(await result.db.auth.getSession()).data.session){
        try{
          const current=await readRegister(result.db,true)
          if(active)setRegister(current)
        }catch(error){
          if(active)setNotice(error instanceof Error?error.message:'Could not restore your session.')
        }
      }
      if(active){origin.current=result.origin;setClient(result.db);setSetup('')}
    }).catch(error=>{
      if(active)setSetup(error instanceof Error?error.message:'Staging configuration is unavailable.')
    })
    return ()=>{active=false}
  },[])
  async function load(db:SupabaseClient,request:number){
    const version=++loadVersion.current
    const result=await readRegister(db,live)
    if(operation.current===request&&loadVersion.current===version)setRegister(result)
  }
  const connectedEmail=register?.email
  useEffect(()=>{
    if((!desk&&!live)||!client||!connectedEmail||busy)return
    let active=true
    async function reconcile(){
      if(!client||refreshingInBackground.current||document.visibilityState!=='visible')return
      const request=operation.current
      const version=++loadVersion.current
      refreshingInBackground.current=true
      try{
        const next=await readRegister(client,live)
        if(active&&operation.current===request&&loadVersion.current===version)setRegister(next)
      }catch{
        if(active&&operation.current===request&&loadVersion.current===version){
          setRegister(undefined)
          setNotice('Access could not be verified. Sign in again to reopen the notebook.')
          await client.auth.signOut({scope:'local'}).catch(()=>{})
        }
      }finally{refreshingInBackground.current=false}
    }
    const interval=window.setInterval(()=>void reconcile(),30000)
    return ()=>{active=false;window.clearInterval(interval)}
  },[client,connectedEmail,desk,live,busy])
  async function signIn(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!client||busy)return
    const form=event.currentTarget
    const data=new FormData(form)
    const request=++operation.current
    setBusy(true);setNotice('')
    try{
      const response=await client.auth.signInWithPassword({email:String(data.get('email')),password:String(data.get('password'))})
      form.reset()
      if(response.error)throw new Error(live?'Sign-in failed. Check your email and password.':'Staging sign-in failed. Check the staging account.')
      await load(client,request)
    }catch(error){
      await client.auth.signOut({scope:'local'}).catch(()=>{})
      setNotice(error instanceof Error?error.message:'Staging sign-in failed.')
    }finally{setBusy(false)}
  }
  async function sendRecovery(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!client||busy)return
    const address=String(new FormData(event.currentTarget).get('email')).trim().toLowerCase()
    const redirect=new URL(location.pathname,location.origin)
    redirect.searchParams.set('recover','1')
    setBusy(true)
    try{
      await client.auth.resetPasswordForEmail(address,{redirectTo:redirect.href})
    }finally{
      setNotice('If the address is eligible, a recovery link will be sent. Open it in this browser.')
      setBusy(false)
    }
  }
  async function activate(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!client||(!invite&&!recovery)||busy)return
    const data=new FormData(event.currentTarget)
    const password=String(data.get('password'))
    if(password!==data.get('confirm')){setNotice('Passwords must match.');return}
    setBusy(true);setNotice('')
    try{
      if(invite){
        const verified=await client.auth.verifyOtp({token_hash:invite,type:'invite'})
        if(verified.error||!verified.data.user)throw new Error('The invitation is invalid or has expired.')
      }
      const updated=await client.auth.updateUser({password})
      if(updated.error)throw new Error('Could not set the account password.')
      history.replaceState(null,'',location.pathname+location.search)
      setInvite(null)
      setRecovery(false)
      await load(client,++operation.current)
    }catch(error){
      if(!recovery)await client.auth.signOut({scope:'local'}).catch(()=>{})
      setNotice(error instanceof Error?error.message:'Could not set the password.')
    }finally{setBusy(false)}
  }
  async function refresh(){
    if(!client||busy)return
    const request=++operation.current
    setBusy(true);setNotice('')
    try{await load(client,request)}
    catch(error){setRegister(undefined);await client.auth.signOut({scope:'local'}).catch(()=>{});setNotice(error instanceof Error?error.message:'Could not refresh tasks.')}
    finally{setBusy(false)}
  }
  async function logout(){
    operation.current++;setRegister(undefined)
    if(client)await client.auth.signOut({scope:'local'}).catch(()=>{})
  }
  if(desk&&register&&client)return <ConnectedDesk key={register.email} db={client} origin={origin.current} register={register}
    reload={async()=>{const request=operation.current;await load(client,request)}} notice={setNotice}
    status={notice} refresh={refresh} logout={logout} busy={busy}/>
  return <>
    <header className="topbar"><div className="brand"><span className="brand-mark" aria-hidden="true">C</span>Centurian Next</div><strong>{live?(desk?'Work Management':'Recovery · Read-only task register'):desk?'Connected staging desk':'Read-only staging'}</strong></header>
    <main className={desk&&register?'connected-main':'staging-main'}>
      <h1>{live?'Task notebook':'Staging task notebook'}</h1>
      {setup?<p role="status">{setup}</p>:register?<>
        <div className="button-pair"><button type="button" disabled={busy} onClick={refresh}>Refresh tasks</button><button type="button" onClick={logout}>Sign out</button></div>
        <RegisterView register={register}/>
      </>:(invite||recovery)?<form className="staging-login" onSubmit={activate}>
        <h2>{recovery?'Set a new password':'Activate your account'}</h2>
        <label>Password<input name="password" type="password" autoComplete="new-password" minLength={12} required/></label>
        <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" minLength={12} required/></label>
        <button type="submit" className="primary" disabled={busy}>{recovery?'Set password':'Activate account'}</button>
      </form>:requestReset?<form className="staging-login" onSubmit={sendRecovery}>
        <h2>Reset your password</h2>
        <label>Email<input name="email" type="email" autoComplete="username" required/></label>
        <button type="submit" className="primary" disabled={busy}>Send recovery link</button>
        <button type="button" onClick={()=>{setRequestReset(false);setNotice('')}}>Back to sign in</button>
      </form>:<form className="staging-login" onSubmit={signIn}>
        <p>{live?'Sign in with your existing Centurian account.':'Use an account from the isolated staging project.'}</p>
        <label>Email<input name="email" type="email" autoComplete="username" required/></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required/></label>
        <button type="submit" className="primary" disabled={busy}>{busy?'Signing in…':live?'Sign in':'Sign in to staging'}</button>
        {live&&<button type="button" onClick={()=>{setRequestReset(true);setNotice('')}}>Forgot password?</button>}
      </form>}
      {notice&&<p role="alert">{notice}</p>}
    </main>
  </>
}
