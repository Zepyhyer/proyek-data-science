# Portal Akademik Terpadu Teknik Informatika UHO

Sistem informasi akademik terpadu berbasis peran untuk **Jurusan Teknik Informatika, Fakultas Teknik, Universitas Halu Oleo (UHO)**. Portal ini mengintegrasikan pemantauan akademik & prediksi lama studi, penasihat akademik & bimbingan 4 sesi, alur tugas akhir & optimasi jadwal ujian, pemetaan minat bakat & prestasi, analisis riset & kemiripan judul, evaluasi dosen (EDOM) anonim, administrasi/audit sistem, serta asisten akademik dalam satu aplikasi **FastAPI + React (Vite)**.

---

## Ringkasan Layanan

| Layanan | Fungsi Utama | Modul Backend | Fitur Frontend |
|---|---|---|---|
| **Autentikasi & Keamanan** | Login 3 peran (`/login`), portal khusus Kajur (`/kajur/login`), sesi bertanda `auth_version`, CSRF, gerbang akun awal | `backend/app/main.py`, `core/security.py` | `features/auth/LoginPage.jsx` |
| **Akademik & Estimasi Studi** | Data mahasiswa, perkembangan IPS/IPK/SKS Sem 1–4, estimasi kelulusan (Ridge Regression), simulasi manual, CRUD & impor CSV | `modules/akademik/` | `features/akademik/` |
| **Bimbingan & Penasihat Akademik** | Pengajuan/undangan/penetapan PA, rekomendasi PA sesuai minat, jadwal bimbingan WITA, Kartu Kontrol 4 sesi PDF + QR | `modules/bimbingan/` | `features/bimbingan/` |
| **Tugas Akhir** | Pengajuan judul, seleksi pembimbing 2 tahap (`TF-IDF + BM25 + RRF`), ACC pembimbing, penguji, jadwal Jumat (`HiGHS MILP`) | `modules/tugas_akhir/` | `features/tugas_akhir/` |
| **Minat & Prestasi** | Pemetaan minat bebas berbasis TF-IDF, formulir Maba publik (`/maba-form`), pelaporan & verifikasi bukti prestasi | `modules/minat_prestasi/` | `features/minat_prestasi/` |
| **Riset & Kemiripan TA** | Cek kemiripan judul (`TF-IDF Cosine`), keselarasan Roadmap TI UHO, tren topik, direktori penguji & arsip TA | `modules/riset/` | `features/riset/` |
| **Evaluasi Dosen (EDOM)** | Pengisian kuesioner anonim, kelola periode & penugasan per angkatan, upload CSV/XLSX per semester, klasterisasi komentar (`KMeans`) | `modules/edom/` | `features/edom/` |
| **Administrasi & Audit** | Manajemen akun, reset kata sandi, `audit_log` riwayat perubahan, serta panel evaluasi model khusus Kajur (`/audit-model`) | `modules/administrasi/` | `features/administrasi/` |
| **Asisten Akademik** | `TI Academic Assistant` berbasis aturan & konteks cakupan akun | `modules/asisten/` | `App.jsx` |

---

## Teknologi Utama

- **Backend:** Python 3.12, FastAPI, Uvicorn, Pydantic, ReportLab (PDF Kartu Kontrol), Pillow (sanitasi foto 3×4).
- **Frontend:** React 18, Vite 6 (SPA dengan `React.lazy` code-splitting per modul + CSS modular).
- **Data & Machine Learning:** `scikit-learn==1.8.0`, `scipy` (HiGHS MILP), `pandas`, `numpy`, `joblib`, `Sastrawi`, `openpyxl`.
- **Database:** SQLite (mode lokal/demo) dan **PostgreSQL** (`psycopg v3` + `SQLAlchemy` melalui lapisan abstraksi `backend/app/core/storage.py`).

---

## Peran Pengguna & Matriks Hak Akses

