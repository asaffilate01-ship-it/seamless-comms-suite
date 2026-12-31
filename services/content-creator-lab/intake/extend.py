"""Rebuild the additional author batches using only pinned sources and existing draft IDs."""
import csv,io,json,os,sys,zipfile
from pathlib import Path
from build import check,digest,encode

def batches(src,indices,out):
    pins=json.loads(Path(__file__).with_name('sources.json').read_text())
    def source(name):
        path=src/name
        check(digest(path.read_bytes())==pins[name],'source mismatch')
        return zipfile.ZipFile(path)
    def parse(z,path,token):
        return json.JSONDecoder().raw_decode(z.read(path).decode().split(token,1)[1].lstrip())[0]
    def slide(t,b,notes,support):
        return dict(title=t,body=b,notes=notes,support=support)
    out.mkdir(exist_ok=True,mode=0o700)
    for school in ('SkillFinch','UniPathway'):
        org=school.lower()
        from receive import PINS
        ix=(indices/org/'index.json').read_bytes()
        check(digest(ix)==PINS[org],'index mismatch')
        ids={(x['family'],x['code']):x['id'] for x in json.loads(ix)['rows']}
        requests=[]
        def add(family,code,title,level,minutes,lessons,sourcefile):
            version=family+'-'+code+'-private-1'
            draft=dict(title=title,school=school,board='Independent preparation · specification review required',code=org+'-01',
                version=version,source=sourcefile,rights='Private academic review only. Verify rights before release.',
                language='English',support='Review terminology with the assigned lecturer.',level=level,
                delivery='Classroom, online or hybrid',weeks=len(lessons),frequency=1,minutes=minutes,
                count=len(lessons[0]['slides']),outcomes=[x['title'] for x in lessons],
                classes=[dict(ids=[i],focus=x['title'],content=x) for i,x in enumerate(lessons)])
            requests.append(dict(institution=org,action='save',data=dict(id=ids[family,code],revision=0,draft=draft)))
        for paper in ('BT','FA'):
            bt=paper=='BT'
            name=school+'-ACCA-'+paper+('-Review' if bt else '')+'.zip'
            z=source(name)
            if bt:
                rows=parse(z,'Tutor/BT-Tutor-4.html','const [T,L,P,M,A]=')[1]
            else:
                rows=parse(z,'Tutor/'+school+'-FA-Tutor-Studio.html','const [L,Q,C,W,F,S,Cards,Deck,P]=')[0]
            lessons=[]
            for x in rows:
                topic=x[0]+' · '+x[1]
                if bt:
                    task=x[5]+' '+x[6]
                    notes=x[8]
                    slides=[slide(label,body,notes,topic) for label,body in [
                        ('Opening case',x[5]),('Decision',x[6]),('Worked example',x[9]),
                        ('Discussion',x[10][6]),('Application',x[10][8])]]
                    fields=dict(explanation='\n'.join(x[2:5]),workedExample=x[9],activity=task,lab=x[10][8],
                        misconception=notes,quiz=x[10][6],answer=x[10][7],homework=task,markScheme=x[7],
                        rubric=x[10][5],revision=x[10][0],narration=x[10][1])
                else:
                    task=x[7]+' Find both amounts. '+x[8]+' and '+x[10]+'.'
                    slides=[slide(label,body,x[14],topic) for label,body in [
                        ('Decision',x[13]),('Case',x[3]),('Method',x[4] if len(x[4])<=400 else x[6]),
                        ('Worked example',x[5]),('Practice',x[7]),('Review',x[15])]]
                    fields=dict(explanation=x[3]+'\n'+x[4],workedExample=x[5],activity=x[13],lab=task,
                        misconception=x[14],quiz=x[15],answer=x[16],homework=task,
                        markScheme=f'{x[8]} = {x[9]}. {x[10]} = {x[11]}. '+x[12],
                        rubric=x[12],revision=x[6],narration=x[14])
                lessons.append(dict(title=topic,slides=slides,reading='Student textbook · '+topic,**fields))
            add('ACCA',paper,'ACCA · '+('Business and Technology' if bt else 'Financial Accounting'),'Applied Knowledge',90,lessons,name)
        if org=='unipathway':
            name='Pakistan-Academy-Staff-R9.zip';z=source(name)
            def records(part):return csv.DictReader(io.StringIO(z.read(part+'.csv').decode('utf-8-sig')))
            stages={}
            for row in records('slides'):stages.setdefault(row['tutorial_id'],[]).append(row)
            for x in records('tutorial'):
                n=x['id'];items=stages[n]
                check(len(items)==6 and items[4]['body']==x['question'],'slide mismatch')
                topic=x['subject']+' · '+x['title']
                slides=[slide(r['stage'],r['body'],x['teacher_note'],r['start_minute']+'–'+r['end_minute']+' min · '+x['title']) for r in items]
                lesson=dict(title=x['title'],explanation=x['explanation'],workedExample=x['model'],activity=x['activity'],
                    lab=items[3]['body'],misconception='Check for this distractor: '+x['distractor'],quiz=x['question'],
                    answer=x['correct'],homework=x['assignment'],markScheme=x['feedback'],rubric=x['teacher_note'],
                    revision=items[0]['body'],narration=x['teacher_note'],reading=x['explanation'],slides=slides)
                add('Pakistan R9',n.zfill(2),topic,'Proposed year '+x['proposed_year'],int(items[-1]['end_minute']),[lesson],name)
        check(len(requests)==(304 if org=='unipathway' else 2),'incomplete')
        b=encode(requests)
        (out/(org+'-extension.json')).write_bytes(b)
        print(org,digest(b),len(b))
if __name__=='__main__':
    os.umask(0o077)
    batches(*map(Path,sys.argv[1:]))
