/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
const express=require('express'),path=require('path'),{env,Salah}=require('./umum'),D=require('./db'),A=require('./akun'),P=require('./percetakan');
const AMAN=env('COOKIE_AMAN','1')==='1',KUE=AMAN?'__Host-dpi':'dpi',VERSI=require('../package.json').version;
const app=express();app.disable('x-powered-by');app.set('trust proxy',env('PROXY','loopback'));app.set('etag',false);
app.use((q,r,n)=>{r.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});if(AMAN)r.set('Strict-Transport-Security','max-age=31536000');n()});
app.get('/api/sehat',async(q,r)=>{await D.pusat().query('SELECT 1');r.json({ok:true,versi:VERSI})});
app.use('/api',(q,r,n)=>{r.set('Cache-Control','no-store');
 /* permintaan yang mengubah data hanya dari halaman kita sendiri */
 if(q.method!=='GET'){const a=q.get('origin');let h=null;try{h=new URL(a).host}catch{}if(h!==q.get('host'))throw new Salah(403,'Permintaan ditolak.');if(!q.is('application/json'))throw new Salah(415,'Format tidak didukung.')}n()});
const kecil=express.json({limit:'200kb'}),besar=express.json({limit:'1500kb'});app.use('/api',(q,r,n)=>(/^\/(pesanan\/\d+\/gambar|absen(\/(izin|lembur))?|pasang\/\d+\/foto|logo|impor\/\w+)$/.test(q.path)?besar:kecil)(q,r,n));app.use('/api',(q,r,n)=>{if(!q.body||typeof q.body!=='object'||Array.isArray(q.body))q.body={};n()});
const hitung=new Map();setInterval(()=>{const t=Date.now();for(const[k,v]of hitung)if(v.habis<t)hitung.delete(k)},60000).unref();
const batas=(nama,maks,menit)=>(q,r,n)=>{const k=nama+q.ip,t=Date.now();let v=hitung.get(k);if(!v||v.habis<t)hitung.set(k,v={n:0,habis:t+menit*60000});if(++v.n>maks)throw new Salah(429,'Terlalu banyak percobaan. Coba lagi nanti.');n()};
const kue=q=>(q.get('cookie')||'').split(/;\s*/).find(x=>x.startsWith(KUE+'='))?.slice(KUE.length+1);
const opsi={httpOnly:true,secure:AMAN,sameSite:'lax',path:'/'},pasang=(r,t)=>r.cookie(KUE,t,{...opsi,maxAge:A.HARI*864e5});
app.use('/api',async(q,r,n)=>{q.s=await A.sesi(kue(q));n()});
const login=(q,r,n)=>{if(!q.s)throw new Salah(401,'Silakan masuk dulu.','masuk');n()};
/* Mulai dari sini q.db adalah database percetakan milik sesi ini. Tidak ada bagian lain yang memilih database. */
const usaha=[login,async(q,r,n)=>{if(q.s.wajibGanti)throw new Salah(403,'Ganti kata sandi awal dulu.','ganti');if(!q.s.pid)throw new Salah(q.s.dipilih?403:409,q.s.dipilih?'Anda tidak lagi punya akses ke percetakan ini.':'Pilih usaha dulu.','pilih');q.db=await D.usaha(q.s.pid);
 D.pusat().execute('UPDATE percetakan SET terakhir_dipakai=NOW() WHERE id=? AND (terakhir_dipakai IS NULL OR terakhir_dipakai<NOW()-INTERVAL 5 MINUTE)',[q.s.pid]).catch(()=>{});n()}];
