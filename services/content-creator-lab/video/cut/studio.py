import json, os, re, secrets, shutil, subprocess, sys, tempfile, threading, webbrowser
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from flask import Flask, request, send_file, abort
from werkzeug.serving import make_server
import imageio_ffmpeg

app = Flask(__name__, static_folder=None)
home = Path.home() / 'Omniqora Cut'
token = secrets.token_hex(24)
base = '/' + token
lock = threading.Lock()
sources = {}
ff = imageio_ffmpeg.get_ffmpeg_exe()
os.environ['PATH'] = str(Path(sys.executable).parent) + os.pathsep + os.environ['PATH']

def canonical(url):
    u = urlsplit(url.strip())
    if u.scheme in ('https','http'):
        if u.hostname == 'youtu.be':
            key = u.path[1:]
        elif u.hostname in ('www.youtube.com','m.youtube.com','youtube.com'):
            key = parse_qs(u.query).get('v',[''])[0] if u.path=='/watch' else u.path[8:] if u.path.startswith('/shorts/') else ''
        else:
            key = ''
        if re.fullmatch('[A-Za-z0-9_-]{11}', key):
            return 'https://www.youtube.com/watch?v=' + key
    raise ValueError('Paste a single YouTube video URL, including https://.')

def run(args, cwd):
    result = subprocess.run(args, cwd=cwd, stdin=subprocess.DEVNULL, capture_output=True, encoding='utf8', errors='replace')
    if result.returncode:
        raise ValueError(result.stderr[-650:] or 'Processing failed')
    return result.stdout

def download(url, folder):
    url = canonical(url)
    with tempfile.TemporaryDirectory() as tmp:
        binary = Path(tmp) / ('ffmpeg.exe' if os.name=='nt' else 'ffmpeg')
        shutil.copy2(ff,binary)
        raw = run([sys.executable,'-m','yt_dlp','--ignore-config','--no-playlist',
            '--ffmpeg-location',tmp,'--match-filter','!is_live','--no-simulate',
            '--print','after_move:%(.{title,chapters,filepath})j',
            '-f','bv[height<=1080][vcodec^=avc1]+ba[ext=m4a]/b[ext=mp4]/b',
            '--merge-output-format','mp4','-o','source.%(ext)s',url],folder)
    info = json.loads(raw.strip().splitlines()[-1])
    return folder / Path(info['filepath']).name, info.get('chapters') or [], info['title']

def duration(path):
    raw = subprocess.run([ff,'-hide_banner','-protocol_whitelist','file','-i',str(path)],capture_output=True,stdin=subprocess.DEVNULL).stderr.decode(errors='replace')
    m = re.search(r'Duration: (\d+):(\d+):([\d.]+)',raw)
    if not m or 'Video:' not in raw:
        raise ValueError('Cannot read video. Try a standard MP4 file.')
    h,m,s = map(float,m.groups())
    return h*3600+m*60+s

def cut(path, total, rows):
    if not rows:
        raise ValueError('Add at least one clip.')
    for i,(a,b,title) in enumerate(rows,1):
        if not (0 <= a < b <= total+.01 and b-a >= .05):
            raise ValueError(f'Check clip {i}. Each clip must be at least 0.05 seconds and within the video.')
    out = Path(tempfile.mkdtemp(prefix='Clips-',dir=path.parent))
    for i,(a,b,title) in enumerate(rows,1):
        name = re.sub(r'[^\w -]','_',title)[:60].strip() or 'Clip'
        dest = out / f'{i:03} {name}.mp4'
        run([ff,'-v','error','-protocol_whitelist','file','-ss',str(a),'-i',str(path),'-t',f'{b-a:.6f}',
             '-map','0:v:0','-map','0:a:0?','-map_chapters','-1','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2',
             '-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p',
             '-c:a','aac','-b:a','160k','-movflags','+faststart',str(dest)],out)
        duration(dest)
    (out/'segments.json').write_text(json.dumps(rows,indent=2,ensure_ascii=False),encoding='utf8')
    return out

@app.before_request
def guard():
    if request.host != host or request.headers.get('Sec-Fetch-Site')=='cross-site':
        abort(403)
    if request.method=='POST' and request.headers.get('Origin')!='http://'+host:
        abort(403)

@app.after_request
def private(response):
    response.headers.update({'Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
    return response

@app.get(base+'/')
def page():
    return send_file(Path(__file__).with_name('index.html'))

@app.get(base+'/media/<key>')
def media(key):
    if key not in sources:
        abort(404)
    return send_file(sources[key][0],conditional=True)

@app.post(base+'/<action>')
def process(action):
    if not lock.acquire(False):
        return {'error':'A job is already running.'},409
    try:
        if action=='frames':
            data=request.get_json()
            path,total=sources[data['key']]
            step=data['step']
            if type(step)!=int or not 10<=step<=600 or total/step>2000:
                raise ValueError('Use 10–600 seconds and at most 2,000 images.')
            folder=Path(tempfile.mkdtemp(prefix='Frames-',dir=path.parent))
            count=0
            for at in range(0,int(total+.999),step):
                target=folder/f'{at:06d}s.jpg'
                run([ff,'-v','error','-protocol_whitelist','file','-ss',str(at),'-i',str(path),
                     '-frames:v','1','-vf','scale=min(1440\\,iw):-2','-q:v','3',str(target)],folder)
                count+=target.exists()
            return {'folder':str(folder),'count':count}
        if action=='export':
            data=request.get_json()
            return {'folder':str(cut(*sources[data['key']],data['rows']))}
        home.mkdir(exist_ok=True)
        folder=Path(tempfile.mkdtemp(prefix='Project-',dir=home))
        if action=='youtube':
            path,chapters,title=download(request.get_json()['url'],folder)
        elif action=='local':
            ext=request.args.get('ext','').lower()
            if ext not in ('mp4','mkv','mov','webm','m4v'):
                raise ValueError('Choose MP4, MKV, MOV, M4V or WebM.')
            path=folder/('source.'+ext)
            with path.open('wb') as f:
                shutil.copyfileobj(request.stream,f,1024*1024)
            chapters,title=[],path.name
        else:
            raise ValueError('Unknown action')
        total=duration(path)
        key=secrets.token_hex(10)
        sources[key]=(path,total)
        return dict(key=key,total=total,chapters=chapters,title=title,folder=str(folder))
    except Exception as e:
        return {'error':str(e)},400
    finally:
        lock.release()

if __name__=='__main__':
    os.umask(0o077)
    server=make_server('127.0.0.1',0,app,threaded=True)
    host='127.0.0.1:'+str(server.server_port)
    url='http://'+host+base+'/'
    print('Open',url,flush=True)
    webbrowser.open(url)
    server.serve_forever()
