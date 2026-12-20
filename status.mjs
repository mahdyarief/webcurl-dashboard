import {shotTool} from './shot.mjs'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {tool} from './exa.mjs'
let last,pending
async function probe(){
 const c=new Client({name:'health',version:'1'})
 let tools=0,ok=false
 const signal=AbortSignal.timeout(6500)
 try{
  const t=new StdioClientTransport({command:process.execPath,args:['build/index.js'],env:{HOME:'/tmp',PUPPETEER_EXECUTABLE_PATH:'/usr/bin/chromium'},stderr:'ignore'})
  await c.connect(t,{signal})
  const names=new Set((await c.listTools(undefined,{signal})).tools.map(t=>t.name))
  names.add(tool.name);names.add(shotTool.name)
  tools=names.size
  ok=names.has('extract')&&names.has('exa_search')
 }catch{}finally{await c.close().catch(()=>{})}
 return {ok,tools,checkedAt:new Date().toISOString()}
}
export async function statusPage(req,res){
 if(!['HEAD','GET'].includes(req.method)){res.writeHead(405);res.end();return}
 if(!last||Date.now()-Date.parse(last.checkedAt)>30000){
  pending??=probe().finally(()=>{pending=null})
  last=await pending
 }
 res.writeHead(last.ok?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'})
 res.end(JSON.stringify(last))
}
