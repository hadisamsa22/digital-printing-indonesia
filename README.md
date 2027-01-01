# Digital Printing Indonesia

Aplikasi percetakan (spanduk, stiker, cetak A3+) yang gratis dan kodenya terbuka. Berjalan di browser PC, tablet, dan HP.

## Isinya

- Order dengan hitungan per m² atau per lembar, penawaran harga, invoice (A5, A4, struk 80 dan 58 mm), tagihan WhatsApp
- Persetujuan desain dan lacak pesanan lewat tautan pelanggan
- Papan produksi, jadwal pasang dan kirim, catatan rusak, mesin
- Stok bahan, pembelian, supplier, resep, HPP, stok opname
- Kas, biaya, utang, laba rugi, neraca, tutup kas, laporan
- Absen pegawai dari HP (selfie dan lokasi), lembur, izin, kasbon, komisi, slip gaji
- Satu server bisa dipakai banyak percetakan. Setiap percetakan punya database sendiri
- Panel pengelola: pendaftaran, cadangan, dan peringatan lewat Telegram

## Memasang di server

Yang diperlukan: server Linux (Ubuntu atau Debian) dengan RAM 2 GB atau lebih, Docker dengan Compose v2, `curl`, `openssl`, `cron`, port 80 dan 443 terbuka, serta satu domain.

1. Arahkan DNS `percetakan.contoh.com` dan `panel.percetakan.contoh.com` ke alamat IP server.
2. Jalankan sebagai pengguna yang boleh memakai Docker:

   ```
   DOMAIN=percetakan.contoh.com bash pasang/pasang.sh
   ```

   Di luar WIB, tambahkan `ZONA=Asia/Makassar` atau `ZONA=Asia/Jayapura`.
3. Buat akun pengelola. Perintah ini menampilkan tautan sekali pakai:

   ```
   cd ~/dpi-server && docker compose exec pekerja node src/pengelola.js admin
   ```
4. Buka tautan itu, buat kata sandi, lalu pindai kode QR dengan aplikasi autentikator.
5. Daftarkan percetakan dari halaman depan aplikasi atau dari panel.

Sertifikat https diambil otomatis. Kata sandi database dan kunci dibuat acak saat pertama dipasang dan disimpan di `~/dpi-server/rahasia`. Jangan pernah membagikan folder itu.

## Memperbarui

Ganti isi folder kode dengan versi baru, lalu jalankan `bash pasang/pasang.sh`. Data dicadangkan dulu.

## Cadangan

Dibuat setiap hari pukul 01.15 di `~/dpi-server/cadangan`, disimpan 14 hari. Isinya termasuk kunci, jadi simpan di tempat aman. Salin juga ke tempat lain di luar server.

## Mencoba dan mengembangkan

Perlu Node.js 22 dan MariaDB 10.11 atau lebih baru di komputer. Tes menyalakan database sementara sendiri dan tidak menyentuh data lain.

```
npm ci
npm run uji
```

Baca `CATATAN-TEKNIS.md` sebelum mengubah kode. Semua tes harus lulus sebelum perubahan dipasang.

## Sebelum dibuka untuk umum

- Sesuaikan `public/privasi.html` dan `public/ketentuan.html`. Pengelola server bertanggung jawab atas data yang disimpannya.
- Isi tujuan donasi di panel, menu Donasi.
- Ganti nama dan logo di `public` bila memakai nama sendiri.

## Lisensi

Copyright (C) 2027 Digital Printing Indonesia

Perangkat lunak bebas berlisensi GNU Affero General Public License versi 3 atau yang lebih baru (AGPL-3.0-or-later). Teks lengkapnya di `LICENSE`. Ringkasnya, dan yang mengikat tetap teks lengkapnya:

- Boleh dipakai, diubah, dibagikan, dan dijual.
- Bila dibagikan, kode dan ubahannya ikut berlisensi sama, dan kode sumbernya disertakan.
- Bila versi yang sudah diubah dijalankan sebagai situs untuk orang lain, pemakainya harus bisa mengambil kode sumber versi itu. Pemasang sudah menyiapkannya: tautan "Kode sumber" mengunduh kode yang sedang dipasang. Jangan dihapus, dan jangan menaruh kata sandi di dalam folder kode.

Aplikasi diberikan apa adanya, tanpa jaminan. Periksa kembali hitungan uang, gaji, dan pajak sebelum dipakai. Karya pihak ketiga ada di `PIHAK-KETIGA.md` dengan lisensinya masing-masing.
