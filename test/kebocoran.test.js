'use strict';
const {test,before,after}=require('node:test'),t=require('node:assert/strict'),mysql=require('mysql2/promise');
const B='http://localhost:'+process.env.PORT,U=require('../src/umum'),P=require('../src/percetakan'),D=require('../src/db');
class Orang{constructor(){this.k=''}async j(m,j,b,h={}){const r=await fetch(B+'/api'+j,{method:m,headers:{...(m=='GET'?{}:{'Content-Type':'application/json',Origin:B}),...(this.k?{Cookie:this.k}:{}),...h},body:m=='GET'?undefined:JSON.stringify(b||{})});for(const c of r.headers.getSetCookie())this.k=c.split(';')[0];return{s:r.status,d:await r.json()}}
 g(j){return this.j('GET',j)}p(j,b,h){return this.j('POST',j,b,h)}u(j,b){return this.j('PATCH',j,b)}}
const T=[];let akar;const SANDI='rahasia-uji-1';
async function siap(w,awal,baru=SANDI){const o=new Orang;t.equal((await o.p('/masuk',{wa:w,sandi:awal})).s,200);t.equal((await o.g('/pelanggan')).d.kode,'ganti');t.equal((await o.p('/ganti-sandi',{lama:awal,baru})).s,200);return o}
before(async()=>{akar=await mysql.createConnection({socketPath:process.env.DB_SOCK,user:'root'});
 for(let i=1;i<=3;i++){const w='0812000000'+i+'0',r=await new Orang().p('/daftar',{nama:'Percetakan '+i,kota:'Kota Contoh',pemilik:'Pemilik '+i,wa:w,jenis:['Cetak A3+']});t.equal(r.s,200);t.ok(r.d.sandi,JSON.stringify(r.d));const o=await siap(w,r.d.sandi);
  for(let n=1;n<=5;n++)t.equal((await o.p('/pelanggan',{nama:`RAHASIA-${i} no ${n}`,wa:'08110000000'+i})).s,201);T.push({i,w,o,kode:r.d.kode})}});
after(async()=>{await akar.end();await D.tutup()});
const milik=(d,i)=>{t.ok(d.length>0);for(const p of d)t.ok(p.nama.startsWith(`RAHASIA-${i} `),`${p.nama} terlihat di percetakan ${i}`)};

test('tiap percetakan hanya melihat datanya sendiri',async()=>{for(const x of T){const r=await x.o.g('/pelanggan');t.equal(r.d.length,5);milik(r.d,x.i)}});
test('nomor data yang sama selalu membuka milik sendiri',async()=>{for(const x of T)for(let id=1;id<=5;id++)milik([(await x.o.g('/pelanggan/'+id)).d],x.i);t.equal((await T[0].o.g('/pelanggan/999')).s,404)});
test('titipan nama percetakan atau database di permintaan diabaikan',async()=>{const x=T[0],y=T[1];
 for(const q of[`?kode=${y.kode}`,`?percetakan_id=2`,`?db=dpi_pct_0002`])milik((await x.o.g('/pelanggan'+q)).d,1);
 const r=await x.o.p('/pelanggan',{nama:'RAHASIA-1 titip',kode:y.kode,pid:2,percetakan_id:2,db:'dpi_pct_0002'},{'X-Percetakan':y.kode,'X-Forwarded-Host':'x'});t.equal(r.s,201);
 milik((await y.o.g('/pelanggan')).d,2);t.equal((await y.o.g('/pelanggan')).d.length,5);t.equal((await x.o.g('/pelanggan')).d.length,6)});
