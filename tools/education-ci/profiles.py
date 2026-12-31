"""Public Omniqora pins plus optional offline portfolio data. Never import ZIP code."""
import argparse
import ast
import hashlib
import io
import json
from pathlib import Path
import zipfile

from fixtures import PINS

HERE = Path(__file__).resolve().parent
DEFAULT_OUT = Path.home() / '.omniqora' / 'education-ci' / 'results'
ARCHIVE_SHA256 = 'abed7b7de7495f3dda33ab1b00648c1de77d8f87238226af78962fa2697d8cb8'
TARGETS = json.loads((HERE / 'targets.json').read_text(encoding='utf-8'))
LOCKS = {key: json.loads((HERE / 'locks' / (key + '.json')).read_text(encoding='utf-8'))
         for key in TARGETS}


def get_pin(key):
    return LOCKS[key]


def profile_digest():
    content = json.dumps([TARGETS, LOCKS, PINS], sort_keys=True).encode()
    return hashlib.sha256(content).hexdigest()


def read_portfolio(path):
    # Validate the original bytes before opening any members. Read only data.
    if path.stat().st_size != 181481:
        raise ValueError('archive size')
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != ARCHIVE_SHA256:
        raise ValueError('archive digest')
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        def read(name):
            return archive.read('Omniqora-Local-CI/' + name)
        targets = json.loads(read('targets.json'))
        locks = {key: json.loads(read('locks/' + key + '.json')) for key in targets}
        # The original kit stores the three expected ZIP hashes in a Python literal.
        values = [ast.literal_eval(n.value) for n in ast.parse(read('fixtures.py')).body
                  if isinstance(n, ast.Assign) and len(n.targets) == 1
                  and isinstance(n.targets[0], ast.Name) and n.targets[0].id == 'PINS']
        if len(values) != 1 or len(values[0]) != 3 or len(targets) != 14:
            raise ValueError('profile shape')
        if any(targets[k] != TARGETS[k] or locks[k] != LOCKS[k] for k in ('oq-ms','oq-aat')):
            raise ValueError('public pins differ')
        return targets, locks, values[0]


def configure(required=False):
    parent = argparse.ArgumentParser(add_help=False, allow_abbrev=False)
    parent.add_argument('--portfolio', type=Path, metavar='ZIP',
                        help='original private local CI kit, read in place')
    args, rest = parent.parse_known_args()
    if args.portfolio:
        try:
            targets, locks, pins = read_portfolio(args.portfolio)
        except (ValueError, OSError, zipfile.BadZipFile):
            parent.error('missing or invalid portfolio ZIP. Use the original unchanged archive.')
        TARGETS.update(targets)
        LOCKS.update(locks)
        PINS.update(pins)
    elif required and not {'--help', '-h'}.intersection(rest):
        parent.error('this command requires --portfolio ZIP')
    return parent
