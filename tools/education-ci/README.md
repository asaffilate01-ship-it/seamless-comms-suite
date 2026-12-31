# Local education CI

Use this runner on an isolated workstation to check exact Git commits when hosted jobs cannot start. It requires Git, Node 24 and Python 3.11 or newer. The basic checks work without npm install. The runner never fetches Git objects, posts a status, changes branch settings, registers a runner or deploys an application.

## From the Omniqora repository root

```sh
npm run test:education-ci
npm run ci:education -- oq-ms --repo .
npm run ci:education -- oq-aat --repo .
```

The two public profiles in [targets.json](targets.json) select the original Microsoft intake and AAT R3 changes. Both run the central federation tests and the associated connector contract. **Base runs do not open course archives.** The optional course checks below exercise the changed intake code. The local clone must contain the pinned commits. Check availability with `git cat-file -t FULL_SHA`. A maintainer can fetch missing refs in a separate connected session. Verify the exact SHA after fetching. No checkout is necessary.

Use a disposable, non-administrator environment with outbound networking disabled, loopback available and no real credentials. The runner filters the child environment, validates the selected Git blobs and uses temporary directories. Native processes still have the host account's access. Run only reviewed code. Keep archives, dependencies, snapshots and evidence outside the repository on encrypted storage. Check for leftover temporary directories after forced termination.

## Private portfolio on Windows

Use the original unchanged **Omniqora-Local-CI.zip** from the private handover. Keep it zipped. The local loader checks its pinned size and SHA-256, reads the target manifest and file locks, and parses the three course archive hashes as data. It executes no code from the ZIP. The full matrix requires this file. A missing or altered archive stops the run.

Place authorised clones under a common folder with each clone named after its repository. The private kit's targets.json lists the required objects. Four repositories have two course revisions each. Six additional repositories supply the remaining integration checks. One repository hosts two separately exercised education brands. These 14 profiles cover Omniqora plus ten education platforms.

From PowerShell in the repository root, run the commands individually. Choose a short, private path outside any shared folder.

```powershell
$kit = 'C:\ci\private\Omniqora-Local-CI.zip'
$src = 'C:\src'
$out = 'C:\ci\results'
npm run ci:education -- sf-aat --portfolio $kit --root $src --out $out
npm run ci:education -- up-ms --portfolio $kit --root $src --out $out
npm run ci:education -- all --portfolio $kit --root $src --out $out
$LASTEXITCODE
```

Alternatively use `.\tools\education-ci\Run-Windows.cmd` in place of `npm run ci:education --`. No execution policy change is required. Linux and macOS also support `python3 tools/education-ci/runner.py`. Use `--repo PATH` for one differently named clone. Snapshot mode reads an independently prepared file subset under `--snapshots PARENT` with one subdirectory per target. It verifies every selected blob against its lock. Use local Git wherever possible.

## Extended checks and private course packages

Use `--tools` with a dedicated reviewed node_modules directory. The tested tool versions were TypeScript 5.8.3, JSZip 3.10.1, jsdom 20.0.3 and @electric-sql/pglite 0.5.10. UniPathway's advisory needs Impeccable 4.8.0. Use a trusted tool lockfile and local cache, for example `npm ci --offline --ignore-scripts --no-audit --no-fund` in the separate tools directory. This does not install application dependencies. Missing requested tools produce an incomplete result.

Use `--packs` with the original AAT-R3-Private.zip, Microsoft-Academy-3.zip and Microsoft-Academy-4.zip. Newer editions or rebuilt ZIPs require their own reviewed profiles. Each target reads only the editions it needs. The simulated inbox never creates real approvals.

```powershell
npm run ci:education -- all --portfolio $kit --root $src --out $out --tools C:\ci\tools\node_modules --packs C:\ci\private
```

The AAT inspector uses jsdom by default. For a separate Chromium run supply a compatible local Playwright package and `--chrome` with the path to Edge or Chrome. This tests the inspector function. It does not cover full UI acceptance.

## Offline install and application tests

The separate helper copies the dedicated npm cache and tries a locked offline install with lifecycle scripts disabled. It accepts the six npm LMS targets. Allow sufficient temporary storage. ENOTCACHED indicates an incomplete cache.

```powershell
py -3 tools\education-ci\offline.py up-ms --portfolio $kit --repo C:\src\your-clone --cache C:\ci\npm-cache --out $out
```

For selected typechecks, unit tests and builds add `--app` on Linux or WSL2 with a local rootless Podman engine. Preload a trusted Node 24 image and select it with `--image localhost/education-node:24`. The container disables networking and pulls, and mounts the temporary source copy and a read-only cache. This optional path needs a separate workstation rehearsal. Offline probes write their own offline.json, separate from the matrix.

## Evidence and failure handling

The default location is `~/.omniqora/education-ci/results`. Each matrix invocation prints a unique directory. Keep that directory private. It contains the commit SHA, selected blob manifest digest, workflow identifiers, versions, commands, elapsed times, output hashes, counts and exit statuses. The profile records whether tools and courses were requested. Review the profile before interpreting a pass.

Use the exact directory printed by the runner, with the same runner version and profile selection. Omit `--portfolio` for the two standalone public profiles when the original run omitted it.

```powershell
npm run verify:education-ci -- C:\ci\results\RUN_DIRECTORY --portfolio $kit
```

A consistent report keeps the original exit code. The checksums detect changes and do not constitute an independent signature.

| Exit | Interpretation |
| --- | --- |
| 0 | All selected checks passed. |
| 1 | At least one application or assertion failure, or evidence verification failed. Inspect the printed message and report. |
| 2 | Missing prerequisite, timeout, unclassified failure, skipped suite or invalid arguments. |

Check failures against a matching base revision before calling them regressions. Several hosted contracts use Node 22. The local runner uses Node 24 and may use different PGlite versions. The [separate GitHub diagnostics](../../scripts/factory-ci-diagnose.mjs) can inspect hosted job metadata in a connected session. Never supply service tokens to this local runner. An empty hosted job list alone cannot establish a billing issue.

## Reviewed updates

Use a single profile with `--commit FULL_SHA --reviewed` for an explicitly reviewed new commit. The runner records the new input manifest locally and leaves the original pins unchanged. Review workflow and dependency changes before extending the explicit check list. Use `--jobs 2` for parallel revisions or leave the default serial mode on a classroom PC. The default per-command timeout is 300 seconds.

These local results confer no branch-protection exception, hosted CI status, academic sign-off or deployment permission.
