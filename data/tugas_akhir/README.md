# Dataset & Model Siap Deploy — Topik 1 (Tugas Akhir)

Folder ini berisi dataset sumber, seluruh artefak runtime **FastAPI**, dan dataset **CSV UTF-8 ternormalisasi** untuk modul **Topik 1 (Pembimbing, Penguji, Monitoring TA, dan Jadwal Ujian)**.

## 0. Dataset Sumber Excel (`sumber/`)
- `sumber/Data_Tugas_Akhir_Mahasiswa_Informatika_2020_2023.xlsx` (194,458 byte)
- `sumber/Jadwal_Mata_Kuliah_TI_2026_2027_Ganjil.pdf` (228,643 byte)

## 1. Artefak Runtime FastAPI (otomatis dibaca oleh `backend/app/modules/tugas_akhir/service.py`)
- `data.json` — profil 18 dosen, 283 baris monitoring TA, 68 kandidat ujian, jadwal riil prodi, dan jadwal mengajar dosen.
- `index.bin` — model terlatih klasifikasi KBK (`KBJ`/`KCV`/`RPL`) + retrieval TF-IDF/BM25/RRF (1.409 dokumen riset; tanpa butuh `scikit-learn`/`scipy` di runtime).
- `jadwal_jumat_milp.json` — jadwal ujian optimal 68 kandidat khusus hari Jumat hasil **SciPy HiGHS MILP** + benchmark 3 metode.

## 2. Dataset CSV Siap Olah / Import Database (`csv_siap_db/`)
- `dosen_profil.csv` (18 baris)
- `monitoring_ta.csv` (283 baris)
- `kandidat_ujian.csv` (68 baris)
- `jadwal_milp_jumat.csv` (68 baris)
- `jadwal_riil_prodi.csv` (48 baris)
- `jadwal_mengajar_dosen.csv` (105 baris)
- `benchmark_milp_jumat.csv` (3 baris)
- `rekap_monitoring_dosen.csv` (27 baris)

## 3. Skema Database & Verifikasi Cepat
- Skema tabel operasional (kompatibel **PostgreSQL** & **SQLite**): `backend/app/modules/tugas_akhir/schema.sql`.
- Pembaruan ulang dari Excel sumber: `python scripts/import_ta_excel.py` lalu `python scripts/deploy_pack_tugas_akhir.py --sync-repo`.
- Verifikasi kesiapan backend + database + model:
```bash
python scripts/deploy_pack_tugas_akhir.py --check
```
