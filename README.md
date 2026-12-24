# Portal Akademik Terpadu Teknik Informatika UHO

Sistem informasi akademik terpadu berbasis peran untuk **Jurusan Teknik Informatika, Fakultas Teknik, Universitas Halu Oleo (UHO)**. Portal ini mengintegrasikan pemantauan akademik & prediksi lama studi, penasihat akademik & bimbingan 4 sesi, alur tugas akhir & optimasi jadwal ujian, pemetaan minat bakat & prestasi, analisis riset & kemiripan judul, evaluasi dosen (EDOM) anonim, administrasi/audit sistem, serta asisten akademik dalam satu aplikasi **FastAPI + React (Vite)**.

---

## Ringkasan Layanan

| Layanan | Fungsi Utama | Modul Backend | Fitur Frontend | Model & Data |
|---|---|---|---|---|
| **Autentikasi & Keamanan** | Login 3 peran (`/login`), portal khusus Kajur (`/kajur/login`), sesi `auth_version`, CSRF, gerbang akun awal | `backend/app/main.py`, `core/security.py` | `features/auth/` | `seed/` |
| **Akademik & Estimasi Studi** | Data mahasiswa, IPS/IPK/SKS Sem 1–4, estimasi kelulusan (Ridge Regression), simulasi manual, CRUD & impor CSV | `modules/akademik/` | `features/akademik/` | `model/akademik/`, `data/akademik/` |
| **Bimbingan & Penasihat Akademik** | Pengajuan/undangan/penetapan PA, rekomendasi PA sesuai minat, jadwal bimbingan WITA, Kartu Kontrol 4 sesi PDF + QR | `modules/bimbingan/` | `features/bimbingan/` | `static/pdf-fonts/`, `static/uho-control-card-logo.png` |
| **Tugas Akhir** | Pengajuan judul, seleksi pembimbing 2 tahap (`TF-IDF + BM25 + RRF`), ACC pembimbing, penguji, jadwal Jumat (`HiGHS MILP`) | `modules/tugas_akhir/` | `features/tugas_akhir/` | `data/tugas_akhir/` |
| **Minat & Prestasi** | Pemetaan minat bebas berbasis TF-IDF, formulir Maba publik (`/maba-form`), pelaporan & verifikasi bukti prestasi | `modules/minat_prestasi/` | `features/minat_prestasi/` | `model/minat_prestasi/`, `data/minat_prestasi/` |
| **Riset & Kemiripan TA** | Cek kemiripan judul (`TF-IDF Cosine`), keselarasan Roadmap TI UHO, tren topik, direktori penguji & arsip TA | `modules/riset/` | `features/riset/` | `model/riset/`, `data/riset/` |
| **Evaluasi Dosen (EDOM)** | Pengisian kuesioner anonim, kelola periode & penugasan per angkatan, upload CSV/XLSX per semester, klasterisasi komentar (`KMeans`) | `modules/edom/` | `features/edom/` | `model/edom/`, `data/edom/` |
| **Administrasi & Audit** | Manajemen akun, reset kata sandi, `audit_log` riwayat perubahan, serta panel evaluasi model khusus Kajur (`/audit-model`) | `modules/administrasi/` | `features/administrasi/` | — |
| **Asisten Akademik** | `TI Academic Assistant` berbasis aturan & konteks cakupan akun | `modules/asisten/` | `App.jsx` | — |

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

- **Proteksi Sesi & Akun Awal:** Password di-hash menggunakan `PBKDF2-HMAC-SHA256` (310.000 iterasi). Setiap ubah sandi atau reset menaikkan kolom `auth_version` sehingga cookie sesi lama otomatis gugur.
- **Gerbang Produksi (`MONITOR_PRODUCTION=1`):** Akun dengan `local_initial=1` ditolak jika diakses melalui reverse proxy (`X-Forwarded-For`, `X-Forwarded-Host`, Cloudflare headers) maupun di luar localhost.
- **Middleware `ApiPrefix` & SPA Shell:** Browser mengakses rute `/<halaman>`, sementara React SPA memanggil `/api/<halaman>`. Jika pengguna yang sudah login mengakses rute yang tidak berhak/tidak ada (mis. `/mahasiswa` oleh Mahasiswa), shell sidebar & topbar tetap utuh dan area utama menampilkan kartu *"Halaman tidak dapat dimuat"* + tombol *"Kembali ke Beranda"*.

