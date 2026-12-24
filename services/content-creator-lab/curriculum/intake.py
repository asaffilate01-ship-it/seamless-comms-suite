"""Staff-only intake for authorised outcome lists. No network or automated release."""
import argparse, hashlib, json, re, subprocess, tempfile, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

def extract(path):
    if path.stat().st_size > 12_000_000:
        raise ValueError('Input exceeds 12 MB')
    kind = path.suffix.lower()
    if kind == '.txt':
        return path.read_text(encoding='utf-8-sig')
    if kind == '.docx':
        with zipfile.ZipFile(path) as z:
            if z.getinfo('word/document.xml').file_size > 12_000_000:
                raise ValueError('Oversized document body')
            body = z.read('word/document.xml')
            if b'<!DOCTYPE' in body or b'<!ENTITY' in body:
                raise ValueError('Unsupported document structure')
            root = ET.fromstring(body)
            return '\n'.join(''.join(t.text or '' for t in p.findall('.//{*}t')) for p in root.findall('.//{*}p'))
    if kind == '.pdf':
        with tempfile.TemporaryDirectory() as d:
            out = Path(d)/'text'
            subprocess.run(['pdftotext','-f','1','-l','300','-layout',str(path.resolve()),str(out)],check=True,timeout=25)
            if out.stat().st_size > 5_000_000:
                raise ValueError('Split this document into smaller blocks')
            return out.read_text(encoding='utf-8')
    raise ValueError('Use a text PDF, DOCX or TXT')

def candidate(path, current, edition, reference, evidence, assessment=None):
    if not evidence.strip() or not reference.strip() or not edition.strip() or edition==current['version']:
        raise ValueError('Supply permission evidence, a source and a new version')
    lines=extract(path).splitlines()
    matches=[]
    for n,line in enumerate(lines,1):
        m=re.fullmatch(r'\s*(?:LO\s+)?([\w.-]{1,80})\s*(?:\||:|—)\s*(.{3,500}?)\s*',line)
        if m:
            matches.append(dict(key=m[1],objective=m[2].strip(),line=n))
    keys=[m['key'] for m in matches]
    if not keys or len(set(keys))!=len(keys) or len(keys)>120:
        raise ValueError('Need 1–120 distinct keyed outcomes. Review scans and ambiguous layouts manually.')
    old={m['key']:m['objective'] for m in current['outcomes']}
    diff={m['key']:('add' if m['key'] not in old else 'retain' if old[m['key']]==m['objective'] else 'review') for m in matches}
    missing=sorted(set(old)-set(keys))
    return dict(status='human_review_required',evidence=evidence,sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
        lines_examined=len(lines),matched_lines=[m['line'] for m in matches],missing_keys=missing,
        changes=diff,warning='Verify line breaks, scope, assessment and missing keys against the original. No deletion is authorised.',
        proposal=dict(school=current['school'],course=current['course'],version=edition,source=reference,
          assessment=assessment or current['assessment'],outcomes=[dict(key=m['key'],objective=m['objective']) for m in matches]))

if __name__=='__main__':
    a=argparse.ArgumentParser(description=__doc__)
    for field in ('source','current','output'): a.add_argument(field,type=Path)
    for field in ('version','reference','permission'): a.add_argument('--'+field,required=True)
    a.add_argument('--assessment')
    p=a.parse_args()
    result=candidate(p.source,json.loads(p.current.read_text()),p.version,p.reference,p.permission,p.assessment)
    with p.output.open('x',encoding='utf8') as f: json.dump(result,f,indent=2,ensure_ascii=False)
