# Dataset & Model Siap Deploy — Topik 1

Folder ini berisi seluruh artefak runtime **FastAPI** dan dataset **CSV UTF-8 ternormalisasi** untuk modul **Topik 1 (Pembimbing, Penguji, Monitoring TA, dan Jadwal Ujian)**.

## 1. Artefak Runtime FastAPI (otomatis dibaca oleh `topik1/service.py`)
- `data.json` — profil 18 dosen, 355 baris monitoring TA, 57 kandidat ujian, jadwal riil prodi, dan jadwal mengajar dosen.
- `index.bin` — model terlatih klasifikasi KBK (`KBJ`/`KCV`/`RPL`) + retrieval TF-IDF/BM25/RRF (1.409 dokumen riset; tanpa butuh `scikit-learn`/`scipy` di runtime).
- `jadwal_jumat_milp.json` — jadwal ujian optimal 57 kandidat khusus hari Jumat hasil **SciPy HiGHS MILP** + benchmark 3 metode.

## 2. Dataset CSV Siap Olah / Import Database (`csv_siap_db/`)
- `dosen_profil.csv` (18 baris)
- `monitoring_ta.csv` (355 baris)
- `kandidat_ujian.csv` (57 baris)
- `jadwal_milp_jumat.csv` (57 baris)
- `jadwal_riil_prodi.csv` (48 baris)
- `jadwal_mengajar_dosen.csv` (158 baris)
- `benchmark_milp_jumat.csv` (3 baris)
- `rekap_monitoring_dosen.csv` (25 baris)

## 3. Skema Database & Verifikasi Cepat
- Skema 4 tabel operasional (kompatibel **PostgreSQL** & **SQLite**): `topik1/schema.sql`.
- Panduan lengkap integrasi & deploy: `topik1/INTEGRASI_DEPLOY.md`.
- Verifikasi kesiapan backend + database + model:
```bash
python topik1/deploy_pack.py --check
```
