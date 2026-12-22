"""Portable pure-Python TF-IDF engine for Topik 3 (Minat & Rekomendasi).

Mengikuti pola runtime model pada branch main (tanpa bergantung versi scikit-learn):
1. Membersihkan teks minat & prestasi SMA Bahasa Indonesia (negasi, penanda kosong, sinonim).
2. Menghitung bobot TF-IDF kata (unigram + bigram) terhadap korpus rekomendasi.
3. Mengekstrak Top Kata Kunci TF-IDF langsung dari kalimat mahasiswa.
4. Menghitung kemiripan kosinus (cosine similarity) terhadap daftar Lomba/UKM/Organisasi
   dan mengembalikan daftar rekomendasi beserta skor kecocokannya (%) tanpa pengkotakan bidang.
"""
from __future__ import annotations

from collections import Counter
from functools import lru_cache
import json
import math
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
CATALOG_PATH = ROOT / "model" / "topik3_catalog.json"

EMPTY_MARKERS = {
    "", "-", "--", "---", "—", "(-)", "none", "null", "tidak ada", "tdk ada",
    "belum ada", "blm ada", "ga ada", "gak ada", "nihil", "kosong", "tidak", "no",
}

STOPWORDS_ID = {
    "yang", "dan", "di", "ke", "dari", "dengan", "untuk", "pada", "dalam", "atau",
    "ini", "itu", "juga", "karena", "agar", "saya", "aku", "kami", "kita", "ingin",
    "mau", "pengen", "suka", "senang", "tertarik", "hobi", "gemar", "belajar",
    "mendalami", "mempelajari", "mengetahui", "lebih", "mengikuti", "ikut", "masih",
    "mencoba", "beberapa", "bidang", "kampus", "kuliah", "belum", "pernah", "sudah",
    "ada", "adalah", "akan", "bisa", "dapat", "mampu", "sebagai", "melakukan",
    "membuat", "bikin", "serta", "saat", "sangat", "hanya", "cuma", "aja", "saja",
    "tentang", "soal", "tapi", "tetapi", "namun", "punya", "mempunyai", "memiliki",
    "tidak", "tak", "gak", "ga", "ndak", "tdk", "kurang", "lainnya", "jurusan",
    "fakultas", "teknik", "informatika", "sma", "jika", "anda", "ingin", "masuk",
    "berkaitan", "bagian", "dalamnya", "selama", "berkuliah", "turut", "menjadi",
    "anggota", "mengikuti", "kegiatan", "dalam", "bakat", "minat", "salah", "satu",
    "berbagai", "maupun", "terutama", "khususnya", "sekarang", "waktu", "tingkat",
    "menemukan", "pilihan", "berminat", "tersebut", "lain", "bukan", "seputar",
    "event", "kemahasiswaan", "beasiswa", "unit", "komunitas", "eksternal", "internal",
    "prestasi", "lomba", "kompetisi", "juara", "peserta", "kejuaraan",
    "mahasiswa", "aplikasi", "digital", "proyek", "tim", "ekskul", "klub",
    "pelajar", "provinsi", "daerah", "nasional", "kota", "penyusunan", "proposal",
    "sistem", "berbasis", "pengelola", "kegiatan", "karya", "produk", "konten",
}

SYNONYMS: list[tuple[str, str]] = [
    ("rekayasa perangkat lunak", "rpl"),
    ("perangkat lunak", "pemrograman"),
    ("pengembangan game", "game"),
    ("game mobile", "game"),
    ("design ui/ux", "uiux"),
    ("design ui ux", "uiux"),
    ("desain ui/ux", "uiux"),
    ("ui/ux", "uiux"),
    ("ui ux", "uiux"),
    ("sosial media", "medsos"),
    ("media sosial", "medsos"),
    ("konten kreator", "konten medsos"),
    ("content creator", "konten medsos"),
    ("fotografi/videografi", "fotografi videografi"),
    ("karya ilmiah remaja", "kir"),
    ("karya tulis ilmiah", "kti"),
    ("palang merah remaja", "pmr"),
    ("rohani islam", "rohis"),
    ("keamanan siber", "siber"),
    ("cyber security", "siber"),
    ("kecerdasan buatan", "ai"),
    ("machine learning", "ai"),
    ("data science", "data ai"),
    ("jaringan komputer", "jaringan"),
    ("pencak silat", "silat"),
    ("bulu tangkis", "badminton"),
    ("berdagang", "wirausaha"),
    ("jualan", "wirausaha"),
    ("desain", "design"),
    ("web", "website"),
]