---

### 2. Alur Akademik, Prediksi Kelulusan, & Pengelolaan Data

1. **Inisialisasi & Validasi Dataset:** Saat startup, `database.init()` memvalidasi SHA-256 dataset akademik (`data/akademik/*.xlsx`) terhadap `model/akademik/manifest_model_revisi.json`, lalu menghitung prediksi awal menggunakan `model/akademik/model_lama_studi_siap_integrasi.joblib` (Ridge Regression, ambang tepat waktu **48 bulan**).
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

- **Deteksi Kemiripan (`/topik4/kemiripan`):** Menghitung kemiripan judul utuh, objek penelitian, dan metode penelitian terhadap arsip TA menggunakan `TF-IDF Unigram + Bigram Cosine Similarity` (`model/riset/web_bundle.joblib` & `detektor_kemiripan.joblib`), sekaligus mencocokkan keselarasan dengan tema bernomor Roadmap Penelitian TI UHO.
- **Privasi & Peringatan:** Untuk peran Mahasiswa, hasil pembanding arsip dianonimkan (`NIM` dan `Nama Mahasiswa` disembunyikan). Pemeriksaan dari portal dengan CSRF tersimpan di `portal_title_checks` dan memunculkan peringatan Topik 4 jika melewati ambang.

---

### 7. Alur Evaluasi Dosen oleh Mahasiswa (EDOM)

- **Anonimitas Ketat:** Tabel `edom_responses` tidak memiliki kolom `nim` maupun `assignment`. Status `submitted=1` dicatat terpisah pada `edom_assignments`.
- **Ambang Privasi (`n >= 5`):** Agregat nilai dosen maupun hasil `/edom-saya` hanya ditampilkan bila jumlah responden pada kelas/periode yang sama minimal **5 mahasiswa** setelah periode ditutup.
- **Analitik & Upload Per Semester:** Admin/Kajur dapat membuat periode, menugaskan kuesioner per angkatan (`/edom/assign-cohort`), atau mengunggah paket CSV/XLSX semester baru (`/edom/upload`). Hasil evaluasi komentar menggunakan model klasterisasi `KMeans (K=4)` (`model/edom/kmeans_topik.joblib`) dan diekspos ke panel `/audit-model` milik Kajur.

---

## Struktur Folder & Rincian Isi Tiap File

### Akar Proyek (`.`)

| File | Keterangan |
|---|---|
| `app.py` | Entrypoint WSGI/ASGI untuk Uvicorn (`uvicorn app:app`), mengekspor objek `app` dari `backend.app.main`. |
| `requirements.txt` | Daftar paket Python inti (FastAPI, Uvicorn, scikit-learn `1.8.0`, SciPy, Pandas, ReportLab, Pillow, Sastrawi, OpenPyXL). |
| `requirements-postgres.txt` | Dependensi tambahan untuk server produksi PostgreSQL (`SQLAlchemy`, `psycopg[binary]`). |
| `requirements-test.txt` | Dependensi paket pengujian (`httpx`, `pytest`). |
| `.env.example` | Contoh variabel lingkungan untuk mode produksi (`MONITOR_PRODUCTION`, `MONITOR_HTTPS`, `MONITOR_SESSION_SECRET`, `DATABASE_URL`). |
| `.gitignore` | Mengecualikan file sensitif/runtime (`instance/`, `.env`, `session.key`, `AKUN_*.txt`, `*.db`, `.venv/`, `node_modules/`). |
| `JALANKAN_WINDOWS.bat` | Menyiapkan `.venv` Python 3.12, menginstal `requirements.txt`, dan menyalakan server lokal di `http://127.0.0.1:8000`. |
| `BUILD_FRONTEND.bat` | Menjalankan `npm ci` dan `npm run build` pada folder `frontend/`. |
| `UJI_WINDOWS.bat` | Menjalankan seluruh rangkaian verifikasi (12 tes Python + audit render React `test_react_render.cjs` + `npm run lint`). |
| `README.md` | Dokumentasi lengkap sistem, alur kerja, rincian struktur folder/file, pengujian, dan panduan deploy. |

