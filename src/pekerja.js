/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
/* Satu-satunya proses yang boleh membuat atau menghapus database.
   Aplikasi web hanya menitip tugas di tabel antrian: jenis dan id, tanpa perintah SQL. */
const mysql=require('mysql2/promise'),c=require('crypto'),{env,rahasiakan,dbDari,kodeDari}=require('./umum'),skema=require('./skema'),{dasar}=require('./db');
const P=env('DB_PUSAT','dpi_pusat'),HOST=env('DB_IZIN_HOST','localhost');
const TUGAS={
async buat(k,id){const n=dbDari(id),s=c.randomBytes(24).toString('base64url'),[ada]=await k.query('SELECT 1 FROM information_schema.schemata WHERE schema_name=?',[n]);if(ada.length)throw new Error('Database '+n+' sudah ada');
 try{await k.query(`CREATE DATABASE ${n} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await k.query(`USE ${n}`);await skema.migrasi((q,a)=>k.query(q,a),skema.percetakan);await k.query('INSERT INTO identitas VALUES(?)',[kodeDari(id)]);
  await k.query('DROP USER IF EXISTS ?@?',[n,HOST]);await k.query('CREATE USER ?@? IDENTIFIED BY ? WITH MAX_USER_CONNECTIONS 10',[n,HOST,s]);
  /* tanda _ di nama database adalah wildcard bagi GRANT, jadi wajib diberi \ */
  await k.query(`GRANT SELECT,INSERT,UPDATE,DELETE ON \`${n.replace(/_/g,'\\_')}\`.* TO ?@?`,[n,HOST]);
  const[r]=await k.query(`UPDATE ${P}.percetakan SET db_nama=?,db_user=?,db_sandi=?,status='aktif' WHERE id=? AND status='menyiapkan'`,[n,n,rahasiakan(s,id),id]);if(r.affectedRows!==1)throw new Error('Percetakan tidak menunggu disiapkan')}
 catch(e){await k.query(`DROP DATABASE IF EXISTS ${n}`);await k.query('DROP USER IF EXISTS ?@?',[n,HOST]);await k.query(`UPDATE ${P}.percetakan SET status='gagal' WHERE id=? AND status='menyiapkan'`,[id]);throw e}finally{await k.query(`USE ${P}`)}}};
async function kerja(k){const[[t]]=await k.query(`SELECT * FROM ${P}.antrian WHERE status='baru' ORDER BY id LIMIT 1`);if(!t)return false;
 await k.query(`UPDATE ${P}.antrian SET status='jalan' WHERE id=?`,[t.id]);let st='selesai',ps='';
 try{if(!Object.hasOwn(TUGAS,t.jenis))throw new Error('Tugas tidak dikenal');await TUGAS[t.jenis](k,t.percetakan_id)}catch(e){st='gagal';ps=String(e.message).slice(0,300);console.error('Tugas',t.id,t.jenis,'gagal:',ps)}
 await k.query(`UPDATE ${P}.antrian SET status=?,pesan=?,selesai=NOW() WHERE id=?`,[st,ps,t.id]);return true}
async function mulai(){const k=await mysql.createConnection({...dasar(),user:env('DB_ADMIN_USER','dpi_admin'),password:env('DB_ADMIN_SANDI'),database:P});await k.query("SET time_zone='+08:00'");
 await skema.migrasi((q,a)=>k.query(q,a),skema.pusat);await k.query('CREATE DATABASE IF NOT EXISTS dpi_panel CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');await k.query('USE dpi_panel');await skema.migrasi((q,a)=>k.query(q,a),skema.panel);await k.query(`USE ${P}`);
 const[D]=await k.query("SELECT id FROM percetakan WHERE status IN('aktif','nonaktif')");for(const{id}of D){await k.query(`USE ${dbDari(id)}`);const n=await skema.migrasi((q,a)=>k.query(q,a),skema.percetakan);if(n)console.log(dbDari(id),'naik',n,'tahap')}await k.query(`USE ${P}`);
 await k.query("UPDATE antrian SET status='gagal',pesan='Terputus di tengah jalan' WHERE status='jalan'");
 console.log('Pekerja siap');let henti=false;process.on('SIGTERM',()=>henti=true);process.on('SIGINT',()=>henti=true);
 while(!henti)if(!await kerja(k))await new Promise(r=>setTimeout(r,300));await k.end()}
if(require.main===module)mulai().catch(e=>{console.error(e);process.exit(1)});
