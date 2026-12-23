# Skrip ETL idempoten untuk mengisi seluruh tabel PostgreSQL dari folder Data_Science/.
# Jalankan dari root proyek: python database/seed_real.py

import json
import math
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import pandas as pd
from sqlalchemy import text

from backend.app.modules.riset.config import DATABASE_URL, ML_BASE_PATH
from backend.app.modules.riset.database_conn import engine, is_db_available
from backend.app.modules.riset.data_service import DataRepository


def _py_val(val, cast=None):
    if val is None:
        return None
    try:
        if pd.isna(val):
            return None
    except Exception:
        pass
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    if cast == "int":
        return int(float(val))
    if cast == "float":
        return float(val)
    if cast == "bool":
        return bool(val)
    if cast == "str":
        s = str(val).strip()
        return s if s else None
    return val


def _insert_rows(conn, table_name, columns, rows, col_types):
    if not rows:
        return 0
    placeholders = ", ".join(f":{c}" for c in columns)
    col_sql = ", ".join(columns)
    stmt = text(f"INSERT INTO {table_name} ({col_sql}) VALUES ({placeholders})")
    payload = []
    for row in rows:
        rec = {}
        for c in columns:
            rec[c] = _py_val(row.get(c), col_types.get(c))
        payload.append(rec)
    conn.execute(stmt, payload)
    return len(payload)


