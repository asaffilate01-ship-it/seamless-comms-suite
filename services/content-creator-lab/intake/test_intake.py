import json,sqlite3,sys,tempfile,uuid,zipfile
from pathlib import Path
from allocate import propose
from receive import receive,PINS
def reject(fn):
    try:fn()
    except ValueError:return
    raise AssertionError('expected refusal')
def run(archive):
    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)/'stage'
        org=archive.stem.lower()
        centre=str(uuid.uuid4())
        def take(file=archive,o=org,t=centre):return receive(file,folder,o,t)
        reject(lambda:take(o=next(v for v in PINS if v!=org)))
        corrupt=Path(tmp)/'bad.zip'
        with zipfile.ZipFile(archive) as src,zipfile.ZipFile(corrupt,'w') as dest:
            for name in src.namelist():
                b=src.read(name)
                dest.writestr(name,b if name!=src.namelist()[-1] else bytes(len(b)))
        reject(lambda:take(corrupt))
        db=sqlite3.connect(folder/'private.sqlite')
        assert db.execute('select count(*) from objects').fetchone()==(0,)
        assert take()['inserted']>0 and take()['inserted']==0
        reject(lambda:take(t=str(uuid.uuid4())))
        mapping=dict(course='c',module='m',teacher='t',cohort='h')
        registry=dict(institution=org,centre=centre,eligible=[mapping])
        draft=db.execute('select id from drafts order by rowid limit 1').fetchone()[0]
        item=dict(id=draft,**mapping)
        registry["eligible"]=[item]
        plan=dict(institution=org,centre=centre,pin=PINS[org],status='proposal',proposals=[item,dict(item,teacher='unassigned')])
        apply=lambda:propose(folder,plan,registry,org,centre)
        reject(apply)
        assert db.execute('select count(*) from proposals').fetchone()==(0,)
        plan['proposals'].pop()
        assert apply()==apply()
        assert db.execute('select count(*) from proposals').fetchone()==(1,)
        assert not db.execute("select 1 from drafts where state!='private'").fetchone()
        db.close()
        print(org,'passed')
if __name__=='__main__':
    for path in sys.argv[1:]:run(Path(path))
