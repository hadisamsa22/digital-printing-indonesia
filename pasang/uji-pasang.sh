#!/bin/bash
# Hanya untuk server yang masih kosong: uji alur, uji pulih cadangan, lalu hapus semua data uji.
set -uo pipefail; cd "$(dirname "$0")"; S=$PWD; cd "${1:-$HOME/dpi-server}"; . ./.env
Q(){ docker compose exec -T db sh -c 'MYSQL_PWD=$(cat /rahasia/root) exec mariadb -uroot -N "$@"' _ "$@"; }
[ "$(Q -e 'SELECT COUNT(*) FROM dpi_pusat.percetakan' </dev/null)" = 0 ] || { echo "Sudah ada percetakan. Uji ini tidak dijalankan."; exit 1; }
docker run --rm --network host -e UJI_ALAMAT="https://$DOMAIN" -v "$S/uji-pasang.js:/u.js:ro" "dpi:$VERSI" node /u.js
echo "-- pulihkan cadangan ke database sementara"; ./cadangan.sh; C=$(ls -d cadangan/2* | tail -1)
docker run -d --rm --name dpi-pulih --network none -e MARIADB_ALLOW_EMPTY_ROOT_PASSWORD=1 mariadb:10.11 >/dev/null
for i in $(seq 60); do docker exec dpi-pulih healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1 && break; sleep 1; done
for n in dpi_pusat dpi_pct_0001 dpi_pct_0002; do docker exec dpi-pulih mariadb -e "CREATE DATABASE $n"; zcat "$C/$n.sql.gz" | docker exec -i dpi-pulih mariadb "$n"; done
echo "pulih: $(docker exec dpi-pulih mariadb -N -e "SELECT CONCAT((SELECT COUNT(*) FROM dpi_pusat.percetakan),' percetakan, ',(SELECT COUNT(*) FROM dpi_pct_0001.pesanan),' pesanan, selisih jurnal ',(SELECT SUM(nilai) FROM dpi_pct_0001.jurnal_baris))")"
zcat "$C/akun.sql.gz" | docker exec -i dpi-pulih mariadb mysql && echo "akun: $(docker exec dpi-pulih mariadb -N -e "FLUSH PRIVILEGES; SELECT COUNT(*) FROM mysql.global_priv WHERE User LIKE 'dpi%'" 2>/dev/null || echo 'terpulihkan, butuh sandi root asli')"
docker stop dpi-pulih >/dev/null
echo "-- hapus data uji"; docker compose stop web >/dev/null 2>&1
for n in dpi_pct_0001 dpi_pct_0002; do Q -e "DROP DATABASE $n; DROP USER $n@127.0.0.1" </dev/null; done
Q dpi_pusat -e "DELETE FROM donasi; DELETE FROM tautan; DELETE FROM sesi; DELETE FROM anggota; DELETE FROM akun; DELETE FROM percetakan; DELETE FROM pendaftar; DELETE FROM antrian; DELETE FROM log; ALTER TABLE akun AUTO_INCREMENT=1; ALTER TABLE anggota AUTO_INCREMENT=1; ALTER TABLE percetakan AUTO_INCREMENT=1; ALTER TABLE pendaftar AUTO_INCREMENT=1; ALTER TABLE antrian AUTO_INCREMENT=1" </dev/null
rm -rf "$C"; docker compose up -d >/dev/null 2>&1; sleep 4; ./cadangan.sh
echo "sisa: $(Q -e "SELECT CONCAT((SELECT COUNT(*) FROM dpi_pusat.percetakan),' percetakan, ',(SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name LIKE 'dpi\\_pct%'),' database')" </dev/null)"; curl -s "https://$DOMAIN/api/sehat"; echo; free -m | sed -n 2p; echo SELESAI-UJI
