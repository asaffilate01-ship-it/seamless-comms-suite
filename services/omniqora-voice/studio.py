"""Review-only workstation service. Speech stays on loopback."""
import hashlib
import io
import os
import secrets
import subprocess
import threading
import webbrowser
import base64
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from functools import lru_cache
from desk import ROOT, BRANDS, DESKS, MESSAGES, connect, intake, advance, profile, json, re, uuid, Path

BANK=ROOT/"bank"
STATE=ROOT/"private"
CHANNELS={"phone":("wav",["-af","highpass=f=250,lowpass=f=3400","-ar","8000","-c:a","pcm_s16le"]),
          "whatsapp":("ogg",["-ar","48000","-c:a","libopus","-b:a","32k"]),
          "marketing":("wav",["-ar","48000","-c:a","pcm_s16le"]),
          "education":("wav",["-ar","48000","-c:a","pcm_s16le"])}
SESSION=secrets.token_urlsafe()
REVIEW=secrets.token_hex(6)
LOCK=threading.Lock()


def takes(key):
    profile(key)
    if not (BANK/"index.json").is_file():
        return {}
    result={}
    for e in json.loads((BANK/"index.json").read_text(encoding="utf8")):
        if e["brand"]!=BRANDS[key] or e.get("reviewUse") is not True:
            continue
        for i,(line,digest) in enumerate(zip(e["lines"],e["sha256"],strict=True)):
            if not re.fullmatch("[0-9a-f]{64}",digest):
                raise ValueError("Invalid file reference")
            data=dict(brand=key,voice=e["voice"],locale=e["locale"],line=line,sha=digest,
                      use=e["purpose"],number=i+1)
            fingerprint=hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()
            result[fingerprint]=data
    return result


def recording(entry):
    path=BANK/(entry["sha"]+".wav")
    if path.is_symlink() or path.stat().st_size>12000000:
        raise ValueError("Check bank")
    buf=path.read_bytes()
    if hashlib.sha256(buf).hexdigest()!=entry["sha"]:
        raise ValueError("Recording changed")
    return buf


def verdict(db,key,fingerprint,channel):
    row=db.execute("SELECT verdict FROM decisions WHERE brand=? AND fingerprint=? AND channel=? ORDER BY rowid DESC LIMIT 1",
                   (key,fingerprint,channel)).fetchone()
    return row[0] if row else "pending"


def decision(db,key,data):
    if not secrets.compare_digest(data["code"],REVIEW):
        raise ValueError("Reviewer code required")
    fid,ch,status,name=(data[k] for k in ("id","channel","verdict","name"))
    if ch not in CHANNELS or status not in ("approved","revise") or not re.fullmatch("[A-Za-z0-9 _-]{2,35}",name.strip()):
        raise ValueError("Check decision")
    recording(takes(key)[fid])
    with db:
        db.execute("INSERT INTO decisions(brand,fingerprint,channel,verdict,reviewer) VALUES(?,?,?,?,?)",
                   (key,fid,ch,status,name))


def export(db,key,fid,ch):
    ext,opts=CHANNELS[ch]
    entry=takes(key)[fid]
    audio=recording(entry)
    folder=STATE/"exports"
    folder.mkdir(exist_ok=True)
    with db:
        db.execute("BEGIN IMMEDIATE")
        if verdict(db,key,fid,ch)!="approved":
            raise ValueError("Review required")
        filename=str(uuid.uuid4())+"-"+ch+"."+ext
        target=folder/filename
        try:
            subprocess.run(["ffmpeg","-nostdin","-v","error","-protocol_whitelist","pipe","-f","wav","-i","pipe:0",
                            "-ac","1",*opts,str(target)],input=audio,timeout=15,check=True)
            (folder/(filename+".json")).write_text(json.dumps(dict(recording=entry,fingerprint=fid,channel=ch,
                status="private pronunciation proof",publicationAllowed=False,
                sha256=hashlib.sha256(target.read_bytes()).hexdigest()),ensure_ascii=False),encoding="utf8")
        except Exception:
            target.unlink(missing_ok=True)
            raise
    return dict(file=filename)


@lru_cache(maxsize=1)
def recogniser():
    from faster_whisper import WhisperModel
    path=Path(os.environ["OMNI_LOCAL_ASR"]).resolve(strict=True)
    if not path.is_dir():
        raise ValueError("Missing model")
    return WhisperModel(str(path),device="cpu",compute_type="int8",local_files_only=True)


