import { Flame, GripVertical, Maximize2, Minimize2, Minus, MoreHorizontal, Plus } from 'lucide-react'
import { ColourPicker } from './Design'
import { padColours, padStyle } from './design'
import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import { Filters } from './Filters'
import { TaskRows, type RowActions } from './TaskRows'
import { constrain, deskHeight, usePadGesture, useTaskGesture } from './gestures'
import { defaultCompletion, emptyFilter, id, status, taskTree, today, workspacesFor, type Destination, type Pad, type Rect, type State } from './model'

type DeskProps = {
  state: State; mobile: boolean; setState: (state: State) => void
  commit: (state: State, message: string) => void
  capture: (pad: Pad, lines: string[], parent?: string, privateTask?:boolean) => { remainder: string; outside?: string } | Promise<{ remainder: string; outside?: string }>
  actions: Omit<RowActions, 'child' | 'drag'>
  startPad?:(pad:Pad)=>void
  sharing?: (pad:Pad)=>ReactNode
  message: (text: string) => void
}

export function layoutFor(pad: Pad, index: number, mobile: boolean, width: number): Rect {
  const existing = mobile ? pad.mobile || { x: 0, y: 12 + index * 360, w: Math.max(250, width - 12), h: 338 } : pad.desktop
  return constrain(existing, width)
}

