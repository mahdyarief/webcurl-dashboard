const $=id=>document.getElementById(id)
let token='',mode='take_screenshot',ticket='',seq=0
const notice=text=>$('notice').textContent=text
async function health(){
 try{
  const r=await fetch('/health',{cache:'no-store'})
  const v=await r.json()
  $('health').textContent=v.ok?'● Online · '+v.tools+' tools':'Gangguan'
  $('checked').textContent='Terakhir dicek '+new Date(v.checkedAt).toLocaleString('id-ID')
 }catch{$('health').textContent='Tidak terhubung'}
}
health();setInterval(health,60000)
async function post(path,data){
 const r=await fetch(path,{method:'POST',redirect:'error',headers:{'X-Webcurl-UI':'1',Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify(data)})
 checkAuth(r)
 if(r.status===429)throw Error('Server sibuk. Coba lagi sebentar.')
 const v=await r.json().catch(()=>null)
 if(!r.ok||!v||v.error)throw Error(typeof v?.error==='string'?v.error:v?.error?.message||'Permintaan gagal.')
 return v
}
async function mcp(method,params){
 const {result}=await post('/mcp',{jsonrpc:'2.0',id:++seq,method,params})
 if(result.isError)throw Error(result.content[0].text.slice(0,160))
 return result
}
const storageKey='webcurl.token'
function forget(){
 try{if(localStorage.getItem(storageKey)===token)localStorage.removeItem(storageKey)}catch{}
 token=''
}
function checkAuth(r){
 if(r.status!==401)return
 forget()
 if($('gate').hidden)location.reload()
 throw Error('Token tidak valid.')
}
async function login(value){
 const button=$('login').querySelector('button')
 if(button.disabled)return
 button.disabled=true
 token=value
 notice('Memeriksa token…')
 try{
  const {tools}=await mcp('tools/list',{})
  setup(tools)
  $('gate').hidden=true
  $('studio').hidden=$('logout').hidden=false
  $('feedback').append($('notice'))
  notice('')
  try{localStorage.setItem(storageKey,token)}
  catch{notice('Penyimpanan browser diblokir. Login hanya berlaku di tab ini.')}
 }catch(e){token='';notice(e.message)}
 finally{button.disabled=false}
}
$('login').onsubmit=e=>{
 e.preventDefault()
 const value=$('token').value.trim()
 $('token').value=''
 login(value)
}
$('logout').onclick=()=>{forget();location.reload()}
window.addEventListener('storage',e=>{
 if((e.key===storageKey||e.key===null)&&token&&e.newValue!==token)location.reload()
})

const groups={
 'Studio':['take_screenshot','gallery','history'],
 'Web':['extract','crawl','parse_document','download_file'],
 'Pencarian':['exa_search','multi_search','research','agent'],
 'Pengembang':['fetch_api','browser_configure','browser_close'],
 'Sistem':['updates']
}
const info={
 updates:['System Updates','Rilis stabil diperiksa setiap 6 jam. Pemasangan hanya dimulai dengan konfirmasi Anda.'],
 history:['Riwayat pencarian','Kueri dan hasil lengkap dari MCP dan dashboard tersimpan sampai dihapus. Semua pemegang token dapat membacanya.'],
 gallery:['Galeri','Screenshot tersimpan sampai Anda hapus. Pilih gambar untuk membuka, mengunduh, atau membagikannya.'],
 take_screenshot:['Screenshot','Ambil gambar halaman publik. Pratinjau tetap privat hingga Anda membagikannya.','Ambil screenshot'],
 extract:['Ekstraksi','Baca teks, metadata, tabel, dan data terstruktur dari satu halaman.','Ekstrak'],
 crawl:['Jelajah situs','Telusuri tautan dari URL awal atau sitemap. Gunakan batas kecil untuk uji pertama.','Jelajahi'],
 parse_document:['Baca dokumen','Masukkan tautan langsung ke berkas PDF atau DOCX.','Baca dokumen'],
 download_file:['Unduh berkas','Simpan berkas hingga 25 MB ke perangkat Anda. Folder tujuan mengikuti pengaturan browser.','Siapkan unduhan'],
 exa_search:['Pencarian Exa','Pencarian tanpa kunci selalu dicoba dulu. Kunci cadangan dipakai saat kuota gratis habis.','Cari'],
 multi_search:['Multi-pencarian','Cari beberapa topik sekaligus lewat Exa. Tulis satu kueri per baris.','Cari semua'],
 research:['Riset','Susun laporan dengan kutipan dan sumber. Filter bahasa, situs, dan waktu dikirim sebagai petunjuk pencarian Exa.','Mulai riset'],
 agent:['Agen data','Isi daftar URL atau kata kunci, lalu tentukan kolom yang ingin diambil dari tiap halaman.','Kumpulkan data'],
 fetch_api:['Klien API','Kirim permintaan dari server. Gunakan endpoint yang Anda izinkan. Header dan isi permintaan tidak disimpan di tab setelah berpindah alat.','Kirim permintaan'],
 browser_configure:['Atur browser','Ukuran layar dan User-Agent berlaku untuk screenshot di tab ini. Proksi hanya diteruskan ke proses MCP sementara dan tidak menggantikan proksi keamanan screenshot.','Terapkan'],
 browser_close:['Tutup browser','Tutup browser MCP dan hapus pengaturan screenshot tab ini. Chromium otomatis ditutup setelah setiap pengambilan gambar.','Tutup dan reset']
}
const labels={
 url:'URL',startUrl:'URL awal',query:'Kata kunci',queries:'Daftar kueri',urls:'Daftar URL',format:'Format cadangan',
 mobile:'Perangkat',fullPage:'Seluruh halaman',width:'Lebar (px)',height:'Tinggi (px)',proxy:'URL proksi MCP',userAgent:'User-Agent',
 strategy:'Strategi',maxPages:'Batas halaman',include:'Sertakan pola regex',exclude:'Kecualikan pola regex',sameDomain:'Hanya domain yang sama',
 delayMs:'Jeda (ms)',timeoutMs:'Batas waktu per halaman (ms)',maxDepth:'Kedalaman tautan',filename:'Nama berkas',
 numResults:'Jumlah hasil',keySlot:'Kunci cadangan',maxSubQueries:'Jumlah subkueri',maxResultsPerQuery:'Hasil per kueri',fetchSources:'Sumber yang dibaca (5–10)',
 language:'Bahasa',site:'Situs',dateRestrict:'Rentang waktu',maxUrls:'Batas URL',method:'Metode',headers:'Header (JSON)',body:'Isi permintaan',timeout:'Batas waktu (ms)',redirect:'Pengalihan',limit:'Batas karakter respons',
 includeTables:'Ambil tabel',includeJsonLd:'Ambil JSON-LD',includeMeta:'Ambil metadata',includeMainContent:'Ambil teks utama',maxTextChars:'Batas karakter teks',name:'Nama kolom',attr:'Atribut',css:'Selektor CSS',selector:'Selektor CSS',all:'Semua kecocokan',required:'Wajib ada',type:'Tipe',jsonLdPath:'Jalur JSON-LD'
}
const defaults={method:'GET',limit:10000,timeout:60000,redirect:'follow',maxPages:20,delayMs:250,timeoutMs:30000,maxDepth:3,maxTextChars:20000,maxUrls:5,maxSubQueries:4,maxResultsPerQuery:5,fetchSources:5}
const hints={url:'https://example.com',startUrl:'https://example.com',urls:'https://example.com',language:'id',dateRestrict:'d1, w1, m6, y1',site:'example.com',headers:'{"Accept":"application/json"}',css:'h1',selector:'h1',name:'judul',attr:'href',jsonLdPath:'0.offers.price',query:'Apa yang ingin dicari?'}
let schemas,settings={},downloadURL=''
function node(tag,classes='',text=''){
 const n=document.createElement(tag)
 n.className=classes;n.textContent=text
 return n
}
function setup(tools){
 schemas=new Map(tools.map(t=>[t.name,t.inputSchema]))
 schemas.set("gallery",{})
 schemas.set("history",{})
 schemas.set("updates",{})
 for(const [group,names] of Object.entries(groups)){
  const opt=node('optgroup');opt.label=group;$('picker').append(opt)
  $('menu').append(node('h2','mt-3 mb-1 px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground',group))
  for(const name of names.filter(n=>schemas.has(n))){
   const b=node('button','btn justify-start',info[name][0])
   b.dataset.tab=name;b.onclick=()=>select(name);$('menu').append(b)
   opt.append(new Option(info[name][0],name))
  }
 }
 $('picker').onchange=()=>select($('picker').value)
 select($('picker').value)
}
function clear(){
 if(downloadURL)URL.revokeObjectURL(downloadURL)
 downloadURL='';ticket=''
 $('image').removeAttribute('src');$('save').removeAttribute('href')
 $('link').hidden=$('preview').hidden=true
 $('link').value='';$('results').replaceChildren();notice('')
}
function control(name,s,required,root){
 const multi=['array','object'].includes(s.type)||name==='body'
 const numeric=['integer','number'].includes(s.type)
 const check=s.type==='boolean'
 const choices=s.enum
 const wrap=node('div','field min-w-0'+(multi||['url','startUrl','query','userAgent','proxy'].includes(name)?' sm:col-span-2':''))
 const label=node('label','label',name==='format'&&mode==='take_screenshot'?'Format gambar':labels[name]||name)
 const input=node(choices?'select':multi?'textarea':'input',choices?'select w-full':multi?'textarea min-h-24':'input')
 input.id='field-'+(++seq)
 input.dataset.key=name
 label.htmlFor=input.id
 input.required=required
 if(choices)for(const v of choices)input.append(new Option(name==='format'?String(v).toUpperCase():String(v),v))
 else if(!multi)input.type=check?'checkbox':numeric?'number':['url','startUrl','proxy'].includes(name)?'url':'text'
 if(check){
  input.checked=['sameDomain','includeTables','includeJsonLd','includeMeta','includeMainContent'].includes(name)
  label.prepend(input);wrap.append(label)
 }else{
  if(numeric){
   input.min=s.minimum??(name==='fetchSources'?5:name==='width'?320:name==='height'?240:0)
   if(name==='width'||name==='height')input.max=name==='width'?2560:2160
   if(s.maximum||name==='fetchSources')input.max=s.maximum??10
  }
  if(s.maxLength)input.maxLength=s.maxLength
  input.placeholder=hints[name]||(s.type==='array'?'Satu entri per baris':'')
  const initial=settings[name]??s.default??defaults[name]??(name==='format'?(mode==='crawl'?'html':'markdown'):undefined)
  if(initial!==undefined)input.value=initial
  wrap.append(label,input)
 }
 root.append(wrap)
 return ()=>{
  if(check)return input.checked
  const value=name==='body'?input.value:input.value.trim()
  if(!value){if(required)throw Error('Lengkapi '+label.textContent);return}
  if(numeric)return Number(value)
  if(s.type==='array')return value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
  if(name==='headers'){
   let h
   try{h=JSON.parse(value)}catch{}
   if(!h||typeof h!=='object'||Array.isArray(h)||Object.values(h).some(x=>typeof x!=='string'))throw Error('Header harus berupa objek JSON dengan nilai teks.')
   return h
  }
  return value
 }
}
function fields(schema,root){
 const readers=[]
 if(mode==='take_screenshot'){
  const add=(name,s=schema.properties[name])=>readers.push([name,control(name,s,name==='url',root)])
  add('url')
  add('mobile',{enum:['Desktop','Ponsel']})
  add('format')
  add('width');add('height');add('fullPage')
  const size=key=>root.querySelector('[data-key="'+key+'"]')
  const change=()=>{
   const mobile=size('mobile').value==='Ponsel'
   size('width').placeholder=mobile?'390':'1280'
   size('height').placeholder=mobile?'844':'800'
  }
  size('mobile').onchange=change;change()
  return ()=>{
   const args=Object.fromEntries(readers.map(([key,read])=>[key,read()]))
   args.mobile=args.mobile==='Ponsel'
   return args
  }
 }
 for(const [key,s] of Object.entries(schema.properties)){
  if(key==='destinationFolder')continue
  const required=schema.required?.includes(key)
  if(key==='viewport'){
   const read=fields(s,root)
   readers.push([key,()=>{
    const v=read()
    if(Object.keys(v).length===1)throw Error('Isi lebar dan tinggi sekaligus.')
    if(v.width!==undefined)return v
   }])
  }else if(s.items?.type==='object'){
   const group=node('fieldset','grid gap-3 sm:col-span-2')
   group.append(node('legend','label mb-2',key==='fields'?'Kolom data':'Selektor tambahan'))
   const add=node('button','btn justify-self-start','+ Tambah kolom')
   add.type='button';add.dataset.variant='outline'
   const rows=new Map()
   add.onclick=()=>{
    const row=node('div','grid gap-3 rounded-lg bg-muted p-4 sm:grid-cols-2')
    rows.set(row,fields(s.items,row))
    const remove=node('button','btn justify-self-start','Hapus kolom')
    remove.type='button';remove.dataset.variant='ghost'
    remove.onclick=()=>{rows.delete(row);row.remove()}
    row.append(remove);group.insertBefore(row,add)
   }
   group.append(add);root.append(group)
   if(required)add.click()
   readers.push([key,()=>{
    if(!rows.size&&required)throw Error('Tambahkan minimal satu kolom.')
    if(rows.size)return [...rows.values()].map(read=>read())
   }])
  }else readers.push([key,control(key,s,required,root)])
 }
 return ()=>Object.fromEntries(readers.map(([key,read])=>[key,read()]).filter(([,v])=>v!==undefined))
}
let readArgs
function select(name){
 clear();mode=name;$('picker').value=name
 for(const b of $('menu').querySelectorAll('button')){
  b.dataset.variant=b.dataset.tab===mode?'default':'ghost'
  b.setAttribute('aria-pressed',String(b.dataset.tab===mode))
 }
 const [title,intro,action]=info[name]
 $('title').textContent=title;$('intro').textContent=intro;$('run').textContent=action
 $('sectionName').textContent='Web-Curl / '+Object.keys(groups).find(k=>groups[k].includes(name))
 $('task').hidden=['gallery','history','updates'].includes(name)
 if(name==='history')$('results').append(historyPanel())
 $('gallery').hidden=name!=='gallery'
 $('gallery').replaceChildren()
 for(const url of thumbs)URL.revokeObjectURL(url)
 thumbs.length=0
 $('fields').replaceChildren()
 if(name==='gallery')return loadGallery()
 if(name==='updates')return updatesPanel()
 if(name==='history')return
 readArgs=fields(schemas.get(name),$('fields'))
}
function saveBlob(blob,filename){
 downloadURL=URL.createObjectURL(blob)
 const a=node('a','btn self-start justify-self-start','Unduh '+filename)
 a.href=downloadURL;a.download=filename
 $('results').append(a)
}
function display(result){
 const raw=result.content.map(x=>x.text).join('\n')
 let value
 try{value=JSON.parse(raw)}catch{}
 const text=value?JSON.stringify(value,null,2):raw
 saveBlob(new Blob([text],{type:'text/plain'}),mode+(value?'.json':mode==='research'?'.md':'.txt'))
 if(mode==='exa_search'&&Array.isArray(value)&&value.length){
  for(const item of value){
   const card=node('article','card gap-2 px-6')
   const a=node('a','font-semibold text-primary hover:underline',item.title||item.url)
   if(/^https?:\/\//i.test(item.url)){a.href=item.url;a.target='_blank';a.rel='noopener noreferrer'}
   card.append(a,node('p','text-sm text-muted-foreground',item.highlights?.join(' ')||item.url))
   $('results').append(card)
  }
 }else $('results').append(node('pre','card block max-h-[65vh] overflow-auto px-6 text-sm whitespace-pre-wrap',text||'Tidak ada hasil.'))
}
async function download(args){
 const r=await fetch('/download',{method:'POST',redirect:'error',headers:{'X-Webcurl-UI':'1',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args)})
 checkAuth(r)
 if(!r.ok)throw Error(r.status===413?'Berkas melebihi 25 MB.':'Unduhan gagal. Periksa URL atau coba lagi.')
 const filename=args.filename||new URL(args.url).pathname.split('/').pop()||'download'
 saveBlob(await r.blob(),filename.replace(/[\\/]/g,'_'))
}
$('task').onsubmit=async e=>{
 e.preventDefault();clear()
 const buttons=document.querySelectorAll('#menu button,#picker,#task button')
 for(const b of buttons)b.disabled=true
 try{
  const args=readArgs()
  if(mode==='agent'&&!args.urls&&!args.query)throw Error('Isi URL atau kata kunci.')
  if(mode==='fetch_api'){
   args.method=args.method.toUpperCase()
   if(!['GET','HEAD','OPTIONS'].includes(args.method)&&!confirm('Kirim '+args.method+' ke '+args.url+'?'))return
  }
  notice('Memproses…')
  if(mode==='take_screenshot'){
   const result=await post('/capture',{...args,userAgent:settings.userAgent})
   showImage(result)
  }else if(mode==='download_file')await download(args)
  else{
   const r=await mcp('tools/call',{name:mode,arguments:args})
   if(mode==='browser_configure')settings={userAgent:args.userAgent,...args.viewport}
   if(mode==='browser_close')settings={}
   display(r)
  }
  notice('')
  ;(mode==='take_screenshot'?$('preview'):$('results')).scrollIntoView({block:'nearest'})
 }catch(e){notice(e.message)}
 finally{for(const b of buttons)b.disabled=false}
}
$('share').onclick=async()=>{
 const current=ticket;$('share').disabled=true
 try{
  const v=await post('/share',{ticket:current})
  if(current!==ticket)return
  $('link').value=location.origin+v.path;$('link').hidden=false;$('link').select()
  try{await navigator.clipboard.writeText($('link').value);notice('Tautan disalin. Berlaku selama 24 jam.')}catch{notice('Salin tautan di atas. Berlaku selama 24 jam.')}
 }catch(e){notice(e.message);$('share').disabled=false}
}

$('reset').onclick=()=>select(mode)
const thumbs=[]
function showImage(result){
 clear()
   downloadURL=URL.createObjectURL(new Blob([Uint8Array.from(atob(result.data),c=>c.charCodeAt(0))],{type:result.mimeType}))
   $('image').src=$('save').href=downloadURL
   $('save').download='webcurl.'+result.mimeType.split('/')[1]
   ticket=result.ticket;$('preview').hidden=$('share').disabled=false

}
const gallery=(action,ticket)=>post('/gallery',{action,ticket})
async function loadGallery(){
 const root=$('gallery')
 notice('Membuka galeri…')
 try{
  const {items,used,capacity}=await gallery('list')
  if(mode!=='gallery')return
  notice('')
  if(!items.length){
   const empty=node('div','card col-span-full items-center px-6 py-12 text-center')
   empty.append(node('h2','font-semibold','Belum ada screenshot'))
   const start=node('button','btn','Ambil screenshot')
   start.onclick=()=>select('take_screenshot')
   empty.append(start);root.append(empty);return
  }
  root.append(node('p','col-span-full text-sm text-muted-foreground',items.length+' gambar · '+(used/1e6).toFixed(2)+' / '+capacity/1e6+' MB'))
  let offset=0
  const more=node('button','btn col-span-full','Muat lainnya')
  more.dataset.variant='outline'
  root.append(more)
  more.onclick=async()=>{
   more.disabled=true
   for(const item of items.slice(offset,offset+6)){
    if(!more.isConnected)return
    try{
     const r=await gallery('open',item.ticket)
     if(!more.isConnected)return
     const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(r.data),c=>c.charCodeAt(0))],{type:r.mimeType}))
     thumbs.push(url)
     const card=node('button','card min-w-0 gap-2 overflow-hidden pt-0 pb-4 text-left hover:ring-primary focus-visible:ring-primary')
     const img=node('img','aspect-video w-full bg-muted object-cover object-top')
     img.src=url;img.alt=''
     card.append(img,node('span','mt-2 block w-full truncate px-4 font-medium',item.host),node('span','px-4 text-xs text-muted-foreground',new Date(item.created).toLocaleString('id-ID')+' · '+Math.ceil(item.size/1000)+' KB'))
     card.onclick=()=>{showImage(r);$('preview').scrollIntoView({block:'start'})}
     root.insertBefore(card,more)
    }catch(e){notice(e.message)}
   }
   offset+=6;more.hidden=offset>=items.length;more.disabled=false
  }
  more.click()
 }catch(e){notice(e.message)}
}
$('erase').onclick=async()=>{
 if(!ticket||!confirm('Hapus gambar ini dari Galeri dan nonaktifkan tautan publiknya?'))return
 const current=ticket
 try{
  await gallery('delete',current)
  if(ticket===current)select('gallery')
 }catch(e){notice(e.message)}
}