Setiap permintaan ke API/halaman divalidasi di backend melalui `need()`, `scope()`, dan `owned()` (`backend/app/core/security.py`), bukan hanya disembunyikan di menu UI.

| Fitur / Kewenangan | Mahasiswa | Dosen PA | Admin Prodi | Ketua Jurusan (Kajur) |
|---|---|---|---|---|
| **Portal Login** | `/login` | `/login` | `/login` | `/kajur/login` (terpisah) |
| **Cakupan Data Mahasiswa** | Hanya data diri sendiri | Hanya mahasiswa bimbingan PA | Seluruh prodi | Seluruh prodi + catatan privat |
| **CRUD Data Akademik & Impor CSV** | — | — | Tambah, edit KHS, impor CSV | Tambah, edit KHS, impor CSV, **hapus aman** |
| **Penasihat Akademik (PA)** | Ajukan PA (jika kosong) / ajukan pindah PA | Terima/tolak pengajuan, undang mhs tanpa PA | Pantau & lihat rekomendasi PA | **Penetapan langsung, koreksi SK, putus pindah PA** |
| **Bimbingan 4 Sesi & Kartu Kontrol** | Ajukan jadwal, unduh PDF setelah ACC Kajur | Setujui, tolak, batalkan, tandai selesai | Pantau bimbingan & kartu | Supervisi jadwal (wajib alasan), **sahkan / tolak kartu** |
| **Tugas Akhir (2 Tahap)** | Ajukan judul, cek jadwal | Lihat bimbingan TA, **ACC Layak Ujian** | Seleksi P1/P2/Penguji, kelola jadwal MILP | Kewenangan penuh Prodi + **ACC Pembimbing** |
| **Minat & Verifikasi Prestasi** | Isi minat, lapor bukti prestasi | Pantau minat mhs bimbingan, verifikasi prestasi PA | Kelola tautan Maba, simulasi, verifikasi berkas | Penuh + verifikasi final |
| **Riset & Kemiripan TA** | Cek kemiripan, tren, roadmap | Semua fitur + direktori dosen & arsip TA | Semua fitur + direktori dosen & arsip TA | Semua fitur + direktori dosen & arsip TA |
| **EDOM** | Isi kuesioner semester berjalan | Lihat hasil EDOM pribadi (`n >= 5`) | Kelola periode, penugasan, upload CSV/XLSX, rekap | Kelola + lihat seluruh rekap mutu |
| **Audit Sistem & Audit Model** | — | — | — | **Eksklusif Kajur** (`/audit` & `/audit-model`) |

---

## Alur Sistem Detail & Terperinci

### 1. Alur Autentikasi, Keamanan Sesi, & Penanganan Error SPA

```mermaid
flowchart LR
    A["Buka / atau /login"] --> B{"Pilih Peran"}
    B -- "Mahasiswa / Dosen / Admin" --> C["POST /login + CSRF"]
    D["Buka /kajur/login"] --> E["POST /kajur/login + CSRF"]
    C --> F["Verifikasi PBKDF2 + Rate Limit"]
    E --> F
    F -- "Gagal >= 8x / 5 mnt" --> G["Blokir sementara"]
    F -- "Akun awal dari luar localhost" --> H["Ditolak oleh local_allowed()"]
    F -- "Sukses" --> I["Session Cookie + auth_version"]
```

- **Proteksi Sesi & Akun Awal:** Password di-hash menggunakan `PBKDF2-HMAC-SHA256` (310.000 iterasi). Setiap ubah sandi atau reset menaikkan kolom `auth_version` sehingga cookie sesi lama otomatis tidak berlaku.
- **Gerbang Produksi (`MONITOR_PRODUCTION=1`):** Akun dengan `local_initial=1` ditolak jika diakses melalui reverse proxy (`X-Forwarded-For`, `X-Forwarded-Host`, Cloudflare headers) maupun di luar localhost.
- **Middleware `ApiPrefix` & SPA Shell:** Browser mengakses rute `/<halaman>`, sementara React SPA memanggil `/api/<halaman>`. Jika pengguna yang sudah login mengakses rute yang tidak berhak/tidak ada (mis. `/mahasiswa` oleh Mahasiswa), shell sidebar & topbar tetap utuh dan area utama menampilkan kartu *"Halaman tidak dapat dimuat"* + tombol *"Kembali ke Beranda"*.