test('tidak bisa memilih percetakan yang bukan miliknya',async()=>{for(const k of[T[1].kode,'PCT-9999',null,{$ne:1},["PCT-0002"]]){const r=await T[0].o.p('/pilih',{kode:k});t.equal(r.s,403)}milik((await T[0].o.g('/pelanggan')).d,1)});
test('mengubah data hanya mengenai database sendiri',async()=>{await T[0].o.u('/pelanggan/2',{nama:'RAHASIA-1 diubah'});milik([(await T[1].o.g('/pelanggan/2')).d],2);t.equal((await T[1].o.g('/pelanggan/2')).d.nama,'RAHASIA-2 no 2')});
test('600 permintaan bersamaan dari tiga percetakan tidak pernah tertukar',async()=>{const a=[];for(let n=0;n<600;n++){const x=T[n%3];a.push((n%5?x.o.g('/pelanggan'):x.o.g('/pelanggan/'+(1+n%5))).then(r=>{t.equal(r.s,200);milik([].concat(r.d),x.i)}))}await Promise.all(a)});
test('akun database satu percetakan ditolak di database lain dan di pusat',async()=>{const[R]=await akar.query('SELECT id,db_user,db_sandi FROM dpi_pusat.percetakan WHERE status="aktif"');t.ok(R.length>=3);
 for(const r of R){const k=await mysql.createConnection({host:'127.0.0.1',port:+process.env.DB_PORT,user:r.db_user,password:U.buka(r.db_sandi,r.id)});
  await k.query(`SELECT * FROM dpi_pct_000${r.id}.pelanggan`);for(const l of R)if(l.id!=r.id)await t.rejects(k.query(`SELECT * FROM dpi_pct_000${l.id}.pelanggan`),/denied/);
  await t.rejects(k.query('SELECT * FROM dpi_pusat.akun'),/denied/);await t.rejects(k.query('SELECT * FROM mysql.global_priv'),/denied/);await t.rejects(k.query(`DROP TABLE dpi_pct_000${r.id}.pelanggan`),/denied/);await t.rejects(k.query('CREATE DATABASE coba'),/denied/);
  const[[s]]=await k.query("SELECT GROUP_CONCAT(schema_name) x FROM information_schema.schemata");t.equal(s.x.split(',').filter(x=>x.startsWith('dpi')).join(),`dpi_pct_000${r.id}`);await k.end()}});
test('aplikasi web tidak bisa membuat atau membuka database percetakan dengan akun pusat',async()=>{const p=D.pusat();for(const q of['CREATE DATABASE dpi_pct_0099','DROP DATABASE dpi_pct_0001','SELECT * FROM dpi_pct_0001.pelanggan',"CREATE USER x@localhost IDENTIFIED BY 'x'"])await t.rejects(p.query(q),/denied/)});
test('sandi database yang ditukar antar baris tidak bisa dibuka',async()=>{const[[a]]=await akar.query('SELECT db_sandi FROM dpi_pusat.percetakan WHERE id=1');t.throws(()=>U.buka(a.db_sandi,2));
 const[[b]]=await akar.query('SELECT db_nama,db_user,db_sandi FROM dpi_pusat.percetakan WHERE id=2');await akar.query('UPDATE dpi_pusat.percetakan SET db_nama=NULL,db_user=NULL WHERE id=2');await akar.query("UPDATE dpi_pusat.percetakan SET db_nama='tukar',db_user='tukar' WHERE id=1");
 await D.lepas(1);await t.rejects(D.usaha(1),/tidak aktif/);await akar.query("UPDATE dpi_pusat.percetakan SET db_nama='dpi_pct_0001',db_user='dpi_pct_0001' WHERE id=1");await akar.query('UPDATE dpi_pusat.percetakan SET db_nama=?,db_user=? WHERE id=2',[b.db_nama,b.db_user])});
test('database yang isinya milik percetakan lain ditolak saat dibuka',async()=>{await D.lepas(3);await akar.query("UPDATE dpi_pct_0003.identitas SET kode='PCT-0001'");await t.rejects(D.usaha(3),/bukan PCT-0003/);await akar.query("UPDATE dpi_pct_0003.identitas SET kode='PCT-0003'");await D.usaha(3)});

test('peran dibatasi, dan pegawai tidak bisa membuka percetakan lain',async()=>{const p=T[0].o,r=await p.p('/pengguna',{nama:'Kasir Satu',wa:'081300000001',peran:'kasir'});t.equal(r.s,201);const k=await siap('081300000001',r.d.sandi);milik((await k.g('/pelanggan')).d,1);t.equal((await k.g('/pengguna')).s,403);t.equal((await k.p('/pengguna',{nama:'xx',wa:'081300000009',peran:'kasir'})).s,403);t.equal((await k.p('/pilih',{kode:T[1].kode})).s,403);
 const o=await p.p('/pengguna',{nama:'Operator',wa:'081300000002',peran:'operator'}),q=await siap('081300000002',o.d.sandi);t.equal((await q.g('/pelanggan')).s,403);
 t.equal((await p.p('/pengguna',{nama:'Naik',wa:'081300000003',peran:'pemilik'})).s,400)});
