import { Bell, BookOpen, BriefcaseBusiness, CalendarDays, Inbox, Search, Shield } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Avatar } from './Design'

export type View = 'My Work' | 'Meetings' | 'Workspaces' | 'Inbox' | 'Admin'
const navigation = [
  {name:'My Work',route:'work',Icon:BookOpen},
  {name:'Meetings',route:'meetings',Icon:CalendarDays},
  {name:'Workspaces',route:'workspaces',Icon:BriefcaseBusiness},
  {name:'Inbox',route:'inbox',Icon:Inbox},
  {name:'Admin',route:'admin',Icon:Shield}
] as const

function readLocation(){
  const params=new URLSearchParams(location.search)
  return {view:navigation.find(item=>item.route===params.get('view'))?.name||'My Work',
    task:params.get('task')||'',space:params.get('space')||'',message:params.get('message')||'',file:params.get('file')||''}
}

export function useNavigation(){
  const [route,setRoute]=useState(readLocation)
  useEffect(()=>{
    const restore=()=>setRoute(readLocation())
    window.addEventListener('popstate',restore)
    return ()=>window.removeEventListener('popstate',restore)
  },[])
  function navigate(view:View,options:{task?:string;space?:string;message?:string;file?:string}={}){
    const url=new URL(location.href)
    url.searchParams.set('view',navigation.find(item=>item.name===view)!.route)
    for(const key of ['task','space','message','file'] as const){
      const value=options[key]
      if(value)url.searchParams.set(key,value)
      else url.searchParams.delete(key)
    }
    if(url.href!==location.href)history.pushState(null,'',url)
    setRoute(readLocation())
  }
  return {route,navigate}
}

export function ApplicationShell({view,navigate,identity,search,setSearch,unread,status,controls,modeLabel,searchResults,admin,children}:{
  view:View;navigate:(view:View)=>void;identity:string;search:string;setSearch:(value:string)=>void;
  admin?:boolean;unread:number;status:ReactNode;controls?:ReactNode;modeLabel?:string;searchResults?:{id:string;label:string;open:()=>void}[];children:ReactNode
}){
  return <>
    <header className="topbar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">C</span><div><strong>Centurian</strong><span className="next-label">Next</span></div></div>
      <nav aria-label="Primary">
        {navigation.filter(item=>item.name!=='Admin'||admin).map(({name,Icon})=><button type="button" key={name} aria-current={view===name?'page':undefined}
          onClick={()=>navigate(name)}><Icon size={16} aria-hidden="true"/>{name}</button>)}
      </nav>
      <div className="shell-controls"><label className="shell-search"><Search size={17} aria-hidden="true"/>
        <input aria-label="Search" type="search" placeholder="Search tasks or jobs" value={search}
          onChange={event=>setSearch(event.target.value)}/>
      </label><button type="button" className="icon-button notification" aria-label={'Notifications · '+unread+' unread'}
        onClick={()=>navigate('Inbox')}><Bell size={19} aria-hidden="true"/>{unread>0&&<sup>{unread}</sup>}</button>
      <span role="img" aria-label={'Signed in as '+identity} title={identity}><Avatar name={identity} size="medium"/></span>
      </div>
    </header>
    <main>
      <div className="feedback">{modeLabel&&<strong className="chip">{modeLabel}</strong>}<span role="status" aria-live="polite">{status}</span>{controls}</div>
      {search.trim()&&searchResults&&(view!=='My Work'||searchResults.length>0)&&<section className="simple-view global-results" aria-label="Task search results">
        <h2>Search results</h2>
        {searchResults.length?<ul>{searchResults.map(item=><li key={item.id}>
          <button type="button" onClick={item.open}>{item.label}</button>
        </li>)}</ul>:<p>No matching tasks in your register.</p>}
      </section>}
      {children}
    </main>
  </>
}
