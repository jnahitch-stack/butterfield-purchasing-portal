import type { SupabaseClient } from '@supabase/supabase-js'
import type { Priority } from './design'
import type { RegisterTask } from './stagingService'

type TaskEdit = { description?:string; status?:'To do'|'Complete'; due?:string|null; priority?:Priority; department?:string;
  owner?:string|null; personnel_id?:string|null; parent_id?:string|null }

export async function updateRegisteredTask(db:SupabaseClient,task:RegisterTask,changes:TaskEdit) {
  if(changes.due!==undefined&&task.follows_programme)throw new Error('The programme controls this deadline.')
  if(!Object.keys(changes).length)return
  const result=await db.from('tasks').update(changes).eq('id',task.id).eq('updated_at',task.updated_at).select('id').maybeSingle()
  if(result.error)throw new Error(result.error.message)
  if(!result.data)throw new Error('This task has changed or you no longer have permission to edit it. Refresh before retrying.')
}

export async function captureRegisteredTask(db:SupabaseClient,input:{
  id:string; description:string; owner:string; department:string; project?:string|null; parent?:string|null
}) {
  const result=await db.rpc('capture_task',{
    p_id:input.id,p_description:input.description,p_department:input.department,p_project:input.project||null,
    p_parent:input.parent||null,p_assignee:input.owner,p_due:null
  })
  if(result.error)throw new Error(result.error.message)
  if(result.data!==input.id)throw new Error('Task capture could not be confirmed. Retry this line.')
}

export async function attachRegisteredTask(db:SupabaseClient,task:RegisterTask,workspace:string) {
  if(task.project_id||task.parent_id||!workspace)throw new Error('Use this action to link an unlinked master or standalone task.')
  const result=await db.rpc('beta_link_legacy_task',{p_task:task.id,p_project:workspace,p_updated:task.updated_at})
  if(result.error)throw new Error(result.error.message)
}

export async function captureSpaceTask(db:SupabaseClient,input:{
  submission:string;space:string;description:string;department:string;parent?:string;message?:string
}){
  const result=await db.rpc('centurian_create_space_task',{
    p_space:input.space,p_submission:input.submission,p_description:input.description,p_department:input.department,
    p_priority:'Normal',p_start:null,p_due:null,p_parent:input.parent||null,p_message:input.message||null,p_owner:null,p_personnel:null
  })
  if(result.error)throw new Error(result.error.message)
  if(typeof result.data!=='string'||!result.data)throw new Error('Task creation could not be confirmed. Retry this action.')
  return result.data
}
