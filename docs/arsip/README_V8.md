# Sistem Cerdas Akademik Teknik Informatika UHO — Integrasi V8

## Menjalankan aplikasi (Windows)
1. Ekstrak ZIP lengkap. Jika unduhan gagal, ekstrak keempat ZIP bagian ke folder induk yang sama dengan opsi **Extract Here**. Semua bagian berisi folder monitoring-ti-uho yang sama dan saling melengkapi.
2. Buka folder monitoring-ti-uho; jangan menyalin database lama untuk pengujian awal. Gunakan Python 3.12 64-bit.
3. Jalankan JALANKAN_WINDOWS.bat. Instalasi awal memerlukan koneksi untuk dependensi.
4. Mahasiswa, dosen, admin: http://127.0.0.1:8000. Kajur: http://127.0.0.1:8000/kajur/login.
5. Gunakan AKUN_UJI_LOKAL.txt secara privat. 101 akun, termasuk seluruh 82 mahasiswa angkatan 2024. Akun Kajur lokal: kajur / kajur.
6. Untuk menguji interaksi lintas role, gunakan profil browser/jendela privat berbeda, bukan dua tab dengan sesi bersama.

## Revisi utama
- Navigasi bernomor Topik 1–5 dan layanan terpadu; kartu layanan pada dashboard dan profil; tata letak formulir, filter, tombol kemiripan dan catatan informasi dirapikan.
- Asisten lokal menggunakan sumber data semua topik. Tidak menjalankan keputusan akademik otomatis tanpa aksi pengguna, tidak menggunakan API AI berbayar.
- Peringatan dan notifikasi menyatu; filter topik, angkatan, jenis, prioritas, tindak lanjut. Perangkat lunak menyelesaikan peringatan yang kondisinya sudah hilang. Status ditindaklanjuti tidak berarti kondisi akademik otomatis selesai.
- Kemiripan tinggi muncul dari pemeriksaan tersimpan milik akun, bukan dari asumsi plagiarisme. Pengingat EDOM untuk mahasiswa pada periode terbuka; hasil periode tertutup hanya agregat minimal 5 respons. Dosen melihat hasil sendiri.
- Status kelulusan operasional untuk NIM yang cocok menggunakan tahap dari sumber TA, kecuali status DO sumber dipertahankan. Sebanyak 12 angkatan 2021 dan 5 angkatan 2022 ditandai lulus tambahan dalam data simulasi, tanpa menimpa target historis Topik 2. Perubahan status propagasi ke prediksi, peringatan dan kandidat/beban TA. Mahasiswa aktif menurut TA tetapi lulus menurut target historis tidak diberikan estimasi palsu.
- Solver ujian dapat dijalankan ulang atas kandidat aktif. Hasil live ditulis ke instance/jadwal_jumat_live.json, bukan artefak model awal.

## Dataset dan model
- Dua workbook dalam data/terintegrasi/: Dataset_Akademik_TI_UHO.xlsx dan Dataset_Penelitian_EDOM_TI_UHO.xlsx.
- Sheet sumber penelitian dibedakan dari snapshot data operasional. NIM merupakan kunci mahasiswa. Tabel penelitian/EDOM menggunakan kunci TA/tema atau periode, mata kuliah, dosen; tidak melakukan join berdasarkan nama yang meragukan.
- Saat inisialisasi, data_pipeline.py membaca sheet sumber yang dipetakan pada kedua workbook. SQLite menjadi sumber data transaksi setelah startup. Workbook bukan database transaksi dan tidak otomatis berubah setelah pengguna mengisi form.
- Berkas asli, konfigurasi, arsip optimasi, indeks dan model biner dipertahankan agar hasil dapat diaudit; T5 komentar representatif sumber tetap sebagai aset lama internal, tidak ditambahkan ke workbook EDOM. Arsip pengajaran EDOM 2026.1 tetap memakai loader asli. Unggahan periode baru yang sah memakai file terbaru.
- Jalankan python model_integration.py dari folder aplikasi (virtual environment aktif) untuk demonstrasi kelima model. Model_Integrasi_5_Topik.ipynb berisi tahapan eksekusi dan contoh penggunaan. Kode model lengkap di model/, topik1/, topik4/, topic3_runtime.py, topic5_runtime.py, dan data_pipeline.py. Tidak melatih ulang model bersama sebagai satu estimator; tiap metode mengerjakan masalahnya sendiri.
- Ekspor snapshot data menggunakan python tools/export_dataset_source.py folder_output dari direktori aplikasi. Ini membuat matriks JSON yang dapat diolah untuk workbook; jangan mengekspor DB yang memuat respons pribadi tanpa izin.
- Aplikasi ini untuk simulasi penelitian lokal, bukan sistem akademik resmi. Data nama/identitas dan sandi akun tidak boleh dibagikan secara publik; ubah sandi sebelum deployment. SQLite bawaan; PostgreSQL opsional belum diuji ulang pada server nyata.
