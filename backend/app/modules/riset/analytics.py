import difflib
import math
import re
from collections import Counter, defaultdict
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .config import (
    DEFAULT_AMBANG_DOMAIN,
    DEFAULT_AMBANG_ROADMAP,
    DEFAULT_AMBANG_UTAMA,
    MODEL_SBERT_NAME,
)
from .text_utils import (
    build_scholar_search_url,
    build_sinta_search_url,
    clean_text,
    normalize_lecturer_key,
    sanitize_profile_url,
)


def clean_str(val) -> Optional[str]:
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return None
    s = str(val).strip()
    if not s or s.lower() in {"nan", "none", "nat", "-", "--", "null"}:
        return None
    return s


def infer_bidang_from_texts(texts: List[str]) -> Tuple[str, str]:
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


def resolve_fuzzy_key(raw_key: str, known_keys: List[str]) -> str:
    if not raw_key or not known_keys:
        return raw_key
    if raw_key in known_keys:
        return raw_key
    matches = difflib.get_close_matches(raw_key, known_keys, n=1, cutoff=0.88)
    return matches[0] if matches else raw_key


def build_derived_analytics(repo) -> None:
    if not repo.pub_df.empty and not repo.dosen_df.empty:
        internal_df = repo.dosen_df[repo.dosen_df["is_internal"] == True]
        internal_map = {
            r["nama_key"]: (r.get("nip"), r.get("nama_dosen"))
            for _, r in internal_df.iterrows()
        }
        if internal_map:
            repo.pub_df = repo.pub_df[repo.pub_df["nama_key"].isin(internal_map)].copy().reset_index(drop=True)
            for i in range(len(repo.pub_df)):
                k = repo.pub_df.at[i, "nama_key"]
                repo.pub_df.at[i, "nip"] = internal_map[k][0]
                repo.pub_df.at[i, "nama_dosen"] = internal_map[k][1]

    if not repo.roadmap_df.empty:
        tema_texts = []
        for _, r in repo.roadmap_df.iterrows():
            parts = [
                str(r.get("tema_prioritas") or ""),
                str(r.get("deskripsi_tema") or ""),
                str(r.get("kata_kunci") or ""),
            ]
            tema_texts.append(" ".join(p for p in parts if p))
        repo.roadmap_vectorizer = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, min_df=1)
        repo.roadmap_tfidf_matrix = repo.roadmap_vectorizer.fit_transform(tema_texts)

        if not repo.ta_df.empty:
            ta_texts = [
                f"{r['judul_asli']} {r.get('objek_terdeteksi') or ''} {r.get('metode_terdeteksi') or ''}"
                for _, r in repo.ta_df.iterrows()
            ]
            X_ta = repo.roadmap_vectorizer.transform(ta_texts)
            sim_ta = cosine_similarity(X_ta, repo.roadmap_tfidf_matrix)
            repo.roadmap_sim_ta = sim_ta
            best_idx = sim_ta.argmax(axis=1)
            best_sc = sim_ta.max(axis=1)
            id_list = repo.roadmap_df["id_tema"].tolist()
            no_list = repo.roadmap_df["nomor_urut"].tolist()
            kk_list = repo.roadmap_df["kode_kk"].tolist()
            tema_list = repo.roadmap_df["tema_prioritas"].tolist()
            if "kode_topik" not in repo.ta_df.columns:
                repo.ta_df["kode_topik"] = None

            for i in range(len(repo.ta_df)):
                bi = int(best_idx[i])
                sc = float(best_sc[i])
                if not repo.ta_df.at[i, "id_tema_roadmap"]:
                    repo.ta_df.at[i, "id_tema_roadmap"] = id_list[bi]
                repo.ta_df.at[i, "nomor_roadmap"] = int(no_list[bi])
                repo.ta_df.at[i, "skor_roadmap"] = round(sc, 4)
                repo.ta_df.at[i, "is_selaras_roadmap"] = sc >= DEFAULT_AMBANG_ROADMAP
                repo.ta_df.at[i, "kode_kk"] = kk_list[bi]
                repo.ta_df.at[i, "kode_topik"] = id_list[bi]
                repo.ta_df.at[i, "nama_topik"] = f"{id_list[bi]}: {tema_list[bi]}"

        if not repo.pub_df.empty:
            pub_texts = [
                f"{r['judul']} {r.get('kata_kunci') or ''} {(r.get('abstrak') or '')[:500]}"
                for _, r in repo.pub_df.iterrows()
            ]
            X_pub = repo.roadmap_vectorizer.transform(pub_texts)
            sim_pub = cosine_similarity(X_pub, repo.roadmap_tfidf_matrix)
            repo.roadmap_sim_pub = sim_pub
            best_idx = sim_pub.argmax(axis=1)
            best_sc = sim_pub.max(axis=1)
            id_list = repo.roadmap_df["id_tema"].tolist()
            for i in range(len(repo.pub_df)):
                bi = int(best_idx[i])
                sc = float(best_sc[i])
                if sc >= (DEFAULT_AMBANG_ROADMAP * 0.7):
                    repo.pub_df.at[i, "id_tema_roadmap"] = id_list[bi]
                repo.pub_df.at[i, "skor_roadmap"] = round(sc, 4)

    if not repo.dosen_df.empty:
        pub_count = Counter(repo.pub_df["nama_key"]) if not repo.pub_df.empty else Counter()
        pub_texts_by_key = defaultdict(list)
        if not repo.pub_df.empty:
            for _, r in repo.pub_df.iterrows():
                pub_texts_by_key[r["nama_key"]].append(f"{r['judul']} {r.get('kata_kunci') or ''}")

        teach_texts_by_key = defaultdict(list)
        if not repo.teach_df.empty:
            for _, r in repo.teach_df.iterrows():
                teach_texts_by_key[r["nama_key"]].append(str(r.get("nama_mk") or ""))

        examiner_cnt = Counter()
        examiner_years = defaultdict(list)
        if not repo.penguji_df.empty:
            for _, r in repo.penguji_df.iterrows():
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
        known_keys = list(repo.dosen_df["nama_key"].tolist())
        if not repo.ta_df.empty:
            for _, r in repo.ta_df.iterrows():
                j_ta = str(r.get("judul_asli") or "")
                for p in [r.get("pembimbing_1"), r.get("pembimbing_2")]:
                    if p:
                        rk = resolve_fuzzy_key(normalize_lecturer_key(p), known_keys)
                        mentor_cnt[rk] += 1
                        if j_ta:
                            ta_texts_by_key[rk].append(j_ta)
                for p in [r.get("penguji_1"), r.get("penguji_2"), r.get("penguji_3")]:
                    if p:
                        rk = resolve_fuzzy_key(normalize_lecturer_key(p), known_keys)
                        if j_ta:
                            ta_texts_by_key[rk].append(j_ta)

        for i in range(len(repo.dosen_df)):
            k = repo.dosen_df.at[i, "nama_key"]
            repo.dosen_df.at[i, "jumlah_publikasi"] = int(pub_count.get(k, 0))
            fc = int(examiner_cnt.get(k, 0))
            repo.dosen_df.at[i, "frekuensi_menguji"] = fc
            repo.dosen_df.at[i, "is_penguji"] = fc > 0
            repo.dosen_df.at[i, "frekuensi_membimbing"] = int(mentor_cnt.get(k, 0))
            yrs = examiner_years.get(k, [])
            if yrs:
                repo.dosen_df.at[i, "tahun_menguji_min"] = int(min(yrs))
                repo.dosen_df.at[i, "tahun_menguji_max"] = int(max(yrs))
            if not repo.dosen_df.at[i, "bidang_keilmuan"]:
                src_texts = pub_texts_by_key[k] + teach_texts_by_key[k]
                if not src_texts:
                    src_texts = ta_texts_by_key[k]
                bid, kk = infer_bidang_from_texts(src_texts)
                repo.dosen_df.at[i, "bidang_keilmuan"] = bid
                if not repo.dosen_df.at[i, "kode_kk"] or repo.dosen_df.at[i, "kode_kk"] == "EXT":
                    repo.dosen_df.at[i, "kode_kk"] = kk if repo.dosen_df.at[i, "is_internal"] else "EXT"
                if not repo.dosen_df.at[i, "kelompok_keahlian"]:
                    repo.dosen_df.at[i, "kelompok_keahlian"] = bid

        if not repo.ta_df.empty and not repo.pub_df.empty:
            dosen_themes = defaultdict(set)
            for _, r in repo.pub_df.iterrows():
                if r.get("id_tema_roadmap"):
                    dosen_themes[r["nama_key"]].add(r["id_tema_roadmap"])
            for i in range(len(repo.ta_df)):
                t_id = repo.ta_df.at[i, "id_tema_roadmap"]
                matched = False
                for p in [repo.ta_df.at[i, "pembimbing_1"], repo.ta_df.at[i, "pembimbing_2"]]:
                    if p:
                        rk = resolve_fuzzy_key(normalize_lecturer_key(p), known_keys)
                        if t_id in dosen_themes.get(rk, set()):
                            matched = True
                            break
                repo.ta_df.at[i, "is_selaras_pembimbing"] = matched

    if not repo.roadmap_df.empty and (repo.peluang_df.empty or "dosen_selaras" not in repo.peluang_df.columns):
        peluang_rows = []
        dosen_nip_map = {}
        dosen_name_map = {}
        if not repo.dosen_df.empty:
            for _, d in repo.dosen_df.iterrows():
                if d.get("is_internal"):
                    dosen_nip_map[d["nama_key"]] = d["nip"]
                    dosen_name_map[d["nama_key"]] = d["nama_dosen"]
        internal_keys_list = list(dosen_name_map.keys())

        for _, rm in repo.roadmap_df.iterrows():
            id_tema = rm["id_tema"]
            if not repo.ta_df.empty:
                ta_all_tema = repo.ta_df[repo.ta_df["id_tema_roadmap"] == id_tema]
                ta_match = ta_all_tema[ta_all_tema["is_selaras_roadmap"] == True]
            else:
                ta_all_tema = pd.DataFrame()
                ta_match = pd.DataFrame()
            pub_match = repo.pub_df[repo.pub_df["id_tema_roadmap"] == id_tema] if not repo.pub_df.empty else pd.DataFrame()

            pub_counts = Counter(pub_match["nama_key"]) if not pub_match.empty else Counter()
            ta_dosen_counts = Counter()
            if not ta_all_tema.empty and internal_keys_list:
                for _, tr_row in ta_all_tema.iterrows():
                    seen_in_ta = set()
                    for col in ["pembimbing_1", "pembimbing_2", "penguji_1", "penguji_2", "penguji_3"]:
                        p_val = tr_row.get(col)
                        if p_val:
                            rk = resolve_fuzzy_key(normalize_lecturer_key(p_val), internal_keys_list)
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
                    "nip": clean_str(dosen_nip_map.get(dk)),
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
        repo.peluang_df = pd.DataFrame(peluang_rows)


