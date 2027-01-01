/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
/* Kode 6 angka RFC 6238 (SHA1, 30 detik), dipakai Google Authenticator dan sejenisnya. */
const c=require('crypto'),H='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const buat=()=>[...c.randomBytes(32)].map(b=>H[b&31]).join('');
const isi=s=>{let b='';for(const x of s)b+=H.indexOf(x).toString(2).padStart(5,'0');return Buffer.from(b.match(/.{8}/g).map(x=>parseInt(x,2)))};
const kode=(s,n)=>{const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(n));const h=c.createHmac('sha1',isi(s)).update(b).digest(),o=h[19]&15;return String((h.readUInt32BE(o)&0x7fffffff)%1e6).padStart(6,'0')};
const langkah=(t=Date.now())=>Math.floor(t/30000);
/* mengembalikan langkah yang cocok, toleransi satu langkah, atau 0 */
const cek=(s,k,n=langkah())=>{const x=String(k??'').replace(/\s/g,'');if(!/^\d{6}$/.test(x))return 0;for(const i of[n,n-1,n+1])if(c.timingSafeEqual(Buffer.from(kode(s,i)),Buffer.from(x)))return i;return 0};
module.exports={buat,kode,cek,langkah,alamat:(s,n)=>`otpauth://totp/${encodeURIComponent('Panel Percetakan:'+n)}?secret=${s}&issuer=${encodeURIComponent('Panel Percetakan')}`};
