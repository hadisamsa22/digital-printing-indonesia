#!/bin/bash
# Mengemas kode yang sedang dipasang, termasuk ubahan Anda, supaya bisa diunduh di /kode-sumber (kewajiban AGPL).
# Hanya berkas di daftar ini yang ikut. Jangan menaruh kata sandi atau kunci di dalamnya.
set -euo pipefail; cd "$(dirname "$0")/.."
tar -czf kode-sumber.tar.gz --owner=0 --group=0 --transform 's,^,digital-printing-indonesia/,' README.md CATATAN-TEKNIS.md LICENSE PIHAK-KETIGA.md Dockerfile .dockerignore .gitignore package.json package-lock.json pasang public public-panel src test