def compute_dashboard_summary(repo, kk: str = "ALL") -> Dict[str, Any]:
    kk_norm = (kk or "ALL").upper()
    ta_sub = repo.ta_df.copy()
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
    if not repo.roadmap_df.empty:
        rm_sub = repo.roadmap_df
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
            tema_nm = clean_str(r.get("tema_prioritas")) or kode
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
            kw_str = ", ".join(top_kws) if top_kws else (clean_str(r.get("kata_kunci")) or "-")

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
                "catatan": clean_str(r.get("kelompok_keahlian")) or "",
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

    peluang_list = repo.peluang_df.to_dict(orient="records") if not repo.peluang_df.empty else []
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

    ta_belum_lulus_list = []
    if not ta_sub.empty:
        for _, r in ta_sub.iterrows():
            st_raw = clean_str(r.get("status_ta")) or ""
            st_low = st_raw.lower()
            if st_low and st_low not in {"selesai", "wisuda", "wisuda/ta", "lulus", "ditolak"}:
                ta_belum_lulus_list.append({
                    "id_ta": r.get("id_ta"),
                    "nim": clean_str(r.get("nim")),
                    "nama_mahasiswa": clean_str(r.get("nama_mahasiswa")),
                    "judul": r.get("judul_asli"),
                    "status_ta": st_raw,
                    "pembimbing": clean_str(r.get("pembimbing_raw")),
                    "tahun_angkatan": int(r["tahun_angkatan"]) if pd.notna(r.get("tahun_angkatan")) else None,
                })

    topik_jenuh_list = [
        t for t in topics
        if any(w in str(t.get("status_tren") or "").lower() for w in ["jenuh", "turun"])
    ]

    total_dosen_terdata = int(repo.dosen_df["nip"].notna().sum()) if not repo.dosen_df.empty else 0
    total_penguji = int(repo.dosen_df["is_penguji"].sum()) if not repo.dosen_df.empty else 0
    total_pub = len(repo.pub_df)

    trend_series = []
    years_sorted = sorted(tahun_dist.keys())
    for yr in years_sorted:
        item = {"tahun": str(yr), "total": int(tahun_dist[yr])}
        if not ta_sub.empty and "kode_kk" in ta_sub.columns and not repo.roadmap_df.empty:
            sub_y = ta_sub[ta_sub["tahun_lulus"] == yr]
            for code in sorted(repo.roadmap_df["kode_kk"].unique()):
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
    if not repo.pub_df.empty and not repo.dosen_df.empty:
        internal_df = repo.dosen_df[repo.dosen_df["is_internal"] == True]
        internal_map = {
            r["nama_key"]: (r.get("nip"), r.get("nama_dosen"))
            for _, r in internal_df.iterrows()
        }
        if internal_map:
            repo.pub_df = repo.pub_df[repo.pub_df["nama_key"].isin(internal_map)].copy().reset_index(drop=True)
            for i in range(len(repo.pub_df)):
                k = repo.pub_df.at[i, "nama_key"]
                repo.pub_df.at[i, "nip"] = internal_map[k][0]
                repo.pub_df.at[i, "nama_dosen"] = internal_map[k][1]

    if not repo.roadmap_df.empty:
        for kk_code, grp in repo.roadmap_df.groupby("kode_kk"):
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
            "total_tema_roadmap": len(repo.roadmap_df),
            "persen_selaras_roadmap": pct_selaras,
            "total_dosen_nip": total_dosen_terdata,
            "total_penguji": total_penguji,
            "total_publikasi": total_pub,
        },
        "meta": {
            "db_mode": repo.db_mode,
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
        "evaluasi_model": repo.evaluasi_df.to_dict(orient="records") if not repo.evaluasi_df.empty else [],
    }


