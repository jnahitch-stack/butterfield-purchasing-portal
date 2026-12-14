import { copyFile, cp, rm } from 'node:fs/promises'

const output=new URL('../../centurian/release/',import.meta.url)
await rm(output,{recursive:true,force:true})
await cp(new URL('../dist/',import.meta.url),output,{recursive:true})
await copyFile(new URL('../../centurian/beta-config.json',import.meta.url),new URL('beta-config.json',output))
