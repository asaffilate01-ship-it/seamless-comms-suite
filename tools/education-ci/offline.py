"""Offline npm cache probe and optional isolated app build for the three npm LMS repositories."""
import argparse,json,os,shutil,subprocess,sys,tempfile,re
from pathlib import Path
from profiles import configure, get_pin, DEFAULT_OUT
from runner import BASE,TARGETS,git,export,manifest,clean,run_job,require,digest,utc,verdict
STEPS={
 'sf':[['npm','run','typecheck'],['npm','test'],['npm','run','build']],
 'up':[['node','node_modules/typescript/bin/tsc','--noEmit','-p','tsconfig.app.json'],['npm','run','lint'],['npm','run','test'],['npm','run','build']],
 'td':[['node','node_modules/typescript/bin/tsc','--noEmit','-p','tsconfig.app.json'],['npm','test'],['npm','run','test:campus'],['node','scripts/test-creator-intake.mjs'],['npm','run','build']]
}
def main():
 p=argparse.ArgumentParser(description=__doc__,parents=[configure(required=True)])
 p.add_argument('target',choices=[k for k in TARGETS if k.split('-')[0] in STEPS])
 g=p.add_mutually_exclusive_group(required=True)
 g.add_argument('--repo',type=Path);g.add_argument('--snapshots',type=Path)
 p.add_argument('--cache',type=Path,required=True,help='npm cache root, containing only trusted _cacache content')
 p.add_argument('--app',action='store_true',help='execute in an existing local, offline Podman image')
 p.add_argument('--image',default='localhost/education-node:24')
 p.add_argument('--out',type=Path,default=DEFAULT_OUT)
 a=p.parse_args()
 if a.app and not a.repo:p.error('--app requires local Git objects')
 if not re.fullmatch('[A-Za-z0-9_./:@-]+',a.image) or a.image.startswith('-'):p.error('invalid image')
 key=a.target;t=TARGETS[key];cache=a.cache.resolve()/'_cacache'
 a.out.mkdir(parents=True,exist_ok=True)
 dest=Path(tempfile.mkdtemp(prefix=key+'-',dir=a.out))
 rows=[]
 result=dict(repo=t['repo'],commit=t['commit'],started=utc(),checks=rows,mode='app' if a.app else 'cache-only',script_sha256=digest(Path(__file__).read_bytes()),runner_sha256=digest((BASE/'runner.py').read_bytes()))
 with tempfile.TemporaryDirectory(prefix='eci-npm-') as tmp:
  root=Path(tmp);work=root/'work';work.mkdir();home=root/'home';home.mkdir()
  env=clean(home)
  try:
   pin=get_pin(key)
   src=a.repo or a.snapshots/key
   if a.repo:require(manifest(src,env,key,t['commit'],pin)==pin,'pin mismatch')
   files={x:pin['blobs'][x] for x in ['package.json','package-lock.json']}
   result['git_blobs']=dict(files)
   ci=['ci','--offline','--ignore-scripts','--no-audit','--no-fund','--fetch-retries=0']
   if not a.app:
    export(src,work,env,dict(blobs=files,directories=[]),a.snapshots)
    if cache.is_dir():shutil.copytree(cache,home/'.npm'/'_cacache')
    env['npm_config_cache']=str(home/'.npm')
    npm=shutil.which('npm.cmd' if os.name=='nt' else 'npm')
    require(npm,'npm unavailable')
    result['npm']=subprocess.check_output([npm,'--version'],env=env,cwd=work,stderr=subprocess.DEVNULL,timeout=15).decode().strip()
    row=run_job({'name':'offline-install'},[npm,*ci],work,env,180)
    row['command'][0]='npm';rows.append(row)
   else:
    # Local, rootless, preloaded engine only. Never pull an image or provide an auth file.
    require(shutil.which('podman') and cache.is_dir(),'missing local Podman or cache')
    require(not any(',' in str(x) for x in (cache,work)),'mount path contains comma')
    require(not os.environ.get('CONTAINER_HOST'),'remote engine refused')
    info=subprocess.check_output(['podman','image','inspect','--format','{{.Id}}',a.image],timeout=20,stderr=subprocess.DEVNULL).decode().strip()
    require(re.fullmatch(r'(?:sha256:)?[a-f0-9]{64}',info),'invalid image id')
    result['image_id']=info
    tree=git(src,env,'ls-tree','-rz',t['commit']).split(b'\0')
    for entry in filter(None,tree):
     meta,name=entry.split(b'\t',1);mode,kind,h=meta.split()
     path=name.decode()
     if mode not in (b'100644',b'100755') or any(f.startswith('.env') or f in ('.npmrc','.git','.netrc','node_modules') for f in path.split('/')):continue
     if re.fullmatch(r'[A-Za-z0-9_./-]+',path):files[path]=h.decode()
     else:
      # Git paths may contain spaces, parentheses or route brackets.
      require(not any(x in ('','.','..') for x in path.split('/')) and not re.search(r'[\\:\x00-\x1f]',path),'unsupported Git path')
      f=work/path;f.parent.mkdir(parents=True,exist_ok=True)
      f.write_bytes(git(src,env,'cat-file','blob',h.decode()))
    for start in range(0,len(files),100):
     export(src,work,env,dict(blobs=dict(list(files.items())[start:start+100]),directories=[]),False)
    cli=['podman','run','--rm','--pull=never','--network=none','--cap-drop=all','--security-opt=no-new-privileges','--read-only','--tmpfs=/tmp:rw,exec,size=1g','--pids-limit=256','--userns=keep-id',
         '--volume',str(work)+':/work:rw','--volume',str(cache)+':/cache/_cacache:ro','--workdir=/work',
         '--env=HOME=/tmp','--env=CI=true','--env=npm_config_offline=true','--env=npm_config_ignore_scripts=true',
         '--env=npm_config_cache=/cache','--env=npm_config_logs_dir=/tmp','--env=VITE_SUPABASE_URL=https://ci.invalid','--env=VITE_SUPABASE_PUBLISHABLE_KEY=synthetic-only',
         '--entrypoint=node',info]
    for seq,step in enumerate([['node','-e','if(process.versions.node.split(".")[0] !== "24")process.exit(2)'],['npm',*ci],*STEPS[key.split('-')[0]]]):
     if seq>0 and any(x['status']!='passed' for x in rows[:2]):
      rows.append(dict(name=' '.join(step[:3]),status='incomplete',reason='prerequisite failed'));continue
     if step[0]=='npm':cmd=cli[:-2]+['--entrypoint=npm',info,*step[1:]]
     else:cmd=cli+step[1:]
     # Podman runs locally under the operator's home. No host environment is passed into the container.
     engine={x:os.environ[x] for x in ('PATH','HOME','XDG_RUNTIME_DIR','USER','LANG') if x in os.environ}
     row=run_job({'name':' '.join(step[:3])},cmd,root,engine,900)
     row['command']=step
     if row.get('exit') in (125,126,127):row['status']='infrastructure'
     rows.append(row)
  except (ValueError,OSError,subprocess.SubprocessError) as e:
   rows.append(dict(name='environment',status='infrastructure',reason=type(e).__name__))
 result.update(finished=utc(),exit=verdict(rows))
 (dest/'offline.json').write_text(json.dumps(result,indent=2)+'\n')
 print(key,result['exit'],dest)
 return result['exit']
if __name__=='__main__':sys.exit(main())
