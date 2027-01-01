# Catatan teknis

Untuk yang ingin mengubah kodenya. Cara memasang ada di README.md.

Login nomor WA, satu alamat, database terpisah per percetakan.

## Susunan
- `src/server.js` aplikasi web. Akun database `dpi_web`, hanya bisa membaca/menulis `dpi_pusat`.
- `src/pekerja.js` proses terpisah, satu-satunya yang boleh membuat database (`dpi_admin`). Juga menaikkan skema semua percetakan saat mulai.
- `src/db.js` `usaha(id)`: sambungan ke database percetakan memakai akun milik percetakan itu.
- `src/akun.js` login, sesi, pengguna. `src/percetakan.js` pendaftaran dan penyiapan.
- `src/alat.js` alat pengelola sementara: daftar, pendaftar, setujui, nonaktif, aktif, sandi.
- `src/skema.js` skema bertahap; hanya ditambah di belakang.

## Aturan yang tidak boleh dilanggar
1. Handler hanya memakai `q.db`. Jangan pernah memilih database dari isian pengguna.
2. Jalankan `npm run uji` sebelum setiap pembaruan. Semua tes harus lulus.
3. GRANT wajib memberi `\` pada tanda `_`.
4. `KUNCI_DB` dicadangkan terpisah dari database. Bila hilang, sandi database semua percetakan harus dibuat ulang.

## Setelan (.env)
DB_HOST, DB_PORT, DB_PUSAT_SANDI, DB_ADMIN_SANDI (hanya untuk pekerja), KUNCI_DB (64 hex), PORT (3200), ALAMAT, ALAMAT_PANEL, PROXY, DB_IZIN_HOST, KOLAM_MAKS. COOKIE_AMAN=0 hanya untuk uji tanpa https.

## Tahap 2a (0.2.0)
- `src/kerja.js` order, invoice, desain, produksi, bahan, rusak, pelanggan, pengaturan. `public/hitung.js` dipakai bersama halaman dan server; harga selalu dihitung ulang di server.
- Setiap transaksi masuk `jurnal` + `jurnal_baris` (debit positif, kredit negatif, wajib seimbang) dan setiap perubahan stok masuk `stok_log`.
- Tautan persetujuan pelanggan: `dpi_pusat.tautan` menyimpan sidik kunci, menunjuk satu pesanan di satu percetakan. Ini satu-satunya jalan membuka database tanpa login.

## Tahap 2b (0.3.0)
- `src/uang.js` saldo awal, biaya, utang, pindah uang, buku kas, laba rugi, neraca, tutup kas, laporan, donasi. `src/gaji.js` rumus gaji tanpa database. `src/pegawai.js` absen, koreksi, lembur, kasbon, bayar gaji.
- Semua transaksi yang menyentuh Kas mengunci baris `nomor.kunci='kas'` lebih dulu. Itu yang membuat saldo tidak bisa minus dan tutup kas tidak salah hitung bila ramai. Koneksi memakai READ COMMITTED; jangan diubah ke REPEATABLE READ.
- Jurnal tidak pernah dihapus. Pembatalan membuat jurnal pembalik (`batal_dari` unik).
- Gaji yang sudah dibayar menyimpan rinciannya (`gaji.rincian`) dan mengunci absensi serta lembur bulan itu.
- Kamera dan lokasi di HP hanya berfungsi lewat https.

## Tahap 3 (0.4.0)
- `src/panel.js` panel pengelola, proses dan akun database sendiri (`dpi_panel`: hanya dpi_pusat dan dpi_panel), port 3201. Halaman di `public-panel/`.
- Akun pengelola dan sesinya di database `dpi_panel`, tidak bisa dibaca akun aplikasi web. Login: nama, kata sandi, kode 6 angka.
- Membuat atau mengatur ulang pengelola: `docker compose exec pekerja node src/pengelola.js <nama>`, menghasilkan tautan sekali pakai 24 jam.
- `oto_maks` 0 berarti pendaftaran otomatis tanpa batas harian.

## 0.5.0
- `src/data.js` logo, barang & jasa, hapus/gabung, impor (`/api/impor/:jenis`, `coba:true` = periksa lalu dibatalkan) dan ekspor. `public/excel.js` membaca .xlsx/.csv dan menulis .xlsx di peramban, tanpa pustaka luar.
- Sisa tagihan lama menjadi pesanan `lama=1` bernomor LAMA/0001: Piutang terhadap Modal, tidak pernah dihitung sebagai penjualan. Semua laporan penjualan wajib menyaring `lama=0`.
- Isi pesanan hanya bisa diubah sebelum dicetak (`ubahPesanan`); selisihnya dijurnal, bukan diganti.

## 0.6.0
- `/hp` halaman absen pegawai (Absen, Riwayat, Slip gaji, Akun), bisa dipasang di layar HP. Alamat ini tetap, jangan diganti: ganti alamat membuat semua pegawai harus login ulang. `/absen` diarahkan ke `/hp`.
- Sesi 30 hari diperpanjang otomatis selama dipakai (`perpanjang` di akun.js).

## 0.7.0 tagihan
- `src/tagihan.js` daftar tagihan, isi pesan, sambungan Fonnte (token milik tiap percetakan, disandikan, AAD `percetakan:wa<id>`). `src/penagih.js` proses terpisah yang mengirim antrean.
- Urutan aman: baris `tagihan_kirim` diubah ke `kirim` dulu, baru dikirim. Jawaban yang tidak pasti menjadi `gagal`, tidak pernah diulang otomatis.
- Dikirim hanya 07.00-20.00 waktu setempat, jeda acak 25-70 detik (JEDA_MIN, JEDA_MAKS), batas harian per percetakan. Sebelum dikirim, sisa tagihannya dihitung ulang.
- `dpi_pusat.jadwal_tagih` hanya berisi percetakan yang menyalakan pengiriman otomatis atau punya antrean.

## 0.8.0 pembelian, pelengkap, resep, HPP
- `src/beli.js` supplier, nota pembelian, utang per nota. Satu fungsi `terapkan(lama, baru)` dipakai untuk mencatat, mengubah, dan membatalkan nota, jadi stok, modal rata-rata, dan jurnal selalu dihitung dengan cara yang sama. Ongkir dan potongan dibagi menurut harga ke setiap baris (`nilai`).
- `geser` di kerja.js satu-satunya cara menambah stok dengan nilai. Nilai yang tidak bisa ditampung stok (stok minus, harga dibetulkan setelah barang terpakai) masuk `Selisih stok`, bukan dipaksakan ke modal.
- Saldo akun `Utang supplier` = sisa semua nota + utang lama (saldo awal dan pembelian sebelum 0.8.0). `/api/keuangan/utang` hanya boleh membayar utang lama.
- Pelengkap dan barang jadi adalah baris `bahan` berjenis `pcs`. `barang` tetap daftar harga; tabel `resep` menghubungkannya ke `bahan`. Jumlah resep: m² untuk bahan roll, lembar untuk A3+, satuannya sendiri untuk pcs.
- Semua bahan yang dipakai pesanan ada di `baris_bahan`. `baris.bahan_id` dan `baris.pakai` hanya bahan utama; jangan dipakai untuk mengembalikan stok.
- `baris.modal` dijurnal, `baris.biaya` (tinta dan ongkos kerja) hanya perkiraan dan tidak pernah dijurnal, karena uangnya sudah dicatat sebagai biaya saat dibayar.
- Rumus HPP dan saran harga ada di `public/hitung.js`, dipakai halaman dan server. Saran = HPP + persen target untung, dibulatkan ke atas Rp100. Harga jual tidak pernah berubah sendiri.
- Tanpa hak Keuangan, harga beli, total nota, resep, dan HPP tidak ikut terkirim.
- Selama database satu percetakan belum selesai dinaikkan, `db.usaha` menjawab 503. `pasang.sh` menghentikan aplikasi lama dan mencadangkan data sebelum menaikkan versi.
- Uji bisa jalan di Mac dan Linux; alamat portnya bisa diganti lewat UJI_DB, UJI_WEB, UJI_PANEL, UJI_WA.

## 0.8.1 tampilan
- Sejak 0.11.2 hanya ada warna terang; `tema.js` dan pilihan Terang/Gelap dihapus. Semua warna di `:root` pada `public/gaya.css`.

## 0.9.0 absensi
- Semua fitur baru mati di awal kecuali peringatan batas potongan (50%).
- Izin (`izin`): diajukan pegawai, dijawab pemilik. Yang disetujui tidak disalin ke `absen`; `isiIzin` mengisinya saat menghitung, hanya di hari kerja yang belum punya catatan absen.
- Lembur dari HP: baris `lembur` dengan `hp=1`. `buka=1` berarti belum selesai dan menitnya 0. Sekali sehari, dihitung hanya di dalam jam lembur, boleh ditutup sampai 01.00; selebihnya pemilik mengisi jamnya.
- Gaji tidak bisa dibayar selama masih ada lembur terbuka atau izin yang belum dijawab di bulan itu.
- Shift disimpan di setiap baris `absen`, jadi mematikan dua shift tidak mengubah hitungan hari yang sudah lewat. Shift 2 harus selesai sebelum tengah malam.
- Batas potongan hanya peringatan (`lewat`), potongannya tidak diubah.
- `kasbon.mulai` bulan pertama dipotong; kosong berarti cara lama.

## 0.10.0 enam menu baru
- Skema: tahap 8 percetakan; tahap baru di pusat (`tautan.jenis`: acc, tawaran, lacak). Peran yang boleh Order otomatis boleh Penawaran, Invoice boleh Pasang & kirim, Rusak boleh Mesin. Stok opname dan Komisi hanya pemilik sampai dibuka di Pengguna & akses.
- `src/penawaran.js` penawaran harga dan lacak pesanan. Penawaran tidak menyentuh stok atau jurnal sampai dijadikan order; saat itu memakai harga yang ditawarkan (`buatPesanan` dengan `o.harga`), bukan harga terbaru. `rev` naik setiap diubah supaya pelanggan tidak menyetujui angka lama. Tautan tawaran dan lacak dibuat dari `tokenTetap`, jadi selalu sama untuk hal yang sama; setiap jenis hanya berlaku di halamannya sendiri. Halaman lacak tidak pernah mengirim harga atau alamat.
- `src/opname.js` selisih = fisik dikurangi stok saat bahan itu dihitung, lalu ditambahkan ke stok saat ditutup. Order yang masuk selama menghitung tidak hilang. Hanya satu opname terbuka (`terbuka` unik).
- `src/pasang.js` jadwal, surat jalan, foto hasil (paling banyak 6, tidak dihapus otomatis).
- `src/mesin.js` meteran, servis, biaya nyata per lembar atau m². Biaya dengan sumber Kas/Bank dijurnal ke Tinta & perawatan mesin; tanpa sumber berarti sudah dicatat di menu lain dan tidak dijurnal lagi.
- `src/komisi.js` komisi masuk `plus` di slip gaji. Saat gaji dibayar, order yang dihitung dicatat di tabel `komisi` (unik per order dan peran) sehingga tidak dibayar dua kali. Order yang masuk setelah gaji dibayar dihitung di bulan berikutnya.

## 0.10.1 pemantau, bantuan, cadangan
- `src/pantau.js` berjalan di proses panel, tiap 5 menit: aplikasi, disk, memori, cadangan, penagih, pembuat akun, sertifikat, jatuh tempo server. Telegram diatur di panel, menu Server & cadangan. Pemantau ini ikut mati bila server mati, jadi alamat umum tetap dipantau dari luar.
- `cadangan.sh` ikut menyimpan `kunci-dan-setelan.tar.gz` (folder rahasia). Bila gagal, dibuat `status/cadangan-gagal`.
- Skema: tahap 7 di pusat (`bantuan_wa`), tahap 2 di panel (`setelan`, `masalah`). Tutup kas hanya mengirim 30 transaksi terakhir; jumlahnya dihitung database.

## 0.11.0 tampilan HP dan tablet
- `/m` (`public/m.html`, `m.js`, `m.css`) mengganti susunan Beranda, Order, Invoice, Produksi, Persetujuan desain, Stok opname, dan Menu. Aksi (`A`, `F`), hitungan, dan izin tetap dari berkas lama, jadi perubahan di sana berlaku di kedua tampilan. Menu lain memakai layar versi PC di dalam kerangka `D.kerangka`.
- Perangkat layar sentuh yang membuka `/` diarahkan ke `/m` oleh app.js, kecuali tautan pelanggan (acc, tawar, lacak) atau bila pemakai memilih versi PC (`dpi_versi` di localStorage perangkat itu).
- `D.M` benar hanya di /m. Sejak 0.11.1 susunannya rapat: order satu layar tanpa papan angka sendiri, opname berupa daftar. Tombol 36px, isian 40px dengan huruf 16px. Isian angka di /m memakai koma; titik disimpan di `O.k`.

## 0.12.0 titik lokasi absen
- Aturan absen `lokasi` (wajib dekat toko) dan `titik` (dicatat saja) tidak pernah aktif bersamaan; awalnya keduanya mati. Titik disimpan di `titik_absen` dan `titik_lembur` (skema percetakan tahap baru), dihapus setelah 90 hari bersama fotonya.
- Hanya peran dengan izin `gaji` yang menerima titik lewat API. Tautan peta membuka Google Maps di tab baru, hanya saat ditekan.
- Isi privasi.html harus tetap cocok dengan yang disimpan.

## 0.13.1 perbaikan
- Rincian nota pembelian terbuka lagi (nama tombolnya bentrok dengan Cetak invoice di 0.13.0). Tes kini menolak nama tombol yang dipakai dua berkas.
- Laporan, Pilih tanggal: tombol Tampilkan berfungsi.
- Nilai stok tetap sama dengan pembukuan saat pesanan dibatalkan atau diubah setelah harga beli bahan berubah.
- Pemilik bisa membatalkan gaji yang salah dibayar.
- Alpa baru dihitung sejak tanggal absen pertama dipakai.
- Pendaftar membuat kata sandi sendiri dan langsung masuk; zona waktu dibaca dari perangkat. Percetakan lama yang zonanya berbeda ditawari di Beranda.
- Batas pendaftaran dari satu alamat internet 20 per jam (sebelumnya 5), karena pemakai kartu seluler sering berbagi alamat.

## 0.13.0 gaya baru, order kasir, cetak invoice
- Gaya: #0078d7, garis #b5d6f2, sudut 2px, tombol 36px, huruf Segoe UI dengan cadangan Selawik (`public/huruf`, lisensi OFL). Semua warna di `:root` pada `gaya.css`. Ikon Lucide di `ikon.js`, dipakai bersama PC, HP, absen, dan panel.
- PC: judul halaman dipindah app.js dari h1 pertama isi layar ke bilah atas (`#jdl`). `kasir.js` mengganti Order baru dan Beranda versi PC saja; aturan, hitungan, dan penyimpanan tetap di layar.js. Tombol pintas: F2 order, F4 invoice, F6 produksi, F7 tutup kas, F8 laporan; di Order baru tombol F punya arti sendiri (`FK`).
- `cetak.js`: invoice A5 mendatar, A4, struk 80 dan 58 mm. Pilihan kertas diingat per perangkat (`dpi_kertas`). Isinya dari invoice tersimpan; harga satuan = subtotal dibagi jumlah, diberi tanda ± bila dibulatkan. QR berisi tautan lacak, `/qr.js` diambil dari paket qrcode-generator.
- Pengaturan toko `kaki`: kalimat di bawah invoice. Skema database tidak berubah.
