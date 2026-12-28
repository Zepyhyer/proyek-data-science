"""Pengemas & verifikator paket dataset + model Topik 1 siap deploy untuk FastAPI & Database.

Penggunaan:
  # 1. Verifikasi kesiapan deploy di server/lokal (dataset, model, DB, router FastAPI):
  python topik1/deploy_pack.py --check

  # 2. Sinkronkan CSV ternormalisasi + manifest.json + README.md langsung di data/topik1/ (siap push GitHub):
  python topik1/deploy_pack.py --sync-repo

  # 3. Opsional: buat bundel terpisah (folder + ZIP) di instance/:
  python topik1/deploy_pack.py --export
"""
import argparse
import csv
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

DATA_DIR = Path(os.environ.get("TOPIK1_DATA", ROOT / "data" / "tugas_akhir"))
REQUIRED_RUNTIME_FILES = ("data.json", "index.bin", "jadwal_jumat_milp.json")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def write_csv(path: Path, fieldnames, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in fieldnames})
    return len(rows)


def verify_deploy(verbose=True):
    """Validasi kesiapan penuh Topik 1: artefak model, jadwal MILP, DB, dan router FastAPI."""
    missing = [name for name in REQUIRED_RUNTIME_FILES if not (DATA_DIR / name).is_file()]
    if missing:
        raise FileNotFoundError(
            f"Berkas runtime Topik 1 belum lengkap di {DATA_DIR}: {', '.join(missing)}"
        )

    data_dict = json.loads((DATA_DIR / "data.json").read_text(encoding="utf-8"))
    milp_dict = json.loads((DATA_DIR / "jadwal_jumat_milp.json").read_text(encoding="utf-8"))

    # Verifikasi engine & store FastAPI
    from backend.app.core.database import connect
    from backend.app.modules.tugas_akhir import create_topik1_router
    from backend.app.modules.tugas_akhir.service import SLOT_UJIAN, UNIFORM_CAPACITY, ensure_pengajuan_table, store

    st = store()
    with connect() as c:
        ensure_pengajuan_table(c)

    # Uji inferensi 1 sampel cepat (memakai soft limit kuota seperti produksi)
    sample = st.engine.recommend(
        title="Klasifikasi citra penyakit daun padi menggunakan Convolutional Neural Network",
        role="P1",
        top_k=3,
        filter_quota=False,
        loads_override=st.live_loads(),
        caps_override=UNIFORM_CAPACITY,
    )
    assert sample["predicted"] in ("KCV", "KBJ", "RPL")
    assert len(sample["rows"]) == 3
    milp_sched = milp_dict.get("schedule") or []
    assert len(milp_sched) == len(data_dict["exam_candidates"])
    assert all(r["Hari"] == "Jumat" for r in milp_sched)

    router = create_topik1_router(lambda _r: None, lambda _r: "")
    routes = sorted(f"{','.join(sorted(rt.methods or []))} {rt.path}" for rt in router.routes)

    summary = dict(
        data_dir=str(DATA_DIR),
        db_mode="PostgreSQL (DATABASE_URL)" if os.getenv("DATABASE_URL", "").strip() else "SQLite (MONITOR_DB)",
        files={
            name: dict(
                bytes=(DATA_DIR / name).stat().st_size,
                sha256=sha256_file(DATA_DIR / name)[:16],
            )
            for name in REQUIRED_RUNTIME_FILES
        },
        counts=dict(
            dosen=len(data_dict["profiles"]),
            monitoring_mahasiswa=len(data_dict["monitor"]),
            kandidat_ujian=len(data_dict["exam_candidates"]),
            jadwal_milp_jumat=len(milp_sched),
            jadwal_riil_prodi=len(data_dict["schedule_real"]),
            dokumen_riset_index=int(st.engine.m["n"]),
            vocab_kbk=len(st.engine.m["clf"]["vocab"]),
        ),
        milp=dict(
            solver=milp_dict.get("solver"),
            metode=milp_dict.get("metode_terpilih"),
            valid=milp_dict.get("audit", {}).get("valid"),
            gap_pct=milp_dict.get("meta", {}).get("gap_pct"),
            irisan_2_per_slot=milp_dict.get("audit", {}).get("bentrok_slot_paralel"),
        ),
        aturan=dict(
            kuota_seragam=UNIFORM_CAPACITY,
            hari_ujian="Jumat",
            sesi_ujian=SLOT_UJIAN,
            maks_mahasiswa_per_dosen_per_jam=2,
        ),
        sample_inference=dict(predicted_kbk=sample["predicted"], top1_p1=sample["rows"][0]["Dosen"]),
        routes_count=len(routes),
    )
    if verbose:
        print(json.dumps(summary, ensure_ascii=False, indent=2))
        print("DEPLOY_CHECK_OK")
    return summary


