#!/bin/sh
# Every test but the fingers' in WebKitGTK, two files at a time. Fingers and
# the media a page is shown in cannot be driven there.
#   test/webkit/run.sh [file.test.mjs ...] > out.tap
P="$(dirname "$0")/.."; F=""
if [ $# -gt 0 ]; then for f in "$@"; do F="$F $P/$f"; done; else for f in "$P"/*.test.mjs; do case "$f" in *fingers*) ;; *) F="$F $f" ;; esac; done; fi
NODE_PATH="$P/webkit" exec node --test --test-concurrency=2 --test-timeout=900000 --test-reporter=tap $F </dev/null