---

### `backend/` — Server API FastAPI & Pengujian

#### `backend/app/main.py` & `backend/app/core/`
| File | Keterangan |
|---|---|
| `backend/app/__init__.py` | Penanda paket Python aplikasi utama. |
| `backend/app/main.py` | Inisialisasi aplikasi `FastAPI`, mount `/static` & `/assets`, middleware batas ukuran request, header keamanan (`CSP`, `X-Frame-Options`), `SessionMiddleware`, `ApiPrefix` (`/api/*`), endpoint login/logout/notifikasi, dispatcher halaman SPA (`/{page}`), serta registrasi seluruh router modul. |
| `backend/app/core/__init__.py` | Penanda paket `core`. |
| `backend/app/core/config.py` | Konstanta path root (`ROOT`), database default (`MONITOR_DB`), path model/manifest akademik (`MODEL`, `MANIFEST`), zona waktu `Asia/Makassar`, dan versi model (`V7.2 · Ridge Regression`). |
| `backend/app/core/database.py` | Definisi skema tabel inti (`students`, `users`, `profiles`, `mentoring`, `confirmations`, `achievements`, `pa_requests`, `audit_log`, dll.), verifikasi SHA-256 dataset awal, seed akun V6 & demo, `lock_student()`, `recalculate()`, `reminders()`, `sync_confirmation()`, dan `change_pa()`. |
| `backend/app/core/dataset_loader.py` | Pemetaan `REGISTRY` antara berkas data individual dan workbook terpusat `data/terintegrasi/*.xlsx`, lengkap dengan verifikasi kesetaraan dataframe (`assert_frame_equal`). |
| `backend/app/core/integration_bridge.py` | Inisialisasi tabel lintas modul (`edom_periods`, `edom_assignments`, `edom_responses`, `integrated_reports`) serta pembentuk payload terintegrasi untuk `topic_cards` dan halaman modul terkait. |
| `backend/app/core/navigation.py` | Konfigurasi terpusat menu, ikon, label peran (`ROLES`), serta daftar rute sah per peran (`NAV`, `INTEGRATED_NAV`, `INTEGRATED_PAGES`). |
| `backend/app/core/security.py` | Helper autentikasi & otorisasi: `user()`, `need()`, `csrf()`, `form()`, `scope()`, `owned()`, `query_scope()`, `local_allowed()` (termasuk blokir proxy di `MONITOR_PRODUCTION=1`), `safe_next()`, dan `text_field()`. |
| `backend/app/core/storage.py` | Lapisan abstraksi database ganda: koneksi `sqlite3` (dengan `PRAGMA foreign_keys=ON`) dan `PostgresConnection` via SQLAlchemy + penerjemah sintaks SQL (`postgres_sql()` & `PRAGMA table_info`). |

#### `backend/app/shared/`
| File | Keterangan |
|---|---|
| `backend/app/shared/__init__.py` | Penanda paket `shared`. |
| `backend/app/shared/alerts.py` | Mesin peringatan lintas 5 topik (`alerts()`) dengan pemisahan kategori butuh tindakan vs info, pencatatan cek kemiripan judul (`record_title()`), dan router pencarian TI Assistant (`assistant()`). |
| `backend/app/shared/portal_contract.py` | Pembentuk payload JSON standar untuk React (`make_payload()`), ringkasan statistik, `advisor_rank()`, `student_view()`, `cohort_summary`, `risk_breakdown`, dan kontrak detail 360°. |

