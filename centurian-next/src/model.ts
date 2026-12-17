import type { PadColour, Priority } from './design'

export type Person = string
export type Scope = 'My Work' | 'Team' | 'My Requests' | 'Unallocated'
export type Status = 'Open' | 'Complete'
export type Filter = { person: string; workspace: string; department: string; status: string; deadline: string; search: string; priority?: string }
export type Event = { id: string; task: string; text: string; at: string; kind: 'edit' | 'assignment' | 'mention' | 'follow-up' | 'escalation' | 'review'; read?: boolean }
export type Message = { id: string; author: string; text: string; task?: string; at?:string; attachments?:string[] }
export type Task = { locked?:boolean; id: string; text: string; owner: Person; requester: Person; department: string; workspace: string; due: string; done: boolean; completedAt?: string; rawStatus?: string; priority?: Priority; parent?: string; programme?: boolean; discussion: Message[]; unreadDiscussion?:boolean; messageCount?:number; fileCount?:number }
export type Rect = { x: number; y: number; w: number; h: number }
export type Pad = { collaborative?: boolean; id: string; name: string; mode: 'manual' | 'automatic'; references: string[]; filter: Filter; desktop: Rect; mobile?: Rect; z: number; collapsed: boolean; colour?: PadColour; workspace?:string; urgent?:boolean; planDate?:string }
export type State = { tasks: Record<string, Task>; pads: Pad[]; events: Event[]; chats: Record<string, Message[]>; scope: Scope; filters: Filter; focus?: string; folded: string[]; directory?: Directory; completion?:CompletionPreference }
export type CompletionPreference = { hours:number; show:boolean }
export const defaultCompletion:CompletionPreference={hours:24,show:false}

export function completionVisible(state:State,task:Task,now=Date.now()){
  const preference=state.completion||defaultCompletion
  if(preference.show||state.filters.status==='Complete')return true
  const branch=descendants(state.tasks,task.id)
  const parents=new Set([...branch].map(key=>state.tasks[key]?.parent))
  const leaves=[...branch].filter(key=>!parents.has(key)).map(key=>state.tasks[key])
  // Only hide when all work in the branch is complete and its completion is dated.
  if(!leaves.length||leaves.some(leaf=>!leaf?.done||!leaf.completedAt))return true
  const times=leaves.map(leaf=>Date.parse(leaf.completedAt!))
  return times.some(time=>!Number.isFinite(time))||now-Math.max(...times)<preference.hours*3600000
}
export type Directory = {people:{id:string;name:string}[];workspaces:{id:string;name:string;detail:string}[];departments:string[]}
export function personName(person: string, directory?:Directory){return directory?.people.find(row=>row.id===person)?.name||person}
export function workspacesFor(directory?:Directory){return directory?.workspaces||workspaces}
export const people: Person[] = ['Me', 'Alex Morgan', 'Sam Taylor', 'Unallocated']
export const scopes: Scope[] = ['My Work', 'Team', 'My Requests', 'Unallocated']
export const workspaces = [{ id: 'harbour', name: 'Harbour Retail', detail: 'Leeds · HR-014' }, { id: 'ridge', name: 'Ridge Offices', detail: 'Bristol · RO-021' }]
export const departments = ['General', 'Estimating', 'Projects', 'Procurement']
export const emptyFilter = (): Filter => ({ person: '', workspace: '', department: '', status: '', deadline: '', search: '', priority: '' })
export const id = () => globalThis.crypto.randomUUID()
export const workspaceName = (workspace: string, directory?:Directory) => workspacesFor(directory).find(item => item.id === workspace)?.name || 'Standalone'
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' })

export function descendants(tasks: State['tasks'], root: string) {
  const found = new Set([root])
  const children = new Map<string, string[]>()
  for (const task of Object.values(tasks)) {
    if (!task.parent) continue
    const list = children.get(task.parent) || []
    list.push(task.id)
    children.set(task.parent, list)
  }
  const queue = [root]
  for (const parent of queue) for (const child of children.get(parent) || []) {
    if (found.has(child)) continue
    found.add(child)
    queue.push(child)
  }
  return found
}

export function progress(tasks: State['tasks'], task: string) {
  const branch = descendants(tasks, task)
  branch.delete(task)
  const parents = new Set([...branch].map(child => tasks[child]?.parent))
  const leaves = [...branch].filter(child => !parents.has(child))
  return { total: leaves.length, complete: leaves.filter(child => tasks[child].done).length }
}

export function status(tasks: State['tasks'], task: Task): Status {
  const count = progress(tasks, task.id)
  return (count.total ? count.complete === count.total : task.done) ? 'Complete' : 'Open'
}

export function matches(state: State, task: Task, filter: Filter) {
  return (!filter.person || task.owner === filter.person)
    && (!filter.workspace || (filter.workspace === 'standalone' ? !task.workspace : task.workspace === filter.workspace))
    && (!filter.department || task.department === filter.department)
    && (!filter.priority || (task.priority||'Normal')===filter.priority)
    && (!filter.status || status(state.tasks, task) === filter.status)
    && (!filter.deadline || (filter.deadline === 'undated' ? !task.due :
      !!task.due && (filter.deadline === 'overdue' ? task.due < today() && status(state.tasks, task) === 'Open' : task.due >= today())))
    && (!filter.search || [task.text, workspaceName(task.workspace,state.directory), personName(task.owner,state.directory), task.department]
      .join(' ').toLowerCase().includes(filter.search.trim().toLowerCase()))
}

