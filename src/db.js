/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
const mysql=require('mysql2/promise'),{env,buka,Salah,dbDari,kodeDari}=require('./umum'),TAHAP=require('./skema').percetakan.length;
const dasar=()=>({host:env('DB_HOST','127.0.0.1'),port:+env('DB_PORT','3306'),timezone:'+08:00',charset:'utf8mb4',supportBigNumbers:true,decimalNumbers:true,multipleStatements:false});
const siap=(cfg)=>{const p=mysql.createPool({...dasar(),waitForConnections:true,...cfg});p.pool.on('connection',k=>{k.query("SET time_zone='+08:00'");/* setelah menunggu kunci, yang dibaca harus data terbaru */k.query('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED')});return p};
let pusat_;const pusat=()=>pusat_??=siap({user:env('DB_PUSAT_USER','dpi_web'),password:env('DB_PUSAT_SANDI'),database:env('DB_PUSAT','dpi_pusat'),connectionLimit:10});
/* Satu kolam sambungan per percetakan, memakai akun database milik percetakan itu sendiri. */
const kolam=new Map(),MAKS=+env('KOLAM_MAKS','60');
async function usaha(id){
 if(!Number.isInteger(id)||id<1)throw new Salah(500,'Percetakan tidak dikenal');
 let k=kolam.get(id);
 if(!k){k=(async()=>{const[[p]]=await pusat().execute("SELECT id,kode,db_nama,db_user,db_sandi FROM percetakan WHERE id=? AND status='aktif'",[id]);
   if(!p||p.db_nama!==dbDari(id)||p.db_user!==dbDari(id)||p.kode!==kodeDari(id))throw new Salah(403,'Percetakan ini sedang tidak aktif. Hubungi pengelola.');
   const d=siap({user:p.db_user,password:buka(p.db_sandi,id),database:p.db_nama,dateStrings:['DATE'],connectionLimit:3,maxIdle:1,idleTimeout:60000});
   try{/* pastikan isi database memang milik percetakan ini */
    const[[x]]=await d.query('SELECT DATABASE() db,(SELECT GROUP_CONCAT(kode) FROM identitas) kode,(SELECT MAX(no) FROM versi_skema) tahap');if(x.db!==dbDari(id)||x.kode!==kodeDari(id))throw new Error(`Database ${x.db} berisi ${x.kode}, bukan ${kodeDari(id)}`);
    /* saat pembaruan, tunggu pekerja selesai menaikkan database ini */if(x.tahap<TAHAP)throw new Salah(503,'Aplikasi sedang diperbarui. Coba lagi sebentar lagi.')}catch(e){await d.end();throw e}
   return d})();k.catch(()=>{if(kolam.get(id)===k)kolam.delete(id)})}
 else kolam.delete(id);
 kolam.set(id,k);
 if(kolam.size>MAKS){const[t,lama]=kolam.entries().next().value;kolam.delete(t);lama.then(d=>setTimeout(()=>d.end().catch(()=>{}),30000)).catch(()=>{})}
 return k}
async function lepas(id){const k=kolam.get(id);kolam.delete(id);if(k)await k.then(d=>d.end()).catch(()=>{})}
/* Bila dua transaksi saling mengunci, MariaDB membatalkan salah satunya; yang batal diulang dari awal. */
async function transaksi(p,f,sisa=6){const k=await p.getConnection();try{await k.beginTransaction();const h=await f(k);await k.commit();return h}
 catch(e){await k.rollback().catch(()=>{});if((e.code==='ER_LOCK_DEADLOCK'||e.code==='ER_LOCK_WAIT_TIMEOUT')&&sisa>1){}else throw e}finally{k.release()}
 await new Promise(r=>setTimeout(r,20+Math.random()*120));return transaksi(p,f,sisa-1)}
const tutup=async()=>{for(const id of[...kolam.keys()])await lepas(id);await pusat_?.end();pusat_=null};
module.exports={dasar,pusat,usaha,lepas,transaksi,tutup};
