import puppeteer from 'puppeteer'
import http from 'node:http'
import net from 'node:net'
import dns from 'node:dns/promises'
import {mkdtemp,rm} from 'node:fs/promises'
import {once} from 'node:events'
export const shotTool={name:'take_screenshot',description:'Capture a public HTTP(S) page as an inline image. Mobile uses a 390x844 viewport by default. Limit 5 MB and 30 seconds.',inputSchema:{type:'object',required:['url'],additionalProperties:false,properties:{
 url:{type:'string',format:'uri',maxLength:4096},format:{type:'string',enum:['png','jpeg'],default:'png'},mobile:{type:'boolean',default:false},fullPage:{type:'boolean',default:false},width:{type:'integer',minimum:320,maximum:2560},height:{type:'integer',minimum:240,maximum:2160}
}}}
const blocked=new net.BlockList()
for(const cidr of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16','172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16','198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']){
 const [ip,bits]=cidr.split('/');blocked.addSubnet(ip,+bits)
}
async function target(u){
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port||!u.hostname.includes('.')||u.hostname.includes(':'))throw Error()
 const {address}=await dns.lookup(u.hostname,{family:4})
 if(blocked.check(address))throw Error()
 return address
}
// Resolve once per connection and dial only the validated public IPv4 address.
function proxyServer(sockets){
 const track=s=>{sockets.add(s);s.on('error',()=>s.destroy());s.on('close',()=>sockets.delete(s));return s}
 const proxy=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url)
   if(url.protocol!=='http:'||req.method!=='GET')throw Error()
   const ip=await target(url)
   if(res.destroyed)return
   const upstream=http.get({host:ip,port:80,path:url.pathname+url.search,agent:false,headers:{host:url.hostname,accept:req.headers.accept||'*/*','user-agent':req.headers['user-agent']||'Chromium'}},r=>{
    res.writeHead(r.statusCode,r.headers);r.pipe(res)
   })
   upstream.on('socket',track).on('error',()=>res.destroy())
  }catch{res.writeHead(403);res.end()}
 })
 proxy.on('connection',track)
 proxy.on('connect',async(req,client,head)=>{
  try{
   if(!/^[a-z0-9.-]+:443$/i.test(req.url))throw Error()
   const ip=await target(new URL('https://'+req.url))
   if(client.destroyed)return
   const remote=track(net.connect(443,ip))
   remote.on('error',()=>client.destroy())
   client.on('close',()=>remote.destroy())
   remote.once('connect',()=>{
    client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    if(head.length)remote.write(head)
    remote.pipe(client);client.pipe(remote)
   })
  }catch{client.destroy()}
 })
 return proxy
}
const error=text=>({isError:true,content:[{type:'text',text}]})
export async function capture(args={}){
 const {url,format='png',mobile=false,fullPage=false,width=mobile?390:1280,height=mobile?844:800}=args
 if(typeof url!=='string'||url.length>4096||!['png','jpeg'].includes(format)||typeof mobile!=='boolean'||typeof fullPage!=='boolean'||!Number.isInteger(width)||!Number.isInteger(height)||width<320||width>2560||height<240||height>2160)return error('Invalid screenshot parameters')
 const sockets=new Set(),proxy=proxyServer(sockets)
 let browser,dir,timer,expired=false
 async function run(){
  try{await target(new URL(url))}catch{return error('Only public HTTP(S) pages on standard ports are allowed')}
  if(expired)return
  proxy.listen(0,'127.0.0.1');await once(proxy,'listening')
  dir=await mkdtemp('/tmp/shot-')
  browser=await puppeteer.launch({headless:true,pipe:true,userDataDir:dir,timeout:9000,env:{HOME:'/tmp',PATH:process.env.PATH},args:['--no-sandbox','--disable-dev-shm-usage','--disable-quic','--disable-background-networking','--force-webrtc-ip-handling-policy=disable_non_proxied_udp','--proxy-bypass-list=<-loopback>','--proxy-server=http://127.0.0.1:'+proxy.address().port]})
  const page=await browser.newPage()
  if(args.userAgent){if(!/^[ -~]{1,256}$/.test(args.userAgent))return error("Invalid User-Agent");await page.setUserAgent(args.userAgent)}
  await page.setViewport({width,height,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1})
  if(mobile)await page.setUserAgent('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36')
  const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:22000})
  if(!response||response.status()>=400)return error('Page unavailable')
  await page.waitForNetworkIdle({idleTime:500,timeout:2200}).catch(()=>{})
  if(fullPage||mobile){
   const [w,h]=await page.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight])
   if(w>4096||h>16000||w*h>16000000)return error('Page too large. Use a desktop viewport.')
  }
  const data=await page.screenshot({type:format,fullPage,...(format==='jpeg'?{quality:82}:{})})
  if(data.length>5000000)return error('Image exceeds 5 MB. Use JPEG or a smaller viewport.')
  return {content:[{type:'image',mimeType:'image/'+format,data:Buffer.from(data).toString('base64')}]}
 }
 try{
  return await Promise.race([run(),new Promise(resolve=>{timer=setTimeout(()=>{expired=true;resolve(error('Screenshot timed out'))},29500)})])
 }catch{return error('Screenshot failed')}
 finally{
  clearTimeout(timer)
  proxy.close()
  for(const s of sockets)s.destroy()
  if(browser){if(expired)browser.process()?.kill('SIGKILL');await browser.close().catch(()=>{})}
  if(dir)await rm(dir,{force:true,recursive:true,maxRetries:2}).catch(()=>{})
 }
}
