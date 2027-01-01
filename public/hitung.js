/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
/* Hitungan harga dan tata letak. Dipakai halaman (pratinjau) dan server (yang menentukan harga). */
(function(akar,buat){if(typeof module==='object')module.exports=buat();else akar.Hitung=buat()})(this,()=>{
const LAM=[['','Tanpa laminasi'],['g','Laminasi glossy'],['d','Laminasi doff']],POT={a3:[['','Tanpa potong'],['k','Kiss cut (tinggal kupas)'],['d','Die cut (potong putus)']],roll:[['','Potong lurus'],['k','Potong pola']],flexi:[['','Potong pas'],['g','Mata ayam, gratis'],['m','Mata ayam, dihitung per titik']]};
const rp=n=>(n<0?'−':'')+'Rp'+Math.abs(Math.round(n)).toLocaleString('id-ID'),nf=n=>(+n).toLocaleString('id-ID',{maximumFractionDigits:2});
const muat=(W,H,w,h,g)=>{const c=Math.floor((W+g+1e-6)/(w+g)),r=Math.floor((H+g+1e-6)/(h+g));return{c,r,w,h,n:c*r}};
/* b: {nama,jenis,lebar,jual:[..],modal}; T: tarif */
function hitung(k,b,T){
 if(!b)return{err:'Pilih bahan dulu.'};
 const u=b.jenis==='a3'?1:100,w=k.w*u,h=k.h*u,q=Math.floor(+k.q),g=Math.max(0,+k.gap||0);
 if(!(w>0&&h>0&&q>0))return{err:'Isi ukuran dan jumlah lebih dari nol.'};
 let L,pakai,harga,fin,laku,titik=0,luasnya=0;
 if(b.jenis==='a3'){
  const a=muat(31,47,w,h,g),z=muat(31,47,h,w,g);L=z.n>a.n?z:a;if(!L.n)return{err:'Ukuran ini melebihi area cetak A3+ (31 × 47 cm). Pakai bahan roll.'};
  pakai=Math.ceil(q/L.n);const t=pakai>=50?2:pakai>=10?1:0;harga=b.jual[t]*pakai;fin=pakai*((k.lam?T.lamA3:0)+(k.pot==='k'?T.kiss:k.pot==='d'?T.die:0));laku=q*w*h/(pakai*32.5*48.5);
  L.ket=`${nf(L.n)} per lembar, ${nf(pakai)} lembar`;L.tarif=`${rp(b.jual[t])} per lembar`;
 }else{
  /* harga: panjang x lebar x jumlah (m2). Pemakaian roll dihitung terpisah untuk stok dan modal. */
  const W=b.lebar-2,c=[[w,h],[h,w]].map(([x,y])=>{const n=Math.floor((W+g+1e-6)/(x+g));return n?{c:n,w:x,h:y,r:Math.ceil(q/n),p:Math.ceil(q/n)*(y+g),x:1}:null}).filter(Boolean).sort((a,b)=>a.p-b.p);
  if(c.length)L=c[0];else{const a=Math.min(w,h),y=Math.max(w,h),n=Math.ceil(a/W);L={c:1,w:a/n,h:y,r:n*q,p:n*q*(y+g),x:n}}
  pakai=Math.ceil(L.p/10-1e-6)/10;const luas=Math.round(w*h*q/100)/100,m2=Math.max(luas,+T.minM2||0);harga=b.jual[0]*m2;L.luas=m2;luasnya=luas;
  const ttk=b.jenis==='flexi'&&(k.pot==='m'||k.pot==='g')?q*2*(Math.ceil(w/100-1e-9)+Math.ceil(h/100-1e-9)):0;titik=ttk;fin=b.jenis==='flexi'?(k.pot==='m'?ttk*T.mata:0):m2*((k.lam?T.lamM2:0)+(k.pot?T.polaM2:0));laku=q*w*h/(pakai*100*b.lebar);
  L.ket=`${nf(k.w)} × ${nf(k.h)} m${q>1?' × '+nf(q):''} = ${nf(luas)} m²`;L.tarif=`${rp(b.jual[0])} per m²${m2>luas?`, dihitung minimum ${nf(m2)} m²`:''}`;L.mata=k.pot==='m'?ttk*T.mata:0;L.fin=ttk?`Mata ayam ${nf(ttk)} titik${k.pot==='g'?', gratis':''}`:'';L.roll=`${nf(pakai)} m dari roll ${nf(b.lebar/100)} m${L.x>1?`, disambung dari ${L.x} panel`:''}`;
 }
 const des=k.des?T.desain:0,f=[b.jenis==='flexi'?'':LAM.find(x=>x[0]===(k.lam||''))?.[1],(POT[b.jenis].find(x=>x[0]===(k.pot||''))||POT[b.jenis][0])[1]].filter(x=>x&&!/^Tanpa/.test(x)).join(', ');
 const total=Math.ceil((harga+fin+des)/500-1e-9)*500,modal=Math.round(pakai*(b.modal||0));
 return{L,pakai,titik,luas:luasnya,harga,fin,des,total,laku,gap:g,bulat:total-harga-fin-des,modal,mata:Math.round(L.mata||0),ket:`${b.nama}, ${u===1?`${nf(w)} × ${nf(h)} cm`:`${nf(k.w)} × ${nf(k.h)} m, total ${nf(L.luas)} m²`}${f?', '+f:''}`};
}
/* ---- HPP ----
   P: pengaturan hpp. Bahan yang punya stok masuk pembukuan saat dijual. Tinta dan ongkos kerja hanya perkiraan,
   sebab uangnya sudah dicatat sebagai biaya ketika dibayar; dijurnal lagi berarti dihitung dua kali. */
const r3=n=>Math.round(n*1000)/1000,lembaran=b=>b.jenis==='a3',per=(P,j,b)=>P?.[j+(lembaran(b)?'A3':'M2')]||0;
/* laminasi dan mata ayam yang ikut berkurang dari satu cetakan */
function pelengkap(R,k,b,P){const o=[],t=(x,n)=>{if(x?.bahan&&n>0&&x.n>0)o.push({bahan:x.bahan,pakai:r3(n*x.n)})};if(k.lam&&b.jenis!=='flexi')t(P?.[(lembaran(b)?'lamA3':'lamM2')+k.lam],lembaran(b)?R.pakai:R.luas);t(P?.mata,R.titik);return o}
const biayaCetak=(R,b,P)=>Math.round((lembaran(b)?R.pakai:R.luas)*(per(P,'tinta',b)+per(P,'kerja',b)));
/* satu bahan di resep: lembar untuk A3+, m² untuk bahan roll, satuannya sendiri untuk pelengkap */
const pakaiResep=(jumlah,q,b)=>lembaran(b)?Math.ceil(q*jumlah-1e-9):b.jenis==='pcs'?r3(q*jumlah):Math.max(.001,r3(q*jumlah*100/b.lebar)),tintaResep=(jumlah,b,P)=>b.jenis==='pcs'?0:jumlah*per(P,'tinta',b),satuanResep=b=>b.jenis==='pcs'||lembaran(b)?b.satuan:'m²';
/* modal satu lembar, satu m², atau satu satuan */
const modalSatuan=b=>(b.modal||0)*(b.jenis==='a3'||b.jenis==='pcs'?1:100/b.lebar);
const hppBahan=(b,P)=>{const bahan=modalSatuan(b),lain=per(P,'tinta',b)+per(P,'kerja',b);return{bahan,lain,total:bahan+lain}};
const hppBarang=(g,cari,P)=>{let bahan=0,lain=g.biaya||0;for(const r of g.resep||[]){const b=cari(r.bahan);if(!b)continue;bahan+=r.jumlah*modalSatuan(b);lain+=tintaResep(r.jumlah,b,P)}return{bahan,lain,total:bahan+lain}};
const saran=(hpp,untung)=>Math.max(0,Math.ceil(hpp*(1+(+untung||0)/100)/100-1e-9))*100;
function gambar(k,b,T,kecil){
 const R=hitung(k,b,T);if(R.err)return'';const L=R.L,g=R.gap,q=Math.floor(+k.q)*(L.x||1);let o='',W,H;
 const isi=(x,y,w,h,i)=>{const s=Math.min(w,h),c=k.bentuk==='o'?`rx="${w/2}" ry="${h/2}"`:`rx="${s*.12}"`;return`<rect x="${x}" y="${y}" width="${w}" height="${h}" ${c} fill="${i%2?'#9fcdf1':'#0078d7'}"/>`+(kecil?'':`<circle cx="${x+w/2}" cy="${y+h*.42}" r="${s*.2}" fill="#ffd400"/><rect x="${x+w*.25}" y="${y+h*.72}" width="${w*.5}" height="${s*.07}" fill="#fff"/>`)};
 if(b.jenis==='a3'){W=48.5;H=32.5;const n=Math.min(q,L.n),x0=(W-(L.r*(L.h+g)-g))/2,y0=(H-(L.c*(L.w+g)-g))/2;
  if(n>700)o=`<rect x="1" y="1" width="46.5" height="30.5" fill="#0078d7"/>`;else for(let i=0;i<n;i++)o+=isi(x0+(i/L.c|0)*(L.h+g),y0+i%L.c*(L.w+g),L.h,L.w,(i/L.c|0)+i%L.c);
  return`<svg viewBox="-.5 -.5 49.5 33.8" role="img" aria-label="Tata letak A3+: ${L.ket}"><rect x=".4" y=".5" width="48.5" height="32.5" fill="#0002"/><rect width="48.5" height="32.5" fill="var(--kertas)"/>${o}</svg>`}
 H=b.lebar;const pj=R.pakai*100,mx=Math.min(pj,Math.max(H*2.1,L.h+3));W=mx;let i=0;const kol=Math.min(L.r,Math.ceil(mx/(L.h+g)),Math.floor(900/L.c)||1);
 for(let r=0;r<kol;r++)for(let c=0;c<L.c&&i<q;c++,i++){const x=r*(L.h+g)+1;if(x+L.h<=mx+1.5)o+=isi(x,1+c*(L.w+g),L.h,L.w,r+c)}
 const e=H*.13;return`<svg viewBox="${-e*1.3} -4 ${W+e*1.3+8} ${H+10}" role="img" aria-label="Tata letak roll: ${L.ket}"><rect x="0" y="2" width="${W}" height="${H}" fill="#0002"/><rect width="${W}" height="${H}" fill="var(--kertas)"/>${o}<rect x="${-e}" y="-3" width="${e*1.15}" height="${H+6}" rx="${e*.25}" fill="#7b8b9b"/><rect x="${-e*.75}" y="-3" width="${e*.28}" height="${H+6}" fill="#c9d6e2"/>${pj>mx?`<path d="M${W} 0l3 ${H*.1} -3 ${H*.1} 3 ${H*.1} -3 ${H*.1} 3 ${H*.1} -3 ${H*.1} 3 ${H*.1} -3 ${H*.1} 3 ${H*.1} -3 ${H*.1}" fill="none" stroke="var(--ink)" stroke-width="1"/>`:''}</svg>`}
return{LAM,POT,hitung,gambar,rp,nf,r3,pelengkap,biayaCetak,pakaiResep,tintaResep,satuanResep,hppBahan,hppBarang,saran}});
