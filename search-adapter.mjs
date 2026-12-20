// Match upstream search.js's googleSearch interface with the configured Exa provider.
import {search} from '../exa.mjs'
export async function googleSearch(query,{num=5,language,site,dateRestrict}={}){
 const parts=[query]
 if(site)parts.push('site:'+site)
 if(language)parts.push('language:'+language)
 if(dateRestrict){
  const m=/^([dwmy])(\d+)$/.exec(dateRestrict)
  if(!m)throw Error('Use d1, w1, m6 or y1')
  const date=new Date()
  const n=Number(m[2])
  if(m[1]==='m'||m[1]==='y')date.setUTCMonth(date.getUTCMonth()-n*(m[1]==='y'?12:1))
  else date.setUTCDate(date.getUTCDate()-n*(m[1]==='w'?7:1))
  parts.push('after:'+date.toISOString().slice(0,10))
 }
 const r=await search({query:parts.join(' '),numResults:Math.min(10,num)})
 if(r.isError)throw Error(r.content[0].text)
 const items=JSON.parse(r.content[0].text)
 return items.filter(x=>/^https?:\/\//i.test(x.url)).map(x=>({title:x.title,link:x.url,snippet:x.highlights?.join(' ')||''}))
}
