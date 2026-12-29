import re
import urllib.parse
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd

# Profil publik terverifikasi untuk penguji lintas prodi (tanpa NIP fiktif)
VERIFIED_PROFILES: Dict[str, Any] = {
    "asrul sani": {
        "asal_prodi": "S1 Matematika / FMIPA UHO (Penguji Lintas Prodi)",
        "bidang_keilmuan": "Biomathematics, Mathematical Modeling, Dynamical System, Numerical Simulation",
        "kelompok_keahlian": "Lintas Prodi - Matematika Terapan (FMIPA)",
        "kode_kk": "EXT",
        "sinta_id": "257162",
        "google_scholar_url": "https://scholar.google.com/citations?user=Tz2_u44AAAAJ&hl=en",
        "sinta_url": "https://sinta.kemdiktisaintek.go.id/authors/profile/257162",
        "catatan_verifikasi": (
            "Terverifikasi melalui Google Scholar & SINTA ID 257162 sebagai dosen Matematika "
            "FMIPA UHO (Matematika Terapan: pemodelan stokastik/Bayesian, biomatematika, simulasi numerik)."
        ),
    },
    "muhammad nadzirin anshari": {
        "asal_prodi": "S1 Teknik Elektro / D3 Elektronika UHO (Penguji Lintas Prodi)",
        "bidang_keilmuan": "Teknik Elektro, Internet of Things (IoT), Multimedia, Teknik Komputer",
        "kelompok_keahlian": "Lintas Prodi - Teknik Elektro (FT)",
        "kode_kk": "EXT",
        "sinta_id": "5972893",
        "sinta_score_3yr": 527,
        "google_scholar_url": "https://scholar.google.com/citations?user=pV7dEi4AAAAJ",
        "sinta_url": "https://sinta.kemdiktisaintek.go.id/authors/profile/5972893",
    },
    "masykur kimsan": {
        "asal_prodi": "S1 Teknik Kelautan / Teknik Sipil UHO (Penguji Lintas Prodi)",
        "bidang_keilmuan": "Structural Engineering, Dynamics of Structures, Earthquake Engineering",
        "kelompok_keahlian": "Lintas Prodi - Teknik Sipil & Kelautan (FT)",
        "kode_kk": "EXT",
        "sinta_id": "6099205",
        "sinta_score_3yr": 201,
        "google_scholar_url": "https://scholar.google.com/citations?user=XeT5NuUAAAAJ&hl=en",
        "sinta_url": "https://sinta.kemdiktisaintek.go.id/authors/profile/6099205",
    },
    "lukas kano mangalla": {
        "asal_prodi": "S1 Teknik Mesin UHO (Penguji Lintas Prodi)",
        "bidang_keilmuan": "Energy Conversion, Fluid Dynamics & Heat Transfer, Renewable Energy",
        "kelompok_keahlian": "Lintas Prodi - Teknik Mesin (FT)",
        "kode_kk": "EXT",
        "sinta_id": "6002210",
        "sinta_score_3yr": 482,
        "google_scholar_url": "https://scholar.google.com/citations?user=ckP49oMAAAAJ&hl=en",
        "sinta_url": "https://sinta.kemdiktisaintek.go.id/authors/profile/6002210",
    },
    "erich nov putra razak": {
        "nama_dosen": "Erich Nov Putra Razak, S.T., M.Eng.",
        "asal_prodi": "S1 Teknik Sipil UHO (Penguji Lintas Prodi)",
        "bidang_keilmuan": "Teknik Sipil, Hidrologi, Hidrolika, Sistem Geospasial",
        "kelompok_keahlian": "Lintas Prodi - Teknik Sipil (FT)",
        "kode_kk": "EXT",
        "sinta_id": "6890928",
        "sinta_score_3yr": 35,
        "google_scholar_url": "https://scholar.google.com/citations?user=4-dlDGQAAAAJ&hl=en",
        "sinta_url": "https://sinta.kemdiktisaintek.go.id/authors/profile/6890928",
    },
}

LECTURER_ALIASES: Dict[str, str] = {
    "lm fid aksara": "l m fid aksara",
    "l m fid aksara": "l m fid aksara",
    "lm bahtiar aksara": "la ode muhammad bahtiar aksara",
    "laode muhammad bahtiar aksara": "la ode muhammad bahtiar aksara",
    "l m bahtiar aksara": "la ode muhammad bahtiar aksara",
    "laode muh golok jaya": "la ode muhammad golok jaya",
    "lm golok jaya": "la ode muhammad golok jaya",
    "la ode muh golok jaya": "la ode muhammad golok jaya",
    "laode mull golok jaya": "la ode muhammad golok jaya",
    "la ode mull golok jaya": "la ode muhammad golok jaya",
    "muh ihsan sarita": "muhammad ihsan sarita",
    "muh yamin": "muhammad yamin",
    "m yamin": "muhammad yamin",
    "muhammad nadzirin anshari nur": "muhammad nadzirin anshari",
}

