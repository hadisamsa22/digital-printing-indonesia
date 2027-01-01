/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
/* Proses terpisah: mengirim tagihan otomatis. Satu pesan sekali jalan per percetakan, dengan jeda acak supaya nomor WA-nya tidak dianggap spam.
   Pesan yang nasibnya tidak pasti tidak pernah dikirim ulang sendiri: lebih baik diperiksa orang daripada pelanggan ditagih dua kali. */
const {env}=require('./umum'),D=require('./db'),T=require('./tagihan'),K=require('./kerja');
const AWAL='07:00',AKHIR='20:00',detik=j=>{const[h,m]=j.split(':');return h*3600+m*60},tunggu=(jam,ke)=>{const d=detik(ke)-detik(jam);return d>0?d:d+86400},jeda=()=>{const a=+env('JEDA_MIN','25'),b=+env('JEDA_MAKS','70');return a+Math.random()*(b-a)},tambah=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);
async function proses(pid,waktu){const db=await D.usaha(pid),s=await K.setelan(db),g=s.tagih,z={WIB:7,WITA:8,WIT:9}[s.toko.zona]||8,L=waktu||(()=>{const x=new Date(Date.now()+z*36e5).toISOString();return{hari:x.slice(0,10),jam:x.slice(11,16)}})(),besok=()=>Math.max(60,86400-detik(L.jam)+detik(g.jam)+Math.random()*600);
 await db.query("UPDATE tagihan_kirim SET status='gagal',ket='Tidak pasti terkirim. Periksa di WhatsApp sebelum menagih lagi' WHERE status='kirim' AND dikirim<NOW()-INTERVAL 10 MINUTE");await db.execute("UPDATE tagihan_kirim SET status='lewat',ket='Terlalu lama menunggu' WHERE status='siap' AND tanggal<?",[tambah(L.hari,-1)]);
 const token=await T.tokenWa(db,pid);if(!token)return 86400;
 const siang=L.jam>=AWAL&&L.jam<AKHIR;
 if(g.aktif&&siang&&L.jam>=g.jam){const[[m]]=await db.query("SELECT nilai FROM pengaturan WHERE kunci='tagih_hari'");if(!m||JSON.parse(m.nilai)!==L.hari){for(const p of await T.daftar(db,s,L.hari))if(p.perlu&&p.tagih&&p.wa)await db.execute("INSERT IGNORE INTO tagihan_kirim(kunci,pelanggan_id,jenis,tanggal,nilai,oleh) VALUES(?,?,'pengingat',?,?,'Otomatis')",[`auto:${p.id}:${L.hari}`,p.id,L.hari,p.sisa]);await T.simpan(db,'tagih_hari',L.hari)}}
 const[[n]]=await db.execute("SELECT COUNT(*) n FROM tagihan_kirim WHERE cara='fonnte' AND jenis<>'manual' AND status IN('terkirim','gagal','kirim') AND DATE(dikirim)=CURDATE()"),boleh=siang&&+n.n<g.harian;
 /* di luar jam kirim atau setelah batas harian, hanya kiriman yang ditekan orang yang jalan */
 const[[x]]=await db.query(`SELECT t.*,c.nama,c.wa,c.tagih,c.janji FROM tagihan_kirim t JOIN pelanggan c ON c.id=t.pelanggan_id WHERE t.status='siap' ${boleh?'':"AND t.jenis='manual'"} ORDER BY FIELD(t.jenis,'manual','kuitansi','invoice','pengingat'),t.id LIMIT 1`);
 if(!x){if(!siang)return tunggu(L.jam,AWAL)+Math.random()*300;return g.aktif&&L.jam<g.jam?tunggu(L.jam,g.jam)+Math.random()*300:besok()}
 const[a]=await db.execute("UPDATE tagihan_kirim SET status='kirim',dikirim=NOW() WHERE id=? AND status='siap'",[x.id]);if(!a.affectedRows)return 5;
 const selesai=(st,ket='',isi=null,nilai=x.nilai)=>db.execute('UPDATE tagihan_kirim SET status=?,ket=?,isi=?,nilai=? WHERE id=?',[st,String(ket).slice(0,200),isi,nilai,x.id]);
 const[[u]]=await D.pusat().execute('SELECT nama FROM percetakan WHERE id=?',[pid]),nama=T.usahaNama(s,u.nama);let isi,nilai=+x.nilai;
 /* dihitung ulang tepat sebelum dikirim, supaya yang baru saja lunas tidak ikut ditagih */
 if(x.jenis==='invoice')isi=await T.teksInvoice(db,s,nama,x.pesanan_id,L.jam);else if(x.jenis==='kuitansi')isi=await T.teksKuitansi(db,s,nama,x.pesanan_id,nilai,L.jam);
 else{const p=(await T.daftar(db,s,L.hari)).find(p=>p.id===x.pelanggan_id),oto=x.jenis==='pengingat';if(!p){await selesai('lewat','Sudah lunas');return 1}if(oto&&(!x.tagih||(x.janji&&x.janji>=L.hari))){await selesai('lewat',x.tagih?'Janji bayar':'Tidak ditagih otomatis');return 1}const sampai=oto?tambah(L.hari,g.sebelum):null,I=p.invoice.filter(i=>!sampai||i.tempo<=sampai);if(!I.length){await selesai('lewat','Sudah lunas');return 1}nilai=I.reduce((t,i)=>t+i.sisa,0);isi=T.teksTagihan(p,s,nama,L.jam,sampai)}
 if(!isi||!x.wa){await selesai('lewat',isi?'Nomor WA kosong':'Pesanan dibatalkan');return 1}
 const h=await T.fonnte('/send',token,{target:x.wa,message:isi,countryCode:'62',connectOnly:'true'});
 if(h.ok){await selesai('terkirim','',isi,nilai);await db.query("DELETE FROM pengaturan WHERE kunci='wa_masalah'");return jeda()}
 if(h.pasti&&(h.akun||h.sambungan)){/* akun WA bermasalah: pesannya belum keluar, tunggu lalu coba lagi */await selesai('siap',h.pesan);await T.simpan(db,'wa_masalah',{pesan:h.pesan,waktu:L.hari+' '+L.jam});return h.sambungan?600:3600}
 await selesai('gagal',h.pasti?h.pesan:h.pesan+'. Tidak pasti terkirim',isi,nilai);return jeda()}
