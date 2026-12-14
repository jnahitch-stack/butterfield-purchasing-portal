import { emptyFilter, type State, type Task } from './model'

const key = 'centurian-next-cn01-v1'
const task = (id: string, text: string, overrides: Partial<Task> = {}): Task => ({
  id, text, owner: 'Me', requester: 'Me', workspace: 'harbour', department: 'Estimating',
  due: '', done: false, priority: 'Normal', discussion: [], ...overrides
})
export const starter = (): State => ({
  tasks: {
    tender: task('tender', 'Issue Harbour tender'),
    price: task('price', 'Check supplier prices', { parent: 'tender', priority: 'Urgent', discussion: [{ id: 'm1', author: 'Sam Taylor', text: 'Supplier has confirmed the revised lead time.' }] }),
    survey: task('survey', 'Confirm survey allowance', { parent: 'tender', owner: 'Alex Morgan', done: true, priority: 'Urgent' }),
    drawing: task('drawing', 'Review drawings', { workspace: 'ridge', department: 'Projects', due: '2027-01-15', programme: true, priority: 'High' }),
    samples: task('samples', 'Call back about samples', { workspace: '', department: 'General' }),
    proof: task('proof', 'Approve reception sign proof', { workspace: 'ridge', department: 'Projects', owner: 'Alex Morgan', due: '2025-12-02' }),
    supplier: task('supplier', 'Confirm delivery window', { workspace: '', department: 'Procurement', owner: 'Sam Taylor', priority: 'Low' }),
    followup: task('followup', 'Send photos to the site team', { workspace: 'ridge', department: 'Projects', priority: 'Normal' })
  },
  pads: [
    { id: 'harbour-pad', name: 'Harbour Retail', mode: 'manual', references: ['tender', 'price', 'survey'], filter: emptyFilter(),
      desktop: { x: 28, y: 34, w: 390, h: 350 }, z: 1, collapsed: false, colour: 'lemon' },
    { id: 'quotes-pad', name: 'Quotes', mode: 'manual', references: ['price', 'drawing', 'samples'], filter: emptyFilter(),
      desktop: { x: 446, y: 76, w: 365, h: 382 }, z: 2, collapsed: false, colour: 'lilac' },
    { id: 'site-pad', name: 'Site delivery', mode: 'manual', references: ['proof','followup'], filter: emptyFilter(),
      desktop: { x: 840, y: 42, w: 350, h: 267 }, z: 3, collapsed: false, colour: 'sky' },
    { id: 'week-pad', name: 'This week', mode: 'manual', references: ['supplier','followup'], filter: emptyFilter(),
      desktop: { x: 840, y: 334, w: 350, h: 273 }, z: 4, collapsed: false, colour: 'mint' }
  ],
  events: [{ id: 'e1', task: 'price', text: 'Sam Taylor mentioned you in discussion', kind: 'mention', at: '2026-12-14T10:00:00Z' }],
  chats: { harbour: [{ id: 'c1', author: 'Alex Morgan', text: 'Tomorrow’s tender review is at 10.' }, { id: 'c2', author: 'Sam Taylor', text: 'Pricing action for the review', task: 'price' }], ridge: [] },
  filters: emptyFilter(), scope: 'Team', folded: []
})
export function load(): State {
  try {
    const value: State = JSON.parse(localStorage.getItem(key) || 'null')
    if (value?.tasks && Array.isArray(value.pads) && Array.isArray(value.events) && value.filters && value.folded) return { ...value,
      pads:value.pads.map(pad=>({...pad,colour:pad.colour||'neutral'})),
      tasks:Object.fromEntries(Object.entries(value.tasks).map(([id,task])=>[id,{...task,priority:task.priority||'Normal'}]))
    }
  } catch { /* An unreadable prototype session can fall back to the synthetic examples. */ }
  return starter()
}
export function save(state: State) {
  try { localStorage.setItem(key, JSON.stringify(state)); return true } catch { return false }
}
