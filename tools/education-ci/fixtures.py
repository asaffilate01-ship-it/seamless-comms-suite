"""Extract only necessary review inputs from pinned offline archives."""
import hashlib, zipfile, shutil, re
from pathlib import Path
PINS = {}  # Loaded only from an authenticated local profile archive.
def prepare(src,dest):
    data=src.read_bytes()
    if hashlib.sha256(data).hexdigest()!=PINS[src.name]: raise ValueError('unrecognised review archive')
    import io
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for name in z.namelist():
            if not re.fullmatch(r'(?:Private/)?catalogue.json|(?:Private/|LMS/)?[A-Za-z]+/[A-Za-z0-9-]+/(?:draft\.json|bank\.json|(?:review|qti|scorm12|scorm2004|xapi|cmi5)\.zip)',name):continue
            p=dest/name
            p.parent.mkdir(parents=True,exist_ok=True)
            with z.open(name) as a,p.open('xb') as b:shutil.copyfileobj(a,b)
