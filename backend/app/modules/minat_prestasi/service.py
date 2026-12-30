"""Portable pure-Python TF-IDF engine for Topik 3 (Minat & Rekomendasi).

Mengikuti pola runtime model pada branch main:
1. Membersihkan teks minat & prestasi Bahasa Indonesia dengan batas kata utuh,
   membuang klausa penyelenggara hanya pada input model tanpa mengubah teks asli.
2. Menghitung bobot TF-IDF kata (unigram + bigram) terhadap katalog lomba/UKM/HMJ.
3. Menerapkan pembobotan tetap 60% Prestasi : 40% Minat (normalisasi L2).
4. Menolak pemicu tunggal dari kata umum saja dan memisahkan Organisasi (HMJ) dari Lomba & UKM.
"""
from __future__ import annotations

from collections import Counter
from functools import lru_cache
import json
import math
import re

from backend.app.core.config import ROOT

CATALOG_PATH = ROOT / "model" / "minat_prestasi" / "topik3_catalog.json"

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
    "fakultas", "teknik", "sma", "jika", "anda", "berkaitan", "bagian", "dalamnya",
    "selama", "berkuliah", "turut", "menjadi", "anggota", "kegiatan", "bakat",
    "minat", "salah", "satu", "berbagai", "maupun", "terutama", "khususnya",
    "sekarang", "waktu", "tingkat", "menemukan", "pilihan", "berminat", "tersebut",
    "lain", "bukan", "seputar", "event", "kemahasiswaan", "beasiswa", "unit",
    "komunitas", "eksternal", "internal", "prestasi", "lomba", "kompetisi",
    "juara", "peserta", "kejuaraan", "mahasiswa", "digital", "proyek", "tim",
    "ekskul", "klub", "pelajar", "provinsi", "daerah", "nasional", "kota",
    "penyusunan", "proposal", "sistem", "berbasis", "pengelola", "karya", "produk",
    "konten", "meraih", "kelas", "tahun", "periode", "besar", "masuk", "xi", "xii",
    "disenggalarakan", "diselenggarakan", "diadakan", "sman", "smans", "umum", "antar",
}

# Kata umum tidak boleh sendirian memicu rekomendasi tanpa istilah spesifik lain
GENERIC_SOLO_WORDS = {
    "informatika", "ai", "jaringan", "matematika", "sains",
    "visual", "komunikasi", "masyarakat", "aplikasi",
}

# Sinyal prestasi sekolah umum (peringkat kelas & cerdas cermat) hanya sinyal lemah
WEAK_SIGNAL_TERMS = {"sinyal_peringkat", "sinyal_cerdas_cermat"}


def _is_weak_term(term: str) -> bool:
    parts = term.split()
    return bool(parts) and all(p in WEAK_SIGNAL_TERMS for p in parts)


def _is_generic_or_weak(term: str) -> bool:
    parts = term.split()
    return bool(parts) and all(p in GENERIC_SOLO_WORDS or p in WEAK_SIGNAL_TERMS for p in parts)


def _is_generic_only(term: str) -> bool:
    parts = term.split()
    return bool(parts) and all(p in GENERIC_SOLO_WORDS for p in parts)

