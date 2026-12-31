"""Offline evidence runner. No API calls, remote ref resolution, install or deployment."""
import argparse, datetime, hashlib, json, os, platform, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from fixtures import PINS,prepare
BASE=Path(__file__).resolve().parent
from profiles import TARGETS, configure, get_pin, profile_digest, DEFAULT_OUT
LAB='services/content-creator-lab/'
def digest(b):return hashlib.sha256(b).hexdigest()
def blob(b):return hashlib.sha1(b'blob %d\0'%len(b)+b).hexdigest()
def utc():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def require(ok,reason):
    if not ok:raise ValueError(reason)
def safe(name):
    require(re.fullmatch(r'[A-Za-z0-9_./-]+',name) and not any(x in ('','.','..','.git') for x in name.lower().split('/')),'unsafe path')
    return name
def clean(home):
    e={k:os.environ[k] for k in ('PATH','SystemRoot','WINDIR','PATHEXT','COMSPEC') if k in os.environ}
    return dict(e,HOME=str(home),USERPROFILE=str(home),TEMP=str(home),TMPDIR=str(home),TMP=str(home),
                CI='true',TZ='UTC',NO_COLOR='1',GIT_TERMINAL_PROMPT='0',GIT_NO_LAZY_FETCH='1',
                GIT_NO_REPLACE_OBJECTS='1',GIT_CONFIG_NOSYSTEM='1',GIT_CONFIG_GLOBAL=os.devnull,
                npm_config_offline='true',npm_config_audit='false',npm_config_fund='false',
                VITE_SUPABASE_URL='https://local-ci.invalid',VITE_SUPABASE_PUBLISHABLE_KEY='synthetic-ci-only')
def git(src,env,*args,data=None):
    return subprocess.run(['git','--no-replace-objects','-C',src,*args],env=env,input=data,
                          capture_output=True,check=True,timeout=120).stdout
def manifest(src,env,target,sha,pin):
    require(re.fullmatch('[0-9a-f]{40}',sha),'use a full commit SHA')
    require(git(src,env,'rev-parse','--verify',sha+'^{commit}').decode().strip()==sha,'commit mismatch')
    paths={}
    for row in git(src,env,'ls-tree','-rz',sha).split(b'\0'):
        if not row:continue
        meta,path=row.split(b'\t',1)
        mode,kind,h=meta.split()
        if mode in (b'100644',b'100755'):paths[path.decode()]=h.decode()
    keys=set(pin['blobs'])
    dirs=set()
    if target.startswith('up-'):
        keys.update(x for x in paths if x.startswith('src/') and re.search(r'\.[jt]sx?$',x) and
                    (not re.search(r'\.(test|spec)\.',x) or x.startswith('src/pages/')))
        dirs.update('/'.join(x.split('/')[:3]) for x in paths if x.startswith('supabase/functions/'))
    if target.startswith('sf-'):
        if any(x.startswith('public/') for x in paths):dirs.add('public')
        if any(x.startswith('public/assessment-drafts/') for x in paths):dirs.add('public/assessment-drafts')
        keys.update(x for x in paths if x.startswith('docs/assessment-drafts/governance-workforce/') and x.endswith('.json'))
    require(keys<=paths.keys(),'required source missing or changed layout')
    return {'blobs':{safe(x):paths[x] for x in sorted(keys)},'directories':sorted(dirs)}
def export(src,out,env,pin,snapshot):
    import io
    items=pin['blobs']
    if not snapshot:
        buf=io.BytesIO(git(src,env,'cat-file','--batch',data=''.join(h+'\n' for h in items.values()).encode()))
    for path,h in items.items():
        dst=out/safe(path)
        if snapshot:content=(src/path).read_bytes()
        else:
            actual,kind,length=buf.readline().split()
            require(actual.decode()==h and kind==b'blob','wrong git object')
            content=buf.read(int(length))
            require(buf.read(1)==b'\n','truncated Git data')
        require(blob(content)==h,'blob mismatch')
        dst.parent.mkdir(parents=True,exist_ok=True)
        dst.write_bytes(content)
    for d in pin['directories']:(out/safe(d)).mkdir(parents=True,exist_ok=True)
    (out/'docs').mkdir(exist_ok=True)
