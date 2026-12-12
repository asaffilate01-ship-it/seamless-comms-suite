#!/usr/bin/env node
// Read-only exact-head CI evidence; never merges, activates or certifies a deployment.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const required = Object.freeze([
  { path: '.github/workflows/verify.yml', job: 'verify', steps: ['Run bun run build', 'Run bun run typecheck', 'Run bun run test:security', 'Run bun run test:bridges', 'Run bun run test:control-plane', 'Native PostgreSQL adapter and forced RLS'] },
  { path: '.github/workflows/dishbee-factory-binding.yml', job: 'binding', steps: ['Credential, recovery and wiring tests', 'Native PostgreSQL binding and readiness evidence tests'] },
]);
const validId = n => Number.isSafeInteger(n) && n > 0;
const validSha = s => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s);

export function selectRun(runs, path, sha, event) {
  if (!validSha(sha) || !['pull_request', 'push'].includes(event) || !Array.isArray(runs)) return null;
  const candidates = runs.filter(r => r?.path === path && r.head_sha === sha && r.event === event);
  if (!candidates.length || candidates.some(r => !validId(r.id) || !validId(r.run_number) || !validId(r.run_attempt))) return null;
  candidates.sort((a, b) => b.run_number - a.run_number || b.run_attempt - a.run_attempt);
  const [latest, next] = candidates;
  if (next && latest.run_number === next.run_number && latest.run_attempt === next.run_attempt) return null;
  return latest;
}

export function inspectAttempt(run, spec, jobs) {
  if (!run) return 'missing_or_ambiguous_run';
  if (run.status !== 'completed') return 'pending';
  if (run.conclusion !== 'success') return 'run_not_successful';
  if (!Array.isArray(jobs)) return 'jobs_unavailable';
  const matches = jobs.filter(j => j?.name === spec.job);
  if (matches.length !== 1 || matches[0].status !== 'completed' || matches[0].conclusion !== 'success') return 'job_not_verified';
  const steps = matches[0].steps;
  if (!Array.isArray(steps) || !spec.steps.every(name => {
    const found = steps.filter(s => s?.name === name);
    return found.length === 1 && found[0].status === 'completed' && found[0].conclusion === 'success';
  })) return 'required_steps_not_verified';
  return 'verified';
}

export async function releaseEvidence({ repo, sha, event, token }, fetchImpl = fetch) {
  if (typeof repo !== 'string' || !/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(repo) || repo.includes('..') || !validSha(sha) || !['pull_request', 'push'].includes(event) || !token) throw new Error('invalid_release_evidence_arguments');
  const base = 'https://api.github.com/repos/' + repo.split('/').map(encodeURIComponent).join('/');
  async function get(path, key) {
    const response = await fetchImpl(base + path, { method: 'GET', redirect: 'error', headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('github_evidence_unavailable');
    const data = await response.json();
    if (!Array.isArray(data?.[key]) || !Number.isSafeInteger(data.total_count) || data.total_count !== data[key].length || data.total_count > 100) throw new Error('incomplete_github_evidence');
    return data[key];
  }
  const runs = await get('/actions/runs?head_sha=' + sha + '&event=' + event + '&per_page=100', 'workflow_runs');
  const checks = [];
  for (const spec of required) {
    const run = selectRun(runs, spec.path, sha, event);
    let jobs;
    if (run?.status === 'completed' && run.conclusion === 'success') {
      try { jobs = await get('/actions/runs/' + run.id + '/attempts/' + run.run_attempt + '/jobs?per_page=100', 'jobs'); } catch { /* Missing evidence is not a pass. */ }
    }
    checks.push({ workflow: spec.path, runId: run?.id ?? null, attempt: run?.run_attempt ?? null, status: inspectAttempt(run, spec, jobs) });
  }
  return { repository: repo, sha, event, ciVerified: checks.every(c => c.status === 'verified'), checks, deploymentVerified: false };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [repo, sha, event, ...extra] = process.argv.slice(2);
    if (extra.length) throw new Error('invalid_release_evidence_arguments');
    const result = await releaseEvidence({ repo, sha, event, token: process.env.GH_TOKEN || process.env.GITHUB_TOKEN });
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    if (!result.ciVerified) process.exitCode = 1;
  } catch {
    process.stderr.write('Release evidence unavailable. Usage: node scripts/factory-release-evidence.mjs owner/repo full-40-character-sha pull_request|push (read-only GH_TOKEN required).\n');
    process.exitCode = 1;
  }
}
