import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { people, progress, status, today, workspaces, workspaceName, type Destination, type Pad, type Person, type State, type Task } from './model'

export type RowActions = {
  update: (task: Task, values: Partial<Task>, event: string) => void
  nest: (task: string, parent?: string) => void
  arrange: (task: string, source: string, target: Destination, mode: 'move' | 'link') => void
  open: (task: string) => void
  child: (task: string) => void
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

function Owner({ task, update }: {task: Task; update: RowActions['update']}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState<CSSProperties>()
  const matches = people.filter(person => person.toLowerCase().includes(query.toLowerCase()))
  const choose = (person: Person) => {
    if (person !== task.owner) update(task, { owner: person }, 'Assigned to ' + person)
    setOpen(false)
  }
  return <span className="owner-control" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <button className="chip" type="button" aria-label={'Assign ' + task.text} aria-expanded={open}
      onClick={event => { setPosition(popupPosition(event.currentTarget, 155)); setQuery(''); setOpen(!open) }}>{task.owner}</button>
    {open && <span className="picker" style={position}>
      <input autoFocus type="search" aria-label="Find a person" value={query} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape') { const control=event.currentTarget.closest('.owner-control'); control?.querySelector('button')?.focus(); setOpen(false) }
          if (event.key === 'Enter' && matches.length === 1) choose(matches[0])
        }}/>
      {matches.map(person => <button type="button" key={person} onClick={() => choose(person)}>{person}</button>)}
      {!matches.length && <span>No matching people</span>}
    </span>}
  </span>
}

function TaskText({ task, update }: { task: Task; update: RowActions['update'] }) {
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
  return <button className={'task-text ' + (task.done ? 'done' : '')} type="button" onClick={() => setDraft(task.text)}
    aria-label={'Edit ' + task.text}>{task.text}</button>
}

function RowMenu({ state, task, pad, previous, next, actions }: {
  state: State; task: Task; pad: Pad; previous?: string; next?: string; actions: RowActions
}) {
  const [target, setTarget] = useState('')
  const [position, setPosition] = useState<CSSProperties>()
  return <details className="task-menu" onToggle={event=>{
    const anchor=event.currentTarget.firstElementChild
    if(event.currentTarget.open&&anchor instanceof HTMLElement)setPosition(popupPosition(anchor,290))
  }}>
    <summary aria-label={'Action options for ' + task.text}>···</summary>
    <div className="menu-body" style={position}>
      <button type="button" onClick={() => actions.child(task.id)}>Add child</button>
      {previous && <button type="button" onClick={() => actions.nest(task.id, previous)}>Indent under previous</button>}
      {task.parent && <button type="button" onClick={() => actions.nest(task.id, state.tasks[task.parent!]?.parent)}>Outdent</button>}
      {pad.mode === 'manual' && previous && <button type="button"
        onClick={() => actions.arrange(task.id, pad.id, { pad: pad.id, before: previous }, 'move')}>Move up</button>}
      {pad.mode === 'manual' && next && <button type="button"
        onClick={() => actions.arrange(task.id, pad.id, { pad: pad.id, after: next }, 'move')}>Move down</button>}
      {pad.references.includes(task.id) && <button type="button" onClick={() => actions.remove(task.id, pad.id)}>Remove reference</button>}
      <label>Other notepad<select value={target} onChange={event => setTarget(event.target.value)}>
        <option value="">Choose</option>{state.pads.filter(item => item.id !== pad.id && item.mode === 'manual')
          .map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select></label>
      <div className="button-pair">
        <button type="button" disabled={!target || !pad.references.includes(task.id)}
          onClick={() => actions.arrange(task.id, pad.id, { pad: target }, 'move')}>Move</button>
        <button type="button" disabled={!target}
          onClick={() => actions.arrange(task.id, pad.id, { pad: target }, 'link')}>Link</button>
      </div>
    </div>
  </details>
}

export function TaskRows({ state, pad, tree, actions, dragging }: {
  state: State; pad: Pad; tree: ReturnType<typeof import('./model').taskTree>; actions: RowActions; dragging: boolean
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
      const previous = keys[index - 1], next = keys[index + 1]
      const keyboard = (event: KeyboardEvent) => {
        if (!event.altKey) return
        if (event.key === 'ArrowRight' && previous) { event.preventDefault(); actions.nest(key, previous) }
        if (event.key === 'ArrowLeft' && task.parent) { event.preventDefault(); actions.nest(key, state.tasks[task.parent]?.parent) }
        if (event.key === 'ArrowUp' && previous) { event.preventDefault(); actions.arrange(key, pad.id, { pad: pad.id, before: previous }, 'move') }
        if (event.key === 'ArrowDown' && next) { event.preventDefault(); actions.arrange(key, pad.id, { pad: pad.id, after: next }, 'move') }
      }
      return [<div key={key} className={'task-branch' + (context ? ' context' : '')} data-task={key}
        style={{ '--depth': Math.min(4, depth) } as React.CSSProperties}>
        <div className="task-line" data-drop-pad={pad.id} data-drop-task={key}>
          {!context && <button type="button" className="grip" aria-label={'Drag ' + task.text}
            title="Drag; Alt+arrow to reorder or nest" onKeyDown={keyboard}
            onPointerDown={event => actions.drag(event, task, pad)}>⠿</button>}
          {children.length > 0 && <button type="button" className="glyph" aria-label={'Toggle subtasks of ' + task.text}
            aria-expanded={!folded} onClick={() => actions.fold(key, pad.id)}>{folded ? '▸' : '▾'}</button>}
          {!context && !totals.total && <input className="check" type="checkbox" checked={task.done}
            aria-label={(task.done ? 'Reopen ' : 'Complete ') + task.text}
            onChange={event => actions.update(task, { done: event.target.checked }, event.target.checked ? 'Completed action' : 'Reopened action')}/>}
          {context ? <span className="context-name">{task.text}</span> : <TaskText task={task} update={actions.update}/>}
          {!!totals.total && <span className="counter" aria-label={totals.complete + ' of ' + totals.total + ' subtasks complete'}>{totals.complete}/{totals.total}</span>}
          {!context && <button type="button" className="glyph discussion" aria-label={'Open details for ' + task.text}
            onClick={() => actions.open(key)}>···{task.discussion.length > 0 && <sup>{task.discussion.length}</sup>}</button>}
        </div>
        {context ? <div className="task-meta">Master task context</div> : <div className="task-meta">
          <Owner task={task} update={actions.update}/>
          <select className="chip workspace-chip" aria-label={'Workspace for ' + task.text} value={task.workspace}
            onChange={event => actions.update(task, { workspace: event.target.value }, 'Changed workspace')}>
            <option value="">Standalone</option>{workspaces.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
          {task.programme ? <span className="chip" title="Controlled by programme">{task.due || 'Undated'} · Programme</span> :
            <input className={'chip date-chip'+(task.due && task.due < today() && status(state.tasks,task)==='Open'?' overdue':'')}
              type="date" aria-label={'Due date for ' + task.text} value={task.due}
              onChange={event => actions.update(task, { due: event.target.value }, 'Changed deadline')}/>}
          <RowMenu state={state} task={task} pad={pad} previous={previous} next={next} actions={actions}/>
        </div>}
        {dragging && <div className="drop-child" data-drop-pad={pad.id} data-drop-parent={key}>Drop to nest under {task.text}</div>}
        {!folded && group(key, depth + 1, new Set(seen).add(key))}
      </div>]
    })
  }
  return <>{group(undefined, 0, new Set())}</>
}