---

### 2. Alur Akademik, Prediksi Kelulusan, & Pengelolaan Data

1. **Inisialisasi & Validasi Dataset:** Saat startup, `database.init()` memvalidasi SHA-256 dataset akademik terhadap `model/manifest_model_revisi.json`, lalu menghitung prediksi awal menggunakan `model/model_lama_studi_siap_integrasi.joblib` (Ridge Regression, ambang tepat waktu **48 bulan**).
2. **Pemantauan & Prediksi:**
   - Mahasiswa yang status operasional Tugas Akhir-nya aktif atau wisuda disinkronkan secara dinamis (`student_rows()`), tanpa menimpa label historis dataset penelitian.
   - Simulasi manual (`/predict/manual`) mendukung mode **mahasiswa aktif** (terikat angkatan yang dipilih) dan **simulasi angkatan** (khusus staf), dan **tidak pernah mengubah** hasil prediksi tersimpan di database.
3. **CRUD Akademik & Audit:**
   - Admin/Kajur dapat menambah mahasiswa (`/mahasiswa/create`), memperbarui nilai KHS Sem 1–4 (`/detail/{nim}/academic`) dengan validasi konsistensi (mis. semester `cuti` tidak boleh diisi IPS), atau mengimpor massal via CSV (`/mahasiswa/import`).
   - Setiap perubahan memicu `recalculate()` dan dicatat ke `audit_log` (nilai sebelum & sesudah). Hapus data (`/detail/{nim}/delete`) hanya tersedia bagi Kajur untuk data yang belum memiliki riwayat bimbingan/akun/TA.

---

### 3. Alur Penasihat Akademik (PA) & Bimbingan 4 Sesi

```mermaid
flowchart TD
    A["Mahasiswa belum punya PA"] --> B["Isi Minat Bakat (/minat-saya)"]
    B --> C["Admin/Kajur lihat Kecocokan PA (/optimasi-pa)"]
    A --> D["Ajukan PA (/pa/request) atau Dosen undang"]
    D --> E["Persetujuan pihak tujuan -> PA aktif"]
    C --> F["Kajur tetapkan langsung (/pa/assign)"]
    E --> G["Mahasiswa ajukan jadwal bimbingan WITA"]
    F --> G
    G --> H["Dosen PA setujui -> laksanakan -> Tandai Selesai"]
    H --> I{"Sudah 4 sesi selesai?"}
    I -- "Belum" --> G
    I -- "Ya (otomatis)" --> J["Masuk antrean Konfirmasi Kajur (/konfirmasi)"]
    J --> K{"Keputusan Kajur"}
    K -- "Perlu perbaikan" --> L["PA kirim ulang tanggapan"]
    L --> J
    K -- "Disetujui Kajur" --> M["Cetak Kartu Kontrol PDF + QR (/konfirmasi/:id/pdf)"]
```

- **Aturan Bentrok & Pindah PA:** Jadwal bimbingan (`Asia/Makassar`) menolak tabrakan waktu (`409`). Saat Kajur mengganti PA mahasiswa, jadwal bimbingan terbuka (`Menunggu PA`/`Disetujui`) otomatis dibatalkan agar tidak berpindah sepihak.
- **Mode Produksi vs Demo:** Pada `MONITOR_PRODUCTION=1`, Dosen PA/Kajur dilarang menandai sesi `Selesai` sebelum waktu berakhir (`end_at`).
- **Verifikasi QR:** Kartu Kontrol PDF A4 dilengkapi QR token HMAC yang terhubung ke `/verifikasi-kartu/{cid}` tanpa membocorkan identitas sensitif publik.