#### `backend/app/modules/`
| Modul | File di Dalamnya & Fungsinya |
|---|---|
| `administrasi/` | `__init__.py`, `router.py` — Endpoint ubah kata sandi (`POST /password`), buat & reset akun pengguna (`/pengguna/create`, `/pengguna/{uid}/reset`), serta log audit sistem khusus Kajur (`GET /audit`). |
| `akademik/` | `__init__.py`, `router.py`, `service.py` — Endpoint prediksi model (`/model-results`, `/predict`, `/predict/manual`), CRUD mahasiswa (`/mahasiswa/create`, `/detail/{nim}/academic`, `/detail/{nim}/delete`), impor/template CSV, ekspor CSV, profil/unggah foto 3×4 & dokumen PDF, catatan PA, serta prestasi PA. |
| `asisten/` | `__init__.py`, `router.py`, `service.py` — Endpoint `POST /assistant/query` dan mesin penjawab terarah sesuai hak akses peran pengguna. |
| `bimbingan/` | `__init__.py`, `router.py`, `service.py`, `pa_recommend.py`, `control_card.py` — Pengajuan/penetapan/pindah PA, rekomendasi PA berbasis kecocokan minat & beban aktif, penjadwalan bimbingan WITA, guard `early_demo` di mode produksi, persetujuan 4 sesi Kajur, dan generator PDF Kartu Kontrol A4 + token QR verifikasi. |
| `edom/` | `__init__.py`, `router.py`, `runtime_service.py`, `aggregator.py` — Pengisian kuesioner anonim (`/edom/submit`), kelola periode & penugasan cohort (`/edom/period`, `/edom/assign-cohort`), parser & cache CSV/XLSX per semester di `data/edom/semesters/`, unggah data semester (`/edom/upload`), dan agregasi anonim ambang `n >= 5`. |
| `minat_prestasi/` | `__init__.py`, `router.py`, `service.py`, `sync.py`, `ui_context.py` — Mesin TF-IDF pemetaan minat bebas (`model/minat_prestasi/topik3_catalog.json`), formulir publik Maba tanpa login (`/maba-form`), manajemen tautan undangan, impor CSV minat, simulasi minat, serta pelaporan & verifikasi bukti prestasi yang tersinkron ke fitur prediksi. |
| `riset/` | `__init__.py`, `router.py`, `config.py`, `schemas.py`, `data_service.py`, `ml_service.py`, `analytics.py`, `text_utils.py`, `database_conn.py`, `schema_real.sql` — API `/topik4/*`: deteksi kemiripan judul (`TF-IDF Cosine` terhadap `model/riset/`), keselarasan Roadmap TI UHO, analisis tren topik, direktori penguji & publikasi, eksplorasi arsip TA, serta anonimisasi hasil untuk mahasiswa. |
| `tugas_akhir/` | `__init__.py`, `router.py`, `service.py`, `store_helpers.py`, `pengajuan_service.py`, `monitoring_service.py`, `jadwal_service.py`, `engine.py`, `milp_jumat.py`, `nav.py`, `schema.sql` — API `/topik1/*`: pengajuan judul, seleksi 2 tahap (`P1`/`P2` berbasis `TF-IDF + BM25 + RRF`, `acc-pembimbing`, `Penguji`), monitoring batas 90/180 hari, beban dosen (`8/8/12`), penjadwalan ujian Jumat, dan solver `SciPy HiGHS MILP`. |

