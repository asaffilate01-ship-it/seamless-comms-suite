import unittest,tempfile,subprocess,os,json,hashlib
from pathlib import Path
import runner as r
from fixtures import prepare,PINS
class GuardTests(unittest.TestCase):
 def setUp(self):
  temp=tempfile.TemporaryDirectory()
  self.addCleanup(temp.cleanup)
  self.p=Path(temp.name)
  self.env=r.clean(self.p)
 def test_paths(self):
  for name in ['.git/config','a/../../b','/absolute','a\\b','C:/tmp','a/.GIT/config']:
   with self.assertRaises(ValueError):r.safe(name)
 def test_missing_empty_and_skipped(self):
  self.assertEqual(r.verdict([]),2)
  for code in ['infrastructure','unresolved','incomplete']:self.assertEqual(r.verdict([dict(status=code)]),2)
  self.assertEqual(r.verdict([dict(status='passed'),dict(status='application')]),1)
  self.assertEqual(r.verdict([dict(status='passed')]),0)
 def test_application_vs_setup(self):
  self.assertEqual(r.classify(1,'npm error code ENOTCACHED'),'infrastructure')
  self.assertEqual(r.classify(1,'ERR_ASSERTION then ENOTCACHED'),'application')
  self.assertEqual(r.classify(1,'unexplained'),'unresolved')
  self.assertEqual(r.classify(0,'old failure'),'passed')
 def test_no_host_credentials(self):
  import unittest.mock
  with unittest.mock.patch.dict(os.environ,{'GITHUB_TOKEN':'do-not-pass','NODE_OPTIONS':'--bad','DATABASE_URL':'remote','SUPABASE_SERVICE_ROLE_KEY':'private'}):
   self.assertFalse({'GITHUB_TOKEN','NODE_OPTIONS','DATABASE_URL','SUPABASE_SERVICE_ROLE_KEY'}&r.clean(self.p).keys())
 def test_missing_executable(self):
  self.assertEqual(r.run_job({},['no-local-executable-000'],self.p,self.env,1)['status'],'infrastructure')
 def test_timeout(self):
  self.assertEqual(r.run_job({},['node','-e','setTimeout(()=>{},3000)'],self.p,self.env,0.15)['reason'],'timeout')
 def test_failed_test_no_raw_output(self):
  (self.p/'bad.mjs').write_text("import test from 'node:test';import assert from 'node:assert';test('redacted',()=>assert.fail('sensitive-fixture'))")
  row=r.run_job({},['node','--test','--test-reporter=tap','bad.mjs'],self.p,self.env,15)
  self.assertEqual(row['status'],'application')
  self.assertNotIn('sensitive-fixture',json.dumps(row))
 def test_no_empty_pass(self):
  (self.p/'skip.mjs').write_text("import test from 'node:test';test.skip('skip',()=>{})")
  row=r.run_job({},['node','--test','--test-reporter=tap','skip.mjs'],self.p,self.env,15)
  self.assertEqual(row['status'],'incomplete')
 def test_wrong_pack(self):
  from unittest.mock import patch
  f=self.p/'test.zip';f.write_bytes(b'wrong')
  with patch.dict(PINS,{f.name:'0'*64}):
   with self.assertRaises(ValueError):prepare(f,self.p/'unused')
 def test_tampered_blob(self):
  (self.p/'index').write_bytes(b'changed')
  with self.assertRaises(ValueError):r.export(self.p,self.p/'out',self.env,{'blobs':{'index':r.blob(b'original')},'directories':[]},True)
 def test_git_is_read_only_and_commit_specific(self):
  git=lambda *args:r.git(self.p,self.env,*args)
  git('init','-q')
  f=self.p/'example.mjs';f.write_bytes(b'const n=1')
  git('add','example.mjs')
  git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','fixture')
  sha=git('rev-parse','HEAD').decode().strip()
  f.write_bytes(b'dirty')
  before=git('status','--porcelain')
  pin={'blobs':{'example.mjs':r.blob(b'const n=1')},'directories':[]}
  self.assertEqual(pin,r.manifest(self.p,self.env,'sample',sha,pin))
  out=self.p/'out'
  # Export outside the clone so even the untracked file list stays unchanged.
  with tempfile.TemporaryDirectory() as d:
   r.export(self.p,Path(d),self.env,pin,False)
   self.assertEqual((Path(d)/'example.mjs').read_bytes(),b'const n=1')
  self.assertEqual(git('status','--porcelain'),before)
  self.assertEqual(f.read_bytes(),b'dirty')
  self.assertEqual(git('rev-parse','HEAD').decode().strip(),sha)
  with self.assertRaises(ValueError):r.manifest(self.p,self.env,'sample','main',pin)
 def test_portfolio_and_integrity(self):
  brands=set()
  for k,t in r.TARGETS.items():
   brands.update(t['platforms'])
   self.assertRegex(t['commit'],'^[a-f0-9]{40}$')
   pin=r.get_pin(k)
   for path,sha in pin['blobs'].items():
    r.safe(path);self.assertRegex(sha,'^[0-9a-f]{40}$')
   self.assertTrue(set(t['changed'])<=pin['blobs'].keys())
  self.assertEqual(brands,{'omniqora'})

 def test_changed_private_profile_rejected(self):
  from profiles import read_portfolio
  f=self.p/'fixture.zip'
  f.write_bytes(b'x'*181481)
  with self.assertRaises(ValueError):read_portfolio(f)
 def test_private_matrix_never_falls_back_to_public_subset(self):
  import sys
  proc=subprocess.run([sys.executable,r.BASE/'runner.py','all','--out',self.p/'out'],capture_output=True)
  self.assertEqual(proc.returncode,2)
  self.assertIn(b'--portfolio',proc.stderr)
  self.assertFalse((self.p/'out').exists())
 def test_blocked_run_and_tamper(self):
  import sys
  from verify import verify
  out=self.p/'reports'
  cmd=[sys.executable,r.BASE/'runner.py','oq-ms','--snapshots',self.p,'--out',out]
  proc=subprocess.run(cmd,capture_output=True)
  self.assertEqual(proc.returncode,2)
  folder=next(out.iterdir())
  self.assertEqual(verify(folder),2)
  (folder/'oq-ms.json').write_text('{}')
  with self.assertRaises(ValueError):verify(folder)

if __name__=='__main__':unittest.main(verbosity=2)
