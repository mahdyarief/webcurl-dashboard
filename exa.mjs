const keys=[process.env.EXA_API_KEY,process.env.EXA_API_KEY_2]
export const searchEnv=()=>Object.fromEntries(['EXA_API_KEY','EXA_API_KEY_2'].flatMap((name,i)=>keys[i]?[[name,keys[i]]]:[]))
delete process.env.EXA_API_KEY
delete process.env.EXA_API_KEY_2
export const tool={name:'exa_search',description:'Search the public web with Exa. Always tries keyless Exa MCP first. keySlot selects the fallback key only when the free rate limit is reached.',inputSchema:{type:'object',required:['query'],additionalProperties:false,properties:{query:{type:'string',minLength:1,maxLength:1000},numResults:{type:'integer',minimum:1,maximum:10,default:5},keySlot:{type:'integer',enum:[1,2],default:1}}}}
export async function search({query,numResults=5,keySlot=1}={}){
 const error=text=>({isError:true,content:[{type:'text',text}]})
 if(typeof query!=='string'||!query.trim()||query.length>1000||!Number.isInteger(numResults)||numResults<1||numResults>10||![1,2].includes(keySlot))return error('Invalid search parameters')
 try{
  const free=await keyless(query.trim(),numResults)
  if(free!==null)return free
 }catch(e){
  if(!/^Error POSTing to endpoint \(HTTP 429\):/.test(e.message))return error('Keyless Exa unavailable')
 }
 console.error('exa_search fallback slot',keySlot)
 if(!keys[keySlot-1])return error('Key unavailable')
 try{
 const response=await fetch('https://api.exa.ai/search',{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),headers:{'x-api-key':keys[keySlot-1],'content-type':'application/json'},body:JSON.stringify({query:query.trim(),numResults,type:'auto',contents:{highlights:{maxCharacters:500}}})})
 if(!response.ok)return error('Exa HTTP '+response.status)
 const {results}=await response.json()
 const items=results.map(({title,url,publishedDate,highlights})=>({title,url,publishedDate,highlights}))
 return {content:[{type:'text',text:JSON.stringify(items)}]}
 }catch{return error('Exa request failed')}
}

import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
export function interpret(result,limit){
 const text=result.content.filter(x=>x.type==='text').map(x=>x.text).join('\n')
 if(result.isError){
  if(/rate limit (?:exceeded|reached)|hit (?:the |your )?(?:free )?(?:exa )?(?:mcp )?rate limit|quota (?:exceeded|exhausted)|too many requests|\b429\b/i.test(text))return null
  throw Error('Keyless search failed')
 }
 const items=[]
 for(const m of text.matchAll(/^Title: (.*)\r?\nURL: (https?:\/\/\S+)([\s\S]*?)(?=^Title: |(?![\s\S]))/gm)){
  const date=m[3].match(/^Published: (.+)$/m)?.[1]
  items.push({title:m[1],url:m[2],publishedDate:date==='N/A'?undefined:date,highlights:[m[3].split(/Highlights:\s*/).pop().trim().slice(0,500)]})
 }
 if(!items.length)return result
 return {content:[{type:'text',text:JSON.stringify(items.slice(0,limit))}]}
}
async function keyless(query,numResults){
 const c=new Client({name:'webcurl',version:'1.5.0'})
 const transport=new StreamableHTTPClientTransport(new URL('https://mcp.exa.ai/mcp'),{requestInit:{redirect:'error',signal:AbortSignal.timeout(20000)}})
 try{
  await c.connect(transport)
  return interpret(await c.callTool({name:'web_search_exa',arguments:{query,numResults}}),numResults)
 }finally{await c.close().catch(()=>{})}
}
