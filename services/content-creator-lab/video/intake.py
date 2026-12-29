"""Authorised media only. Normalise timestamped evidence without publishing it."""
import argparse
import json
import math
import os
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.parse import urlsplit,parse_qs

def youtube(raw):
    u=urlsplit(raw)
    hosts={'www.youtube.com','youtube.com','m.youtube.com','youtu.be','music.youtube.com'}
    if u.scheme!='https' or u.netloc not in hosts:
        raise ValueError('Use an HTTPS YouTube URL')
    if u.netloc=='youtu.be':
        key=u.path[1:]
    elif u.path=='/watch':
        key=parse_qs(u.query).get('v',[''])[0]
    else:
        key=re.sub(r'^/(shorts|embed|live)/','',u.path)
    if not re.fullmatch(r'[a-zA-Z0-9_-]{11}',key):
        raise ValueError('Choose one video')
    return 'https://www.youtube.com/watch?v='+key

def command(args,timeout=90):
    return subprocess.run(args,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL,check=True,timeout=timeout).stdout

def captions(raw,lang,runner=command):
    url=youtube(raw)
    if not re.fullmatch('[a-zA-Z]{2,3}(-[A-Za-z]{2,8})?',lang):
        raise ValueError('Select a caption language')
    with tempfile.TemporaryDirectory() as d:
        # No user configuration, cookies, external plugins, playlist or media payload.
        runner(['yt-dlp','--ignore-config','--no-plugin-dirs','--no-playlist',
                '--no-cache-dir','--no-progress','--skip-download','--write-subs',
                '--write-auto-subs','--sub-langs',lang,'--sub-format','vtt',
                '--retries','1','--socket-timeout','10','--no-overwrites',
                '-o',str(Path(d)/'track.%(ext)s'),url],45)
        p=Path(d)/('track.'+lang+'.vtt')
        if not p.is_file() or not 0<p.stat().st_size<=4000000:
            raise ValueError('No usable captions')
        return p.read_text(encoding='utf-8-sig')

def media(path,model,interval):
    file=str(Path(path).resolve(strict=True))
    seconds=float(command(['ffprobe','-protocol_whitelist','file,pipe','-v','error','-show_entries',
                           'format=duration','-of','csv=p=0',file]))
    if not 0<seconds<=43200 or (not model and not interval):
        raise ValueError('Choose local speech or OCR, up to 12 hours')
    if interval and not 10<=interval<=600:
        raise ValueError('Choose 10–600 seconds between frames')
    cues=[]
    if model:
        from faster_whisper import WhisperModel
        engine=WhisperModel(str(Path(model).resolve(strict=True)),device='cpu',compute_type='int8',local_files_only=True)
        with tempfile.TemporaryDirectory() as d:
            wav=str(Path(d)/'clip.wav')
            for offset in range(0,math.ceil(seconds),300):
                command(['ffmpeg','-v','error','-y','-protocol_whitelist','file,pipe','-ss',str(offset),
                         '-i',file,'-t','300','-ar','16000','-ac','1',wav])
                for s in engine.transcribe(wav,vad_filter=True)[0]:
                    cues.append(dict(at=round(offset+s.start,2),kind='speech',text=s.text.strip()))
    if interval:
        for t in range(0,math.ceil(seconds),interval):
            frame=command(['ffmpeg','-v','error','-protocol_whitelist','file,pipe','-ss',str(t),'-i',file,
                           '-frames:v','1','-vf','scale=1440:-2','-f','image2pipe','-vcodec','png','-'])
            if frame:
                line=subprocess.run(['tesseract','stdin','stdout'],input=frame,stdout=subprocess.PIPE,
                                    stderr=subprocess.DEVNULL,check=True,timeout=30).stdout.decode().strip()
                if line:
                    cues.append(dict(at=t,kind='ocr',text=line))
    if not cues:
        raise ValueError('No evidence extracted')
    return sorted(cues,key=lambda c:c['at'])

if __name__=='__main__':
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument('source')
    a.add_argument('--authorised',required=True,action='store_true')
    a.add_argument('--lang',default='en')
    a.add_argument('--model',help='Local faster-whisper model directory')
    a.add_argument('--ocr-every',type=int,default=0)
    args=a.parse_args()
    os.umask(0o077)
    if args.source.startswith('https:'):
        print(captions(args.source,args.lang))
    else:
        print(json.dumps(media(args.source,args.model,args.ocr_every),ensure_ascii=False))