export function Desk({ state, mobile, setState, commit, capture, actions, message, sharing, startPad }: DeskProps) {
  const desk = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLInputElement>(null)
  const restoreFocus = useRef<string | undefined>(undefined)
  const fields = useRef(new Map<string, HTMLTextAreaElement>())
  const pending = useRef('')
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    const timer=window.setInterval(()=>setNow(Date.now()),60000)
    return ()=>window.clearInterval(timer)
  },[])
  const completion=state.completion||defaultCompletion
  const [width, setWidth] = useState(980)
  const [mobileFilters, setMobileFilters] = useState(false)
  const [dragMode, setDragMode] = useState<'move' | 'link'>('move')
  const [childFor, setChildFor] = useState<Record<string, string>>({})
  const [privateDrafts,setPrivateDrafts]=useState<Record<string,boolean>>({})
  const [saving, setSaving] = useState<string>()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [savedOutside, setSavedOutside] = useState<Record<string,string|undefined>>({})
  const viewKey=JSON.stringify([state.scope,state.filters,width,mobile])
  const [placements,setPlacements]=useState<{key:string;rects:Record<string,Rect>}>({key:'',rects:{}})
  const geometry = usePadGesture()
  const movement = useTaskGesture(() => message('Drag cancelled.'))
  useEffect(() => {
    const surface = desk.current
    if (!surface) return
    const resize = new ResizeObserver(() => setWidth(surface.clientWidth))
    resize.observe(surface)
    return () => resize.disconnect()
  }, [])
  useEffect(() => {
    if (!pending.current) return
    const field = fields.current.get(pending.current)
    if (field) { field.focus({ preventScroll: true }); field.scrollIntoView({ block: 'nearest' }); pending.current = '' }
  }, [state.pads])

  useEffect(() => {
    if (!restoreFocus.current) return
    const target = document.getElementById(restoreFocus.current)
    if (target) target.focus({ preventScroll: true })
    restoreFocus.current = undefined
  }, [state.pads])

  function minimise(pad: Pad, collapsed: boolean) {
    restoreFocus.current = (collapsed ? 'restore-pad-' : 'minimise-pad-') + pad.id
    commit({
      ...state,
      focus: undefined,
      pads: state.pads.map(item => item.id === pad.id ? { ...item, collapsed } : item)
    }, collapsed ? 'Notepad minimised.' : 'Notepad restored.')
  }

  function update(pad: Pad, changes: Partial<Pad>, label: string) {
    commit({ ...state, pads: state.pads.map(item => item.id === pad.id ? { ...item, ...changes } : item) }, label)
  }
  function place(pad: Pad, rect: Rect) {
    if(reflow){
      setPlacements(current=>({key:viewKey,rects:{...(current.key===viewKey?current.rects:{}),[pad.id]:rect}}))
      return
    }
    update(pad, { [mobile ? 'mobile' : 'desktop']: rect, z: Math.max(0, ...state.pads.map(item => item.z)) + 1 }, 'Notepad layout saved.')
  }
  function create(label: string, planDate?:string) {
    const padId = id()
    const scroll = desk.current?.parentElement
    const top = scroll?.scrollTop || 0
    const x = mobile ? 0 : Math.min(state.pads.length * 35 + 25, width - 360)
    const y = Math.min(deskHeight - 380, top + 22 + (state.pads.length % 5) * 25)
    const desktop = constrain({ x, y, w: 365, h: 310 }, width)
    const pad: Pad = { id: padId, name: label, planDate, mode: 'manual', references: [], filter: emptyFilter(), colour: padColours[state.pads.length % padColours.length],
      desktop, ...(mobile ? { mobile: { ...desktop, w: width - 12 } } : {}), collapsed: false,
      z: Math.max(0, ...state.pads.map(item => item.z)) + 1 }
    if(startPad&&!planDate){startPad(pad);return}
    pending.current = padId
    commit({ ...state, pads: [...state.pads, pad], focus: undefined }, 'Notepad created.')
  }
  function writer(pad:Pad,parent?:string){
    const draftKey=parent?pad.id+':child:'+parent:pad.id
    return <form className={'write-line'+(parent?' inline-child':'')} data-drop-pad={pad.id} onSubmit={async event=>{
                event.preventDefault()
                if(saving)return
                setSaving(pad.id)
                try{
                const {remainder,outside}=await capture(pad,(drafts[draftKey]||'').split(/\r?\n/),parent,privateDrafts[draftKey])
                setSavedOutside({...savedOutside,[pad.id]:outside})
                setDrafts(current=>({...current,[draftKey]:remainder}))
                if(!remainder)setChildFor({...childFor,[pad.id]:''})
                }finally{setSaving(undefined);requestAnimationFrame(()=>fields.current.get(pad.id)?.focus())}
              }}>
                {savedOutside[pad.id]&&<button type="button" className="child-mode" onClick={()=>actions.open(savedOutside[pad.id]!)}>Open action saved outside this view</button>}
                {childFor[pad.id]&&<button type="button" className="child-mode" onClick={()=>setChildFor({...childFor,[pad.id]:''})}>
                  Child of {state.tasks[childFor[pad.id]]?.text} ×</button>}
                <textarea rows={1} ref={field=>{if(field)fields.current.set(pad.id,field);else fields.current.delete(pad.id)}}
                  onBlur={()=>{if(parent&&!(drafts[draftKey]||'').trim()&&saving!==pad.id)setChildFor(current=>({...current,[pad.id]:''}))}}
                  readOnly={saving===pad.id} aria-label={'Write in '+pad.name} placeholder={childFor[pad.id]?'Write a child action…':'Write a line…'}
                  value={drafts[draftKey]||''} onChange={event=>{const value=event.target.value;setDrafts(current=>({...current,[draftKey]:value}))}}
                  onKeyDown={event=>{
                    if(event.key==='Escape'&&parent&&!(drafts[draftKey]||'').trim()){event.stopPropagation();setChildFor(current=>({...current,[pad.id]:''}));return}
                    if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();event.currentTarget.form?.requestSubmit()}}}/>
                {pad.collaborative&&<label className="private-capture"><input type="checkbox" checked={Boolean(privateDrafts[draftKey])}
                  onChange={event=>setPrivateDrafts(current=>({...current,[draftKey]:event.target.checked}))}/> Private</label>}
                <button type="submit" disabled={Boolean(saving)} aria-label={'Add action in '+pad.name}><Plus size={17} aria-hidden="true"/></button>
              </form>
  }
  const reflow=Boolean(startPad)&&!state.focus&&(state.scope!=='My Work'||Object.values(state.filters).some(Boolean))
  const shown=reflow?state.pads.filter(p=>!p.collapsed&&taskTree(state,p,now).matched.size):state.pads
  const columns=mobile?1:Math.max(1,Math.floor(width/410))
  const cellWidth=Math.floor(width/columns)
  const stacking=[...state.pads].sort((a,b)=>a.z-b.z).map(pad=>pad.id)
  return <>
    <div className="desk-tools">
      <form onSubmit={event => {
        event.preventDefault()
        const label = name.current?.value.trim()
        create(label||'Untitled notebook')
        if (name.current) name.current.value = ''
      }}>
        <input ref={name} aria-label="New notepad name" placeholder="Name a notepad…" maxLength={60}/>
        <button type="submit" className="primary"><Plus size={16} aria-hidden="true"/>New notepad</button>
        <button type="button" onClick={()=>create('Daily plan',today())}>New daily plan</button>
      </form>
      <div className="desk-actions">
        <button type="button" onClick={()=>setState({...state,folded:[]})}>Expand all tasks</button>
        <button type="button" onClick={()=>setState({...state,folded:state.pads.flatMap(pad=>Object.keys(state.tasks).map(id=>pad.id+':'+id))})}>Collapse all tasks</button>
        {state.focus && <button type="button" onClick={() => setState({ ...state, focus: undefined })}>Restore desk</button>}
        <label>When dragging to another pad <select aria-label="Drag mode" value={dragMode}
          onChange={event => setDragMode(event.target.value as 'move' | 'link')}><option value="move">Move</option><option value="link">Link same task</option></select></label>
      </div>
    </div>
    <details className="filter-bar" open={!mobile||mobileFilters} onToggle={event=>{if(mobile)setMobileFilters(event.currentTarget.open)}}>
      <summary>Filters</summary><Filters directory={state.directory} showSearch={false} value={state.filters} update={filters => setState({ ...state, filters })}
        scope={state.scope} onScope={scope => setState({ ...state, scope })}/>
      <div className="completion-options">
        <label><input type="checkbox" checked={completion.show}
          onChange={event=>setState({...state,completion:{...completion,show:event.target.checked}})}/> Show older completed tasks</label>
        <label>Keep completed visible <select aria-label="Completed visibility interval" value={completion.hours}
          onChange={event=>setState({...state,completion:{...completion,hours:Number(event.target.value)}})}>
          <option value={1}>1 hour</option><option value={24}>24 hours (provisional default)</option><option value={168}>7 days</option>
        </select></label>
      </div>
    </details>
    <div className="desk-scroll" aria-label="Notebook desk">
      <div className={'desk'+(state.focus?' focused':'')} ref={desk}>
        {!state.pads.length && <p className="empty-desk">Create a notepad to start writing.</p>}
        {shown.map((pad, index) => {
          if (pad.collapsed || (state.focus && state.focus !== pad.id)) return null
          const initial = reflow?(placements.key===viewKey&&placements.rects[pad.id])||{x:index%columns*cellWidth,y:Math.floor(index/columns)*432,w:cellWidth-10,h:420}:layoutFor(pad, index, mobile, width)
          const rect = geometry.live?.pad === pad.id ? geometry.live.rect : initial
          const tree = taskTree(state, pad,now)
          const rowActions: RowActions = {
            ...actions,
            child: task => { setChildFor(current=>({...current,[pad.id]:task})); requestAnimationFrame(()=>fields.current.get(pad.id)?.focus()) },
            drag: (event, task, source) => movement.start(event, task.text, dragMode,
              (destination: Destination, mode) => actions.arrange(task.id, source.id, destination, mode))
          }
          const begin = (event: PointerEvent<HTMLElement>, type: string) => {
            if (!state.focus && desk.current) geometry.start(event, pad.id, initial, desk.current, type, rect => place(pad, rect))
          }
          const keyboardMove = (event: React.KeyboardEvent, resize = false) => {
            const deltas: Record<string, [number, number]> = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }
            const delta = deltas[event.key]
            if (!delta || state.focus) return
            event.preventDefault()
            const [x, y] = delta
            place(pad, constrain(resize ? { ...initial, w: initial.w + x, h: initial.h + y }
              : { ...initial, x: initial.x + x, y: initial.y + y }, width))
          }
          return <section key={pad.id} aria-label={pad.name} className="notepad"
            data-pad={pad.id} data-colour={pad.colour||'neutral'} style={{ ...padStyle(pad.colour),left: rect.x, top: rect.y, width: rect.w, height: rect.h,
              zIndex: geometry.live?.pad===pad.id ? stacking.length+1 : stacking.indexOf(pad.id)+1 }}>
            <header className="pad-header" onPointerDown={event => {
              if (event.target instanceof Element && event.target.closest('input,button,details')) return
              begin(event, 'move')
            }}>
              <button type="button" className="pad-grip" aria-label={'Move notepad '+pad.name} title="Drag or use arrow keys"
                onPointerDown={event => begin(event, 'move')} onKeyDown={event => keyboardMove(event)}><GripVertical size={19} aria-hidden="true"/></button>
              <input className="pad-title" readOnly={pad.collaborative} key={pad.name} defaultValue={pad.name} maxLength={60} aria-label={'Rename '+pad.name}
                onBlur={event => { const label=event.currentTarget.value.trim(); if (label && label!==pad.name) update(pad,{name:label},'Notepad renamed.');else event.currentTarget.value=pad.name }}
                onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();if(event.key==='Escape'){event.currentTarget.value=pad.name;event.currentTarget.blur()}}}/>
              <ColourPicker name={pad.name} colour={pad.colour||'neutral'} change={colour=>update(pad,{colour},'Notepad colour saved.')}/>
              <button type="button" className="glyph" id={'minimise-pad-'+pad.id} aria-label={'Minimise '+pad.name}
                onClick={() => minimise(pad,true)}><Minus size={16} aria-hidden="true"/></button>
              <button type="button" className="glyph" aria-label={(state.focus?'Restore desk from ':'Focus ')+pad.name}
                onClick={() => setState({ ...state, focus: state.focus ? undefined : pad.id })}>{state.focus?<Minimize2 size={15}/>:<Maximize2 size={15}/>}</button>
              {pad.urgent&&<span className="chip priority-chip urgent" title="Urgent notebook" aria-label="Urgent notebook"><Flame size={14} aria-hidden="true"/></span>}
              <details className="pad-settings">
                <summary aria-label={'Notepad options for '+pad.name}><MoreHorizontal size={17} aria-hidden="true"/></summary>
                <div>
                  {sharing?.(pad)}
                  {pad.mode==='manual'&&<label>Planning date<input type="date" value={pad.planDate||''}
                    onChange={event=>update(pad,{planDate:event.target.value||undefined},'Planning date saved.')}/></label>}
                  {!pad.collaborative&&<><label>How tasks appear<select aria-label="Membership" value={pad.mode} onChange={event=>update(pad,{mode:event.target.value as Pad['mode']},'Notepad type saved.')}>
                    <option value="manual">Manual selection</option><option value="automatic">Saved filter</option></select></label>
                  <p>{pad.mode==='manual'?'Choose existing tasks and their order.':'Tasks appear when they match your saved filters.'}</p>
                  <label>Workspace for new actions<select value={pad.workspace||''} onChange={event=>update(pad,{workspace:event.target.value||undefined},'Notebook context saved. Existing tasks stay where they are.')}>
                    <option value="">No explicit workspace</option>{workspacesFor(state.directory).filter(item=>!item.id.startsWith('legacy:')).map(item=><option value={item.id} key={item.id}>{item.name}</option>)}
                  </select></label>
                  {actions.createWorkspace&&<NewWorkspace create={actions.createWorkspace}
                    bind={workspace=>update(pad,{workspace},'Workspace created and notebook context saved.')}/>}
                  <label><input type="checkbox" checked={Boolean(pad.urgent)} onChange={event=>update(pad,{urgent:event.target.checked},'Notebook urgency saved. Task priorities are unchanged.')}/> Mark notebook urgent</label>
                  {pad.mode==='automatic'&&<Filters directory={state.directory} value={pad.filter} update={filter=>update(pad,{filter},'Notepad filters saved.')}/>}
                  </>}
                  {!pad.collaborative&&<button type="button" onClick={()=>commit({...state,focus:state.focus===pad.id?undefined:state.focus,
                    pads:state.pads.filter(item=>item.id!==pad.id)},'Notepad removed. Actions retained.')}>Remove notepad</button>}
                </div>
              </details>
            </header>
              <div className="pad-body" data-drop-pad={pad.id}>
                {pad.planDate&&<p className="plan-date"><time dateTime={pad.planDate}>{new Date(pad.planDate+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})}</time></p>}
                <TaskRows state={state} pad={pad} tree={tree} actions={rowActions} dragging={!!movement.drag} editor={parent=>childFor[pad.id]===parent?writer(pad,parent):null}/>
                {!tree.matched.size&&<p className="empty-pad">{pad.references.length||pad.mode==='automatic'?'No matching actions.':'Write the first action below.'}</p>}
              </div>
              {!childFor[pad.id]&&writer(pad)}
              {!state.focus&&<>
                <div className="resize-east" onPointerDown={event=>begin(event,'e')}/>
                <div className="resize-south" onPointerDown={event=>begin(event,'s')}/>
                <button type="button" className="resize" aria-label={'Resize '+pad.name} title="Drag or use arrow keys"
                  onPointerDown={event=>begin(event,'es')} onKeyDown={event=>keyboardMove(event,true)}>◢</button>
              </>}
          </section>
        })}
      </div>
    </div>
    {state.pads.some(pad=>pad.collapsed)&&<div className="minimised-pads" aria-label="Minimised notepads" role="group">
      {state.pads.filter(pad=>pad.collapsed).map(pad=><MinimisedPad key={pad.id} pad={pad} state={state}
        restore={()=>minimise(pad,false)}/>)}
    </div>}
    {movement.drag&&<>
      <div className="drag-ghost" style={{left:movement.drag.x+14,top:movement.drag.y+15}}>{movement.drag.mode==='link'?'Link':'Move'} · {movement.drag.text}</div>
      {movement.drag.hover&&<div className="insertion" style={{ left:movement.drag.hover.marker.x,top:movement.drag.hover.marker.y,
        width:movement.drag.hover.marker.w,height:movement.drag.hover.marker.h }}/>}
    </>}
  </>
}