#### `backend/tests/` — Suite Pengujian Otomatis
| File | Cakupan Pengujian |
|---|---|
| `test_integration.py` | 79 pemeriksaan inti: login 4 peran, 874 data mahasiswa, kecocokan 363 hasil model V7.2, isolasi akses, CSRF, upload foto 3×4 & dokumen, bimbingan 4 sesi, PDF kartu kontrol, dan prestasi. |
| `test_pa_superadmin.py` | 101 pemeriksaan portal Kajur terpisah (`/kajur/login`), alur pengajuan/undangan PA, pembatalan jadwal saat pindah PA, koreksi SK, dan audit log. |
| `test_react_portal.py` | 262 pemeriksaan kontrak API JSON `/api/*` yang dikonsumsi React untuk seluruh peran dan mengekspor payload ke `REACT_TEST_PAYLOADS`. |
| `test_react_render.cjs` | Render SSR Node.js terhadap seluruh payload React (275+ skenario), verifikasi bebas `<label>` yatim, serta audit otorisasi tautan internal `<a href="/...">` per peran. |
| `test_revisi_v75.py` | 42 pemeriksaan: penyederhanaan status lulus, simulasi manual, faktor keterlambatan Ridge, crop portrait 3×4, kegiatan organisasi, dan jadwal bimbingan. |
| `test_revisi_v76.py` | 32 pemeriksaan: kandidat simulasi, batas prestasi, pembatalan bimbingan, verifikasi token QR PDF, dan konfigurasi NIP Kajur. |
| `test_student_accounts_v761.py` | 20 pemeriksaan: 101 akun (termasuk akun tambahan angkatan 2024), proteksi sandi default di luar localhost, dan idempotensi migrasi. |
| `test_revisi_v77.py` | 29 pemeriksaan: simulasi pribadi vs angkatan, metadata 214 ID prestasi, demo early-complete, dan reset kata sandi menjaga riwayat. |
| `test_legacy_login.py` | 89 pemeriksaan kompatibilitas hash 35 akun V6 dan 7 alias NIP dosen. |
| `test_integrasi_lima.py` | Smoke test integrasi 5 modul lintas 4 peran, 82 akun angkatan 2024, dan ambang anonimitas EDOM (`n >= 5`). |
| `test_portal_v8.py` | Konsistensi lintas topik, isolasi kelulusan operasional vs sumber, asisten 5 topik, penyimpanan cek judul, dan auto-resolve peringatan EDOM. |
| `test_ux_v8.py` | Alur UX V8: `/maba-form` publik tanpa login, pratinjau admin/dosen, penugasan EDOM massal, panel `/audit-model` Kajur, detail 360°, TA 2 tahap, CRUD akademik & impor CSV, serta guard rute peran. |
| `test_production_postgres.py` | Verifikasi translasi sintaks SQL PostgreSQL (`postgres_sql` & `PRAGMA table_info`), guard ketat `MONITOR_PRODUCTION=1` (blokir proxy & `early_demo`), serta bebas warning versi pada `.joblib`. |

---

### `frontend/` — Antarmuka React + Vite

