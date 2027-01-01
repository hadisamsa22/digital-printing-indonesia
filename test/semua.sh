#!/bin/bash
# Tiap berkas tes memakai database sendiri, karena beberapa berkas memakai nomor WA uji yang sama.
cd "$(dirname "$0")/.."; g=0; L=$(mktemp)
for f in test/*.test.js; do PERINTAH="node --test --test-force-exit $f" bash test/jalan.sh >"$L" 2>&1; h=$?
 echo "$(basename "$f"): $(grep -E '^(# |ℹ )(pass|fail)' "$L" | sed 's/^[^a-z]*//' | tr '\n' ' ')"; [ $h = 0 ] || { g=1; grep -E '^not ok|^  error:' "$L"; }; done; rm -f "$L"; exit $g
