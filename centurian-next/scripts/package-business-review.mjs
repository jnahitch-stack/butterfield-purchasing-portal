import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const output=process.argv[2]
if(!output)throw new Error('Provide an output directory for the review build.')
const dist=new URL('../dist/',import.meta.url)
const assets=await readdir(new URL('assets/',dist))
let html=await readFile(new URL('index.html',dist),'utf8')
const script=html.match(/<script type="module"[^>]* src="\.\/assets\/([^"]+)"><\/script>/)
const style=html.match(/<link rel="stylesheet"[^>]* href="\.\/assets\/([^"]+)">/)
if(!script||!style||assets.length!==2||!assets.includes(script[1])||!assets.includes(style[1])){
  throw new Error('Business review must be a standalone HTML file with no extra assets.')
}
const js=await readFile(new URL('assets/'+script[1],dist),'utf8')
const css=await readFile(new URL('assets/'+style[1],dist),'utf8')
if(/\.supabase\.co|staging-config\.json|beta-config\.json/.test(js)){
  throw new Error('Business review bundle unexpectedly contains a database connection.')
}
html=html.replace(script[0],()=>'<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>')
html=html.replace(style[0],()=>'<style>'+css+'</style>')
html=html.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">')
html=html.replace('<title>Centurian Next</title>','<title>Centurian Next | Business review</title>')
await mkdir(output,{recursive:true})
await writeFile(resolve(output,'Centurian Business Review.html'),html)
