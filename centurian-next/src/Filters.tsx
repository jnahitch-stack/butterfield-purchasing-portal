import { priorities } from './design'
import { departments, emptyFilter, people, scopes, workspaces, type Filter, type Scope, type Directory, workspacesFor } from './model'

export function Filters({ value, update, scope, onScope, directory, showSearch=true,showWorkspace=true }: {
  value: Filter; update: (filter: Filter) => void; scope?: Scope; onScope?: (value: Scope) => void; showSearch?:boolean; showWorkspace?:boolean; directory?:Directory
}) {
  const choices: [keyof Filter, string, [string, string][]][] = [
    ['person', 'Person', directory?directory.people.map(person=>[person.id,person.name]):people.map(person => [person, person])],
    ['workspace', 'Workspace', [...workspacesFor(directory).map(item => [item.id, item.name] as [string, string]), ['standalone', 'Standalone']]],
    ['department', 'Department', (directory?.departments||departments).map(text => [text, text])],
    ['priority', 'Priority', priorities.map(value=>[value,value])],
    ['status', 'Status', [['Open', 'Open'], ['Complete', 'Complete']]],
    ['deadline', 'Deadline', [['overdue', 'Overdue'], ['upcoming', 'Upcoming'], ['undated', 'Undated']]]
  ]
  return <div className="filters">
    {scope && <label>Scope<select aria-label="Scope" value={scope} onChange={event => onScope?.(event.target.value as Scope)}>
      {scopes.map(item => <option key={item} value={item}>{item==='My Requests'?'My Requests · Requested by me':item}</option>)}</select></label>}
    {choices.filter(([key])=>showWorkspace||key!=='workspace').map(([key, label, options]) => <label key={key}>{label}<select aria-label={label} value={value[key]||''}
      onChange={event => update({ ...value, [key]: event.target.value })}>
      <option value="">Any</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select></label>)}
    {showSearch&&<label className="search">Search<input type="search" aria-label="Search" value={value.search} placeholder="Task or job"
      onChange={event => update({ ...value, search: event.target.value })}/></label>}
    <button className="quiet" type="button" onClick={() => update(emptyFilter())}>Clear filters</button>
  </div>
}
