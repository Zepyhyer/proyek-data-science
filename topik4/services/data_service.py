import difflib
import json
import math
import re
from collections import Counter, defaultdict
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy import text

from ..config import (
    DATA_PATH,
    DEFAULT_AMBANG_DOMAIN,
    DEFAULT_AMBANG_ROADMAP,
    DEFAULT_AMBANG_UTAMA,
    MODEL_SBERT_NAME,
    OUTPUT_PATH,
    load_json_safe,
)
from ..database_conn import engine, is_db_available
from ..utils.text_utils import (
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
    sanitize_profile_url,
    split_person_list,
)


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


def _clean_str(val) -> Optional[str]:
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return None
    s = str(val).strip()
    if not s or s.lower() in {"nan", "none", "nat", "-", "--", "null"}:
        return None
    return s


def _infer_bidang_from_texts(texts: List[str]) -> Tuple[str, str]:
    blob = " ".join(texts).lower()
    if not blob.strip():
        return "Belum Terklasifikasi (Publikasi Belum Terdata)", "LAIN"
    rules = [
        ("KCV", "Komputasi Cerdas dan Visualisasi", [
            "citra", "cnn", "yolo", "vision", "klasifikasi", "nlp", "sentimen",
            "machine learning", "deep learning", "stunting", "biometrik", "svm",
            "random forest", "decision tree", "fuzzy", "neural",
        ]),
        ("KBJ", "Komputasi Berbasis Jaringan & IoT", [
            "iot", "internet of things", "sensor", "esp32", "arduino", "mqtt",
            "keamanan", "firewall", "ddos", "jaringan", "wsn", "wireless",
            "server", "enkripsi", "kriptografi", "load balancer", "mikrotik", "smart",
        ]),
        ("RPL", "Rekayasa Perangkat Lunak & Sistem Informasi", [
            "sistem informasi", "aplikasi", "android", "web", "ui/ux", "basis data",
            "database", "mobile", "pengujian", "e-government", "spbe",
            "perangkat lunak", "uml", "erp", "informasi",
        ]),
        ("DS", "Data Science, Spasial & Pendukung Keputusan", [
            "sig", "gis", "spasial", "clustering", "k-means", "k-medoids", "spk",
            "saw", "topsis", "data mining", "prediksi", "regresi", "big data",
            "analitik", "dataset",
        ]),
    ]
    best_code, best_label, best_score = "LAIN", "Teknik Informatika Umum", 0
    for code, label, kws in rules:
        sc = sum(blob.count(k) for k in kws)
        if sc > best_score:
            best_score = sc
            best_code = code
            best_label = label
    return best_label, best_code