function MinimisedPad({pad,state,restore}:{pad:Pad;state:State;restore:()=>void}){
  const [dismissed,setDismissed]=useState(false)
  const tasks=[...taskTree(state,pad).matched]
    .map(key=>state.tasks[key]).filter(task=>status(state.tasks,task)==='Open'&&task.rawStatus!=='Cancelled')
  const urgent=tasks.some(task=>task.priority==='Urgent')
  const preview='pad-preview-'+pad.id
  return <div className="minimised-pad" style={padStyle(pad.colour)}
    onPointerEnter={()=>setDismissed(false)} onFocus={()=>setDismissed(false)}>
    <button type="button" id={'restore-pad-'+pad.id} aria-label={'Restore '+pad.name}
      aria-describedby={preview} onClick={restore} onKeyDown={event=>{if(event.key==='Escape')setDismissed(true)}}>
      <span>{pad.name}</span><small>{tasks.length} open</small>
      {urgent&&<Flame size={14} aria-label="Urgent actions" role="img"/>}
    </button>
    <div id={preview} className="minimised-preview" hidden={dismissed}>
      {tasks.length?<ul>{tasks.slice(0,5).map(task=><li key={task.id}>{task.text}</li>)}</ul>:<p>No outstanding actions</p>}
      {tasks.length>5&&<p>{tasks.length-5} more</p>}
    </div>
  </div>
}

function NewWorkspace({create,bind}:{create:(label:string)=>Promise<string>;bind:(id:string)=>void}){
  const [label,setLabel]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function submit(){
    if(!label.trim()||busy)return
    setBusy(true);setError('')
    try{bind(await create(label.trim()));setLabel('')}catch(reason){setError(reason instanceof Error?reason.message:'Workspace could not be created.')}
    finally{setBusy(false)}
  }
  return <div>
    <label>New workspace name<input value={label} maxLength={200} onChange={event=>setLabel(event.target.value)}
      onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();void submit()}}}/></label>
    <button type="button" disabled={busy||!label.trim()} onClick={submit}>Create workspace and bind</button>
    {error&&<p role="alert">{error}</p>}
  </div>
}