test('pemilik tidak bisa mengubah pengguna percetakan lain',async()=>{const L=(await T[0].o.g('/pengguna')).d;for(const g of L){t.equal((await T[1].o.u('/pengguna/'+g.id,{aktif:false})).s,404);t.equal((await T[1].o.p(`/pengguna/${g.id}/sandi`)).s,404)}t.deepEqual((await T[0].o.g('/pengguna')).d,L)});
test('mencabut akses langsung berlaku tanpa menunggu login ulang',async()=>{const p=T[0].o,k=new Orang;await k.p('/masuk',{wa:'081300000001',sandi:SANDI});t.equal((await k.g('/pelanggan')).s,200);const g=(await p.g('/pengguna')).d.find(x=>x.wa=='081300000001');t.equal((await p.u('/pengguna/'+g.id,{aktif:false})).s,200);t.ok([401,403].includes((await k.g('/pelanggan')).s));t.equal((await k.p('/masuk',{wa:'081300000001',sandi:SANDI})).s,403);await p.u('/pengguna/'+g.id,{aktif:true})});
test('satu nomor di dua percetakan: harus memilih, dan tidak bisa direset salah satunya',async()=>{const r=await T[1].o.p('/pengguna',{nama:'Kasir Satu',wa:'+62 813-0000-0001',peran:'kasir'});t.equal(r.s,201);t.equal(r.d.sandi,null);
 const k=new Orang,m=await k.p('/masuk',{wa:'081300000001',sandi:SANDI});t.equal(m.d.usaha,null);t.equal(m.d.pilihan.length,2);t.equal((await k.g('/pelanggan')).d.kode,'pilih');
 await k.p('/pilih',{kode:T[1].kode});milik((await k.g('/pelanggan')).d,2);const lama=k.k;await k.p('/pilih',{kode:T[0].kode});milik((await k.g('/pelanggan')).d,1);
 const tab=new Orang;tab.k=lama;t.equal((await tab.g('/pelanggan')).s,401);
 for(const x of[T[0],T[1]]){const g=(await x.o.g('/pengguna')).d.find(x=>x.wa=='081300000001');t.equal((await x.o.p(`/pengguna/${g.id}/sandi`)).s,403)}});
test('nomor yang didaftarkan orang lain tidak bisa dipakai masuk ke percetakan pemilik aslinya',async()=>{/* percetakan 1 mendaftarkan nomor korban dan tahu sandinya */
 const r=await T[0].o.p('/pengguna',{nama:'Korban',wa:'081400000001',peran:'kasir'}),jahat=await siap('081400000001',r.d.sandi,'dikuasai-jahat');
 const d=await new Orang().p('/daftar',{nama:'Percetakan Korban',kota:'Bima',pemilik:'Korban',wa:'081400000001'});t.equal(d.d.ditahan,true);const h=await P.setujui(+d.d.no.slice(4));t.ok(h.sandi);
 t.equal((await jahat.g('/saya')).s,401);t.equal((await new Orang().p('/masuk',{wa:'081400000001',sandi:'dikuasai-jahat'})).s,401);
 const g=(await T[0].o.g('/pengguna')).d.find(x=>x.wa=='081400000001');t.equal((await T[0].o.p(`/pengguna/${g.id}/sandi`)).s,403)});
test('percetakan yang dinonaktifkan langsung tertutup, yang lain tetap jalan',async()=>{await P.aktifkan(T[2].kode,false);t.equal((await T[2].o.g('/pelanggan')).s,403);t.equal((await T[2].o.p('/masuk',{wa:T[2].w,sandi:SANDI})).s,403);t.equal((await T[0].o.g('/pelanggan')).s,200);await P.aktifkan(T[2].kode,true);milik((await T[2].o.g('/pelanggan')).d,3)});

test('sesi palsu, kosong, atau habis ditolak',async()=>{const o=new Orang;t.equal((await o.g('/pelanggan')).s,401);for(const k of['dpi=x','dpi='+'a'.repeat(43),"dpi=' OR 1=1 -- "]){o.k=k;t.equal((await o.g('/pelanggan')).s,401)}
 const k=new Orang;await k.p('/masuk',{wa:T[0].w,sandi:SANDI});const id=U.sidik(k.k.slice(4));await akar.query('UPDATE dpi_pusat.sesi SET habis=NOW()-INTERVAL 1 DAY WHERE id=?',[id]);t.equal((await k.g('/pelanggan')).s,401)});
