#!/bin/bash
# Menyalakan MariaDB sementara, pekerja, dan aplikasi, lalu menjalankan semua tes.
set -e; cd "$(dirname "$0")/.."; T=$(mktemp -d /tmp/dpi.XXXXXX); chmod 755 $T; P=${UJI_DB:-33306}; W=${UJI_WEB:-33200}; N=${UJI_PANEL:-33201}; X=${UJI_WA:-33209}; U=
# Di Linux database dijalankan sebagai pengguna mysql; di Mac cukup pengguna biasa
if id mysql >/dev/null 2>&1 && [ "$(id -u)" = 0 ]; then U=--user=mysql; chown mysql $T; fi
mariadb-install-db $U --datadir=$T/db --skip-test-db >/dev/null 2>&1
mariadbd --no-defaults $U --datadir=$T/db --port=$P --bind-address=127.0.0.1 --socket=$T/s --skip-log-bin >$T/db.log 2>&1 & M=$!
trap 'set +e; kill $A $K $Y 2>/dev/null; wait $A $K $Y 2>/dev/null; kill $M; wait $M 2>/dev/null; rm -rf $T' EXIT
for i in $(seq 60); do mariadb -S $T/s -e 'select 1' >/dev/null 2>&1 && break; sleep .3; done
export DB_PORT=$P DB_PUSAT_SANDI=web$RANDOM DB_ADMIN_SANDI=adm$RANDOM KUNCI_DB=$(openssl rand -hex 32) COOKIE_AMAN=0 PORT=$W BATAS_MASUK=100000 BATAS_DAFTAR=100000 BATAS_GANTI=100000 DB_SOCK=$T/s WA_API=http://127.0.0.1:$X JEDA_MIN=1 JEDA_MAKS=2
mariadb -S $T/s <<Q
CREATE DATABASE dpi_pusat CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER dpi_web@localhost IDENTIFIED BY '$DB_PUSAT_SANDI'; GRANT SELECT,INSERT,UPDATE,DELETE ON \`dpi\\_pusat\`.* TO dpi_web@localhost;
CREATE USER dpi_panel@localhost IDENTIFIED BY 'pan$DB_PUSAT_SANDI'; GRANT SELECT,INSERT,UPDATE,DELETE ON \`dpi\\_pusat\`.* TO dpi_panel@localhost; GRANT SELECT,INSERT,UPDATE,DELETE ON \`dpi\\_panel\`.* TO dpi_panel@localhost;
CREATE USER dpi_admin@localhost IDENTIFIED BY '$DB_ADMIN_SANDI'; GRANT ALL ON *.* TO dpi_admin@localhost WITH GRANT OPTION;
Q
node src/pekerja.js >$T/pekerja.log 2>&1 & K=$!; sleep 1.5; node src/server.js >$T/web.log 2>&1 & A=$!
export PORT_PANEL=$N; DB_PUSAT_USER=dpi_panel DB_PUSAT_SANDI=pan$DB_PUSAT_SANDI KUNCI_DB=$(openssl rand -hex 32) PORT=$N BATAS_MASUK=100000 PANTAU=0 node src/panel.js >$T/panel.log 2>&1 & Y=$!
for i in $(seq 40); do curl -sf localhost:$W/api/sehat >/dev/null && break; sleep .2; done
# database panel dibuat oleh pekerja, jadi panel juga harus sudah siap sebelum tes dimulai
for i in $(seq 100); do mariadb -S $T/s -e 'select 1 from dpi_panel.masalah limit 1' >/dev/null 2>&1 && grep -q siap $T/pekerja.log && break; sleep .2; done
set +e; ${PERINTAH:-node --test --test-force-exit --test-concurrency=1 test/*.test.js}; H=$?
echo "--- catatan server"; grep -v "siap\|di $W" $T/pekerja.log $T/web.log $T/panel.log | head -30; exit $H
