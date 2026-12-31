"""Check a local result directory against its profile and runner, retaining the recorded exit."""
import argparse
import json
import re
import sys
from pathlib import Path

from profiles import configure, get_pin, profile_digest, TARGETS
from runner import BASE, digest, require, verdict


def verify(folder):
    manifest = (folder / 'SHA256SUMS').read_text(encoding='utf-8').splitlines()
    allowed = {'summary.json'} | {k + suffix for k in TARGETS
                                  for suffix in ('.json', '-inputs.json')}
    records = {}
    for line in manifest:
        expected, name = line.split('  ', 1)
        require(name in allowed and name not in records, 'unexpected evidence file')
        path = folder / name
        require(not path.is_symlink(), 'linked evidence file')
        data = path.read_bytes()
        require(digest(data) == expected, 'evidence checksum mismatch')
        records[name] = json.loads(data)
    require(set(records) == {p.name for p in folder.glob('*.json')}, 'incomplete inventory')
    summary = records.pop('summary.json')
    require(summary['local_only'] is True and summary['full_workflows'] is False, 'wrong scope')
    require(summary['profile_digest'] == profile_digest(), 'wrong profile set')
    scripts = ('runner.py','course.mjs','fixtures.py','profiles.py','targets.json')
    require(summary['runner'] == {n:digest((BASE/n).read_bytes()) for n in scripts}, 'runner differs')
    keys = summary['targets']
    require(keys and len(keys) == len(set(keys)) and set(keys) <= TARGETS.keys(), 'invalid targets')
    checks = []
    for k in keys:
        rep = records.pop(k + '.json')
        target = TARGETS[k]
        require(rep['repo'] == target['repo'] and rep['target'] == k and
                rep['platforms'] == target['platforms'], 'wrong repository or platform')
        require(re.fullmatch('[0-9a-f]{40}', rep['commit']), 'missing SHA')
        custom = records.pop(k + '-inputs.json', None)
        if custom is None:
            require(rep['commit'] == target['commit'], 'pin mismatch')
        if 'inputs_sha256' in rep:
            pin = custom if custom is not None else get_pin(k)
            require(rep['inputs_sha256'] == digest(json.dumps(pin,sort_keys=True).encode()), 'input mismatch')
        else:
            require(rep['exit'] == 2, 'missing input record')
        require(rep['checks'] and rep['exit'] == verdict(rep['checks']), 'target status mismatch')
        checks.extend(rep['checks'])
    require(not records, 'unreferenced reports')
    totals = {s:sum(c['status'] == s for c in checks) for s in
              ('passed','application','infrastructure','unresolved','incomplete')}
    require(sum(totals.values()) == len(checks) and totals == summary['totals'], 'check total mismatch')
    require(summary['tests_passed'] == sum(c.get('pass', 0) for c in checks), 'test count mismatch')
    require(summary['exit'] == verdict(checks), 'summary status mismatch')
    return summary['exit']


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, parents=[configure()])
    parser.add_argument('folder', type=Path)
    args = parser.parse_args()
    try:
        status = verify(args.folder)
    except (OSError, KeyError, ValueError, TypeError, AttributeError):
        sys.exit('Evidence missing or inconsistent. Check the runner version and --portfolio selection.')
    print('Local evidence is consistent. Recorded exit', status)
    sys.exit(status)
