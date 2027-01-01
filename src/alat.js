/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
/* Alat pengelola sementara, sampai panel siap: node src/alat.js <perintah> */
const P=require('./percetakan'),D=require('./db'),[,,p,...a]=process.argv;
const K={daftar:async()=>console.table((await D.pusat().query('SELECT kode,nama,kota,status,terakhir_dipakai FROM percetakan'))[0]),pendaftar:async()=>console.table((await D.pusat().query("SELECT id,nama,pemilik,wa,alasan FROM pendaftar WHERE status='menunggu'"))[0]),setujui:async()=>console.log(await P.setujui(+a[0])),nonaktif:()=>P.aktifkan(a[0],false),aktif:()=>P.aktifkan(a[0],true),sandi:async()=>console.log('Kata sandi awal:',await P.resetWa(a[0]))};
(async()=>{if(!Object.hasOwn(K,p||''))return console.log('Perintah: daftar | pendaftar | setujui <id> | nonaktif <kode> | aktif <kode> | sandi <wa>');await K[p]()})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(D.tutup);
