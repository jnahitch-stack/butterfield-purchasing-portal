import {useState} from 'react'
import type {Pad} from './model'
import type {NotebookRecord,Register} from './stagingService'

export function NotebookSharing({pad,book,register,save}:{pad:Pad;book?:NotebookRecord;register:Register;
  save:(settings:{name:string;shared:boolean;department:string|null;colleagues:string[];adopt:string[]})=>Promise<void>}){
  const [open,setOpen]=useState(false)
  const [name,setName]=useState(book?.name||pad.name)
  const [shared,setShared]=useState(book?.shared||false)
  const [department,setDepartment]=useState(book?.department||'')
  const [colleagues,setColleagues]=useState(book?.colleagues||[])
  const [adopt,setAdopt]=useState<string[]>([])
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  if(book&&book.owner_id!==register.userId)return <p>Shared notepad</p>

  const candidates=register.tasks.filter(task=>pad.references.includes(task.id)&&task.created_by===register.email&&
    (!task.owner||task.owner===register.email)&&!task.parent_id&&!task.notebook_private&&
    (!task.collaborative_notepad||task.collaborative_notepad===book?.id&&!book.shared)&&
    !task.project_id&&['Standalone',''].includes(task.project)&&!register.tasks.some(child=>child.parent_id===task.id))
  return <div className="notebook-sharing">
    <button type="button" onClick={()=>setOpen(value=>!value)} aria-expanded={open}>Sharing settings</button>
    {open&&<form onSubmit={async event=>{
      event.preventDefault()
      setSaving(true);setError('')
      try{await save({name,shared,department:department||null,colleagues,adopt:shared?adopt:[]});setAdopt([]);setOpen(false)}
      catch(reason){setError(reason instanceof Error?reason.message:'Unable to save sharing.')}
      finally{setSaving(false)}
    }}>
      <label>Name <input value={name} onChange={event=>setName(event.target.value)} maxLength={80} required/></label>
      <label>Visibility <select value={shared?'shared':'private'} onChange={event=>setShared(event.target.value==='shared')}>
        <option value="private">Private</option><option value="shared">Shared</option>
      </select></label>
      {shared&&<>
        <label>Department <select value={department} onChange={event=>setDepartment(event.target.value)}>
          <option value="">No department</option>
          {register.departments.map(item=><option key={item}>{item}</option>)}
        </select></label>
        <label>Colleagues <select multiple value={colleagues} onChange={event=>setColleagues(Array.from(event.target.selectedOptions,option=>option.value))}>
          {register.people.filter(person=>!person.id.startsWith('person:')).map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
        </select></label>
        {candidates.length>0&&<fieldset><legend>Choose existing tasks to share</legend>
          {candidates.map(task=><label key={task.id}><input type="checkbox" checked={adopt.includes(task.id)}
            onChange={event=>setAdopt(current=>event.target.checked?[...current,task.id]:current.filter(id=>id!==task.id))}/>{task.description}</label>)}
        </fieldset>}
      </>}
      {error&&<p role="alert">{error}</p>}
      <button type="submit" disabled={saving||shared&&(!department&&!colleagues.length)}>Save sharing</button>
    </form>}
  </div>
}
