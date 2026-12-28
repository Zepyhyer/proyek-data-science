import json
import re
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from .analytics import (
    build_derived_analytics,
    clean_str as _clean_str,
    compute_dashboard_summary,
    compute_roadmap_alignment,
    explore_datasets,
    infer_bidang_from_texts as _infer_bidang_from_texts,
    query_lecturer_detail,
    query_lecturers,
    resolve_fuzzy_key as _resolve_fuzzy_key,
)
from .config import DATA_PATH, OUTPUT_PATH, load_json_safe
from .database_conn import engine, is_db_available
from .text_utils import (
    VERIFIED_PROFILES,
    build_scholar_search_url,
    build_sinta_search_url,
    clean_nip,
    clean_text,
    extract_angkatan_from_nim,
    extract_kk_code,
    extract_year,
    normalize_lecturer_key,
    pecah_judul,
    safe_read_table,
    split_person_list,
)


def text(query):
    from sqlalchemy import text as sql_text
    return sql_text(query)


def _find_col(df: pd.DataFrame, candidates: List[str]) -> Optional[str]:
    lower_map = {c.lower().strip(): c for c in df.columns}
    for cand in candidates:
        if cand.lower() in lower_map:
            return lower_map[cand.lower()]
    return None


def _norm_cols(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    out.columns = [
        re.sub(r"\s+", "_", str(c).replace("\ufeff", "").strip().lower())
        for c in out.columns
    ]
    return out.loc[:, ~out.columns.duplicated()].copy()


class DataRepository:
    # Satu sumber data terpadu untuk seluruh endpoint FastAPI.
    # Prioritas: PostgreSQL (bila aktif & terisi). Fallback otomatis: CSV/XLSX di Data_Science/.

    def __init__(self, auto_load: bool = True):
        self.db_mode = "csv_fallback"
        self.loaded = False
        self.metadata = load_json_safe(OUTPUT_PATH / "metadata_integrasi.json")

        self.roadmap_df = pd.DataFrame()
        self.ta_df = pd.DataFrame()
        self.pub_df = pd.DataFrame()
        self.teach_df = pd.DataFrame()
        self.dosen_df = pd.DataFrame()
        self.penguji_df = pd.DataFrame()
        self.tren_df = pd.DataFrame()
        self.peluang_df = pd.DataFrame()
        self.evaluasi_df = pd.DataFrame()

        self.roadmap_sim_ta = np.zeros((0, 0))
        self.roadmap_sim_pub = np.zeros((0, 0))
        self.roadmap_vectorizer = None
        self.roadmap_tfidf_matrix = None

        if auto_load:
            self.reload()

    def reload(self):
        if is_db_available() and self._has_populated_db():
            try:
                self._load_from_db()
                self.db_mode = "postgresql"
                self.loaded = True
                self._build_derived_analytics()
                return
            except Exception as e:
                print(f"[DataRepository] Fallback ke CSV karena error DB: {e}")

        self._load_from_files()
        self.db_mode = "csv_fallback"
        self.loaded = True
        self._build_derived_analytics()

    def _has_populated_db(self) -> bool:
        try:
            with engine.connect() as conn:
                cnt = conn.execute(text("SELECT COUNT(*) FROM real_riwayat_ta")).scalar()
                return bool(cnt and cnt > 0)
        except Exception:
            return False

    def _load_from_db(self):
        self.roadmap_df = pd.read_sql("SELECT * FROM real_roadmap ORDER BY nomor_urut ASC", engine)
        sql_ta = " ".join([
            "SELECT t.*, m.cluster_id, m.nama_topik, m.kode_kk, m.x2d, m.y2d,",
            "m.id_tema_roadmap, m.nomor_roadmap, m.skor_roadmap,",
            "m.is_selaras_roadmap, m.is_selaras_pembimbing",
            "FROM real_riwayat_ta t",
            "LEFT JOIN ml_hasil_ta m ON t.id_ta = m.id_ta",
            "ORDER BY t.id_ta ASC",
        ])
        self.ta_df = pd.read_sql(sql_ta, engine)
        self.pub_df = pd.read_sql("SELECT * FROM real_riwayat_publikasi ORDER BY id ASC", engine)
        self.teach_df = pd.read_sql("SELECT * FROM real_riwayat_pengajaran ORDER BY id ASC", engine)
        self.dosen_df = pd.read_sql(
            "SELECT * FROM real_dosen ORDER BY frekuensi_menguji DESC, jumlah_publikasi DESC, nama_dosen ASC",
            engine,
        )
        self.penguji_df = pd.read_sql("SELECT * FROM real_riwayat_penguji ORDER BY id ASC", engine)
        self.tren_df = pd.read_sql("SELECT * FROM ml_status_tren_topik ORDER BY cluster_id ASC", engine)
        self.peluang_df = pd.read_sql("SELECT * FROM ml_topik_peluang ORDER BY nomor_urut ASC", engine)
        if not self.peluang_df.empty and "dosen_selaras_json" in self.peluang_df.columns:
            self.peluang_df["dosen_selaras"] = self.peluang_df["dosen_selaras_json"].apply(
                lambda x: json.loads(x) if isinstance(x, str) and x.strip() else []
            )
        self.evaluasi_df = pd.read_sql("SELECT * FROM ml_evaluasi_model ORDER BY id ASC", engine)

    def _load_from_files(self):
        # 1. Roadmap
        rm = safe_read_table(DATA_PATH / "roadmap_penelitian.csv")
        if rm is not None and not rm.empty:
            rm = _norm_cols(rm)
            rows = []
            for idx, r in rm.iterrows():
                id_tema = _clean_str(r.get("id_tema")) or f"RM-{idx+1}"
                kk = _clean_str(r.get("kelompok_keahlian")) or "Umum"
                rows.append({
                    "nomor_urut": idx + 1,
                    "id_tema": id_tema,
                    "kelompok_keahlian": kk,
                    "kode_kk": extract_kk_code(kk, id_tema),
                    "tema_prioritas": _clean_str(r.get("tema_prioritas") or r.get("tema")) or id_tema,
                    "deskripsi_tema": _clean_str(r.get("deskripsi_tema") or r.get("deskripsi")) or "",
                    "kata_kunci": _clean_str(r.get("kata_kunci")) or "",
                    "periode_roadmap": _clean_str(r.get("periode_roadmap")) or "2025-2029",
                    "sumber_dokumen": _clean_str(r.get("sumber_dokumen")) or "Roadmap Penelitian TI UHO",
                    "status_data": _clean_str(r.get("status_data")) or "Asli",
                })
            self.roadmap_df = pd.DataFrame(rows)
        else:
            self.roadmap_df = pd.DataFrame(columns=[
                "nomor_urut", "id_tema", "kelompok_keahlian", "kode_kk", "tema_prioritas",
                "deskripsi_tema", "kata_kunci", "periode_roadmap", "sumber_dokumen", "status_data",
            ])

        # 2. TA + Hasil ML (prioritaskan dataset_tugas_akhir_final.csv)
        ta_raw = safe_read_table(DATA_PATH / "dataset_tugas_akhir_final.csv")
        if ta_raw is None or ta_raw.empty:
            ta_raw = safe_read_table(DATA_PATH / "Dataset_TA_Gabungan FIX.csv")
        hasil_ta_out = safe_read_table(OUTPUT_PATH / "hasil_ta.csv")
        if hasil_ta_out is None:
            hasil_ta_out = safe_read_table(OUTPUT_PATH / "riwayat_ta_hasil_analisis.csv")

        ml_lookup = {}
        if hasil_ta_out is not None and not hasil_ta_out.empty:
            h = _norm_cols(hasil_ta_out)
            for _, r in h.iterrows():
                k = clean_text(r.get("judul_asli") or r.get("judul") or "")
                id_k = _clean_str(r.get("id_ta"))
                payload = r.to_dict()
                if id_k:
                    ml_lookup[id_k] = payload
                if k:
                    ml_lookup[k] = payload

        # 3. Publikasi (dimuat sebelum penguji agar nama dosen internal lengkap untuk pencocokan fuzzy)
        pub_raw = safe_read_table(DATA_PATH / "Riwayat_publikasi.csv")
        pub_rows = []
        if pub_raw is not None and not pub_raw.empty:
            pr = _norm_cols(pub_raw)
            for idx, r in pr.iterrows():
                nm = _clean_str(r.get("nama_dosen") or r.get("dosen") or r.get("penulis")) or ""
                if not nm:
                    continue
                pub_rows.append({
                    "id_publikasi": _clean_str(r.get("id_publikasi")) or f"PUB-{idx+1:04d}",
                    "nip": clean_nip(r.get("nip")),
                    "nama_key": normalize_lecturer_key(nm),
                    "nama_dosen": nm,
                    "judul": _clean_str(r.get("judul")) or "",
                    "abstrak": _clean_str(r.get("abstrak")) or "",
                    "kata_kunci": _clean_str(r.get("kata_kunci")) or "",
                    "tahun": extract_year(r.get("tahun")),
                    "jurnal": _clean_str(r.get("jurnal")) or "-",
                    "id_tema_roadmap": None,
                    "skor_roadmap": 0.0,
                })
        self.pub_df = pd.DataFrame(pub_rows)

        # 4. Pengajaran
        teach_raw = safe_read_table(DATA_PATH / "riwayat_pengajaran.csv")
        teach_rows = []
        if teach_raw is not None and not teach_raw.empty:
            tc = _norm_cols(teach_raw)
            for _, r in tc.iterrows():
                nm = _clean_str(r.get("nama_dosen")) or ""
                sem_val = r.get("semester")
                try:
                    sem_int = int(float(sem_val)) if pd.notna(sem_val) else None
                except Exception:
                    sem_int = None
                teach_rows.append({
                    "nip": clean_nip(r.get("nip")),
                    "nama_key": normalize_lecturer_key(nm),
                    "nama_dosen": nm,
                    "kode_mk": _clean_str(r.get("kode_mk")),
                    "nama_mk": _clean_str(r.get("nama_mk")),
                    "semester": sem_int,
                    "tahun_akademik": _clean_str(r.get("tahun_akademik")),
                    "kelas": _clean_str(r.get("kelas")),
                })
        self.teach_df = pd.DataFrame(teach_rows)

        # 5. Master Dosen (sebelum memetakan penguji agar pencocokan nama akurat)
        dosen_raw = safe_read_table(DATA_PATH / "dosen.csv")
        dosen_map: Dict[str, Dict[str, Any]] = {}

        if dosen_raw is not None and not dosen_raw.empty:
            dr = _norm_cols(dosen_raw)
            for _, r in dr.iterrows():
                nm = _clean_str(r.get("nama_dosen"))
                if not nm:
                    continue
                key = normalize_lecturer_key(nm)
                nip = clean_nip(r.get("nip"))
                vp = VERIFIED_PROFILES.get(key, {})
                csv_sinta_id = _clean_str(r.get("sinta_id")) or vp.get("sinta_id")
                raw_3yr = _clean_str(r.get("sinta_score_3yr"))
                try:
                    csv_3yr = int(float(raw_3yr)) if raw_3yr else vp.get("sinta_score_3yr")
                except Exception:
                    csv_3yr = vp.get("sinta_score_3yr")
                csv_scholar_url = _clean_str(r.get("google_scholar_url"))
                csv_sinta_url = _clean_str(r.get("sinta_url"))
                dosen_map[key] = {
                    "nip": nip,
                    "nama_key": key,
                    "nama_dosen": nm,
                    "status_aktif": _clean_str(r.get("status_aktif")) or "aktif",
                    "asal_prodi": vp.get("asal_prodi", "Teknik Informatika UHO"),
                    "bidang_keilmuan": vp.get("bidang_keilmuan"),
                    "kelompok_keahlian": vp.get("kelompok_keahlian"),
                    "kode_kk": vp.get("kode_kk"),
                    "is_internal": True,
                    "is_penguji": False,
                    "frekuensi_menguji": 0,
                    "frekuensi_membimbing": 0,
                    "tahun_menguji_min": None,
                    "tahun_menguji_max": None,
                    "jumlah_publikasi": 0,
                    "sinta_id": csv_sinta_id,
                    "sinta_score_3yr": csv_3yr,
                    "google_scholar_url": build_scholar_search_url(nm, csv_scholar_url),
                    "sinta_url": build_sinta_search_url(nm, csv_sinta_id, csv_sinta_url),
                    "catatan_verifikasi": vp.get("catatan_verifikasi"),
                }

        if not self.pub_df.empty:
            for _, r in self.pub_df.iterrows():
                key = r["nama_key"]
                if not key:
                    continue
                if key not in dosen_map:
                    vp = VERIFIED_PROFILES.get(key, {})
                    dosen_map[key] = {
                        "nip": r["nip"],
                        "nama_key": key,
                        "nama_dosen": r["nama_dosen"],
                        "status_aktif": "aktif",
                        "asal_prodi": vp.get("asal_prodi", "Teknik Informatika / Mitra"),
                        "bidang_keilmuan": vp.get("bidang_keilmuan"),
                        "kelompok_keahlian": vp.get("kelompok_keahlian"),
                        "kode_kk": vp.get("kode_kk"),
                        "is_internal": bool(r["nip"]),
                        "is_penguji": False,
                        "frekuensi_menguji": 0,
                        "frekuensi_membimbing": 0,
                        "tahun_menguji_min": None,
                        "tahun_menguji_max": None,
                        "jumlah_publikasi": 0,
                        "sinta_id": vp.get("sinta_id"),
                        "sinta_score_3yr": vp.get("sinta_score_3yr"),
                        "google_scholar_url": build_scholar_search_url(r["nama_dosen"]),
                        "sinta_url": build_sinta_search_url(r["nama_dosen"]),
                        "catatan_verifikasi": vp.get("catatan_verifikasi"),
                    }
                elif not dosen_map[key]["nip"] and r["nip"]:
                    dosen_map[key]["nip"] = r["nip"]

        known_keys = list(dosen_map.keys())

        # 6. Riwayat TA & Ekstraksi Penguji dengan resolusi nama fuzzy
        ta_rows = []
        penguji_rows = []
        if ta_raw is not None and not ta_raw.empty:
            tr = _norm_cols(ta_raw)
            judul_c = _find_col(tr, ["judul", "judul_ta", "judul_tugas_akhir"])
            nim_c = _find_col(tr, ["nim"])
            nama_c = _find_col(tr, ["nama_mahasiswa", "nama_mhs", "nama"])
            pem_cols = [c for c in tr.columns if "pembimbing" in c and "nip" not in c]
            peng_cols = [c for c in tr.columns if "penguji" in c and "nip" not in c]
            tgl_prop_c = _find_col(tr, ["tanggal_proposal"])
            tgl_skrip_c = _find_col(tr, ["tanggal_skripsi"])
            tgl_uji_c = _find_col(tr, ["tanggal_ujian", "tahun_ujian", "tahun_sidang"])
            thn_lulus_c = _find_col(tr, ["tahun_lulus", "tahun_kelulusan", "tahun_yudisium"])
            status_c = _find_col(tr, ["status"])

            tr = tr.copy()
            tr["_jb"] = tr[judul_c].apply(clean_text) if judul_c else ""
            tr = tr[tr["_jb"].str.len() > 0].copy()
            tr["_nim"] = tr[nim_c].apply(_clean_str) if nim_c else None
            tr["_nama"] = tr[nama_c].apply(_clean_str) if nama_c else None
            tr["_score_full"] = tr.notna().sum(axis=1)
            tr = tr.sort_values("_score_full", ascending=False).drop_duplicates(
                subset=["_nim", "_jb"] if nim_c else ["_nama", "_jb"], keep="first"
            ).reset_index(drop=True)

            for idx, r in tr.iterrows():
                id_ta = f"TA{idx+1:06d}"
                judul_asli = _clean_str(r.get(judul_c)) or ""
                nim = _clean_str(r.get(nim_c)) if nim_c else None
                nama_mhs = _clean_str(r.get(nama_c)) if nama_c else None
                angkatan = extract_angkatan_from_nim(nim)

                tgl_prop = _clean_str(r.get(tgl_prop_c)) if tgl_prop_c else None
                tgl_skrip = _clean_str(r.get(tgl_skrip_c)) if tgl_skrip_c else None
                tgl_uji = _clean_str(r.get(tgl_uji_c)) if tgl_uji_c else None

                y_lulus = extract_year(r.get(thn_lulus_c)) if thn_lulus_c else None
                y_skrip = extract_year(tgl_skrip)
                y_uji = extract_year(tgl_uji)

                sumber_thn = "Belum tercatat"
                tahun_final = None
                if y_lulus:
                    tahun_final, sumber_thn = y_lulus, "Tahun Lulus"
                elif y_uji:
                    tahun_final, sumber_thn = y_uji, "Tahun Ujian"
                elif y_skrip:
                    tahun_final, sumber_thn = y_skrip, "Tahun Skripsi"

                pems = []
                for c in pem_cols:
                    pems.extend(split_person_list(r.get(c)))
                pengs = []
                for c in peng_cols:
                    pengs.extend(split_person_list(r.get(c)))

                parts = pecah_judul(judul_asli)
                ml_info = ml_lookup.get(id_ta) or ml_lookup.get(clean_text(judul_asli)) or {}

                cluster_id = ml_info.get("cluster") if ml_info.get("cluster") is not None else ml_info.get("cluster_id")
                try:
                    cluster_id = int(float(cluster_id)) if cluster_id is not None and not pd.isna(cluster_id) else None
                except Exception:
                    cluster_id = None

                x2d = ml_info.get("x2d") if ml_info.get("x2d") is not None else ml_info.get("umap_x")
                y2d = ml_info.get("y2d") if ml_info.get("y2d") is not None else ml_info.get("umap_y")
                try:
                    x2d = float(x2d) if x2d is not None and not pd.isna(x2d) else None
                    y2d = float(y2d) if y2d is not None and not pd.isna(y2d) else None
                except Exception:
                    x2d, y2d = None, None

                ta_rows.append({
                    "id_ta": id_ta,
                    "nim": nim,
                    "tahun_angkatan": angkatan,
                    "nama_mahasiswa": nama_mhs,
                    "judul_asli": judul_asli,
                    "judul_bersih": clean_text(judul_asli),
                    "objek_terdeteksi": parts["objek"],
                    "metode_terdeteksi": parts["metode"],
                    "platform_terdeteksi": parts["platform"],
                    "pembimbing_raw": " | ".join(pems) if pems else None,
                    "pembimbing_1": pems[0] if len(pems) > 0 else None,
                    "pembimbing_2": pems[1] if len(pems) > 1 else None,
                    "penguji_raw": " | ".join(pengs) if pengs else None,
                    "penguji_1": pengs[0] if len(pengs) > 0 else None,
                    "penguji_2": pengs[1] if len(pengs) > 1 else None,
                    "penguji_3": pengs[2] if len(pengs) > 2 else None,
                    "status_ta": _clean_str(r.get(status_c)) if status_c else "Wisuda/TA",
                    "tanggal_proposal": tgl_prop,
                    "tanggal_skripsi": tgl_skrip,
                    "tanggal_ujian": tgl_uji,
                    "tahun_lulus": tahun_final,
                    "tahun_ujian": y_uji,
                    "sumber_tahun": sumber_thn,
                    "cluster_id": cluster_id,
                    "nama_topik": _clean_str(ml_info.get("nama_topik") or ml_info.get("topik")),
                    "kode_kk": None,
                    "x2d": x2d,
                    "y2d": y2d,
                    "id_tema_roadmap": _clean_str(ml_info.get("id_tema_roadmap") or ml_info.get("id_tema")),
                    "nomor_roadmap": None,
                    "skor_roadmap": 0.0,
                    "is_selaras_roadmap": False,
                    "is_selaras_pembimbing": False,
                })

                for p_idx, p_name in enumerate(pengs):
                    raw_key = normalize_lecturer_key(p_name)
                    if not raw_key:
                        continue
                    resolved_key = _resolve_fuzzy_key(raw_key, known_keys)
                    if resolved_key not in dosen_map:
                        vp = VERIFIED_PROFILES.get(resolved_key, {})
                        dosen_map[resolved_key] = {
                            "nip": None,
                            "nama_key": resolved_key,
                            "nama_dosen": p_name,
                            "status_aktif": "penguji",
                            "asal_prodi": vp.get("asal_prodi", "Penguji Eksternal / Lintas Prodi (Perlu Verifikasi)"),
                            "bidang_keilmuan": vp.get("bidang_keilmuan"),
                            "kelompok_keahlian": vp.get("kelompok_keahlian"),
                            "kode_kk": vp.get("kode_kk", "EXT"),
                            "is_internal": False,
                            "is_penguji": True,
                            "frekuensi_menguji": 0,
                            "frekuensi_membimbing": 0,
                            "tahun_menguji_min": None,
                            "tahun_menguji_max": None,
                            "jumlah_publikasi": 0,
                            "sinta_id": vp.get("sinta_id"),
                            "sinta_score_3yr": vp.get("sinta_score_3yr"),
                            "google_scholar_url": build_scholar_search_url(p_name),
                            "sinta_url": build_sinta_search_url(p_name),
                            "catatan_verifikasi": vp.get("catatan_verifikasi") or (
                                "Belum ditemukan di dosen.csv / Riwayat_publikasi.csv - cek lewat Google Scholar atau SINTA."
                            ),
                        }
                        known_keys.append(resolved_key)
                    penguji_rows.append({
                        "id_ta": id_ta,
                        "nim": nim,
                        "nama_mahasiswa": nama_mhs,
                        "judul_ta": judul_asli,
                        "nip_dosen": dosen_map[resolved_key].get("nip"),
                        "nama_key": resolved_key,
                        "nama_dosen_asli": p_name,
                        "peran": f"Penguji {p_idx+1}",
                        "tahun_ujian": y_uji or y_skrip,
                        "tahun_lulus": tahun_final,
                        "tahun_angkatan": angkatan,
                    })

        self.ta_df = pd.DataFrame(ta_rows)
        self.penguji_df = pd.DataFrame(penguji_rows)
        self.dosen_df = pd.DataFrame(list(dosen_map.values()))

        tren_raw = safe_read_table(OUTPUT_PATH / "status_tren_topik.csv")
        self.tren_df = _norm_cols(tren_raw) if tren_raw is not None else pd.DataFrame()

        self.evaluasi_df = pd.DataFrame([
            {"metode": "TF-IDF judul utuh (utama)", "roc_auc": "0.952 [0.93-0.97]", "pr_auc": "0.866 [0.79-0.93]", "f1_cv": "0.76 +/- 0.07", "precision_cv": 0.73, "recall_cv": 0.82, "f1_30": 0.77, "precision_30": 0.66, "recall_30": 0.94, "is_utama": True},
            {"metode": "SBERT judul+kata kunci (awal)", "roc_auc": "0.886 [0.85-0.92]", "pr_auc": "0.711 [0.60-0.80]", "f1_cv": "0.64 +/- 0.08", "precision_cv": 0.52, "recall_cv": 0.85, "f1_30": 0.45, "precision_30": 0.29, "recall_30": 1.00, "is_utama": False},
            {"metode": "SBERT inti judul", "roc_auc": "0.905 [0.86-0.94]", "pr_auc": "0.733 [0.62-0.83]", "f1_cv": "0.75 +/- 0.07", "precision_cv": 0.71, "recall_cv": 0.79, "f1_30": 0.56, "precision_30": 0.39, "recall_30": 0.97, "is_utama": False},
            {"metode": "SBERT objek saja", "roc_auc": "0.930 [0.89-0.96]", "pr_auc": "0.802 [0.70-0.91]", "f1_cv": "0.80 +/- 0.07", "precision_cv": 0.81, "recall_cv": 0.80, "f1_30": 0.61, "precision_30": 0.46, "recall_30": 0.94, "is_utama": False},
            {"metode": "Hibrida (objek+metode+inti+TF-IDF)", "roc_auc": "0.942 [0.91-0.97]", "pr_auc": "0.853 [0.77-0.92]", "f1_cv": "0.78 +/- 0.06", "precision_cv": 0.76, "recall_cv": 0.82, "f1_30": 0.64, "precision_30": 0.48, "recall_30": 0.95, "is_utama": False},
        ])

    def _build_derived_analytics(self):
        build_derived_analytics(self)

    def get_dashboard_summary(self, kk: str = "ALL") -> Dict[str, Any]:
        return compute_dashboard_summary(self, kk=kk)

    def get_roadmap_alignment(self) -> Dict[str, Any]:
        return compute_roadmap_alignment(self)

    def get_lecturers(self, search: str = "", filter_mode: str = "all") -> Dict[str, Any]:
        return query_lecturers(self, search=search, filter_mode=filter_mode)

    def get_lecturer_detail(self, nama_key_or_nip: str) -> Optional[Dict[str, Any]]:
        return query_lecturer_detail(self, nama_key_or_nip=nama_key_or_nip)

    def explore(self, dataset: str = "ta", q: str = "", kk: str = "ALL", tahun: str = "ALL", angkatan: str = "ALL", page: int = 1, page_size: int = 25) -> Dict[str, Any]:
        return explore_datasets(
            self,
            dataset=dataset,
            q=q,
            kk=kk,
            tahun=tahun,
            angkatan=angkatan,
            page=page,
            page_size=page_size,
        )
