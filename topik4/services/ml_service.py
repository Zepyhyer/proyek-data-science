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
from ..utils.text_utils import bersih_judul_kemiripan, clean_text, pecah_judul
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
        self.ambang_utama = 0.35
        self.ambang_domain = 0.20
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
        # Bangun TF-IDF judul bersih (tanpa lokasi, studi kasus, dan kata baku)
        # agar irisan kata template/lokasi tidak mendongkrak skor kemiripan.
        if not self.repo.ta_df.empty:
            raw_titles = self.repo.ta_df["judul_asli"].fillna("").astype(str).tolist()
            titles_clean = [bersih_judul_kemiripan(t) or clean_text(t) for t in raw_titles]
            self.tfidf_full = TfidfVectorizer(
                stop_words=_STOP_ID,
                sublinear_tf=True,
                ngram_range=(1, 2),
                min_df=1,
            )
            self.X_full = self.tfidf_full.fit_transform(titles_clean)
            self.bundle_to_repo_idx = list(range(len(titles_clean)))
            self.mode_label = "TF-IDF Judul Bersih (Tanpa Lokasi & Kata Baku)"

            objs = self.repo.ta_df["objek_terdeteksi"].fillna("").tolist()
            mets = self.repo.ta_df["metode_terdeteksi"].fillna("").tolist()
            self.tfidf_obj = TfidfVectorizer(stop_words=_STOP_ID, sublinear_tf=True, ngram_range=(1, 2))
            self.X_obj = self.tfidf_obj.fit_transform(objs)
            self.tfidf_met = TfidfVectorizer(stop_words=_STOP_ID, sublinear_tf=True, ngram_range=(1, 2))
            self.X_met = self.tfidf_met.fit_transform(mets)

        # Muat bundle jika tersedia hanya sebagai referensi metadata opsional (tidak menimpa TF-IDF bersih)
        for fname in ("web_bundle.joblib", "detektor_kemiripan.joblib"):
            fpath = MODEL_PATH / fname
            if not fpath.exists():
                continue
            try:
                b = joblib.load(fpath)
                if isinstance(b, dict):
                    self.bundle = b
                    break
            except Exception as e:
                print(f"[SimilarityService] Info: tidak dapat memuat {fname}: {e}")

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

    def _detect_kk(self, judul: str, abstrak: str, peminatan: str, roadmap_status: Dict[str, Any]) -> str:
        p = (peminatan or "AUTO").strip().upper()
        if p in {"KBJ", "KCV", "RPL"}:
            return p
        blob = clean_text(f"{judul} {abstrak}")
        kbj_kw = [
            "jaringan", "intrusi", "ids", "ips", "snort", "suricata", "firewall", "iot",
            "internet of things", "mqtt", "lorawan", "sensor", "mikrokontroler", "esp32",
            "arduino", "router", "mikrotik", "bandwidth", "load balancing", "cloud",
            "forensik", "keamanan siber", "enkripsi", "server", "vpn", "sdn", "telegram",
        ]
        rpl_kw = [
            "sistem informasi", "e government", "e-government", "e commerce", "ecommerce",
            "marketplace", "booking", "reservasi", "usability", "ui ux", "ui/ux", "scrum",
            "agile", "waterfall", "crud", "manajemen", "inventaris", "akademik", "kasir",
            "perpustakaan", "desa", "pelayanan", "portal", "cms", "laravel", "react",
        ]
        kcv_kw = [
            "cnn", "yolo", "lstm", "svm", "random forest", "xgboost", "decision tree",
            "naive bayes", "knn", "kmeans", "fuzzy", "citra", "gambar", "visi komputer",
            "nlp", "sentimen", "klasifikasi", "prediksi", "deteksi penyakit", "deep learning",
            "machine learning", "transformer", "bert", "neural", "clustering", "rag",
        ]
        sc_kbj = sum(1 for k in kbj_kw if k in blob)
        sc_rpl = sum(1 for k in rpl_kw if k in blob)
        sc_kcv = sum(1 for k in kcv_kw if k in blob)
        if sc_kbj > sc_rpl and sc_kbj >= sc_kcv and sc_kbj > 0:
            return "KBJ"
        if sc_rpl > sc_kbj and sc_rpl >= sc_kcv and sc_rpl > 0:
            return "RPL"
        if sc_kcv > 0:
            return "KCV"
        rm_kk = str(roadmap_status.get("kode_kk") or "").upper()
        if rm_kk in {"KBJ", "KCV", "RPL"}:
            return rm_kk
        return "RPL"

    def _build_recommendations(
        self,
        judul: str,
        abstrak: str,
        peminatan: str,
        komp: Dict[str, str],
        results: List[Dict[str, Any]],
        roadmap_status: Dict[str, Any],
    ) -> Dict[str, Any]:
        active_kk = self._detect_kk(judul, abstrak, peminatan, roadmap_status)
        combined_text = clean_text(
            judul + " " + (abstrak or "") + " " + " ".join(str(r.get("judul_ta") or "") for r in results[:5])
        )

        # Daftar kandidat metode/teknologi spesifik per Peminatan (KBJ, KCV, RPL)
        kandidat_per_kk = {
            "KBJ": [
                ("Suricata / Zeek (IDS/IPS)", ["suricata", "zeek"]),
                ("eBPF / XDP Packet Filtering", ["ebpf", "xdp"]),
                ("MQTT / CoAP TLS Security", ["coap", "tls", "dtls"]),
                ("Software-Defined Networking (SDN / OpenFlow)", ["sdn", "openflow", "software defined"]),
                ("Load Balancing (ECMP / HAProxy)", ["ecmp", "haproxy", "load balancing"]),
                ("Zero Trust / WireGuard VPN", ["zero trust", "wireguard"]),
                ("LoRaWAN / Edge Computing Gateway", ["lorawan", "edge computing"]),
                ("Prometheus & Grafana Monitoring", ["prometheus", "grafana"]),
            ],
            "KCV": [
                ("IndoBERT / Transformer", ["indobert", "transformer", "bert"]),
                ("Retrieval-Augmented Generation (RAG)", ["retrieval augmented", "rag"]),
                ("XGBoost / LightGBM", ["xgboost", "lightgbm"]),
                ("Explainable AI (SHAP / LIME)", ["shap", "lime", "explainable", "xai"]),
                ("YOLO (Deteksi Objek Real-time)", ["yolo"]),
                ("LSTM / BiLSTM", ["lstm", "bilstm"]),
                ("Ensemble Learning / Stacking", ["ensemble", "stacking"]),
                ("Support Vector Machine (SVM)", ["support vector", "svm"]),
            ],
            "RPL": [
                ("Microservices / GraphQL API", ["microservice", "graphql"]),
                ("Clean Architecture / Domain-Driven Design", ["clean architecture", "domain driven", "ddd"]),
                ("Progressive Web App (PWA)", ["pwa", "progressive web"]),
                ("Automated E2E & Unit Testing (Cypress / Jest)", ["cypress", "jest", "automated testing", "unit test"]),
                ("Evaluasi System Usability Scale (SUS) / Heuristic", ["usability", "sus", "heuristic"]),
                ("CI/CD Pipeline & Containerization (Docker)", ["docker", "ci cd", "cicd", "kubernetes"]),
                ("Role-Based Access Control (RBAC) & Audit Log", ["rbac", "role based", "audit"]),
                ("Design Thinking / Agile Scrum", ["design thinking", "scrum", "agile"]),
            ],
        }
        kandidat_metode = kandidat_per_kk.get(active_kk, kandidat_per_kk["RPL"])
        metode_belum_dipakai = []
        for label, keys in kandidat_metode:
            if not any(k in combined_text for k in keys):
                metode_belum_dipakai.append(label)
            if len(metode_belum_dipakai) >= 4:
                break

        bagian_belum_ada = []
        obj_txt = komp.get("objek") or "-"
        met_txt = komp.get("metode") or ""
        plat_txt = komp.get("platform") or ""
        top_hit = results[0] if results else None

        if not met_txt:
            bagian_belum_ada.append(
                f"Judul pada peminatan {active_kk} belum mencantumkan metode/teknologi inti secara eksplisit — pilih salah satu pendekatan spesifik di samping."
            )
        if not plat_txt:
            bagian_belum_ada.append(
                "Platform/media keluaran belum disebutkan (misalnya Web Service, Android, Dashboard Monitoring, atau REST API)."
            )
        if top_hit and top_hit.get("skor_utama", 0) >= self.ambang_domain * 100:
            bagian_belum_ada.append(
                f"Judul paling dekat adalah \"{top_hit['judul_ta'][:85]}...\" ({top_hit['skor_utama']}%). Bedakan pada skenario uji, metrik evaluasi, atau kombinasi teknologi ({active_kk})."
            )
        else:
            bagian_belum_ada.append(
                f"Fokus \"{obj_txt}\" pada peminatan {active_kk} relatif unik (skor tertinggi {top_hit['skor_utama'] if top_hit else 0}%). Tambahkan parameter pengujian/evaluasi terukur agar kontribusi makin kuat."
            )

        tema_belum_terambil = []
        if not self.repo.peluang_df.empty:
            unclaimed = self.repo.peluang_df[self.repo.peluang_df["jumlah_ta"] == 0]
            same_kk = unclaimed[unclaimed["kode_kk"] == active_kk]
            other_kk = unclaimed[unclaimed["kode_kk"] != active_kk]
            cand_df = pd.concat([same_kk, other_kk], ignore_index=True)
            for _, row in cand_df.head(3).iterrows():
                tema_belum_terambil.append({
                    "id_tema": str(row.get("id_tema") or ""),
                    "kode_kk": str(row.get("kode_kk") or ""),
                    "tema_prioritas": str(row.get("tema_prioritas") or ""),
                })

        return {
            "peminatan_terdeteksi": active_kk,
            "bagian_belum_ada": bagian_belum_ada,
            "metode_belum_dipakai": metode_belum_dipakai,
            "tema_roadmap_belum_terambil": tema_belum_terambil,
        }

    def check_similarity(self, judul: str, abstrak: str = "", top_k: int = 5, peminatan: str = "AUTO") -> Dict[str, Any]:
        komp = pecah_judul(judul)
        q_clean = bersih_judul_kemiripan(judul) or clean_text(judul)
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
                    status, code = "Serupa", "high"
                elif su >= self.ambang_domain:
                    status, code = "Sedang", "medium"
                else:
                    status, code = "Aman", "low"

                raw_nama = r.get("nama_mahasiswa")
                raw_nim = r.get("nim")
                nama_val = str(raw_nama).strip() if pd.notna(raw_nama) and str(raw_nama).strip() else None
                nim_val = str(raw_nim).strip() if pd.notna(raw_nim) and str(raw_nim).strip() else None

                results.append({
                    "id_ta": r["id_ta"],
                    "judul_ta": r["judul_asli"],
                    "nama_mahasiswa": nama_val,
                    "nim": nim_val,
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
            overall = "Serupa"
            summary = f"Ditemukan judul TA terdahulu yang serupa dengan skor tertinggi {top_score:.1f}% (≥ {self.ambang_utama*100:.1f}%). Perlu penyesuaian/konsultasi dengan pembimbing."
        elif top_score >= self.ambang_domain * 100:
            overall = "Sedang"
            summary = f"Skor kemiripan tertinggi {top_score:.1f}% ({self.ambang_domain*100:.1f}% – <{self.ambang_utama*100:.1f}%). Ada kemiripan sebagian dengan arsip TA yang tersimpan."
        else:
            overall = "Aman"
            summary = f"Skor kemiripan tertinggi {top_score:.1f}% (< {self.ambang_domain*100:.1f}%). Rencana judul relatif berbeda dari arsip TA yang tersimpan."

        rekomendasi = self._build_recommendations(judul, abstrak, peminatan, komp, results, roadmap_res["status"])

        return {
            "judul_input": judul,
            "total_arsip_ta": int(len(self.repo.ta_df)) if not self.repo.ta_df.empty else 0,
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
            "rekomendasi": rekomendasi,
            "hasil": results,
            "disclaimer": (
                "Skor kemiripan merupakan indikator awal berbasis pemrosesan teks untuk membantu "
                "diskusi dengan dosen pembimbing - bukan keputusan resmi plagiarisme maupun penetapan pembimbing."
            ),
        }