export function findTasks(state: State, search: string) {
  if(!search.trim())return []
  return Object.values(state.tasks).filter(task=>matches(state,task,{...emptyFilter(),search})).slice(0,8)
}

export function inScope(task: Task, scope: Scope) {
  if (scope === 'Team') return true
  if (scope === 'My Requests') return task.requester === 'Me' && task.owner !== 'Me'
  return task.owner === (scope === 'Unallocated' ? 'Unallocated' : 'Me')
}

export function taskTree(state: State, pad: Pad, now=Date.now(),expandReferences=true) {
  const tasks = Object.values(state.tasks)
  const orderedIds = new Set<string>(pad.references)
  if (pad.mode === 'manual') { if(expandReferences)for (const ref of pad.references) for (const child of descendants(state.tasks, ref)) orderedIds.add(child) }
  else for (const task of tasks) if (matches(state, task, pad.filter)) orderedIds.add(task.id)
  const matched = new Set([...orderedIds].filter(key => {
    const task = state.tasks[key]
    return task && (!task.locked||state.scope==='My Work'&&!state.filters.department&&!state.filters.person) && (pad.mode==='automatic'&&pad.filter.status==='Complete'||completionVisible(state,task,now)) && ((pad.collaborative&&state.scope==='My Work')||inScope(task, state.scope)) && matches(state, task, state.filters)
  }))
  const included = new Set(matched)
  for (const key of matched) {
    let parent = state.tasks[key].parent
    while (parent && state.tasks[parent] && !included.has(parent)) {
      included.add(parent)
      parent = state.tasks[parent].parent
    }
  }
  const order = [...new Set([...orderedIds, ...included])].filter(key => included.has(key) && !!state.tasks[key])
  const children = new Map<string | undefined, string[]>()
  for (const key of order) {
    const parent = state.tasks[key].parent
    const group = parent && included.has(parent) ? parent : undefined
    const list = children.get(group) || []
    list.push(key)
    children.set(group, list)
  }
  return { matched, children }
}

export type Destination = { pad: string; before?: string; after?: string; parent?: string; promote?:boolean }
export type Result = { state: State; message: string }

export function arrange(state: State, taskId: string, sourceId: string, destination: Destination, mode: 'move' | 'link'): Result {
  const source = state.pads.find(pad => pad.id === sourceId)
  const target = state.pads.find(pad => pad.id === destination.pad)
  const task = state.tasks[taskId]
  if (!target || !source || !task) return { state, message: 'That action or notepad is unavailable.' }
  if (destination.parent) {
    if (mode==='link') return {state,message:'Use Move to change the shared hierarchy.'}
    return reparent(state, taskId, destination.parent)
  }
  if(destination.promote){
    if(mode==='link'||!task.parent)return {state,message:'Only a child can be promoted in Move mode.'}
    const result=reparent(state,taskId)
    if(result.state===state||target.mode==='automatic')return result
    return {...result,state:{...result.state,pads:state.pads.map(pad=>pad.id===target.id?
      {...pad,references:[...new Set([...pad.references,taskId])]}:pad)}}
  }
  if (target.mode === 'automatic') return { state, message: 'This notepad uses filters. Change the action’s details explicitly to make it match.' }
  if (source.mode === 'automatic' && mode === 'move') return { state, message: 'This view uses filters. Choose Link to add the action to a manual notepad.' }
  if (destination.before === taskId || destination.after === taskId) return { state, message: 'Action stayed in place.' }
  if (sourceId !== target.id && mode === 'move' && !source.references.includes(taskId)) {
    return { state, message: 'This child is shown through its master. Choose Link to add a separate reference elsewhere.' }
  }
  const references = target.references.filter(key => key !== taskId)
  const neighbour = destination.before || destination.after
  // Materialise a visible sibling in the reference order when it was inherited through a master.
  if (neighbour && !references.includes(neighbour) && state.tasks[neighbour]) references.push(neighbour)
  const neighbourIndex = neighbour ? references.indexOf(neighbour) : -1
  references.splice(neighbourIndex < 0 ? references.length : neighbourIndex + (destination.after ? 1 : 0), 0, taskId)
  const pads = state.pads.map(pad => pad.id === target.id ? { ...pad, references } :
    pad.id === sourceId && mode === 'move' ? { ...pad, references: pad.references.filter(key => key !== taskId) } : pad)
  return { state: { ...state, pads }, message: sourceId === target.id ? 'Action reordered.' : mode === 'link' ? 'Linked the same action.' : 'Action moved.' }
}

export function reparent(state: State, taskId: string, parent?: string): Result {
  const task = state.tasks[taskId]
  if (!task || (parent && !state.tasks[parent])) return { state, message: 'Task unavailable.' }
  if (parent && descendants(state.tasks, taskId).has(parent)) return { state, message: 'A task cannot be nested beneath itself or its descendants.' }
  if (task.parent === parent) return { state, message: 'Hierarchy stayed the same.' }
  return { state: editTask(state, taskId, { parent }, 'edit', parent ? 'Changed master task' : 'Moved out of master task'),
    message: parent ? 'Nested under ' + state.tasks[parent].text + '.' : 'Action outdented.' }
}

export function editTask(state: State, taskId: string, values: Partial<Task>, kind: Event['kind'], text: string): State {
  const task = state.tasks[taskId]
  if (!task) return state
  const completion=values.done!==undefined&&values.done!==task.done
    ?{completedAt:values.done?new Date().toISOString():undefined}:{}
  return { ...state, tasks: { ...state.tasks, [taskId]: { ...task, ...values,...completion } },
    events: [{ id: id(), task: taskId, at: new Date().toISOString(), kind, text }, ...state.events] }
}
