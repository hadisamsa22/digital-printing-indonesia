/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
const c=require('crypto'),{promisify}=require('util'),scrypt=promisify(c.scrypt);
const env=(k,d)=>{const v=process.env[k]??d;if(v===undefined)throw new Error('Setelan '+k+' belum diisi');return v};
class Salah extends Error{constructor(status,pesan,kode){super(pesan);this.status=status;this.kode=kode}}
/* 0812…, 62812…, +62 812… menjadi satu bentuk */
function wa(x){const d=String(x??'').replace(/\D/g,'').replace(/^62/,'0');if(!/^08\d{8,12}$/.test(d))throw new Salah(400,'Nomor WhatsApp belum benar. Contoh: 0812xxxxxxxx.');return d}
function teks(x,nama,min,maks){const s=typeof x==='string'?x.trim().replace(/\s+/g,' '):'';if(s.length<min||s.length>maks)throw new Salah(400,min?`${nama} harus diisi, paling panjang ${maks} huruf.`:`${nama} terlalu panjang.`);return s}
const PAR={N:16384,r:8,p:1,maxmem:64*1024*1024};
async function hashSandi(s){const g=c.randomBytes(16);return'scrypt$'+g.toString('base64')+'$'+(await scrypt(s,g,32,PAR)).toString('base64')}
const PALSU='scrypt$'+c.randomBytes(16).toString('base64')+'$'+c.randomBytes(32).toString('base64');
async function cekSandi(s,h){const[,g,k]=(h||PALSU).split('$'),b=Buffer.from(k,'base64');return c.timingSafeEqual(b,await scrypt(String(s),Buffer.from(g,'base64'),32,PAR))&&!!h}
function sandiAcak(){const a='abcdefghjkmnpqrstuvwxyz23456789';let o='';while(o.length<10)o+=a[c.randomInt(a.length)];return o}
function sandiBaru(s){if(typeof s!=='string'||s.length<8||s.length>100)throw new Salah(400,'Kata sandi paling sedikit 8 huruf atau angka.');return s}
const token=()=>c.randomBytes(32).toString('base64url'),sidik=t=>c.createHash('sha256').update(t).digest('hex');
/* Sandi database percetakan disimpan terenkripsi dan terikat ke id percetakannya:
   baris yang ditukar ke percetakan lain tidak bisa dibuka. */
const kunci=()=>{const k=Buffer.from(env('KUNCI_DB'),'hex');if(k.length!==32)throw new Error('KUNCI_DB harus 64 huruf hex');return k};
function rahasiakan(s,id){const iv=c.randomBytes(12),x=c.createCipheriv('aes-256-gcm',kunci(),iv);x.setAAD(Buffer.from('percetakan:'+id));const d=Buffer.concat([x.update(s,'utf8'),x.final()]);return[iv,x.getAuthTag(),d].map(b=>b.toString('base64')).join('.')}
function buka(s,id){const[iv,t,d]=s.split('.').map(x=>Buffer.from(x,'base64')),x=c.createDecipheriv('aes-256-gcm',kunci(),iv);x.setAAD(Buffer.from('percetakan:'+id));x.setAuthTag(t);return Buffer.concat([x.update(d),x.final()]).toString('utf8')}
/* Tautan yang selalu sama untuk hal yang sama, jadi bisa ditampilkan lagi tanpa menyimpan kuncinya. */
const tokenTetap=(...x)=>c.createHmac('sha256',kunci()).update('tautan:'+x.join(':')).digest('base64url');
module.exports={tokenTetap,env,Salah,wa,teks,hashSandi,cekSandi,sandiAcak,sandiBaru,token,sidik,rahasiakan,buka,kodeDari:id=>'PCT-'+String(id).padStart(4,'0'),dbDari:id=>'dpi_pct_'+String(id).padStart(4,'0')};