def compute_roadmap_alignment(repo) -> Dict[str, Any]:
    if repo.roadmap_df.empty:
        return {"summary": {}, "per_kk": [], "themes": [], "unclaimed_themes": []}

    themes = repo.peluang_df.to_dict(orient="records") if not repo.peluang_df.empty else []
    unclaimed = [t for t in themes if t.get("jumlah_ta", 0) == 0]

    per_kk = []
    for kk_code, grp in repo.roadmap_df.groupby("kode_kk", sort=False):
        kk_nama = str(grp["kelompok_keahlian"].iloc[0])
        ta_kk = repo.ta_df[repo.ta_df["kode_kk"] == kk_code] if not repo.ta_df.empty else pd.DataFrame()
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

    total_ta = len(repo.ta_df)
    total_sel_rm = int(repo.ta_df["is_selaras_roadmap"].sum()) if total_ta > 0 else 0
    total_sel_pb = int(repo.ta_df["is_selaras_pembimbing"].sum()) if total_ta > 0 else 0

    return {
        "summary": {
            "total_ta": total_ta,
            "total_tema": len(themes),
            "tema_terambil": len(themes) - len(unclaimed),
            "tema_belum_terambil": len(unclaimed),
            "persen_selaras_roadmap": round((total_sel_rm / total_ta) * 100, 1) if total_ta > 0 else 0.0,
            "persen_selaras_pembimbing": round((total_sel_pb / total_ta) * 100, 1) if total_ta > 0 else 0.0,
            "ambang_roadmap": DEFAULT_AMBANG_ROADMAP,
            "periode_roadmap": str(repo.roadmap_df["periode_roadmap"].iloc[0]) if len(repo.roadmap_df) > 0 else "-",
        },
        "per_kk": per_kk,
        "themes": themes,
        "unclaimed_themes": unclaimed,
    }


