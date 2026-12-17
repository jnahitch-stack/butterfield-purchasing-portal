import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { CalendarDays, ChevronDown, ChevronRight, Flame, GripVertical, Paperclip, MessageCircle, Plus } from 'lucide-react'
import { Avatar, ChipPicker, Popover } from './Design'
import { departmentStyle, priorities } from './design'
import { descendants, departments, people, personName, workspacesFor, progress, status, today, workspaces, workspaceName, type Destination, type Directory, type Pad, type Person, type State, type Task } from './model'

export type RowActions = {
  createWorkspace?: (label: string) => Promise<string>
  update: (task: Task, values: Partial<Task>, event: string) => void
  nest: (task: string, parent?: string) => void
  arrange: (task: string, source: string, target: Destination, mode: 'move' | 'link') => void
  open: (task: string) => void
  discuss?: (task: string) => void
  child?: (task: string) => void
  remove: (task: string, pad: string) => void
  fold: (task: string, pad: string) => void
  drag: (event: PointerEvent<HTMLElement>, task: Task, pad: Pad) => void
}

function popupPosition(anchor: HTMLElement, idealHeight: number): CSSProperties {
  const box = anchor.getBoundingClientRect()
  const width = Math.min(240, window.innerWidth - 20)
  const below = window.innerHeight - box.bottom - 10
  const above = box.top - 10
  const opensBelow = below >= Math.min(idealHeight, above)
  return { position: 'fixed', width, right: 'auto',
    left: Math.max(10, Math.min(box.left, window.innerWidth - width - 10)),
    top: opensBelow ? box.bottom + 3 : 'auto',
    bottom: opensBelow ? 'auto' : window.innerHeight - box.top + 3,
    maxHeight: Math.max(80, opensBelow ? below : above), overflow: 'auto' }
}

function Owner({ task, update, directory }: {task: Task; update: RowActions['update']; directory?:Directory}) {
  return <ChipPicker label={'Assign '+task.text} placeholder="Find a person"
    value={task.owner} options={(directory?.people||people.map(name=>({id:name,name}))).map(person=>({value:person.id,name:person.name,avatar:true}))}
    trigger={<><Avatar name={personName(task.owner,directory)}/>{personName(task.owner,directory)}</>}
    change={(person:Person)=>{if(person!==task.owner)update(task,{owner:person},'Assigned to '+person)}}/>
}

function DateChip({task,overdue,update}:{task:Task;overdue:boolean;update:RowActions['update']}) {
  const formatted=task.due?new Date(task.due+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}):''
  if(task.programme)return <span className={'chip'+(overdue?' overdue':'')} title="Controlled by programme">
    <CalendarDays size={12} aria-hidden="true"/>{overdue?'Overdue · ':''}{formatted||'Undated'} · Programme</span>
  return <Popover label={'Due date for '+task.text} className={'chip'+(overdue?' overdue':!task.due?' add-chip':'')}
    trigger={<>{task.due?<CalendarDays size={12} aria-hidden="true"/>:<Plus size={12} aria-hidden="true"/>}
      {overdue?'Overdue · ':''}{formatted||'Date'}</>}>{close=><div className="date-picker">
        <label>Deadline<input type="date" aria-label="Deadline date" defaultValue={task.due}
          onChange={event=>update(task,{due:event.target.value},'Changed deadline')}/></label>
        {task.due&&<button type="button" onClick={()=>{update(task,{due:''},'Removed deadline');close()}}>Clear date</button>}
        <button type="button" className="primary" onClick={close}>Done</button>
      </div>}</Popover>
}

function TaskText({ task, update,completed }: { task: Task; update: RowActions['update'];completed:boolean }) {
  const [draft, setDraft] = useState<string>()
  function commit() {
    const text = draft?.trim()
    if (text && text !== task.text) update(task, { text }, 'Edited action')
    setDraft(undefined)
  }
  if (draft !== undefined) return <input className="task-text" autoFocus aria-label="Edit action text"
    value={draft} onChange={event => setDraft(event.target.value)} onBlur={commit} onKeyDown={event => {
      if (event.key === 'Enter') commit()
      if (event.key === 'Escape') setDraft(undefined)
    }}/>
  return <button className={'task-text ' + (completed ? 'done' : '')} type="button" onClick={() => setDraft(task.text)}
    aria-label={'Edit ' + task.text}>{task.locked&&<span title="Private">🔒 </span>}{task.text}</button>
}

