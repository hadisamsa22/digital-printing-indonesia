/* SPDX-License-Identifier: AGPL-3.0-or-later */
'use strict';
fetch('/api/umum').then(r=>r.json()).then(({bantuan:w})=>{if(!w)return;const a=document.createElement('a');a.href='https://wa.me/62'+w.slice(1);a.target='_blank';a.rel='noopener';a.textContent=w;const p=document.getElementById('hubungi');p.textContent='WhatsApp ';p.append(a)}).catch(()=>{});