def query_lecturers(repo, search: str = "", filter_mode: str = "all", sort_by: str = "menguji") -> Dict[str, Any]:
    if repo.dosen_df.empty:
        return {"summary": {}, "items": []}

    df = repo.dosen_df.copy()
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
        s_id = clean_str(r.get("sinta_id"))
        raw_3yr = r.get("sinta_score_3yr")
        try:
            s_3yr = int(float(raw_3yr)) if raw_3yr is not None and pd.notna(raw_3yr) and str(raw_3yr).strip() else None
        except Exception:
            s_3yr = None
        scholar_u = sanitize_profile_url(r.get("google_scholar_url"), "scholar") or build_scholar_search_url(r["nama_dosen"])
        sinta_u = sanitize_profile_url(r.get("sinta_url"), "sinta") or build_sinta_search_url(r["nama_dosen"], s_id)
        items.append({
            "nip": clean_str(r.get("nip")),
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
            "catatan_verifikasi": clean_str(r.get("catatan_verifikasi")),
        })

    return {
        "summary": {
            "total_semua_entri": len(repo.dosen_df),
            "total_dosen_nip": int(repo.dosen_df["nip"].notna().sum()),
            "total_penguji_unik": int(repo.dosen_df["is_penguji"].sum()),
            "penguji_internal": int(((repo.dosen_df["is_penguji"] == True) & (repo.dosen_df["is_internal"] == True)).sum()),
            "penguji_eksternal": int(((repo.dosen_df["is_penguji"] == True) & (repo.dosen_df["is_internal"] == False)).sum()),
            "penguji_belum_ada_publikasi": int(((repo.dosen_df["is_penguji"] == True) & (repo.dosen_df["jumlah_publikasi"] == 0)).sum()),
            "penguji_belum_ada_nip": int(((repo.dosen_df["is_penguji"] == True) & (repo.dosen_df["nip"].isna())).sum()),
            "total_publikasi": len(repo.pub_df),
            "target_audit_penguji": 41,
        },
        "items": items,
    }


