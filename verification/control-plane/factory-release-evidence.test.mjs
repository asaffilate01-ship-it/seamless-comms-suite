import test from 'node:test';
import assert from 'node:assert/strict';
import { required, selectRun, inspectAttempt, releaseEvidence } from '../../scripts/factory-release-evidence.mjs';
const sha = 'a'.repeat(40), event = 'pull_request';
const run = (spec, patch = {}) => ({ id: 42, path: spec.path, head_sha: sha, event, run_number: 12, run_attempt: 1, status: 'completed', conclusion: 'success', ...patch });
const job = spec => ({ name: spec.job, status: 'completed', conclusion: 'success', steps: spec.steps.map(name => ({ name, status: 'completed', conclusion: 'success' })) });
test('stale heads, other events and unrelated workflows cannot satisfy exact-head checks', () => {
  const spec = required[0];
  assert.equal(selectRun([run(spec, { head_sha: 'b'.repeat(40) }), run(spec, { event: 'push' }), run(required[1])], spec.path, sha, event), null);
  assert.equal(selectRun([run(spec, { run_attempt: 0 })], spec.path, sha, event), null);
  assert.equal(selectRun([run(spec), run(spec, { id: 43 })], spec.path, sha, event), null);
});
test('a newer failed or pending rerun supersedes an older success', () => {
  const spec = required[0], latest = run(spec, { run_attempt: 2, status: 'in_progress', conclusion: null });
  assert.equal(selectRun([run(spec), latest], spec.path, sha, event), latest);
  assert.equal(inspectAttempt(latest, spec, [job(spec)]), 'pending');
  assert.equal(inspectAttempt({ ...latest, status: 'completed', conclusion: 'failure' }, spec, [job(spec)]), 'run_not_successful');
});
test('green run labels alone are insufficient; named job and every required step must have succeeded', () => {
  const spec = required[0], good = job(spec);
  assert.equal(inspectAttempt(run(spec), spec, undefined), 'jobs_unavailable');
  assert.equal(inspectAttempt(run(spec), spec, []), 'job_not_verified');
  assert.equal(inspectAttempt(run(spec), spec, [good, good]), 'job_not_verified');
  assert.equal(inspectAttempt(run(spec), spec, [{ ...good, steps: [] }]), 'required_steps_not_verified');
  assert.equal(inspectAttempt(run(spec), spec, [{ ...good, steps: good.steps.map((s,i) => i ? s : { ...s, conclusion: 'skipped' }) }]), 'required_steps_not_verified');
  assert.equal(inspectAttempt(run(spec), spec, [good]), 'verified');
});
test('read-only evidence queries the exact SHA and run attempt; never claims deployment', async () => {
  const seen = [], runs = required.map((spec,i) => run(spec, { id: i + 1, run_attempt: 2 }));
  const fetchImpl = async (url, init) => {
    seen.push([url, init.method]);
    if (url.includes('/actions/runs?')) return Response.json({ total_count: runs.length, workflow_runs: runs });
    const spec = url.includes('/runs/1/') ? required[0] : required[1];
    return Response.json({ total_count: 1, jobs: [job(spec)] });
  };
  const args = { repo: 'example/repo', sha, event, token: 'fixture-token' };
  const result = await releaseEvidence(args, fetchImpl);
  assert.equal(result.ciVerified, true); assert.equal(result.deploymentVerified, false);
  assert.equal(seen.length, 3); assert.ok(seen.every(([url, method]) => url.startsWith('https://api.github.com/repos/example/repo/') && method === 'GET'));
  assert.match(seen[0][0], new RegExp('head_sha=' + sha));
  assert.ok(seen.slice(1).every(([url]) => url.includes('/attempts/2/jobs?')));
  assert.doesNotMatch(JSON.stringify(result), /fixture-token/);
  const missing = await releaseEvidence(args, async url => url.includes('/actions/runs?') ? Response.json({ total_count: 1, workflow_runs: [runs[0]] }) : Response.json({ total_count: 1, jobs: [job(required[0])] }));
  assert.equal(missing.ciVerified, false);
  await assert.rejects(releaseEvidence(args, async () => Response.json({ total_count: 101, workflow_runs: runs })), /incomplete_github_evidence/);
  await assert.rejects(releaseEvidence({ ...args, repo: '../bad' }, fetchImpl), /invalid_release_evidence_arguments/);
});
