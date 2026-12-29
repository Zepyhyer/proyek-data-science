# Hasil verifikasi Topik 2

Basis pengujian adalah arsip main e48d021 dengan perubahan Topik 2 dan data sintetis. Pengujian memakai Python 3.12, dependensi yang sudah tersedia, SQLite terpisah dan build Vite lokal.

| Pemeriksaan | Hasil |
| --- | --- |
| Pemeriksaan sumber frontend dan build produksi | Lulus, 41 berkas JS/JSX diperiksa |
| backend/tests/test_revisi_topik2_v10.py dengan QA_DIR sementara | 10 kelompok uji lulus, termasuk pembuatan data uji tampilan |
| backend/tests/test_topik2_mandiri.py | 6 uji lulus |
| Render statis React dari respons API | 110 tampilan lulus, yakni Kajur 35, Admin 32, Dosen PA 24 dan Mahasiswa 19 |
| start_topik2.py --cek | Server lokal menjawab permintaan laman utama dan API, lalu berhenti |

## Hasil yang diperiksa

- IPK dihitung dari IPS dan SKS pada server. Uji 68 SKS menghasilkan IPK 3,50. Kiriman IPK dan total SKS yang dimanipulasi tidak mengubah hasil.
- Draf yang belum lengkap mengunci estimasi lama. Data lengkap tanpa konfirmasi KHS belum memicu perhitungan. Nilai di luar rentang ditolak.
- Mahasiswa aktif dengan 48 bulan tidak masuk daftar risiko, 49 bulan masuk. Data tanpa prediksi dan mahasiswa yang sudah lulus dikecualikan.
- Pengujian mencakup pembatasan peran, unggah daftar NIM, simulasi, unduhan serta pemeriksaan dasar integrasi dengan fitur lain. Isi Excel ringkasan untuk filter 2024 dibandingkan dengan respons layar tiga peran. Ekspor PDF rekap diperiksa penanda formatnya.
- Uji navigasi dan render mencakup halaman yang tersedia pada keempat peran. Pemeriksaan ini tidak mengukur kualitas visual atau membuktikan seluruh interaksi browser.

## Batas verifikasi

Belum ada uji klik lengkap di perangkat fisik, instalasi daring dari mesin bersih, penilaian akurasi model final atau pemeriksaan terhadap data asli. Kondisi branch GitHub terkini tidak berhasil diperiksa karena DNS GitHub tidak terjangkau. Tidak ada push, merge ke main atau deployment. Revisi lanjutan di luar alur Topik 2 ditunda.

## Uji ulang

Jalankan UJI_TOPIK2.bat lalu .venv\Scripts\python.exe backend\tests\test_topik2_mandiri.py. Untuk uji render, instal dependensi frontend, atur QA_DIR ke direktori sementara kosong di luar repositori dan jalankan uji integrasi. Jalankan node backend/tests/test_react_render.cjs diikuti jalur JSON untuk setiap peran. Jangan unggah keluaran pengujian yang memuat data sesi.