# Label tampilan rapi untuk kata kunci TF-IDF / Minat Populer
DISPLAY_TERM_LABELS = {
    "rpl": "Rekayasa Perangkat Lunak (RPL)",
    "uiux": "UI/UX Design",
    "design": "Desain Grafis & UI/UX",
    "jaringan": "Jaringan Komputer",
    "game": "Pengembangan Game",
    "ai": "Kecerdasan Buatan (AI)",
    "fotografi": "Fotografi",
    "videografi": "Videografi",
    "medsos": "Media Sosial & Konten",
    "pemrograman": "Pemrograman & Software",
    "website": "Pengembangan Web",
    "mobile": "Aplikasi Mobile",
    "siber": "Keamanan Siber",
    "iot": "IoT & Robotika",
    "robotika": "Robotika",
    "rohis": "Kerohanian (Rohis)",
    "pmr": "Palang Merah Remaja (PMR)",
    "osis": "Organisasi / OSIS",
    "pramuka": "Pramuka",
    "paskibra": "Paskibra",
    "kir": "Karya Ilmiah Remaja (KIR)",
    "pkm": "PKM & Riset",
    "wirausaha": "Kewirausahaan & Bisnis",
    "silat": "Pencak Silat",
    "futsal": "Futsal & Olahraga",
    "olahraga": "Olahraga",
    "seni": "Seni & Kreativitas",
}


def clean_text(raw: str) -> str:
    s = re.sub(r"\s+", " ", str(raw or "")).strip()
    if s.lower() in EMPTY_MARKERS:
        return ""
    return s


def _normalize_for_tokens(text: str) -> str:
    low = clean_text(text).lower()
    if not low:
        return ""
    # Hapus klausa negasi sederhana ("tapi tidak punya bakat", "belum ada", dll.)
    low = re.sub(r"\([^)]*\)", " ", low)
    low = low.replace("/", " ").replace(",", " ").replace(";", " ").replace("•", " ")
    for src, dst in SYNONYMS:
        low = low.replace(src, f" {dst} ")
    return re.sub(r"\s+", " ", low).strip()


def tokenize(text: str) -> tuple[list[str], list[str]]:
    """Kembalikan (unigrams, unigrams+bigrams) yang sudah dibersihkan."""
    norm = _normalize_for_tokens(text)
    if not norm:
        return [], []
    raw_words = [re.sub(r"[^a-z0-9\-]", "", w) for w in norm.split()]
    words = [w for w in raw_words if len(w) >= 2 and w not in STOPWORDS_ID and not w.isdigit()]
    bigrams = [f"{words[i]} {words[i + 1]}" for i in range(len(words) - 1)]
    return words, [*words, *bigrams]


@lru_cache(maxsize=1)
def _load_tfidf_index():
    data = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    items = data.get("items", [])
    doc_tokens = [tokenize(it["corpus"])[1] for it in items]
    n_docs = max(1, len(doc_tokens))
    df: Counter[str] = Counter()
    for toks in doc_tokens:
        df.update(set(toks))
    idf = {term: math.log((n_docs + 1) / (freq + 1)) + 1.0 for term, freq in df.items()}

    item_vecs = []
    for it, toks in zip(items, doc_tokens):
        vec, norm = _tfidf_vector(toks, idf)
        item_vecs.append({"item": it, "vec": vec, "norm": norm, "terms": set(toks)})
    return items, idf, item_vecs


def _tfidf_vector(tokens: list[str], idf: dict[str, float]) -> tuple[dict[str, float], float]:
    if not tokens:
        return {}, 0.0
    tf = Counter(tokens)
    vec: dict[str, float] = {}
    for term, cnt in tf.items():
        w_tf = 1.0 + math.log(cnt)
        w_idf = idf.get(term, 1.35)
        vec[term] = w_tf * w_idf
    norm = math.sqrt(sum(v * v for v in vec.values()))
    return vec, norm