def classify(rc,log):
    if rc==0:return 'passed'
    if re.search(r'(?:Unlisted UniPathway client keys|Unreviewed activation switches): VITE_',log):return 'application'
    if re.search(r'ERR_ASSERTION|AssertionError|SyntaxError|Manifest/lock mismatch|Lockfile preflight:|Unresolved role home|error TS\d{4}',log):return 'application'
    if re.search(r'ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|ENOENT|EACCES|ENOSPC|ENOTFOUND|ENETUNREACH|EAI_AGAIN|ENOTCACHED|EADDRINUSE|ERR_NETWORK_ACCESS_DENIED|browserType.launch',log):return 'infrastructure'
    return 'unresolved'
def run_job(item,cmd,cwd,env,limit,private=None):
    start=time.monotonic()
    item.update(command=[('<private>' if private and str(private)==str(x) else str(x)) for x in cmd],started=utc())
    try:
        p=subprocess.run(cmd,cwd=cwd,env=env,capture_output=True,timeout=limit,stdin=subprocess.DEVNULL)
        raw=p.stdout+b'\n'+p.stderr
        log=raw.decode(errors='replace')
        item.update(exit=p.returncode,status=classify(p.returncode,log),output_sha256=digest(raw))
        if '--test' in cmd:
            for key,n in re.findall(r'^[ℹ#] (tests|pass|fail|skipped|cancelled|todo) (\d+)\s*$',log,re.M):item[key]=int(n)
            if p.returncode==0 and (not item.get('pass') or any(item.get(k) for k in ('fail','skipped','cancelled','todo'))):
                item.update(status='incomplete',reason='missing, skipped or empty tests')
        if item['status']=='passed':
            for line in log.splitlines():
                if line.startswith('COUNTS '):item['counts']=json.loads(line[7:])
                if re.fullmatch(r'BROWSER [0-9.]+',line):item['browser']=line[8:]
            if 'course.mjs' in cmd and not item.get('counts'):item.update(status='incomplete',reason='no fixture totals')
            if LAB+'microsoft/test.mjs' in cmd or LAB+'aat/test.mjs' in cmd:
                n=log.count('simulated identity, save, scope, durable staging and acknowledgement passed')
                item['simulated_receipts']=n
                if n!=(204 if LAB+'microsoft/test.mjs' in cmd else 3):item['status']='incomplete'
        else:
            item['signals']=sorted(set(re.findall(r'\b(?:ERR_[A-Z_]+|ENOTCACHED|ENOENT|EACCES|ENOSPC|SyntaxError|AssertionError|TS\d{4})\b',log)))[:10]
            item['locations']=sorted(set(re.findall(r'(?:scripts|services|integrations|src|supabase)/[a-zA-Z0-9./_-]+\.[cm]?[jt]sx?:\d+',log)))[:6]
    except subprocess.TimeoutExpired:item.update(status='infrastructure',reason='timeout',timeout_seconds=limit)
    except OSError as e:item.update(status='infrastructure',reason=type(e).__name__)
    item['seconds']=round(time.monotonic()-start,3)
    return item

