#!/bin/zsh
cd -- "${0:A:h}"
p="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
[[ -x "$p" ]] || p=/usr/bin/python3
exec "$p" -Bu server.py --open --remote
