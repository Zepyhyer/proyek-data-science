# Panduan Integrasi & Deploy Topik 1 (FastAPI + PostgreSQL/SQLite + React)

Dokumen ini disiapkan untuk tim integrator yang menggabungkan **Topik 1 (Pembimbing, Penguji, Monitoring TA, dan Jadwal Ujian)** bersama Topik 2–5 lalu men-deploy aplikasi.

## 1. Isolasi Kode (Anti-Konflik Branch)
Seluruh logika Topik 1 diisolasi di folder dan berkas terpisah agar tidak bentrok saat merge dengan Topik 2–5:

- **Backend khusus Topik 1**:
  - `topik1/__init__.py` — export `create_topik1_router`, `TOPIK1_NAV_M`, `TOPIK1_NAV_D`, `TOPIK1_NAV_A`
  - `topik1/nav.py` — daftar menu sidebar per role (`mahasiswa`, `dosen`, `admin`)
  - `topik1/engine.py` — inference ringan model KBK + TF-IDF + BM25 + RRF dari `index.bin` (tanpa butuh `scikit-learn`/`scipy` di runtime)
  - `topik1/service.py` — logika data, kuota dinamis seragam (`8/8/12`, soft limit `OVER`), pengajuan/tolak judul, kelulusan live, dan validasi jadwal khusus Jumat
  - `topik1/router.py` — FastAPI `APIRouter(prefix="/topik1")`
  - `topik1/milp_jumat.py` — skrip optimasi MILP (SciPy HiGHS) khusus hari Jumat (opsional dijalankan offline atau on-demand)
  - `topik1/schema.sql` — skema 4 tabel operasional (PostgreSQL & SQLite)
  - `topik1/deploy_pack.py` — verifikator kesiapan deploy & pengemas dataset
- **Frontend khusus Topik 1**:
  - `frontend/src/topic1.jsx` — seluruh halaman & dropdown sidebar Topik 1
  - `frontend/src/topic1.css` — seluruh gaya & animasi V7.1 berawalan `.t1-*`
- **Hanya 2 titik kait (hook) kecil di berkas bersama**:
  1. `app.py`: impor `create_topik1_router` & `TOPIK1_NAV_*`, tambahkan ke `NAV_M`/`NAV_D`/`NAV_A`, lalu pasang `app.include_router(create_topik1_router(user, csrf))`.
  2. `frontend/src/main.jsx`: impor `Topic1Pages`, `Topic1Nav`, `TOPIC1_PAGES`, tampilkan `<Topic1Nav>` di `Navigation` dan `<Topic1Pages>` di `Pages`.

## 2. Format Dataset & Model Siap Deploy (`data/topik1/`)
Seluruh dataset dan model Topik 1 sudah disertakan langsung di folder `data/topik1/` dalam repository (di-whitelist di `.gitignore`) dengan **2 format siap pakai** sehingga begitu branch `Topik-1` di-pull/merge, backend FastAPI langsung bisa jalan tanpa perlu salin berkas tambahan:

1. **Format Runtime FastAPI (otomatis dibaca oleh `topik1/service.py` atau env `TOPIK1_DATA`)**:
   - `data/topik1/data.json` — profil 18 dosen, 355 baris monitoring TA, 57 kandidat ujian, jadwal riil prodi, dan jadwal mengajar dosen
   - `data/topik1/index.bin` — model terlatih klasifikasi KBK (`KBJ`/`KCV`/`RPL`) + retrieval TF-IDF/BM25/RRF (1.409 dokumen riset)
   - `data/topik1/jadwal_jumat_milp.json` — hasil optimasi MILP (SciPy HiGHS) 57 kandidat khusus hari Jumat + tabel benchmark 3 metode
2. **Format CSV Ternormalisasi (`data/topik1/csv_siap_db/*.csv`)**: 8 berkas CSV UTF-8 datar (`dosen_profil.csv`, `monitoring_ta.csv`, `kandidat_ujian.csv`, `jadwal_milp_jumat.csv`, `jadwal_riil_prodi.csv`, `jadwal_mengajar_dosen.csv`, `benchmark_milp_jumat.csv`, `rekap_monitoring_dosen.csv`) beserta `data/topik1/manifest.json` (checksum SHA-256) bila ingin diimpor/diolah langsung di database SQL.

## 3. Database (PostgreSQL Produksi & SQLite Lokal)
Topik 1 memakai koneksi `db.connect()` → `storage.connection()` bawaan proyek sehingga otomatis mendukung:
- **PostgreSQL** saat `DATABASE_URL=postgresql://...` disetel
- **SQLite** saat `DATABASE_URL` kosong (default `instance/monitor_v6.db` atau `MONITOR_DB`)

