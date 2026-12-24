# Portal Akademik Terpadu — Teknik Informatika UHO

Aplikasi portal akademik berbasis peran (**FastAPI + React/Vite**) untuk **Jurusan Teknik Informatika, Fakultas Teknik, Universitas Halu Oleo (UHO)**. Sistem ini menyatukan pemantauan akademik & estimasi lama studi, bimbingan PA & Kartu Kontrol 4 sesi, Tugas Akhir & optimasi jadwal MILP, pemetaan minat bakat & prestasi, analisis riset & kemiripan judul, evaluasi dosen (EDOM) anonim, audit sistem, dan asisten akademik.

---

## Daftar Isi

- [1. Mulai Cepat](#1-mulai-cepat)
- [2. Ringkasan Layanan & Hak Akses](#2-ringkasan-layanan--hak-akses)
- [3. Alur Kerja Sistem (Detail)](#3-alur-kerja-sistem-detail)
- [4. Peta Struktur Folder](#4-peta-struktur-folder)
- [5. Rincian Isi Tiap Folder & File](#5-rincian-isi-tiap-folder--file)
- [6. Pengujian & Persiapan Deploy](#6-pengujian--persiapan-deploy)
- [7. Referensi Endpoint Utama](#7-referensi-endpoint-utama)

---

## 1. Mulai Cepat

### Menjalankan Secara Lokal (Windows)
1. Jalankan **`JALANKAN_WINDOWS.bat`** dari folder utama proyek (otomatis membuat `.venv` Python 3.12, menginstal `requirements.txt`, dan menjalankan Uvicorn).
2. Buka portal di browser:
   - **Portal Umum** (Mahasiswa, Dosen PA, Admin Prodi): `http://127.0.0.1:8000`
   - **Portal Khusus Ketua Jurusan (Kajur)**: `http://127.0.0.1:8000/kajur/login`
3. Jika mengubah kode di `frontend/src/`, jalankan lint & build sebelum membuka ulang browser:
   ```bash
   cd frontend
   npm run check
   ```

### Menjalankan Pengujian Otomatis
- Jalankan **`UJI_WINDOWS.bat`** untuk mengeksekusi 12 suite tes Python, audit render SSR React (`test_react_render.cjs`), dan lint frontend (`check_frontend.mjs`).
- Untuk menguji paket model kelulusan secara mandiri:
  ```bash
  .venv\Scripts\python.exe model\akademik\uji_runtime.py
  ```

### Teknologi Inti
- **Backend:** Python 3.12, FastAPI, Uvicorn, Pydantic, ReportLab (PDF), Pillow (foto 3×4).
- **Frontend:** React 18, Vite 6 (`React.lazy` code-splitting per layanan).
- **ML & Optimasi:** `scikit-learn==1.8.0`, `scipy` (HiGHS MILP), `pandas`, `numpy`, `joblib`, `Sastrawi`, `openpyxl`.
- **Database:** SQLite (lokal/demo) dan **PostgreSQL** (`psycopg` + `SQLAlchemy` via `backend/app/core/storage.py`).

---

## 2. Ringkasan Layanan & Hak Akses

### Layanan Terintegrasi

| Layanan | Fungsi Utama | Kode & Data |
|---|---|---|
| **Autentikasi & Keamanan** | Login `/login` (3 peran) & `/kajur/login`, sesi `auth_version`, CSRF, gerbang proxy produksi | `backend/app/main.py`, `core/security.py`, `features/auth/` |
| **Akademik & Estimasi Studi** | Data mahasiswa, KHS Sem 1–4, estimasi kelulusan Ridge Regression, simulasi, CRUD & impor CSV | `modules/akademik/`, `features/akademik/`, `model/akademik/`, `data/akademik/` |
| **PA & Bimbingan 4 Sesi** | Pengajuan/penetapan PA, rekomendasi PA sesuai minat, jadwal WITA, Kartu Kontrol PDF + QR | `modules/bimbingan/`, `features/bimbingan/`, `static/pdf-fonts/` |
| **Tugas Akhir (TA)** | Pengajuan judul, seleksi P1/P2 (`TF-IDF + BM25 + RRF`), ACC ujian, jadwal Jumat (`HiGHS MILP`) | `modules/tugas_akhir/`, `features/tugas_akhir/`, `data/tugas_akhir/` |
| **Minat & Prestasi** | Pemetaan minat bebas (TF-IDF), formulir Maba publik (`/maba-form`), pelaporan & verifikasi bukti | `modules/minat_prestasi/`, `features/minat_prestasi/`, `model/minat_prestasi/`, `data/minat_prestasi/` |
| **Riset & Kemiripan TA** | Cek kemiripan judul (`TF-IDF Cosine`), keselarasan Roadmap TI UHO, tren topik, arsip TA | `modules/riset/`, `features/riset/`, `model/riset/`, `data/riset/` |
| **EDOM Anonim** | Kuesioner anonim (`n >= 5`), kelola periode & penugasan angkatan, upload semester, klaster KMeans | `modules/edom/`, `features/edom/`, `model/edom/`, `data/edom/` |
| **Administrasi & Audit** | Manajemen akun, reset kata sandi, `audit_log`, dan panel audit model (`/audit-model`) | `modules/administrasi/`, `features/administrasi/` |
| **Asisten Akademik** | `TI Academic Assistant` kontekstual sesuai hak akses peran pengguna | `modules/asisten/`, `App.jsx` |

### Matriks Hak Akses Peran
Validasi dilakukan di sisi server lewat `need()`, `scope()`, dan `owned()` ([security.py](backend/app/core/security.py)).

| Fitur / Kewenangan | Mahasiswa | Dosen PA | Admin Prodi | Kajur |
|---|---|---|---|---|
| **Portal Login** | `/login` | `/login` | `/login` | `/kajur/login` |
| **Cakupan Data Mahasiswa** | Diri sendiri | Bimbingan PA | Semua prodi | Semua + catatan privat |
| **Tambah, Edit KHS, Impor CSV** | — | — | ✅ | ✅ + Hapus aman |
| **Penetapan / Koreksi SK / Pindah PA** | Ajukan saja | Terima/undang | Pantau & optimasi | ✅ Penuh |
| **Bimbingan 4 Sesi & Sahkan Kartu** | Ajukan & cetak PDF | Setujui & selesaikan | Pantau | Supervisi & **ACC Kartu** |
| **Seleksi TA, Penguji & Jadwal MILP** | Ajukan judul | **ACC Layak Ujian** | Seleksi & jadwal | ✅ Penuh + ACC |
| **Minat & Verifikasi Prestasi** | Isi minat & lapor | Verifikasi PA | Kelola Maba & berkas | ✅ Verifikasi final |
| **Riset & Direktori Penguji/Arsip** | Cek (pembanding anonim) | ✅ Penuh | ✅ Penuh | ✅ Penuh |
| **EDOM** | Isi kuesioner | Hasil pribadi (`n >= 5`) | Kelola & rekap | ✅ Penuh |
| **Audit Sistem & Audit Model** | — | — | — | ✅ Eksklusif |

---

## 3. Alur Kerja Sistem (Detail)

### 3.1 Autentikasi, Sesi, & Guard SPA

```mermaid
flowchart TD
    A["Buka / atau /login (3 Peran) / /kajur/login (Kajur)"] --> B["POST + Token CSRF"]
    B --> C{"Cek Rate Limit & local_allowed()"}
    C -- "Gagal >= 8x/5 mnt atau akun awal via proxy" --> D["Tolak Akses (403/429)"]
    C -- "Valid (PBKDF2-SHA256)" --> E["Set Cookie Sesi + auth_version"]
    E --> F["Ubah/Reset Sandi -> Naikkan auth_version (Sesi Lama Gugur)"]
```

- **Proteksi Produksi (`MONITOR_PRODUCTION=1`):** Akun awal (`local_initial=1`) ditolak otomatis jika diakses dari luar `localhost` maupun melalui header reverse proxy (`X-Forwarded-*`, Cloudflare).
- **Pemisahan Rute Browser & API:** Browser mengakses `/<halaman>`, sementara React mengambil data dari `/api/<halaman>` melalui middleware `ApiPrefix`. Rute yang tidak berhak/tidak ada dirender aman di dalam shell sidebar (`Halaman tidak dapat dimuat`).

---

### 3.2 Akademik, Prediksi Kelulusan, & CRUD Data

1. **Validasi Startup (`database.init()`):**
   - Memeriksa integritas SHA-256 dataset sumber ([data/akademik/](data/akademik/)) terhadap [manifest_model_revisi.json](model/akademik/manifest_model_revisi.json).
   - Menghitung estimasi awal seluruh mahasiswa menggunakan model **Ridge Regression** ([model_lama_studi_siap_integrasi.joblib](model/akademik/model_lama_studi_siap_integrasi.joblib)) dengan ambang kelulusan tepat waktu **48 bulan**.
2. **Sinkronisasi Status & Simulasi:**
   - Status operasional dari modul Tugas Akhir (mis. wisuda/aktif TA) disinkronkan secara dinamis di `student_rows()` tanpa menimpa data latih historis.
   - Simulasi manual (`/predict/manual`) berjalan di memori dan **tidak mengubah** nilai prediksi tersimpan di database.
3. **CRUD & Audit Perubahan:**
   - Admin/Kajur dapat menambah mahasiswa, memperbarui KHS Sem 1–4, atau impor massal CSV (validasi ketat, mis. semester `cuti` tidak boleh memiliki nilai IPS).
   - Setiap mutasi memicu `recalculate()` dan dicatat ke `audit_log` (nilai sebelum & sesudah). Fitur hapus permanen hanya aktif untuk **Kajur** pada data yang belum memiliki riwayat bimbingan/akun/TA.

---

### 3.3 Penasihat Akademik (PA) & Bimbingan 4 Sesi

```mermaid
flowchart TD
    M["Mahasiswa tanpa PA"] --> R["Isi Minat -> Rekomendasi PA (/optimasi-pa)"]
    M --> P["Ajukan PA (/pa/request) atau Diundang Dosen"]
    R --> K["Kajur Tetapkan Langsung (/pa/assign)"]
    P --> G["Jadwal Bimbingan WITA (/bimbingan)"]
    K --> G
    G --> S["Dosen PA Setujui & Tandai Selesai"]
    S -- "< 4 sesi" --> G
    S -- "4 sesi selesai" --> C["Masuk Konfirmasi Kajur (/konfirmasi)"]
    C -- "Perlu perbaikan" --> S
    C -- "Disetujui Kajur" --> PDF["Unduh Kartu Kontrol PDF + QR (/konfirmasi/:id/pdf)"]
```

- **Pencegahan Bentrok & Pindah PA:** Jadwal di zona waktu `Asia/Makassar` menolak tabrakan jam (`409`). Saat Kajur memindahkan PA mahasiswa, pengajuan jadwal yang masih terbuka otomatis dibatalkan.
- **Guard Waktu Selesai:** Di mode produksi (`MONITOR_PRODUCTION=1`), tombol demo penyelesaian dini dinonaktifkan; sesi hanya bisa diselesaikan setelah waktu selesai berlalu.
- **Keaslian PDF:** Kartu Kontrol menyematkan token HMAC QR yang dapat diverifikasi publik di `/verifikasi-kartu/{cid}`.

---

### 3.4 Tugas Akhir (2 Tahap) & Jadwal Ujian MILP

```mermaid
flowchart TD
    T1["1. Mahasiswa Cek Kemiripan & Ajukan Judul (/ta-pengajuan)"] --> T2["2. Admin/Kajur Seleksi P1 & P2 via TF-IDF + BM25 + RRF"]
    T2 --> T3["3. Status Ditetapkan (Pantau Batas 90/180 Hari)"]
    T3 --> T4["4. Pembimbing / Kajur Beri ACC Layak Ujian"]
    T4 --> T5["5. Admin/Kajur Tetapkan Penguji -> Masuk Kandidat Ujian"]
    T5 --> T6["6. Solver SciPy HiGHS MILP Susun Jadwal Jumat (3 Sesi x 4 Ruang)"]
```

- **Beban Dosen Terukur:** Panel `/ta-beban` memantau batas kuota dosen secara real-time (**8 P1 · 8 P2 · 12 Penguji**).
- **Anti-Bentrok MILP:** Solver `milp_jumat.py` menjamin dosen tidak dijadwalkan pada sesi yang bertabrakan dengan jadwal mengajar di `data/tugas_akhir/csv_siap_db/jadwal_mengajar_dosen.csv`.

---

### 3.5 Minat, Bakat, & Prestasi

- **Formulir Publik Maba (`/maba-form?token=...`):** Berjalan tanpa login apabila tautan diaktifkan Admin/Kajur. Calon mahasiswa mengisi minat bebas dan langsung mendapat rekomendasi lomba, UKM, dan divisi HMJ. NIM terdaftar dilindungi (nama harus cocok & pengisian portal tidak bisa ditimpa lewat tautan publik).
- **Sinkronisasi Prediksi:** Prestasi kategori `Saat Kuliah` semester 1–4 yang telah diverifikasi oleh PA/Admin/Kajur otomatis menambah fitur jumlah prestasi pada kalkulasi model kelulusan.

---

### 3.6 Riset & Kemiripan Judul TA

- **Metode Pencocokan:** Menggunakan **TF-IDF Unigram + Bigram Cosine Similarity** (`model/riset/`) untuk mengukur kemiripan judul utuh, objek, dan metode penelitian terhadap arsip TA serta menyelaraskannya dengan tema Roadmap Penelitian TI UHO.
- **Privasi Data:** Bagi pengguna Mahasiswa, identitas penulis pembanding (NIM & nama mahasiswa) dianonimkan di hasil pemeriksaan.

---

### 3.7 Evaluasi Dosen oleh Mahasiswa (EDOM)

- **Anonimitas Terpisah:** Tabel `edom_responses` sama sekali tidak menyimpan `nim` maupun `assignment_id`; status sudah mengisi dicatat terpisah pada `edom_assignments`.
- **Ambang Privasi (`n >= 5`):** Hasil evaluasi dosen dan rekap kelas hanya dibuka setelah periode ditutup **dan** jumlah responden minimal 5 mahasiswa.
- **Analitik KMeans, Kehadiran Perkuliahan, & Upload Baru:** Admin/Kajur dapat menugaskan kuesioner per angkatan (`/edom/assign-cohort`) atau mengunggah data CSV/XLSX semester baru ke `data/edom/semesters/`. Peringkat konsistensi kehadiran perkuliahan dosen diurutkan berdasarkan **rata-rata pertemuan per kelas** (bukan total kelas kumulatif), sedangkan klaster komentar memakai `KMeans (K=4)` yang metriknya dipantau Kajur di `/audit-model`.

---

## 4. Peta Struktur Folder

```text
proyek-data-science/
├── app.py                        # Entrypoint FastAPI/Uvicorn
├── JALANKAN_WINDOWS.bat          # Menyiapkan venv & menyalakan server lokal
├── UJI_WINDOWS.bat               # Menjalankan seluruh 14 rangkaian pengujian
├── BUILD_FRONTEND.bat            # Build produksi React ke frontend/dist/
├── README.md                     # Dokumentasi proyek ini
│
├── backend/                      # API FastAPI, logika bisnis, DB, & test suite
│   ├── app/
│   │   ├── main.py               # App FastAPI, middleware, auth, & dispatcher SPA
│   │   ├── core/                 # Config, DB, loader workbook, keamanan, navigasi
│   │   ├── shared/               # Mesin peringatan 5 topik & payload kontrak UI
│   │   └── modules/              # 8 modul layanan domain (administrasi .. tugas_akhir)
│   └── tests/                    # 13 berkas pengujian backend, API, & SSR React
│
├── frontend/                     # Antarmuka SPA React + Vite
│   ├── src/
│   │   ├── main.jsx & App.jsx    # Entry React, shell layout, routing, asisten
│   │   ├── components/           # Komponen UI bersama & navigasi sidebar
│   │   ├── features/             # Halaman UI per modul (termasuk code-splitting)
│   │   └── lib/                  # Formatter & konstanta lokal Indonesia
│   └── dist/                     # Aset hasil build yang dilayani FastAPI
│
├── model/                        # Artefak ML (.joblib/.npy), skrip inferensi, & metrik
│   ├── akademik/                 # Model Ridge kelulusan, manifest SHA-256, & uji runtime
│   ├── minat_prestasi/           # Katalog kategori minat, lomba, UKM, & HMJ
│   ├── riset/                    # Bundle TF-IDF detektor kemiripan judul TA
│   └── edom/                     # Model KMeans (K=4) topik komentar & embedding
│
├── data/                         # Dataset sumber, indeks retrieval, & arsip hasil analisis
│   ├── akademik/                 # Workbook sumber dataset V7.7 mahasiswa 2018–2026
│   ├── tugas_akhir/              # Data JSON, indeks BM25/TF-IDF, & csv_siap_db/
│   ├── minat_prestasi/           # Dataset simulasi minat & prestasi
│   ├── riset/                    # Dataset/ (TA, dosen, publikasi) & output/ analitik
│   ├── edom/semesters/           # Paket data CSV/XLSX EDOM per semester (2025.2, 2026.1)
│   └── terintegrasi/             # 2 workbook induk terpusat (audit dataset_loader)
│
├── seed/                         # Hash akun awal PBKDF2 (tanpa plaintext)
├── static/                       # CSS tema global, ikon SVG, gambar, font PDF, JS fallback
├── templates/                    # Template HTML Jinja cadangan (?classic=1 / error)
├── scripts/                      # Skrip lint frontend, ekspor terintegrasi, & deploy check
├── docs/
│   ├── panduan/                  # Panduan teknis aktif (PostgreSQL, integrasi model/modul)
│   └── arsip/                    # Laporan uji lama, 3 notebook referensi, & legacy_ui/
└── instance/                     # Runtime lokal (SQLite DB, session.key, upload, arsip_lama)
```

---

## 5. Rincian Isi Tiap Folder & File

### Akar Proyek (`.`)
- `app.py` — Mengekspor objek `app` dari `backend.app.main` agar bisa dijalankan lewat `uvicorn app:app`.
- `requirements.txt` — Daftar dependensi Python inti (FastAPI, Uvicorn, scikit-learn `1.8.0`, SciPy, Pandas, ReportLab, Pillow, Sastrawi, OpenPyXL).
- `requirements-postgres.txt` — Dependensi tambahan produksi untuk PostgreSQL (`SQLAlchemy`, `psycopg[binary]`).
- `requirements-test.txt` — Dependensi untuk menjalankan suite tes (`httpx`, `pytest`).
- `.env.example` — Templat variabel lingkungan (`MONITOR_PRODUCTION`, `MONITOR_HTTPS`, `MONITOR_SESSION_SECRET`, `DATABASE_URL`).
- `.gitignore` — Mengecualikan berkas runtime sensitif/lokal (`instance/`, `.env`, `session.key`, `*.db`, `AKUN_*.txt`, `.venv/`, `node_modules/`).
- `JALANKAN_WINDOWS.bat` — Skrip satu-klik menyalakan server lokal di `http://127.0.0.1:8000`.
- `BUILD_FRONTEND.bat` — Menjalankan `npm ci` dan `npm run build` di folder `frontend/`.
- `UJI_WINDOWS.bat` — Menjalankan seluruh suite pengujian backend, SSR React, dan lint frontend.
- `AKUN_UJI_LOKAL.txt` — Berkas lokal kredensial akun uji (khusus pengujian lokal, diabaikan Git).

---

### `backend/` — Server API FastAPI & Pengujian

#### `backend/app/` & `backend/app/core/`
- `backend/__init__.py` & `backend/app/__init__.py` — Penanda paket Python aplikasi.
- `backend/app/main.py` — Inisialisasi `FastAPI`, mount `/static` dan `/assets`, middleware CSRF/ukuran payload/header keamanan/`ApiPrefix`, endpoint login/logout/notifikasi, dan registrasi semua router.
- `backend/app/core/__init__.py` — Penanda paket modul inti.
- `backend/app/core/config.py` — Konstanta path root (`ROOT`), database default, path `MODEL` & `MANIFEST`, zona waktu `Asia/Makassar`, serta label versi model.
- `backend/app/core/database.py` — Skema tabel inti (`students`, `users`, `profiles`, `mentoring`, `confirmations`, `achievements`, `pa_requests`, `audit_log`), validasi SHA-256 awal, seed akun V6, `recalculate()`, `reminders()`, dan `change_pa()`.
- `backend/app/core/dataset_loader.py` — Pemetaan `REGISTRY` antara dataset individual dan dua workbook induk di `data/terintegrasi/` dengan verifikasi kesetaraan DataFrame.
- `backend/app/core/integration_bridge.py` — Inisialisasi tabel lintas modul (`edom_*`, `integrated_reports`) serta pembentuk payload terpadu kartu ringkasan topik.
- `backend/app/core/navigation.py` — Daftar rute sah, ikon, dan susunan menu navigasi per peran (`NAV`, `INTEGRATED_NAV`, `ROLES`).
- `backend/app/core/security.py` — Helper autentikasi (`user()`, `need()`, `csrf()`, `scope()`, `owned()`, `query_scope()`), validasi input, dan `local_allowed()` (blokir akun awal di luar localhost/via proxy).
- `backend/app/core/storage.py` — Lapisan abstraksi SQLite + PostgreSQL (`PostgresConnection`) lengkap dengan penerjemah SQL (`postgres_sql()` & `PRAGMA table_info`).

#### `backend/app/shared/`
- `backend/app/shared/__init__.py` — Penanda paket `shared`.
- `backend/app/shared/alerts.py` — Mesin peringatan lintas 5 topik (`alerts()`) dengan pemisahan kategori butuh tindakan vs info, pencatatan cek judul (`record_title()`), dan query asisten.
- `backend/app/shared/portal_contract.py` — Pembentuk payload JSON standar untuk React (`make_payload()`), ringkasan metrik, `advisor_rank()`, `student_view()`, dan detail 360°.

#### `backend/app/modules/` (8 Modul Layanan)
- **`administrasi/`**
  - `__init__.py` — Penanda paket modul administrasi.
  - `router.py` — Endpoint ubah sandi (`POST /password`), kelola & reset pengguna (`/pengguna/create`, `/pengguna/{uid}/reset`), serta log audit Kajur (`GET /audit`).
- **`akademik/`**
  - `__init__.py` — Penanda paket modul akademik.
  - `router.py` — Endpoint hasil model, prediksi/simulasi manual, CRUD mahasiswa, impor/ekspor CSV, profil & foto 3×4, dokumen PDF, serta prestasi PA.
  - `service.py` — Pembungkus inferensi model Ridge (`model/akademik/model_runtime_revisi.py`), validasi KHS Sem 1–4, dan sanitasi gambar/dokumen profil.
- **`asisten/`**
  - `__init__.py` — Penanda paket modul asisten.
  - `router.py` — Endpoint `POST /assistant/query`.
  - `service.py` — Mesin penjawab `TI Academic Assistant` berbasis aturan & filter cakupan peran pengguna.
- **`bimbingan/`**
  - `__init__.py` — Penanda paket modul bimbingan.
  - `router.py` — Endpoint pengajuan/undangan/penetapan PA, jadwal bimbingan WITA, verifikasi QR kartu, dan persetujuan 4 sesi Kajur.
  - `service.py` — Logika alur bimbingan, guard waktu selesai mode produksi (`early_demo`), dan sinkronisasi status Kartu Kontrol.
  - `pa_recommend.py` — Mesin pencocokan rekomendasi PA berdasarkan kesamaan minat mahasiswa dan beban bimbingan dosen.
  - `control_card.py` — Generator PDF Kartu Kontrol A4 menggunakan ReportLab dengan tanda tangan/QR token HMAC.
- **`edom/`**
  - `__init__.py` — Penanda paket modul EDOM.
  - `router.py` — Endpoint isi kuesioner anonim, kelola periode, penugasan massal angkatan, upload data semester, serta ekspor rekap.
  - `runtime_service.py` — Parser, cache, dan validasi berkas CSV/XLSX per semester pada `data/edom/semesters/`.
  - `aggregator.py` — Penghitung agregat anonim dari database & file semester dengan penegakan ambang minimal `n >= 5` responden.
- **`minat_prestasi/`**
  - `__init__.py` — Penanda paket modul minat & prestasi.
  - `router.py` — Endpoint portal minat, formulir publik Maba (`/maba-form`), simulasi, impor CSV minat, serta lapor & verifikasi bukti prestasi.
  - `service.py` — Mesin pencocokan TF-IDF teks bebas minat mahasiswa terhadap `model/minat_prestasi/topik3_catalog.json`.
  - `sync.py` — Sinkronisasi jumlah prestasi terverifikasi (`Saat Kuliah` Sem 1–4) ke fitur inferensi model kelulusan.
  - `ui_context.py` — Pembentuk konteks data simulasi CSV (`data/minat_prestasi/`) dan daftar prestasi untuk tampilan portal.
- **`riset/`**
  - `__init__.py` — Penanda paket modul riset.
  - `config.py` — Path konfigurasi dataset (`data/riset/`) dan artefak model (`model/riset/`).
  - `schemas.py` — Skema Pydantic request/response endpoint `/topik4/*`.
  - `database_conn.py` — Koneksi data riset & kompatibilitas skema PostgreSQL/SQLite.
  - `schema_real.sql` — Skema DDL tabel arsip tugas akhir, dosen, publikasi, dan roadmap riset.
  - `text_utils.py` — Praproses teks & pembobotan kata berbahasa Indonesia (Sastrawi).
  - `ml_service.py` — Inferensi detektor kemiripan judul TA & keselarasan tema Roadmap TI UHO.
  - `data_service.py` — Query arsip TA, direktori penguji, publikasi, peluang topik, dan tren topik.
  - `analytics.py` — Agregasi statistik tren, pemetaan 2D, dan anonimisasi penulis untuk peran Mahasiswa.
  - `router.py` — Kumpulan endpoint `/topik4/*`.
- **`tugas_akhir/`**
  - `__init__.py` — Penanda paket modul Tugas Akhir.
  - `nav.py` — Definisi sub-navigasi internal modul Tugas Akhir.
  - `schema.sql` — Skema DDL tabel pengajuan judul, bimbingan TA, kandidat ujian, dan jadwal MILP.
  - `store_helpers.py` — Loader JSON/indeks `data/tugas_akhir/` dan helper baca-tulis store SQLite/PostgreSQL.
  - `engine.py` — Mesin retrieval pencocokan dosen pembimbing gabungan `TF-IDF + BM25 + RRF`.
  - `milp_jumat.py` — Optimizer penjadwalan sidang hari Jumat menggunakan solver `SciPy HiGHS MILP`.
  - `pengajuan_service.py` — Logika pengajuan judul, seleksi P1/P2, ACC pembimbing, dan penetapan tim penguji.
  - `monitoring_service.py` — Pemantauan masa bimbingan (batas 90/180 hari) serta rekap beban dosen (`8/8/12`).
  - `jadwal_service.py` — Manajemen kandidat ujian Jumat, eksekusi jadwal MILP, dan penjadwalan manual.
  - `service.py` — Fasade utama pemanggil layanan pengajuan, monitoring, dan penjadwalan Tugas Akhir.
  - `router.py` — Kumpulan endpoint `/topik1/*`.

#### `backend/tests/` (13 Berkas Suite Uji)
- `test_integration.py` — 79 tes inti: login 4 peran, 874 mahasiswa, 363 hasil model V7.2, CSRF, upload foto 3×4 & PDF, bimbingan 4 sesi, dan prestasi.
- `test_pa_superadmin.py` — 101 tes portal terpisah Kajur, pengajuan/undangan PA, pindah PA, dan audit log.
- `test_react_portal.py` — 262 tes kontrak API JSON `/api/*` seluruh peran sekaligus pengekspor `REACT_TEST_PAYLOADS`.
- `test_react_render.cjs` — Uji SSR Node.js atas 275+ payload React (cek `<label>` yatim & validasi tautan internal per peran).
- `test_revisi_v75.py` — 42 tes status lulus, simulasi manual, faktor keterlambatan Ridge, crop foto 3×4, dan jadwal bimbingan.
- `test_revisi_v76.py` — 32 tes kandidat simulasi, batas prestasi, pembatalan bimbingan, dan token QR PDF.
- `test_student_accounts_v761.py` — 20 tes akun angkatan 2024, proteksi sandi default di luar localhost, dan idempotensi migrasi.
- `test_revisi_v77.py` — 29 tes simulasi pribadi vs angkatan, metadata 214 ID prestasi, dan reset kata sandi.
- `test_legacy_login.py` — 89 tes kompatibilitas hash 35 akun V6 dan 7 alias NIP dosen.
- `test_integrasi_lima.py` — Smoke test integrasi 5 modul, 4 peran, 82 akun angkatan 2024, dan ambang anonim EDOM.
- `test_portal_v8.py` — Konsistensi lintas modul, isolasi status wisuda operasional, asisten 5 topik, dan auto-resolve peringatan EDOM.
- `test_ux_v8.py` — Alur UX V8: `/maba-form` publik, penugasan EDOM angkatan, `/audit-model`, detail 360°, TA 2 tahap, CRUD akademik, dan guard rute.
- `test_production_postgres.py` — Uji translasi sintaks SQL PostgreSQL, guard ketat `MONITOR_PRODUCTION=1`, dan bebas warning versi `.joblib`.

---

### `frontend/` — Antarmuka React + Vite

#### Root & Kerangka Utama (`frontend/` & `frontend/src/`)
- `frontend/index.html` — Shell HTML root pemuat stylesheet `/static/` dan skrip entry React.
- `frontend/package.json` & `frontend/package-lock.json` — Konfigurasi dependensi React 18, Vite 6, serta skrip `dev`, `build`, `lint`, `check`.
- `frontend/vite.config.js` — Konfigurasi build produksi ke `frontend/dist/`.
- `frontend/dist/` — Hasil bundle JS/CSS siap saji yang disajikan FastAPI.
- `frontend/src/main.jsx` — Titik mount aplikasi React ke DOM `#root`.
- `frontend/src/App.jsx` — State global aplikasi, fetch API, drawer sidebar responsif, guard error dalam shell (`pageError` & `PageErrorBoundary`), asisten akademik, modal, toast, dan dispatcher halaman.
- `frontend/src/lib/formatters.js` — Pemformat tanggal/angka Indonesia, kamus label `ROLE`, daftar rute modul, dan saran pertanyaan asisten.
- `frontend/src/components/CommonUI.jsx` — Primitif UI bersama (`Brand`, `Banner`, `Card`, `Stat`, `Table`, `Pill`, `Form`, `Select`, `Paging`, `Info`, `Icon`, `MotionToggle`, `AssistantHistory`).
- `frontend/src/components/Navigation.jsx` — Pengelompokan menu sidebar `NAV_GROUPS` per peran dengan urutan layanan `4 → 1 → 2 → 3 → 5` (*Riset & Kemiripan TA → Tugas Akhir → Akademik & Bimbingan → Minat & Prestasi → EDOM*) serta Administrasi.

#### Fitur UI per Layanan (`frontend/src/features/`)
- **`auth/`**
  - `LoginPage.jsx` — Halaman login 3 peran (`/login`) dan portal terpisah Kajur (`/kajur/login`).
- **`administrasi/`**
  - `AdminViews.jsx` — Halaman akun pengguna (`Accounts`, `CredentialResult`), ubah sandi (`Password`), log audit (`Audit`), panduan (`Guide`), dan panel evaluasi model Kajur (`AuditMetodologiPage`).
- **`akademik/`**
  - `index.jsx` — Ekspor modul komponen akademik.
  - `DashboardWidgets.jsx` — Grafik tren IPS/IPK/SKS, ringkasan prodi, peringkat PA, serta checklist fokus tindakan.
  - `StudentManagementView.jsx` — Tabel mahasiswa, filter simetris, form tambah/edit KHS, impor CSV, dan hapus aman Kajur.
  - `PrediksiSimulasiView.jsx` — Kartu risiko kelulusan, faktor keterlambatan Ridge, simulasi manual, dan rekap per angkatan.
  - `PeringatanView.jsx` — Pusat peringatan dengan filter *Butuh Tindak Lanjut* vs *Info*.
  - `ProfilBiodataView.jsx` — Halaman biodata, kartu detail 360° lintas modul, upload dokumen PDF, dan editor crop foto 3×4.
  - `PrestasiPAView.jsx` — Ringkasan prestasi mahasiswa bimbingan bagi Dosen PA.
- **`bimbingan/`**
  - `index.jsx` — Ekspor komponen bimbingan & PA.
  - `PenasihatAkademikView.jsx` — Pengajuan PA mahasiswa, undangan PA dari dosen, serta penetapan/pindah PA oleh Kajur.
  - `JadwalBimbinganView.jsx` — Pengingat jadwal, pengajuan sesi bimbingan WITA, persetujuan, dan aksi penyelesaian sesi.
  - `KonfirmasiKartuView.jsx` — Antrean pengesahan Kartu Kontrol 4 sesi oleh Kajur dan tombol unduh PDF resmi.
  - `RekomendasiPAView.jsx` — Halaman optimasi rekomendasi PA berbasis kecocokan minat & beban mahasiswa.
- **`tugas_akhir/`**
  - `index.jsx` — Ekspor komponen Tugas Akhir.
  - `tugas_akhir.css` — Gaya visual khusus kartu/tabel Tugas Akhir.
  - `TugasAkhirShared.jsx` — Komponen bersama, badge status, dan daftar KBK/dosen TA.
  - `PengajuanStatusView.jsx` — Beranda TA, status mahasiswa, form pengajuan judul, dan panel bimbingan TA dosen.
  - `SeleksiMonitoringView.jsx` — Halaman seleksi P1/P2/Penguji (2 tahap) dan pemantauan batas 90/180 hari.
  - `JadwalBebanView.jsx` — Penjadwalan ujian Jumat (`MILP` & manual) serta indikator beban kuota `8/8/12` dosen.
- **`minat_prestasi/`**
  - `index.jsx` — Ekspor komponen minat & prestasi.
  - `MinatPortalView.jsx` — Formulir publik `MabaFormPage`, manajemen tautan Maba, simulasi minat, dan profil minat mahasiswa.
  - `MinatBimbinganView.jsx` — Tampilan pemetaan minat khusus mahasiswa bimbingan dosen.
  - `PrestasiView.jsx` — Pelaporan bukti prestasi (SMA/Kuliah) dan halaman verifikasi staf/PA/Kajur.
- **`riset/`**
  - `index.jsx` — Ekspor komponen modul riset.
  - `RisetUI.jsx` — Primitif kartu, tabel, badge, dan helper fetch `/api/topik4`.
  - `RisetAnalisisView.jsx` — Tampilan cek kemiripan judul TA, keselarasan Roadmap TI UHO, dan tren topik riset.
  - `RisetDirektoriView.jsx` — Direktori profil penguji/publikasi dosen dan eksplorasi arsip TA.
- **`edom/`**
  - `index.jsx` — Ekspor komponen modul EDOM.
  - `EdomUI.jsx` — Komponen grafik sensitivitas K, stabilitas ARI, scatter plot, donut, `EdomGroups`, dan tab navigasi EDOM.
  - `EdomRekapView.jsx` — Dashboard ringkasan agregat EDOM terpadu.
  - `EdomDetailTabs.jsx` — Tab rincian per dosen, perkuliahan, mata kuliah, klaster tema komentar, dan laporan AI.
  - `EdomKelolaView.jsx` — Kelola periode, penugasan massal angkatan, panel upload semester baru, dan ringkasan audit model EDOM.
  - `EdomPersonalView.jsx` — Formulir pengisian kuesioner anonim mahasiswa (`EdomIsiView`) dan lihat hasil pribadi dosen (`EdomSayaView`).

---

### `model/` — Artefak Model & Evaluasi

- `model/__init__.py` — Penanda paket Python `model`.
- **`model/akademik/`**
  - `__init__.py` — Penanda paket modul runtime akademik.
  - `model_lama_studi_siap_integrasi.joblib` — Model Ridge Regression terlatih (`scikit-learn==1.8.0`).
  - `model_runtime_revisi.py` — Mesin inferensi, validasi skema fitur, dan deteksi keterlambatan > 48 bulan.
  - `manifest_model_revisi.json` — Daftar kolom, ambang batas, metrik, dan checksum SHA-256 dataset acuan.
  - `uji_runtime.py` — Suite uji penerimaan mandiri 33 kasus kontrak inferensi.
  - `requirements_model.txt` — Kebutuhan versi pustaka khusus paket model akademik.
  - `hasil_prediksi_2023_2026_revisi.csv` — Keluaran acuan 363 baris untuk verifikasi konsistensi model.
  - `evaluasi_temporal_2022.csv` & `validasi_temporal.csv` — Rekaman evaluasi temporal historis model.
  - `ringkasan_prediksi.csv` & `laporan_uji_runtime.json` — Ringkasan metrik prediksi dan laporan uji ekspor.
- **`model/minat_prestasi/`**
  - `topik3_catalog.json` — Katalog pemetaan kata kunci minat ke rekomendasi lomba, UKM, dan divisi HMJ.
- **`model/riset/`**
  - `detektor_kemiripan.joblib` — Model TF-IDF deteksi kemiripan judul tugas akhir (`scikit-learn==1.8.0`).
  - `web_bundle.joblib` — Bundle matriks TF-IDF & indeks referensi arsip TA untuk layanan API cepat (`scikit-learn==1.8.0`).
- **`model/edom/`**
  - `kmeans_topik.joblib` — Model klasterisasi `KMeans (K=4)` komentar mahasiswa (`scikit-learn==1.8.0`).
  - `embeddings_komentar.npy` — Vektor embedding komentar untuk komputasi klaster EDOM.
  - `edom_utils.py` — Utilitas teks, klasterisasi, dan pelabelan tema evaluasi EDOM.
  - `config_model.json`, `final_parameters.json`, & `manifest_model.json` — Parameter konfigurasi dan metadata pelatihan model EDOM.

---

### `data/` — Dataset Sumber & Snapshot Analisis

- **`data/akademik/`**
  - `data_ds_terisi_18-22_v7_7_prestasi.xlsx` — Dataset historis mahasiswa angkatan 2018–2022 + fitur prestasi.
  - `data_ds_terisi_23-26_v7_7_prestasi.xlsx` — Dataset aktif mahasiswa angkatan 2023–2026 + fitur prestasi.
  - `README.md` — Catatan spesifikasi kolom dan asal data V7.7.
- **`data/tugas_akhir/`**
  - `data.json` — Basis data operasional awal modul Tugas Akhir (pengajuan, topik, profil dosen).
  - `index.bin` — Indeks biner retrieval TF-IDF/BM25 terhadap 1.409 arsip dokumen.
  - `jadwal_jumat_milp.json` — Hasil jadwal sidang Jumat keluaran solver MILP.
  - `manifest.json` & `README.md` — Metadata sinkronisasi dan panduan berkas paket Tugas Akhir.
  - `csv_siap_db/` — 8 berkas CSV ternormalisasi (`benchmark_milp_jumat.csv`, `dosen_profil.csv`, `jadwal_mengajar_dosen.csv`, `jadwal_milp_jumat.csv`, `jadwal_riil_prodi.csv`, `kandidat_ujian.csv`, `monitoring_ta.csv`, `rekap_monitoring_dosen.csv`).
- **`data/minat_prestasi/`**
  - `topik3_minat_2022_simulasi.csv` & `topik3_prestasi_2022_simulasi.csv` — Data simulasi awal minat dan prestasi angkatan 2022.
- **`data/riset/`**
  - `Dataset/` — 6 dataset sumber (`Dataset_TA_Gabungan FIX.csv`, `dosen.csv`, `riwayat_pengajaran.csv`, `Riwayat_publikasi.csv`, `roadmap_penelitian.csv`, `label_pasangan_v2(8) (1).csv`).
  - `output/` — 13 berkas keluaran analisis topik, tren, peta topik PNG (`dashboard_topik.png`, `peta_topik_2d.png`), statistik penguji, peluang TA, dan validasi roadmap.
- **`data/edom/semesters/`**
  - `2025.2/` — Paket evaluasi lengkap semester 2025.2 (12 berkas CSV aspek/dimensi/dosen/kelas/mk/topik + `ringkasan_EDOM_agregat.xlsx`).
  - `2026.1/` — Paket unggahan `Evaluasi_Perkuliahan_UTS_UAS_PerKelas_Ganjil_2026_2027.xlsx`.
- **`data/terintegrasi/`**
  - `Dataset_Akademik_TI_UHO.xlsx` — Workbook induk data akademik, bimbingan, minat, dan TA.
  - `Dataset_Penelitian_EDOM_TI_UHO.xlsx` — Workbook induk data penelitian dosen dan hasil EDOM.

---

### `seed/`, `scripts/`, `docs/`, `static/`, `templates/`, & `instance/`

- **`seed/`**
  - `akun_v6_hash.json` — 35 hash PBKDF2 akun awal V6 dan 7 alias NIP dosen.
  - `akun_2024_hash.json` — 82 hash akun mahasiswa angkatan 2024.
- **`scripts/`**
  - `check_frontend.mjs` — Script lint (keamanan HTML, `<label>`, kelengkapan impor komponen JSX) dan verifikasi kompilasi esbuild seluruh file JSX/JS `frontend/src/`.
  - `demo_model_integration.py` — Uji cepat integrasi inferensi 5 topik dalam satu eksekusi JSON.
  - `deploy_pack_tugas_akhir.py` — Verifikator integritas dan sinkronisasi data paket Tugas Akhir.
  - `export_dataset_source.py` — Pembangun ulang workbook induk di `data/terintegrasi/`.
  - `seed_riset.py` — Utilitas seeding tabel riset ke PostgreSQL.
- **`docs/panduan/`**
  - [DEPLOY_POSTGRESQL.md](docs/panduan/DEPLOY_POSTGRESQL.md) — Panduan konfigurasi PostgreSQL, TLS reverse proxy, dan keamanan mode produksi.
  - `INTEGRASI_MODEL_KELULUSAN.md` — Spesifikasi kontrak input/output model kelulusan.
  - `INTEGRASI_DEPLOY_TOPIK1.md` — Panduan paket & sinkronisasi data modul Tugas Akhir.
  - `INTEGRASI_TOPIK4.md` — Panduan struktur API dan dataset modul Riset.
- **`docs/arsip/`**
  - Laporan uji & riwayat rilis: `LAPORAN_UJI.txt`, `LAPORAN_UJI_V77_ASLI.txt`, `LAPORAN_AUDIT_V8.txt`, `HASIL_DEMO_MODEL.json`, `README_V77_ASLI.md`, `README_V8.md`.
  - Notebook referensi: `Model_Integrasi_5_Topik.ipynb`, `Proyek_2_Final_SIAP_INTEGRASI.ipynb`, `notebook_topik4.ipynb`.
  - `legacy_ui/` — Berkas antarmuka lama yang tidak lagi dipakai React (`admin.html`, `assistant.js`, `motion.js`, `login-art.svg`, `graduation.svg`).
- **`instance/`** *(lokal, tidak masuk Git)*
  - `monitor_v72.db` — Database SQLite aktif lokal.
  - `session.key` — Kunci penanda tangan cookie sesi lokal.
  - `AKUN_DEMO.txt` — Catatan akun lokal Kajur saat berjalan pertama kali di localhost.
  - `uploads/` — Penyimpanan lokal berkas unggahan bukti prestasi/dokumen.
  - `arsip_lama/` — Arsip runtime lama (`backup_pre_tahap0/`, `monitor_v6.db`, `AKUN_LOGIN_V6.txt`, `demo_accounts.local.json`, dan salinan CSV topik 3).

<details>
<summary><strong>Lihat daftar file <code>static/</code> (21 file) dan <code>templates/</code> (9 file)</strong></summary>

- **`static/` (Aset CSS, Ikon, Font PDF, & JS Fallback)**
  - Stylesheet: `style.css`, `theme-v7.css`, `theme-v71.css`, `react-v6.css`, `revisi-v75.css`, `revisi-v76.css`, `motion.css`, `motion-v61.css`, `assistant.css`, `topic5.css`, `integration.css`, `integrasi.css`.
  - Skrip fallback klasik: `app.js`, `integrasi.js`.
  - Gambar & ikon: `logo.webp`, `campus-uho.webp`, `icons-v6.svg`, `uho-control-card-logo.png`.
  - Font Kartu Kontrol PDF (`pdf-fonts/`): `LiberationSerif-Regular.ttf`, `LiberationSerif-Bold.ttf`, `LICENSE.txt`.
- **`templates/` (Jinja HTML Cadangan saat `?classic=1` atau Error Server)**
  - `base.html`, `portal.html`, `login.html`, `page.html`, `parts.html`, `pa_content.html`, `audit_content.html`, `icons.html`, `error.html`.

</details>

---

## 6. Pengujian & Persiapan Deploy

- **Pengujian lengkap (14 pemeriksaan):** Jalankan `UJI_WINDOWS.bat` atau jalankan masing-masing skrip di `backend/tests/` + `node backend/tests/test_react_render.cjs` (dengan `REACT_TEST_PAYLOADS` dari `test_react_portal.py`) + `npm run lint` di `frontend/`.
- **Deployment server / PostgreSQL:** Ikuti panduan langkah demi langkah di [DEPLOY_POSTGRESQL.md](docs/panduan/DEPLOY_POSTGRESQL.md) dan lengkapi variabel lingkungan berdasarkan [.env.example](.env.example) (`MONITOR_PRODUCTION=1`, `MONITOR_HTTPS=1`, `DATABASE_URL`, `MONITOR_SESSION_SECRET`).

---

## 7. Referensi Endpoint Utama

<details>
<summary><strong>Klik untuk melihat daftar endpoint API per layanan</strong></summary>

| Area | Endpoint |
|---|---|
| **Autentikasi & Umum** | `POST /login`, `POST /kajur/login`, `POST /logout`, `GET /{page}`, `POST /alert/{key}`, `POST /read-notifications`, `POST /assistant/query` |
| **Akademik & Profil** | `GET /model-results`, `POST /predict`, `POST /predict/manual`, `POST /mahasiswa/create`, `POST /mahasiswa/import`, `GET /mahasiswa/template-csv`, `GET /detail/{nim}`, `POST /detail/{nim}/academic`, `POST /detail/{nim}/delete`, `POST /profil`, `GET /export` |
| **PA & Bimbingan** | `GET /pa`, `POST /pa/request`, `POST /pa/change-request`, `POST /pa/{rid}/decision`, `POST /pa/assign`, `POST /bimbingan/request`, `POST /bimbingan/{mid}/action`, `POST /konfirmasi/{cid}/decision`, `POST /konfirmasi/{cid}/resubmit`, `GET /konfirmasi/{cid}/pdf`, `GET /verifikasi-kartu/{cid}` |
| **Tugas Akhir** | `POST /topik1/pengajuan`, `POST /topik1/pengajuan/{pid}/batal`, `POST /topik1/rekomendasi`, `POST /topik1/pengajuan/{pid}/tetapkan`, `POST /topik1/pengajuan/{pid}/tolak`, `POST /topik1/pengajuan/{pid}/acc-pembimbing`, `POST /topik1/jadwal`, `POST /topik1/jadwal/optimasi-milp`, `GET /topik1/{section}` |
| **Minat & Prestasi** | `GET /maba-form`, `POST /maba-form/submit`, `POST /minat/save`, `POST /minat/invite`, `POST /minat/invite/toggle`, `POST /minat/import-csv`, `POST /minat/simulate`, `POST /prestasi-bukti/lapor`, `POST /prestasi-bukti/{pid}/verify` |
| **Riset** | `GET /topik4/health`, `GET /topik4/tren`, `GET /topik4/topik`, `POST /topik4/kemiripan`, `GET /topik4/keselarasan`, `GET /topik4/peluang`, `GET /topik4/dosen`, `GET /topik4/explore` |
| **EDOM** | `GET /edom/data`, `POST /edom/upload`, `GET /edom/export/{key}`, `POST /edom/submit`, `POST /edom/period`, `POST /edom/toggle`, `POST /edom/assign-cohort` |
| **Administrasi** | `POST /password`, `POST /pengguna/create`, `POST /pengguna/{uid}/reset`, `GET /audit` |

</details>
