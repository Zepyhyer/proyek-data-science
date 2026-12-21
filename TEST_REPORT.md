# Laporan pemeriksaan V6 (lingkungan pembuatan)

## Lulus
- SHA-256 artefak joblib asli cocok dengan manifest: `ba7a98bebe6712d11334be0510afad43e1d0f67fb72fc8621894352bf0da5b1a`.
- Inferensi parameter tiga estimator final, tanpa fitting ulang.
- 20 baris mahasiswa prioritas yang ditampilkan pada output cell 95 notebook final: semua probabilitas cocok pada presisi 6 desimal (selisih absolut maksimum 4,7113107693e-7) dan semua daftar faktor utama cocok.
- Rata-rata probabilitas risiko 2023 = 0,21329757354376228; 2024 = 0,20233475903976467. Jumlah prioritas 16 dan 17; 160 diprediksi, 33 prioritas, 127 di luar prioritas.
- 874 mahasiswa, 20 PA, 0 tanpa PA; 35 akun baru. Seluruh 27 akun mahasiswa dipilih sama dengan instalasi V5.4, PA asal ketiga mahasiswa pilihan tetap.
- Empat pengujian unittest: reproduksi model, portal dan kontrol akses, konversi sintaks SQL, migrasi fixture. Login ID/NIP, sandi awal dan perubahan sandi, akses privat, prediksi individu/global, asisten, ekspor, proteksi CSRF, mode online simulasi diuji melalui FastAPI TestClient dengan SQLite.
- Migrasi tambahan menggunakan database yang dibuat dari ZIP V5.4: 35 akun dan satu catatan uji berhasil dipindahkan; hash password yang telah diubah tetap berlaku; 33 peringatan model baru. File sumber tetap utuh pada uji fixture.
- Seluruh halaman utama admin dirender oleh backend klasik dan endpoint JSON. Halaman dosen/mahasiswa diuji pada endpoint JSON.
- JSX ditranspilasi dengan parser TypeScript sebagai pemeriksaan sintaks.

## Belum tervalidasi
- Build produksi React/Vite: npm registry tidak bisa dijangkau (EAI_AGAIN). Dependensi harus dipasang di perangkat target. Belum ada screenshot/pengujian UI React 18 yang dapat diklaim sebagai hasil build produksi.
- PostgreSQL nyata: tidak ada server/driver psycopg di lingkungan ini; jalur koneksi SQLAlchemy dan skrip Docker telah disiapkan, tetapi hanya translasi SQL yang diuji. Jalankan regresi end-to-end di PostgreSQL sebelum mengandalkan mode ini.
- Kesetaraan seluruh 160 keluaran sklearn 1.6.1 secara langsung: environment sklearn 1.8.0 tidak kompatibel dengan joblib lama. Pemeriksaan memakai parameter terlatih dan output notebook yang tersedia, bukan klaim identitas bit-for-bit.
- Migrasi database pengguna aktual, browser Windows, tunnel sungguhan, pembaruan repository GitHub, dan audit keamanan produksi belum dilakukan.