def listen(buf):
    if not 6400<=len(buf)<=480000 or len(buf)%2:
        raise ValueError("Speak for up to 15 seconds")
    with LOCK:
        import numpy as np
        samples=np.frombuffer(buf,dtype="<i2").astype(np.float32)/32768
        stream,info=recogniser().transcribe(samples,beam_size=1,condition_on_previous_text=False)
        text=" ".join(s.text.strip() for s in stream if s.no_speech_prob<0.55).strip()
        if info.language_probability<0.65 or info.language not in MESSAGES or not text:
            raise ValueError("Please repeat or type")
        return dict(text=text,acoustic=info.language)


def dispatch(db,d):
    op=d["action"]
    key=d["key"]
    tone,team,_,_,voice=profile(key)
    pref=db.execute("SELECT * FROM preferences WHERE brand=?",(key,)).fetchone()
    if op=="persona":
        style,language,greeting=d["style"],d["language"],d["greeting"]
        if style not in ["tailored","warm","concise","patient"] or language not in MESSAGES:
            raise ValueError("Unsupported profile")
        if greeting:
            e=takes(key)[greeting]
            if e["use"]!="reception" or not e["locale"].startswith(language+"-") or verdict(db,key,greeting,"phone")!="approved":
                raise ValueError("Choose an approved phone greeting in the starting language")
            recording(e)
        with db:
            db.execute("INSERT OR REPLACE INTO preferences VALUES(?,?,?,?)",(key,style,language,greeting))
        return {}
    if op=="state":
        ch=d["channel"]
        if ch not in CHANNELS:
            raise ValueError("Invalid channel")
        rows=db.execute("SELECT * FROM tickets WHERE brand=? AND status!='closed' ORDER BY (kind='urgent') DESC,rowid DESC",(key,))
        return dict(preference=dict(pref) if pref else None,brands=BRANDS,tone=tone,team=team,voice=voice,custom=key in DESKS,
                    tickets=[dict(r) for r in rows],
                    takes=[dict(e,id=f,phone=verdict(db,key,f,"phone"),verdict=verdict(db,key,f,ch)) for f,e in takes(key).items()],
                    model=bool(os.getenv("OMNI_LOCAL_ASR")))
    if op=="turn":
        r=intake(db,key,d)
        style=pref["tone"] if pref else "tailored"
        if r["kind"]=="answer" and r["language"]=="en":
            r["reply"]={"warm":"Thanks for asking. ","patient":"Take your time. "}.get(style,"")+r["reply"]
        return r
    if op=="ticket":
        advance(db,key,d["request"],d["status"])
        return {}
    if op=="greet":
        if not pref or pref["greeting"]!=d["id"] or verdict(db,key,d["id"],"phone")!="approved":
            raise ValueError("Review required")
        return dict(audio=base64.b64encode(recording(takes(key)[d["id"]])).decode())
    if op=="play":
        return dict(audio=base64.b64encode(recording(takes(key)[d["id"]])).decode())
    if op=="decide":
        decision(db,key,d)
        return {}
    if op=="export":
        return export(db,key,d["id"],d["channel"])
    raise ValueError("Unknown action")


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def reply(self,code,body,mime="application/json"):
        self.send_response(code)
        self.send_header("Content-Type",mime)
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src data:; frame-ancestors 'none'; base-uri 'none'")
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def valid(self):
        return self.headers.get("Host")=="127.0.0.1:"+str(self.server.server_port)

    def do_GET(self):
        mime={"/":"text/html; charset=utf-8","/app.js":"text/javascript","/desk.css":"text/css"}.get(self.path)
        if not mime or not self.valid():
            return self.reply(404,b"{}")
        self.reply(200,(ROOT/("index.html" if self.path=="/" else self.path[1:])).read_bytes(),mime)

    def do_POST(self):
        if (not self.valid() or self.headers.get("Origin")!="http://"+self.headers["Host"]
            or not secrets.compare_digest(self.headers.get("X-Session",""),SESSION)):
            return self.reply(403,b"{}")
        try:
            n=int(self.headers["Content-Length"])
            if not 0<n<=(480000 if self.path=="/listen" else 8192):
                raise ValueError()
            buf=self.rfile.read(n)
            if self.path=="/listen":
                result=listen(buf)
            elif self.path=="/desk":
                db=connect(STATE/"desk.sqlite")
                try:
                    result=dispatch(db,json.loads(buf))
                finally:
                    db.close()
            else:
                raise ValueError()
            self.reply(200,json.dumps(result).encode())
        except Exception:
            self.reply(400,b'{"error":"Check the request, model, approval or local dependencies."}')


if __name__=="__main__":
    STATE.mkdir(mode=0o700,exist_ok=True)
    with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
        url=f"http://127.0.0.1:{server.server_port}/#{SESSION}"
        print("Open privately",url,"\nReviewer code",REVIEW,"\nCtrl+C stops the desk.",flush=True)
        if not os.getenv("OMNI_HEADLESS"):
            webbrowser.open(url)
        server.serve_forever()