async function putaran(){const[R]=await D.pusat().query("SELECT j.percetakan_id id FROM jadwal_tagih j JOIN percetakan p ON p.id=j.percetakan_id AND p.status='aktif' WHERE j.berikut<=NOW() ORDER BY j.berikut LIMIT 20");
 for(const{id}of R){const[a]=await D.pusat().execute('UPDATE jadwal_tagih SET berikut=NOW()+INTERVAL 5 MINUTE WHERE percetakan_id=? AND berikut<=NOW()',[id]);if(!a.affectedRows)continue;let d=600;try{d=await proses(id)}catch(e){console.error(new Date().toISOString(),'percetakan',id,e.message)}
  /* bila ada kiriman baru saat sedang bekerja, jadwalnya sudah dimajukan dan tidak ditimpa */
  await D.pusat().execute('UPDATE jadwal_tagih SET berikut=NOW()+INTERVAL ? SECOND WHERE percetakan_id=? AND berikut>NOW()',[Math.max(1,Math.round(d)),id])}return R.length}
module.exports={proses,putaran};
if(require.main===module){let henti=false;for(const x of['SIGTERM','SIGINT'])process.on(x,()=>henti=true);(async()=>{console.log('Penagih siap');while(!henti){try{await putaran()}catch(e){console.error(e.message)}for(let i=0;i<5&&!henti;i++)await new Promise(r=>setTimeout(r,1000))}await D.tutup()})()}