const peran=(...p)=>(q,r,n)=>{if(!p.includes(q.s.peran))throw new Salah(403,'Menu ini tidak dibuka untuk peran Anda.');n()};
const saya=async s=>({nama:s.nama,wa:s.wa,wajibGanti:!!s.wajibGanti,usaha:s.pid?{kode:s.kode,nama:s.usaha,peran:s.peran}:null,pilihan:await A.daftarUsaha(s.akun)});
app.post('/api/masuk',batas('masuk',+env('BATAS_MASUK','30'),15),async(q,r)=>{const t=await A.masuk(q.body.wa,q.body.sandi,q.ip);if(q.s)await A.keluar(q.s);pasang(r,t);r.json(await saya(await A.sesi(t)))});
app.get('/api/saya',login,async(q,r)=>{if(await A.perpanjang(q.s))pasang(r,kue(q));r.json(await saya(q.s))});
app.post('/api/pilih',login,async(q,r)=>{const t=await A.pilih(q.s,q.body.kode);pasang(r,t);r.json(await saya(await A.sesi(t)))});
app.post('/api/keluar',login,async(q,r)=>{await A.keluar(q.s);r.clearCookie(KUE,opsi);r.json({ok:true})});
app.post('/api/ganti-sandi',login,batas('ganti',+env('BATAS_GANTI','20'),15),async(q,r)=>{await A.gantiSandi(q.s,q.body.lama,q.body.baru);r.json({ok:true})});
app.post('/api/daftar',batas('daftar',+env('BATAS_DAFTAR','20'),60),async(q,r)=>{if(q.body.situs)return r.json({ditahan:true,no:'DFT-0000'});const{token,...h}=await P.daftar(q.body,q.ip);if(token)pasang(r,token);r.json(token?{...h,saya:await saya(await A.sesi(token))}:h)});
/* yang boleh dilihat siapa saja sebelum masuk */
app.get('/api/umum',async(q,r)=>r.json({bantuan:(await P.setelan()).bantuan_wa||''}));
app.get('/api/pengguna',usaha,peran('pemilik'),async(q,r)=>r.json(await A.daftarPengguna(q.s.pid)));
app.post('/api/pengguna',usaha,peran('pemilik'),async(q,r)=>r.status(201).json(await A.tambahPengguna(q.s,q.body)));
app.patch('/api/pengguna/:id',usaha,peran('pemilik'),async(q,r)=>{await A.ubahPengguna(q.s,q.params.id,q.body);r.json({ok:true})});
app.post('/api/pengguna/:id/sandi',usaha,peran('pemilik'),async(q,r)=>r.json({sandi:await A.resetPengguna(q.s,q.params.id)}));
require('./kerja')(app,usaha,batas);
app.use('/api',()=>{throw new Salah(404,'Alamat tidak ditemukan.')});
/* tampilan khusus HP dan tablet: data, login, dan aturan yang sama dengan versi PC */
app.get('/m',(q,r)=>r.sendFile(path.join(__dirname,'../public/m.html')));
/* halaman absen di HP, alamat tetap: jangan pernah diganti */
app.get(['/hp','/absen'],(q,r)=>q.path.toLowerCase().startsWith('/absen')?r.redirect(302,'/hp'):r.sendFile(path.join(__dirname,'../public/hp.html')));
/* AGPL pasal 13: pemakai situs boleh mengambil kode sumber versi yang sedang jalan. Dibuat oleh pasang/kemas-sumber.sh. */
app.get('/kode-sumber',(q,r,n)=>r.download(path.join(__dirname,'../kode-sumber.tar.gz'),`digital-printing-indonesia-${VERSI}.tar.gz`,e=>{if(e&&!r.headersSent)e.code==='ENOENT'?r.status(404).type('text').send('Paket kode sumber belum dibuat. Jalankan pasang/kemas-sumber.sh.'):n(e)}));
for(const h of['privasi','ketentuan'])app.get('/'+h,(q,r)=>r.sendFile(path.join(__dirname,`../public/${h}.html`)));
app.get('/qr.js',(q,r)=>r.type('js').sendFile(require.resolve('qrcode-generator'),{maxAge:'1d'}));
app.use(express.static(path.join(__dirname,'../public'),{maxAge:'5m'}));app.use((q,r)=>r.status(404).type('text').send('Halaman tidak ditemukan'));
app.use((e,q,r,n)=>{if(e instanceof Salah)return r.status(e.status).json({pesan:e.message,kode:e.kode});if(e.type==='entity.too.large'||e.type==='entity.parse.failed')return r.status(400).json({pesan:'Data tidak bisa dibaca.'});console.error(new Date().toISOString(),q.method,q.path,e);r.status(500).json({pesan:'Terjadi gangguan. Coba lagi.'})});
if(require.main===module){const s=app.listen(+env('PORT','3200'),env('ALAMAT','127.0.0.1'),()=>console.log('Digital Printing Indonesia',VERSI,'di',env('PORT','3200')));for(const x of['SIGTERM','SIGINT'])process.on(x,()=>s.close(async()=>{await D.tutup();process.exit(0)}))
 setInterval(()=>D.pusat().query('DELETE FROM sesi WHERE habis<NOW()').catch(()=>{}),36e5).unref()}
module.exports=app;
