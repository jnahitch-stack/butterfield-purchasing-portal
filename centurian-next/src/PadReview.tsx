import {useEffect,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {today,type Task,type State,emptyFilter} from './model'

type Request={token:string;requester:string;target_shared:boolean;confidential:boolean;business:boolean;departments:string[];colleagues:string[]}
export function Approvals({db,reload}:{db:SupabaseClient;reload:()=>Promise<void>}){
  const [list,setList]=useState<Request[]>([])
  const [error,setError]=useState('')
  useEffect(()=>{void db.rpc('pending_conversions').then(({data,error})=>error?setError(error.message):setList(data))},[db])
  return <details><summary>Notepad conversions ({list.length})</summary>
    {error&&<p role="alert">{error}</p>}
    {list.map(item=>{
      const target=item.target_shared?'Shared · '+(item.business?'All business users':[...item.departments,...item.colleagues].join(', ')):
        item.confidential?'Individual · Private':'Individual · Owner and management chain'
      return <p key={item.token}>{item.requester} → {target} <button onClick={async()=>{
        if(!confirm('Approve conversion to '+target+'?'))return
        const {error}=await db.rpc('apply_conversion',{p_token:item.token})
        if(error){setError(error.message);return}
        setList(list.filter(r=>r!==item))
        await reload()
      }}>Approve conversion</button></p>
    })}
  </details>
}

function figures(tasks:Task[]){
  return tasks.length+' outstanding · '+tasks.filter(t=>t.owner==='Unallocated').length+' unallocated · '+
    tasks.filter(t=>t.priority==='Urgent').length+' urgent · '+tasks.filter(t=>t.due&&t.due<today()).length+' overdue'
}
export function Overview({state,change}:{state:State;change:(next:State)=>void}){
  const {department,person}=state.filters
  const people=state.directory!.people
  const label=(id:string)=>people.find(p=>p.id===id)?.name||id
  const visible=Object.values(state.tasks).filter(t=>!t.locked&&t.rawStatus!=='Cancelled')
  const owners=[...new Set(visible.map(t=>t.owner))]
  const open=visible.filter(t=>!t.done&&t.department===department)
  function select(department='',person=''){
    change({...state,focus:undefined,scope:department||person?'Team':'My Work',filters:{...emptyFilter(),department,person}})
  }
  return <div className="filters"><label>View<select value={person?'p'+person:department?'d'+department:''}
    onChange={e=>{const v=e.target.value;select(v.startsWith('d')?v.slice(1):'',v.startsWith('p')?v.slice(1):'')}}>
    <option value="">My Work</option>
    <optgroup label="Departments">{state.directory!.departments.map(d=><option key={d} value={'d'+d}>{d}</option>)}</optgroup>
    <optgroup label="Individuals">{owners.map(o=><option key={o} value={'p'+o}>{label(o)}</option>)}</optgroup>
  </select></label>
  {department&&<details><summary>{department} · {figures(open)}</summary>
    {[...new Set(open.map(t=>t.owner))].map(o=><button key={o} onClick={()=>select(department,o)}>{label(o)} · {figures(open.filter(t=>t.owner===o))}</button>)}
  </details>}</div>
}
