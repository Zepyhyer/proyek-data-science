# Portal Akademik Terpadu Teknik Informatika UHO

Portal berbasis peran untuk Mahasiswa, Dosen, Admin Prodi, dan Ketua Jurusan.

> **Status:** struktur folder di bawah adalah **target**. Perbarui status di bagian akhir setiap kali satu tahap selesai.

## Layanan

| Layanan | Isi | Modul |
|---|---|---|
| Akademik | Data mahasiswa, IPS/IPK/SKS, estimasi kelulusan, profil | `akademik` |
| Bimbingan | Dosen PA, jadwal bimbingan, Kartu Kontrol 4 sesi | `bimbingan` |
| Tugas Akhir | Pengajuan judul, pembimbing/penguji, jadwal ujian, beban dosen | `tugas_akhir` |
| Minat dan Prestasi | Minat, bakat, undangan Maba, verifikasi prestasi | `minat_prestasi` |
| Riset | Kemiripan judul, tren topik, roadmap, arsip TA | `riset` |
| EDOM | Kuesioner anonim, periode, rekap mutu dosen | `edom` |
| Administrasi | Akun, audit log, laporan | `administrasi` |
| Asisten | TI Assistant | `asisten` |

## Teknologi
- Backend: FastAPI (Python)
- Frontend: React dengan Vite
- Database: SQLite atau PostgreSQL

## Cara Menjalankan (Windows)
1. Jalankan `JALANKAN_WINDOWS.bat`.
2. Jika frontend diubah, buka folder `frontend/`, lalu jalankan `npm run build`.

## Cara Menguji
1. Jalankan `UJI_WINDOWS.bat` untuk menjalankan seluruh 13 suite (12 tes Python termasuk `test_ux_v8.py` & `test_production_postgres.py`, render React `test_react_render.cjs`, dan `npm run lint`).
2. Untuk deploy server & PostgreSQL, lihat [DEPLOY_POSTGRESQL.md](docs/DEPLOY_POSTGRESQL.md) dan [.env.example](.env.example).

## Struktur Folder

```text
backend/
  app/
    main.py       titik masuk aplikasi
    core/         konfigurasi, database, keamanan, navigasi
    shared/       kontrak data portal dan peringatan lintas modul
    modules/      satu folder untuk satu layanan
  tests/          pengujian
frontend/src/
  components/     komponen yang dipakai bersama
  lib/            fungsi bantu dan pemanggil API
  features/       halaman per layanan (nama sama dengan modules)
model/            model prediksi dan pencocokan
data/             dataset
seed/             data akun awal
templates/        halaman cadangan (Jinja)
static/           CSS, gambar, font
scripts/          skrip bantu
docs/             dokumentasi dan laporan
instance/         database, sesi, unggahan (tidak masuk Git)
```

## Mencari File

| Ingin mengubah | Buka |
|---|---|
| Menu dan hak tampil | `backend/app/core/navigation.py` |
| Login dan hak akses | `backend/app/core/security.py` |
| Logika suatu layanan | `backend/app/modules/<nama>/` |
| Tampilan suatu layanan | `frontend/src/features/<nama>/` |

## Aturan Pengembangan
- Satu perubahan, satu branch. Jangan campur perapian folder dengan fitur baru.
- Jalankan semua tes sebelum commit.
- Jangan commit isi `instance/`, file akun, password, atau database.
- Periksa hak akses di backend, bukan hanya di menu.

## Status Perapian

- [x] 0. Baseline dan sinkronisasi
- [x] 1. Dokumen dan skrip
- [x] 2. Core dan shared
- [x] 3. Riset
- [x] 4. EDOM
- [x] 5. Minat dan prestasi
- [x] 6. Tugas akhir
- [x] 7. Akademik, bimbingan, administrasi, asisten
- [x] 8. Frontend
- [x] 9. Folder tests
