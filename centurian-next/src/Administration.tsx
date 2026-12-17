import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

const actions = {
  can_submit: 'Submit requests', can_view_own: 'View own submitted requests',
  can_view_unallocated: 'View unallocated tasks', can_edit_own: 'Update own tasks',
  can_complete: 'Complete tasks', can_review: 'Request review or escalation',
  can_subtasks: 'Create subtasks', can_allocate: 'Allocate within permitted departments',
  can_rfq: 'Access RFQs', can_rfp: 'Access RFPs'
} as const

type Person = { id: string; display_name: string; email: string | null }
type Member = { email: string; display_name: string; active: boolean; view_departments: string[]; edit_departments: string[] }
  & Record<keyof typeof actions, boolean>
type CatalogueEntry = { name: string; active: boolean; colour?: string }
type Catalogue = 'task_departments' | 'task_types'
type AdminData = { people: Person[]; members: Member[] } & Record<Catalogue,CatalogueEntry[]>

export function Administration({db,email,reload}:{db:SupabaseClient;email:string;reload:()=>Promise<void>}){
  const [data,setData]=useState<AdminData>()
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [invite,setInvite]=useState<{email:string;url:string}>()

  async function read(){
    const [people,members,departments,types]=await Promise.all([
      db.from('task_personnel').select('id,display_name,email').order('display_name'),
      db.from('task_members').select('*').order('display_name'),
      db.from('task_departments').select('name,active,colour').order('name'),
      db.from('task_types').select('name,active').order('name')
    ])
    for(const result of [people,members,departments,types])if(result.error)throw result.error
    return {people:people.data||[],members:members.data||[],task_departments:departments.data||[],task_types:types.data||[]}
  }

  useEffect(()=>{
    let active=true
    void read().then(value=>{if(active)setData(value)}).catch(()=>{if(active)setMessage('Administration data could not be loaded.')})
    return ()=>{active=false}
  },[db])

  async function save(change:()=>Promise<void>,refresh=true){
    if(busy)return
    setBusy(true);setMessage('');setInvite(undefined)
    try{
      await change()
      if(refresh){setData(await read());await reload();setMessage('Saved.')}
    }catch(error){
      setMessage(error&&typeof error==='object'&&'message' in error?String(error.message):'The operation could not be completed.')
    }finally{setBusy(false)}
  }

  async function check(request:PromiseLike<{error:{message:string}|null}>){
    const {error}=await request
    if(error)throw error
  }

  function submit(handler:(fields:FormData)=>Promise<void>){
    return (event:FormEvent<HTMLFormElement>)=>{
      event.preventDefault()
      const form=event.currentTarget, fields=new FormData(form)
      void save(async()=>{await handler(fields);form.reset()})
    }
  }

  function saveMember(event:FormEvent<HTMLFormElement>,member:Member){
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    void save(()=>check(db.from('task_members').update({
      display_name:String(fields.get('name')).trim(),active:fields.has('active'),
      view_departments:fields.getAll('view'),edit_departments:fields.getAll('edit'),
      ...Object.fromEntries(Object.keys(actions).map(key=>[key,fields.has(key)]))
    }).eq('email',member.email).select('email').single()))
  }

  function inviteMember(member:Member){
    void save(async()=>{
      const {data,error}=await db.functions.invoke('centurian-invite',{body:{email:member.email}})
      if(error||typeof data?.link!=='string')throw new Error('Invitation unavailable. An existing account can use its normal sign-in.')
      const link=new URL(data.link)
      if(link.origin!==location.origin||!new URLSearchParams(link.hash.slice(1)).has('invite'))throw new Error('The invitation service returned an unexpected link.')
      setInvite({email:member.email,url:link.href})
    },false)
  }

  function catalogue(table:Catalogue,title:string){
    return <section><h3>{title}</h3>
      <form onSubmit={submit(async fields=>{
        const name=String(fields.get('name')).trim()
        if(!name)throw new Error('Enter a name.')
        // The existing routing table is required for department allocations.
        await check(db.from(table).upsert({name},{onConflict:'name',ignoreDuplicates:true}))
        if(table==='task_departments')await check(db.from('task_routing').upsert({route:name},{onConflict:'route',ignoreDuplicates:true}))
      })}>
        <label>New name <input name="name" maxLength={80} required/></label> <button>Add</button>
      </form>
      <ul>{data?.[table].map(entry=><li key={entry.name}>
        <label><input type="checkbox" checked={entry.active}
          onChange={event=>{const active=event.target.checked;void save(()=>check(db.from(table).update({active}).eq('name',entry.name).select('name').single()))}}/> {entry.name}</label>
        {table==='task_departments'&&<label> Colour <input type="color" defaultValue={entry.colour||'#64748b'}
          aria-label={entry.name+' colour'} onBlur={event=>{const colour=event.currentTarget.value
            if(colour!==(entry.colour||'#64748b').toLowerCase())void save(()=>check(db.from(table).update({colour}).eq('name',entry.name).select('name').single()))
          }}/></label>}
      </li>)}</ul>
    </section>
  }

  function departments(member:Member,field:'view'|'edit',label:ReactNode){
    const selected=member[field==='view'?'view_departments':'edit_departments']
    const names=new Set([...(data?.task_departments.map(department=>department.name)||[]),...selected])
    return <fieldset><legend>{label}</legend>
      {[...names].map(name=><label key={name}><input type="checkbox" name={field} value={name} defaultChecked={selected.includes(name)}/> {name} </label>)}
    </fieldset>
  }

  return <section className="simple-view admin-view" aria-label="Administration">
    <h2>Administration</h2>
    {message&&<p role="status">{message}</p>}
    {invite&&<label>Private invitation for {invite.email}<input readOnly value={invite.url} onFocus={event=>event.currentTarget.select()}/></label>}
    {data?<fieldset disabled={busy} aria-label="Administration controls">
      <section><h3>Personnel</h3>
        <form onSubmit={submit(async fields=>{
          const display_name=String(fields.get('name')).trim()
          if(!display_name)throw new Error('Enter a name.')
          await check(db.from('task_personnel').insert({display_name}))
        })}>
          <label>Full name <input name="name" required/></label> <button>Add person</button>
        </form>
        <ul>{data.people.map(person=><li key={person.id}>{person.display_name} · {person.email||'No account linked'}
          {!person.email&&<form onSubmit={submit(async fields=>{
            const address=String(fields.get('email')).trim().toLowerCase()
            if(!/^[^@\s]+@butterfieldsigns\.co\.uk$/.test(address)||address===email)throw new Error('Use another employee company email.')
            const existing=await db.from('task_members').select('email,active,display_name').eq('email',address).maybeSingle()
            if(existing.error)throw existing.error
            if(existing.data&&(existing.data.active||existing.data.display_name!==person.display_name||data.people.some(item=>item.email===address)))
              throw new Error('That email already belongs to an employee account.')
            if(!existing.data)await check(db.from('task_members').insert({email:address,display_name:person.display_name,active:false}))
            await check(db.rpc('centurian_link_personnel',{p_person:person.id,p_email:address}))
          })}><label>Company email <input type="email" name="email" required/></label> <button>Set up account</button></form>}
        </li>)}</ul>
      </section>
      <section><h3>Users and permissions</h3>
        {data.members.map(member=><details key={member.email}><summary>{member.display_name} · {member.email} · {member.active?'Active':'Suspended'}</summary>
          {member.email===email?<p>Your current administrator account.</p>:<>
            <form onSubmit={event=>saveMember(event,member)}>
              <label>Display name <input name="name" defaultValue={member.display_name} required/></label>
              <label><input type="checkbox" name="active" defaultChecked={member.active}/> Active account</label>
              <fieldset><legend>Allowed actions</legend>
                {Object.entries(actions).map(([key,label])=><label key={key}><input type="checkbox" name={key}
                  defaultChecked={member[key as keyof typeof actions]}/> {label} </label>)}
              </fieldset>
              {departments(member,'view','View departments')}
              {departments(member,'edit','Edit departments')}
              <button>Save permissions</button>
            </form>
            {member.active&&<button type="button" onClick={()=>inviteMember(member)}>Generate private invitation</button>}
          </>}
        </details>)}
      </section>
      {catalogue('task_departments','Departments')}
      {catalogue('task_types','Task types')}
    </fieldset>:!message&&<p role="status">Loading administration…</p>}
  </section>
}