---

### 4. Alur Tugas Akhir (2 Tahap) & Penjadwalan Ujian MILP

```mermaid
flowchart LR
    A["1. Mahasiswa cek kemiripan & ajukan judul (/ta-pengajuan)"] --> B["2. Admin/Kajur seleksi P1 & P2 via RRF (/ta-rekomendasi)"]
    B --> C["Status: Ditetapkan (Belum masuk jadwal ujian)"]
    C --> D["3. Pembimbing / Kajur beri ACC Layak Ujian"]
    D --> E["4. Admin/Kajur tetapkan Tim Penguji"]
    E --> F["Masuk Kandidat Ujian Jumat (/ta-jadwal)"]
    F --> G["Optimasi MILP (3 sesi x 4 ruang) / Jadwal Manual"]
```

- **Tahap 1 (Seleksi Pembimbing):** Admin/Kajur memakai skor rekomendasi gabungan (`TF-IDF + BM25 + Reciprocal Rank Fusion`) dengan indikator batas beban dosen (`8 P1 · 8 P2 · 12 Penguji`).
- **Tahap 2 (ACC & Penguji):** Mahasiswa baru masuk `exam_candidates` setelah pembimbing memberikan `acc_pembimbing` dan tim penguji ditetapkan.
- **Penjadwalan Jumat:** Solver `SciPy HiGHS MILP` (`milp_jumat.py`) menyusun jadwal hari Jumat (Pagi/Siang/Sore di 4 ruang paralel) dengan menghindari bentrok jadwal mengajar dosen.

---

### 5. Alur Minat, Bakat, & Prestasi

- **Formulir Publik Maba (`/maba-form?token=...`):** Jika token diaktifkan oleh Admin/Kajur, calon mahasiswa/Maba dapat mengisi minat langsung **tanpa login** dan langsung melihat rekomendasi lomba/UKM/divisi HMJ. Sistem melindungi NIM yang sudah terdaftar (nama harus cocok, dan akun yang sudah mengisi lewat portal tidak dapat ditimpa anonim). Admin/Dosen yang membuka tautan saat login melihat mode pratinjau ramah.
- **Pelaporan Prestasi Terpusat:** Mahasiswa melaporkan prestasi `Saat Kuliah` atau `Saat SMA` beserta berkas PDF/foto (`/prestasi-bukti/lapor`). Prestasi `Saat Kuliah` semester 1–4 yang terverifikasi oleh PA/Admin/Kajur otomatis menyinkronkan jumlah prestasi untuk inferensi prediksi kelulusan.

---

### 6. Alur Riset & Kemiripan Judul TA

- **Deteksi Kemiripan (`/topik4/kemiripan`):** Menghitung kemiripan judul utuh, objek penelitian, dan metode penelitian terhadap arsip TA menggunakan `TF-IDF Unigram + Bigram Cosine Similarity` (`web_bundle.joblib` & `detektor_kemiripan.joblib`), sekaligus mencocokkan keselarasan dengan tema bernomor Roadmap Penelitian TI UHO.
- **Privasi & Peringatan:** Untuk peran Mahasiswa, hasil pembanding arsip dianonimkan (`NIM` dan `Nama Mahasiswa` disembunyikan). Pemeriksaan dari portal dengan CSRF tersimpan di `portal_title_checks` dan memunculkan peringatan Topik 4 jika melewati ambang.

---

### 7. Alur Evaluasi Dosen oleh Mahasiswa (EDOM)

- **Anonimitas Ketat:** Tabel `edom_responses` tidak memiliki kolom `nim` maupun `assignment`. Status `submitted=1` dicatat terpisah pada `edom_assignments`.
- **Ambang Privasi (`n >= 5`):** Agregat nilai dosen maupun hasil `/edom-saya` hanya ditampilkan bila jumlah responden pada kelas/periode yang sama minimal **5 mahasiswa** setelah periode ditutup.
- **Analitik & Upload Per Semester:** Admin/Kajur dapat membuat periode, menugaskan kuesioner per angkatan (`/edom/assign-cohort`), atau mengunggah paket CSV/XLSX semester baru (`/edom/upload`). Hasil evaluasi komentar menggunakan model klasterisasi `KMeans (K=4)` (`model/topik5/kmeans_topik.joblib`) dan diekspos ke panel `/audit-model` milik Kajur.