def _export_normalized_csvs(csv_dir: Path, data_dict: dict, milp_dict: dict) -> dict:
    """Ekspor 8 CSV ternormalisasi UTF-8 siap import/olah ke Database (PostgreSQL/SQLite)."""
    from backend.app.modules.tugas_akhir.store_helpers import UNIFORM_CAPACITY

    csv_dir.mkdir(parents=True, exist_ok=True)
    csv_counts = {}

    csv_counts["dosen_profil.csv"] = write_csv(
        csv_dir / "dosen_profil.csv",
        [
            "key", "nama_dosen", "kbk", "status", "homebase_ti", "jml_mk", "jml_publikasi", "jml_ta",
            "beban_p1_awal", "beban_p2_awal", "beban_penguji_awal", "lulus_awal",
            "kapasitas_p1", "kapasitas_p2", "kapasitas_penguji", "kata_kunci",
        ],
        [
            dict(
                key=p["key"],
                nama_dosen=p["Dosen"],
                kbk=p["KBK"],
                status=p["Status"],
                homebase_ti="1" if p["Homebase"] else "0",
                jml_mk=p["MK"],
                jml_publikasi=p["Pub"],
                jml_ta=p["TA"],
                beban_p1_awal=p["P1"],
                beban_p2_awal=p["P2"],
                beban_penguji_awal=p["Penguji"],
                lulus_awal=p["Lulus"],
                kapasitas_p1=8,
                kapasitas_p2=8,
                kapasitas_penguji=UNIFORM_CAPACITY["Penguji"],
                kata_kunci=p["Kata"],
            )
            for p in data_dict["profiles"]
        ],
    )

    csv_counts["monitoring_ta.csv"] = write_csv(
        csv_dir / "monitoring_ta.csv",
        ["nim", "nama", "no_hp", "dosen_pa", "angkatan", "judul", "tahap", "hari", "kategori", "p1", "p2", "penguji", "tgl_ujian", "tahun_lulus"],
        [
            dict(
                nim=r["nim"],
                nama=r["nama"],
                no_hp=r.get("hp", ""),
                dosen_pa=r.get("pa", ""),
                angkatan=r.get("angkatan", ""),
                judul=r.get("judul", ""),
                tahap=r.get("tahap", ""),
                hari=r.get("hari", ""),
                kategori=r.get("kategori", ""),
                p1=r.get("P1", ""),
                p2=r.get("P2", ""),
                penguji=r.get("penguji", ""),
                tgl_ujian=r.get("tgl_ujian", ""),
                tahun_lulus=r.get("tahun_lulus", ""),
            )
            for r in data_dict["monitor"]
        ],
    )

    csv_counts["kandidat_ujian.csv"] = write_csv(
        csv_dir / "kandidat_ujian.csv",
        ["nim", "nama", "angkatan", "jenis", "pembimbing", "penguji", "p_keys", "u_keys"],
        [
            dict(
                nim=c.get("nim", ""),
                nama=c.get("nama", ""),
                angkatan=c.get("angkatan", ""),
                jenis=c.get("jenis", ""),
                pembimbing=c.get("pembimbing", ""),
                penguji=c.get("penguji", ""),
                p_keys="|".join(c.get("p_keys") or []),
                u_keys="|".join(c.get("u_keys") or []),
            )
            for c in data_dict["exam_candidates"]
        ],
    )

    csv_counts["jadwal_milp_jumat.csv"] = write_csv(
        csv_dir / "jadwal_milp_jumat.csv",
        [
            "no", "tanggal", "hari", "sesi", "jam", "ruang", "nim", "mahasiswa",
            "angkatan", "jenis", "pembimbing", "penguji", "pembimbing_keys", "penguji_keys", "konflik",
        ],
        [
            dict(
                no=r.get("No", ""),
                tanggal=r["Tanggal"],
                hari=r["Hari"],
                sesi=r["Slot"],
                jam=r["Jam"],
                ruang=r["Ruang"],
                nim=r.get("NIM", ""),
                mahasiswa=r["Mahasiswa"],
                angkatan=r.get("Angkatan", ""),
                jenis=r.get("Jenis", ""),
                pembimbing=r.get("Pembimbing", ""),
                penguji=r.get("Penguji", ""),
                pembimbing_keys="|".join(r.get("Pembimbing_Keys") or []),
                penguji_keys="|".join(r.get("Penguji_Keys") or []),
                konflik=r.get("Konflik", "Aman"),
            )
            for r in milp_dict["schedule"]
        ],
    )

    csv_counts["jadwal_riil_prodi.csv"] = write_csv(
        csv_dir / "jadwal_riil_prodi.csv",
        ["no", "tanggal", "hari", "jam", "ruang", "jenis", "mahasiswa", "pembimbing", "penguji", "konflik"],
        [
            dict(
                no=r.get("No", ""),
                tanggal=r.get("Tanggal", ""),
                hari=r.get("Hari", ""),
                jam=r.get("Jam", ""),
                ruang=r.get("Ruang", ""),
                jenis=r.get("Jenis", ""),
                mahasiswa=r.get("Mahasiswa", ""),
                pembimbing=r.get("Pembimbing", ""),
                penguji=r.get("Penguji", ""),
                konflik=r.get("Konflik", "Aman"),
            )
            for r in data_dict["schedule_real"]
        ],
    )

    teach_rows = []
    for dk, days in sorted(data_dict["teaching_busy"].items()):
        for hari, slots in sorted(days.items()):
            for jam, mk in sorted(slots.items()):
                teach_rows.append(dict(dosen_key=dk, hari=hari, jam=jam, mata_kuliah=mk))
    csv_counts["jadwal_mengajar_dosen.csv"] = write_csv(
        csv_dir / "jadwal_mengajar_dosen.csv",
        ["dosen_key", "hari", "jam", "mata_kuliah"],
        teach_rows,
    )

    csv_counts["benchmark_milp_jumat.csv"] = write_csv(
        csv_dir / "benchmark_milp_jumat.csv",
        ["Metode", "Status", "Detik", "Gap_Pct", "Terjadwal", "Hari", "Bentrok_Slot", "Maks_Per_Hari", "Valid"],
        milp_dict["benchmark"],
    )

    csv_counts["rekap_monitoring_dosen.csv"] = write_csv(
        csv_dir / "rekap_monitoring_dosen.csv",
        ["Dosen", "Status", "terukur", "melewati_batas", "di_atas_Q75", "terlama", "persen_Q75", "lo95", "hi95", "sampel_kecil"],
        data_dict["summary"],
    )
    return csv_counts


