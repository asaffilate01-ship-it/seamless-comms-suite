"""Store validated internal references for review, never enrol or publish."""
import hashlib,json,os,sqlite3,sys,uuid
from pathlib import Path
from receive import need,PINS
def propose(folder,plan,registry,org,tenant):
    need(plan['status']=='proposal' and plan['institution']==registry['institution']==org)
    need(plan['pin']==PINS[org] and plan['centre']==registry['centre']==tenant)
    allowed={(x['id'],x['course'],x['module'],x['teacher'],x['cohort']) for x in registry['eligible']}
    db=sqlite3.connect(folder/'private.sqlite')
    try:
        need(db.execute('select org,tenant from scope').fetchone()==(org,tenant))
        need(db.execute('select 1 from imports where pin=?',(PINS[org],)).fetchone())
        db.execute('create table if not exists proposals (receipt text primary key, draft text, mapping text, withdrawn integer default 0)')
        receipts=[]
        with db:
            for r in plan['proposals']:
                need(set(r)=={'id','course','module','teacher','cohort'})
                need(all(isinstance(v,str) and v.strip() and len(v)<=100 for v in r.values()))
                need((r['id'],r['course'],r['module'],r['teacher'],r['cohort']) in allowed)
                row=db.execute('select record from drafts where id=? and state=?',(r['id'],'private')).fetchone()
                need(row and json.loads(row[0])['code']!='_shared')
                body=json.dumps(r,sort_keys=True)
                receipt=hashlib.sha256((tenant+PINS[org]+body).encode()).hexdigest()
                db.execute('insert or ignore into proposals(receipt,draft,mapping) values (?,?,?)',(receipt,r['id'],body))
                receipts.append(receipt)
        return receipts
    finally:db.close()
if __name__=='__main__':
    os.umask(0o077)
    folder,plan,registry=map(Path,sys.argv[1:])
    print(json.dumps(propose(folder,json.loads(plan.read_text()),json.loads(registry.read_text()),os.environ['EDU_ORG'],os.environ['EDU_TENANT'])))
