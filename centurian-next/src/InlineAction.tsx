import { useState } from 'react'
import { Plus } from 'lucide-react'

export function InlineAction({label,save,close}:{label:string;save:(text:string)=>Promise<string>|string;close:()=>void}){
  const [draft,setDraft]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  return <form className="inline-action" onSubmit={async event=>{
    event.preventDefault()
    if(busy||!draft.trim())return
    setBusy(true);setError('')
    try{
      const remainder=await save(draft.trim())
      if(remainder)setDraft(remainder)
      else close()
    }catch{setError('Could not save. Your text is still here.')}
    finally{setBusy(false)}
  }}>
    <input autoFocus aria-label={label} placeholder={label} value={draft} readOnly={busy}
      onBlur={event=>{if(!busy&&!draft.trim()&&!event.currentTarget.form?.contains(event.relatedTarget))close()}}
      onChange={event=>setDraft(event.target.value)}
      onKeyDown={event=>{if(event.key==='Escape'&&!busy){event.preventDefault();event.stopPropagation();close()}}}/>
    <button className="primary" type="submit" disabled={busy||!draft.trim()} aria-label="Save action"><Plus size={16} aria-hidden="true"/></button>
    {error&&<p role="alert">{error}</p>}
  </form>
}
