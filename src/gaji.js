/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
/* Hitungan gaji satu pegawai satu bulan. Tanpa database, supaya mudah diuji. */
const mn=s=>{const[a,b]=s.split(':');return a*60+ +b},tglBulan=b=>{const[y,m]=b.split('-').map(Number);return[...Array(new Date(Date.UTC(y,m,0)).getUTCDate())].map((_,i)=>`${b}-${String(i+1).padStart(2,'0')}`)};
const libur=(d,R)=>!R.hari.includes(new Date(d).getUTCDay())||R.libur.includes(d);
/* jam masuk mengikuti shift yang tercatat hari itu */
const jamMasuk=(a,R)=>a.shift===2&&R.masuk2?R.masuk2:R.masuk;
/* H hadir, T telat, I izin, S sakit, A alpa, L libur, - belum */
function status(a,d,R,kini,mulai,sejak=''){if(a){if(a.status!=='H')return a.status;return a.masuk&&mn(a.masuk)>mn(jamMasuk(a,R))+R.toleransi&&!libur(d,R)?'T':'H'}if(mulai&&d<mulai)return'-';return libur(d,R)?'L':d<kini&&d>=sejak?'A':'-'}
function hitung({p,bulan,kini,absen,lembur=0,kasbon=0,tambah=0,potong=0,komisi=[],sejak='',R}){
 const D=tglBulan(bulan),kerja=D.filter(d=>!libur(d,R)),hk=kerja.length||1,ikut=kerja.filter(d=>d>=p.mulai).length,har=p.pokok/hk;let hadir=0,kali=0,menit=0,lupa=0,A=0,I=0,S=0;const hari={};
 for(const d of D){const a=absen[d],s=hari[d]=status(a,d,R,kini,p.mulai,sejak);if(s==='H'||s==='T'){hadir++;if(s==='T'){kali++;menit+=mn(a.masuk)-mn(jamMasuk(a,R))}if(!a.pulang&&d<kini)lupa++}else if(s==='A')A++;else if(s==='I')I++;else if(s==='S')S++}
 const plus=[[ikut<kerja.length?`Gaji pokok, ${ikut} dari ${kerja.length} hari kerja`:'Gaji pokok',ikut<kerja.length?Math.round(har*ikut):p.pokok],['Tunjangan',p.tunjangan],['Insentif',p.insentif],[`Uang makan ${hadir} hari`,p.makan*hadir],[`Lembur ${(lembur/60).toLocaleString('id-ID',{maximumFractionDigits:2})} jam`,Math.round(lembur/60*p.lembur)],...komisi,['Tambahan lain',tambah]];
 const min=[[`Telat ${kali} kali, ${menit} menit`,kali*R.telatKali+menit*R.telatMenit],[`Lupa absen pulang ${lupa} kali`,lupa*R.lupa],[`Alpa ${A} hari`,Math.round(A*(R.alpa==='prorata'?har:R.alpaRp))],[`Izin ${I} hari`,R.izin?Math.round(I*har):0],['Cicilan kasbon',kasbon],['Potongan lain',potong]];
 const j=a=>a.reduce((t,x)=>t+x[1],0),kotor=j(plus),pot=j(min);return{hadir,telat:kali,menit,lupa,alpa:A,izin:I,sakit:S,hk:kerja.length,plus,min,kotor,potongan:pot,kasbon,bersih:kotor-pot,lewat:!!R.maksPotong&&kotor>0&&pot>kotor*R.maksPotong/100?R.maksPotong:0,hari}}
module.exports={mn,hitung,status,libur,tglBulan};