def plan(k,args,report,out,env,mods,fixtures):
    group=k.split('-')[0]
    brand=TARGETS[k]['platforms'][0]
    def step(name,*cmd,needs=(),fixture=None,version=None):
        row={'name':name}
        report['checks'].append(row)
        if version:row['workflow_node']=version
        absent=[x for x in needs if x not in mods]
        if absent:row.update(status='infrastructure',reason='missing local tools: '+', '.join(absent));return
        if fixture and fixture not in fixtures:row.update(status='infrastructure',reason='missing or changed archive',archive=fixture);return
        d=fixtures.get(fixture)
        if d:row.update(archive=fixture,archive_sha256=PINS[fixture])
        cmd=[str(d) if x=='PACK' else x for x in cmd]
        run_job(row,['node',*cmd],out,env,args.timeout,d)
        if args.chrome and name=='aat-chromium':
            row['command'][-1]='<local-browser>'

        if name in ('dashboards','wiring') and row['status']=='passed':
            f=out/'docs'/('UNIPATHWAY_DASHBOARD_INVENTORY.md' if name=='dashboards' else 'UNIPATHWAY_FUNCTION_WIRING.md')
            if not f.exists():row['status']='incomplete';return
            row['inventory_sha256']=digest(f.read_bytes())
            lines=f.read_text(encoding='utf8').splitlines()
            row['summary']=[line for line in lines if line.startswith(('Inspected ','Function directories:','Literal references without')) and re.fullmatch(r'[A-Za-z0-9 :;.,-]{1,240}',line)]
            row['review_sites']=re.findall(r'^\| (src/[\w./-]+)(?: \| |:)(\d+)',f.read_text(encoding='utf8'),re.M)
    def test(name,*files,**kw):step(name,'--test','--test-reporter=tap',*files,**kw)
    if group!='oq':
        for suite in ['link','desk']:
            test(suite,'services/education-link/'+suite+'.test.mjs')
        if args.tools:test('native-store','services/education-link/native.test.mjs',needs=['@electric-sql/pglite'])
        if group in ('sf','up','td','stemcoach','quantminster'):
            files=['scripts/tests/learning-formative-receipt.node.test.mjs']
            if group=='td':files.append('scripts/tests/berichtsheft.node.test.mjs')
            test('learning-receipt',*files,version=22)
        if group in ('sf','up','td'):test('vmlab','integrations/vmlab-contract/session-receipt.test.mjs',version=22)
    if group=='sf':
        test('classroom','scripts/demo-model.test.mjs','scripts/live-classroom-contract.test.mjs',version=24)
        test('training',*['scripts/training-'+x+'.test.mjs' for x in ('publish','operations','schedule')])
        for f in ['verify-release','check-codeql-results','governance-workforce-assessment-drafts']:
            test(f+'-tests','scripts/'+f+'.test.mjs')
    if group=='up':
        test('moneybridge','integrations/moneybridge-connect/contract.test.mjs',version=22)
        step('lockfile','scripts/ci/verify-root-lockfile.mjs',version=24)
        test('lock-regression','scripts/ci/verify-root-lockfile.test.mjs',version=24)
        step('activation','scripts/audit-activation-switches.mjs','--strict',version=24)
        test('workers','scripts/tests/worker-operations.test.mjs','scripts/tests/franchise-vault-scanner.test.mjs')
        test('teams','scripts/tests/teams-attendance.test.mjs')
        test('obs','scripts/tests/obs-recording-intake.test.mjs')
        test('native-retries','scripts/ci/retry-native-downloads.test.mjs')
        if args.tools:
            step('wiring','scripts/audit-function-wiring.mjs',needs=['typescript'],version=22)
            step('dashboards','scripts/audit-dashboards.mjs',needs=['typescript'],version=22)
            step('design-advisory','node_modules/impeccable/'+mods.get('impeccable',{}).get('bin','cli.js'),'detect','--github','src/',needs=['impeccable'],version=22)
    if group=='oq':
        test('kalethon','adapters/kalethon/client.test.mjs')
        test('ten-platform-federation',LAB+'portability/federation.test.mjs')
        if args.tools:test('standards',LAB+'portability/portable.test.mjs',LAB+'portability/standards.test.mjs',needs=['jszip'])
    if args.tools and group in ('sf','td','up'):
        f=TARGETS[k]['changed'][-1]
        if k.endswith('-aat'):
            step('inspector-types','node_modules/typescript/bin/tsc','--noEmit','--strict','--target','es2022','--module','esnext','--skipLibCheck',f,needs=['typescript'])
        else:
            code="const ts=require('typescript'),fs=require('node:fs'),f=process.argv[1];const r=ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});for(const d of r.diagnostics){if(d.category===1){console.error('error TS'+d.code);process.exitCode=1}}"
            step('review-component-syntax','-e',code,f,needs=['typescript'])
    if not args.packs or '-' not in k:return
    source=TARGETS[k]['changed'][-1]
    if k.endswith('-aat'):
        archive='AAT-R3-Private.zip'
        if group=='oq':
            step('aat-intake',LAB+'aat/test.mjs','PACK',fixture=archive,needs=['jszip'])
            step('aat-rebuild','course.mjs','central',brand,'none','PACK','0',fixture=archive,needs=['jszip'])
        else:
            step('aat-chromium' if args.chrome else 'aat-dom','course.mjs','aat',brand,source,'PACK','0',
                 *([str(args.chrome)] if args.chrome else []),fixture=archive,needs=['jszip','playwright' if args.chrome else 'jsdom'])
    else:
        for edition in ['3','4']:
            archive='Microsoft-Academy-'+edition+'.zip'
            if group=='oq':step('MS'+edition+'-intake',LAB+'microsoft/test.mjs','PACK',fixture=archive,needs=['jszip'])
            else:step('MS'+edition+'-intake','course.mjs','ms',brand,source,'PACK',edition,fixture=archive)
