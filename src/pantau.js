/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
/* Pemantau: berjalan di proses panel, tiap 5 menit. Keadaan disimpan di dpi_panel supaya restart tidak mengirim peringatan ganda.
   Bila seluruh server mati, pemantau ini ikut mati. Karena itu alamat umum tetap perlu dipantau dari luar. */
const fs=require('fs'),tls=require('tls'),U=require('./umum'),{env,Salah}=U,{pusat}=require('./db');
const q=async(s,v)=>(await pusat().execute(s,v))[0],ambil=async()=>Object.fromEntries((await q('SELECT kunci,nilai FROM dpi_panel.setelan')).map(x=>[x.kunci,x.nilai])),tulis=(k,v)=>q('INSERT INTO dpi_panel.setelan(kunci,nilai) VALUES(?,?) ON DUPLICATE KEY UPDATE nilai=VALUES(nilai)',[k,v]);
const masalah=()=>q('SELECT kunci,pesan,sejak FROM dpi_panel.masalah ORDER BY sejak'),lihat=async()=>{const s=await ambil();return{token:!!s.tg_token,chat:s.tg_chat||'',tempo:s.tempo||''}};
/* hasil: '' bila terkirim, selain itu alasannya. Token tidak pernah ikut tertulis di alasan atau catatan. */
async function tg(token,chat,teks){try{const r=await fetch(`${env('TG_API','https://api.telegram.org')}/bot${token}/sendMessage`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chat,text:teks}),signal:AbortSignal.timeout(15000)}),d=await r.json().catch(()=>({}));if(d.ok)return'';return r.status===401||r.status===404?'Token bot tidak dikenal Telegram.':/chat not found/i.test(d.description||'')?'ID chat tidak ditemukan. Buka botnya di Telegram, tekan Mulai, lalu coba lagi.':'Telegram menolak: '+String(d.description||r.status).slice(0,120)}catch{return'Telegram tidak bisa dihubungi dari server.'}}
async function kirim(teks){const s=await ambil();if(!s.tg_token||!s.tg_chat)return'Telegram belum disambungkan.';return tg(U.buka(s.tg_token,'telegram'),s.tg_chat,teks)}
async function simpan(b){if(b.lepas===true){await q("DELETE FROM dpi_panel.setelan WHERE kunci IN('tg_token','tg_chat')");return}
 const s=await ambil(),t=String(b.token??'').trim(),c=String(b.chat??'').trim(),d=String(b.tempo??'').trim();
 if(d&&(!/^\d{4}-\d\d-\d\d$/.test(d)||isNaN(Date.parse(d))))throw new Salah(400,'Tanggal jatuh tempo belum benar.');if(t&&!/^\d{5,15}:[\w-]{30,60}$/.test(t))throw new Salah(400,'Bentuk token bot belum benar.');if(c&&!/^-?\d{4,20}$/.test(c))throw new Salah(400,'ID chat harus berupa angka.');
 const token=t||(s.tg_token?U.buka(s.tg_token,'telegram'):'');if(token&&!c)throw new Salah(400,'ID chat harus diisi.');if(c&&!token)throw new Salah(400,'Token bot harus diisi.');
 if(token&&(t||c!==s.tg_chat)){const h=await tg(token,c,'Peringatan server Digital Printing Indonesia sudah tersambung ke sini.');if(h)throw new Salah(400,h);await tulis('tg_token',U.rahasiakan(token,'telegram'));await tulis('tg_chat',c)}
 await tulis('tempo',d)}
