import {DatabaseSync} from 'node:sqlite'
import {mkdirSync} from 'node:fs'
mkdirSync('/shares/history',{recursive:true,mode:0o700})
const db=new DatabaseSync('/shares/history/search.sqlite')
db.exec(`PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS searches(
 id INTEGER PRIMARY KEY AUTOINCREMENT,created INTEGER,source TEXT,tool TEXT,
 query TEXT,args TEXT,ok INTEGER,duration INTEGER,result TEXT)`)
const insert=db.prepare('INSERT INTO searches(created,source,tool,query,args,ok,duration,result) VALUES(?,?,?,?,?,?,?,?)')
export async function record({name,arguments:args},source,run){
 if(!['exa_search','research','multi_search','agent','google_search'].includes(name))return run()
 const start=Date.now()
 let result,ok=0
 try{
  result=await run()
  ok=result.isError?0:1
  return result
 }catch(e){
  result={error:e.message}
  throw e
 }finally{
  try{
   const query=name==='multi_search'?args?.queries:args?.query||args?.urls||''
   insert.run(start,source,name,Array.isArray(query)?query.join('\n'):String(query),JSON.stringify(args||{}),ok,Date.now()-start,JSON.stringify(result))
  }catch{console.error('Search history write failed')}
 }
}
const where="WHERE id<? AND instr(lower(query),lower(?))>0 AND (?='' OR source=?)"
const count=db.prepare(`SELECT count(*) AS total FROM searches ${where}`)
const list=db.prepare(`SELECT id,created,source,tool,substr(query,1,250) AS query,ok,duration
 FROM searches ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
export function history(msg,res){
 function send(status,data){
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
  res.end(JSON.stringify(data))
 }
 if(msg.action==='list'){
  const source=msg.source||''
  const params=[msg.before||Number.MAX_SAFE_INTEGER,msg.query||'',source,source]
  const {total}=count.get(...params)
  const size=20,pages=Math.max(1,Math.ceil(total/size))
  const page=Number.isSafeInteger(msg.page)?Math.min(pages,Math.max(1,msg.page)):1
  const items=list.all(...params,size,(page-1)*size)
  return send(200,{items,total,page,pages,size,more:page<pages})
 }
 if(!Number.isSafeInteger(msg.id))return send(400,{error:'ID tidak valid.'})
 if(msg.action==='delete'){
  db.prepare('DELETE FROM searches WHERE id=?').run(msg.id)
  return send(200,{ok:true})
 }
 if(msg.action!=='open')return send(400,{error:'Aksi tidak valid.'})
 const row=db.prepare('SELECT * FROM searches WHERE id=?').get(msg.id)
 if(!row)return send(404,{error:'Riwayat tidak ditemukan.'})
 send(200,{...row,args:JSON.parse(row.args),result:JSON.parse(row.result)})
}