def query_lecturer_detail(repo, nama_key_or_nip: str) -> Optional[Dict[str, Any]]:
    if repo.dosen_df.empty:
        return None
    q = nama_key_or_nip.strip().lower()
    row_df = repo.dosen_df[
        (repo.dosen_df["nip"].fillna("").str.lower() == q)
        | (repo.dosen_df["nama_key"].str.lower() == q)
    ]
    if row_df.empty:
        return None
    r = row_df.iloc[0]
    key = r["nama_key"]

    pubs = repo.pub_df[repo.pub_df["nama_key"] == key].sort_values("tahun", ascending=False).to_dict(orient="records") if not repo.pub_df.empty else []
    exams = repo.penguji_df[repo.penguji_df["nama_key"] == key].to_dict(orient="records") if not repo.penguji_df.empty else []
    teaches = repo.teach_df[repo.teach_df["nama_key"] == key].to_dict(orient="records") if not repo.teach_df.empty else []

    tema_counts = Counter(p.get("id_tema_roadmap") for p in pubs if p.get("id_tema_roadmap"))
    roadmap_map = {x["id_tema"]: x for x in repo.roadmap_df.to_dict(orient="records")} if not repo.roadmap_df.empty else {}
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
            "nip": clean_str(r.get("nip")),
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
            "sinta_id": clean_str(r.get("sinta_id")),
            "google_scholar_url": sanitize_profile_url(r.get("google_scholar_url"), "scholar") or build_scholar_search_url(r["nama_dosen"]),
            "sinta_url": sanitize_profile_url(r.get("sinta_url"), "sinta") or build_sinta_search_url(r["nama_dosen"], clean_str(r.get("sinta_id"))),
            "catatan_verifikasi": clean_str(r.get("catatan_verifikasi")),
        },
        "tema_roadmap_selaras": aligned_themes,
        "publikasi": _sanitize(pubs),
        "riwayat_menguji": _sanitize(exams[:100]),
        "riwayat_mengajar": _sanitize(teaches),
    }


def explore_datasets(
    repo,
    dataset: str = "ta",
    q: str = "",
    kk: str = "ALL",
    tahun: str = "ALL",
    angkatan: str = "ALL",
    sort_by: str = "default",
    page: int = 1,
    page_size: int = 25,
) -> Dict[str, Any]:
    ds = (dataset or "ta").lower()
    q_low = (q or "").strip().lower()

    if ds == "publikasi":
        df = repo.pub_df.copy()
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
        df = repo.peluang_df.copy() if not repo.peluang_df.empty else repo.roadmap_df.copy()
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

    df = repo.ta_df.copy()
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
            "nim": clean_str(r.get("nim")),
            "tahun_angkatan": int(r["tahun_angkatan"]) if pd.notna(r.get("tahun_angkatan")) else None,
            "nama_mahasiswa": clean_str(r.get("nama_mahasiswa")),
            "judul_asli": r["judul_asli"],
            "pembimbing_1": clean_str(r.get("pembimbing_1")),
            "pembimbing_2": clean_str(r.get("pembimbing_2")),
            "penguji_1": clean_str(r.get("penguji_1")),
            "penguji_2": clean_str(r.get("penguji_2")),
            "penguji_3": clean_str(r.get("penguji_3")),
            "tahun_lulus": int(r["tahun_lulus"]) if pd.notna(r.get("tahun_lulus")) else None,
            "sumber_tahun": clean_str(r.get("sumber_tahun")),
            "nama_topik": clean_str(r.get("nama_topik")),
            "kode_kk": clean_str(r.get("kode_kk")),
            "id_tema_roadmap": clean_str(r.get("id_tema_roadmap")),
            "nomor_roadmap": int(r["nomor_roadmap"]) if pd.notna(r.get("nomor_roadmap")) else None,
            "is_selaras_roadmap": bool(r.get("is_selaras_roadmap")),
        })
    return {
        "dataset": "ta",
        "total": total,
        "page": page,
        "page_size": page_size,
        "available_years": sorted({int(x) for x in repo.ta_df["tahun_lulus"].dropna().tolist()}) if not repo.ta_df.empty else [],
        "available_angkatan": sorted({int(x) for x in repo.ta_df["tahun_angkatan"].dropna().tolist()}) if not repo.ta_df.empty else [],
        "items": rows,
    }