| Lokasi / File | Keterangan |
|---|---|
| `frontend/index.html` | Dokumen HTML root SPA yang memuat seluruh CSS tema di `/static/` dan entry script `/src/main.jsx`. |
| `frontend/package.json` & `package-lock.json` | Konfigurasi paket React 18, Vite 6, dan skrip `dev`, `build`, `preview`, `lint` (`check_frontend.mjs`), dan `check`. |
| `frontend/vite.config.js` | Konfigurasi bundler Vite dan chunking produksi ke `frontend/dist/`. |
| `frontend/dist/` | Aset produksi hasil build (`index.html` dan `assets/*.js`, `*.css`) yang dilayani langsung oleh FastAPI. |
| `frontend/src/main.jsx` | Titik mount React ke elemen `#root`. |
| `frontend/src/App.jsx` | Shell utama SPA: state aplikasi, fetch `/api/*`, guard error dalam shell (`pageError`), sidebar & topbar responsif (drawer mobile + tombol tutup), modal konfirmasi, toast, `TI Academic Assistant`, dan dispatcher halaman `Pages`. |
| `frontend/src/lib/formatters.js` | Pemformat angka/tanggal lokal Indonesia, konstanta label peran (`ROLE`), status, `TOPIC1_PAGES`, `TOPIC4_PAGES`, dan saran pertanyaan asisten. |
| `frontend/src/components/CommonUI.jsx` | Komponen UI bersama: `Brand`, `Banner`, `Card`, `Stat`, `Table`, `Pill`, `Form`, `Select`, `Paging`, `Info`, `Icon`, `MotionToggle`, `AssistantHistory`. |
| `frontend/src/components/Navigation.jsx` | Konfigurasi `NAV_GROUPS` per peran, `groupDisplayTitle()`, `findNavGroup()`, dan render sidebar dropdown ramping (1–4 item per grup + highlight sub-rute). |
| `frontend/src/features/auth/LoginPage.jsx` | Halaman login terpadu (`/login` 3 peran & `/kajur/login` khusus Ketua Jurusan). |
| `frontend/src/features/administrasi/AdminViews.jsx` | Halaman manajemen pengguna & hasil kredensial (`Accounts`, `CredentialResult`), ubah sandi (`Password`), log audit (`Audit`), panduan (`Guide`), dan panel evaluasi model Kajur (`AuditMetodologiPage`). |
| `frontend/src/features/akademik/` | `index.jsx`, `DashboardWidgets.jsx` (grafik IPS/IPK/SKS, ringkasan, peringkat PA, checklist & fokus tindakan), `StudentManagementView.jsx` (tabel, filter simetris, form tambah/edit KHS & impor CSV), `PrediksiSimulasiView.jsx` (kartu risiko, faktor Ridge, simulasi manual, rekap angkatan), `PeringatanView.jsx` (filter butuh tindak lanjut vs info), `ProfilBiodataView.jsx` (biodata, detail 360°, edit foto 3×4), `PrestasiPAView.jsx` (riwayat prestasi PA). |
| `frontend/src/features/bimbingan/` | `index.jsx`, `PenasihatAkademikView.jsx` (`PA` pengajuan/undangan/penetapan), `JadwalBimbinganView.jsx` (`Reminder`, `Mentoring`, `MentoringAction`), `KonfirmasiKartuView.jsx` (`Confirmations`, `KajurDecision`), `RekomendasiPAView.jsx` (`OptimasiPaView` kecocokan minat & beban PA). |
| `frontend/src/features/tugas_akhir/` | `index.jsx`, `tugas_akhir.css`, `TugasAkhirShared.jsx` (komponen, pill, utilitas KBK/dosen TA), `PengajuanStatusView.jsx` (`BerandaTA`, `StatusSaya`, `PengajuanJudul`, `TugasAkhirDosen`), `SeleksiMonitoringView.jsx` (`Rekomendasi` seleksi 2 tahap, `Monitoring` batas 90/180 hari), `JadwalBebanView.jsx` (`Jadwal` Jumat & MILP, `Beban` kuota 8/8/12). |
| `frontend/src/features/minat_prestasi/` | `index.jsx`, `MinatPortalView.jsx` (formulir publik `MabaFormPage`, `Topic3KajurMinat`, `Topic3Simulasi`, `Topic3StudentMinat`), `MinatBimbinganView.jsx` (minat mahasiswa bimbingan dosen), `PrestasiView.jsx` (`Topic3KajurPrestasi`, `Topic3StudentPrestasi` upload bukti prestasi). |
| `frontend/src/features/riset/` | `index.jsx`, `RisetUI.jsx` (primitif banner, card, table, fetch helper `/api/topik4`), `RisetAnalisisView.jsx` (tren topik, cek kemiripan judul, keselarasan roadmap), `RisetDirektoriView.jsx` (direktori dosen/penguji & eksplorasi arsip TA). |
| `frontend/src/features/edom/` | `index.jsx`, `EdomUI.jsx` (tab, badge, chart sensitivitas K, stabilitas ARI, scatter, donut), `EdomRekapView.jsx` (`EdomDashboard`, `IntegratedEdom`), `EdomDetailTabs.jsx` (tab dosen, perkuliahan, mata kuliah, laporan AI), `EdomKelolaView.jsx` (`SemesterUploadPanel`, `EdomModelAuditView`, `EdomKelolaView`), `EdomPersonalView.jsx` (`EdomIsiView`, `EdomSayaView`, `EdomGroups`, `EdomPortalPages`). |

---

### `model/` — Artefak Model & Evaluasi per Layanan