function RowMenu({ state, task, pad, previous, next, actions, register }: {
  state: State; task: Task; pad: Pad; previous?: string; next?: string; actions: RowActions; register?:boolean
}) {
  const [target, setTarget] = useState('')
  const [position, setPosition] = useState<CSSProperties>()
  const menu=useRef<HTMLDetailsElement>(null)
  function choose(action:()=>void){
    if(menu.current)menu.current.open=false
    action()
  }
  useEffect(()=>{
    function outside(event:globalThis.PointerEvent){
      if(menu.current?.open&&event.target instanceof Node&&!menu.current.contains(event.target))menu.current.open=false
    }
    function escape(event:globalThis.KeyboardEvent){
      if(event.key!=='Escape'||!menu.current?.open)return
      menu.current.open=false
      menu.current.querySelector('summary')?.focus()
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('keydown',escape)
    }
  },[])
  return <details ref={menu} className="task-menu" onToggle={event=>{
    const anchor=event.currentTarget.firstElementChild
    if(event.currentTarget.open&&anchor instanceof HTMLElement)setPosition(popupPosition(anchor,290))
  }}>
    <summary aria-label={'Action options for ' + task.text}>···</summary>
    <div className="menu-body" style={position}>
      {actions.child&&<button type="button" onClick={() => choose(() => actions.child?.(task.id))}>Add child</button>}
      {previous && <button type="button" onClick={() => choose(() => actions.nest(task.id, previous))}>Indent under previous</button>}
      {task.parent && <button type="button" onClick={() => choose(() => actions.nest(task.id, state.tasks[task.parent!]?.parent))}>Outdent</button>}
      {task.parent && <button type="button" onClick={() => choose(() => actions.nest(task.id))}>Detach from master</button>}
      {pad.mode === 'manual' && previous && <button type="button"
        onClick={() => choose(() => actions.arrange(task.id, pad.id, { pad: pad.id, before: previous }, 'move'))}>Move up</button>}
      {pad.mode === 'manual' && next && <button type="button"
        onClick={() => choose(() => actions.arrange(task.id, pad.id, { pad: pad.id, after: next }, 'move'))}>Move down</button>}
      {!register && pad.references.includes(task.id) && <button type="button" onClick={() => choose(() => actions.remove(task.id, pad.id))}>Remove reference</button>}
      {!register&&<><label>Other notepad<select value={target} onChange={event => setTarget(event.target.value)}>
        <option value="">Choose</option>{state.pads.filter(item => item.id !== pad.id && item.mode === 'manual')
          .map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select></label>
      <div className="button-pair">
        <button type="button" disabled={!target || !pad.references.includes(task.id)}
          onClick={() => choose(() => actions.arrange(task.id, pad.id, { pad: target }, 'move'))}>Move</button>
        <button type="button" disabled={!target}
          onClick={() => choose(() => actions.arrange(task.id, pad.id, { pad: target }, 'link'))}>Link</button>
      </div></>}
    </div>
  </details>
}

export function TaskRows({ state, pad, tree, actions, dragging,register,editor }: {
  state: State; pad: Pad; tree: ReturnType<typeof import('./model').taskTree>; actions: RowActions; dragging: boolean; register?:boolean; editor?:(parent:string)=>React.ReactNode
}) {
  function group(parent: string | undefined, depth: number, seen: Set<string>) {
    const keys = tree.children.get(parent) || []
    return keys.flatMap((key, index) => {
      if (seen.has(key)) return []
      const task = state.tasks[key]
      const context = !tree.matched.has(key)
      const children = tree.children.get(key) || []
      const totals = progress(state.tasks, key)
      const foldKey = pad.id + ':' + key
      const folded = state.folded.includes(foldKey)
      const remaining=folded?[...descendants(state.tasks,key)].filter(id=>id!==key)
        .map(id=>state.tasks[id]).filter(child=>child&&status(state.tasks,child)!=='Complete'&&child.rawStatus!=='Cancelled'):[]
      const urgent=remaining.filter(child=>child.priority==='Urgent').length
      const late=remaining.filter(child=>child.due&&child.due<today()).length
      const previous = keys[index - 1], next = keys[index + 1]
      const priority=task.priority||'Normal'
      const completed=status(state.tasks,task)==='Complete'
      const overdue=Boolean(task.due&&task.due<today()&&!completed)
      const appearance=completed?'complete':priority.toLowerCase()
      const keyboard = (event: KeyboardEvent) => {
        if (!event.altKey) return
        if (event.key === 'ArrowRight' && previous) { event.preventDefault(); actions.nest(key, previous) }
        if (event.key === 'ArrowLeft' && task.parent) { event.preventDefault(); actions.nest(key, state.tasks[task.parent]?.parent) }
        if (event.key === 'ArrowUp' && previous) { event.preventDefault(); actions.arrange(key, pad.id, { pad: pad.id, before: previous }, 'move') }
        if (event.key === 'ArrowDown' && next) { event.preventDefault(); actions.arrange(key, pad.id, { pad: pad.id, after: next }, 'move') }
      }
      return [<div key={key} className={'task-branch' + (context ? ' context' : '')} data-task={key}
        style={{ '--depth': Math.min(4, depth) } as React.CSSProperties}>
        <div className={'task-card'+(totals.total?' master':'')} data-appearance={appearance} style={departmentStyle(task.department)}>
        <div className="task-line" data-drop-pad={pad.id} data-drop-task={key}>
          {!context && <button type="button" className="grip" aria-label={'Drag ' + task.text}
            title="Drag; Alt+arrow to reorder or nest" onKeyDown={keyboard}
            onPointerDown={event => actions.drag(event, task, pad)}><GripVertical size={15} aria-hidden="true"/></button>}
          {children.length > 0 && <button type="button" className="glyph" aria-label={'Toggle subtasks of ' + task.text}
            aria-expanded={!folded} onClick={() => actions.fold(key, pad.id)}>{folded?<ChevronRight size={14}/>:<ChevronDown size={14}/>}</button>}
          {!context && !totals.total && <input className="check" type="checkbox" checked={task.done}
            aria-label={(task.done ? 'Reopen ' : 'Complete ') + task.text}
            onChange={event => actions.update(task, { done: event.target.checked }, event.target.checked ? 'Completed action' : 'Reopened action')}/>}
          {context ? <span className="context-name">{task.text}</span> : <TaskText task={task} update={actions.update} completed={completed}/>}
          {!!totals.total && <span className="counter" aria-label={totals.complete + ' of ' + totals.total + ' subtasks complete'}>{totals.complete}/{totals.total}</span>}
          {folded&&remaining.length>0&&<span className={'chip'+(urgent||late?' overdue':'')}>
            {remaining.length} open{urgent?' · '+urgent+' urgent':''}{late?' · '+late+' overdue':''}
          </span>}
          {!context&&actions.child&&<button type="button" className="glyph" aria-label={'Add child to '+task.text}
            onClick={()=>actions.child?.(key)}><Plus size={15} aria-hidden="true"/></button>}
          {!context && <button type="button" className="glyph discussion" aria-label={'Open details for ' + task.text}
            onClick={() => actions.open(key)}>{register?<ChevronRight size={15} aria-hidden="true"/>:<MessageCircle size={15} aria-hidden="true"/>}{task.unreadDiscussion&&<sup aria-label="Unread discussion">●</sup>}{!register&&!task.unreadDiscussion&&task.discussion.length > 0 && <sup>{task.discussion.length}</sup>}</button>}
          {!context&&register&&actions.discuss&&<button type="button" className="glyph discussion" aria-label={'Discuss '+task.text}
            onClick={()=>actions.discuss?.(key)}><MessageCircle size={15} aria-hidden="true"/>{task.unreadDiscussion&&<sup aria-label="Unread discussion">●</sup>}{Boolean(task.messageCount||task.discussion.length)&&<small>{task.messageCount||task.discussion.length}</small>}</button>}
          {!context&&register&&Boolean(task.fileCount)&&<span className="chip" aria-label={task.fileCount+' discussion attachments'}><Paperclip size={12} aria-hidden="true"/>{task.fileCount}</span>}
          {!context&&register&&<span className="chip register-status">{status(state.tasks,task)}</span>}
        </div>
        {context ? <div className="task-meta">Master task context</div> : <div className="task-meta">
          <Owner task={task} update={actions.update} directory={state.directory}/>
          <ChipPicker label={'Department for '+task.text} placeholder="Find a department" value={task.department}
            options={(state.directory?.departments||departments).map(name=>({value:name,name}))}
            trigger={<span className="department-chip"><i/>{task.department}</span>}
            change={department=>{if(department!==task.department)actions.update(task,{department},'Changed department')}}/>
          <ChipPicker label={'Workspace for '+task.text} placeholder="Find a workspace"
            value={task.workspace} options={[{value:'',name:'Standalone'},...workspacesFor(state.directory).map(item=>({value:item.id,name:item.name,detail:item.detail}))]}
            trigger={task.workspace?workspaceName(task.workspace,state.directory):<><Plus size={12} aria-hidden="true"/>Workspace</>}
            create={(!task.workspace||task.workspace.startsWith('legacy:'))&&!task.parent&&actions.createWorkspace?async label=>{const workspace=await actions.createWorkspace!(label);actions.update(task,{workspace},'Linked workspace')}:undefined}
            change={workspace=>actions.update(task,{workspace},'Changed workspace')}/>
          <DateChip task={task} overdue={overdue} update={actions.update}/>
          <Popover label={'Priority for '+task.text} className={'chip priority-chip '+appearance} trigger={<>
            {!completed&&priority==='Urgent'&&<Flame size={14} aria-hidden="true"/>}{priority}
          </>}>{close=><div className="picker-list">
            {priorities.map(value=><button type="button" key={value} aria-pressed={value===priority}
              className="picker-option" onClick={()=>{if(value!==priority)actions.update(task,{priority:value},'Changed priority to '+value);close()}}>
              {value==='Urgent'&&<Flame size={14} aria-hidden="true"/>}{value}
            </button>)}
          </div>}</Popover>
          {task.rawStatus&& !['To do','Complete'].includes(task.rawStatus)&&<span className="chip">{task.rawStatus}</span>}
          <RowMenu state={state} task={task} pad={pad} previous={previous} next={next} actions={actions} register={register}/>
        </div>}
        </div>
        {dragging && <div className="drop-child" data-drop-pad={pad.id} data-drop-parent={key}>Drop to nest under {task.text}</div>}
        {editor?.(key)}
        {!folded && group(key, depth + 1, new Set(seen).add(key))}
      </div>]
    })
  }
  return <>
    {dragging&&<div className="drop-child" data-drop-pad={pad.id} data-drop-promote="true">Drop here to promote to a master</div>}
    {group(undefined, 0, new Set())}
  </>
}
