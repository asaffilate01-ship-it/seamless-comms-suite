"""Build private, per-institution review archives from the pinned source editions."""
import csv,hashlib,io,json,os,sys,uuid,zipfile
from pathlib import Path
from collections import Counter
def check(ok,msg):
    if not ok: raise ValueError(msg)
def digest(b): return hashlib.sha256(b).hexdigest()
def encode(d): return json.dumps(d,ensure_ascii=False,separators=(',',':')).encode()
def build(root,out,school):
    org=school.lower()
    pins=json.loads(Path(__file__).with_name('sources.json').read_text())
    data={}; rows=[]; sources={}
    def source(name):
        path=root/(name+'.zip')
        h=digest(path.read_bytes())
        check(h==pins[path.name],path.name)
        sources[path.name]=h
        return zipfile.ZipFile(path)
    def row(family,code,title,uid=None):
        k=family+'/'+code
        uid=uid or str(uuid.uuid5(uuid.NAMESPACE_URL,'urn:omniqora:review:'+org+'/'+k))
        r=dict(id=uid,family=family,code=code,title=title,assets=[],status='private-draft')
        rows.append(r)
        return r
    def add(r,kind,name,b):
        key=digest(b);data[key]=b
        r['assets'].append(dict(kind=kind,name=name,sha256=key,bytes=len(b)))
    def draft(r,b):
        d=json.loads(b)
        check(d['school']==school and d['code']==org+'-01','scope')
        r.update(language=d['language'],version=d['version'],lessons=len(d['classes']))
        add(r,'staff','draft.json',b)
    def split(r,b):
        w=zipfile.ZipFile(io.BytesIO(b))
        for fmt in ['scorm12','scorm2004','xapi','cmi5','qti']:
            k='private' if fmt=='qti' else 'learner'
            item=w.read(k+'/'+fmt+'.zip')
            check(zipfile.ZipFile(io.BytesIO(item)).testzip() is None,'invalid package')
            add(r,'assessment' if fmt=='qti' else 'player',fmt+'.zip',item)
    for family,name,prefix in [('Microsoft 4R1','Microsoft-Academy-4R1-Private','Private/'),('AAT R3','AAT-R3-Private',''),('UK R5','Omniqora-UK-R5-Private','R5/Staff/Packages/')]:
        if family=='UK R5' and org=='traindirekt':continue
        z=source(name)
        for m in json.loads(z.read(prefix+'catalogue.json')):
            if m['org']!=org:continue
            code=m.get('exam',m['version'])
            base=prefix+org+'/'+code+'/'
            if family=='UK R5':
                base=prefix+org+'-'+code
                d,bank,pack=base+'.json',base+'-bank.json',base+'.zip'
            else:d,bank,pack=base+'draft.json',base+'bank.json',base+'review.zip'
            b=z.read(d); r=row(family,code,json.loads(b)['title'],m['id'])
            draft(r,b);add(r,'assessment','bank.json',z.read(bank))
            if family=='Microsoft 4R1':
                for fmt in ['scorm12','scorm2004','cmi5','xapi','qti']:
                    path=(base if fmt=='qti' else 'LMS/'+school+'/'+code+'/')+fmt+'.zip'
                    add(r,'assessment' if fmt=='qti' else 'player',fmt+'.zip',z.read(path))
                if 'Practice/'+code+'.html' in z.namelist():add(r,'practice','practice.html',z.read('Practice/'+code+'.html'))
            else:split(r,z.read(pack))
            if family=='AAT R3':add(r,'staff','plan.json',z.read('plans/'+code+'.json'))
    z=source('AWS-Omniqora-R3');study=source('AWS-Study-R3')
    bank=json.loads(z.read('Bank.json'));labs=json.loads(z.read('Labs.json'))
    for n in sorted(z.namelist()):
        if n.startswith('drafts/'+org+'-'):
            m=json.loads(z.read(n));code=m['track']
            check(m['institution']==org and m['revision']==0,'AWS target')
            r=row('AWS R3',code,m['draft']['title'],m['id']);draft(r,encode(m['draft']))
            add(r,'assessment','bank.json',encode(bank[code]))
            add(r,'practical','labs.json',encode(labs[code]))
            add(r,'practice',code+'.html',study.read(code+'.html'))
    if org!='traindirekt':
        for code in ['FA','BT']:
            z=source(school+'-ACCA-'+code+('-Review' if code=='BT' else ''))
            r=row('ACCA',code,'ACCA '+code)
            for n in z.namelist():
                if n.startswith(('Student/','Tutor/','QA/')) and not n.endswith(('.cjs','/')):
                    kind='assessment' if any(t in n.lower() for t in ['key','answer','mark','solution','exam','mock','bank']) else {'Student':'study','Tutor':'staff','QA':'moderation'}[n.split('/')[0]]
                    add(r,kind,n,z.read(n))
    if org=='unipathway':
        z=source('UniPathway-IELTS-Omniqora-4.1')
        for code in ['Academic','General-Training']:
            r=row('IELTS 4.1',code,'IELTS '+code)
            draft(r,z.read(code+'/staff-draft.json'));split(r,z.read(code+'/LMS.zip'))
            add(r,'assessment','bank.json',z.read(code+'/bank.json'))
            add(r,'moderation','Item-review.csv',z.read(code+'/Item-review.csv'))
        z=source('Pakistan-Academy-Staff-R9')
        for t in csv.DictReader(io.StringIO(z.read('tutorial.csv').decode('utf-8-sig'))):
            code=t['id'].zfill(2)
            r=row('Pakistan R9',code,t['subject']+' · '+t['title'])
            add(r,'staff','tutorial.json',encode(t))
            split(r,z.read('packages/PK-unipathway-'+code+'.zip'))
    # Shared resources have no automatic course, lecturer or learner assignment.
    for name,family,dirs in [
        ('AAT-R3-Private','AAT R3',('Teaching/','Practice/','Lab/')),
        ('Microsoft-Academy-4R1-Private','Microsoft 4R1',('Lab/','Microsoft-Studio')),
        ('AWS-Study-R3','AWS R3',('AWS-',)),
        ('Omniqora-UK-R5-Private','UK R5',('R5/Student/','R5/Staff/')),
        ('Pakistan-Students-R9','Pakistan R9',('',)),
        ('Pakistan-Academy-Staff-R9','Pakistan R9',('',))]:
        if not any(r['family']==family for r in rows):continue
        z=source(name)
        for n in z.namelist():
            if not n.startswith(dirs) or not n.endswith(('.html','.pdf','.csv','.txt')):continue
            if name.startswith('Pakistan-Academy') and n in zipfile.ZipFile(root/'Pakistan-Students-R9.zip').namelist():continue
            kind='assessment' if any(k in n.lower() for k in ['exam','key','mock','mark','paper','solver','test']) else 'practical' if any(k in n.lower() for k in ['lab','practical','workshop']) else 'staff'
            r=next((r for r in rows if r['family']==family and r['code']=='_shared'),None) or row(family,'_shared',family+' · Shared resources')
            add(r,kind,name+'/'+n,z.read(n))
    check(len({r['id'] for r in rows})==len(rows),'duplicate identity')
    index=encode(dict(schema=1,institution=org,sources=sources,rows=rows))
    out.mkdir(mode=0o700,parents=True,exist_ok=True)
    with zipfile.ZipFile(out/(school+'.zip'),'w') as w:
        for n,b in [('index.json',index),*sorted(data.items())]:
            w.writestr(zipfile.ZipInfo(n),b,compress_type=zipfile.ZIP_DEFLATED)
    print(school,digest(index),Counter(r['family'] for r in rows),len(data))
if __name__=='__main__':
    os.umask(0o077)
    for school in ['SkillFinch','TrainDirekt','UniPathway']:build(Path(sys.argv[1]),Path(sys.argv[2]),school)
