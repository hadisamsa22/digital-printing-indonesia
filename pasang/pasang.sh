#!/bin/bash
# Memasang atau memperbarui. Aman diulang: kunci dan data yang sudah ada tidak diganti.
# Pertama kali: DOMAIN=percetakan.contoh.com bash pasang/pasang.sh   (ZONA=Asia/Makassar bila bukan WIB)
# Berikutnya cukup: bash pasang/pasang.sh
set -euo pipefail; cd "$(dirname "$0")/.."; S=$PWD; R=${1:-$HOME/dpi-server}
baca(){ [ -f "$R/.env" ] && sed -n "s/^$1=//p" "$R/.env" | head -1 || true; }
export DOMAIN=${DOMAIN:-$(baca DOMAIN)} ZONA=${ZONA:-$(baca ZONA)}; ZONA=${ZONA:-Asia/Jakarta}
[[ "$DOMAIN" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$ ]] || { echo "Isi alamat dulu, misalnya: DOMAIN=percetakan.contoh.com bash pasang/pasang.sh"; exit 1; }
for p in docker openssl curl crontab; do command -v $p >/dev/null || { echo "Perintah $p belum terpasang di server ini."; exit 1; }; done
export VERSI=$(sed -n 's/.*"version":"\([^"]*\)".*/\1/p' package.json); mkdir -p "$R/rahasia" "$R/cadangan" "$R/status"; chmod 700 "$R" "$R/rahasia" "$R/cadangan"
acak(){ openssl rand -hex 24; }
if [ ! -f "$R/rahasia/umum.env" ]; then W=$(acak) A=$(acak)
 acak > "$R/rahasia/root"
 cat > "$R/rahasia/awal.sql" <<Q
CREATE DATABASE dpi_pusat CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER dpi_web@127.0.0.1 IDENTIFIED BY '$W'; GRANT SELECT,INSERT,UPDATE,DELETE ON \`dpi\\_pusat\`.* TO dpi_web@127.0.0.1;
CREATE USER dpi_admin@127.0.0.1 IDENTIFIED BY '$A'; GRANT ALL ON *.* TO dpi_admin@127.0.0.1 WITH GRANT OPTION;
Q
 printf 'TZ=%s\nDB_IZIN_HOST=127.0.0.1\nKUNCI_DB=%s\n' "$ZONA" "$(openssl rand -hex 32)" > "$R/rahasia/umum.env"
 echo "DB_PUSAT_SANDI=$W" > "$R/rahasia/web.env"; echo "DB_ADMIN_SANDI=$A" > "$R/rahasia/pekerja.env"
fi
LAMA=$([ -f "$R/.env" ] && echo 1 || true)
chmod 644 "$R/rahasia/root" "$R/rahasia/awal.sql"; chmod 600 "$R"/rahasia/*.env
cp pasang/compose.yml pasang/Caddyfile pasang/cadangan.sh "$R/"; printf 'VERSI=%s\nDOMAIN=%s\nZONA=%s\n' "$VERSI" "$DOMAIN" "$ZONA" > "$R/.env"
bash pasang/kemas-sumber.sh
docker build -q -t "dpi:$VERSI" "$S"; cd "$R"
[ -f rahasia/panel.env ] || touch rahasia/panel.env
docker compose up -d --wait db
if [ ! -s rahasia/panel.env ]; then N=$(acak)
 docker compose exec -T db sh -c 'MYSQL_PWD=$(cat /rahasia/root) exec mariadb -uroot' <<Q
CREATE OR REPLACE USER dpi_panel@127.0.0.1 IDENTIFIED BY '$N';
GRANT SELECT,INSERT,UPDATE,DELETE ON \`dpi\\_pusat\`.* TO dpi_panel@127.0.0.1; GRANT SELECT,INSERT,UPDATE,DELETE ON \`dpi\\_panel\`.* TO dpi_panel@127.0.0.1;
Q
 printf 'TZ=%s\nPORT=3201\nDB_PUSAT_USER=dpi_panel\nDB_PUSAT_SANDI=%s\nKUNCI_DB=%s\n' "$ZONA" "$N" "$(openssl rand -hex 32)" > rahasia/panel.env
fi
# Memperbarui: aplikasi lama berhenti dulu supaya tidak menulis saat database dinaikkan, lalu data dicadangkan.
if [ -n "$LAMA" ]; then docker compose stop web penagih panel pekerja
 ./cadangan.sh || { echo "Cadangan gagal. Aplikasi lama dinyalakan lagi, tidak ada yang diubah."; docker compose start pekerja web penagih panel; exit 1; }
fi
docker compose up -d --remove-orphans; docker compose restart caddy >/dev/null 2>&1
for i in $(seq 90); do curl -sf 127.0.0.1:3200/api/sehat && break; sleep 2; done; echo
curl -sf 127.0.0.1:3200/api/sehat >/dev/null || { docker compose logs --tail 40; exit 1; }
chmod 700 cadangan.sh; ./cadangan.sh
( crontab -l 2>/dev/null | grep -vF "$R/cadangan.sh" || true; echo "15 1 * * * $R/cadangan.sh >>$R/cadangan/log 2>&1" ) | crontab -
for i in $(seq 30); do curl -sf 127.0.0.1:3201/api/sehat && break; sleep 2; done; echo
docker compose ps --format 'table {{.Service}}\t{{.Status}}'; echo SELESAI-PASANG
echo "Aplikasi: https://$DOMAIN   Panel: https://panel.$DOMAIN"
[ -n "$LAMA" ] || echo "Buat akun pengelola: cd $R && docker compose exec pekerja node src/pengelola.js admin"
