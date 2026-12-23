# Sistem Cerdas Akademik Teknik Informatika UHO — V8

**Panduan dan catatan versi terbaru: [README_V8.md](README_V8.md).** Bagian di bawah adalah dokumentasi baseline integrasi lima topik; bila ada perbedaan, ikuti V8.

**Integrasi lima topik — edisi pengujian lokal**

Aplikasi gabungan lima paket tugas kelompok Data Science. Basis portal: Monitoring TI UHO V7.7 (React, FastAPI, Python). Satu sesi login, satu direktori mahasiswa/dosen PA, dan satu database operasional. Dataset/model historis tiap kelompok tetap disimpan sebagai berkas referensi agar tidak mencampur hasil penelitian.

## Menjalankan di Windows
1. Ekstrak seluruh ZIP ke folder baru (jangan menjalankan langsung dari ZIP atau menimpa folder lama).
2. Instal Python 3.12 (64-bit). Klik dua kali **JALANKAN_WINDOWS.bat**. Instalasi dependensi pertama membutuhkan internet.
3. Buka http://127.0.0.1:8000. Portal Ketua Jurusan: http://127.0.0.1:8000/kajur/login.
4. Gunakan **AKUN_UJI_LOKAL.txt**. 101 akun awal: 92 mahasiswa (82 angkatan 2024), 7 dosen, 1 admin dan 1 Kajur. Kajur: kajur / kajur.
5. Database dibuat saat startup; tidak ada database hasil pengujian di ZIP. Backup folder instance sebelum pembaruan. Akun awal untuk localhost; jangan sebarkan daftar sandi.
6. Untuk berhenti tekan Ctrl+C. Uji otomatis: UJI_WINDOWS.bat. Frontend sudah dikompilasi sehingga tidak perlu Node.js untuk menjalankan. Untuk build ulang: Node.js, cd frontend, npm ci, npm run build.

Linux/macOS: python3.12 -m venv .venv, aktifkan venv, pip install -r requirements.txt, python -m uvicorn app:app --host 127.0.0.1 --port 8000.

## Pembagian akses
| Modul | Mahasiswa | Dosen | Admin | Kajur |
|---|---|---|---|---|
| 1. Pembimbing, Penguji, Monitoring TA, Jadwal ujian | Status & pengajuan sendiri, jadwal sendiri | TA dan jadwal yang melibatkan dirinya, beban | Rekomendasi, penetapan/penolakan, monitoring, penjadwalan | Seperti admin, keputusan sebagai Kajur |
| 2. Prediksi lulus tepat waktu | Profil/prestasi sendiri, prediksi sendiri, ajukan jadwal PA, PDF setelah disetujui | Mahasiswa PA sendiri, prediksi & verifikasi, konfirmasi bimbingan | Seluruh mahasiswa, prediksi, akun | Semua data, penetapan PA, persetujuan 4 sesi, audit |
| 3. Pemetaan minat bakat dan optimalisasi PA | Isi minat sendiri, saran kegiatan, ajukan bukti prestasi | Pemetaan minat PA binaan | Pemetaan, import/export, simulasi, rekomendasi PA, review bukti | Pemetaan, rekomendasi & keputusan PA, review bukti |
| 4. Tren topik, kemiripan TA | Tren, cek judul tanpa NIM/nama mahasiswa lain, roadmap | Referensi penelitian, dosen/penguji & arsip historis | Seluruh referensi penelitian | Seluruh referensi penelitian |
| 5. Analisis EDOM | Isi evaluasi yang ditugaskan (sekali) | Agregat dirinya, minimal lima responden | Dashboard historis, upload/export, kelola periode | Sama dengan admin |

Hak akses ditegakkan pada server. PA, NIM dan nama bersumber dari data Topik 2 untuk mahasiswa yang cocok. Arsip TA historis yang tidak terdapat pada direktori utama tetap berupa referensi historis, bukan akun baru.

