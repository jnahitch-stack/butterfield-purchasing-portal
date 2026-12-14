import type { SupabaseClient } from '@supabase/supabase-js'

export const attachmentLimit = 20
export const attachmentBytes = 20 * 1024 * 1024
export const spaceBucket = 'centurian-project-files'
export const taskBucket = 'task-evidence'

export function prepareAttachments(files:File[],folder:string,separator:string){
  return files.map(file=>{
    const safeName=file.name.replace(/[^a-zA-Z0-9._ -]/g,'_').slice(-140)||'file'
    return {file,uploaded:false,metadata:{
      object_path:folder+'/'+crypto.randomUUID()+separator+safeName,
      file_name:file.name.slice(0,255),
      mime_type:file.type||'',
      size_bytes:file.size
    }}
  })
}

export async function uploadAttachments(db:SupabaseClient,bucketName:string,entries:ReturnType<typeof prepareAttachments>){
  const bucket=db.storage.from(bucketName)
  for(const entry of entries){
    if(entry.uploaded)continue
    const path=entry.metadata.object_path
    const result=await bucket.upload(path,entry.file,{upsert:false,contentType:
      bucketName===taskBucket?'application/octet-stream':entry.file.type||'application/octet-stream'})
    if(result.error){
      // Storage may have accepted the upload before the connection was lost.
      const existing=await bucket.exists(path)
      if(existing.error||!existing.data)throw result.error
    }
    entry.uploaded=true
  }
}