def _cosine(v1: dict[str, float], n1: float, v2: dict[str, float], n2: float) -> float:
    if n1 <= 0 or n2 <= 0:
        return 0.0
    dot = sum(val * v2[k] for k, val in v1.items() if k in v2)
    return dot / (n1 * n2)


def format_term_label(term: str) -> str:
    return DISPLAY_TERM_LABELS.get(term, term.title())


def analyze_interest_tfidf(minat: str, prestasi_sma: str = "", top_k_kw: int = 6, top_k_rec: int = 5) -> dict:
    """Analisis teks minat (+ prestasi_sma opsional) memakai TF-IDF & Cosine Similarity."""
    _, idf, item_vecs = _load_tfidf_index()
    uni_m, tok_m = tokenize(minat)
    uni_p, tok_p = tokenize(prestasi_sma)

    if not tok_m and not tok_p:
        return {
            "top_keywords": [],
            "keyword_scores": {},
            "recommendations": [],
            "skor_kecocokan": 0.0,
            "fokus_utama": "Belum Mengisi Minat",
        }

    # Gabungkan vektor berbobot (0.82 minat + 0.18 prestasi_sma)
    vec_m, _ = _tfidf_vector(tok_m, idf)
    vec_p, _ = _tfidf_vector(tok_p, idf)
    w_m = 0.82 if (tok_m and tok_p) else (1.0 if tok_m else 0.0)
    w_p = 0.18 if (tok_m and tok_p) else (1.0 if tok_p else 0.0)

    combined: dict[str, float] = {}
    for k in set(vec_m) | set(vec_p):
        combined[k] = w_m * vec_m.get(k, 0.0) + w_p * vec_p.get(k, 0.0)
    norm_q = math.sqrt(sum(v * v for v in combined.values()))

    # Ambil top kata kunci TF-IDF (prioritaskan unigram agar rapi sebagai tag, plus bigram relevan)
    uni_set = set(uni_m) | set(uni_p)
    ranked_kw = sorted(
        [(k, v) for k, v in combined.items() if k in uni_set or k in idf],
        key=lambda kv: (-kv[1], kv[0]),
    )
    top_keywords: list[str] = []
    keyword_scores: dict[str, float] = {}
    max_kw_val = max((v for _, v in ranked_kw), default=1.0)
    for term, val in ranked_kw:
        if " " in term:
            parts = term.split()
            if any(p in top_keywords for p in parts):
                continue
        if term not in top_keywords:
            top_keywords.append(term)
            keyword_scores[term] = round((val / max_kw_val) * 100, 1)
        if len(top_keywords) >= top_k_kw:
            break

    # Hitung Cosine Similarity ke setiap rekomendasi Lomba / UKM / Organisasi
    scored_recs = []
    for entry in item_vecs:
        sim = _cosine(combined, norm_q, entry["vec"], entry["norm"])
        if sim > 0.04:
            # Skala persentase intuitif (0-98%) dari cosine similarity TF-IDF
            pct_score = round(min(98.0, math.pow(sim, 0.38) * 95.0), 1)
            matched = [t for t in top_keywords if t in entry["terms"]]
            scored_recs.append(
                {
                    "name": entry["item"]["name"],
                    "kind": entry["item"]["kind"],
                    "score": pct_score,
                    "matched_terms": matched[:4],
                }
            )
    scored_recs.sort(key=lambda x: (-x["score"], x["name"]))
    top_recs = scored_recs[:top_k_rec]

    best_score = top_recs[0]["score"] if top_recs else (60.0 if top_keywords else 0.0)
    fokus = top_recs[0]["name"] if top_recs else ("Minat Umum: " + ", ".join(top_keywords[:3]))

    return {
        "top_keywords": top_keywords,
        "keyword_scores": keyword_scores,
        "recommendations": top_recs,
        "skor_kecocokan": best_score,
        "fokus_utama": fokus,
    }