def _resolve_fuzzy_key(raw_key: str, known_keys: List[str]) -> str:
    if not raw_key or not known_keys:
        return raw_key
    if raw_key in known_keys:
        return raw_key
    matches = difflib.get_close_matches(raw_key, known_keys, n=1, cutoff=0.88)
    return matches[0] if matches else raw_key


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

        # 3. Publikasi (sementara dimuat, nanti disaring khusus dosen internal TI UHO setelah dosen.csv dimuat)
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

        # Saring publikasi agar hanya dosen internal (dosen.csv) dan sinkronkan NIP & nama bergelar
        if not self.pub_df.empty and dosen_map:
            self.pub_df = self.pub_df[self.pub_df["nama_key"].isin(dosen_map)].copy().reset_index(drop=True)
            for idx in range(len(self.pub_df)):
                k = self.pub_df.at[idx, "nama_key"]
                if k in dosen_map:
                    self.pub_df.at[idx, "nip"] = dosen_map[k]["nip"]
                    self.pub_df.at[idx, "nama_dosen"] = dosen_map[k]["nama_dosen"]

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
                y_prop = extract_year(tgl_prop)

                sumber_thn = "Belum tercatat"
                tahun_final = None
                if y_lulus:
                    tahun_final, sumber_thn = y_lulus, "Tahun Lulus"
                elif y_uji:
                    tahun_final, sumber_thn = y_uji, "Tahun Ujian"
                elif y_skrip:
                    tahun_final, sumber_thn = y_skrip, "Tahun Skripsi"
                elif y_prop:
                    tahun_final, sumber_thn = y_prop, "Tahun Proposal"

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
                            "nama_dosen": vp.get("nama_dosen", p_name),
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
        if not self.pub_df.empty and not self.dosen_df.empty:
            internal_df = self.dosen_df[self.dosen_df["is_internal"] == True]
            internal_map = {
                r["nama_key"]: (r.get("nip"), r.get("nama_dosen"))
                for _, r in internal_df.iterrows()
            }
            if internal_map:
                self.pub_df = self.pub_df[self.pub_df["nama_key"].isin(internal_map)].copy().reset_index(drop=True)
                for i in range(len(self.pub_df)):
                    k = self.pub_df.at[i, "nama_key"]
                    self.pub_df.at[i, "nip"] = internal_map[k][0]
                    self.pub_df.at[i, "nama_dosen"] = internal_map[k][1]

        if not self.roadmap_df.empty:
            tema_texts = []
            for _, r in self.roadmap_df.iterrows():
                parts = [
                    str(r.get("tema_prioritas") or ""),
                    str(r.get("deskripsi_tema") or ""),
                    str(r.get("kata_kunci") or ""),
                ]
                tema_texts.append(" ".join(p for p in parts if p))
            self.roadmap_vectorizer = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, min_df=1)
            self.roadmap_tfidf_matrix = self.roadmap_vectorizer.fit_transform(tema_texts)

            if not self.ta_df.empty:
                ta_texts = [
                    f"{r['judul_asli']} {r.get('objek_terdeteksi') or ''} {r.get('metode_terdeteksi') or ''}"
                    for _, r in self.ta_df.iterrows()
                ]
                X_ta = self.roadmap_vectorizer.transform(ta_texts)
                sim_ta = cosine_similarity(X_ta, self.roadmap_tfidf_matrix)
                self.roadmap_sim_ta = sim_ta
                best_idx = sim_ta.argmax(axis=1)
                best_sc = sim_ta.max(axis=1)
                id_list = self.roadmap_df["id_tema"].tolist()
                no_list = self.roadmap_df["nomor_urut"].tolist()
                kk_list = self.roadmap_df["kode_kk"].tolist()
                tema_list = self.roadmap_df["tema_prioritas"].tolist()

                for i in range(len(self.ta_df)):
                    bi = int(best_idx[i])
                    sc = float(best_sc[i])
                    if not self.ta_df.at[i, "id_tema_roadmap"]:
                        self.ta_df.at[i, "id_tema_roadmap"] = id_list[bi]
                    self.ta_df.at[i, "nomor_roadmap"] = int(no_list[bi])
                    self.ta_df.at[i, "skor_roadmap"] = round(sc, 4)
                    self.ta_df.at[i, "is_selaras_roadmap"] = sc >= DEFAULT_AMBANG_ROADMAP
                    self.ta_df.at[i, "kode_kk"] = kk_list[bi]
                    self.ta_df.at[i, "kode_topik"] = id_list[bi]
                    self.ta_df.at[i, "nama_topik"] = f"{id_list[bi]}: {tema_list[bi]}"

            if not self.pub_df.empty:
                pub_texts = [
                    f"{r['judul']} {r.get('kata_kunci') or ''} {(r.get('abstrak') or '')[:500]}"
                    for _, r in self.pub_df.iterrows()
                ]
                X_pub = self.roadmap_vectorizer.transform(pub_texts)
                sim_pub = cosine_similarity(X_pub, self.roadmap_tfidf_matrix)
                self.roadmap_sim_pub = sim_pub
                best_idx = sim_pub.argmax(axis=1)
                best_sc = sim_pub.max(axis=1)
                id_list = self.roadmap_df["id_tema"].tolist()
                for i in range(len(self.pub_df)):
                    bi = int(best_idx[i])
                    sc = float(best_sc[i])
                    if sc >= (DEFAULT_AMBANG_ROADMAP * 0.7):
                        self.pub_df.at[i, "id_tema_roadmap"] = id_list[bi]
                    self.pub_df.at[i, "skor_roadmap"] = round(sc, 4)

        if not self.dosen_df.empty:
            pub_count = Counter(self.pub_df["nama_key"]) if not self.pub_df.empty else Counter()
            pub_texts_by_key = defaultdict(list)
            if not self.pub_df.empty:
                for _, r in self.pub_df.iterrows():
                    pub_texts_by_key[r["nama_key"]].append(f"{r['judul']} {r.get('kata_kunci') or ''}")

            teach_texts_by_key = defaultdict(list)
            if not self.teach_df.empty:
                for _, r in self.teach_df.iterrows():
                    teach_texts_by_key[r["nama_key"]].append(str(r.get("nama_mk") or ""))

            examiner_cnt = Counter()
            examiner_years = defaultdict(list)
            if not self.penguji_df.empty:
                for _, r in self.penguji_df.iterrows():
                    k = r["nama_key"]
                    examiner_cnt[k] += 1
                    y = r.get("tahun_lulus") if pd.notna(r.get("tahun_lulus")) else r.get("tahun_ujian")
                    if pd.notna(y) and y is not None:
                        try:
                            yi = int(float(y))
                            if 1995 <= yi <= 2035:
                                examiner_years[k].append(yi)
                        except Exception:
                            pass

            mentor_cnt = Counter()
            ta_texts_by_key = defaultdict(list)
            known_keys = list(self.dosen_df["nama_key"].tolist())
            if not self.ta_df.empty:
                for _, r in self.ta_df.iterrows():
                    j_ta = str(r.get("judul_asli") or "")
                    for p in [r.get("pembimbing_1"), r.get("pembimbing_2")]:
                        if p:
                            rk = _resolve_fuzzy_key(normalize_lecturer_key(p), known_keys)
                            mentor_cnt[rk] += 1
                            if j_ta:
                                ta_texts_by_key[rk].append(j_ta)
                    for p in [r.get("penguji_1"), r.get("penguji_2"), r.get("penguji_3")]:
                        if p:
                            rk = _resolve_fuzzy_key(normalize_lecturer_key(p), known_keys)
                            if j_ta:
                                ta_texts_by_key[rk].append(j_ta)

            for i in range(len(self.dosen_df)):
                k = self.dosen_df.at[i, "nama_key"]
                self.dosen_df.at[i, "jumlah_publikasi"] = int(pub_count.get(k, 0))
                fc = int(examiner_cnt.get(k, 0))
                self.dosen_df.at[i, "frekuensi_menguji"] = fc
                self.dosen_df.at[i, "is_penguji"] = fc > 0
                self.dosen_df.at[i, "frekuensi_membimbing"] = int(mentor_cnt.get(k, 0))
                yrs = examiner_years.get(k, [])
                if yrs:
                    self.dosen_df.at[i, "tahun_menguji_min"] = int(min(yrs))
                    self.dosen_df.at[i, "tahun_menguji_max"] = int(max(yrs))
                if not self.dosen_df.at[i, "bidang_keilmuan"]:
                    src_texts = pub_texts_by_key[k] + teach_texts_by_key[k]
                    if not src_texts:
                        src_texts = ta_texts_by_key[k]
                    bid, kk = _infer_bidang_from_texts(src_texts)
                    self.dosen_df.at[i, "bidang_keilmuan"] = bid
                    if not self.dosen_df.at[i, "kode_kk"] or self.dosen_df.at[i, "kode_kk"] == "EXT":
                        self.dosen_df.at[i, "kode_kk"] = kk if self.dosen_df.at[i, "is_internal"] else "EXT"
                    if not self.dosen_df.at[i, "kelompok_keahlian"]:
                        self.dosen_df.at[i, "kelompok_keahlian"] = bid

            if not self.ta_df.empty and not self.pub_df.empty:
                dosen_themes = defaultdict(set)
                for _, r in self.pub_df.iterrows():
                    if r.get("id_tema_roadmap"):
                        dosen_themes[r["nama_key"]].add(r["id_tema_roadmap"])
                for i in range(len(self.ta_df)):
                    t_id = self.ta_df.at[i, "id_tema_roadmap"]
                    matched = False
                    for p in [self.ta_df.at[i, "pembimbing_1"], self.ta_df.at[i, "pembimbing_2"]]:
                        if p:
                            rk = _resolve_fuzzy_key(normalize_lecturer_key(p), known_keys)
                            if t_id in dosen_themes.get(rk, set()):
                                matched = True
                                break
                    self.ta_df.at[i, "is_selaras_pembimbing"] = matched

        if not self.roadmap_df.empty and (self.peluang_df.empty or "dosen_selaras" not in self.peluang_df.columns):
            peluang_rows = []
            dosen_nip_map = {}
            dosen_name_map = {}
            if not self.dosen_df.empty:
                for _, d in self.dosen_df.iterrows():
                    if d.get("is_internal"):
                        dosen_nip_map[d["nama_key"]] = d["nip"]
                        dosen_name_map[d["nama_key"]] = d["nama_dosen"]
            internal_keys_list = list(dosen_name_map.keys())

            for _, rm in self.roadmap_df.iterrows():
                id_tema = rm["id_tema"]
                if not self.ta_df.empty:
                    ta_all_tema = self.ta_df[self.ta_df["id_tema_roadmap"] == id_tema]
                    ta_match = ta_all_tema[ta_all_tema["is_selaras_roadmap"] == True]
                else:
                    ta_all_tema = pd.DataFrame()
                    ta_match = pd.DataFrame()
                pub_match = self.pub_df[self.pub_df["id_tema_roadmap"] == id_tema] if not self.pub_df.empty else pd.DataFrame()

                pub_counts = Counter(pub_match["nama_key"]) if not pub_match.empty else Counter()
                ta_dosen_counts = Counter()
                if not ta_all_tema.empty and internal_keys_list:
                    for _, tr_row in ta_all_tema.iterrows():
                        seen_in_ta = set()
                        for col in ["pembimbing_1", "pembimbing_2", "penguji_1", "penguji_2", "penguji_3"]:
                            p_val = tr_row.get(col)
                            if p_val:
                                rk = _resolve_fuzzy_key(normalize_lecturer_key(p_val), internal_keys_list)
                                if rk in dosen_name_map and rk not in seen_in_ta:
                                    seen_in_ta.add(rk)
                                    ta_dosen_counts[rk] += 1

                all_dk = set(k for k in pub_counts if k in dosen_name_map) | set(ta_dosen_counts.keys())
                ranked_dk = sorted(
                    all_dk,
                    key=lambda dk: (pub_counts[dk] * 2 + ta_dosen_counts[dk], pub_counts[dk], ta_dosen_counts[dk]),
                    reverse=True,
                )[:6]

                dosen_selaras = [
                    {
                        "nama_key": dk,
                        "nip": _clean_str(dosen_nip_map.get(dk)),
                        "nama_dosen": dosen_name_map.get(dk, dk.title()),
                        "jumlah_publikasi": int(pub_counts.get(dk, 0)),
                        "jumlah_ta_terkait": int(ta_dosen_counts.get(dk, 0)),
                    }
                    for dk in ranked_dk
                ]

                n_ta = len(ta_match)
                n_pub = len(pub_match)
                if n_ta == 0 and n_pub > 0:
                    status = "Belum terambil - Prioritas tinggi"
                    skor = round(float(100 + n_pub * 5), 1)
                elif n_ta == 0 and n_pub == 0:
                    status = "Belum pernah disentuh"
                    skor = 80.0
                elif n_ta <= 2:
                    status = "Minim TA - Peluang terbuka"
                    skor = round(float(max(40, 75 - n_ta * 10 + n_pub * 3)), 1)
                else:
                    status = "Sudah ada TA"
                    skor = round(float(max(10, 40 - n_ta * 2 + n_pub)), 1)

                peluang_rows.append({
                    "nomor_urut": int(rm["nomor_urut"]),
                    "id_tema": id_tema,
                    "kelompok_keahlian": rm["kelompok_keahlian"],
                    "kode_kk": rm["kode_kk"],
                    "tema_prioritas": rm["tema_prioritas"],
                    "deskripsi_tema": rm.get("deskripsi_tema") or "",
                    "kata_kunci": rm.get("kata_kunci") or "",
                    "jumlah_ta": n_ta,
                    "jumlah_publikasi": n_pub,
                    "status_peluang": status,
                    "skor_peluang": skor,
                    "dosen_selaras": dosen_selaras,
                })
            self.peluang_df = pd.DataFrame(peluang_rows)

    def get_dashboard_summary(self, kk: str = "ALL") -> Dict[str, Any]:
        kk_norm = (kk or "ALL").upper()
        ta_sub = self.ta_df.copy()
        if kk_norm != "ALL" and not ta_sub.empty and "kode_kk" in ta_sub.columns:
            ta_sub = ta_sub[ta_sub["kode_kk"] == kk_norm]

        tahun_dist = Counter()
        angkatan_dist = Counter()
        if not ta_sub.empty:
            for _, r in ta_sub.iterrows():
                if pd.notna(r.get("tahun_lulus")):
                    tahun_dist[int(r["tahun_lulus"])] += 1
                if pd.notna(r.get("tahun_angkatan")):
                    angkatan_dist[int(r["tahun_angkatan"])] += 1

        topics = []
        topik_naik = 0
        topik_jenuh = 0
        if not self.roadmap_df.empty:
            rm_sub = self.roadmap_df
            if kk_norm != "ALL":
                rm_sub = rm_sub[rm_sub["kode_kk"] == kk_norm]

            kode_counts = Counter()
            lama_counts = Counter()
            baru_counts = Counter()
            kw_by_tema = defaultdict(Counter)
            total_lama = 0
            total_baru = 0
            stop_kw = {
                "sistem", "informasi", "aplikasi", "berbasis", "menggunakan", "metode",
                "algoritma", "analisis", "perancangan", "penerapan", "implementasi",
                "pengembangan", "rancang", "bangun", "untuk", "pada", "dalam", "dengan",
                "dan", "yang", "dari", "kota", "kendari", "sulawesi", "tenggara", "studi",
                "kasus", "web", "website", "mobile", "android", "deteksi", "prediksi",
                "klasifikasi", "monitoring", "pengolahan", "data",
            }
            if not ta_sub.empty:
                for _, tr_row in ta_sub.iterrows():
                    kd_ta = str(tr_row.get("id_tema_roadmap") or "").strip().upper()
                    if not kd_ta:
                        continue
                    kode_counts[kd_ta] += 1
                    for tok in clean_text(tr_row.get("judul_asli") or "").split():
                        if len(tok) >= 3 and not tok.isdigit() and tok not in stop_kw:
                            kw_by_tema[kd_ta][tok] += 1
                    thn = tr_row.get("tahun_lulus")
                    angk = tr_row.get("tahun_angkatan")
                    is_baru = None
                    if pd.notna(thn):
                        is_baru = int(thn) >= 2025
                    elif pd.notna(angk):
                        is_baru = int(angk) >= 2021
                    if is_baru is True:
                        baru_counts[kd_ta] += 1
                        total_baru += 1
                    elif is_baru is False:
                        lama_counts[kd_ta] += 1
                        total_lama += 1

            for _, r in rm_sub.iterrows():
                kode = str(r.get("id_tema") or "").strip().upper()
                tema_nm = _clean_str(r.get("tema_prioritas")) or kode
                cnt = int(kode_counts.get(kode, 0))
                p_lama = round((lama_counts[kode] / total_lama) * 100, 1) if total_lama > 0 else 0.0
                p_baru = round((baru_counts[kode] / total_baru) * 100, 1) if total_baru > 0 else 0.0
                selisih = round(p_baru - p_lama, 1)
                pval = None
                if total_lama > 0 and total_baru > 0 and (lama_counts[kode] + baru_counts[kode]) > 0:
                    p_pool = (lama_counts[kode] + baru_counts[kode]) / (total_lama + total_baru)
                    se = math.sqrt(max(1e-12, p_pool * (1.0 - p_pool) * (1.0 / total_lama + 1.0 / total_baru)))
                    z = ((baru_counts[kode] / total_baru) - (lama_counts[kode] / total_lama)) / se
                    pval = round(math.erfc(abs(z) / math.sqrt(2.0)), 3)
                if pval is not None and pval < 0.05:
                    st = "Naik" if selisih > 0 else ("Turun" if selisih < 0 else "Stabil")
                else:
                    st = "Stabil"

                if any(w in st.lower() for w in ["naik", "tumbuh", "baru", "berkembang"]):
                    topik_naik += 1
                elif any(w in st.lower() for w in ["jenuh", "turun"]):
                    topik_jenuh += 1

                top_kws = [w for w, _ in kw_by_tema[kode].most_common(6)]
                kw_str = ", ".join(top_kws) if top_kws else (_clean_str(r.get("kata_kunci")) or "-")

                topics.append({
                    "cluster_id": int(r["nomor_urut"]) if pd.notna(r.get("nomor_urut")) else len(topics) + 1,
                    "kode_topik": kode,
                    "nama_topik": tema_nm,
                    "kata_kunci": kw_str,
                    "jumlah_ta": cnt,
                    "proporsi_lama": p_lama,
                    "proporsi_baru": p_baru,
                    "selisih_poin": selisih,
                    "p_value": pval,
                    "status_tren": st,
                    "catatan": _clean_str(r.get("kelompok_keahlian")) or "",
                })
        elif not ta_sub.empty and "nama_topik" in ta_sub.columns:
            grp = ta_sub.groupby(ta_sub["nama_topik"].fillna("Lainnya")).size().sort_values(ascending=False)
            for idx, (nm, cnt) in enumerate(grp.items()):
                topics.append({
                    "cluster_id": idx,
                    "kode_topik": f"T{idx+1}",
                    "nama_topik": str(nm),
                    "kata_kunci": "-",
                    "jumlah_ta": int(cnt),
                    "proporsi_lama": 0.0,
                    "proporsi_baru": 0.0,
                    "selisih_poin": 0.0,
                    "p_value": None,
                    "status_tren": "Aktif" if cnt >= 10 else "Berkembang",
                    "catatan": "",
                })
            topik_naik = max(1, len(topics) // 3)

        # Urutkan topik sesuai nomor urut roadmap (cluster_id)
        topics.sort(key=lambda item: int(item.get("cluster_id") or 999))

        peluang_list = self.peluang_df.to_dict(orient="records") if not self.peluang_df.empty else []
        peluang_kosong_list = [
            {
                "id_tema": p.get("id_tema"),
                "kode_kk": p.get("kode_kk"),
                "tema_prioritas": p.get("tema_prioritas"),
                "jumlah_publikasi": int(p.get("jumlah_publikasi") or 0),
                "status_peluang": p.get("status_peluang"),
            }
            for p in peluang_list
            if p.get("jumlah_ta", 0) == 0
        ]
        n_peluang_kosong = len(peluang_kosong_list)

        # Daftar TA yang sementara dibuat / belum lulus (status bukan Selesai / Wisuda / Lulus / Ditolak)
        ta_belum_lulus_list = []
        if not ta_sub.empty:
            for _, r in ta_sub.iterrows():
                st_raw = _clean_str(r.get("status_ta")) or ""
                st_low = st_raw.lower()
                if st_low and st_low not in {"selesai", "wisuda", "wisuda/ta", "lulus", "ditolak"}:
                    ta_belum_lulus_list.append({
                        "id_ta": r.get("id_ta"),
                        "nim": _clean_str(r.get("nim")),
                        "nama_mahasiswa": _clean_str(r.get("nama_mahasiswa")),
                        "judul": r.get("judul_asli"),
                        "status_ta": st_raw,
                        "pembimbing": _clean_str(r.get("pembimbing_raw")),
                        "tahun_angkatan": int(r["tahun_angkatan"]) if pd.notna(r.get("tahun_angkatan")) else None,
                    })

        topik_jenuh_list = [
            t for t in topics
            if any(w in str(t.get("status_tren") or "").lower() for w in ["jenuh", "turun"])
        ]

        total_dosen_terdata = int(self.dosen_df["nip"].notna().sum()) if not self.dosen_df.empty else 0
        total_penguji = int(self.dosen_df["is_penguji"].sum()) if not self.dosen_df.empty else 0
        total_pub = len(self.pub_df)

        trend_series = []
        years_sorted = sorted(tahun_dist.keys())
        for yr in years_sorted:
            item = {"tahun": str(yr), "total": int(tahun_dist[yr])}
            if not ta_sub.empty and "kode_kk" in ta_sub.columns and not self.roadmap_df.empty:
                sub_y = ta_sub[ta_sub["tahun_lulus"] == yr]
                for code in sorted(self.roadmap_df["kode_kk"].unique()):
                    item[code] = int((sub_y["kode_kk"] == code).sum())
            trend_series.append(item)
        n_kosong_thn = max(0, len(ta_sub) - sum(tahun_dist.values())) if not ta_sub.empty else 0
        if n_kosong_thn > 0:
            trend_series.append({"tahun": "Belum Tercatat / Proses", "total": int(n_kosong_thn)})

        angkatan_series = [{"angkatan": str(yr), "jumlah": int(cnt)} for yr, cnt in sorted(angkatan_dist.items())]

        scatter_points = []
        if not ta_sub.empty:
            for _, r in ta_sub.iterrows():
                if pd.notna(r.get("x2d")) and pd.notna(r.get("y2d")):
                    scatter_points.append({
                        "id_ta": r["id_ta"],
                        "judul": r["judul_asli"][:110],
                        "nim": r.get("nim"),
                        "tahun_angkatan": int(r["tahun_angkatan"]) if pd.notna(r.get("tahun_angkatan")) else None,
                        "tahun_lulus": int(r["tahun_lulus"]) if pd.notna(r.get("tahun_lulus")) else None,
                        "topik": r.get("nama_topik") or f"Cluster {r.get('cluster_id')}",
                        "kode_kk": r.get("kode_kk") or "LAIN",
                        "x": round(float(r["x2d"]), 3),
                        "y": round(float(r["y2d"]), 3),
                    })

        kk_options = [{"kode": "ALL", "nama": "Semua Kelompok Keahlian"}]
        if not self.pub_df.empty and not self.dosen_df.empty:
            internal_df = self.dosen_df[self.dosen_df["is_internal"] == True]
            internal_map = {
                r["nama_key"]: (r.get("nip"), r.get("nama_dosen"))
                for _, r in internal_df.iterrows()
            }
            if internal_map:
                self.pub_df = self.pub_df[self.pub_df["nama_key"].isin(internal_map)].copy().reset_index(drop=True)
                for i in range(len(self.pub_df)):
                    k = self.pub_df.at[i, "nama_key"]
                    self.pub_df.at[i, "nip"] = internal_map[k][0]
                    self.pub_df.at[i, "nama_dosen"] = internal_map[k][1]

        if not self.roadmap_df.empty:
            for kk_code, grp in self.roadmap_df.groupby("kode_kk"):
                kk_options.append({"kode": kk_code, "nama": str(grp["kelompok_keahlian"].iloc[0])})

        n_selaras = int(ta_sub["is_selaras_roadmap"].sum()) if not ta_sub.empty else 0
        pct_selaras = round((n_selaras / len(ta_sub)) * 100, 1) if len(ta_sub) > 0 else 0.0

        return {
            "kpi": {
                "total_ta": len(ta_sub),
                "ta_belum_lulus": len(ta_belum_lulus_list),
                "topik_naik": topik_naik,
                "topik_jenuh": topik_jenuh,
                "peluang_riset": n_peluang_kosong,
                "total_tema_roadmap": len(self.roadmap_df),
                "persen_selaras_roadmap": pct_selaras,
                "total_dosen_nip": total_dosen_terdata,
                "total_penguji": total_penguji,
                "total_publikasi": total_pub,
            },
            "meta": {
                "db_mode": self.db_mode,
                "model_utama": "TF-IDF Judul Utuh + Sentence-BERT Multilingual",
                "sbert_model_name": MODEL_SBERT_NAME,
                "ambang_utama": DEFAULT_AMBANG_UTAMA,
                "ambang_domain": DEFAULT_AMBANG_DOMAIN,
                "ambang_roadmap": DEFAULT_AMBANG_ROADMAP,
                "kk_options": kk_options,
                "jumlah_ta_tahun_terbaca": sum(tahun_dist.values()),
                "jumlah_ta_tahun_kosong": max(0, len(ta_sub) - sum(tahun_dist.values())),
            },
            "trend_series": trend_series,
            "angkatan_series": angkatan_series,
            "topics": topics,
            "ta_belum_lulus_list": ta_belum_lulus_list,
            "topik_jenuh_list": topik_jenuh_list,
            "peluang_list": peluang_kosong_list,
            "scatter_points": scatter_points[:400],
            "evaluasi_model": self.evaluasi_df.to_dict(orient="records") if not self.evaluasi_df.empty else [],
        }

    def get_roadmap_alignment(self) -> Dict[str, Any]:
        if self.roadmap_df.empty:
            return {"summary": {}, "per_kk": [], "themes": [], "unclaimed_themes": []}

        themes = self.peluang_df.to_dict(orient="records") if not self.peluang_df.empty else []
        unclaimed = [t for t in themes if t.get("jumlah_ta", 0) == 0]

        per_kk = []
        for kk_code, grp in self.roadmap_df.groupby("kode_kk", sort=False):
            kk_nama = str(grp["kelompok_keahlian"].iloc[0])
            ta_kk = self.ta_df[self.ta_df["kode_kk"] == kk_code] if not self.ta_df.empty else pd.DataFrame()
            n_ta_kk = len(ta_kk)
            n_sel_rm = int(ta_kk["is_selaras_roadmap"].sum()) if n_ta_kk > 0 else 0
            n_sel_pb = int(ta_kk["is_selaras_pembimbing"].sum()) if n_ta_kk > 0 else 0
            tema_kk = [t for t in themes if t["kode_kk"] == kk_code]
            per_kk.append({
                "kode_kk": kk_code,
                "kelompok_keahlian": kk_nama,
                "jumlah_tema": len(tema_kk),
                "tema_terambil": sum(1 for t in tema_kk if t.get("jumlah_ta", 0) > 0),
                "tema_belum_terambil": sum(1 for t in tema_kk if t.get("jumlah_ta", 0) == 0),
                "total_ta": n_ta_kk,
                "selaras_roadmap_persen": round((n_sel_rm / n_ta_kk) * 100, 1) if n_ta_kk > 0 else 0.0,
                "selaras_pembimbing_persen": round((n_sel_pb / n_ta_kk) * 100, 1) if n_ta_kk > 0 else 0.0,
                "total_publikasi": sum(t.get("jumlah_publikasi", 0) for t in tema_kk),
            })

        total_ta = len(self.ta_df)
        total_sel_rm = int(self.ta_df["is_selaras_roadmap"].sum()) if total_ta > 0 else 0
        total_sel_pb = int(self.ta_df["is_selaras_pembimbing"].sum()) if total_ta > 0 else 0

        return {
            "summary": {
                "total_ta": total_ta,
                "total_tema": len(themes),
                "tema_terambil": len(themes) - len(unclaimed),
                "tema_belum_terambil": len(unclaimed),
                "persen_selaras_roadmap": round((total_sel_rm / total_ta) * 100, 1) if total_ta > 0 else 0.0,
                "persen_selaras_pembimbing": round((total_sel_pb / total_ta) * 100, 1) if total_ta > 0 else 0.0,
                "ambang_roadmap": DEFAULT_AMBANG_ROADMAP,
                "periode_roadmap": str(self.roadmap_df["periode_roadmap"].iloc[0]) if len(self.roadmap_df) > 0 else "-",
            },
            "per_kk": per_kk,
            "themes": themes,
            "unclaimed_themes": unclaimed,
        }

    def get_lecturers(self, search: str = "", filter_mode: str = "all", sort_by: str = "menguji") -> Dict[str, Any]:
        if self.dosen_df.empty:
            return {"summary": {}, "items": []}

        df = self.dosen_df.copy()
        f = (filter_mode or "all").lower()
        if f == "internal":
            df = df[df["is_internal"] == True]
        elif f == "penguji":
            df = df[df["is_penguji"] == True]
        elif f == "eksternal":
            df = df[(df["is_penguji"] == True) & (df["is_internal"] == False)]
        elif f == "no_pub":
            df = df[df["jumlah_publikasi"] == 0]
        elif f == "no_nip":
            df = df[df["nip"].isna()]

        if search:
            q = search.strip().lower()
            df = df[
                df["nama_dosen"].astype(str).str.lower().str.contains(q, regex=False, na=False)
                | df["nip"].fillna("").astype(str).str.contains(q, regex=False, na=False)
                | df["bidang_keilmuan"].fillna("").astype(str).str.lower().str.contains(q, regex=False, na=False)
            ]

        sb = (sort_by or "menguji").lower()
        if sb == "publikasi":
            df = df.sort_values(
                by=["jumlah_publikasi", "frekuensi_menguji", "is_internal", "nama_dosen"],
                ascending=[False, False, False, True],
            )
        elif sb == "sinta_3yr":
            df["_s3yr_num"] = pd.to_numeric(df.get("sinta_score_3yr"), errors="coerce")
            df = df.sort_values(
                by=["_s3yr_num", "frekuensi_menguji", "jumlah_publikasi", "nama_dosen"],
                ascending=[False, False, False, True],
                na_position="last",
            ).drop(columns=["_s3yr_num"])
        else:
            df = df.sort_values(
                by=["frekuensi_menguji", "jumlah_publikasi", "is_internal", "nama_dosen"],
                ascending=[False, False, False, True],
            )

        items = []
        for _, r in df.iterrows():
            y_min = int(r["tahun_menguji_min"]) if pd.notna(r.get("tahun_menguji_min")) else None
            y_max = int(r["tahun_menguji_max"]) if pd.notna(r.get("tahun_menguji_max")) else None
            rentang = f"{y_min}-{y_max}" if (y_min and y_max and y_min != y_max) else (str(y_min) if y_min else "Belum tercatat")
            s_id = _clean_str(r.get("sinta_id"))
            raw_3yr = r.get("sinta_score_3yr")
            try:
                s_3yr = int(float(raw_3yr)) if raw_3yr is not None and pd.notna(raw_3yr) and str(raw_3yr).strip() else None
            except Exception:
                s_3yr = None
            scholar_u = sanitize_profile_url(r.get("google_scholar_url"), "scholar") or build_scholar_search_url(r["nama_dosen"])
            sinta_u = sanitize_profile_url(r.get("sinta_url"), "sinta") or build_sinta_search_url(r["nama_dosen"], s_id)
            items.append({
                "nip": _clean_str(r.get("nip")),
                "nama_key": r["nama_key"],
                "nama_dosen": r["nama_dosen"],
                "status_aktif": r.get("status_aktif") or "aktif",
                "asal_prodi": r.get("asal_prodi") or "-",
                "bidang_keilmuan": r.get("bidang_keilmuan") or "-",
                "kelompok_keahlian": r.get("kelompok_keahlian") or "-",
                "kode_kk": r.get("kode_kk") or "LAIN",
                "is_internal": bool(r.get("is_internal")),
                "is_penguji": bool(r.get("is_penguji")),
                "frekuensi_menguji": int(r.get("frekuensi_menguji") or 0),
                "frekuensi_membimbing": int(r.get("frekuensi_membimbing") or 0),
                "rentang_tahun_menguji": rentang,
                "jumlah_publikasi": int(r.get("jumlah_publikasi") or 0),
                "sinta_id": s_id,
                "sinta_score_3yr": s_3yr,
                "google_scholar_url": scholar_u,
                "sinta_url": sinta_u,
                "catatan_verifikasi": _clean_str(r.get("catatan_verifikasi")),
            })

        return {
            "summary": {
                "total_semua_entri": len(self.dosen_df),
                "total_dosen_nip": int(self.dosen_df["nip"].notna().sum()),
                "total_penguji_unik": int(self.dosen_df["is_penguji"].sum()),
                "penguji_internal": int(((self.dosen_df["is_penguji"] == True) & (self.dosen_df["is_internal"] == True)).sum()),
                "penguji_eksternal": int(((self.dosen_df["is_penguji"] == True) & (self.dosen_df["is_internal"] == False)).sum()),
                "penguji_belum_ada_publikasi": int(((self.dosen_df["is_penguji"] == True) & (self.dosen_df["jumlah_publikasi"] == 0)).sum()),
                "penguji_belum_ada_nip": int(((self.dosen_df["is_penguji"] == True) & (self.dosen_df["nip"].isna())).sum()),
                "total_publikasi": len(self.pub_df),
                "target_audit_penguji": 41,
            },
            "items": items,
        }

    def get_lecturer_detail(self, nama_key_or_nip: str) -> Optional[Dict[str, Any]]:
        if self.dosen_df.empty:
            return None
        q = nama_key_or_nip.strip().lower()
        row_df = self.dosen_df[
            (self.dosen_df["nip"].fillna("").str.lower() == q)
            | (self.dosen_df["nama_key"].str.lower() == q)
        ]
        if row_df.empty:
            return None
        r = row_df.iloc[0]
        key = r["nama_key"]

        pubs = self.pub_df[self.pub_df["nama_key"] == key].sort_values("tahun", ascending=False).to_dict(orient="records") if not self.pub_df.empty else []
        exams = self.penguji_df[self.penguji_df["nama_key"] == key].to_dict(orient="records") if not self.penguji_df.empty else []
        teaches = self.teach_df[self.teach_df["nama_key"] == key].to_dict(orient="records") if not self.teach_df.empty else []

        tema_counts = Counter(p.get("id_tema_roadmap") for p in pubs if p.get("id_tema_roadmap"))
        roadmap_map = {x["id_tema"]: x for x in self.roadmap_df.to_dict(orient="records")} if not self.roadmap_df.empty else {}
        aligned_themes = [
            {
                "id_tema": tid,
                "nomor_urut": roadmap_map.get(tid, {}).get("nomor_urut"),
                "tema_prioritas": roadmap_map.get(tid, {}).get("tema_prioritas", tid),
                "jumlah_publikasi": cnt,
            }
            for tid, cnt in tema_counts.most_common()
        ]

        def _sanitize(lst):
            return [{k: (None if isinstance(v, float) and pd.isna(v) else v) for k, v in d.items()} for d in lst]

        return {
            "profil": {
                "nip": _clean_str(r.get("nip")),
                "nama_key": key,
                "nama_dosen": r["nama_dosen"],
                "asal_prodi": r.get("asal_prodi"),
                "bidang_keilmuan": r.get("bidang_keilmuan"),
                "kelompok_keahlian": r.get("kelompok_keahlian"),
                "kode_kk": r.get("kode_kk"),
                "is_internal": bool(r.get("is_internal")),
                "frekuensi_menguji": int(r.get("frekuensi_menguji") or 0),
                "frekuensi_membimbing": int(r.get("frekuensi_membimbing") or 0),
                "jumlah_publikasi": len(pubs),
                "sinta_id": _clean_str(r.get("sinta_id")),
                "google_scholar_url": sanitize_profile_url(r.get("google_scholar_url"), "scholar") or build_scholar_search_url(r["nama_dosen"]),
                "sinta_url": sanitize_profile_url(r.get("sinta_url"), "sinta") or build_sinta_search_url(r["nama_dosen"], _clean_str(r.get("sinta_id"))),
                "catatan_verifikasi": _clean_str(r.get("catatan_verifikasi")),
            },
            "tema_roadmap_selaras": aligned_themes,
            "publikasi": _sanitize(pubs),
            "riwayat_menguji": _sanitize(exams[:100]),
            "riwayat_mengajar": _sanitize(teaches),
        }

    def explore(self, dataset: str = "ta", q: str = "", kk: str = "ALL", tahun: str = "ALL", angkatan: str = "ALL", sort_by: str = "default", page: int = 1, page_size: int = 25) -> Dict[str, Any]:
        ds = (dataset or "ta").lower()
        q_low = (q or "").strip().lower()

        if ds == "publikasi":
            df = self.pub_df.copy()
            if q_low and not df.empty:
                df = df[
                    df["judul"].astype(str).str.lower().str.contains(q_low, regex=False, na=False)
                    | df["nama_dosen"].astype(str).str.lower().str.contains(q_low, regex=False, na=False)
                    | df["nip"].fillna("").astype(str).str.contains(q_low, regex=False, na=False)
                    | df["jurnal"].fillna("").astype(str).str.lower().str.contains(q_low, regex=False, na=False)
                ]
            if tahun != "ALL" and not df.empty:
                df = df[df["tahun"].apply(lambda x: str(int(x)) if pd.notna(x) else "") == str(tahun)]
            total = len(df)
            start = (page - 1) * page_size
            slice_df = df.iloc[start:start + page_size].copy()
            rows = slice_df.where(pd.notna(slice_df), None).to_dict(orient="records")
            return {"dataset": "publikasi", "total": total, "page": page, "page_size": page_size, "items": rows}

        if ds == "roadmap":
            df = self.peluang_df.copy() if not self.peluang_df.empty else self.roadmap_df.copy()
            if kk != "ALL" and not df.empty:
                df = df[df["kode_kk"] == kk.upper()]
            if q_low and not df.empty:
                df = df[
                    df["tema_prioritas"].astype(str).str.lower().str.contains(q_low, regex=False, na=False)
                    | df["id_tema"].astype(str).str.lower().str.contains(q_low, regex=False, na=False)
                    | df["kata_kunci"].fillna("").astype(str).str.lower().str.contains(q_low, regex=False, na=False)
                ]
            total = len(df)
            rows = df.where(pd.notna(df), None).to_dict(orient="records")
            return {"dataset": "roadmap", "total": total, "page": 1, "page_size": total or 20, "items": rows}

        df = self.ta_df.copy()
        if kk != "ALL" and not df.empty:
            df = df[df["kode_kk"] == kk.upper()]
        if tahun != "ALL" and not df.empty:
            df = df[df["tahun_lulus"].apply(lambda x: str(int(x)) if pd.notna(x) else "") == str(tahun)]
        if angkatan != "ALL" and not df.empty:
            df = df[df["tahun_angkatan"].apply(lambda x: str(int(x)) if pd.notna(x) else "") == str(angkatan)]
        if q_low and not df.empty:
            df = df[
                df["judul_asli"].astype(str).str.lower().str.contains(q_low, regex=False, na=False)
                | df["nim"].fillna("").astype(str).str.lower().str.contains(q_low, regex=False, na=False)
                | df["nama_mahasiswa"].fillna("").astype(str).str.lower().str.contains(q_low, regex=False, na=False)
                | df["pembimbing_raw"].fillna("").astype(str).str.lower().str.contains(q_low, regex=False, na=False)
                | df["penguji_raw"].fillna("").astype(str).str.lower().str.contains(q_low, regex=False, na=False)
                | df["id_tema_roadmap"].fillna("").astype(str).str.lower().str.contains(q_low, regex=False, na=False)
            ]

        sb = (sort_by or "default").lower()
        if not df.empty and sb != "default":
            if sb == "tahun_ujian_desc":
                df = df.sort_values(by=["tahun_lulus", "id_ta"], ascending=[False, True], na_position="last")
            elif sb == "tahun_ujian_asc":
                df = df.sort_values(by=["tahun_lulus", "id_ta"], ascending=[True, True], na_position="last")
            elif sb == "roadmap_asc":
                df = df.sort_values(by=["nomor_roadmap", "id_tema_roadmap", "id_ta"], ascending=[True, True, True], na_position="last")
            elif sb == "roadmap_desc":
                df = df.sort_values(by=["nomor_roadmap", "id_tema_roadmap", "id_ta"], ascending=[False, False, True], na_position="last")
            elif sb == "angkatan_desc":
                df = df.sort_values(by=["tahun_angkatan", "nim", "id_ta"], ascending=[False, True, True], na_position="last")
            elif sb == "angkatan_asc":
                df = df.sort_values(by=["tahun_angkatan", "nim", "id_ta"], ascending=[True, True, True], na_position="last")

        total = len(df)
        start = (page - 1) * page_size
        slice_df = df.iloc[start:start + page_size].copy()
        rows = []
        for _, r in slice_df.iterrows():
            rows.append({
                "id_ta": r["id_ta"],
                "nim": _clean_str(r.get("nim")),
                "tahun_angkatan": int(r["tahun_angkatan"]) if pd.notna(r.get("tahun_angkatan")) else None,
                "nama_mahasiswa": _clean_str(r.get("nama_mahasiswa")),
                "judul_asli": r["judul_asli"],
                "pembimbing_1": _clean_str(r.get("pembimbing_1")),
                "pembimbing_2": _clean_str(r.get("pembimbing_2")),
                "penguji_1": _clean_str(r.get("penguji_1")),
                "penguji_2": _clean_str(r.get("penguji_2")),
                "penguji_3": _clean_str(r.get("penguji_3")),
                "tahun_lulus": int(r["tahun_lulus"]) if pd.notna(r.get("tahun_lulus")) else None,
                "sumber_tahun": _clean_str(r.get("sumber_tahun")),
                "nama_topik": _clean_str(r.get("nama_topik")),
                "kode_kk": _clean_str(r.get("kode_kk")),
                "id_tema_roadmap": _clean_str(r.get("id_tema_roadmap")),
                "nomor_roadmap": int(r["nomor_roadmap"]) if pd.notna(r.get("nomor_roadmap")) else None,
                "is_selaras_roadmap": bool(r.get("is_selaras_roadmap")),
            })
        return {
            "dataset": "ta",
            "total": total,
            "page": page,
            "page_size": page_size,
            "available_years": sorted({int(x) for x in self.ta_df["tahun_lulus"].dropna().tolist()}) if not self.ta_df.empty else [],
            "available_angkatan": sorted({int(x) for x in self.ta_df["tahun_angkatan"].dropna().tolist()}) if not self.ta_df.empty else [],
            "items": rows,
        }
