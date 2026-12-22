from typing import Any, Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from ..config import (
    DEFAULT_AMBANG_DOMAIN,
    DEFAULT_AMBANG_ROADMAP,
    DEFAULT_AMBANG_UTAMA,
    MODEL_PATH,
)
from ..utils.text_utils import clean_text, pecah_judul
from .data_service import DataRepository

try:
    from Sastrawi.StopWordRemover.StopWordRemoverFactory import StopWordRemoverFactory
    _STOP_ID = StopWordRemoverFactory().get_stop_words()
except Exception:
    _STOP_ID = ["dan", "di", "ke", "dari", "yang", "untuk", "pada", "dengan", "menggunakan", "dalam", "berbasis"]


class SimilarityService:
    # Deteksi kemiripan judul TA (kompatibel web_bundle.joblib & detektor_kemiripan.joblib)
    # serta pencocokan kesesuaian terhadap tema bernomor Roadmap Penelitian TI UHO.

    def __init__(self, repo: DataRepository):
        self.repo = repo
        self.bundle = None
        self.mode_label = "TF-IDF Judul Utuh + Objek/Metode (Live)"
        self.tfidf_full = None
        self.X_full = None
        self.bundle_to_repo_idx: List[Optional[int]] = []
        self.tfidf_obj = None
        self.X_obj = None
        self.tfidf_met = None
        self.X_met = None
        self.ambang_utama = DEFAULT_AMBANG_UTAMA
        self.ambang_domain = DEFAULT_AMBANG_DOMAIN
        self.ambang_roadmap = DEFAULT_AMBANG_ROADMAP
        self._load_artifacts()

    def _map_bundle_titles(self, bundle_titles: List[str]):
        if self.repo.ta_df.empty:
            self.bundle_to_repo_idx = [None] * len(bundle_titles)
            return
        lookup = {}
        for i, jb in enumerate(self.repo.ta_df["judul_bersih"].fillna("").tolist()):
            if jb and jb not in lookup:
                lookup[jb] = i
        mapped = []
        for idx, t in enumerate(bundle_titles):
            k = clean_text(t)
            if k in lookup:
                mapped.append(lookup[k])
            elif idx < len(self.repo.ta_df):
                mapped.append(idx)
            else:
                mapped.append(None)
        self.bundle_to_repo_idx = mapped

    def _load_artifacts(self):
        # 1. Coba muat web_bundle.joblib / detektor_kemiripan.joblib dengan pemetaan key asli notebook
        for fname in ("web_bundle.joblib", "detektor_kemiripan.joblib"):
            fpath = MODEL_PATH / fname
            if not fpath.exists():
                continue
            try:
                b = joblib.load(fpath)
                if not isinstance(b, dict):
                    continue
                self.bundle = b
                amb_u = b.get("ambang_utama") if b.get("ambang_utama") is not None else b.get("ambang")
                if amb_u is not None:
                    self.ambang_utama = float(amb_u)
                if b.get("ambang_domain") is not None:
                    self.ambang_domain = float(b["ambang_domain"])

                vec = b.get("tfidf_full") if b.get("tfidf_full") is not None else b.get("tfidf")
                mat = b.get("X_full") if b.get("X_full") is not None else b.get("X")
                titles = None
                if b.get("judul") is not None:
                    titles = [str(x) for x in list(b["judul"])]
                elif isinstance(b.get("ta"), pd.DataFrame) and "judul_asli" in b["ta"].columns:
                    titles = b["ta"]["judul_asli"].astype(str).tolist()

                if vec is not None and mat is not None and titles is not None and mat.shape[0] == len(titles):
                    self.tfidf_full = vec
                    self.X_full = mat
                    self._map_bundle_titles(titles)
                    self.mode_label = f"TF-IDF ({fname})"
                    break
            except Exception as e:
                print(f"[SimilarityService] Gagal memuat {fname}, fallback ke TF-IDF live: {e}")

        # 2. Fallback / komponen objek & metode dari repo.ta_df
        if not self.repo.ta_df.empty:
            titles_clean = self.repo.ta_df["judul_bersih"].fillna("").tolist()
            if self.tfidf_full is None or self.X_full is None:
                self.tfidf_full = TfidfVectorizer(stop_words=_STOP_ID, sublinear_tf=True, ngram_range=(1, 2))
                self.X_full = self.tfidf_full.fit_transform(titles_clean)
                self.bundle_to_repo_idx = list(range(len(titles_clean)))
                self.mode_label = "TF-IDF Judul Utuh + Objek/Metode (Live)"

            objs = self.repo.ta_df["objek_terdeteksi"].fillna("").tolist()
            mets = self.repo.ta_df["metode_terdeteksi"].fillna("").tolist()
            self.tfidf_obj = TfidfVectorizer(stop_words=_STOP_ID, sublinear_tf=True, ngram_range=(1, 2))
            self.X_obj = self.tfidf_obj.fit_transform(objs)
            self.tfidf_met = TfidfVectorizer(stop_words=_STOP_ID, sublinear_tf=True, ngram_range=(1, 2))
            self.X_met = self.tfidf_met.fit_transform(mets)

    def _explain(self, s_utama: float, s_obj: float, s_met: Optional[float]) -> str:
        obj_hi = s_obj >= 0.35
        met_hi = (s_met is not None) and (s_met >= 0.40)
        if obj_hi and met_hi:
            return "Objek dan metode penelitian mirip"
        if obj_hi and not met_hi:
            return "Objek mirip, metode berbeda / tidak terdeteksi"
        if not obj_hi and met_hi:
            return "Metode sama, objek penelitian berbeda"
        if s_utama >= self.ambang_domain:
            return "Kemiripan umum (satu domain / platform)"
        return "Berbeda / topik relatif baru"

    def _match_roadmap(self, full_query: str) -> Dict[str, Any]:
        if self.repo.roadmap_df.empty or self.repo.roadmap_vectorizer is None:
            return {"status": {"is_aligned": False, "label": "Data roadmap belum tersedia"}, "top_matches": []}

        q_vec = self.repo.roadmap_vectorizer.transform([full_query])
        scores = cosine_similarity(q_vec, self.repo.roadmap_tfidf_matrix).flatten()
        top_idx = np.argsort(-scores)[:3]

        q_tokens = set(clean_text(full_query).split())
        peluang_map = {}
        if not self.repo.peluang_df.empty:
            for _, p in self.repo.peluang_df.iterrows():
                peluang_map[p["id_tema"]] = p.to_dict()

        top_matches = []
        for idx in top_idx:
            r = self.repo.roadmap_df.iloc[int(idx)]
            id_tema = r["id_tema"]
            p_info = peluang_map.get(id_tema, {})
            kws = [k.strip() for k in str(r.get("kata_kunci") or "").split(";") if k.strip()]
            matched_kws = [
                kw for kw in kws
                if any(tok in q_tokens for tok in clean_text(kw).split() if len(tok) > 2)
            ]
            top_matches.append({
                "nomor_urut": int(r["nomor_urut"]),
                "id_tema": id_tema,
                "kelompok_keahlian": r["kelompok_keahlian"],
                "kode_kk": r["kode_kk"],
                "tema_prioritas": r["tema_prioritas"],
                "skor_keselarasan": round(float(scores[int(idx)]) * 100, 1),
                "kata_kunci_cocok": matched_kws[:6],
                "jumlah_ta_terkait": int(p_info.get("jumlah_ta") or 0),
                "dosen_selaras": p_info.get("dosen_selaras") or [],
            })

        best = top_matches[0]
        is_aligned = (best["skor_keselarasan"] / 100.0) >= self.ambang_roadmap
        if is_aligned:
            label = f"Sudah sesuai dengan Roadmap No. {best['nomor_urut']} ({best['id_tema']}) - {best['tema_prioritas']}"
        else:
            label = (
                f"Belum selaras kuat dengan Roadmap "
                f"(paling dekat: No. {best['nomor_urut']} / {best['id_tema']} - {best['skor_keselarasan']}%)"
            )

        return {
            "status": {
                "is_aligned": is_aligned,
                "nomor_urut": best["nomor_urut"],
                "id_tema": best["id_tema"],
                "kelompok_keahlian": best["kelompok_keahlian"],
                "kode_kk": best["kode_kk"],
                "tema_prioritas": best["tema_prioritas"],
                "skor_persen": best["skor_keselarasan"],
                "label": label,
            },
            "top_matches": top_matches,
        }

    def check_similarity(self, judul: str, abstrak: str = "", top_k: int = 5) -> Dict[str, Any]:
        komp = pecah_judul(judul)
        q_clean = clean_text(judul)
        full_query_for_roadmap = f"{judul} {abstrak or ''} {komp['objek']} {komp['metode']}".strip()

        results = []
        if not self.repo.ta_df.empty and self.tfidf_full is not None and self.X_full is not None:
            s_full = cosine_similarity(self.tfidf_full.transform([q_clean]), self.X_full).flatten()
            s_obj_all = (
                cosine_similarity(self.tfidf_obj.transform([komp["objek"]]), self.X_obj).flatten()
                if self.tfidf_obj is not None and self.X_obj is not None
                else np.zeros(len(self.repo.ta_df))
            )
            s_met_all = (
                cosine_similarity(self.tfidf_met.transform([komp["metode"]]), self.X_met).flatten()
                if self.tfidf_met is not None and self.X_met is not None and komp["metode"]
                else None
            )

            top_indices = np.argsort(-s_full)[:top_k]
            for b_idx in top_indices:
                b_i = int(b_idx)
                repo_idx = self.bundle_to_repo_idx[b_i] if b_i < len(self.bundle_to_repo_idx) else None
                if repo_idx is None or repo_idx >= len(self.repo.ta_df):
                    continue
                r = self.repo.ta_df.iloc[repo_idx]
                su = float(s_full[b_i])
                so = float(s_obj_all[repo_idx]) if repo_idx < len(s_obj_all) else 0.0
                sm = (
                    float(s_met_all[repo_idx])
                    if (s_met_all is not None and repo_idx < len(s_met_all) and r.get("metode_terdeteksi"))
                    else None
                )

                if su >= self.ambang_utama:
                    status, code = "Periksa pembimbing", "high"
                elif su >= self.ambang_domain:
                    status, code = "Satu domain (info)", "medium"
                else:
                    status, code = "Aman", "low"

                results.append({
                    "id_ta": r["id_ta"],
                    "judul_ta": r["judul_asli"],
                    "nama_mahasiswa": r.get("nama_mahasiswa") if pd.notna(r.get("nama_mahasiswa")) else None,
                    "nim": r.get("nim") if pd.notna(r.get("nim")) else None,
                    "tahun_angkatan": int(r["tahun_angkatan"]) if pd.notna(r.get("tahun_angkatan")) else None,
                    "tahun_lulus": int(r["tahun_lulus"]) if pd.notna(r.get("tahun_lulus")) else None,
                    "pembimbing": r.get("pembimbing_raw") if pd.notna(r.get("pembimbing_raw")) else None,
                    "penguji": r.get("penguji_raw") if pd.notna(r.get("penguji_raw")) else None,
                    "skor_utama": round(su * 100, 1),
                    "skor_objek": round(so * 100, 1),
                    "skor_metode": round(sm * 100, 1) if sm is not None else None,
                    "status": status,
                    "status_code": code,
                    "alasan": self._explain(su, so, sm),
                    "id_tema_roadmap": r.get("id_tema_roadmap") if pd.notna(r.get("id_tema_roadmap")) else None,
                })

        roadmap_res = self._match_roadmap(full_query_for_roadmap)
        top_score = results[0]["skor_utama"] if results else 0.0
        if top_score >= self.ambang_utama * 100:
            overall = "Periksa pembimbing"
            summary = f"Ditemukan judul TA terdahulu dengan skor tertinggi {top_score:.1f}% (melewati ambang validasi {self.ambang_utama*100:.1f}%)."
        elif top_score >= self.ambang_domain * 100:
            overall = "Satu domain (info)"
            summary = f"Skor kemiripan tertinggi {top_score:.1f}% (di atas ambang domain {self.ambang_domain*100:.1f}%, di bawah ambang utama {self.ambang_utama*100:.1f}%)."
        else:
            overall = "Aman"
            summary = f"Skor kemiripan tertinggi {top_score:.1f}% - relatif berbeda dari arsip TA yang tersimpan."

        return {
            "judul_input": judul,
            "metode_aktif": self.mode_label,
            "ambang_utama": round(self.ambang_utama * 100, 1),
            "ambang_domain": round(self.ambang_domain * 100, 1),
            "ambang_roadmap": round(self.ambang_roadmap * 100, 1),
            "komponen": {
                "objek": komp["objek"] or "-",
                "metode": komp["metode"] or "Tidak terdeteksi",
                "platform": komp["platform"] or "-",
            },
            "status_keseluruhan": overall,
            "ringkasan": summary,
            "roadmap_status": roadmap_res["status"],
            "top_roadmap_matches": roadmap_res["top_matches"],
            "hasil": results,
            "disclaimer": (
                "Skor kemiripan merupakan indikator awal berbasis pemrosesan teks untuk membantu "
                "diskusi dengan dosen pembimbing - bukan keputusan resmi plagiarisme maupun penetapan pembimbing."
            ),
        }