# Sinonim dicocokkan sebagai KATA/FRASA UTUH dan dipetakan ke 1 istilah kanonik (dihitung sekali)
SYNONYMS: list[tuple[str, str]] = [
    ("rekayasa perangkat lunak", "rpl"),
    ("pengembangan perangkat lunak", "rpl"),
    ("software development", "rpl"),
    ("software engineering", "rpl"),
    ("perangkat lunak", "rpl"),
    ("pengembangan aplikasi permainan", "game_dev"),
    ("aplikasi permainan", "game_dev"),
    ("pengembangan game", "game_dev"),
    ("game development", "game_dev"),
    ("game mobile", "game_dev"),
    ("game dev", "game_dev"),
    ("aplikasi web", "website"),
    ("pengembangan web", "website"),
    ("web", "website"),
    ("aplikasi mobile", "mobile"),
    ("desain pengalaman pengguna", "uiux"),
    ("design ui/ux", "uiux"),
    ("design ui ux", "uiux"),
    ("desain ui/ux", "uiux"),
    ("desain ui ux", "uiux"),
    ("ui/ux", "uiux"),
    ("ui ux", "uiux"),
    ("ux design", "uiux"),
    ("desain grafis", "desain_grafis"),
    ("design grafis", "desain_grafis"),
    ("desain", "desain_grafis"),
    ("design", "desain_grafis"),
    ("pengabdian kepada masyarakat", "pengabdian_masyarakat"),
    ("pengabdian masyarakat", "pengabdian_masyarakat"),
    ("sosial media", "medsos"),
    ("media sosial", "medsos"),
    ("konten kreator", "konten medsos"),
    ("content creator", "konten medsos"),
    ("fotografi/videografi", "fotografi videografi"),
    ("karya ilmiah remaja", "kir"),
    ("karya tulis ilmiah", "kti"),
    ("palang merah remaja", "pmr"),
    ("rohani islam", "rohis"),
    ("keamanan siber", "keamanan_siber"),
    ("cyber security", "keamanan_siber"),
    ("capture the flag", "ctf"),
    ("kecerdasan buatan", "ai"),
    ("artificial intelligence", "ai"),
    ("machine learning", "machine_learning"),
    ("deep learning", "deep_learning"),
    ("data science", "data_science"),
    ("data mining", "data_mining"),
    ("penambangan data", "data_mining"),
    ("data analytics", "data_analytics"),
    ("analisis data", "data_analytics"),
    ("jaringan komputer", "jaringan"),
    ("kota cerdas", "smart_city"),
    ("smart city", "smart_city"),
    ("piranti cerdas", "iot"),
    ("internet of things", "iot"),
    ("competitive programming", "pemrograman_kompetitif"),
    ("pemrograman kompetitif", "pemrograman_kompetitif"),
    ("public speaking", "public_speaking"),
    ("pencak silat", "silat"),
    ("bulu tangkis", "badminton"),
    ("berdagang", "wirausaha"),
    ("jualan", "wirausaha"),
]

# Pola pencocokan batas kata utuh untuk tiap sinonim
_SYNONYM_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(rf"(?<![a-z0-9_]){re.escape(src)}(?![a-z0-9_])", re.I), f" {dst} ")
    for src, dst in SYNONYMS
]

# Pemetaan OSN/OSNK/OSP/KSN sesuai bidangnya
_OSN_INFORMATIKA_RE = re.compile(
    r"(?<![a-z0-9])(?:osn|osnk|osp|ksn|olimpiade)(?:\s+sains)?\s+(?:informatika|komputer|pemrograman|tik)(?![a-z0-9])",
    re.I,
)
_OSN_MATEMATIKA_RE = re.compile(
    r"(?<![a-z0-9])(?:osn|osnk|osp|ksn|olimpiade)(?:\s+sains)?\s+matematika(?![a-z0-9])",
    re.I,
)
_OSN_SAINS_RE = re.compile(
    r"(?<![a-z0-9])(?:osn|osnk|osp|ksn|olimpiade)(?:\s+sains)?\s+(fisika|kimia|biologi|astronomi|kebumian|geografi|ekonomi|ipa|ips|sains)(?![a-z0-9])",
    re.I,
)
_WEAK_RANK_RE = re.compile(
    r"(?<![a-z0-9])(?:masuk\s+)?(?:peringkat|ranking|rank)\s*(?:\d+|satu|dua|tiga|besar|umum)(?:\s+besar)?(?:\s+di\s+kelas)?|juara\s+umum(?![a-z0-9])",
    re.I,
)
_WEAK_CERDAS_CERMAT_RE = re.compile(
    r"(?<![a-z0-9])(?:cerdas\s+cermat|lct)(?![a-z0-9])",
    re.I,
)