---

## Struktur Folder Lengkap

```text
proyek-data-science/
├── app.py                              # Entrypoint Uvicorn (mengimpor backend.app.main:app)
├── requirements.txt                    # Dependensi utama Python (SQLite / lokal)
├── requirements-postgres.txt           # Dependensi tambahan PostgreSQL (SQLAlchemy + psycopg v3)
├── requirements-test.txt               # Dependensi pengujian (pytest/httpx)
├── .env.example                        # Template environment produksi & PostgreSQL
├── .gitignore                          # Mengecualikan instance/, .env, session.key, AKUN_*.txt, *.db
├── JALANKAN_WINDOWS.bat                # Setup venv Python 3.12 & jalankan server lokal Windows
├── BUILD_FRONTEND.bat                  # Build aset React produksi di Windows
├── UJI_WINDOWS.bat                     # Jalankan seluruh 14 pemeriksaan otomatis (Python + SSR + Lint)
├── README.md                           # Dokumentasi utama sistem
│
├── backend/
│   ├── app/
│   │   ├── main.py                     # Inisialisasi FastAPI, middleware ApiPrefix/keamanan, dispatcher SPA
│   │   ├── core/
│   │   │   ├── config.py               # Konstanta path, zona waktu WITA, versi model
│   │   │   ├── database.py             # Skema DB utama, seed awal, lock_student, recalculate, audit_log
│   │   │   ├── dataset_loader.py       # Pembaca Excel/CSV akademik & dataset sumber
│   │   │   ├── integration_bridge.py   # Penghubung konteks lintas 5 topik (EDOM, Topik 1/3/4)
│   │   │   ├── navigation.py           # Definisi menu, ikon, & hak rute per peran (NAV)
│   │   │   ├── security.py             # Session user, CSRF, scope/owned/need, guard produksi
│   │   │   └── storage.py              # Abstraksi koneksi SQLite & translasi dialek PostgreSQL
│   │   ├── shared/
│   │   │   ├── alerts.py               # Mesin peringatan terpadu (urgent vs info) & asisten
│   │   │   └── portal_contract.py      # Pembentuk payload JSON terstandar untuk React SPA
│   │   └── modules/
│   │       ├── administrasi/           # Router ubah sandi, manajemen pengguna, & log audit
│   │       ├── akademik/               # Router & service akademik, CRUD mahasiswa, profil, ekspor CSV
│   │       ├── asisten/                # Router & service tanya-jawab TI Assistant
│   │       ├── bimbingan/              # Router, service, rekomendasi PA, & generator PDF Kartu Kontrol QR
│   │       ├── edom/                   # Router kuesioner portal, agregator anonim, & parser CSV/XLSX
│   │       ├── minat_prestasi/         # Router, TF-IDF minat, sinkronisasi prestasi, & form publik Maba
│   │       ├── riset/                  # Router, layanan data, TF-IDF kemiripan TA, & analitik roadmap
│   │       └── tugas_akhir/            # Router, service pengajuan/monitoring/jadwal, & solver MILP Jumat
│   └── tests/                          # 12 suite tes Python + test_react_render.cjs (SSR & audit tautan)
│
├── frontend/
│   ├── index.html                      # Shell HTML SPA & daftar stylesheet static
│   ├── package.json                    # Skrip dev, build, lint (check_frontend.mjs), & check
│   ├── vite.config.js                  # Konfigurasi Vite code-splitting
│   ├── dist/                           # Hasil build produksi yang disajikan oleh FastAPI
│   └── src/
│       ├── main.jsx                    # Mount point React
│       ├── App.jsx                     # Shell utama (sidebar, topbar, routing, error-boundary SPA, asisten)
│       ├── lib/formatters.js           # Pemformat angka/tanggal Indonesia & konstanta halaman
│       ├── components/
│       │   ├── CommonUI.jsx            # Komponen bersama (Card, Stat, Table, Form, Select, Paging, Icon)
│       │   └── Navigation.jsx          # Pengelompokan & dropdown navigasi sidebar per peran
│       └── features/
│           ├── auth/LoginPage.jsx
│           ├── administrasi/AdminViews.jsx
│           ├── akademik/
│           │   ├── index.jsx
│           │   ├── DashboardWidgets.jsx
│           │   ├── StudentManagementView.jsx
│           │   ├── PrediksiSimulasiView.jsx
│           │   ├── PeringatanView.jsx
│           │   ├── ProfilBiodataView.jsx
│           │   └── PrestasiPAView.jsx
│           ├── bimbingan/
│           │   ├── index.jsx
│           │   ├── PenasihatAkademikView.jsx
│           │   ├── JadwalBimbinganView.jsx
│           │   ├── KonfirmasiKartuView.jsx
│           │   └── RekomendasiPAView.jsx
│           ├── tugas_akhir/
│           │   ├── index.jsx
│           │   ├── tugas_akhir.css
│           │   ├── TugasAkhirShared.jsx
│           │   ├── PengajuanStatusView.jsx
│           │   ├── SeleksiMonitoringView.jsx
│           │   └── JadwalBebanView.jsx
│           ├── minat_prestasi/
│           │   ├── index.jsx
│           │   ├── MinatPortalView.jsx
│           │   ├── MinatBimbinganView.jsx
│           │   └── PrestasiView.jsx
│           ├── riset/
│           │   ├── index.jsx
│           │   ├── RisetUI.jsx
│           │   ├── RisetAnalisisView.jsx
│           │   └── RisetDirektoriView.jsx
│           └── edom/
│               ├── index.jsx
│               ├── EdomUI.jsx
│               ├── EdomRekapView.jsx
│               ├── EdomDetailTabs.jsx
│               ├── EdomKelolaView.jsx
│               └── EdomPersonalView.jsx
│
├── model/                              # Artefak ML (Ridge Regression, TF-IDF Topik 4, KMeans Topik 5)
├── data/                               # Dataset sumber tervalidasi SHA-256, semesters EDOM, & Topik 1/4
├── seed/                               # Hash akun awal V6 & angkatan 2024 (tanpa plaintext)
├── static/                             # CSS tema UHO, ikon SVG, font PDF, & aset gambar
├── templates/                          # Template Jinja cadangan (?classic=1) & halaman error
├── scripts/                            # Skrip cek frontend, sinkronisasi dataset, & demo model
├── docs/
│   ├── panduan/                        # Panduan aktif (DEPLOY_POSTGRESQL.md, integrasi Topik 1 & 4)
│   └── arsip/                          # Laporan audit/uji historis, notebook referensi, & arsip UI lama (`legacy_ui/`)
└── instance/                           # Runtime lokal: SQLite DB, session.key, unggahan (diabaikan Git)
```