ACADEMIC_TITLE_PATTERNS = [
    r"\bprof\.?\b", r"\bdr\.?\b", r"\bir\.?\b", r"\bh\.?\b", r"\bhj\.?\b",
    r"\bdra\.?\b", r"\bdrs\.?\b", r"\bph\.?\s*d\.?\b",
    r"\bs\.?\s*kom\.?\b", r"\bs\.?\s*korn\.?\b", r"\bm\.?\s*kom\.?\b", r"\bm\.?\s*kom\b",
    r"\bs\.?\s*t\.?\b", r"\bm\.?\s*t\.?\b", r"\bm\.?\s*ta\.?\b",
    r"\bm\.?\s*eng\.?\b", r"\bs\.?\s*si\.?\b", r"\bm\.?\s*si\.?\b",
    r"\bm\.?\s*sc\.?\b", r"\bm\.?\s*m\.?\s*s\.?\s*i\.?\b", r"\bm\.?\s*m\.?\s*si\.?\b", r"\bmm\.?\s*si\.?\b", r"\bmmsi\b",
    r"\bm\.?\s*cs\.?\b", r"\bm\.?\s*a\.?\b",
    r"\bs\.?\s*pd\.?\b", r"\bm\.?\s*pd\.?\b",
    r"\bs\.?\s*e\.?\b", r"\bm\.?\s*m\.?\b", r"\bs\.?\s*sos\.?\b",
    r"\bs\.?\s*h\.?\b", r"\bm\.?\s*h\.?\b", r"\bm\.?\s*stat\.?\b",
    r"\bm\.?\s*ti\.?\b", r"\bs\.?\s*ti\.?\b", r"\bs\.?\s*inf\.?\b",
    r"\bst\b", r"\bmt\b", r"\bssi\b", r"\bmsi\b", r"\bmsc\b", r"\bphd\b",
    r"\bmta\b", r"\bma\b", r"\bspd\b", r"\bmpd\b", r"\bskom\b", r"\bmkom\b",
    r"\bmeng\b", r"\bmcs\b", r"\bapt\b", r"\bs\.?\s*farm\.?\b",
    r"\bs\.?\s*pi\.?\b", r"\bm\.?\s*p\.?\b", r"\bipm\b", r"\bipk\b", r"\bipu\b",
]
_TITLE_RE = re.compile("|".join(ACADEMIC_TITLE_PATTERNS), flags=re.IGNORECASE)


def normalize_lecturer_key(raw_name: str) -> str:
    if raw_name is None or (isinstance(raw_name, float) and pd.isna(raw_name)):
        return ""
    s = str(raw_name).strip()
    s = re.sub(r"[.,;:/()]+", " ", s)
    s = _TITLE_RE.sub(" ", s)
    s = re.sub(r"[^a-zA-Z\s]", " ", s.lower())
    s = re.sub(r"\s+", " ", s).strip()
    s = LECTURER_ALIASES.get(s, s)
    return LECTURER_ALIASES.get(" ".join(s.split()), " ".join(s.split()))


def build_scholar_search_url(name: str, scholar_url: Optional[str] = None) -> Optional[str]:
    if scholar_url and "citations?" in str(scholar_url):
        return str(scholar_url).strip()
    key = normalize_lecturer_key(name)
    if key in VERIFIED_PROFILES and VERIFIED_PROFILES[key].get("google_scholar_url"):
        return VERIFIED_PROFILES[key]["google_scholar_url"]
    return None


def build_sinta_search_url(name: str, sinta_id: Optional[str] = None, sinta_url: Optional[str] = None) -> Optional[str]:
    if sinta_url and "/authors/profile/" in str(sinta_url):
        return str(sinta_url).strip()
    if sinta_id and str(sinta_id).strip():
        return f"https://sinta.kemdiktisaintek.go.id/authors/profile/{str(sinta_id).strip()}"
    key = normalize_lecturer_key(name)
    if key in VERIFIED_PROFILES:
        if VERIFIED_PROFILES[key].get("sinta_url"):
            return VERIFIED_PROFILES[key]["sinta_url"]
        if VERIFIED_PROFILES[key].get("sinta_id"):
            return f"https://sinta.kemdiktisaintek.go.id/authors/profile/{VERIFIED_PROFILES[key]['sinta_id']}"
    return None


