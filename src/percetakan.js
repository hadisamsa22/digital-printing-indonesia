/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
const U=require('./umum'),{Salah}=U,{pusat,transaksi,lepas,usaha}=require('./db'),A=require('./akun');
const setelan=async()=>Object.fromEntries((await pusat().query('SELECT * FROM setelan'))[0].map(x=>[x.kunci,x.nilai]));
/* Buat percetakan: baris pusat, tugas untuk pekerja, lalu akun pemilik. Gagal di mana pun, tidak ada sisa. */
async function buat({nama,kota,pemilik,wa}){
 const[r]=await pusat().execute('INSERT INTO percetakan(nama,kota) VALUES(?,?)',[nama,kota]),id=r.insertId,kode=U.kodeDari(id);await pusat().execute('UPDATE percetakan SET kode=? WHERE id=?',[kode,id]);
 const[t]=await pusat().execute("INSERT INTO antrian(jenis,percetakan_id) VALUES('buat',?)",[id]);let st='baru';
 for(let i=0;i<150&&(st==='baru'||st==='jalan');i++){await new Promise(r=>setTimeout(r,200));[[{status:st}]]=await pusat().execute('SELECT status FROM antrian WHERE id=?',[t.insertId])}
 if(st!=='selesai'){await pusat().execute("UPDATE percetakan SET status='gagal' WHERE id=? AND status='menyiapkan'",[id]);throw new Salah(503,'Penyiapan belum berhasil. Coba lagi beberapa menit lagi.')}
 try{const h=await transaksi(pusat(),async k=>{const[[m]]=await k.execute("SELECT COUNT(*) n,(SELECT COUNT(*) FROM akun WHERE wa=?) ada FROM anggota g JOIN akun a ON a.id=g.akun_id WHERE a.wa=? AND g.peran='pemilik'",[wa,wa]),x=await A.tambahAnggota(k,id,wa,pemilik,'pemilik');
  /* nomor yang selama ini hanya didaftarkan orang lain sebagai pegawai: calon pemilik mendapat kata sandi baru */
  if(m.ada&&!m.n&&!x.sandi)x.sandi=await A.sandiAwal(k,x.akun);return x});await A.catat(`Percetakan ${kode} ${nama} dibuat`,id);return{id,kode,sandi:h.sandi}}
 catch(e){await pusat().execute("UPDATE percetakan SET status='gagal' WHERE id=?",[id]);throw e}}
async function daftar(b,ip){
 const sendiri=b.sandi===undefined||b.sandi===''?null:U.sandiBaru(b.sandi),zona=['WIB','WITA','WIT'].includes(b.zona)?b.zona:null,d={nama:U.teks(b.nama,'Nama percetakan',3,100),kota:U.teks(b.kota,'Kota',0,80),pemilik:U.teks(b.pemilik,'Nama pemilik',2,80),wa:U.wa(b.wa),pegawai:Math.min(999,Math.max(1,Math.floor(+b.pegawai)||1)),jenis:U.teks(Array.isArray(b.jenis)?b.jenis.join(', '):'','Jenis pekerjaan',0,200)};
 const s=await setelan();
 const h=await transaksi(pusat(),async k=>{/* satu pendaftaran pada satu waktu, supaya batas harian dan nomor ganda tidak lolos bersamaan */
  await k.query("SELECT nilai FROM setelan WHERE kunci='oto_maks' FOR UPDATE");
  const[[x]]=await k.execute("SELECT (SELECT COUNT(*) FROM akun WHERE wa=?) akun,(SELECT COUNT(*) FROM pendaftar WHERE wa=? AND status<>'ditolak') lama,(SELECT COUNT(*) FROM pendaftar WHERE otomatis=1 AND dibuat>=CURDATE()) hari",[d.wa,d.wa]);
  const al=s.terima_baru!=='1'?'Pendaftaran baru sedang ditutup':s.oto!=='1'?'Pembuatan otomatis dimatikan':x.akun||x.lama?'Nomor WA sudah pernah dipakai':+s.oto_maks&&x.hari>=+s.oto_maks?'Batas akun otomatis hari ini tercapai':'';
  const[r]=await k.execute('INSERT INTO pendaftar(nama,kota,pemilik,wa,pegawai,jenis,status,alasan,otomatis,ip) VALUES(?,?,?,?,?,?,?,?,?,?)',[d.nama,d.kota,d.pemilik,d.wa,d.pegawai,d.jenis,'menunggu',al,al?0:1,ip]);return{id:r.insertId,al}});
 const no='DFT-'+String(h.id).padStart(4,'0');if(h.al)return{ditahan:true,no};
 try{const p=await buat(d);await pusat().execute("UPDATE pendaftar SET status='dibuat' WHERE id=?",[h.id]);if(zona)await(await usaha(p.id)).execute("INSERT IGNORE INTO pengaturan(kunci,nilai) VALUES('toko',?)",[JSON.stringify({zona})]);
  /* kata sandi pilihan pendaftar hanya dipasang ke akun yang baru saja dibuat di sini, lalu langsung masuk */
  if(sendiri&&p.sandi){await pusat().execute('UPDATE akun SET sandi=?,wajib_ganti=0 WHERE wa=? AND wajib_ganti=1',[await U.hashSandi(sendiri),d.wa]);return{no,kode:p.kode,token:await A.masuk(d.wa,sendiri,ip)}}return{no,kode:p.kode,sandi:p.sandi}}
 catch(e){await pusat().execute("UPDATE pendaftar SET alasan='Penyiapan otomatis gagal' WHERE id=?",[h.id]);console.error(e);return{ditahan:true,no}}}
/* ---- dipakai pengelola ---- */
async function setujui(id){const[r]=await pusat().execute("UPDATE pendaftar SET status='dibuat' WHERE id=? AND status='menunggu'",[id]);if(!r.affectedRows)throw new Salah(404,'Pendaftar tidak menunggu.');const[[d]]=await pusat().execute('SELECT * FROM pendaftar WHERE id=?',[id]);try{return await buat(d)}catch(e){await pusat().execute("UPDATE pendaftar SET status='menunggu' WHERE id=?",[id]);throw e}}
async function aktifkan(kode,ya){const[r]=await pusat().execute('UPDATE percetakan SET status=? WHERE kode=? AND status=?',[ya?'aktif':'nonaktif',kode,ya?'nonaktif':'aktif']);if(!r.affectedRows)throw new Salah(404,'Percetakan tidak ditemukan atau statusnya sudah begitu.');const[[p]]=await pusat().execute('SELECT id FROM percetakan WHERE kode=?',[kode]);await lepas(p.id);await A.catat(`${kode} ${ya?'diaktifkan':'dinonaktifkan'}`,p.id)}
async function resetWa(w){return transaksi(pusat(),async k=>{const[[a]]=await k.execute('SELECT id FROM akun WHERE wa=?',[U.wa(w)]);if(!a)throw new Salah(404,'Akun tidak ditemukan.');return A.sandiAwal(k,a.id)})}
module.exports={buat,daftar,setujui,aktifkan,resetWa,setelan};