function historyPanel(){
 const panel=node('section','grid min-w-0 gap-4')
 const filter=node('form','flex flex-wrap gap-2')
 const query=node('input','input min-w-40 flex-1')
 query.type='search';query.placeholder='Cari kueri…';query.setAttribute('aria-label','Cari kueri')
 const source=node('select','select')
 source.setAttribute('aria-label','Sumber')
 for(const s of ['','MCP','Dashboard'])source.append(new Option(s||'Semua sumber',s))
 filter.append(query,source,node('button','btn','Cari'))
 const rows=node('div','grid min-w-0 gap-3')
 const nav=node('nav','flex flex-wrap items-center justify-center gap-1')
 nav.setAttribute('aria-label','Halaman riwayat')
 const summary=node('p','text-sm text-muted-foreground')
 panel.append(filter,summary,rows,nav)
 let version=0,term=''
 function paginate({page,pages,total,size}){
  nav.replaceChildren()
  summary.textContent=total?((page-1)*size+1)+'–'+Math.min(page*size,total)+' dari '+total+' pencarian':''
  if(pages<=1)return
  function button(label,n){
   const b=node('button','btn',label)
   b.dataset.size='sm'
   b.dataset.variant=n===page?'default':'outline'
   b.disabled=n<1||n>pages
   if(n===page)b.setAttribute('aria-current','page')
   else b.onclick=()=>list(n,true)
   nav.append(b)
  }
  button('Sebelumnya',page-1)
  let last=0
  for(const n of new Set([1,page-1,page,page+1,pages])){
   if(n<1||n>pages)continue
   if(n>last+1)nav.append(node('span','px-1','…'))
   button(String(n),n)
   last=n
  }
  button('Berikutnya',page+1)
 }
 async function list(page=1,scroll=false){
  const current=++version
  notice('Memuat riwayat…')
  try{
   const r=await post('/history',{action:'list',query:term,source:source.value,page})
   if(!panel.isConnected||version!==current)return
   notice('')
   rows.replaceChildren()
   paginate(r)
   if(scroll)filter.scrollIntoView({block:'start'})
   if(!r.items.length)rows.append(node('p','card px-6 text-muted-foreground','Tidak ada pencarian yang cocok.'))
   for(const item of r.items){
    const card=node('article','card min-w-0 gap-3 px-5')
    const head=node('div','flex flex-wrap items-center gap-2 text-xs text-muted-foreground')
    const badge=node('span','badge',item.source)
    badge.dataset.variant='secondary'
    head.append(badge,node('span','font-mono',item.tool),node('span','',new Date(item.created).toLocaleString('id-ID')),node('span',item.ok?'text-primary':'text-destructive',(item.ok?'Berhasil':'Gagal')+' · '+(item.duration/1000).toFixed(1)+' dtk'))
    const actions=node('div','flex flex-wrap gap-2')
    const open=node('button','btn','Lihat hasil')
    open.dataset.variant='outline'
    const del=node('button','btn ml-auto text-destructive','Hapus')
    del.dataset.variant='ghost'
    const details=node('div','grid min-w-0 gap-3')
    details.hidden=true
    actions.append(open,del)
    card.append(head,node('h2','font-medium whitespace-pre-wrap',item.query),actions,details)
    rows.append(card)
    open.onclick=async()=>{
     if(!details.hidden){
      details.hidden=true;details.replaceChildren();open.textContent='Lihat hasil';return
     }
     open.disabled=true
     try{
      const data=await post('/history',{action:'open',id:item.id})
      const save=node('button','btn justify-self-start','Unduh JSON')
      save.dataset.variant='secondary'
      save.onclick=()=>{
       const a=node('a')
       a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
       a.download='webcurl-'+item.id+'.json';a.click()
       setTimeout(()=>URL.revokeObjectURL(a.href),30000)
      }
      for(const [label,value] of [['Parameter',data.args],['Hasil',data.result]]){
       let text=JSON.stringify(value,null,2)
       if(value?.content?.length===1&&value.content[0].type==='text'){
        text=value.content[0].text
        try{text=JSON.stringify(JSON.parse(text),null,2)}catch{}
       }
       details.append(node('h3','text-sm font-semibold',label),node('pre','min-w-0 max-h-96 overflow-auto rounded-lg bg-muted p-4 text-sm whitespace-pre-wrap',text))
      }
      details.append(save);details.hidden=false;open.textContent='Tutup hasil'
     }catch(e){notice(e.message)}finally{open.disabled=false}
    }
    del.onclick=async()=>{
     if(!confirm('Hapus pencarian ini beserta hasilnya?'))return
     try{await post('/history',{action:'delete',id:item.id});if(panel.isConnected&&current===version)list(r.page)}catch(e){notice(e.message)}
    }
   }

  }catch(e){if(panel.isConnected)notice(e.message)}
 }
 filter.onsubmit=e=>{e.preventDefault();term=query.value;list()}
 source.onchange=()=>filter.requestSubmit()
 list()
 return panel
}