/* ---- pemeriksaan: null = baik, teks = masalahnya ---- */
const hidup=async u=>{for(let i=0;i<2;i++){try{const r=await fetch(u,{signal:AbortSignal.timeout(8000)});if(r.ok)return true}catch{}if(!i)await new Promise(r=>setTimeout(r,+env('JEDA_ULANG','5000')))}return false};
const sertifikat=h=>new Promise((ya,tdk)=>{const s=tls.connect({host:h,port:443,servername:h,timeout:8000},()=>{const d=(Date.parse(s.getPeerCertificate().valid_to)-Date.now())/864e5;s.destroy();ya(d)});s.on('timeout',()=>s.destroy(new Error('lama')));s.on('error',tdk)});
const nf=n=>Math.max(0,Math.floor(n)),hariIni=()=>new Date(Date.now()+288e5).toISOString().slice(0,10);
const PERIKSA={
web:async()=>await hidup(env('CEK_WEB','http://127.0.0.1:3200/api/sehat'))?null:'Aplikasi web tidak menjawab.',
disk:()=>{const d=fs.statfsSync('/'),p=d.bavail/d.blocks*100;return p<15?`Disk server tinggal ${nf(p)} persen.`:null},
memori:()=>{const m=fs.readFileSync('/proc/meminfo','utf8'),a=k=>+m.match(new RegExp(k+':\\s+(\\d+)'))[1],p=a('MemAvailable')/a('MemTotal')*100;return p<8?`Memori server tinggal ${nf(p)} persen.`:null},
cadangan:()=>{const b=env('BERKAS_CADANGAN','/status/cadangan');if(fs.existsSync(b+'-gagal'))return'Cadangan terakhir gagal. Periksa cadangan/log di server.';let j;try{j=(Date.now()-fs.statSync(b).mtimeMs)/36e5}catch{return'Belum ada cadangan yang tercatat.'}return j>26?`Cadangan terakhir sudah ${nf(j)} jam yang lalu.`:null},
penagih:async()=>+(await q("SELECT COUNT(*) n FROM jadwal_tagih j JOIN percetakan p ON p.id=j.percetakan_id AND p.status='aktif' WHERE j.berikut<NOW()-INTERVAL 30 MINUTE"))[0].n?'Pengirim tagihan otomatis berhenti bekerja.':null,
pekerja:async()=>+(await q("SELECT COUNT(*) n FROM antrian WHERE status IN('baru','jalan') AND dibuat<NOW()-INTERVAL 5 MINUTE"))[0].n?'Pembuat akun percetakan berhenti bekerja.':null,
sertifikat:async()=>{const P=[];for(const h of env('CEK_ALAMAT','').split(',').filter(Boolean)){try{const d=await sertifikat(h).catch(()=>new Promise(r=>setTimeout(r,+env('JEDA_ULANG','5000'))).then(()=>sertifikat(h)));if(d<14)P.push(`Sertifikat ${h} habis ${nf(d)} hari lagi.`)}catch{P.push(`Alamat ${h} tidak bisa dibuka lewat https.`)}}return P.join(' ')||null},
tempo:async()=>{const t=(await ambil()).tempo;if(!t)return null;const n=Math.round((Date.parse(t)-Date.parse(hariIni()))/864e5);return n>10?null:n>0?`Server jatuh tempo ${n} hari lagi (${t}). Perpanjang sebelum itu.`:`Server sudah jatuh tempo (${t}). Perpanjang, lalu ubah tanggalnya di panel.`}};
const ULANG={web:1};/* jam antara pengingat, selain ini 24 */
async function putaran(P=PERIKSA){const L=Object.fromEntries((await q('SELECT *,TIMESTAMPDIFF(MINUTE,sejak,NOW()) lama,dikirim IS NULL OR dikirim<NOW()-INTERVAL IF(kunci=\'web\','+ULANG.web+',24) HOUR perlu FROM dpi_panel.masalah')).map(x=>[x.kunci,x]));
 for(const[k,f]of Object.entries(P)){let p;try{p=await f()}catch(e){console.error('pantau',k,e.message);continue}
  const l=L[k];if(p){p=p.slice(0,300);if(!l)await q('INSERT IGNORE INTO dpi_panel.masalah(kunci,pesan) VALUES(?,?)',[k,p]);else if(l.pesan!==p)await q('UPDATE dpi_panel.masalah SET pesan=? WHERE kunci=?',[p,k]);
   if((!l||+l.perlu)&&!await kirim('⚠️ Digital Printing Indonesia\n'+p))await q('UPDATE dpi_panel.masalah SET dikirim=NOW() WHERE kunci=?',[k])}
  else if(l){/* kabar pulih hanya bila peringatannya pernah sampai; bila gagal terkirim, dicoba lagi putaran berikutnya */if(l.dikirim&&await kirim(`✅ Digital Printing Indonesia\nSudah normal: ${l.pesan}\nLamanya sekitar ${l.lama} menit.`)&&(await lihat()).token)continue;await q('DELETE FROM dpi_panel.masalah WHERE kunci=?',[k])}}}
function mulai(){if(env('PANTAU','1')!=='1')return;let j=false;const p=async()=>{if(j)return;j=true;try{await putaran()}catch(e){console.error('pantau',e.message)}finally{j=false}};setTimeout(p,9e4).unref();setInterval(p,3e5).unref()}
module.exports={masalah,lihat,simpan,kirim,putaran,mulai,PERIKSA};