def sanitize_profile_url(url: Optional[str], kind: str) -> Optional[str]:
    if not url:
        return None
    s = str(url).strip()
    if not s or "?q=" in s or "&q=" in s:
        return None
    if kind == "scholar" and "citations?" not in s:
        return None
    if kind == "sinta" and "/authors/profile/" not in s:
        return None
    return s


def extract_angkatan_from_nim(nim: Optional[str]) -> Optional[int]:
    if not nim or (isinstance(nim, float) and pd.isna(nim)):
        return None
    s = str(nim).strip().upper()
    m = re.match(r"^[A-Z]\d[A-Z]\d(\d{2})\d+$", s)
    if m:
        yy = int(m.group(1))
        yr = 2000 + yy if yy <= 35 else 1900 + yy
        if 1995 <= yr <= 2030:
            return yr
    m2 = re.search(r"(19\d{2}|20[0-2]\d)", s)
    return int(m2.group(1)) if m2 else None


def extract_year(value) -> Optional[int]:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    s = str(value).strip()
    if not s or s.lower() in {"nan", "none", "nat", "-", ""}:
        return None
    m = re.search(r"((?:19|20)\d{2})", s)
    if m:
        y = int(m.group(1))
        if 1995 <= y <= 2035:
            return y
    return None


def extract_kk_code(kelompok_keahlian: str, id_tema: str = "") -> str:
    if id_tema and "-" in str(id_tema):
        prefix = str(id_tema).split("-")[0].strip().upper()
        if prefix:
            return prefix
    if not kelompok_keahlian:
        return "LAIN"
    m = re.search(r"\(([A-Z0-9]{2,6})\)", str(kelompok_keahlian))
    if m:
        return m.group(1)
    words = [
        w[0].upper()
        for w in str(kelompok_keahlian).split()
        if w and w[0].isalpha() and w.lower() not in {"dan", "untuk", "di"}
    ]
    return "".join(words[:4]) or "LAIN"


def split_person_list(raw_val) -> List[str]:
    if raw_val is None or (isinstance(raw_val, float) and pd.isna(raw_val)):
        return []
    s = str(raw_val).strip()
    if not s or s.lower() in {"nan", "none", "-"}:
        return []
    return [p.strip() for p in re.split(r"[\n;]+", s) if p.strip() and p.strip() != "-"]


def clean_nip(raw_nip) -> Optional[str]:
    if raw_nip is None or (isinstance(raw_nip, float) and pd.isna(raw_nip)):
        return None
    s = str(raw_nip).strip()
    if not s or s.lower() in {"nan", "none", "-"}:
        return None
    if re.match(r"^\d+\.0+$", s):
        s = s.split(".")[0]
    if "e+" in s.lower():
        try:
            s = f"{int(float(s))}"
        except Exception:
            pass
    digits = re.sub(r"\D", "", s)
    return digits if len(digits) >= 8 else (s or None)


KATA_BAKU = [
    "rancang bangun", "perancangan", "rancangan", "pembangunan", "pengembangan",
    "implementasi", "penerapan", "pemanfaatan", "analisis", "aplikasi", "sistem",
    "studi kasus", "studi", "berbasis", "menggunakan", "metode", "algoritma",
    "teknik", "model", "untuk", "pada", "dalam", "terhadap", "guna", "dengan",
    "di", "yang",
]
_POLA_BAKU = re.compile(
    r"\b(?:" + "|".join(sorted(map(re.escape, KATA_BAKU), key=len, reverse=True)) + r")\b"
)
_TEPI = {"dan", "atau", "serta", "sebagai", "oleh", "ke", "dari"}

SINONIM = [
    (r"internet of things", "iot"),
    (r"convolutional neural networks?", "cnn"),
    (r"k[- ]nearest neighbou?rs?", "knn"),
    (r"k[- ]means", "kmeans"),
    (r"support vector machines?", "svm"),
    (r"natural language processing", "nlp"),
    (r"sistem pendukung keputusan", "spk"),
    (r"simple additive weighting?", "saw"),
    (r"random forest", "randomforest"),
    (r"deep learning", "deeplearning"),
    (r"machine learning", "machinelearning"),
    (r"sistem informasi geografis", "gis"),
    (r"web ?gis", "webgis"),
]

