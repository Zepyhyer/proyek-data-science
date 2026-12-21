# V7.1 — Professional Academic Experience

Pembaruan frontend berdasarkan V7.0. Foto kampus asli dari pengguna tetap digunakan. Seluruh data statistik berasal dari API sistem, bukan dari angka mockup. Sistem tetap merupakan prototipe penelitian dengan data simulasi.

## 15 revisi

| No | Perubahan kode |
|---|---|
| 01 | Ornamen lengkung di bawah logo sidebar dinonaktifkan. |
| 02 | Mask dan overlay gradient pada foto banner; foto asli tanpa distorsi. |
| 03 | Detail prediksi dipadatkan, penjelasan melalui ikon informasi yang dapat dibuka dengan klik, sentuhan atau keyboard. Peringatan bahwa prioritas bukan status kelulusan tetap tampil. |
| 04 | Empat blok ringkasan prediksi: cincin peluang, prioritas, cakupan, kelayakan; warna lembut, angka utama, progress bar, ilustrasi toga kecil menyatu dengan kartu. |
| 05 | Pagination bernomor, sebelumnya/berikutnya, elipsis, akses halaman pertama dan terakhir; query filter dipertahankan. |
| 06 | Menu dikelompokkan menjadi Utama, Akademik, Pendampingan, Administrasi berdasarkan hak akses yang ada. |
| 07 | Token warna, radius, bayangan, fokus, ukuran tombol dan tipografi konsisten. Poppins jika terpasang, fallback Segoe UI/Arial; font tidak dibundel. |
| 08 | Tabel bergaris halus, header sticky pada area scroll, avatar yang ada, pencarian dan filter lebih jelas. |
| 09 | Grafik menggunakan nilai API, warna IPS/IPK dibedakan, pembacaan nilai dengan hover/fokus/klik, tanpa interpolasi data kosong. |
| 10 | Profil identitas, PA, IPK/IPS/SKS, tab riwayat, detail tambahan yang dapat dibuka, timeline bimbingan. |
| 11 | Foto login bergradasi, pilihan peran disertai instruksi, placeholder sesuai peran, tombol sandi dan pesan kesalahan lebih jelas. |
| 12 | Panel TI Assistant baru, contoh pertanyaan, tampilan percakapan, indikator proses, label asisten lokal; mesin asisten tidak diganti. |
| 13 | Animasi progress bar, hover dan transisi ringan; preferensi animasi V6.1 tetap digunakan. |
| 14 | Grid responsif, navigasi mobile, fokus keyboard, tautan lewati navigasi, area tabel scroll, dukungan reduced motion. |
| 15 | Panduan singkat sesuai peran pada dashboard, dapat disembunyikan/dibuka kembali; istilah akademik dan instruksi pada Panduan Penggunaan. |

## Update pada instalasi V7.0 yang sudah berjalan (disarankan)

1. Simpan backup folder proyek dan backup database PostgreSQL/SQLite sesuai instalasi. Jangan hapus volume Docker.
2. Hentikan FastAPI dengan Ctrl+C. Docker Desktop dan database boleh tetap berjalan.
3. Ekstrak Patch_UI_V7_1_UHO.zip langsung ke root proyek yang berisi app.py. Pilih Replace untuk file frontend yang sama. Patch tidak berisi database, .env, akun, model, atau dataset.
4. Jalankan UPDATE_V7_1_FRONTEND.bat. Node.js LTS dan koneksi npm diperlukan. Pastikan build berhasil; jika gagal, jangan menghapus database. Cek pesan npm dan coba kembali.
5. Jalankan JALANKAN_V6_POSTGRES.bat (PostgreSQL) atau JALANKAN_WINDOWS.bat (SQLite), sesuai metode sebelumnya. Gunakan folder lama agar nama volume dan konfigurasi tetap sama.
6. Buka http://127.0.0.1:8000 dan Ctrl+F5. Jika UI lama masih tampil, pastikan frontend/dist/index.html telah diperbarui oleh build yang berhasil.

## Instalasi baru

Ekstrak paket lengkap. Gunakan instruksi README dan metode PostgreSQL/SQLite yang sesuai. Paket lengkap tidak menyertakan database berjalan milik pengguna; jangan gunakan paket lengkap untuk menimpa instance atau .env yang sudah ada. Akun demo dalam paket hanya untuk simulasi dan penggunaan tepercaya. Ubah kata sandi sebelum akses bersama.

## Status validasi

- Sintaks JSX: TypeScript transpileModule, 0 diagnostic sintaks.
- Regresi backend: `python -m pytest -q tests`, 4 lulus (SQLite sementara, reproduksi model, hak akses, prediksi dan asisten, migrasi, translasi SQL).
- CSS: parse menggunakan PostCSS.
- Build Vite/React 18: belum berhasil karena DNS npm registry tidak tersedia (EAI_AGAIN). Paket ini adalah source code, bukan build produksi siap pakai.
- Uji tampilan Chromium: terhalang ERR_BLOCKED_BY_ADMINISTRATOR saat membuka server lokal; interaksi UI belum diuji end-to-end.
- PostgreSQL aktif, Docker Desktop, Cloudflare: tidak diuji ulang pada lingkungan ini.

## Checklist setelah build di perangkat pengguna

- [ ] Login Admin, Dosen PA, Mahasiswa dan logout; cek pilihan peran, pesan sandi salah.
- [ ] Dashboard: tidak ada garis di bawah logo; foto banner menyatu, angka prediksi proporsional; klik ikon informasi.
- [ ] Panduan singkat: sembunyikan dan tampilkan kembali.
- [ ] Daftar mahasiswa: filter angkatan, pilih halaman 3 langsung, filter tetap aktif, reset.
- [ ] Profil: cek PA, IPK/IPS/SKS, tab nilai, prediksi, bimbingan sesuai peran.
- [ ] Grafik: hover/klik/fokus nilai; data kosong tidak boleh menjadi angka buatan.
- [ ] TI Assistant: contoh pertanyaan dan hasil, sesuai hak akses.
- [ ] Uji layar ponsel, tablet, laptop dan matikan animasi.
- [ ] Pastikan akun, database, dan riwayat bimbingan lama tetap ada.
