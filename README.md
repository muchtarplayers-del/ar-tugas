# AR Tugas — Pengelola Tugas Pribadi (PWA)

Versi: **v0.1.0-TES**

Aplikasi web satu halaman untuk mengelola tugas pribadi: tambah, ubah, hapus, tandai selesai, saring (Semua/Aktif/Selesai), hitungan tugas aktif, plus ekspor/impor cadangan JSON. Semua data tersimpan lokal di perangkat (localStorage) — tanpa akun, tanpa server, tanpa layanan berbayar. Setelah pemuatan pertama, aplikasi berjalan penuh **offline** dan bisa dipasang ke layar utama dari Chrome Android.

## Cara menjalankan

Sajikan folder ini lewat server statis apa pun (HTTPS untuk pemasangan PWA penuh), misalnya:

```
python3 -m http.server 8000
```

lalu buka `index.html` dari peramban. Untuk pemakaian nyata, aplikasi disajikan lewat Space Muse (HTTPS).

## Cara memasang di Android

1. Buka tautan aplikasi di Chrome Android.
2. Ketuk menu titik tiga Chrome → **Tambahkan ke Layar Utama** (atau ketuk ajakan "Instal aplikasi" bila muncul).
3. Ikon **AR Tugas** muncul di layar utama dan membuka tanpa bilah alamat.

## Cara menjalankan pengujian

Butuh Node.js (tanpa dependensi tambahan):

```
node tests/tasks.test.mjs   # uji unit logika (js/tasks.js)
node tests/store.test.mjs   # uji penyimpanan (js/store.js, localStorage tiruan)
```

Hasil yang diharapkan: semua pengujian **LULUS** (23 uji logika + 30 uji penyimpanan = 53).

## Peta berkas

```
ar-tugas/
  index.html            — satu-satunya halaman (antarmuka Bahasa Indonesia)
  styles.css            — tampilan mobile-first, mode gelap otomatis
  js/
    tasks.js            — lapis logika murni (tanpa DOM): buat/edit/hapus/
                          selesai/saring/hitung; judul kosong ditolak
    store.js            — lapis data: satu-satunya yang menyentuh localStorage;
                          kunci "ar-tugas:v1" + cadangan "ar-tugas:v1:backup",
                          amplop internal {app, version, savedAt, tasks} di kedua
                          kunci; saat baca, salinan valid terbaru (savedAt
                          terbesar) yang menang; ekspor/impor JSON
    app.js              — lapis tampilan: mengikat DOM ke tasks.js + store.js
  sw.js                 — service worker cache-first, cache "ar-tugas-cache-v3";
                          saat aktivasi hanya menghapus cache milik AR Tugas
                          sendiri (awalan "ar-tugas-cache-")
  manifest.webmanifest  — identitas pemasangan PWA (AR Tugas, standalone)
  icons/                — icon-192.png, icon-512.png, icon-maskable-512.png
  tests/                — pengujian Node (tasks.test.mjs, store.test.mjs)
  ARCHITECTURE.md       — catatan arsitektur yang disetujui
  README.md             — berkas ini
```

## Data & cadangan

- Data tugas tersimpan di localStorage peramban pada alamat asal aplikasi.
- Setiap penyimpanan menulis amplop yang sama (berisi cap waktu `savedAt`) ke kunci cadangan dulu, lalu kunci utama. Saat aplikasi dimuat, salinan **valid dengan `savedAt` terbesar** yang dipakai (seri → kunci utama) — jadi bila tulis ke kunci utama gagal di tengah jalan (mis. kuota penuh), data baru tetap terambil dari cadangan pada muat berikutnya, dan kunci utama yang rusak disembuhkan otomatis dari salinan pemenang. Format lama berupa array mentah tetap bisa dimuat.
- **Ekspor/impor**: menu ⋮ → *Ekspor cadangan* mengunduh berkas JSON; *Impor cadangan* memulihkan dari berkas JSON. Impor yang tidak valid ditolak dengan pesan jelas dan **tidak menghapus data lama**. Bila daftar saat ini terisi, impor selalu meminta konfirmasi dulu (berapa tugas akan diganti dengan berapa tugas); batal berarti tidak ada perubahan. Id duplikat di berkas impor diperbaiki otomatis menjadi unik.
- Batasan jujur: bila data peramban dibersihkan manual, data lokal ikut hilang — ekspor cadangan adalah jalur penyelamatnya.

## Catatan rilis

### v0.1.0-TES — 9 Desember 2026
- Rilis uji pertama: seluruh fitur inti (CRUD, saring, hitungan, ekspor/impor), penyimpanan dua kunci dengan cadangan, service worker offline, manifest pemasangan, ikon lokal.
- Pengujian unit Node: 53/53 lulus. Smoke test server lokal: semua berkas 200.
- Status TES: menunggu uji QA independen dan penilaian Antha di HP sebelum disebut final.

#### Perbaikan QA putaran 1 — 9 Desember 2026
- **Id duplikat saat impor diperbaiki**: kemunculan pertama mempertahankan id-nya, duplikat berikutnya menerima id unik baru, sehingga toggle/edit/hapus hanya menyentuh satu tugas.
- **Penyimpanan diganti amplop `savedAt`**: kedua kunci menyimpan amplop `{app, version, savedAt, tasks}`; saat muat, salinan valid terbaru yang menang (seri → kunci utama), sehingga kegagalan tulis di tengah penyimpanan tidak lagi menghilangkan data baru. Format lama (array mentah) tetap termuat.
- **Konfirmasi sebelum impor menimpa**: bila daftar terisi, impor (termasuk impor daftar kosong) wajib konfirmasi jumlah tugas yang diganti; batal = tanpa perubahan.
- **Validasi impor diperketat**: penanda aplikasi/versi yang tidak cocok ditolak dengan pesan jelas; judul melebihi 200 karakter ditolak saat impor dan ditegakkan juga di lapis logika (buat/edit).
- **Service worker**: ikon maskable 512 masuk daftar precache; nama cache naik ke `ar-tugas-cache-v2`.
- **CSS**: `.task-check` kini `position: relative` (jangkar checkbox absolut), dan header + chip saring menjadi satu wadah sticky `.topbar` sehingga offset chip tidak lagi ditebak dari tinggi header.

#### Perbaikan putaran 2 — 9 Desember 2026 (arahan Antha)
- **Cakupan hapus cache dibatasi**: service worker kini hanya menghapus cache berawalan `ar-tugas-cache-` milik AR Tugas sendiri saat aktivasi; cache aplikasi lain di origin yang sama tidak lagi disentuh. Nama cache naik ke `ar-tugas-cache-v3`.
- **savedAt monoton**: dua penyimpanan dalam milidetik yang sama tetap terurut benar (catatan sisa QA putaran 2).