| Subfolder & File | Keterangan |
|---|---|
| `model/__init__.py` | Penanda paket Python `model`. |
| `model/akademik/` | Paket model estimasi lama studi (Topik 2): `__init__.py`, `model_lama_studi_siap_integrasi.joblib` (Ridge Regression), `manifest_model_revisi.json` (skema, metrik, SHA-256), `model_runtime_revisi.py` (fungsi inferensi & validasi fitur), `uji_runtime.py` (skrip uji penerimaan mandiri), `requirements_model.txt`, `hasil_prediksi_2023_2026_revisi.csv` (acuan 363 baris), `evaluasi_temporal_2022.csv`, `validasi_temporal.csv`, `ringkasan_prediksi.csv`, `laporan_uji_runtime.json`. |
| `model/minat_prestasi/` | `topik3_catalog.json` — katalog kategori minat, kata kunci, serta daftar saran lomba, UKM, dan organisasi HMJ. |
| `model/riset/` | `detektor_kemiripan.joblib` & `web_bundle.joblib` — vektorizer TF-IDF & matriks referensi arsip TA (`scikit-learn==1.8.0`). |
| `model/edom/` | `kmeans_topik.joblib` (model KMeans K=4 `scikit-learn==1.8.0`), `embeddings_komentar.npy`, `config_model.json`, `final_parameters.json`, `manifest_model.json`, `edom_utils.py`. |

---

### `data/` — Dataset Sumber & Snapshot per Layanan

| Subfolder & File | Keterangan |
|---|---|
| `data/akademik/` | `data_ds_terisi_18-22_v7_7_prestasi.xlsx`, `data_ds_terisi_23-26_v7_7_prestasi.xlsx` (dataset akademik & prestasi sumber yang SHA-256-nya diverifikasi terhadap manifest), dan `README.md` (penjelasan dataset V7.7). |
| `data/tugas_akhir/` | Data & indeks modul Tugas Akhir: `data.json`, `index.bin` (indeks retrieval TF-IDF/BM25/RRF 1.409 dokumen), `jadwal_jumat_milp.json`, `manifest.json`, `README.md`, serta folder `csv_siap_db/` (8 berkas CSV ternormalisasi: `dosen_profil.csv`, `monitoring_ta.csv`, `kandidat_ujian.csv`, `jadwal_milp_jumat.csv`, `jadwal_riil_prodi.csv`, `jadwal_mengajar_dosen.csv`, `benchmark_milp_jumat.csv`, `rekap_monitoring_dosen.csv`). |
| `data/minat_prestasi/` | `topik3_minat_2022_simulasi.csv` & `topik3_prestasi_2022_simulasi.csv` — dataset contoh minat & prestasi angkatan simulasi untuk pengisian awal modul Minat & Prestasi. |
| `data/riset/` | `Dataset/` (`Dataset_TA_Gabungan FIX.csv`, `dosen.csv`, `riwayat_pengajaran.csv`, `Riwayat_publikasi.csv`, `roadmap_penelitian.csv`, `label_pasangan_v2(8) (1).csv`) serta `output/` (hasil analisis topik, tren, peta 2D PNG, statistik penguji, peluang TA, dan validasi roadmap). |
| `data/edom/semesters/` | Data analisis EDOM per periode: `2025.2/` (12 berkas CSV + `ringkasan_EDOM_agregat.xlsx`) dan `2026.1/` (`Evaluasi_Perkuliahan_UTS_UAS_PerKelas_Ganjil_2026_2027.xlsx`), serta tujuan penyimpanan upload semester baru via UI. |
| `data/terintegrasi/` | `Dataset_Akademik_TI_UHO.xlsx` & `Dataset_Penelitian_EDOM_TI_UHO.xlsx` — dua workbook terpadu sebagai sumber kebenaran audit `backend/app/core/dataset_loader.py`. |

---

### `seed/`, `static/`, `templates/`, `scripts/`, `docs/`, & `instance/`

