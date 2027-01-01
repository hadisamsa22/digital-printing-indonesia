/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
/* Membuat atau mengatur ulang akun pengelola: node src/pengelola.js <nama>
   Dijalankan di server dengan akun pekerja. Hasilnya tautan sekali pakai, berlaku 24 jam. */
const mysql=require('mysql2/promise'),U=require('./umum'),{dasar}=require('./db');
(async()=>{const n=process.argv[2]||'';if(!/^[a-z0-9]{3,40}$/.test(n))throw new Error('Nama: 3-40 huruf kecil atau angka.');const k=await mysql.createConnection({...dasar(),user:U.env('DB_ADMIN_USER','dpi_admin'),password:U.env('DB_ADMIN_SANDI'),database:'dpi_panel'}),t=U.token();
 await k.execute('INSERT INTO pengelola(nama,awal,awal_habis) VALUES(?,?,NOW()+INTERVAL 24 HOUR) ON DUPLICATE KEY UPDATE sandi=NULL,totp=NULL,langkah=0,awal=VALUES(awal),awal_habis=VALUES(awal_habis),gagal=0,kunci_sampai=NULL',[n,U.sidik(t)]);await k.execute('DELETE s FROM sesi s JOIN pengelola p ON p.id=s.pengelola_id WHERE p.nama=?',[n]);await k.end();console.log(`${process.env.ALAMAT_PANEL||'http://localhost:3201'}/#awal-${t}`)})().catch(e=>{console.error(e.message);process.exit(1)});