try{
 const saved=localStorage.getItem(storageKey)
 if(saved)login(saved)
}catch{}

function updatesPanel(){
 const panel=node('section','card min-w-0 px-6')
 $('results').append(panel)
 const versions=node('div','grid gap-4 sm:grid-cols-2')
 const status=node('p','text-sm text-primary','Memeriksa status…')
 const checked=node('p','text-sm text-muted-foreground')
 const buttons=node('div','flex flex-wrap gap-3')
 const check=node('button','btn','Check for Updates')
 check.dataset.variant='outline'
 const install=node('button','btn','Update Now')
 const link=node('a','font-semibold hover:underline','Catatan rilis ↗')
 link.href='https://github.com/rayss868/MCP-Web-Curl/releases/latest'
 link.target='_blank';link.rel='noopener noreferrer'
 const notes=node('pre','max-h-96 overflow-auto whitespace-pre-wrap text-sm text-muted-foreground')
 buttons.append(check,install)
 panel.append(versions,status,checked,buttons,link,notes)
 let retries=0
 async function refresh(action='status',release={}){
  if(!panel.isConnected)return
  check.disabled=install.disabled=true
  try{
   const r=await post('/updates',{action,tag:release.latest,sha:release.sha})
   retries=0
   versions.replaceChildren()
   for(const [label,value] of [['Core terpasang',r.installed],['Rilis stabil terbaru',r.latest]]){
    const block=node('div','rounded-lg bg-muted p-4')
    block.append(node('p','text-sm text-muted-foreground',label),node('strong','text-xl',value||'—'))
    versions.append(block)
   }
   checked.textContent=r.checked?'Diperiksa '+new Date(r.checked).toLocaleString('id-ID'):''
   status.textContent=r.message
   notes.textContent=r.notes||'Belum ada catatan rilis.'
   check.disabled=r.busy
   install.disabled=r.busy||!r.available
   install.onclick=()=>{
    if(confirm('Pasang '+r.latest+' melalui Dokploy? Layanan akan terputus sebentar.'))refresh('update',r)
   }
   if(r.busy)setTimeout(()=>refresh(),3000)
  }catch{
   status.textContent='Status belum tersedia. Mencoba menghubungkan ulang…'
   if(++retries<30)setTimeout(()=>refresh(),4000)
   else{status.textContent='Periksa layanan updater.';check.disabled=false}
  }
 }
 check.onclick=()=>refresh('check')
 refresh()
}