test('keluar dan ganti sandi mematikan sesi lama',async()=>{const a=new Orang,b=new Orang;for(const o of[a,b])await o.p('/masuk',{wa:T[2].w,sandi:SANDI});const ka=a.k;await a.p('/keluar');a.k=ka;t.equal((await a.g('/saya')).s,401);
 t.equal((await b.p('/ganti-sandi',{lama:'salah',baru:'kata-baru-123'})).s,400);t.equal((await b.p('/ganti-sandi',{lama:SANDI,baru:'pendek'})).s,400);t.equal((await b.p('/ganti-sandi',{lama:SANDI,baru:'kata-baru-123'})).s,200);t.equal((await T[2].o.g('/saya')).s,401);t.equal((await b.g('/pelanggan')).s,200)});
test('salah sandi lima kali mengunci akun sementara',async()=>{const o=new Orang;for(let i=0;i<5;i++)t.equal((await o.p('/masuk',{wa:T[1].w,sandi:'salah'+i})).s,401);t.equal((await o.p('/masuk',{wa:T[1].w,sandi:SANDI})).s,429);await akar.query('UPDATE dpi_pusat.akun SET kunci_sampai=NULL');t.equal((await o.p('/masuk',{wa:T[1].w,sandi:SANDI})).s,200)});
test('permintaan dari situs lain dan isian berbahaya ditolak',async()=>{const o=T[0].o;t.equal((await o.p('/pelanggan',{nama:'dari luar'},{Origin:'https://jahat.example'})).s,403);t.equal((await o.p('/pelanggan',{nama:'form'},{'Content-Type':'text/plain'})).s,415);
 for(const w of["' OR '1'='1",{a:1},['081200000010'],null])t.equal((await new Orang().p('/masuk',{wa:w,sandi:{$gt:''}})).s,401);
 const n="RAHASIA-1 '); DROP TABLE pelanggan; --";t.equal((await o.p('/pelanggan',{nama:n})).s,201);t.ok((await o.g('/pelanggan')).d.some(x=>x.nama==n));t.equal((await o.g("/pelanggan/1%20OR%201=1")).s,404)});
test('pendaftaran: nomor ganda dan batas harian ditahan, juga bila bersamaan',async()=>{await akar.query("UPDATE dpi_pusat.setelan SET nilai='6' WHERE kunci='oto_maks'");
 const a=await Promise.all([1,2,3,4,5].map(i=>new Orang().p('/daftar',{nama:'Serentak '+i,pemilik:'Orang '+i,wa:i<3?'081500000001':'08150000000'+i})));t.ok(a.every(r=>r.s==200));const jadi=a.filter(r=>r.d.sandi);t.equal(jadi.length,3);
 const[[n]]=await akar.query("SELECT COUNT(*) n FROM dpi_pusat.anggota g JOIN dpi_pusat.akun a ON a.id=g.akun_id WHERE a.wa='081500000001'");t.ok(n.n<=1)});
test('penyiapan yang gagal tidak meninggalkan sisa',async()=>{const[[x]]=await akar.query("SELECT MAX(id)+1 n FROM dpi_pusat.percetakan"),db='dpi_pct_'+String(x.n).padStart(4,'0');await akar.query('CREATE DATABASE '+db);await akar.query(`CREATE TABLE ${db}.penting(a INT)`);
 await akar.query("UPDATE dpi_pusat.setelan SET nilai='99' WHERE kunci='oto_maks'");const r=await new Orang().p('/daftar',{nama:'Akan gagal',pemilik:'Orang',wa:'081600000001'});t.equal(r.d.ditahan,true);
 const[[p]]=await akar.query('SELECT status FROM dpi_pusat.percetakan WHERE id=?',[x.n]);t.equal(p.status,'gagal');const[[a]]=await akar.query("SELECT COUNT(*) n FROM dpi_pusat.akun WHERE wa='081600000001'");t.equal(a.n,0);const[tb]=await akar.query('SHOW TABLES FROM '+db);t.equal(tb.length,1,'database yang sudah ada tidak boleh terhapus')});
