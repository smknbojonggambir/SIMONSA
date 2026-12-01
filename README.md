# SIMONSA - SMK Negeri Bojonggambir

*Pantau, Bina, dan Kembangkan Potensi Siswa.*

Dikelola Bidang Kesiswaan. Tampilan di **GitHub Pages**, data di **Google Sheets** melalui **Apps Script**.

| Berkas | Dipasang di |
|---|---|
| `index.html` | GitHub |
| `apps-script/Code.gs` | Google Apps Script |

## Coba dulu (mode demo)
Buka `index.html` di browser. PIN semua akun: `123456`. Data contoh sudah tersedia dan hanya tersimpan di perangkat itu.

Logo aplikasi diambil dari tautan pada konstanta `LOGO` di `index.html`, sehingga perlu internet. Logo pada kop laporan diunggah terpisah dari menu Pengaturan.

## 1. Siapkan Google Sheets dan Apps Script
1. Buat Google Sheets baru, misalnya "Database Pemantauan Siswa". **Jangan dibagikan ke publik.**
2. Buka **Ekstensi > Apps Script**.
3. Hapus isi `Code.gs`, tempel seluruh isi `apps-script/Code.gs`, lalu simpan.
4. Pilih fungsi **setup**, klik **Jalankan**, dan setujui izin akses.
5. Buka **Log eksekusi**, catat **PIN Admin Kesiswaan** (8 angka) dan alamat database.

Jika proyek dibuat langsung dari script.google.com (bukan dari menu Ekstensi di Sheets), `setup` otomatis membuat spreadsheet baru di Google Drive Anda.
6. Klik **Deploy > Deployment baru > Aplikasi web**:
   - Jalankan sebagai: **Saya**
   - Yang memiliki akses: **Siapa saja**
7. Salin URL yang berakhiran `/exec`.

"Siapa saja" diperlukan agar GitHub Pages dapat memanggil API. Data tetap dibatasi oleh PIN yang diperiksa di server.

## 2. Hubungkan aplikasi
Di `index.html`, cari baris berikut dan tempel URL Anda:

```js
const API_URL = 'https://script.google.com/macros/s/XXXX/exec';
```

## 3. Unggah ke GitHub
1. Buat repository baru, misalnya `pantau-siswa`.
2. **Add file > Upload files**, unggah `index.html` (dan `README.md`).
3. **Settings > Pages**: Source **Deploy from a branch**, branch `main`, folder `/ (root)`, lalu **Save**.
4. Beberapa menit kemudian aplikasi tersedia di `https://NAMAPENGGUNA.github.io/pantau-siswa/`.

Jangan pernah mengunggah data siswa, berkas cadangan JSON/CSV, atau PIN ke GitHub.

## 4. Pengaturan awal
1. Masuk sebagai Admin Kesiswaan.
2. **Pengaturan**: isi Wakasek, logo, tahun ajaran, dan jenis pelanggaran sesuai tata tertib.
3. Buat PIN untuk Guru BK, Guru Piket, dan tiap Wali Kelas.
4. **Data Siswa > Unduh template CSV**, isi, lalu **Impor CSV**. Di Excel, atur kolom NIS, NISN, dan HP sebagai **Teks** agar angka nol di depan tidak hilang.

## Memperbarui Apps Script
Setelah mengubah `Code.gs`: **Deploy > Kelola deployment > Edit > Versi baru > Deploy**. URL tetap sama.

## Hak akses
| Peran | Dapat melihat | Dapat mengisi |
|---|---|---|
| Admin Kesiswaan | Semua | Semua, termasuk pengaturan |
| Guru BK | Semua kelas | Pelanggaran, prestasi, pembinaan |
| Wali Kelas | Kelasnya saja | Presensi, pelanggaran, prestasi, pembinaan, izin |
| Guru Piket | Tanpa kontak orang tua, prestasi, dan pembinaan | Presensi, pelanggaran, izin |

Catatan hanya dapat diubah atau dihapus oleh akun pencatatnya atau Admin (Guru BK juga dapat memperbarui pembinaan).

## Batasan
- Mode online memerlukan internet untuk masuk dan menyimpan. Tidak ada antrean offline.
- Sesi berakhir paling lama 6 jam. Lima kali salah PIN mengunci akun 15 menit.
- PIN adalah pengamanan sederhana. Gunakan PIN yang berbeda per akun dan ganti secara berkala.
- Guru yang memakai akun yang sama (misalnya Guru Piket) tidak dapat dibedakan selain dari nama petugas yang diketik.
- Lupa PIN Admin: jalankan fungsi `resetPinAdmin` di editor Apps Script.
- Data presensi di sheet disimpan ringkas (satu baris per kelas per hari). Jangan diubah manual.
- Cadangkan data secara rutin dari menu Pengaturan.
