#!/bin/bash
# Cadangan harian: satu berkas per database, akun database, dan kunci server. Disimpan 14 hari.
set -euo pipefail; cd "$(dirname "$0")"; umask 077; T=cadangan/$(date +%Y%m%d-%H%M%S); mkdir -p "$T" status; chmod 755 status
# bila berhenti di tengah jalan, panel diberi tahu lewat berkas ini
trap 'r=$?; [ $r = 0 ] || { date > status/cadangan-gagal; chmod 644 status/cadangan-gagal; echo "$(date "+%F %T") GAGAL"; }' EXIT
D(){ docker compose exec -T db sh -c 'MYSQL_PWD=$(cat /rahasia/root) exec "$@"' _ "$@" </dev/null; }
for n in $(D mariadb -uroot -N -e "SHOW DATABASES LIKE 'dpi\_%'"); do D mariadb-dump -uroot --single-transaction --routines "$n" | gzip > "$T/$n.sql.gz"; done
D mariadb-dump -uroot mysql global_priv db | gzip > "$T/akun.sql.gz"
# kunci-kunci ikut disimpan: tanpa ini cadangan tidak bisa dihidupkan di server lain
tar -czf "$T/kunci-dan-setelan.tar.gz" rahasia compose.yml Caddyfile cadangan.sh .env
for f in "$T"/*.gz; do gzip -t "$f"; case "$f" in */akun.sql.gz|*/kunci-*) continue;; esac; zcat "$f" | tail -3 | grep -q 'Dump completed' || { echo "RUSAK $f"; exit 1; }; done
find cadangan -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
echo "$(date '+%d/%m/%Y %H:%M') berhasil, $(ls "$T" | wc -l) berkas, $(du -sh "$T" | cut -f1)" > status/cadangan; chmod 644 status/cadangan; rm -f status/cadangan-gagal
echo "$(date '+%F %T') OK $(ls "$T" | wc -l) berkas $(du -sh "$T" | cut -f1)"
