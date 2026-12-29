#!/bin/sh
set -eu
cd "$(dirname "$0")"
test -x .venv/bin/python || python3 -m venv .venv
if ! test -f .venv/ready; then
 .venv/bin/python -m pip install -r requirements.txt
 touch .venv/ready
fi
exec .venv/bin/python studio.py
