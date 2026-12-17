import { useEffect,useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

type Match={key:string;label:string;space?:string;task?:string;message?:string;file?:string}

export function useConnectedSearch(db:SupabaseClient,query:string){
  const search=query.trim()
  const [result,setResult]=useState<{search:string;matches:Match[]}>({search:'',matches:[]})
  useEffect(()=>{
    if(search.length<2)return
    let active=true
    const timer=window.setTimeout(()=>{
      const pattern='%'+search.replace(/[\\%_]/g,'\\$&')+'%'
      void Promise.all([
        db.from('centurian_spaces').select('id,name').ilike('name',pattern).order('name').limit(8),
        db.from('centurian_messages').select('id,body,task_id,space_id').ilike('body',pattern).order('created_at',{ascending:false}).limit(8),
        db.from('centurian_project_files').select('id,file_name,space_id').ilike('file_name',pattern).order('created_at',{ascending:false}).limit(8),
        db.from('centurian_task_files').select('file_name,task_id,object_path').ilike('file_name',pattern).order('created_at',{ascending:false}).limit(8)
      ]).then(([spaces,messages,projectFiles,taskFiles])=>{
        if(!active)return
        setResult({search,matches:[
          ...(spaces.data||[]).map(row=>({key:'space:'+row.id,label:'Workspace · '+row.name,space:row.id})),
          ...(messages.data||[]).map(row=>({key:'message:'+row.id,label:'Message · '+row.body.slice(0,105),
            task:row.task_id||undefined,space:row.space_id||undefined,message:row.id})),
          ...(projectFiles.data||[]).map(row=>({key:'file:'+row.id,label:'Workspace file · '+row.file_name,space:row.space_id,file:row.file_name})),
          ...(taskFiles.data||[]).map(row=>({key:'file:'+row.object_path,label:'Task file · '+row.file_name,task:row.task_id,file:row.file_name}))
        ]})
      })
    },220)
    return ()=>{active=false;window.clearTimeout(timer)}
  },[db,search])
  return result.search===search?result.matches:[]
}