| Folder & Isi File | Keterangan |
|---|---|
| `seed/` | `akun_v6_hash.json` (35 hash PBKDF2 akun awal V6 & 7 alias NIP) dan `akun_2024_hash.json` (82 hash akun mahasiswa angkatan 2024); tanpa sandi plaintext. |
| `static/` | Stylesheet SPA (`style.css`, `theme-v7.css`, `theme-v71.css`, `revisi-v75.css`, `revisi-v76.css`, `react-v6.css`, `motion.css`, `motion-v61.css`, `assistant.css`, `topic5.css`, `integration.css`, `integrasi.css`), skrip fallback (`app.js`, `integrasi.js`), gambar/ikon (`logo.webp`, `campus-uho.webp`, `icons-v6.svg`, `uho-control-card-logo.png`), serta font PDF (`pdf-fonts/LiberationSerif-Regular.ttf`, `LiberationSerif-Bold.ttf`, `LICENSE.txt`). |
| `templates/` | Template HTML Jinja cadangan (aktif bila membuka URL dengan `?classic=1` atau saat error server-side): `base.html`, `portal.html`, `login.html`, `page.html`, `parts.html`, `pa_content.html`, `audit_content.html`, `icons.html`, `error.html`. |
| `scripts/` | Skrip utilitas pengembang: `check_frontend.mjs` (lint & validasi esbuild JSX/JS), `demo_model_integration.py` (demo inferensi 5 topik), `deploy_pack_tugas_akhir.py` (verifikator & sinkronisasi paket Tugas Akhir), `export_dataset_source.py` (ekspor workbook terintegrasi), `seed_riset.py` (seeding arsip Riset ke PostgreSQL). |
| `docs/panduan/` | Panduan teknis aktif: [DEPLOY_POSTGRESQL.md](docs/panduan/DEPLOY_POSTGRESQL.md), `INTEGRASI_MODEL_KELULUSAN.md`, `INTEGRASI_DEPLOY_TOPIK1.md`, `INTEGRASI_TOPIK4.md`. |
| `docs/arsip/` | Arsip historis proyek: laporan uji/audit (`LAPORAN_UJI.txt`, `LAPORAN_UJI_V77_ASLI.txt`, `LAPORAN_AUDIT_V8.txt`, `HASIL_DEMO_MODEL.json`, `README_V77_ASLI.md`, `README_V8.md`), 3 notebook referensi (`Model_Integrasi_5_Topik.ipynb`, `Proyek_2_Final_SIAP_INTEGRASI.ipynb`, `notebook_topik4.ipynb`), serta subfolder `legacy_ui/` (`admin.html`, `assistant.js`, `motion.js`, `login-art.svg`, `graduation.svg`). |
| `instance/` *(lokal, tidak masuk Git)* | Berkas runtime lokal: `monitor_v72.db` (database SQLite aktif), `session.key` (kunci sesi lokal), `AKUN_DEMO.txt` (catatan akun Kajur lokal), `uploads/` (unggah bukti prestasi), dan `arsip_lama/` (cadangan DB/V6 lama). |

---

## Panduan Cepat Menjalankan & Menguji

### Menjalankan Secara Lokal (Windows)
1. Jalankan `JALANKAN_WINDOWS.bat` (otomatis membuat `.venv` Python 3.12, menginstal `requirements.txt`, lalu menjalankan Uvicorn di `http://127.0.0.1:8000`).
2. Portal umum: `http://127.0.0.1:8000` | Portal Ketua Jurusan: `http://127.0.0.1:8000/kajur/login`.
3. Jika mengubah file di `frontend/src/`, jalankan lint + build:
   ```bash
   cd frontend
   npm run check
   ```

### Menjalankan Pengujian Lengkap (14 Pemeriksaan)
Jalankan `UJI_WINDOWS.bat` dari root proyek untuk mengeksekusi secara berurutan:
- **12 suite tes Python (`backend/tests/`):** `test_integration.py`, `test_pa_superadmin.py`, `test_react_portal.py`, `test_revisi_v75.py`, `test_revisi_v76.py`, `test_student_accounts_v761.py`, `test_revisi_v77.py`, `test_legacy_login.py`, `test_integrasi_lima.py`, `test_portal_v8.py`, `test_ux_v8.py`, dan `test_production_postgres.py`.
- **Render & Audit Tautan React (`test_react_render.cjs`):** Merender 275+ payload JSON dan memeriksa konsistensi `<label>` serta otorisasi seluruh tautan internal `<a href="/...">`.
- **Lint & Bundle Check Frontend:** `npm run lint` (`scripts/check_frontend.mjs` pada 38 file JSX/JS).
- **Uji Penerimaan Paket Model Kelulusan (opsional/mandiri):**
  ```bash
  .venv\Scripts\python.exe model\akademik\uji_runtime.py
  ```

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
