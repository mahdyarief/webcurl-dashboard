import json, os, re, secrets, socketserver, subprocess, tempfile, threading, time
from pathlib import Path
import urllib.request as u

repo='rayss868/MCP-Web-Curl'
root=Path(__file__).resolve().parent.parent
socket=os.environ['WEBCURL_SHARES']+'/update.sock'
cid=os.environ['DOKPLOY_COMPOSE_ID']
state=dict(busy=False,message='Menunggu pemeriksaan')
lock=threading.Lock()
def run(*args,timeout=60):
    return subprocess.check_output(args,timeout=timeout,cwd=root).decode().strip()

def api(path,data=None):
    r=u.Request(os.environ['DOKPLOY_API_URL'].rstrip('/')+'/api/'+path,data=json.dumps(data).encode() if data else None,headers={'x-api-key':os.environ['DOKPLOY_API_KEY'],'Content-Type':'application/json'})
    return json.load(u.urlopen(r,timeout=30))

def version(tag):
    if not re.fullmatch(r'v?\d+\.\d+\.\d+',tag): raise ValueError()
    return tuple(map(int,tag.lstrip('v').split('.')))

def release():
    with u.urlopen('https://api.github.com/repos/'+repo+'/releases/latest',timeout=20) as response:
        data=json.load(response)
    tag=data['tag_name']
    if data['draft'] or data['prerelease']: raise ValueError()
    version(tag)
    url='https://github.com/'+repo
    refs=run('git','ls-remote',url,'refs/tags/'+tag,'refs/tags/'+tag+'^{}')
    sha=refs.splitlines()[-1].split()[0]
    if not re.fullmatch('[a-f0-9]{40}',sha): raise ValueError()
    return dict(latest=tag,sha=sha,notes=(data.get('body') or '')[:30000],checked=int(time.time()*1000))

def image():
    name=run('docker','ps','--format','{{.Image}}')
    return next(x for x in name.splitlines() if x.startswith('webcurl-bridge:'))

def health(port):
    with u.urlopen('http://127.0.0.1:'+port+'/health',timeout=10) as r:
        data=json.load(r)
    return data['ok'] and data['tools']>=12

def smoke(candidate):
    token=secrets.token_hex(32)
    container=run('docker','run','-d','--read-only','--tmpfs','/shares:uid=1000','--tmpfs','/tmp','--tmpfs','/app/logs:uid=1000','-p','127.0.0.1::8080','-e','MCP_TOKEN='+token,candidate)
    try:
        port=run('docker','port',container,'8080/tcp').split(':')[-1]
        for _ in range(15):
            time.sleep(1)
            try:
                if health(port):break
            except Exception:pass
        else:raise RuntimeError('health')
        r=u.Request('http://127.0.0.1:'+port+'/mcp',data=b'{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}',headers={'Authorization':'Bearer '+token,'Content-Type':'application/json','Accept':'application/json, text/event-stream'})
        tools=json.load(u.urlopen(r,timeout=15))['result']['tools']
        required=set('browser_configure browser_close research agent extract crawl parse_document fetch_api download_file multi_search exa_search take_screenshot'.split())
        if required-{t['name'] for t in tools if t['inputSchema'].get('type')=='object'}:raise ValueError()
    finally:run('docker','rm','-f',container)

def deploy(compose,target):
    api('compose.update',dict(composeId=cid,composeFile=compose))
    api('compose.deploy',dict(composeId=cid))
    for _ in range(45):
        time.sleep(2)
        try:
            if image()==target and health('18877'):return
        except Exception:pass
    raise RuntimeError('deploy')

def install(old,tag,sha):
    base='webcurl:'+sha
    new='webcurl-bridge:release-'+sha
    state.update(message='Membangun core dan dashboard')
    with tempfile.TemporaryDirectory() as temp:
        run('git','clone','--depth=1','--branch',tag,'https://github.com/'+repo,temp,timeout=180)
        if run('git','-C',temp,'rev-parse','HEAD')!=sha:raise ValueError()
        run('docker','build','-f',str(root/'Dockerfile.base'),'-t',base,temp,timeout=1200)
    run('docker','build','--build-arg','CORE_IMAGE='+base,'--build-arg','CORE_VERSION='+tag,'-t',new,'.',timeout=600)
    state.update(message='Menguji kompatibilitas')
    smoke(new)
    f=api('compose.one?composeId='+cid)['composeFile']
    if image()!=old or f.count('image: '+old+'\n')!=1:raise ValueError()
    state.update(message='Deploy melalui Dokploy')
    try:deploy(f.replace('image: '+old+'\n','image: '+new+'\n'),new)
    except Exception:
        state.update(message='Memulihkan versi sebelumnya')
        try:deploy(f,old)
        except Exception:
            state.update(message='Rollback belum terverifikasi. Periksa Dokploy.')
            return
        state.update(message='Deploy gagal. Versi sebelumnya dipulihkan.')
        return
    state.update(installed=tag,available=False,message='Update berhasil')

def job(request):
    try:
        old=image()
        current=run('docker','image','inspect',old,'--format','{{index .Config.Labels "webcurl.core"}}')
        data=release()
        available=version(data['latest'])>version(current)
        state.update(**data,installed=current,available=available)
        if request.get('action')=='update':
            if not available or request.get('sha')!=data['sha'] or request.get('tag')!=data['latest']:
                state.update(message='Rilis berubah atau sudah terpasang. Periksa lagi.')
                return
            install(old,data['latest'],data['sha'])
        else:state.update(message='Update tersedia' if available else 'Versi terkini sudah terpasang')
    except Exception as e:
        print(type(e).__name__,state['message'],flush=True)
        state.update(message=state['message']+' gagal. Periksa log updater.',available=False)
    finally:
        state.update(busy=False)
        lock.release()

def trigger(req):
    if lock.acquire(False):
        state.update(busy=True,message='Memeriksa rilis GitHub')
        threading.Thread(target=job,args=(req,),daemon=True).start()

class Handler(socketserver.StreamRequestHandler):
    def handle(self):
        self.connection.settimeout(3)
        req=json.loads(self.rfile.readline(512))
        if req.get('action') in ('check','update'):trigger(req)
        self.wfile.write(json.dumps(state).encode())

def schedule():
    while True:
        trigger({})
        time.sleep(21600)

if __name__=='__main__':
    Path(socket).unlink(missing_ok=True)
    with socketserver.UnixStreamServer(socket,Handler) as server:
        os.chmod(socket,0o600)
        threading.Thread(target=schedule,daemon=True).start()
        server.serve_forever()