def verdict(checks):
    if any(x['status']=='application' for x in checks):return 1
    if not checks or any(x['status']!='passed' for x in checks):return 2
    return 0
def tool_versions(path):
    versions={}
    if not path:return versions
    for name,ver in [('typescript','5.8.3'),('jszip','3.10.1'),('playwright',None),('jsdom',None),('@electric-sql/pglite',None),('impeccable','4.8.0')]:
        f=path/name/'package.json'
        if not f.is_file():continue
        pkg=json.loads(f.read_text(encoding='utf8'))
        if pkg['name']!=name or (ver and pkg['version']!=ver):continue
        versions[name]={'version':pkg['version']}
        if name=='impeccable':
            b=pkg.get('bin')
            versions[name]['bin']=safe((b if isinstance(b,str) else b[name]).removeprefix('./'))
    return versions
def trial(k,a,dest,fixtures):
    t=TARGETS[k]
    sha=a.commit or t['commit']
    rep=dict(target=k,repo=t['repo'],platforms=t['platforms'],commit=sha,started=utc(),
             pr=None if a.commit else t['pr'],source='verified file subset' if a.snapshots else 'local Git objects',
             host=platform.system()+' '+platform.machine(),python=platform.python_version(),
             profile={'tools':bool(a.tools),'courses':bool(a.packs)},checks=[])
    try:
        with tempfile.TemporaryDirectory(prefix='eci-') as td:
            root=Path(td)
            out=root/'src';out.mkdir()
            home=root/'home';home.mkdir()
            env=clean(home)
            rep['node']=subprocess.check_output(['node','-v'],env=env,cwd=root,timeout=10).decode().strip()
            require(rep['node'].startswith('v24.'),'requires Node 24')
            pin=get_pin(k)
            if a.snapshots:src=a.snapshots/k
            else:
                src=a.repo or a.root/t['repo'].split('/')[-1]
                current=manifest(src,env,k,sha,pin)
                if not a.commit:require(pin==current,'pinned tree mismatch')
                pin=current
            export(src,out,env,pin,a.snapshots)
            rep.update(blobs=len(pin['blobs']),inputs_sha256=digest(json.dumps(pin,sort_keys=True).encode()),
                       workflows={x:h for x,h in pin['blobs'].items() if x.startswith('.github/workflows/')})
            if a.commit:(dest/(k+'-inputs.json')).write_text(json.dumps(pin,indent=2))
            shutil.copyfile(BASE/'course.mjs',out/'course.mjs')
            mods=tool_versions(a.tools)
            rep['local_modules']=mods
            if a.tools:
                require(a.tools.is_dir() and a.tools.name=='node_modules','--tools must point at node_modules')
                if os.name=='nt':
                    shutil.copytree(a.tools,out/'node_modules')
                else:(out/'node_modules').symlink_to(a.tools,target_is_directory=True)
            plan(k,a,rep,out,env,mods,fixtures)
    except (ValueError,OSError,KeyError,subprocess.SubprocessError) as exc:
        reason=str(exc) if type(exc)==ValueError and str(exc) in ('requires Node 24','blob mismatch','pinned tree mismatch','required source missing or changed layout') else type(exc).__name__
        rep['checks'].append(dict(name='runner prerequisites or source verification',status='infrastructure',reason=reason))
    rep['finished']=utc()
    rep['exit']=verdict(rep['checks'])
    (dest/(k+'.json')).write_text(json.dumps(rep,indent=2)+'\n',encoding='utf8')
    print(k,sha[:12],rep['exit'],[(x['name'],x['status']) for x in rep['checks'] if x['status']!='passed'],flush=True)
    return rep