## Integrasi dan keputusan teknis
- Topik 1 mempertahankan model rekomendasi dan MILP kelompok asal. Pemeriksaan judul dari formulir TA mengakses Topik 4. TA ditandai selesai pada modul TA; tidak otomatis mengganti label resmi/dataset prediksi.
- Topik 2 mempertahankan dataset, model Ridge Regression, kartu kontrol, animasi, dan desain kompak V7.7. Prestasi terverifikasi memperbarui estimasi sesuai cakupan semester 4 dan deduplikasi asal.
- Topik 3 menggunakan katalog TF-IDF sumber, rekomendasi PA baru berdasarkan kata minat/profil dan beban PA aktif (bantuan keputusan, bukan model pembelajaran baru). Penetapan lewat alur PA yang sudah ada. Laporan bukti baru yang terverifikasi dan memiliki semester jelas dikaitkan ke pencatatan prestasi utama; catatan yang sama tidak dihitung ulang. Arsip 52 laporan lama tidak otomatis menjadi masukan prediksi karena semester spesifik dan bukti asli tidak selalu tersedia. Minat/bukti awal merupakan dataset/simulasi kelompok asal.
- Topik 4 mempertahankan arsip dan artefak TF-IDF, indikator bukan putusan plagiarisme; model asal dibuat dengan scikit-learn 1.6.1 dan diuji berjalan di 1.8.0 (peringatan versi muncul). Tidak menukar baris arsip bila judul artefak tidak cocok.
- Topik 5 menggabungkan dataset final tambahan: 2025.2 (agregat/model EDOM) dan 2026.1 (workbook UTS/UAS); tidak mencampur periode. Model KMeans dan embeddings asli disertakan; dashboard historis memakai hasil model yang tersedia, bukan pelatihan ulang. Pengisian baru memakai 15 aspek asli, respons disimpan tanpa NIM terhubung langsung; dosen tidak melihat isian individu atau komentar mentah. Agregat dirilis setelah periode ditutup dengan minimal 5 responden, tema isian baru memakai pencocokan kata kunci (minimal 5 komentar), bukan KMeans yang dilatih ulang. Tidak ada KRS resmi pada paket sumber; 82 akun 2024 mendapat penugasan bertanda **simulasi**, bukan klaim mata kuliah resmi. Admin/Kajur dapat membuat periode dan penugasan sesuai data kelas.
- Undangan minat membutuhkan login; berkas bukti dibatasi pada pemilik dan admin/Kajur. Endpoint JSON Topik 4/5 tidak tersedia bagi pengguna tanpa login. Akun awal 2024 dan Kajur dibatasi lokal.
- Database default SQLite. Jalur PostgreSQL dasar V7.7 (requirements-postgres.txt) belum diuji di lingkungan ini. Untuk demonstrasi gunakan SQLite. Tidak diperlukan lima server. Hosting publik, migrasi produksi, dan TLS belum diuji.

## Berkas utama
- **AKUN_UJI_LOKAL.txt** daftar login pribadi lokal; bagi akun masing-masing mahasiswa saja.
- **LAPORAN_UJI.txt** hasil pengujian dan batasan.
- data/ dataset sumber & hasil analisis; model/ artefak model.
- frontend/dist/ frontend siap dijalankan; frontend/src/ kode React.
- docs/ dokumen historis V7.7 untuk rujukan, bukan instruksi versi integrasi.

## Pengujian manual
1. Mahasiswa: profil & prediksi, minat, lapor bukti dengan semester, pengajuan TA/cek judul, bimbingan, isi EDOM sekali.
2. Dosen: mahasiswa PA sendiri, konfirmasi & selesaikan bimbingan, verifikasi prestasi, TA sendiri, EDOM sendiri.
3. Admin: dashboard umum, prediksi massal, rekomendasi TA & jadwal, minat/PA dan laporan bukti, manajemen pengguna, EDOM.
4. Kajur: penetapan PA, keputusan TA, konfirmasi 4 sesi dan PDF, audit, agregat EDOM.
5. Uji layar HP/tablet/laptop, sidebar, tabel geser, tombol dan animasi. Pengujian otomatis tidak menggantikan uji perangkat fisik.
