# Portal TI UHO · Panduan Topik 2

## Menjalankan ZIP di Windows

1. Gunakan Windows 10/11 x64 dengan Python 3.12 x64, pip dan venv. Ekstrak seluruh arsip ke folder pendek, misalnya `C:\TI_UHO`. Hindari folder sinkronisasi publik. Jangan menjalankan launcher dari dalam ZIP.
2. Klik dua kali **JALANKAN_WINDOWS.bat**. Launcher membuat lingkungan Python, memasang dependensi lokal dari `wheels`, memeriksa dependensi dan menjalankan server di loopback. Frontend ZIP sudah dibangun, sehingga Node.js tidak diperlukan.
3. Setelah muncul “Application startup complete”, buka [portal umum](http://127.0.0.1:8000/login) atau [portal Kajur](http://127.0.0.1:8000/kajur/login). Gunakan akun uji yang sudah diberikan secara privat. Pilih peran sebelum mengisi akun di portal umum.
4. Biarkan jendela terminal terbuka. Tekan Ctrl+C untuk berhenti. Database SQLite, kunci sesi dan berkas unggahan berada di `instance`. Cadangkan folder ini setelah server berhenti. Pertahankan juga `private` untuk konfigurasi lokal.
5. Jalankan **UJI_WINDOWS.bat** setelah instalasi untuk menguji ulang kedua rangkaian tes. Keduanya menggunakan direktori sementara terpisah. Tes integrasi membuat kredensial acak di database uji dan tidak memerlukan berkas daftar sandi.

Jika port 8000 sedang dipakai, hentikan server lokal sebelumnya. Jika instalasi gagal, pastikan versi dan arsitektur Python sesuai. Lingkungan virtual yang dibuat di komputer lain perlu dibuat ulang. Jangan hapus folder instance untuk memperbaiki dependensi.

## Menggunakan empat peran

| Peran | Alur utama |
|---|---|
| Kajur | Buka Penetapan Dosen PA. Cari NIM, lihat rekomendasi jika diperlukan, pilih dosen atau lepas PA dan masukkan alasan. Periksa ulang sebelum menyimpan karena jadwal terbuka PA lama dibatalkan. Koreksi KHS di detail mahasiswa. Tinjau dan sahkan kartu satu per satu, pilihan, atau semua kartu yang memenuhi syarat. |
| Admin | Kelola data administrasi, akun yang diizinkan, pantau laporan dan kartu. Input KHS pribadi, penetapan PA dan pengesahan kartu memiliki pemeriksaan kewenangan di server. |
| Dosen PA | Lihat mahasiswa bimbingan sendiri, konfirmasi jadwal, kirim catatan, selesaikan sesi, dan tinjau hasil prediksi. Akun tanpa mahasiswa di SK akan menampilkan daftar kosong. Peran pembimbing TA tetap mengikuti Topik 1. |
| Mahasiswa | Pilih Prediksi Kelulusan, isi IPS dan SKS per semester serta IPK kumulatif pada KHS semester 4. Simpan draf atau kirim data lengkap. Di Bimbingan Akademik ajukan jadwal, balas catatan setelah dikonfirmasi dan cetak kartu setelah disahkan. |

**Data Akademik** dan **Perkembangan Studi** berada di menu utama. **Bimbingan Akademik** memiliki bagian tersendiri. Minat, prestasi dan rekomendasi PA berada di Topik 3. Rekomendasi tidak mengubah penetapan PA. Peringatan Dini tetap mencakup kelima topik.

### Prediksi dan unduhan

- **Ringkasan Prediksi** menampilkan mahasiswa aktif dalam cakupan akun, distribusi hasil dan cakupan per angkatan. Persentase tepat waktu menggunakan penyebut mahasiswa dengan estimasi. Filter dapat dipakai pada unduhan.
- **Prediksi Kelulusan** memiliki mode Individual, Massal, Upload Dataset dan Simulasi bagi petugas. Mahasiswa melihat formulir dan hasil pribadi. Mode massal menghitung ulang KHS lengkap dan menggunakan hasil tersimpan untuk arsip V9. Simulasi, unggahan dan unduhan tidak menimpa KHS.
- **Mahasiswa Berisiko** hanya memuat estimasi di atas 48 bulan. Daftar tanpa hasil dikecualikan. Unduhan tidak mengirim peringatan. Tinjau bersama dosen PA sebelum tindak lanjut.
- Unduh templat dari tab Upload Dataset. Gunakan lembar pertama XLSX atau CSV UTF-8 dengan pemisah koma atau titik koma. Maksimal 2 MB dan 2.000 baris. Kolom tunggal `NIM` membaca hasil yang tersedia. Untuk simulasi, pakai header berikut sesuai urutan. Isilah kesembilan nilai pada baris yang disimulasikan. Jika salah satu NIM di luar cakupan, ganda atau tidak aktif, perbaiki berkas dan unggah ulang.

```text
NIM,ips1,ips2,ips3,ips4,sks1,sks2,sks3,sks4,ipk_sem4
```

IPS dan IPK harus bernilai 0–4. SKS adalah bilangan bulat 0–30 per semester, dengan total positif. Total dihitung otomatis. IPK mengikuti KHS, bukan rata-rata sederhana IPS. Perkiraan akhir semester 4 menggunakan Juni pada tahun masuk + 2, sedangkan perkiraan bulan lulus menggunakan Agustus tahun masuk. Sesuaikan dua acuan ini jika ada kalender resmi yang berbeda. Tidak ada verifikasi otomatis terhadap SIAKAD.

### Data privat dan model sementara

Nama dan NIM dicocokkan dengan kedua Excel. Nilai historis, riwayat contoh dan estimasi V9 hanya untuk pengujian. KHS disimpan terpisah dalam tabel `t2_khs`. Draf pribadi belum menghasilkan estimasi. Dosen PA melihat nilai yang dikirim untuk mahasiswa bimbingannya. Admin tidak menerima rincian nilai KHS melalui tampilan tersebut. Kajur dapat mengoreksi. Catatan sesi disimpan dalam `t2_chat`, pemberitahuan dalam `t2_events`. Perubahan skema dijalankan otomatis dan idempoten.

Untuk hasil KHS baru, `backend/app/modules/akademik/khs.py` memvalidasi sembilan isian dan menghitung total SKS. Fungsi `infer` memakai Ridge V9 dengan IPK dan total SKS. Variabel lama yang tidak lagi diminta dibekukan pada rerata data latih sehingga kontribusi setelah standardisasi nol. IPS dan SKS per semester siap digunakan model berikutnya. Total SKS di atas 91 berada di luar rentang latihan V9. Arsip lama tetap memiliki asumsi model lamanya.

Untuk memasang model baru, pertahankan kontrak input di atas, ganti implementasi `infer`, perbarui versi, manifest dan pengujian batas 48 bulan, lalu hitung ulang hasil KHS lewat tindakan perbarui estimasi di beranda. Perbarui juga pemuat model lama dan perhitungan arsip jika akan menghentikan V9. Simpan artefak tepercaya di sisi server. Unggahan pengguna hanya menerima data. Jangan gunakan hasil sementara sebagai dasar sanksi, keputusan DO atau surat resmi.

### Kartu kontrol

Empat sesi berstatus selesai menghasilkan satu kartu untuk Kajur. PDF baru tersedia setelah disahkan. Satu lembar A4 memuat kop, identitas, empat tanggal dan materi, ruang paraf serta blok Ketua Program Studi. Tanda tangan tetap diisi manual. Data simulasi memiliki penanda kecil. Format nama dan NIP lokal mengikuti contoh yang diberikan. Periksa pejabat penandatangan sebelum pemakaian resmi.

## Versi Git dan integrasi

Basis yang diperiksa adalah `main` pada `e48d021301e2`. Saat diperiksa, `Topik-2` berada 9 commit di belakang dan tidak memiliki commit tersendiri. Gunakan branch Topik-2 untuk menguji hasil.

```powershell
git clone --branch Topik-2 --single-branch https://github.com/Zepyhyer/proyek-data-science.git
cd proyek-data-science
.\JALANKAN_WINDOWS.bat
```

Versi Git memerlukan internet, Python 3.12 x64, Node.js 20 atau 22 dan npm. Launcher membangun ulang frontend dari sumber. Build lama yang terlacak di Git tidak menjadi acuan. Untuk pengembangan manual, jalankan perintah berikut dari direktori proyek.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-test.txt
cd frontend
npm ci
npm run check
cd ..
.\.venv\Scripts\python.exe scripts\localhost_topik2.py
```

Salin folder `private` dari ZIP secara lokal jika diperlukan untuk menyamakan katalog SK, nama tampilan Kajur dan blok pejabat kartu. Tanpa data privat, kolom pejabat dicetak kosong. Konfigurasi opsional menggunakan `card.json` dengan kunci name dan nip, `portal.json` dengan kunci kajur dan `advisors.json` dengan names serta conflicts. Jangan masukkan folder privat ke Git.

Sebelum mengusulkan integrasi, periksa ulang perubahan terhadap main terbaru. Gunakan worktree uji terpisah untuk konflik pada navigasi, portal, bimbingan, asisten dan berkas bersama. Tinjau berkas yang berubah dan uji lima topik sebelum membuka pull request. Tidak ada langkah deployment otomatis di paket ini.

```powershell
git fetch origin main:refs/remotes/origin/main
git diff --stat origin/main...HEAD
git diff --name-only origin/main...HEAD
.\UJI_WINDOWS.bat
```

Jangan gunakan git add massal pada folder localhost. Abaikan data privat, .env, database, hasil unduh, kunci dan unggahan. Aturan gitignore tidak menghapus file yang sudah dilacak. Repo dasar sudah memiliki data dan seed akun. Tinjau privasi riwayat dan rotasi kredensial lama sebelum penggunaan nyata. Launcher lokal membatasi server ke 127.0.0.1, menggunakan SQLite dan menonaktifkan layanan AI eksternal. TI Assistant tetap berjalan dalam mode lokal.
