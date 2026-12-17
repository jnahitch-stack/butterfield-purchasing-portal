import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Palette } from 'lucide-react'
import { avatarTones, padColours, padPalettes, type PadColour } from './design'

export function Avatar({ name, size = 'small' }: {name:string;size?:'small'|'medium'}) {
  const initials = name==='Unallocated'?'–':name.split(' ').map(part=>part[0]).join('').slice(0,2)
  const [background,color] = avatarTones[name] || avatarTones.Unallocated
  return <span className={'avatar '+size} aria-hidden="true" style={{background,color}}>{initials}</span>
}

export function Popover({ label, className='chip', trigger, children, wide=false }: {
  label:string; className?:string; trigger:ReactNode; children:(close:()=>void)=>ReactNode; wide?:boolean
}) {
  const anchor=useRef<HTMLButtonElement>(null)
  const surface=useRef<HTMLDivElement>(null)
  const [open,setOpen]=useState(false)
  const [position,setPosition]=useState<CSSProperties>({visibility:'hidden'})
  const close=()=>{setOpen(false);anchor.current?.focus({preventScroll:true})}
  useLayoutEffect(()=>{
    if(!open||!anchor.current||!surface.current)return
    function place(){
      const trigger=anchor.current?.getBoundingClientRect()
      const panel=surface.current
      if(!trigger||!panel)return
      const width=Math.min(wide?304:248,innerWidth-20)
      const below=innerHeight-trigger.bottom-12
      const above=trigger.top-12
      const height=panel.scrollHeight
      const down=below>=Math.min(height,above)
      setPosition({width,left:Math.max(10,Math.min(trigger.left,innerWidth-width-10)),
        top:down?trigger.bottom+5:undefined,bottom:down?undefined:innerHeight-trigger.top+5,
        maxHeight:Math.max(80,down?below:above)})
    }
    place()
    const target=surface.current.querySelector<HTMLElement>('input,button:not([disabled])')
    target?.focus({preventScroll:true})
    window.addEventListener('resize',place)
    window.addEventListener('scroll',place,true)
    return ()=>{window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true)}
  },[open,wide])
  useEffect(()=>{
    if(!open)return
    const dismiss=(event:PointerEvent)=>{
      const target=event.target
      if(target instanceof Node&&!surface.current?.contains(target)&&!anchor.current?.contains(target))setOpen(false)
    }
    const keyboard=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();close()}}
    document.addEventListener('pointerdown',dismiss)
    document.addEventListener('keydown',keyboard)
    return ()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',keyboard)}
  },[open])
  return <>
    <button ref={anchor} className={className} type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={open}
      onClick={()=>setOpen(!open)}>{trigger}</button>
    {open&&createPortal(<div ref={surface} className="popover" role="dialog" aria-label={label} style={position}>{children(close)}</div>,document.body)}
  </>
}

export function ChipPicker<T extends string>({ label, trigger, options, value, placeholder, change, create }: {
  label:string; trigger:ReactNode; options:{value:T; name:string; detail?:string; avatar?:boolean}[];
  value:T; placeholder:string; change:(value:T)=>void; create?:(label:string)=>Promise<void>
}) {
  return <Popover label={label} trigger={trigger}>{close=><PickerOptions options={options} value={value} placeholder={placeholder}
    create={create?async label=>{await create(label);close()}:undefined} choose={option=>{change(option);close()}}/>}</Popover>
}

function PickerOptions<T extends string>({ options,value,placeholder,choose,create }:{
  options:{ value:T; name:string; detail?:string; avatar?:boolean }[];value:T;placeholder:string;choose:(value:T)=>void;create?:(label:string)=>Promise<void>
}) {
  const [query,setQuery]=useState('')
  const [creating,setCreating]=useState(false)
  const [error,setError]=useState('')
  const shown=options.filter(option=>[option.name,option.detail||''].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="picker-list">
    <input aria-label={placeholder} placeholder={placeholder} type="search" value={query} onChange={event=>setQuery(event.target.value)}
      onKeyDown={event=>{if(event.key==='Enter'&&shown.length===1){event.preventDefault();choose(shown[0].value)}}}/>
    {shown.map(option=><button key={option.value} type="button" className="picker-option" aria-pressed={option.value===value}
      onClick={()=>choose(option.value)}>
      {option.avatar&&<Avatar name={option.name}/>}<span>{option.name}{option.detail&&<small>{option.detail}</small>}</span>
      {option.value===value&&<Check size={15} aria-hidden="true"/>}
    </button>)}
    {create&&query.trim()&&!options.some(option=>option.name.toLowerCase()===query.trim().toLowerCase())&&<button type="button" disabled={creating} onClick={async()=>{
      setCreating(true);setError('')
      try{await create(query.trim())}catch(reason){setError(reason instanceof Error?reason.message:'Workspace could not be created.')}finally{setCreating(false)}
    }}>Create workspace “{query.trim()}”</button>}
    {error&&<p role="alert">{error}</p>}
    {!shown.length&&<span className="quiet-copy">No matches</span>}
  </div>
}

export function ColourPicker({name,colour,change}:{name:string;colour:PadColour;change:(colour:PadColour)=>void}) {
  return <Popover className="icon-button colour-button" label={'Colour for '+name} wide trigger={<>
    <span className="swatch current-swatch" style={{background:padPalettes[colour][1]}}/><Palette size={13} aria-hidden="true"/>
  </>}>{close=><div className="palette-picker">
    <strong>Notepad colour</strong><div className="palette-grid">
      {padColours.map(key=><button type="button" key={key} aria-pressed={key===colour} className="palette-option"
        onClick={()=>{change(key);close()}}>
        <span className="swatch" style={{background:padPalettes[key][1]}}>{key===colour&&<Check size={13} aria-hidden="true"/>}</span>
        {padPalettes[key][0]}
      </button>)}
    </div>
  </div>}</Popover>
}

export function Chevron(){return <ChevronDown size={12} aria-hidden="true"/>}