---

## Panduan Cepat Menjalankan & Menguji

### Menjalankan Secara Lokal (Windows)
1. Jalankan `JALANKAN_WINDOWS.bat` (otomatis membuat `.venv` Python 3.12, menginstal `requirements.txt`, lalu menjalankan Uvicorn di `http://127.0.0.1:8000`).
2. Portal umum: `http://127.0.0.1:8000` | Portal Ketua Jurusan: `http://127.0.0.1:8000/kajur/login`.
3. Jika mengubah file di `frontend/src/`, jalankan build:
   ```bash
   cd frontend
   npm run check
   ```

### Menjalankan Pengujian Lengkap (14 Pemeriksaan)
Jalankan `UJI_WINDOWS.bat` dari root proyek untuk mengeksekusi secara berurutan:
- **12 suite tes Python (`backend/tests/`):** `test_integration.py`, `test_pa_superadmin.py`, `test_react_portal.py`, `test_revisi_v75.py`, `test_revisi_v76.py`, `test_student_accounts_v761.py`, `test_revisi_v77.py`, `test_legacy_login.py`, `test_integrasi_lima.py`, `test_portal_v8.py`, `test_ux_v8.py`, dan `test_production_postgres.py`.
- **Render & Audit Tautan React (`test_react_render.cjs`):** Merender 275 payload JSON dan memeriksa konsistensi `<label>` serta otorisasi seluruh tautan internal `<a href="/...">`.
- **Lint & Bundle Check Frontend:** `npm run lint` (`scripts/check_frontend.mjs` pada seluruh 38 file JSX/JS).

