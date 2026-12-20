import {readFileSync} from 'node:fs'
import {mkdir,rename,readdir,readFile,writeFile,unlink,stat} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
import {capture} from './shot.mjs'
const pages=new Map([['/logo.svg','logo.svg','image/svg+xml'],['/','index.html','text/html'],['/app.js','app.js','text/javascript'],['/style.css','dist/style.css','text/css']].map(([url,file,type])=>[url,[readFileSync(new URL(file,import.meta.url)),type]]))
const dir='/shares/'
const ttl=86400000
const vault=dir+'gallery/'
const capacity=256000000
const id=()=>randomBytes(24).toString('hex')
const valid=/^[a-f0-9]{48}$/
async function cleanup(){
 let size=0
 for(const name of await readdir(dir)){
  if(!valid.test(name))continue
  const info=await stat(dir+name).catch(()=>null)
  if(!info)continue
  if(Date.now()-info.mtimeMs>=ttl)await unlink(dir+name).catch(()=>{})
  else size+=info.size
 }
 return size
}
await mkdir(vault,{recursive:true,mode:0o700})
setInterval(()=>cleanup().catch(()=>{}),600000).unref()
export async function page(req,res,path){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Robots-Tag','noindex')
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
 if(!['GET','HEAD'].includes(req.method))return false
 if(pages.has(path)){
  const [data,type]=pages.get(path)
  res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});res.end(data);return true
 }
 if(!path.startsWith('/s/'))return false
 const name=path.slice(3)
 try{
  if(!valid.test(name)||Date.now()-(await stat(dir+name)).mtimeMs>=ttl)throw Error()
  const data=await readFile(dir+name)
  res.writeHead(200,{'Content-Type':data[0]===137?'image/png':'image/jpeg'})
  res.end(data)
 }catch{res.writeHead(404);res.end()}
 return true
}
export async function dashboard(path,msg,res){
 const reply=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))}
 if(path==='/gallery' && msg.action==='list'){
  const items=await list()
  return reply(200,{items,capacity,used:items.reduce((n,i)=>n+i.size,0)})
 }
 if(path==='/capture'){
  const result=await capture(msg)
  if(result.isError)return reply(422,{error:result.content[0].text})
  const {mimeType,data}=result.content[0],ticket=id()
  const bytes=Buffer.from(data,'base64')
  if((await list()).reduce((n,i)=>n+i.size,0)+bytes.length>capacity)
   return reply(507,{error:'Galeri penuh. Hapus gambar lama untuk menambah ruang.'})
  await save(ticket,{host:new URL(msg.url).hostname,created:Date.now(),mimeType,size:bytes.length},bytes)
  return reply(200,{ticket,mimeType,data})
 }
 const ticket=msg.ticket
 if(typeof ticket!=='string'||!valid.test(ticket))return reply(400,{error:'ID tidak valid.'})
 const meta=await metadata(ticket)
 if(!meta)return reply(404,{error:'Gambar tidak ditemukan.'})
 if(path==='/gallery'){
  if(msg.action==='open')return reply(200,{ticket,mimeType:meta.mimeType,data:await readFile(vault+ticket,'base64')})
  if(msg.action!=='delete')return reply(400,{error:'Aksi tidak valid.'})
  if(meta.share)await remove(dir+meta.share)
  await remove(vault+ticket)
  await remove(vault+ticket+'.json')
  return reply(200,{ok:true})
 }
 if(path!=='/share')return reply(404,{})
 if((await cleanup())+meta.size>capacity)return reply(507,{error:'Penyimpanan publik penuh.'})
 const name=id()
 if(meta.share)await remove(dir+meta.share)
 await update(ticket,{...meta,share:name})
 await writeFile(dir+name,await readFile(vault+ticket),{flag:'wx',mode:0o600})
 reply(200,{path:'/s/'+name})
}
async function remove(file){
 try{await unlink(file)}catch(e){if(e.code!=='ENOENT')throw e}
}
async function metadata(ticket){
 try{return JSON.parse(await readFile(vault+ticket+'.json','utf8'))}
 catch(e){if(e.code!=='ENOENT')throw e}
}
async function update(ticket,meta){
 await writeFile(vault+ticket+'.tmp',JSON.stringify(meta),{mode:0o600})
 await rename(vault+ticket+'.tmp',vault+ticket+'.json')
}
async function save(ticket,meta,bytes){
 await writeFile(vault+ticket,bytes,{flag:'wx',mode:0o600})
 try{await update(ticket,meta)}catch(e){await remove(vault+ticket);throw e}
}
async function list(){
 const items=[]
 for(const ticket of (await readdir(vault)).filter(x=>valid.test(x))){
  const meta=await metadata(ticket)
  if(meta)items.push({ticket,host:meta.host,created:meta.created,size:meta.size,mimeType:meta.mimeType})
 }
 return items.sort((a,b)=>b.created-a.created)
}
// Import only still-valid public screenshots on the first deployment.
if(!(await stat(vault+'.imported').catch(()=>null))){
 await cleanup()
 for(const share of (await readdir(dir)).filter(x=>valid.test(x))){
  const file=dir+share,bytes=await readFile(file)
  await save(id(),{host:'Arsip Web-Curl',created:(await stat(file)).mtimeMs,share,size:bytes.length,mimeType:bytes[0]===137?'image/png':'image/jpeg'},bytes)
 }
 await writeFile(vault+'.imported','')
}
