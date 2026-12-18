// Disposable local process, separate browser origin, no paid provider.
import {createServer} from './server.mjs'
import {spawn} from 'node:child_process'
import {join} from 'node:path'
const check=process.argv.includes('--check')
const url='http://127.0.0.1:4318/'
const server=createServer({keyConfigured:()=>false})
server.on('error',err=>{
  console.error(err.code==='EADDRINUSE'?'Port 4318 is occupied. Existing service left untouched.':err.code)
  process.exitCode=1
})
server.listen(4318,'127.0.0.1',async()=>{
  try{
    const html=await (await fetch(url)).text()
    const features=await (await fetch(url+'api/capabilities')).json()
    if(!html.includes('id="materialStart"')||features.ai||!features.imports.text)throw Error('LOCAL_START_FAILED')
    console.log('Study Teachback - offline only - '+url)
    console.log('Imports',features.imports)
    if(check){server.close();return}
    console.log('Keep this window open. Press Ctrl+C to stop this instance.')
    if(process.platform==='win32'&&process.env.SystemRoot){
      const child=spawn(join(process.env.SystemRoot,'explorer.exe'),[url],{windowsHide:true,stdio:'ignore',detached:true})
      child.on('error',()=>console.log('Open '+url+' in your browser.'))
      child.unref()
    }
  }catch(err){console.error(err.message);process.exitCode=1;server.close()}
})
process.on('SIGINT',()=>server.close(()=>process.exit(0)))
