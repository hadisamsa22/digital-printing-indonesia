/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
const U=require('./umum'),{Salah}=U,{pusat,transaksi}=require('./db');
const HARI=30,PERAN=['kasir','desainer','operator'];
const catat=(isi,p=null,a=null)=>pusat().execute('INSERT INTO log(percetakan_id,akun_id,isi) VALUES(?,?,?)',[p,a,isi.slice(0,300)]);
const USAHA=`SELECT g.id,g.peran,p.id pid,p.kode,p.nama FROM anggota g JOIN percetakan p ON p.id=g.percetakan_id WHERE g.akun_id=? AND g.aktif=1 AND p.status='aktif' ORDER BY p.nama`;
async function masuk(waMentah,sandi,ip){
 const salah=()=>new Salah(401,'Nomor WA atau kata sandi salah.');let w;try{w=U.wa(waMentah)}catch{await U.cekSandi('x',null);throw salah()}
 const[[a]]=await pusat().execute('SELECT id,sandi,wajib_ganti,kunci_sampai>NOW() terkunci FROM akun WHERE wa=?',[w]);
 const ok=await U.cekSandi(typeof sandi==='string'?sandi.slice(0,200):'',a?.sandi);
 if(a?.terkunci)throw new Salah(429,'Terlalu sering salah. Coba lagi 10 menit lagi.');
 if(!ok){if(a)await pusat().execute('UPDATE akun SET kunci_sampai=IF(gagal>=4,NOW()+INTERVAL 10 MINUTE,kunci_sampai),gagal=IF(gagal>=4,0,gagal+1) WHERE id=?',[a.id]);throw salah()}
 const[D]=await pusat().execute(USAHA,[a.id]);if(!D.length)throw new Salah(403,'Akun ini tidak punya percetakan yang aktif. Hubungi pemilik percetakan atau pengelola.');
 await pusat().execute('UPDATE akun SET gagal=0,kunci_sampai=NULL WHERE id=?',[a.id]);
 const t=U.token();await pusat().execute('INSERT INTO sesi(id,akun_id,percetakan_id,habis,ip) VALUES(?,?,?,NOW()+INTERVAL ? DAY,?)',[U.sidik(t),a.id,D.length===1?D[0].pid:null,HARI,ip]);
 return t}
/* Satu-satunya sumber jawaban "ini percetakan mana": sesi di server, diperiksa ulang tiap permintaan. */
async function sesi(t){if(typeof t!=='string'||t.length!==43)return null;
 const[[s]]=await pusat().execute(`SELECT s.id sid,s.percetakan_id dipilih,a.id akun,a.nama,a.wa,a.wajib_ganti wajibGanti,TIMESTAMPDIFF(HOUR,NOW(),s.habis) sisaJam,p.id pid,p.kode,p.nama usaha,g.peran FROM sesi s JOIN akun a ON a.id=s.akun_id LEFT JOIN anggota g ON g.akun_id=a.id AND g.percetakan_id=s.percetakan_id AND g.aktif=1 LEFT JOIN percetakan p ON p.id=g.percetakan_id AND p.status='aktif' WHERE s.id=? AND s.habis>NOW()`,[U.sidik(t)]);
 if(s&&!s.pid)s.peran=null;return s||null}
const daftarUsaha=async a=>(await pusat().execute(USAHA,[a]))[0].map(({kode,nama,peran})=>({kode,nama,peran}));
/* Token sesi diganti saat pindah usaha, supaya tab lama tidak menulis ke usaha yang baru. */
async function pilih(s,kode){const[D]=await pusat().execute(USAHA,[s.akun]),p=D.find(x=>x.kode===kode);if(!p)throw new Salah(403,'Anda tidak terdaftar di percetakan itu.');
 const t=U.token();await pusat().execute('UPDATE sesi SET id=?,percetakan_id=? WHERE id=?',[U.sidik(t),p.pid,s.sid]);return t}
/* sesi yang masih dipakai diperpanjang, supaya pegawai tidak perlu login ulang tiap bulan */
async function perpanjang(s){if(s.sisaJam>=(HARI-1)*24)return false;await pusat().execute('UPDATE sesi SET habis=NOW()+INTERVAL ? DAY WHERE id=?',[HARI,s.sid]);return true}
const keluar=s=>pusat().execute('DELETE FROM sesi WHERE id=?',[s.sid]);
async function gantiSandi(s,lama,baru){U.sandiBaru(baru);const[[a]]=await pusat().execute('SELECT sandi FROM akun WHERE id=?',[s.akun]);
 if(!await U.cekSandi(lama,a.sandi))throw new Salah(400,'Kata sandi lama salah.');if(lama===baru)throw new Salah(400,'Kata sandi baru harus berbeda.');
 await pusat().execute('UPDATE akun SET sandi=?,wajib_ganti=0 WHERE id=?',[await U.hashSandi(baru),s.akun]);await pusat().execute('DELETE FROM sesi WHERE akun_id=? AND id<>?',[s.akun,s.sid])}