def main():
    args=configure()
    p=argparse.ArgumentParser(description=__doc__,parents=[args])
    p.add_argument('target',choices=['all',*TARGETS])
    p.add_argument('--root',type=Path,default=Path.cwd(),help='directory containing repository folders')
    p.add_argument('--repo',type=Path,help='one local clone')
    p.add_argument('--snapshots',type=Path,help='read exact locked files from TARGET subfolders')
    p.add_argument('--commit',help='explicit full SHA for one reviewed new commit')
    p.add_argument('--reviewed',action='store_true',help='confirm new code was reviewed for offline use')
    p.add_argument('--tools',type=Path,help='dedicated offline node_modules')
    p.add_argument('--packs',type=Path,help='private folder containing pinned ZIP files')
    p.add_argument('--chrome',type=Path,help='Chrome/Edge executable for AAT instead of jsdom')
    p.add_argument('--timeout',type=int,default=300)
    p.add_argument('--jobs',type=int,choices=[1,2,3,4],default=1)
    p.add_argument('--out',type=Path,default=DEFAULT_OUT)
    a=p.parse_args()
    if (a.target=='all' or a.packs) and not a.portfolio:
        p.error('the full matrix and private course checks require --portfolio PATH to the original kit ZIP')
    if a.target=='all' and (a.commit or a.repo):p.error('select one target for --commit or --repo')
    if a.snapshots and (a.repo or a.commit):p.error('snapshot mode requires the packaged pins')
    if a.commit and (not a.reviewed or not re.fullmatch('[0-9a-f]{40}',a.commit)):p.error('new code requires --reviewed and a full SHA')
    if a.packs and not a.tools:p.error('--packs requires --tools')
    if a.timeout<1:p.error('timeout must be positive')
    if a.chrome and not (a.tools and a.packs):p.error('--chrome requires --tools and --packs')
    for key in ('tools','chrome','packs','root','repo','snapshots','out'):
        if getattr(a,key):setattr(a,key,getattr(a,key).resolve())
    targets=list(TARGETS) if a.target=='all' else [a.target]
    a.out.mkdir(parents=True,exist_ok=True)
    dest=Path(tempfile.mkdtemp(prefix=time.strftime('%Y%m%d-%H%M%S-'),dir=a.out))
    with tempfile.TemporaryDirectory(prefix='eci-pack-') as folder:
        archive_dirs={}
        if a.packs:
            for i,name in enumerate(PINS):
                if not any(k.endswith('-aat' if i==0 else '-ms') for k in targets):continue
                try:prepare(a.packs/name,Path(folder)/str(i))
                except (ValueError,OSError):continue
                archive_dirs[name]=Path(folder)/str(i)
        with ThreadPoolExecutor(max_workers=a.jobs) as pool:
            rows=list(pool.map(lambda k:trial(k,a,dest,archive_dirs),targets))
    checks=[c for row in rows for c in row['checks']]
    summary=dict(local_only=True,full_workflows=False,profile_digest=profile_digest(),runner={n:digest((BASE/n).read_bytes()) for n in
        ('runner.py','course.mjs','fixtures.py','profiles.py','targets.json')},targets=targets,
        totals={s:sum(c['status']==s for c in checks) for s in ['passed','application','infrastructure','unresolved','incomplete']},
        tests_passed=sum(c.get('pass',0) for c in checks),exit=verdict(checks))
    (dest/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
    (dest/'SHA256SUMS').write_text(''.join(digest(f.read_bytes())+'  '+f.name+'\n' for f in sorted(dest.glob('*.json'))))
    print(summary['totals'],dest)
    return summary['exit']
if __name__=='__main__':sys.exit(main())
