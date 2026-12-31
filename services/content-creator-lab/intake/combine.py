"""Combine original first-save payloads and pinned source conversions for private review only."""
import json,hashlib,sys,os,zipfile
from pathlib import Path
from receive import need,PINS

def sha(b):return hashlib.sha256(b).hexdigest()
def combine(base,extensions,archives,out):
    out.mkdir(mode=0o700,exist_ok=True,parents=True)
    pins={};books={}
    for brand in ('SkillFinch','UniPathway','TrainDirekt'):
        org=brand.lower()
        name=org+'.json'
        raw=(base/name).read_bytes()
        rows=json.loads(raw)
        if org!='traindirekt':
            rows+=json.loads((extensions/(org+'-extension.json')).read_bytes())
            raw=json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode()
        source=archives/(brand+'.zip')
        with zipfile.ZipFile(source) as z:
            index=z.read('index.json')
            need(sha(index)==PINS[org] and z.testzip() is None)
            ids={x['id'] for x in json.loads(index)['rows'] if x['code']!='_shared'}
        need(len(rows)==len(ids) and ids=={x['data']['id'] for x in rows})
        need(all(x['action']=='save' and x['institution']==org and x['data']['revision']==0 and x['data']['draft']['school']==brand for x in rows))
        b=source.read_bytes()
        books[org]=dict(size=len(b),hash=sha(b),anchor=rows[0]['data']['id'],chunks=[sha(b[i:i+2097152]) for i in range(0,len(b),2097152)])
        pins[sha(raw)]=org
        (out/name).write_bytes(raw)
    (out/'editions.ts').write_text('export type Archive = {size:number; hash:string; anchor:string; chunks:string[]}\nexport const archives:Record<string,Archive> = '+json.dumps(books,indent=2)+'\nexport const batches:Record<string,string> = '+json.dumps(pins,indent=2)+'\n')
if __name__=='__main__':
    os.umask(0o077)
    combine(*map(Path,sys.argv[1:]))
