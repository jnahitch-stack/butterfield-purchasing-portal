import { useState } from 'react'
import { Filters } from './Filters'
import { TaskRows, type RowActions } from './TaskRows'
import { emptyFilter, personName, taskTree, workspaceName, type Pad, type State, type Task } from './model'

export type ManagementActions=Pick<RowActions,'update'|'open'|'nest'|'discuss'|'createWorkspace'>

export function ManagementWork({state,actions,workspace,taskIds,onChild}:{state:State;actions:ManagementActions;workspace?:string;taskIds?:string[];onChild?:(id:string)=>void}){
  const [filter,setFilter]=useState(emptyFilter)
  const [owners,setOwners]=useState<string[]>([])
  const [topic,setTopic]=useState('')
  const [orders,setOrders]=useState<Record<string,string[]>>({})
  const [folded,setFolded]=useState<string[]>([])
  const team=workspace===undefined
  const register=Object.values(state.tasks)
  const eligible=team?register.filter(task=>owners.includes(task.owner)):
    register.filter(task=>task.workspace===workspace||taskIds?.includes(task.id))
  const groups=new Map<string,Task[]>()
  for(const task of eligible){
    const key=team?task.workspace:workspace
    const list=groups.get(key)||[]
    list.push(task);groups.set(key,list)
  }
  const scoped={...state,scope:'Team' as const,filters:filter,folded}
  function renderGroup(group:string,tasks:Task[]){
    const name=workspaceName(group,state.directory)
    const id='meeting:'+group
    const references=[...new Set([...(orders[id]||[]),...tasks.map(task=>task.id)])].filter(id=>tasks.some(task=>task.id===id))
    const pad:Pad={id,name,mode:'manual',references,filter:emptyFilter(),desktop:{x:0,y:0,w:0,h:0},z:0,collapsed:false}
    const tree=taskTree(scoped,pad,Date.now(),false)
    if(!tree.matched.size)return null
    return <section key={id} className="management-group" aria-label={name}>
      {team&&<h3>{name}</h3>}
      <TaskRows state={scoped} pad={pad} tree={tree} dragging={false} register
        actions={{...actions,child:onChild,fold:(task,pad)=>{
          const key=pad+':'+task
          setFolded(current=>current.includes(key)?current.filter(item=>item!==key):[...current,key])
        },arrange:(task,_,target)=>{
          const neighbor=target.before||target.after
          if(!neighbor)return
          const next=references.filter(item=>item!==task)
          const position=next.indexOf(neighbor)
          if(position<0)return
          next.splice(position+(target.after?1:0),0,task)
          setOrders(current=>({...current,[id]:next}))
        },remove:()=>{},drag:()=>{}}}/>
    </section>
  }
  return <section className="management-register" aria-label={team?'Team meeting actions':'Project meeting actions'}>
    {team&&<>
      <header><h2>Team meeting</h2><p>Choose people whose work you can access. The list follows your task permissions.</p></header>
      <label className="meeting-topic">Meeting topic<input value={topic} onChange={event=>setTopic(event.target.value)} placeholder="Optional topic"/></label>
      <fieldset className="meeting-people"><legend>People to review</legend>
        {[...new Set(register.map(task=>task.owner))].map(owner=><label key={owner}><input type="checkbox" checked={owners.includes(owner)}
          onChange={()=>setOwners(current=>current.includes(owner)?current.filter(item=>item!==owner):[...current,owner])}/>{personName(owner,state.directory)}</label>)}
      </fieldset>
    </>}
    <details className="meeting-filters"><summary>Task filters</summary>
      <Filters showWorkspace={team} directory={state.directory} value={filter} update={setFilter}/>
    </details>
    {groups.size?[...groups].map(([group,tasks])=>renderGroup(group,tasks)):
      <p className="quiet-copy">{team?'Choose people to bring their authorized actions into this meeting.':'No tasks in this workspace yet.'}</p>}
  </section>
}
