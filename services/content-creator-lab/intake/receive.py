"""Offline staff-only SQLite intake. Store on a private volume outside the web root."""
import argparse,hashlib,json,os,sqlite3,uuid,zipfile
from pathlib import Path
PINS={'skillfinch':'de04549ab8e93a38e7d9f45e9b8f7d09fb0febdd80c72b5c5bbbadd9aefc4c3c','traindirekt':'10201bbca5ad36f2dcb453edd8e04860d2898aa9ee8c5d9cbbab6f8a9d52a23c','unipathway':'9b581fba4dc233e4af13777ca0129f08efce5ec60c4462519755cd89e939b4a3'}
def sha(b):return hashlib.sha256(b).hexdigest()
def need(x):
    if not x:raise ValueError('Invalid edition, private store scope or content conflict')
def receive(path,folder,org,tenant):
    need(org in PINS and str(uuid.UUID(tenant))==tenant and uuid.UUID(tenant).int)
    folder.mkdir(mode=0o700,parents=True,exist_ok=True)
    need(not folder.is_symlink() and not folder.stat().st_mode&0o077)
    with zipfile.ZipFile(path) as z:
        need(z.getinfo('index.json').file_size<1000000)
        raw=z.read('index.json');need(sha(raw)==PINS[org])
        m=json.loads(raw);need(m['institution']==org and m['schema']==1)
        objs={a['sha256']:a['bytes'] for r in m['rows'] for a in r['assets']}
        need(set(z.namelist())==set(objs)|{'index.json'} and len(z.namelist())==len(objs)+1)
        db=sqlite3.connect(folder/'private.sqlite')
        try:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS scope(singleton INTEGER PRIMARY KEY CHECK(singleton=1),org TEXT,tenant TEXT);
            CREATE TABLE IF NOT EXISTS objects(hash TEXT PRIMARY KEY,body BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY,record TEXT NOT NULL,state TEXT DEFAULT 'private' CHECK(state='private'));
            CREATE TABLE IF NOT EXISTS imports(pin TEXT PRIMARY KEY,received TEXT DEFAULT CURRENT_TIMESTAMP);
            """)
            with db:
                db.execute('BEGIN IMMEDIATE')
                db.execute('insert or ignore into scope values (1,?,?)',(org,tenant))
                need(db.execute('select org,tenant from scope').fetchone()==(org,tenant))
                for key,size in objs.items():
                    need(z.getinfo(key).file_size==size)
                    b=z.read(key);need(sha(b)==key)
                    db.execute('insert or ignore into objects values (?,?)',(key,b))
                    need(sha(db.execute('select body from objects where hash=?',(key,)).fetchone()[0])==key)
                added=0
                for r in m['rows']:
                    record=json.dumps(r,sort_keys=True)
                    added+=db.execute('insert or ignore into drafts(id,record) values (?,?)',(r['id'],record)).rowcount
                    need(db.execute('select record from drafts where id=?',(r['id'],)).fetchone()==(record,))
                db.execute('insert or ignore into imports(pin) values (?)',(sha(raw),))
        finally: db.close()
        (folder/'index.json').write_bytes(raw)
        return {'local':True,'institution':org,'tenant':tenant,'inserted':added,'matched':len(m['rows'])-added,'objects':len(objs),'pin':sha(raw)}
if __name__=='__main__':
    os.umask(0o077)
    parser=argparse.ArgumentParser(description=__doc__)
    for key in ('archive','folder','tenant'):parser.add_argument(key)
    args=parser.parse_args()
    print(json.dumps(receive(Path(args.archive),Path(args.folder),os.environ['EDU_ORG'],args.tenant)))