/* ---- pengguna di satu percetakan (dipanggil pemilik) ---- */
const daftarPengguna=async pid=>(await pusat().execute('SELECT g.id,a.nama,a.wa,g.peran,g.aktif FROM anggota g JOIN akun a ON a.id=g.akun_id WHERE g.percetakan_id=? ORDER BY g.id',[pid]))[0];
async function sandiAwal(k,akun){const p=U.sandiAcak();await k.execute('UPDATE akun SET sandi=?,wajib_ganti=1,gagal=0,kunci_sampai=NULL WHERE id=?',[await U.hashSandi(p),akun]);await k.execute('DELETE FROM sesi WHERE akun_id=?',[akun]);return p}
async function tambahAnggota(k,pid,w,nama,peran){
 let[[a]]=await k.execute('SELECT id,wajib_ganti FROM akun WHERE wa=? FOR UPDATE',[w]),sandi=null;
 if(!a){sandi=U.sandiAcak();const[r]=await k.execute('INSERT INTO akun(wa,nama,sandi) VALUES(?,?,?)',[w,nama,await U.hashSandi(sandi)]);a={id:r.insertId}}
 /* akun belum pernah diklaim orangnya: sandi awal lama dibuang supaya pembuat pertama tidak ikut bisa masuk */
 else if(a.wajib_ganti)sandi=await sandiAwal(k,a.id);
 await k.execute('INSERT INTO anggota(akun_id,percetakan_id,peran) VALUES(?,?,?)',[a.id,pid,peran]);return{akun:a.id,sandi}}
async function tambahPengguna(s,b){const w=U.wa(b.wa),n=U.teks(b.nama,'Nama',2,80);if(!PERAN.includes(b.peran))throw new Salah(400,'Pilih peran pengguna.');
 try{const h=await transaksi(pusat(),k=>tambahAnggota(k,s.pid,w,n,b.peran));await catat(`Pengguna ${n} (${b.peran}) ditambahkan`,s.pid,s.akun);return{sandi:h.sandi}}catch(e){if(e.code==='ER_DUP_ENTRY')throw new Salah(409,'Nomor WhatsApp itu sudah terdaftar di percetakan ini.');throw e}}
async function anggotaMilik(k,pid,id){const[[g]]=await k.execute('SELECT g.*,a.nama FROM anggota g JOIN akun a ON a.id=g.akun_id WHERE g.id=? AND g.percetakan_id=? FOR UPDATE',[+id||0,pid]);if(!g)throw new Salah(404,'Pengguna tidak ditemukan.');if(g.peran==='pemilik')throw new Salah(403,'Akun pemilik hanya bisa diubah pengelola.');return g}
async function ubahPengguna(s,id,b){await transaksi(pusat(),async k=>{const g=await anggotaMilik(k,s.pid,id);const pr=b.peran??g.peran,ak=b.aktif===undefined?g.aktif:b.aktif?1:0;if(!PERAN.includes(pr))throw new Salah(400,'Peran tidak dikenal.');
  await k.execute('UPDATE anggota SET peran=?,aktif=? WHERE id=?',[pr,ak,g.id]);if(!ak)await k.execute('DELETE FROM sesi WHERE akun_id=? AND percetakan_id=?',[g.akun_id,s.pid])});await catat(`Pengguna ${+id} diubah`,s.pid,s.akun)}
async function resetPengguna(s,id){const p=await transaksi(pusat(),async k=>{const g=await anggotaMilik(k,s.pid,id);const[[n]]=await k.execute('SELECT COUNT(*) n FROM anggota WHERE akun_id=?',[g.akun_id]);
  /* akun yang juga dipakai di percetakan lain tidak boleh direset dari sini, karena itu membuka percetakan lain */
  if(n.n>1)throw new Salah(403,'Nomor ini juga dipakai di percetakan lain. Kata sandinya hanya bisa dibuat ulang oleh pengelola.');return sandiAwal(k,g.akun_id)});await catat(`Kata sandi pengguna ${+id} dibuat ulang`,s.pid,s.akun);return p}
module.exports={HARI,masuk,sesi,perpanjang,daftarUsaha,pilih,keluar,gantiSandi,daftarPengguna,tambahPengguna,ubahPengguna,resetPengguna,tambahAnggota,sandiAwal,catat};
