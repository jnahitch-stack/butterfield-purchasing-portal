import type { CSSProperties } from 'react'

export const padPalettes = {
  lemon: ['Lemon', '#FFF0A6', '#FFFBEA'],
  peach: ['Peach', '#FFD9AD', '#FFF5E9'],
  coral: ['Coral', '#FFB6B8', '#FFF0F0'],
  pink: ['Pink', '#F9C5E2', '#FFF0F8'],
  lilac: ['Lilac', '#E4CDFB', '#F8F1FF'],
  sky: ['Sky', '#CBE6FF', '#F0F8FF'],
  blue: ['Blue', '#BBD4FC', '#EFF5FF'],
  mint: ['Mint', '#C3F0D4', '#F0FBF4'],
  teal: ['Teal', '#B8F0E8', '#EDFDF9'],
  lime: ['Lime', '#DBF2B5', '#F6FCEB'],
  neutral: ['Neutral', '#E8EAF0', '#FAFAFC']
} as const

export type PadColour = keyof typeof padPalettes
export const padColours = Object.keys(padPalettes) as PadColour[]
export const priorities = ['Normal', 'Low', 'High', 'Urgent'] as const
export type Priority = typeof priorities[number]

// Prototype mapping for the configurable Classic catalogue. The foregrounds
// are deliberately darker than the illustrative category markers.
export const departmentTones: Record<string, [string,string,string]> = {
  General: ['#64748B','#EEF2F8','#394860'],
  Estimating: ['#7047AA','#F0E9FF','#503083'],
  Projects: ['#2565A9','#E8F3FE','#174A7B'],
  Procurement: ['#16806F','#E5F8EF','#145C49']
}
export const avatarTones: Record<string,[string,string]> = {
  Me: ['#EEE7FF','#51337E'],
  'Alex Morgan': ['#DCEEFF','#184B78'],
  'Sam Taylor': ['#E4F5EF','#17654E'],
  Unallocated: ['#E9EDF3','#425069']
}
export function padStyle(colour: PadColour = 'neutral'): CSSProperties {
  const [,header,body] = padPalettes[colour] || padPalettes.neutral
  return { '--pad-header':header,'--pad-paper':body } as CSSProperties
}
export function departmentStyle(department: string): CSSProperties {
  const [marker,fill,ink] = departmentTones[department] || departmentTones.General
  return { '--department-marker':marker, '--department-fill':fill,'--department-ink':ink } as CSSProperties
}