# Hapus HANYA klausa nama penyelenggara (mis. "yang diselenggarakan oleh COMIC SAINS HMJ KIMIA UHO 2020")
# tanpa menghapus kata bidang lomba (mis. "Olimpiade Kimia")
_ORGANIZER_CLAUSE_RE = re.compile(
    r"(?:,\s*)?(?:\byang\s+)?di\s*s[ae]l[ae]ng+a?r[ae]?kan(?:\s+oleh)?\s+[^,.;\n]+|"
    r"(?:,\s*)?(?:\byang\s+)?diadakan(?:\s+oleh)?\s+[^,.;\n]+|"
    r"\boleh\s+(?:panitia|hmj|hima|himpunan|bem|ukm|mpk|osis|lpmp|comic\s+sains)\b[^,.;\n]*",
    re.I,
)

# Label tampilan rapi untuk kata kunci TF-IDF / Minat Populer (satu istilah kanonik)
DISPLAY_TERM_LABELS = {
    "rpl": "Rekayasa Perangkat Lunak (RPL)",
    "perangkat_lunak": "Rekayasa Perangkat Lunak (RPL)",
    "uiux": "UI/UX Design",
    "ux_design": "UI/UX Design",
    "desain_grafis": "Desain Grafis",
    "design": "Desain Grafis",
    "jaringan_komputer": "Jaringan Komputer",
    "jaringan": "Jaringan Komputer",
    "game_dev": "Pengembangan Game",
    "game": "Pengembangan Game",
    "kecerdasan_buatan": "Kecerdasan Buatan (AI)",
    "ai": "Kecerdasan Buatan (AI)",
    "machine_learning": "Machine Learning",
    "deep_learning": "Deep Learning",
    "data_science": "Data Science",
    "data_mining": "Data Mining",
    "data_analytics": "Data Analytics",
    "pemrograman_kompetitif": "Pemrograman Kompetitif",
    "keamanan_siber": "Keamanan Siber",
    "ctf": "Keamanan Siber (CTF)",
    "osn_informatika": "OSN/OSNK Informatika",
    "osn_matematika": "OSN/OSNK Matematika",
    "osn_sains": "OSN/Olimpiade Sains",
    "riset_ilmiah": "Riset & Karya Ilmiah",
    "aplikasi_web": "Pengembangan Web",
    "website": "Pengembangan Web",
    "aplikasi_mobile": "Aplikasi Mobile",
    "mobile": "Aplikasi Mobile",
    "smart_city": "Kota Cerdas (Smart City)",
    "piranti_cerdas": "IoT & Piranti Cerdas",
    "iot": "IoT & Robotika",
    "pengabdian_masyarakat": "Pengabdian Masyarakat",
    "fotografi": "Fotografi",
    "videografi": "Videografi",
    "medsos": "Media Sosial & Konten",
    "pemrograman": "Pemrograman & Software",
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


def strip_organizer_phrases(raw: str) -> str:
    """Hapus hanya frasa nama penyelenggara (mis. 'yang diselenggarakan oleh HMJ Kimia') tanpa mengubah kata bidang."""
    txt = clean_text(raw)
    if not txt:
        return ""
    cleaned = _ORGANIZER_CLAUSE_RE.sub(" ", txt)
    return re.sub(r"\s+", " ", cleaned).strip(" ,.;:-")


def _normalize_for_tokens(text: str) -> str:
    low = clean_text(text).lower()
    if not low:
        return ""
    low = re.sub(r"\([^)]*\)", " ", low)
    low = low.replace("/", " ").replace(",", " ").replace(";", " ").replace("•", " ")
    # Petakan OSN/OSNK sesuai bidang sebelum sinonim umum
    low = _OSN_INFORMATIKA_RE.sub(" osn_informatika pemrograman_kompetitif ", low)
    low = _OSN_MATEMATIKA_RE.sub(" osn_matematika pemrograman_kompetitif ", low)
    low = _OSN_SAINS_RE.sub(lambda m: f" osn_sains {m.group(1)} ", low)
    low = _WEAK_RANK_RE.sub(" sinyal_peringkat ", low)
    low = _WEAK_CERDAS_CERMAT_RE.sub(" sinyal_cerdas_cermat ", low)
    for pat, repl in _SYNONYM_PATTERNS:
        low = pat.sub(repl, low)
    return re.sub(r"\s+", " ", low).strip()


def tokenize(text: str) -> tuple[list[str], list[str]]:
    """Kembalikan (unigrams, unigrams+bigrams) yang sudah dibersihkan."""
    norm = _normalize_for_tokens(text)
    if not norm:
        return [], []
    raw_words = [re.sub(r"[^a-z0-9_\-]", "", w) for w in norm.split()]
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
        scale = 0.25 if _is_weak_term(term) else 1.0
        vec[term] = w_tf * w_idf * scale
    norm = math.sqrt(sum(v * v for v in vec.values()))
    return vec, norm


def _cosine(v1: dict[str, float], n1: float, v2: dict[str, float], n2: float) -> float:
    if n1 <= 0 or n2 <= 0:
        return 0.0
    dot = sum(val * v2[k] for k, val in v1.items() if k in v2)
    return dot / (n1 * n2)


_ACHIEVEMENT_SIGNAL_RE = re.compile(
    r"\b(?:juara|peringkat|rank(?:ing)?|top\s*\d+|medali|emas|perak|perunggu|finalis|semifinalis|"
    r"harapan|favorit|best|lolos|peraih|pemenang|piagam|sertifikat|beasiswa|osn|osk|osp|ksn|"
    r"o2sn|fls2n|lkti|kti|kir|pkm|gemastik|lidm|kmi|kihajar|lct|cbt|olimpiade|kompetisi|"
    r"kejuaraan|turnamen|festival|hackathon|lomba|kontes|paskibr\w*|pramuka|pmr|osis|rohis|"
    r"ketua|wakil|sekretaris|bendahara|delegasi|duta|presenter|pembicara|narasumber|panelis|"
    r"penulis|tahfidz|hafiz\w*|peserta|mewakili|perwakilan)\b",
    re.I,
)
_NEGATIVE_ONLY_RE = re.compile(
    r"^(?:tidak|tak|tdk|belum|blm|bukan|jarang|kurang|tanpa|nihil|kosong|ga|gak|nggak)\b|"
    r"\b(?:tidak\s+ada|tdk\s+ada|belum\s+ada|blm\s+ada|tidak\s+pernah|belum\s+pernah|jarang\s+(?:sekali\s+)?ada)\b",
    re.I,
)
_CATEGORY_LABEL_RE = re.compile(
    r"(?:prestasi\s+)?(?:non[\s\-]*akademik|akademik)\s*:\s*",
    re.I,
)


def extract_prestasi_items(raw: str) -> list[str]:
    """Angkat butir prestasi nyata dari teks panjang mahasiswa (untuk tampilan utuh)."""
    txt = clean_text(raw)
    if not txt:
        return []
    norm = _CATEGORY_LABEL_RE.sub("\n", txt)
    norm = re.sub(r"\s*,\s*(?:tetapi|tapi|namun|akan tetapi|melainkan)\s+", "\n", norm, flags=re.I)
    norm = re.sub(r"(?:^|\s)(\d{1,2})\.\s+", "\n", norm)
    norm = re.sub(r"(?:\r?\n|;|•)+", "\n", norm)
    norm = re.sub(r"\s+-\s+", "\n", norm)
    norm = re.sub(
        r"\.\s+(?=(?:Juara|Medali|Peraih|Peringkat|Finalis|Harapan|Lolos|OSN|OSK|KSN|Lomba|Olimpiade|Kompetisi|Kejuaraan|Mengikuti|Pernah|Meraih|Masuk|Perwakilan|Panelist|Penulis|Top\s*\d+)\b)",
        "\n",
        norm,
        flags=re.I,
    )
    out: list[str] = []
    seen: set[str] = set()
    for seg in norm.split("\n"):
        parts = re.split(
            r",(?![^()]*\))(?=\s*(?:Juara|Medali|Peraih|Peringkat|Finalis|Peserta|Lomba|KSN|OSN|OSK|O2SN|FLS2N|Harapan|Lolos|Meraih|Mengikuti|Top\s*\d+)\b)",
            seg,
            flags=re.I,
        )
        for p in parts:
            s = re.sub(r"^(?:[-–•*]+|\d{1,2}\.)\s*", "", p).strip(" .,:;-")
            if not s or s.lower() in EMPTY_MARKERS or len(s) <= 2:
                continue
            if _NEGATIVE_ONLY_RE.search(s) and not re.search(
                r"\b(?:juara|medali|peringkat|rank|top\s*\d+|finalis|lolos|pemenang|emas|perak|perunggu|harapan|favorit)\b",
                s,
                re.I,
            ):
                continue
            if not _ACHIEVEMENT_SIGNAL_RE.search(s):
                continue
            s = re.sub(r"^(?:saya\s+)?(?:pernah|perna|sudah|pernah\s+ikut|mengikuti)\s+(?=(?:juara|meraih|peringkat|lolos|finalis)\b)", "", s, flags=re.I).strip()
            s = re.sub(r"^saya\s+(?=pernah|perna|mengikuti|meraih|juara\b)", "", s, flags=re.I).strip()
            if s and s[0].islower():
                s = s[0].upper() + s[1:]
            key = s.lower()
            if s and key not in seen:
                seen.add(key)
                out.append(s)
    return out


def clean_prestasi_text(raw: str) -> str:
    """Gabungkan butir prestasi bersih untuk tampilan/ekstraksi."""
    items = extract_prestasi_items(raw)
    return "; ".join(items)


def clean_prestasi_for_model(raw: str) -> str:
    """Bersihkan teks prestasi untuk input model dengan menghapus frasa nama penyelenggara."""
    items = [strip_organizer_phrases(it) for it in extract_prestasi_items(raw)]
    cleaned = "; ".join(x for x in items if x)
    return cleaned or strip_organizer_phrases(raw)


NON_INTEREST_DISPLAY_TERMS = {
    "osis", "pramuka", "pmr", "mpk", "paskibra", "rohis", "organisasi", "ekskul", "kir",
    "remas", "bem", "hmj", "hima", "himpunan",
    "finalis", "juara", "peringkat", "peraih", "medali", "emas", "perak", "perunggu",
    "lolos", "paralel", "sertifikat", "umum", "akademik", "non_akademik",
    "kab", "kabupaten", "kota", "provinsi", "nasional", "internasional", "tingkat",
    "kendari", "uho", "sultra", "sekolah", "sma", "smk", "smp", "lks",
    "antar", "perna", "mengikut", "o2sn", "fls2n", "fls3n", "osn", "osnk", "ksn",
    "5th", "and", "sinyal_peringkat", "sinyal_cerdas_cermat",
}


def is_display_interest_term(term: str) -> bool:
    """Return True if term represents an actual interest/field rather than SMA org history or award noise."""
    t = str(term or "").strip().lower()
    if not t or t.isdigit() or len(t) < 2:
        return False
    parts = t.split()
    return not all(p in NON_INTEREST_DISPLAY_TERMS or p.isdigit() for p in parts)


def format_term_label(term: str) -> str:
    return DISPLAY_TERM_LABELS.get(term, term.replace("_", " ").title())


def analyze_interest_tfidf(minat: str, prestasi_sma: str = "", top_k_kw: int = 6, top_k_rec: int = 5) -> dict:
    """Analisis teks minat (+ prestasi) dengan bobot tetap 60% Prestasi : 40% Minat (100% Minat bila belum berprestasi)."""
    _, idf, item_vecs = _load_tfidf_index()
    clean_p = clean_prestasi_for_model(prestasi_sma)
    uni_m, tok_m = tokenize(minat)
    uni_p, tok_p = tokenize(clean_p)

    if not tok_m and not tok_p:
        return {
            "top_keywords": [],
            "keyword_scores": {},
            "recommendations": [],
            "organisasi_recommendations": [],
            "skor_kecocokan": 0.0,
            "fokus_utama": "Belum Mengisi Minat",
        }

    # Normalisasi L2 masing-masing vektor agar bobot 60% Prestasi : 40% Minat bekerja adil
    vec_m, norm_m = _tfidf_vector(tok_m, idf)
    vec_p, norm_p = _tfidf_vector(tok_p, idf)
    w_m = 0.40 if (norm_m > 0 and norm_p > 0) else (1.0 if norm_m > 0 else 0.0)
    w_p = 0.60 if (norm_m > 0 and norm_p > 0) else (1.0 if norm_p > 0 else 0.0)

    combined: dict[str, float] = {}
    for k in set(vec_m) | set(vec_p):
        um = (vec_m.get(k, 0.0) / norm_m) if norm_m > 0 else 0.0
        up = (vec_p.get(k, 0.0) / norm_p) if norm_p > 0 else 0.0
        combined[k] = w_m * um + w_p * up
    norm_q = math.sqrt(sum(v * v for v in combined.values()))

    # Ambil top kata kunci TF-IDF (kecualikan sinyal lemah internal)
    uni_set = set(uni_m) | set(uni_p)
    ranked_kw = sorted(
        [(k, v) for k, v in combined.items() if (k in uni_set or k in idf) and not _is_weak_term(k)],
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

    # Hitung Cosine Similarity, pisahkan Lomba/UKM dari Organisasi (HMJ)
    lomba_ukm_recs = []
    org_recs = []
    for entry in item_vecs:
        matched_all = [t for t in entry["vec"] if combined.get(t, 0.0) > 0]
        if not matched_all:
            continue
        # Kata umum tidak boleh sendirian memicu rekomendasi tanpa kata spesifik lain
        specific_hits = [t for t in matched_all if not _is_generic_only(t)]
        if not specific_hits:
            continue

        sim = _cosine(combined, norm_q, entry["vec"], entry["norm"])
        if sim <= 0.04:
            continue
        pct_score = round(min(98.0, math.pow(sim, 0.38) * 95.0), 1)
        # Peringkat kelas & cerdas cermat hanya sinyal lemah bila tanpa kecocokan spesifik lain
        only_weak = all(_is_generic_or_weak(t) for t in matched_all)
        if only_weak:
            pct_score = min(pct_score, 28.0)

        matched_display: list[str] = []
        seen_lbls: set[str] = set()
        src_terms = [t for t in top_keywords if t in entry["terms"]] or [
            t for t in specific_hits if not _is_weak_term(t)
        ]
        for t in src_terms:
            lbl = format_term_label(t)
            if lbl.lower() not in seen_lbls:
                seen_lbls.add(lbl.lower())
                matched_display.append(lbl)
        clean_terms = [t for t in specific_hits if not _is_weak_term(t)]

        it_meta = entry["item"]
        rec_obj = {
            "name": it_meta["name"],
            "kind": it_meta["kind"],
            "score": pct_score,
            "matched_terms": (clean_terms or specific_hits)[:4],
            "matched_labels": matched_display[:4],
            "url": it_meta.get("url", ""),
            "url_verified": bool(it_meta.get("url_verified", True)),
            "url_note": it_meta.get("url_note", ""),
        }
        if it_meta["kind"] == "Organisasi":
            org_recs.append(rec_obj)
        else:
            lomba_ukm_recs.append(rec_obj)

    lomba_ukm_recs.sort(key=lambda x: (-x["score"], x["name"]))
    org_recs.sort(key=lambda x: (-x["score"], x["name"]))
    top_recs = lomba_ukm_recs[:top_k_rec]
    lomba_top3 = [r for r in lomba_ukm_recs if r["kind"] == "Lomba"][:3]
    ukm_top3 = [r for r in lomba_ukm_recs if r["kind"] == "UKM"][:3]

    best_score = top_recs[0]["score"] if top_recs else (45.0 if top_keywords else 0.0)
    fokus = top_recs[0]["name"] if top_recs else ("Minat Umum: " + ", ".join(top_keywords[:3]) if top_keywords else "Belum Mengisi Minat")

    return {
        "top_keywords": top_keywords,
        "keyword_scores": keyword_scores,
        "recommendations": top_recs,
        "lomba_recommendations": lomba_top3,
        "ukm_recommendations": ukm_top3,
        "organisasi_recommendations": org_recs[:3],
        "skor_kecocokan": best_score,
        "fokus_utama": fokus,
    }