### Persiapan Deploy Server & PostgreSQL
Untuk deployment produksi menggunakan PostgreSQL, `MONITOR_PRODUCTION=1`, `MONITOR_HTTPS=1`, dan reverse proxy TLS, ikuti panduan lengkap di [DEPLOY_POSTGRESQL.md](docs/panduan/DEPLOY_POSTGRESQL.md) dan salin konfigurasi dari [.env.example](.env.example).

---

## Referensi Endpoint Utama

| Area | Endpoint Utama |
|---|---|
| **Autentikasi & Umum** | `POST /login`, `POST /kajur/login`, `POST /logout`, `GET /{page}`, `POST /alert/{key}`, `POST /read-notifications`, `POST /assistant/query` |
| **Akademik & Profil** | `GET /model-results`, `POST /predict`, `POST /predict/manual`, `POST /mahasiswa/create`, `POST /mahasiswa/import`, `GET /mahasiswa/template-csv`, `GET /detail/{nim}`, `POST /detail/{nim}/academic`, `POST /detail/{nim}/delete`, `POST /profil`, `GET /export` |
| **PA & Bimbingan** | `GET /pa`, `POST /pa/request`, `POST /pa/change-request`, `POST /pa/{rid}/decision`, `POST /pa/assign`, `POST /bimbingan/request`, `POST /bimbingan/{mid}/action`, `POST /konfirmasi/{cid}/decision`, `POST /konfirmasi/{cid}/resubmit`, `GET /konfirmasi/{cid}/pdf`, `GET /verifikasi-kartu/{cid}` |
| **Tugas Akhir** | `POST /topik1/pengajuan`, `POST /topik1/pengajuan/{pid}/batal`, `POST /topik1/rekomendasi`, `POST /topik1/pengajuan/{pid}/tetapkan`, `POST /topik1/pengajuan/{pid}/tolak`, `POST /topik1/pengajuan/{pid}/acc-pembimbing`, `POST /topik1/jadwal`, `POST /topik1/jadwal/optimasi-milp`, `GET /topik1/{section}` |
| **Minat & Prestasi** | `GET /maba-form`, `POST /maba-form/submit`, `POST /minat/save`, `POST /minat/invite`, `POST /minat/invite/toggle`, `POST /minat/import-csv`, `POST /minat/simulate`, `POST /prestasi-bukti/lapor`, `POST /prestasi-bukti/{pid}/verify` |
| **Riset** | `GET /topik4/health`, `GET /topik4/tren`, `GET /topik4/topik`, `POST /topik4/kemiripan`, `GET /topik4/keselarasan`, `GET /topik4/peluang`, `GET /topik4/dosen`, `GET /topik4/explore` |
| **EDOM** | `GET /edom/data`, `POST /edom/upload`, `GET /edom/export/{key}`, `POST /edom/submit`, `POST /edom/period`, `POST /edom/toggle`, `POST /edom/assign-cohort` |
| **Administrasi** | `POST /password`, `POST /pengguna/create`, `POST /pengguna/{uid}/reset`, `GET /audit` |
