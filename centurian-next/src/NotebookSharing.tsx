import {useState} from 'react'
import type {Pad} from './model'
import type {NotebookRecord,Register} from './stagingService'

export function NotebookSharing({pad,book,register,save,creating=false,cancel}:{pad:Pad;book?:NotebookRecord;register:Register;
  creating?:boolean;cancel?:()=>void;save:(settings:{name:string;shared:boolean;departments:string[];business:boolean;confidential:boolean;colleagues:string[];adopt:string[]})=>Promise<void>}){
  const [open,setOpen]=useState(creating)
  const [name,setName]=useState(book?.name||pad.name)
  const [shared,setShared]=useState(book?.shared||false)
  const [department,setDepartment]=useState(book?.department||(book?.shared?'':register.home))
  const [colleagues,setColleagues]=useState(book?.colleagues||[])
  const [extra,setExtra]=useState(book?.extra_departments||[])
  const [business,setBusiness]=useState(book?.business||false)
  const [confidential,setConfidential]=useState(book?.confidential??!creating)
  const departments=[...new Set([department,...extra].filter(Boolean))]
  const [adopt,setAdopt]=useState<string[]>([])
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  if(book&&book.owner_id!==register.userId)return <p>{book.shared?'Shared':'Individual'} notepad</p>

  const candidates=register.tasks.filter(task=>pad.references.includes(task.id)&&task.created_by===register.email&&
    (!task.owner||task.owner===register.email)&&!task.parent_id&&!task.notebook_private&&
    !task.collaborative_notepad&&!book&&
    !task.project_id&&['Standalone',''].includes(task.project)&&!register.tasks.some(child=>child.parent_id===task.id))
  return <div className="notebook-sharing">
    {!creating&&<button type="button" onClick={()=>setOpen(value=>!value)} aria-expanded={open}>Sharing settings</button>}
    {open&&<form onSubmit={async event=>{
      event.preventDefault()
      const audience=shared?(business?'All business users':[...departments,...colleagues].join(', ')):confidential?'Only me':'Owner and designated direct and indirect managers'
      if(!creating&&!window.confirm('Apply to existing non-private content, including discussions and files? Audience: '+audience+
        (book&&book.shared!==shared?' · Conversion requires admin approval.':'')))return
      setSaving(true);setError('')
      try{await save({name,shared,departments,business,confidential,colleagues,adopt:shared?adopt:[]});setAdopt([]);setOpen(false)}
      catch(reason){setError(reason instanceof Error?reason.message:'Unable to save sharing.')}
      finally{setSaving(false)}
    }}>
      <label>Name <input value={name} onChange={event=>setName(event.target.value)} maxLength={80} required/></label>
      <label>Visibility <select value={shared?'shared':'private'} onChange={event=>setShared(event.target.value==='shared')}>
        <option value="private">Individual</option><option value="shared">Shared</option>
      </select></label>
      {!shared&&<label><input type="checkbox" checked={confidential} onChange={e=>setConfidential(e.target.checked)}/> Private notebook</label>}
      {!shared&&!confidential&&<small>Visible to the owner and designated direct and indirect managers.</small>}
      {shared&&<>
        <label><input type="checkbox" checked={business} onChange={e=>setBusiness(e.target.checked)}/> All business users</label>
        {!business&&<>
        <label>Department <select value={department} onChange={event=>setDepartment(event.target.value)}>
          <option value="">No department</option>
          {register.departments.map(item=><option key={item}>{item}</option>)}
        </select></label>
        {register.departments.length>1&&<details><summary>Additional departments</summary>
          {register.departments.filter(d=>d!==department).map(d=><label key={d}><input type="checkbox" checked={extra.includes(d)}
            onChange={e=>setExtra(e.target.checked?[...extra,d]:extra.filter(item=>item!==d))}/>{d}</label>)}</details>}
        <label>Colleagues <select multiple value={colleagues} onChange={event=>setColleagues(Array.from(event.target.selectedOptions,option=>option.value))}>
          {register.people.filter(person=>!person.id.startsWith('person:')).map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
        </select></label>
        </>}{candidates.length>0&&<fieldset><legend>Choose existing tasks to share</legend>
          {candidates.map(task=><label key={task.id}><input type="checkbox" checked={adopt.includes(task.id)}
            onChange={event=>setAdopt(current=>event.target.checked?[...current,task.id]:current.filter(id=>id!==task.id))}/>{task.description}</label>)}
        </fieldset>}
      </>}
      {error&&<p role="alert">{error}</p>}
      <button type="submit" disabled={saving||shared&&!business&&!departments.length&&!colleagues.length}>{creating?'Create notepad':'Save sharing'}</button>
      {creating&&<button type="button" onClick={cancel}>Cancel</button>}
    </form>}
  </div>
}
