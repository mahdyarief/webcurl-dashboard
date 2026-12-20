import net from 'node:net'
import {record,history} from './history.mjs'
import {page,dashboard} from './dashboard.mjs'
import {shotTool,capture} from './shot.mjs'
import {statusPage} from './status.mjs'
import {mkdtemp,rm,stat,readFile} from 'node:fs/promises'
import {search,tool,searchEnv} from './exa.mjs'
import http from 'node:http'
import {timingSafeEqual,createHash} from 'node:crypto'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {Server} from '@modelcontextprotocol/sdk/server/index.js'
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import {ListToolsRequestSchema,CallToolRequestSchema} from '@modelcontextprotocol/sdk/types.js'
if(!process.env.MCP_TOKEN || (process.env.MCP_TOKEN.length<40 && createHash('sha256').update(process.env.MCP_TOKEN).digest('hex')!==process.env.SHORT_TOKEN_SHA256))process.exit(1)
const key=Buffer.from('Bearer '+process.env.MCP_TOKEN)
delete process.env.MCP_TOKEN
delete process.env.SHORT_TOKEN_SHA256
let busy=false,deleting=false
http.createServer(async(req,res)=>{
 const fail=n=>{res.writeHead(n);res.end()}
 if(req.headers['cf-visitor'] && !req.headers['cf-visitor'].includes('https'))return fail(403)
 const path=req.url.split('?')[0]
 if(await page(req,res,path))return
 if(path==='/health')return statusPage(req,res)
 if(!['/mcp','/capture','/share','/download','/gallery','/history','/updates'].includes(path))return fail(404)
 const auth=Buffer.from(req.headers.authorization||'')
 if(auth.length!==key.length||!timingSafeEqual(key,auth))return fail(401)
 if(req.headers.origin && req.headers.origin!==(process.env.DASHBOARD_ORIGIN??'http://localhost:8080'))return fail(403)
 if(req.method!=='POST')return fail(405)
 if(path!='/mcp' && req.method==='POST' && !req.headers['content-type']?.startsWith('application/json'))return fail(415)
 if(path==='/updates'){
  let raw=''
  for await(const chunk of req){raw+=chunk;if(raw.length>400)return fail(413)}
  let msg
  try{msg=JSON.parse(raw)}catch{return fail(400)}
  if(!['status','check','update'].includes(msg?.action))return fail(400)
  const socket=net.connect('/shares/update.sock')
  socket.setTimeout(5000,()=>socket.destroy(new Error('timeout')))
  socket.on('error',()=>fail(503))
  let data=''
  socket.on('data',chunk=>{data+=chunk})
  socket.on('end',()=>{res.writeHead(200,{'Content-Type':'application/json'});res.end(data)})
  socket.write(JSON.stringify({action:msg.action,tag:msg.tag,sha:msg.sha})+'\n')
  return
 }
 const readGallery=path==='/gallery'||path==='/history'
 if(!readGallery&&busy)return fail(429)
 if(deleting)return fail(429)
 if(!readGallery)busy=true
 const srv=new Server({name:'webcurl',version:'1.5.0'},{capabilities:{tools:{}}})
 const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true})
 const cli=new Client({name:'bridge',version:'1'})
 async function start(name){
 await cli.connect(new StdioClientTransport({command:process.execPath,args:['build/index.js'],env:{...(['multi_search','research','agent'].includes(name)?searchEnv():{}),HOME:'/tmp',PUPPETEER_EXECUTABLE_PATH:'/usr/bin/chromium'}}))
 }
 srv.setRequestHandler(ListToolsRequestSchema,async()=>{await start();const out=await cli.listTools();out.tools.push(tool,shotTool);return out})
 const source=req.headers['x-webcurl-ui']==='1'?'Dashboard':'MCP'
 srv.setRequestHandler(CallToolRequestSchema,r=>record(r.params,source,async()=>{
  if(r.params.name===shotTool.name)return capture(r.params.arguments)
  if(r.params.name===tool.name)return search(r.params.arguments)
  await start(r.params.name)
  return cli.callTool(r.params)
 }))
 try{
 let body='',len=0;req.setEncoding('utf8')
 for await(const part of req){len+=Buffer.byteLength(part);if(len>524288)return fail(413);body+=part}
 const msg=JSON.parse(body)
 if(path==='/history'&&msg)return history(msg,res)
  if(readGallery&&msg?.action==="delete"){
   if(busy||deleting)return fail(429)
   deleting=true
   try{return await dashboard(path,msg,res)}finally{deleting=false}
  }
 if(!msg||typeof msg!=='object'||Array.isArray(msg))return fail(400)
 if(path==='/download'){
  if(typeof msg.url!=='string'||!/^https?:\/\//i.test(msg.url))return fail(400)
  const dir=await mkdtemp('/tmp/webcurl-file-')
  try{
   await start()
   const out=await cli.callTool({name:'download_file',arguments:{url:msg.url,format:msg.format,destinationFolder:dir,filename:'data'}})
   if(out.isError)return fail(422)
   if((await stat(dir+'/data')).size>25*1024*1024)return fail(413)
   const bytes=await readFile(dir+'/data')
   res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment','Cache-Control':'no-store'})
   res.end(bytes)
  }finally{await rm(dir,{recursive:true,force:true})}
  return
 }
 if(path!='/mcp')return await dashboard(path,msg,res)
 await srv.connect(transport)
 const done=new Promise(resolve=>{res.once('close',resolve);res.once('finish',resolve)})
 await transport.handleRequest(req,res,msg);await done
 }catch{if(!res.headersSent)fail(400);else res.end()}
 finally{await Promise.allSettled([cli.close(),srv.close()]);if(!readGallery)busy=false}
}).listen(8080,'0.0.0.0')