def sync_repo_dataset():
    """Tulis CSV ternormalisasi, manifest.json, dan README.md langsung di data/topik1/ agar siap push GitHub."""
    verify_deploy(verbose=False)
    data_dict = json.loads((DATA_DIR / "data.json").read_text(encoding="utf-8"))
    milp_dict = json.loads((DATA_DIR / "jadwal_jumat_milp.json").read_text(encoding="utf-8"))

    csv_counts = _export_normalized_csvs(DATA_DIR / "csv_siap_db", data_dict, milp_dict)
    runtime_manifest = {
        name: dict(
            bytes=(DATA_DIR / name).stat().st_size,
            sha256=sha256_file(DATA_DIR / name),
            path=f"data/tugas_akhir/{name}",
        )
        for name in REQUIRED_RUNTIME_FILES
    }
    sumber_dir = DATA_DIR / "sumber"
    source_files = {}
    if sumber_dir.is_dir():
        for sp in sorted(sumber_dir.iterdir()):
            if sp.is_file():
                source_files[sp.name] = dict(
                    bytes=sp.stat().st_size,
                    sha256=sha256_file(sp),
                    path=f"data/tugas_akhir/sumber/{sp.name}",
                )
    manifest = dict(
        package="Topik-1-Dataset-Deploy-FastAPI",
        generated_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        backend="FastAPI (Python >= 3.10)",
        database_supported=["PostgreSQL (via DATABASE_URL)", "SQLite (via MONITOR_DB)"],
        env_vars=dict(
            TOPIK1_DATA="Path folder berisi data.json, index.bin, jadwal_jumat_milp.json (default: data/tugas_akhir)",
            DATABASE_URL="URL PostgreSQL produksi, mis. postgresql://user:pass@host:5432/dbname",
            MONITOR_DB="Path SQLite lokal jika DATABASE_URL kosong (default: instance/monitor_v72.db)",
        ),
        source_files=source_files,
        runtime_files=runtime_manifest,
        normalized_csv_rows=csv_counts,
        milp_summary=dict(
            solver=milp_dict.get("solver"),
            metode=milp_dict.get("metode_terpilih"),
            meta=milp_dict.get("meta"),
            audit=milp_dict.get("audit"),
        ),
    )
    (DATA_DIR / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    n_dosen = len(data_dict["profiles"])
    n_mon = len(data_dict["monitor"])
    n_cand = len(data_dict["exam_candidates"])
    n_milp = len(milp_dict.get("schedule") or [])
    n_real = len(data_dict["schedule_real"])
    n_teach = csv_counts["jadwal_mengajar_dosen.csv"]
    n_bench = csv_counts["benchmark_milp_jumat.csv"]
    n_rekap = csv_counts["rekap_monitoring_dosen.csv"]
    sumber_lines = "".join(f"- `sumber/{name}` ({info['bytes']:,} byte)\n" for name, info in source_files.items())
    sumber_sec = f"## 0. Dataset Sumber Excel (`sumber/`)\n{sumber_lines}\n" if sumber_lines else ""

    readme_md = (
        "# Dataset & Model Siap Deploy — Topik 1 (Tugas Akhir)\n\n"
        "Folder ini berisi dataset sumber, seluruh artefak runtime **FastAPI**, dan dataset **CSV UTF-8 ternormalisasi** "
        "untuk modul **Topik 1 (Pembimbing, Penguji, Monitoring TA, dan Jadwal Ujian)**.\n\n"
        f"{sumber_sec}"
        "## 1. Artefak Runtime FastAPI (otomatis dibaca oleh `backend/app/modules/tugas_akhir/service.py`)\n"
        f"- `data.json` — profil {n_dosen} dosen, {n_mon} baris monitoring TA, {n_cand} kandidat ujian, jadwal riil prodi, dan jadwal mengajar dosen.\n"
        "- `index.bin` — model terlatih klasifikasi KBK (`KBJ`/`KCV`/`RPL`) + retrieval TF-IDF/BM25/RRF (1.409 dokumen riset; tanpa butuh `scikit-learn`/`scipy` di runtime).\n"
        f"- `jadwal_jumat_milp.json` — jadwal ujian optimal {n_milp} kandidat khusus hari Jumat hasil **SciPy HiGHS MILP** + benchmark 3 metode.\n\n"
        "## 2. Dataset CSV Siap Olah / Import Database (`csv_siap_db/`)\n"
        f"- `dosen_profil.csv` ({n_dosen} baris)\n"
        f"- `monitoring_ta.csv` ({n_mon} baris)\n"
        f"- `kandidat_ujian.csv` ({n_cand} baris)\n"
        f"- `jadwal_milp_jumat.csv` ({n_milp} baris)\n"
        f"- `jadwal_riil_prodi.csv` ({n_real} baris)\n"
        f"- `jadwal_mengajar_dosen.csv` ({n_teach} baris)\n"
        f"- `benchmark_milp_jumat.csv` ({n_bench} baris)\n"
        f"- `rekap_monitoring_dosen.csv` ({n_rekap} baris)\n\n"
        "## 3. Skema Database & Verifikasi Cepat\n"
        "- Skema tabel operasional (kompatibel **PostgreSQL** & **SQLite**): `backend/app/modules/tugas_akhir/schema.sql`.\n"
        "- Pembaruan ulang dari Excel sumber: `python scripts/import_ta_excel.py` lalu `python scripts/deploy_pack_tugas_akhir.py --sync-repo`.\n"
        "- Verifikasi kesiapan backend + database + model:\n"
        "```bash\n"
        "python scripts/deploy_pack_tugas_akhir.py --check\n"
        "```\n"
    )
    (DATA_DIR / "README.md").write_text(readme_md, encoding="utf-8")
    print(f"SYNC_REPO_OK: {DATA_DIR}")
    print("CSV_ROWS:", json.dumps(csv_counts, ensure_ascii=False))
    return DATA_DIR


def export_deploy_bundle(out_dir: Path):
    """Bangun paket dataset siap deploy (runtime FastAPI + CSV ternormalisasi + schema.sql + manifest + ZIP)."""
    verify_deploy(verbose=False)
    data_dict = json.loads((DATA_DIR / "data.json").read_text(encoding="utf-8"))
    milp_dict = json.loads((DATA_DIR / "jadwal_jumat_milp.json").read_text(encoding="utf-8"))

    if out_dir.exists():
        shutil.rmtree(out_dir)
    runtime_dir = out_dir / "data_topik1"
    csv_dir = out_dir / "csv_siap_db"
    runtime_dir.mkdir(parents=True, exist_ok=True)

    # 1. Salin 3 artefak runtime FastAPI (siap tempel ke folder data/topik1/)
    runtime_manifest = {}
    for name in REQUIRED_RUNTIME_FILES:
        src = DATA_DIR / name
        dst = runtime_dir / name
        shutil.copy2(src, dst)
        runtime_manifest[f"data_topik1/{name}"] = dict(
            bytes=dst.stat().st_size,
            sha256=sha256_file(dst),
            target_path=f"data/tugas_akhir/{name}",
        )

    # 2. Ekspor 8 CSV ternormalisasi UTF-8 siap import/olah ke Database (PostgreSQL/SQLite)
    csv_counts = _export_normalized_csvs(csv_dir, data_dict, milp_dict)

    # 3. Salin schema.sql & buat manifest.json + README singkat
    shutil.copy2(ROOT / "backend" / "app" / "modules" / "tugas_akhir" / "schema.sql", out_dir / "schema.sql")

    manifest = dict(
        package="Topik-1-Dataset-Deploy-FastAPI",
        generated_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        backend="FastAPI (Python >= 3.10)",
        database_supported=["PostgreSQL (via DATABASE_URL)", "SQLite (via MONITOR_DB)"],
        env_vars=dict(
            TOPIK1_DATA="Path folder berisi data.json, index.bin, jadwal_jumat_milp.json (default: data/topik1)",
            DATABASE_URL="URL PostgreSQL produksi, mis. postgresql://user:pass@host:5432/dbname",
            MONITOR_DB="Path SQLite lokal jika DATABASE_URL kosong (default: instance/monitor_v6.db)",
        ),
        runtime_files=runtime_manifest,
        normalized_csv_rows=csv_counts,
        milp_summary=dict(
            solver=milp_dict.get("solver"),
            metode=milp_dict.get("metode_terpilih"),
            meta=milp_dict.get("meta"),
            audit=milp_dict.get("audit"),
        ),
    )
    (out_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    readme = (
        "PAKET DATASET & MODEL TOPIK 1 SIAP DEPLOY (FASTAPI + POSTGRESQL/SQLITE)\n"
        "=======================================================================\n\n"
        "Isi paket:\n"
        "1. data_topik1/   -> Salin seluruh isinya ke folder 'data/topik1/' pada repo aplikasi:\n"
        "                     - data.json               (profil dosen, monitoring TA, kandidat ujian, jadwal mengajar)\n"
        "                     - index.bin               (model klasifikasi KBK + TF-IDF + BM25 + RRF)\n"
        "                     - jadwal_jumat_milp.json  (jadwal optimal 57 kandidat hasil SciPy HiGHS MILP khusus Jumat)\n"
        "2. csv_siap_db/   -> 8 berkas CSV UTF-8 ternormalisasi bila tim ingin mengolah/mengimpor ke database SQL.\n"
        "3. schema.sql     -> Skema 4 tabel operasional Topik 1 (kompatibel PostgreSQL & SQLite).\n"
        "4. manifest.json  -> Checksum SHA-256, jumlah baris, dan daftar variabel lingkungan.\n\n"
        "Cara cepat pasang di server deploy FastAPI:\n"
        "  1) Salin isi 'data_topik1/*' ke '<root_repo>/data/topik1/' (atau atur env TOPIK1_DATA=/path/data_topik1).\n"
        "  2) Atur DATABASE_URL (PostgreSQL) atau biarkan kosong untuk SQLite lokal.\n"
        "  3) Jalankan verifikasi:  python topik1/deploy_pack.py --check\n"
        "  4) Build frontend:       cd frontend && npm install && npm run build\n"
        "  5) Jalankan FastAPI:     uvicorn app:app --host 0.0.0.0 --port 8000\n"
    )
    (out_dir / "README_DEPLOY_DATASET.txt").write_text(readme, encoding="utf-8")

    # 4. Kemas juga menjadi 1 berkas ZIP siap kirim ke teman integrator
    zip_path = out_dir.with_suffix(".zip")
    with ZipFile(zip_path, "w", compression=ZIP_DEFLATED) as z:
        for p in sorted(out_dir.rglob("*")):
            if p.is_file():
                z.write(p, p.relative_to(out_dir).as_posix())

    print(f"EXPORT_DIR: {out_dir}")
    print(f"EXPORT_ZIP: {zip_path} ({zip_path.stat().st_size:,} bytes)")
    print("CSV_ROWS:", json.dumps(csv_counts, ensure_ascii=False))
    return out_dir, zip_path


def main():
    ap = argparse.ArgumentParser(description="Pengemas & verifikator deploy Topik 1 (FastAPI + DB).")
    ap.add_argument("--check", action="store_true", help="Verifikasi kesiapan artefak, DB, dan FastAPI router.")
    ap.add_argument("--sync-repo", action="store_true", help="Tulis CSV ternormalisasi + manifest.json + README.md ke data/topik1/ agar siap push GitHub.")
    ap.add_argument("--export", action="store_true", help="Ekspor paket dataset siap deploy (folder + ZIP) di instance/.")
    ap.add_argument(
        "--out",
        default=str(ROOT / "instance" / "deploy_dataset_topik1"),
        help="Folder tujuan ekspor paket dataset.",
    )
    args = ap.parse_args()
    if not args.check and not args.export and not args.sync_repo:
        args.check = True
    if args.sync_repo:
        sync_repo_dataset()
    if args.export:
        export_deploy_bundle(Path(args.out))
    if args.check:
        verify_deploy(verbose=True)


if __name__ == "__main__":
    main()