4 tabel operasional terisolasi (didefinisikan di `topik1/schema.sql` dan juga dibuat otomatis saat runtime):
- `topik1_pengajuan` — pengajuan judul TA mahasiswa + P1/P2/Penguji + status (`Otomatis`, `Ditetapkan`, `Ditolak`)
- `topik1_riwayat` — log audit setiap penetapan, perubahan, penolakan, dan pemulihan oleh Admin
- `topik1_kelulusan` — status `Tandai Lulus` dari Monitoring TA untuk pengurangan beban dosen real-time
- `topik1_jadwal` — jadwal ujian resmi khusus hari Jumat yang ditetapkan Admin

## 4. Kontrak Endpoint FastAPI (`/api/topik1/*`)
Semua `POST` wajib menyertakan header `X-CSRF-Token` yang didapat dari sesi login `/api/`.

| Method | Endpoint | Role | Fungsi |
|---|---|---|---|
| `GET` | `/api/topik1/status` | `mahasiswa` | Status tahapan TA, pengajuan terbaru, riwayat perubahan, dan jadwal ujian pribadi |
| `GET` | `/api/topik1/pengajuan` | `mahasiswa`, `admin` | Daftar pengajuan judul (mahasiswa: milik sendiri; admin: semua) |
| `POST` | `/api/topik1/pengajuan` | `mahasiswa` | Ajukan judul TA → otomatis menghasilkan P1, P2, dan 3 Penguji dari model |
| `POST` | `/api/topik1/pengajuan/{pid}/batal` | `mahasiswa` | Batalkan pengajuan yang masih berstatus `Otomatis` |
| `POST` | `/api/topik1/pengajuan/{pid}/tetapkan` | `admin` | Ubah / sahkan / pulihkan P1, P2, dan Penguji (soft limit `OVER`) |
| `POST` | `/api/topik1/pengajuan/{pid}/tolak` | `admin` | Tolak pengajuan judul dengan alasan wajib (`alasan`) |
| `POST` | `/api/topik1/rekomendasi` | `admin` | Jalankan saran model TF-IDF + BM25 + RRF untuk P1 / P2 / Penguji |
| `GET` | `/api/topik1/dosen-ta` | `dosen` | Rekap jumlah & daftar TA pribadi sebagai Pembimbing 1, 2, dan Penguji |
| `GET` | `/api/topik1/ringkasan` | `admin` | Ringkasan Beranda TA & ketersediaan kuota P1 per KBK |
| `GET` | `/api/topik1/monitoring` | `admin` | Monitoring progres TA 90/180 hari (355 mahasiswa + rekap per dosen) |
| `POST` | `/api/topik1/monitoring/{nim}/lulus` | `admin` | Tandai mahasiswa Lulus (beban pembimbing langsung berkurang `-1`) |
| `POST` | `/api/topik1/monitoring/{nim}/batal-lulus` | `admin` | Batalkan status lulus manual |
| `GET` | `/api/topik1/jadwal` | `mahasiswa`, `dosen`, `admin` | Jadwal ujian khusus Jumat (terbatas sesuai role) + kandidat & slot Admin |
| `POST` | `/api/topik1/jadwal` | `admin` | Tetapkan jadwal ujian resmi (aturan keras: Jumat, Pagi/Siang/Sore, maks. 2 mhs/jam/dosen) |
| `POST` | `/api/topik1/jadwal/{jid}/hapus` | `admin` | Hapus jadwal ujian buatan Admin |
| `POST` | `/api/topik1/jadwal/optimasi-milp` | `admin` | Jalankan ulang optimasi MILP Jumat (memerlukan `scipy` & `numpy` bila dipicu live) |
| `GET` | `/api/topik1/beban` | `dosen`, `admin` | Profil & bobot bimbingan (dosen: pribadi saja; admin: seluruh 18 dosen + tanda `OVER`) |
| `GET` | `/api/topik1/opsi` | `admin` | Opsi KBK, profil kuota dinamis dosen, dan daftar pengajuan masuk |

## 5. Langkah Deploy Cepat di Server
```bash
# 1. Pasang dependensi Python FastAPI (ringan, tanpa wajib scipy)
pip install -r requirements.txt

# 2. (Opsional) Atur PostgreSQL lewat DATABASE_URL; jika kosong otomatis pakai SQLite lokal
#    Folder data/topik1/ sudah ikut di repo (runtime + csv_siap_db)

# 3. Verifikasi artefak, koneksi database, dan router FastAPI
python topik1/deploy_pack.py --check

# 4. Build frontend React
cd frontend && npm ci && npm run build && cd ..

# 5. Jalankan server FastAPI produksi
uvicorn app:app --host 0.0.0.0 --port 8000
```
