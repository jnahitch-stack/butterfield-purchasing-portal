import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const liveRef = 'qojzhtkqigygwqzatkqc'
export type StagingConfig = { url: string; publishableKey: string }
export type TaskRow = {
  collaborative_notepad?: string | null; notebook_private?: boolean;
  id: string; parent_id: string | null; owner: string | null; created_by: string;
  personnel_id: string | null; description: string; project: string; project_id: string | null;
  department: string; status: string; priority: string; due: string | null;
  updated_at: string; completed_at?:string|null; activity_id: string | null; follows_programme: boolean; request_type: string;
}
type ProjectRow = {id: string; customer: string; site: string; reference: string; centurian_spaces: {name: string} | null}
type PersonRow = {id: string; display_name: string; email: string | null}
export type RegisterTask = TaskRow & { ownerLabel: string; projectLabel: string }
export type NotebookRecord = {id:string;owner_id:string;name:string;department:string|null;colleagues:string[];shared:boolean;confidential:boolean;business:boolean;extra_departments:string[];revision:number}
export type Register = { home:string; userId:string; notebooks:NotebookRecord[]; email: string; tasks: RegisterTask[]; projects: {id:string;name:string;detail:string}[]; people: {id:string;name:string}[]; departments:string[] }

export function stagingConfig(raw: unknown): StagingConfig {
  if (!raw || typeof raw !== 'object' || !('url' in raw) || !('publishableKey' in raw) ||
      typeof raw.url !== 'string' || typeof raw.publishableKey !== 'string') {
    throw new Error('Configure a staging URL and its publishable key.')
  }
  const url = new URL(raw.url)
  const local = ['127.0.0.1','localhost','[::1]'].includes(url.hostname)
  const hosted = url.protocol === 'https:' && /^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname) && !url.port
  if ((!hosted && !(local && ['http:','https:'].includes(url.protocol))) ||
      url.hostname === liveRef+'.supabase.co' || url.username || url.password || url.search ||
      url.hash || url.pathname !== '/') {
    throw new Error('Use an isolated Supabase project or a local Supabase instance.')
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(raw.publishableKey)) {
    throw new Error('A Supabase publishable key is required for the staging adapter.')
  }
  return {url:url.origin,publishableKey:raw.publishableKey}
}

export async function createStagingClient(live=false): Promise<{db:SupabaseClient;origin:string}> {
  const response = await fetch(new URL(live?'./beta-config.json':'./staging-config.json', document.baseURI), {cache:'no-store',redirect:'error'})
  if (!response.ok||!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Centurian database configuration is unavailable.')
  }
  const raw=await response.json()
  const config=live?{
    url:'https://'+liveRef+'.supabase.co',publishableKey:raw?.publishableKey
  }:stagingConfig(raw)
  if(live&&(raw?.url!==config.url||typeof config.publishableKey!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey))){
    throw new Error('The Calm Lake database configuration is invalid.')
  }
  const db=createClient(config.url,config.publishableKey,{
    auth:{persistSession:live,autoRefreshToken:live,detectSessionInUrl:false,flowType:'pkce'},
    global:{fetch:(input,init)=>fetch(input,{...init,redirect:'error'})}
  })
  return {db,origin:config.url}
}

async function readAll<T>(query: (from:number,to:number)=>PromiseLike<{data:unknown;error:unknown}>): Promise<T[]> {
  const rows:T[]=[]
  // Keep each request under the project REST row cap; order by stable UUID.
  for (let from=0;;from+=200) {
    const response=await query(from,from+199)
    if(response.error||!Array.isArray(response.data))throw new Error('Could not read the complete staging register.')
    rows.push(...response.data as T[])
    if(response.data.length<200)return rows
  }
}

export async function readRegister(db: SupabaseClient,live=false): Promise<Register> {
  const {data,error}=await db.auth.getUser()
  const email=data?.user?.email?.toLowerCase()
  if(error||!email)throw new Error(live?'Sign in to Centurian to continue.':'Sign in to the staging project to continue.')
  const access=await db.rpc('company_user',{}, {get:true})
  if(access.error||access.data!==true)throw new Error(live?'This account is not active in Centurian.':'This account is not active in Centurian staging.')
  const [tasks,projects,people,departments,notebooks,membership]=await Promise.all([
    readAll<TaskRow>((from,to)=>db.from('tasks').select(
      'id,parent_id,owner,created_by,personnel_id,description,project,project_id,department,status,priority,due,updated_at,completed_at,activity_id,follows_programme,request_type,collaborative_notepad,notebook_private'
    ).eq('private',false).is('archived_at',null).order('id').range(from,to)),
    readAll<ProjectRow>((from,to)=>db.from('beta_projects').select(
      'id,customer,site,reference,centurian_spaces(name)'
    ).order('id').range(from,to)),
    readAll<PersonRow>((from,to)=>db.from('task_personnel').select('id,display_name,email').order('id').range(from,to)),
    readAll<{name:string}>((from,to)=>db.from('task_departments').select('name').eq('active',true).order('name').range(from,to)),
    import.meta.env.MODE==='register-recovery'?[]:readAll<NotebookRecord>((from,to)=>db.from('collaborative_notepads').select('id,owner_id,name,department,colleagues,shared,confidential,business,extra_departments,revision').order('id').range(from,to)),
    import.meta.env.MODE==='register-recovery'?{data:[]}:db.rpc('my_pad_departments',{}, {get:true})
  ])
  const byProject=new Map(projects.map(row=>[row.id,[...new Set([row.customer,row.site,row.centurian_spaces?.name,row.reference].filter(Boolean))].join(' · ')]))
  const byEmail=new Map(people.filter(person=>person.email).map(person=>[person.email!.toLowerCase(),person.display_name]))
  const byPerson=new Map(people.map(person=>[person.id,person.display_name]))
  const home=((membership.data||[]) as string[]).find(d=>departments.some(row=>row.name===d))||''
  return {home,email,userId:data.user.id,notebooks,projects:projects.map(project=>({id:project.id,name:byProject.get(project.id)||'Workspace',detail:project.reference})),
    people:[...new Map(people.filter(person=>!person.email||person.email.toLowerCase()!==email)
      .map(person=>[person.email?.toLowerCase()||'person:'+person.id,{id:person.email?.toLowerCase()||'person:'+person.id,name:person.display_name}])).values()],
    departments:departments.map(department=>department.name),tasks:tasks.map(task=>({...task,
    ownerLabel:(task.owner?byEmail.get(task.owner.toLowerCase())||task.owner:null)
      ||(task.personnel_id?byPerson.get(task.personnel_id)||'Assigned personnel':'Unallocated'),
    projectLabel:(task.project_id?byProject.get(task.project_id):'')||task.project||'Standalone'
  }))}
}
