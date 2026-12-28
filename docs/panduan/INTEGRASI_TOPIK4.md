# Integrasi Modul Topik 4 — Tren Topik, Keselarasan Roadmap & Deteksi Kemiripan Judul TA

Modul ini dibuat **terisolasi** di folder `topik4/`, `data/topik4/`, dan `model/topik4/` agar tidak menimbulkan konflik saat branch `Topik-4` digabung (`merge`) dengan `main` maupun branch `Topik-1`, `Topik-2`, `Topik-3`, dan `Topik-5`.

---

## 1. Isi yang Ditambahkan di Branch `Topik-4`

```text
├── data/topik4/
│   ├── Dataset/                    # Dataset TA, dosen, publikasi, pengajaran, roadmap
│   └── output/                     # Hasil analisis ML, metadata_integrasi.json, parameter_run.json
├── model/topik4/
│   ├── web_bundle.joblib           # Bundle TF-IDF + ambang tervalidasi (34.4% / 11.0%)
│   └── detektor_kemiripan.joblib   # Artefak detektor kemiripan judul TA
└── topik4/
    ├── config.py                   # Path otomatis ke data/topik4 & model/topik4
    ├── database_conn.py            # Koneksi opsional PostgreSQL (fallback otomatis ke CSV lokal)
    ├── router.py                   # FastAPI APIRouter dengan prefix /api/topik4
    ├── schemas.py                  # Skema Pydantic request/response
    ├── requirements-topik4.txt     # Dependensi Python tambahan khusus Topik 4
    ├── services/                   # DataRepository & SimilarityService
    ├── utils/text_utils.py         # Normalisasi nama dosen, NIP, pemecah judul, URL Scholar/SINTA
    ├── database/                   # schema_real.sql & seed_real.py (opsional PostgreSQL)
    └── notebooks/notebook_web.ipynb
```

> Catatan: Folder `sbert` (±470 MB) dan `embeddings` **tidak dimasukkan** karena melewati batas 100 MB GitHub dan tidak dibutuhkan saat runtime web (deteksi utama & fallback web menggunakan TF-IDF ringan).

---

## 2. Cara Menggabungkan ke Backend Utama (`app.py`)

1. Instal dependensi tambahan:
   ```bash
   pip install -r topik4/requirements-topik4.txt
   ```
2. Tambahkan 2 baris berikut di `app.py` (setelah `app = FastAPI(...)`):
   ```python
   from topik4.router import router as topik4_router
   app.include_router(topik4_router)
   ```

Backend otomatis menyediakan endpoint di bawah `/api/topik4/*`:

| Method | Endpoint | Fungsi |
|---|---|---|
| `GET` | `/api/topik4/health` | Status modul, jumlah data (284 TA, publikasi, roadmap, dosen/penguji), & ambang aktif |
| `GET` | `/api/topik4/tren?kk=ALL` | KPI dashboard, tren TA per tahun, distribusi angkatan, titik sebaran 2D, & ringkasan klaster |
| `GET` | `/api/topik4/topik?kk=ALL` | Ringkasan klaster topik & koordinat 2D |
| `POST` | `/api/topik4/kemiripan` | Body `{ "judul": "...", "abstrak": "", "top_k": 5 }` → skor TF-IDF, objek/metode, status, alasan, & keselarasan roadmap bernomor |
| `GET` | `/api/topik4/keselarasan` | Statistik keselarasan roadmap & pembimbing per KK + tema belum terambil (0 TA) |
| `GET` | `/api/topik4/peluang` | Daftar tema peluang riset (belum terambil & semua tema) |
| `GET` | `/api/topik4/dosen?search=&filter_mode=all` | Data dosen & penguji (NIP, bidang ilmu, peran internal/lintas prodi, jumlah menguji & publikasi, link Google Scholar/SINTA) |
| `GET` | `/api/topik4/dosen/{identifier}` | Detail dosen/penguji (daftar publikasi, riwayat menguji, keselarasan roadmap) |
| `GET` | `/api/topik4/explore?dataset=ta&q=&tahun=ALL&angkatan=ALL&page=1` | Eksplorasi arsip TA, publikasi dosen, & roadmap penelitian |

---

## 3. Integrasi ke UI Utama (`frontend/src/main.jsx`)

Di `frontend/src/main.jsx`, cukup tambahkan grup menu navigasi baru untuk Topik 4 (mis. `ANALISIS TA`: `Tren Topik`, `Cek Kemiripan Judul`, `Keselarasan Roadmap`, `Dosen & Penguji`, `Arsip TA`) yang memanggil endpoint `/api/topik4/*` dengan komponen React V7.1 yang sudah ada (`Banner`, `Card`, `Stat`, `Table`, `Pill`).