_P_PLATFORM = re.compile(
    r"\bberbasis\b(.*?)(?=\b(?:menggunakan|dengan metode|dengan algoritma|metode|algoritma|untuk|pada|dengan)\b|$)"
)
_P_METODE = re.compile(
    r"\b(?:dengan menggunakan|menggunakan metode|menggunakan algoritma|menggunakan|dengan metode|dengan algoritma|metode|algoritma)\b(.*)$"
)
_P_DEPAN2 = re.compile(
    r"^(?:penerapan|implementasi)\s+(?!sistem\b|aplikasi\b|rancang\b|website\b|web\b)(.+?)\s+(?:pada|untuk|dalam|terhadap|guna)\s+(.+)$"
)
_P_DEPAN = re.compile(
    r"^(?:penerapan|implementasi|analisis|perancangan|pembangunan|pengembangan)?\s*(?:metode|algoritma|teknik)\s+(.+?)\s+(?:pada|untuk|dalam|terhadap|guna)\s+(.+)$"
)


def clean_text(text) -> str:
    if text is None or (isinstance(text, float) and pd.isna(text)):
        return ""
    s = str(text).lower().replace("\n", " ").replace("\r", " ")
    s = re.sub(r"[^\w\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def bersih_dasar(t: str) -> str:
    t = str(t or "").lower().replace("\n", " ").replace("\r", " ")
    t = re.sub(r"\(?\s*studi\s+kasus\b.*$", " ", t)
    t = re.sub(r"\b(?:di\s+)?(?:kota|kabupaten|kecamatan|desa|kelurahan|provinsi)\s+[a-z]+\b", " ", t)
    t = re.sub(r"\b(?:sulawesi tenggara|sultra|kendari)\b", " ", t)
    t = re.sub(r"[^\w\s]", " ", t).replace("_", " ")
    t = re.sub(r"\b(\w+)(?:\s+\1\b)+", r"\1", t)
    return re.sub(r"\s+", " ", t).strip()


def normalisasi_sinonim(t: str) -> str:
    for pola, ganti in SINONIM:
        t = re.sub(pola, ganti, t)
    return re.sub(r"\b(\w+)(?:\s+\1\b)+", r"\1", t)


def bersih_judul_kemiripan(judul: str) -> str:
    """Bersihkan judul untuk perbandingan kemiripan utama: hapus lokasi, studi kasus, dan kata baku."""
    t = bersih_dasar(judul)
    t = normalisasi_sinonim(t)
    t = _hapus_baku(t)
    return re.sub(r"\s+", " ", t).strip()


def _hapus_baku(t: str) -> str:
    t = _POLA_BAKU.sub(" ", t)
    tok = t.split()
    while tok and tok[0] in _TEPI:
        tok.pop(0)
    while tok and tok[-1] in _TEPI:
        tok.pop()
    return " ".join(tok)


def pecah_judul(judul: str) -> Dict[str, str]:
    penuh = bersih_dasar(judul)
    t = penuh
    platform = ""
    m = _P_PLATFORM.search(t)
    if m:
        platform = m.group(1).strip()
        t = (t[:m.start()] + " " + t[m.end():]).strip()
    metode, objek = "", t
    m = _P_DEPAN.match(t) or _P_DEPAN2.match(t)
    if m:
        metode, objek = m.group(1), m.group(2)
    else:
        m = _P_METODE.search(t)
        if m:
            metode, objek = m.group(1), t[:m.start()]
    objek, metode, platform = _hapus_baku(objek), _hapus_baku(metode), _hapus_baku(platform)
    if not objek:
        objek = _hapus_baku(penuh) or penuh
    inti = (objek + " " + metode).strip()
    return {
        "objek": objek,
        "metode": metode,
        "platform": platform,
        "inti": inti,
        "inti_tfidf": normalisasi_sinonim(inti),
    }


def safe_read_table(path) -> Optional[pd.DataFrame]:
    p = Path(path)
    from backend.app.core.dataset_loader import source_frame
    from_workbook = source_frame(p)
    if from_workbook is not None:
        return from_workbook
    if not p.exists():
        return None
    if p.suffix.lower() in {".xlsx", ".xls"}:
        try:
            df = pd.read_excel(p)
            df.columns = df.columns.astype(str).str.replace("\ufeff", "").str.strip()
            return df
        except Exception:
            return None
    try:
        with open(p, "rb") as f:
            hdr = f.read(4)
        if hdr == b"PK\x03\x04":
            df = pd.read_excel(p)
            df.columns = df.columns.astype(str).str.replace("\ufeff", "").str.strip()
            return df
    except Exception:
        pass
    for enc in ("utf-8-sig", "utf-8", "latin-1", "cp1252"):
        try:
            df = pd.read_csv(p, sep=None, engine="python", encoding=enc, on_bad_lines="skip")
            df.columns = df.columns.astype(str).str.replace("\ufeff", "").str.strip()
            return df
        except Exception:
            continue
    return None