def main():
    if not DATABASE_URL:
        print("[ERROR] DATABASE_URL belum diisi di file .env")
        sys.exit(1)
    if not is_db_available():
        print("[ERROR] Tidak dapat terhubung ke PostgreSQL. Periksa DATABASE_URL dan status server.")
        sys.exit(1)

    print(f"[INFO] Membaca data dari folder: {ML_BASE_PATH}")
    schema_sql = (ROOT_DIR / "database" / "schema_real.sql").read_text(encoding="utf-8")
    with engine.begin() as conn:
        for stmt in schema_sql.split(";"):
            s = stmt.strip()
            if s:
                conn.execute(text(s))

    repo = DataRepository(auto_load=False)
    repo._load_from_files()
    repo._build_derived_analytics()

    counts = {}
    with engine.begin() as conn:
        for tbl in [
            "ml_evaluasi_model", "ml_topik_peluang", "ml_status_tren_topik", "ml_hasil_ta",
            "real_riwayat_penguji", "real_riwayat_pengajaran", "real_riwayat_publikasi",
            "real_riwayat_ta", "real_roadmap", "real_dosen",
        ]:
            conn.execute(text(f"TRUNCATE TABLE {tbl} RESTART IDENTITY CASCADE"))

        # 1. Dosen (deduplikasi NIP & nama_key untuk mencegah UNIQUE violation)
        seen_nips = set()
        seen_keys = set()
        dosen_rows = []
        for r in repo.dosen_df.to_dict(orient="records"):
            nk = _py_val(r.get("nama_key"), "str")
            if not nk or nk in seen_keys:
                continue
            seen_keys.add(nk)
            nip = _py_val(r.get("nip"), "str")
            if nip and nip in seen_nips:
                print(f"[WARN] NIP duplikat terdeteksi pada '{r.get('nama_dosen')}' ({nip}); dikosongkan agar aman.")
                nip = None
            elif nip:
                seen_nips.add(nip)
            r["nip"] = nip
            r["nama_key"] = nk
            dosen_rows.append(r)

        counts["real_dosen"] = _insert_rows(
            conn,
            "real_dosen",
            [
                "nip", "nama_key", "nama_dosen", "status_aktif", "asal_prodi",
                "bidang_keilmuan", "kelompok_keahlian", "kode_kk", "is_internal",
                "is_penguji", "frekuensi_menguji", "frekuensi_membimbing",
                "tahun_menguji_min", "tahun_menguji_max", "jumlah_publikasi",
                "sinta_id", "google_scholar_url", "sinta_url", "catatan_verifikasi",
            ],
            dosen_rows,
            {
                "is_internal": "bool", "is_penguji": "bool", "frekuensi_menguji": "int",
                "frekuensi_membimbing": "int", "tahun_menguji_min": "int",
                "tahun_menguji_max": "int", "jumlah_publikasi": "int",
                "nip": "str", "nama_key": "str", "nama_dosen": "str",
                "sinta_id": "str",
            },
        )

        # 2. Roadmap
        counts["real_roadmap"] = _insert_rows(
            conn,
            "real_roadmap",
            [
                "nomor_urut", "id_tema", "kelompok_keahlian", "kode_kk",
                "tema_prioritas", "deskripsi_tema", "kata_kunci",
                "periode_roadmap", "sumber_dokumen", "status_data",
            ],
            repo.roadmap_df.to_dict(orient="records") if not repo.roadmap_df.empty else [],
            {"nomor_urut": "int", "id_tema": "str", "tema_prioritas": "str"},
        )

        # 3. Riwayat TA + ML Hasil TA
        ta_records = repo.ta_df.to_dict(orient="records") if not repo.ta_df.empty else []
        counts["real_riwayat_ta"] = _insert_rows(
            conn,
            "real_riwayat_ta",
            [
                "id_ta", "nim", "tahun_angkatan", "nama_mahasiswa", "judul_asli",
                "judul_bersih", "objek_terdeteksi", "metode_terdeteksi",
                "platform_terdeteksi", "pembimbing_raw", "pembimbing_1", "pembimbing_2",
                "penguji_raw", "penguji_1", "penguji_2", "penguji_3", "status_ta",
                "tanggal_proposal", "tanggal_skripsi", "tanggal_ujian",
                "tahun_lulus", "tahun_ujian", "sumber_tahun",
            ],
            ta_records,
            {"tahun_angkatan": "int", "tahun_lulus": "int", "tahun_ujian": "int"},
        )
        counts["ml_hasil_ta"] = _insert_rows(
            conn,
            "ml_hasil_ta",
            [
                "id_ta", "cluster_id", "nama_topik", "kode_kk", "x2d", "y2d",
                "id_tema_roadmap", "nomor_roadmap", "skor_roadmap",
                "is_selaras_roadmap", "is_selaras_pembimbing",
            ],
            ta_records,
            {
                "cluster_id": "int", "x2d": "float", "y2d": "float",
                "nomor_roadmap": "int", "skor_roadmap": "float",
                "is_selaras_roadmap": "bool", "is_selaras_pembimbing": "bool",
            },
        )

        # 4. Publikasi (deduplikasi id_publikasi)
        seen_pub = set()
        pub_rows = []
        for idx, r in enumerate(repo.pub_df.to_dict(orient="records") if not repo.pub_df.empty else []):
            pid = _py_val(r.get("id_publikasi"), "str") or f"PUB-{idx+1:04d}"
            if pid in seen_pub:
                pid = f"{pid}-{idx+1}"
            seen_pub.add(pid)
            r["id_publikasi"] = pid
            pub_rows.append(r)

        counts["real_riwayat_publikasi"] = _insert_rows(
            conn,
            "real_riwayat_publikasi",
            [
                "id_publikasi", "nip", "nama_key", "nama_dosen", "judul",
                "abstrak", "kata_kunci", "tahun", "jurnal", "id_tema_roadmap", "skor_roadmap",
            ],
            pub_rows,
            {"tahun": "int", "skor_roadmap": "float"},
        )

        # 5. Pengajaran & Penguji
        counts["real_riwayat_pengajaran"] = _insert_rows(
            conn,
            "real_riwayat_pengajaran",
            ["nip", "nama_key", "nama_dosen", "kode_mk", "nama_mk", "semester", "tahun_akademik", "kelas"],
            repo.teach_df.to_dict(orient="records") if not repo.teach_df.empty else [],
            {"semester": "int"},
        )
        counts["real_riwayat_penguji"] = _insert_rows(
            conn,
            "real_riwayat_penguji",
            [
                "id_ta", "nim", "nama_mahasiswa", "judul_ta", "nip_dosen",
                "nama_key", "nama_dosen_asli", "peran", "tahun_ujian",
                "tahun_lulus", "tahun_angkatan",
            ],
            repo.penguji_df.to_dict(orient="records") if not repo.penguji_df.empty else [],
            {"tahun_ujian": "int", "tahun_lulus": "int", "tahun_angkatan": "int"},
        )

        # 6. Status Tren Topik (ml_status_tren_topik)
        tren_summary = repo.get_dashboard_summary(kk="ALL").get("topics", [])
        tren_rows = []
        seen_cid = set()
        for idx, t in enumerate(tren_summary):
            cid = _py_val(t.get("cluster_id"), "int")
            if cid is None or cid in seen_cid:
                cid = idx
            while cid in seen_cid:
                cid += 1
            seen_cid.add(cid)
            tren_rows.append({
                "cluster_id": cid,
                "kode_topik": t.get("kode_topik") or f"T{cid + 1}",
                "nama_topik": t.get("nama_topik") or f"Topik {cid + 1}",
                "kode_kk": t.get("kode_kk"),
                "kata_kunci": t.get("kata_kunci"),
                "jumlah_ta": t.get("jumlah_ta", 0),
                "proporsi_lama": t.get("proporsi_lama", 0.0),
                "proporsi_baru": t.get("proporsi_baru", 0.0),
                "selisih_poin": t.get("selisih_poin", 0.0),
                "p_value": t.get("p_value"),
                "status_tren": t.get("status_tren") or "Stabil",
                "catatan": t.get("catatan"),
            })
        counts["ml_status_tren_topik"] = _insert_rows(
            conn,
            "ml_status_tren_topik",
            [
                "cluster_id", "kode_topik", "nama_topik", "kode_kk", "kata_kunci",
                "jumlah_ta", "proporsi_lama", "proporsi_baru", "selisih_poin",
                "p_value", "status_tren", "catatan",
            ],
            tren_rows,
            {
                "cluster_id": "int", "jumlah_ta": "int", "proporsi_lama": "float",
                "proporsi_baru": "float", "selisih_poin": "float", "p_value": "float",
            },
        )

        # 7. Peluang Roadmap & Evaluasi Model
        pel_rows = []
        for p in (repo.peluang_df.to_dict(orient="records") if not repo.peluang_df.empty else []):
            rec = dict(p)
            rec["dosen_selaras_json"] = json.dumps(rec.get("dosen_selaras") or [], ensure_ascii=False)
            pel_rows.append(rec)
        counts["ml_topik_peluang"] = _insert_rows(
            conn,
            "ml_topik_peluang",
            [
                "nomor_urut", "id_tema", "kelompok_keahlian", "kode_kk", "tema_prioritas",
                "deskripsi_tema", "kata_kunci", "jumlah_ta", "jumlah_publikasi",
                "status_peluang", "skor_peluang", "dosen_selaras_json",
            ],
            pel_rows,
            {"nomor_urut": "int", "jumlah_ta": "int", "jumlah_publikasi": "int", "skor_peluang": "float"},
        )

        counts["ml_evaluasi_model"] = _insert_rows(
            conn,
            "ml_evaluasi_model",
            [
                "metode", "roc_auc", "pr_auc", "f1_cv", "precision_cv",
                "recall_cv", "f1_30", "precision_30", "recall_30", "is_utama",
            ],
            repo.evaluasi_df.to_dict(orient="records") if not repo.evaluasi_df.empty else [],
            {
                "precision_cv": "float", "recall_cv": "float", "f1_30": "float",
                "precision_30": "float", "recall_30": "float", "is_utama": "bool",
            },
        )

    print("[SUKSES] Database PostgreSQL berhasil di-seed:")
    for tbl, cnt in counts.items():
        print(f"  - {tbl:<24}: {cnt} baris")


if __name__ == "__main__":
    main()
