import { useEffect, useRef, useState, type PointerEvent as ReactPointer } from 'react'
import type { Destination, Rect } from './model'

function track(event: ReactPointer<HTMLElement>, update: (event: PointerEvent) => void,
  finish: (event: PointerEvent) => void, cancel: () => void) {
  const pointer = event.pointerId
  const abort = new AbortController()
  const options = { signal: abort.signal }
  const stop = () => { abort.abort(); cancel() }
  event.currentTarget.setPointerCapture(pointer)
  window.addEventListener('pointermove', event => { if (event.pointerId === pointer) update(event) }, options)
  window.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer) return
    abort.abort()
    finish(event)
  }, options)
  window.addEventListener('pointercancel', event => { if (event.pointerId === pointer) stop() }, options)
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); stop() }
  }, options)
  return () => abort.abort()
}

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
export const deskHeight = 3000

export function constrain(rect: Rect, width: number): Rect {
  const w = clamp(rect.w, Math.min(250, width), Math.min(780, width))
  const h = clamp(rect.h, 155, 820)
  return { w, h, x: clamp(rect.x, 0, width - w), y: clamp(rect.y, 0, deskHeight - 65) }
}

export function usePadGesture() {
  const [live, setLive] = useState<{ pad: string; rect: Rect }>()
  const cleanup = useRef<() => void>(undefined)
  useEffect(() => () => cleanup.current?.(), [])

  function start(event: ReactPointer<HTMLElement>, pad: string, initial: Rect, desk: HTMLElement, action: string,
    commit: (rect: Rect) => void) {
    if (event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    cleanup.current?.()
    const scroller = desk.parentElement!
    const start = { x: event.clientX + scroller.scrollLeft, y: event.clientY + scroller.scrollTop }
    const next = (move: PointerEvent) => {
      const dx = move.clientX + scroller.scrollLeft - start.x
      const dy = move.clientY + scroller.scrollTop - start.y
      const w = action.includes('e') ? clamp(initial.w + dx, 250, Math.min(780, desk.clientWidth - initial.x)) : initial.w
      const h = action.includes('s') ? initial.h + dy : initial.h
      return constrain(action === 'move' ? { ...initial, x: initial.x + dx, y: initial.y + dy }
        : { ...initial, w, h }, desk.clientWidth)
    }
    cleanup.current = track(event, move => setLive({ pad, rect: next(move) }), end => {
      setLive(undefined)
      commit(next(end))
    }, () => setLive(undefined))
  }
  return { live, start }
}

type Hover = { destination: Destination; marker: { x: number; y: number; w: number; h: number } }
type Drag = { text: string; x: number; y: number; hover?: Hover; mode: 'move' | 'link' }

function hit(x: number, y: number): Hover | undefined {
  const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop-pad]')
  const pad = element?.dataset.dropPad
  if (!element || !pad) return
  const rect = element.getBoundingClientRect()
  const task = element.dataset.dropTask
  if(element.dataset.dropPromote)return {destination:{pad,promote:true},marker:{x:rect.left,y:rect.top,w:rect.width,h:rect.height}}
  if (element.dataset.dropParent) return { destination: { pad, parent: element.dataset.dropParent },
    marker: { x: rect.left, y: rect.top, w: rect.width, h: rect.height } }
  const after = y > rect.top + rect.height / 2
  return { destination: { pad, ...(task ? after ? { after: task } : { before: task } : {}) },
    marker: { x: rect.left, y: after && task ? rect.bottom : rect.top, w: rect.width, h: 2 } }
}

function scrollAt(x: number, y: number) {
  const target = document.elementFromPoint(x, y)
  for (const container of [target?.closest('.pad-body'), document.querySelector('.desk-scroll')]) {
    if (!(container instanceof HTMLElement)) continue
    const bounds = container.getBoundingClientRect()
    const direction = y < bounds.top + 35 ? -1 : y > bounds.bottom - 35 ? 1 : 0
    if (!direction) continue
    const previous = container.scrollTop
    container.scrollTop += direction * 12
    if (container.scrollTop !== previous) return true
  }
  return false
}

export function useTaskGesture(onCancel: () => void) {
  const [drag, setDrag] = useState<Drag>()
  const cleanup = useRef<() => void>(undefined)
  useEffect(() => () => cleanup.current?.(), [])

  function start(event: ReactPointer<HTMLElement>, text: string, mode: 'move' | 'link',
    drop: (destination: Destination, mode: 'move' | 'link') => void) {
    if (event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    cleanup.current?.()
    let latest: PointerEvent = event.nativeEvent
    let active = false
    let frame = 0
    const origin = { x: event.clientX, y: event.clientY }
    const paint = () => {
      const { clientX: x, clientY: y, altKey } = latest
      setDrag({ text, x, y, hover: hit(x, y), mode: altKey ? 'link' : mode })
    }
    const tick = () => {
      if (scrollAt(latest.clientX, latest.clientY)) paint()
      frame = requestAnimationFrame(tick)
    }
    const stop = track(event, move => {
      latest = move
      if (!active && Math.hypot(move.clientX - origin.x, move.clientY - origin.y) < 6) return
      if (!active) { active = true; frame = requestAnimationFrame(tick) }
      paint()
    }, end => {
      cancelAnimationFrame(frame)
      setDrag(undefined)
      if (!active) return
      const hover = hit(end.clientX, end.clientY)
      if (hover) drop(hover.destination, end.altKey ? 'link' : mode)
      else onCancel()
    }, () => {
      cancelAnimationFrame(frame)
      setDrag(undefined)
      if (active) onCancel()
    })
    cleanup.current = () => { cancelAnimationFrame(frame); stop() }
  }
  return { drag, start }
}
