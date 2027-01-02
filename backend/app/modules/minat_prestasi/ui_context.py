"""Stage-1 UI/UX data & flexible interest-mapping state for the 5-Topic TI UHO Portal.

Memetakan teks minat bebas mahasiswa (IT maupun di luar IT seperti media sosial,
fotografi, videografi, bisnis, seni, olahraga) menjadi kata kunci + saran arah
pengembangan, lomba, UKM, dan divisi organisasi kampus — tanpa memaksa kotak 6 bidang.
"""
from __future__ import annotations

from collections import Counter
import csv
from datetime import datetime, timezone
import io
import json
import re

from backend.app.core.config import ROOT as ROOT_DIR
from backend.app.core.database import student_rows
from .service import analyze_interest_tfidf, clean_prestasi_text, extract_prestasi_items, format_term_label, is_display_interest_term


MINAT_COHORT_MIN = 2023
MINAT_COHORT_MAX = 2026
_ARSIP_MINAT_CACHE: list[dict] | None = None
_ARSIP_PRESTASI_CACHE: list[dict] | None = None


def _load_arsip_prestasi_alumni() -> list[dict]:
    """Load static 2017-2021 alumni achievement archive (isolated from active student rows)."""
    global _ARSIP_PRESTASI_CACHE
    if _ARSIP_PRESTASI_CACHE is not None:
        return [dict(r) for r in _ARSIP_PRESTASI_CACHE]
    path = ROOT_DIR / "data" / "minat_prestasi" / "arsip_prestasi_alumni_2017_2021.csv"
    rows: list[dict] = []
    if path.is_file():
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            for idx, r in enumerate(csv.DictReader(f), 1):
                nim = str(r.get("nim") or "").strip().upper()
                nama = str(r.get("nama_mahasiswa") or "").strip()
                keg = str(r.get("nama_kegiatan") or "").strip()
                if not nim or not keg:
                    continue
                ang_raw = str(r.get("angkatan") or "").strip()
                thn_raw = str(r.get("tahun") or "").strip()
                ang = int(ang_raw) if ang_raw.isdigit() else _extract_year(nim)
                thn = int(thn_raw) if thn_raw.isdigit() else 2021
                bukti = str(r.get("bukti_keikutsertaan") or "").strip()
                rows.append(
                    {
                        "id": f"arsip-{idx}",
                        "nim": nim,
                        "nama_mahasiswa": nama or nim,
                        "no_hp": "",
                        "wa_url": "",
                        "angkatan": ang,
                        "tahun": thn,
                        "jenis_prestasi": str(r.get("jenis_prestasi") or "Akademik").strip(),
                        "tingkat": str(r.get("tingkat") or "Nasional").strip(),
                        "nama_kegiatan": keg,
                        "tempat_pelaksanaan": "",
                        "waktu_kegiatan": str(thn),
                        "prestasi_diraih": str(r.get("prestasi_diraih") or "Finalis").strip(),
                        "nama_pembimbing": "",
                        "jenjang_prestasi": "Saat Kuliah",
                        "surat_tugas": "",
                        "bukti_keikutsertaan": bukti,
                        "tautan_bukti": bukti,
                        "sertifikat": "",
                        "status_verifikasi": "Arsip Alumni",
                        "catatan_verifikasi": "",
                        "semester": 0,
                    }
                )
    _ARSIP_PRESTASI_CACHE = rows
    return [dict(r) for r in rows]


def _load_arsip_minat_2022_base() -> list[dict]:
    """Load and classify static 2022 interest archive once into memory."""
    global _ARSIP_MINAT_CACHE
    if _ARSIP_MINAT_CACHE is not None:
        return [dict(r) for r in _ARSIP_MINAT_CACHE]
    path = ROOT_DIR / "data" / "minat_prestasi" / "arsip_minat_2022.csv"
    rows: list[dict] = []
    if path.is_file():
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f):
                nim = str(r.get("nim") or "").strip().upper()
                if not nim:
                    continue
                kw = str(r.get("minat") or "").strip()
                prs_sma = str(r.get("prestasi_sma") or "").strip()
                hp = _normalize_hp(str(r.get("no_hp") or ""))
                kat, skor, recs_list, top_kw = preview_classify_text(kw, clean_prestasi_text(prs_sma))
                pra_items = extract_prestasi_items(prs_sma)
                ang_raw = str(r.get("angkatan") or "2022").strip()
                rows.append(
                    {
                        "nim": nim,
                        "nama": str(r.get("nama_mahasiswa") or nim).strip(),
                        "angkatan": int(ang_raw) if ang_raw.isdigit() else 2022,
                        "status_default": str(r.get("status_mahasiswa") or "Lulus").strip() or "Lulus",
                        "no_hp": hp,
                        "wa_url": format_wa_url(hp),
                        "minat": kw,
                        "keyword_minat": kw,
                        "prestasi_sma": prs_sma,
                        "prestasi_sma_items": pra_items,
                        "prestasi_kuliah": [],
                        "prestasi_pra_kuliah": [],
                        "kategori_utama": kat or "Belum Mengisi Minat",
                        "skor_kecocokan": skor if kw else None,
                        "top_keywords": top_kw,
                        "top_keyword_labels": [
                            {"term": t, "label": format_term_label(t)} for t in top_kw if is_display_interest_term(t)
                        ],
                        "recommendations": recs_list,
                        "sumber_input": "Arsip Angkatan 2022",
                        "lomba_top": (recs_list[0]["name"] if recs_list else kat),
                    }
                )
    _ARSIP_MINAT_CACHE = rows
    return [dict(r) for r in rows]


def active_student_map(c) -> dict[str, dict]:
    """Return active students keyed by NIM (in students AND operational status_mahasiswa == 'aktif')."""
    return {
        x["nim"]: x
        for x in student_rows(c, operational=True)
        if str(x.get("status_mahasiswa") or "").strip().lower() == "aktif"
    }

TOPICS_CATALOG = [
    {
        "name": "Pengembangan Web, Mobile & Software",
        "keywords": ["web", "website", "react", "next", "laravel", "fastapi", "backend", "frontend", "fullstack", "mobile", "flutter", "android", "coding", "software", "aplikasi", "pemrograman", "python", "java", "javascript", "game"],
        "lomba": ["Gemastik — Pengembangan Perangkat Lunak", "PKM-KC (Karsa Cipta)", "Hackathon Nasional"],
        "ukm": ["Komunitas Coding & Developer TI UHO", "Kelompok Studi Rekayasa Perangkat Lunak"],
        "hmj": ["HMJ Teknik Informatika FT UHO", "Divisi Pengembangan Karya & Ristek HMJ"],
    },
    {
        "name": "UI/UX Design & Produk Digital",
        "keywords": ["ui", "ux", "ui/ux", "figma", "design", "desain", "wireframe", "prototype", "prototyping", "product design", "canva", "ilustrasi", "grafis"],
        "lomba": ["Gemastik — Desain Pengalaman Pengguna (UX)", "LIDM — Inovasi Materi Digital", "Kompetisi UI/UX Mahasiswa Nasional"],
        "ukm": ["Komunitas UI/UX & Desain Digital TI UHO", "Klub Desain Produk & Kreatif Kampus"],
        "hmj": ["Divisi Kreatif & Desain HMJ Teknik Informatika", "BEM Fakultas Teknik UHO"],
    },
    {
        "name": "AI, Data Science & Computer Vision",
        "keywords": ["ai", "kecerdasan buatan", "machine learning", "deep learning", "data science", "data", "analytics", "analisis data", "computer vision", "nlp", "python", "kaggle", "llm", "chatbot"],
        "lomba": ["Gemastik — Penambangan Data / AI", "Satria Data Kemendikbudristek", "Kaggle / Compfest AI Challenge"],
        "ukm": ["Kelompok Studi AI & Data Science UHO", "UKM Riset & Inovasi Teknologi"],
        "hmj": ["HMJ Teknik Informatika FT UHO", "Tim Riset KCV Prodi TI"],
    },
    {
        "name": "Jaringan Komputer, Cloud & Keamanan Siber",
        "keywords": ["jaringan", "network", "mikrotik", "cisco", "cyber", "cyber security", "keamanan siber", "ctf", "pentest", "linux", "cloud", "devops", "server", "sysadmin", "docker"],
        "lomba": ["Gemastik — Keamanan Siber (CTF)", "ASEAN Cyber Shield / NetRiders", "Lomba Infrastruktur Jaringan"],
        "ukm": ["Komunitas Cyber Security & Linux TI UHO", "Laboratorium Jaringan & KBJ"],
        "hmj": ["Tim Cyber & Infrastruktur Kampus", "HMJ Teknik Informatika FT UHO"],
    },
    {
        "name": "IoT, Robotika & Sistem Tertanam",
        "keywords": ["iot", "internet of things", "robot", "robotika", "arduino", "esp32", "sensor", "mikrokontroler", "embedded", "otomasi", "mqtt", "hardware", "drone", "elektro"],
        "lomba": ["Kontes Robot Indonesia (KRI)", "Lomba IoT & Embedded System Nasional", "PKM-KI (Karya Inovatif)"],
        "ukm": ["Komunitas Robotika & IoT UHO", "Laboratorium Embedded & Sistem Cerdas"],
        "hmj": ["Tim Riset IoT & Otomasi FT UHO", "HMJ Teknik Informatika FT UHO"],
    },
    {
        "name": "Media Kreatif, Foto, Video & Media Sosial",
        "keywords": ["media sosial", "sosmed", "konten", "content creator", "tiktok", "instagram", "youtube", "videografi", "video", "fotografi", "foto", "kamera", "editing", "premiere", "capcut", "sinematografi", "broadcast", "humas", "jurnalistik"],
        "lomba": ["LIDM — Divisi Video Digital Pendidikan", "PEKSIMINAS — Fotografi & Seni Media", "Festival Film Pendek & Konten Kreatif Mahasiswa"],
        "ukm": ["UKM Fotografi, Sinematografi & Jurnalistik UHO", "Komunitas Konten Kreator & Media Digital"],
        "hmj": ["Divisi Kominfo, Media & Publikasi HMJ TI", "Tim Media Kreatif BEM Fakultas Teknik"],
    },
    {
        "name": "Riset, Karya Tulis Ilmiah & PKM",
        "keywords": ["riset", "penelitian", "kti", "karya tulis", "esai", "essay", "lkti", "pkm", "pimnas", "pilmapres", "jurnal", "ilmiah", "debat"],
        "lomba": ["PIMNAS — PKM Riset / Gagasan Tertulis", "PILMAPRES (Mahasiswa Berprestasi)", "LKTI & Kompetisi Debat Mahasiswa"],
        "ukm": ["UKM Penalaran & Riset Ilmiah UHO", "Forum Studi Ilmiah Mahasiswa TI"],
        "hmj": ["Divisi Keilmuan & Penalaran HMJ TI", "Klinik PKM Fakultas Teknik"],
    },
    {
        "name": "Kewirausahaan, Bisnis & Startup Digital",
        "keywords": ["bisnis", "wirausaha", "kewirausahaan", "startup", "p2mw", "jualan", "marketing", "digital marketing", "umkm", "manajemen", "produk", "ecommerce", "kuliner"],
        "lomba": ["P2MW (Program Pembinaan Mahasiswa Wirausaha)", "PKM-K (Kewirausahaan)", "Kompetisi Business Plan & Startup"],
        "ukm": ["Inkubator Kewirausahaan Mahasiswa UHO", "Komunitas Digital Marketing & Startup TI"],
        "hmj": ["Divisi Dana Usaha & Kewirausahaan HMJ TI", "BEM Fakultas Teknik UHO"],
    },
    {
        "name": "Seni, Olahraga & Kepemimpinan Organisasi",
        "keywords": ["seni", "musik", "tari", "teater", "olahraga", "futsal", "basket", "badminton", "bulu tangkis", "voli", "esport", "esports", "organisasi", "bem", "hmj", "kepemimpinan", "public speaking", "mc", "relawan", "volunteer"],
        "lomba": ["PEKSIMINAS (Seni & Musik)", "POMNAS / Liga Olahraga Mahasiswa", "Kompetisi Esports & Public Speaking"],
        "ukm": ["UKM Olahraga & UKM Seni UHO", "Komunitas Public Speaking & Volunteer Kampus"],
        "hmj": ["HMJ Teknik Informatika FT UHO", "BEM Fakultas Teknik UHO"],
    },
]

FALLBACK_TOPIC = {
    "name": "Eksplorasi Minat Lintas Bidang",
    "lomba": ["PKM-PM (Pengabdian) / PKM-K", "Kompetisi Kreatif Lintas Disiplin"],
    "ukm": ["UKM Minat Bakat & Komunitas Mahasiswa UHO"],
    "hmj": ["HMJ Teknik Informatika FT UHO", "BEM Fakultas Teknik UHO"],
}

_TOPIC_BY_NAME = {t["name"]: t for t in TOPICS_CATALOG} | {FALLBACK_TOPIC["name"]: FALLBACK_TOPIC}

_SAMPLE_INTERESTS = [
    ("pengembangan web react backend fastapi dan aplikasi mobile flutter", "Proyek aplikasi kasir & portal web", "Ekskul Komputer & IT", "Juara 2 Lomba Web Pelajar", "Pengembangan Web, Mobile & Software"),
    ("ui ux design figma desain produk digital dan prototyping aplikasi", "Tim desain antarmuka aplikasi lomba", "Desain Grafis & Multimedia", "Juara 1 Poster Digital", "UI/UX Design & Produk Digital"),
    ("machine learning computer vision python analisis data kecerdasan buatan", "Proyek klasifikasi citra daun kakao", "Olimpiade Komputer & Klub Sains", "Finalis OSN Informatika Provinsi", "AI, Data Science & Computer Vision"),
    ("cyber security jaringan komputer linux mikrotik cloud server", "Asisten praktikum Jaringan Komputer", "Komunitas Jaringan & Linux", "", "Jaringan Komputer, Cloud & Keamanan Siber"),
    ("internet of things mikrokontroler esp32 sensor robotika otomasi cerdas", "Tim Riset Sensor & IoT Kampus", "Ekskul Robotika & Elektronika", "Peserta Kontes Robot Pelajar", "IoT, Robotika & Sistem Tertanam"),
    ("videografi fotografi editing capcut premiere kelola media sosial konten kreatif", "Tim dokumentasi & media sosial kegiatan prodi", "Ekskul Sinematografi & Jurnalistik", "Juara 1 Video Pendek Pelajar", "Media Kreatif, Foto, Video & Media Sosial"),
    ("karya tulis ilmiah pkm riset penelitian mahasiswa dan esai teknologi", "Tim Penyusunan Proposal PKM-RE", "Karya Ilmiah Remaja (KIR)", "Juara 3 LKTI Tingkat Provinsi", "Riset, Karya Tulis Ilmiah & PKM"),
    ("kewirausahaan startup digital digital marketing p2mw bisnis produk lokal", "Pengelola usaha produk digital mahasiswa", "OSIS Bidang Kewirausahaan", "", "Kewirausahaan, Bisnis & Startup Digital"),
    ("futsal bulu tangkis organisasi himpunan mahasiswa public speaking musik", "Pengurus HMJ Teknik Informatika", "OSIS & Ekskul Olahraga", "Juara 2 Turnamen Futsal Antar SMA", "Seni, Olahraga & Kepemimpinan Organisasi"),
]


def _normalize_hp(raw: str) -> str:
    digits = re.sub(r"\D", "", str(raw or ""))
    if digits.startswith("62"):
        digits = "0" + digits[2:]
    return digits


def format_wa_url(raw: str) -> str:
    digits = re.sub(r"\D", "", str(raw or ""))
    if len(digits) < 8:
        return ""
    if digits.startswith("0"):
        digits = "62" + digits[1:]
    return f"https://wa.me/{digits}"


def _extract_year(waktu: str) -> int:
    s = str(waktu or "").strip()
    m = re.search(r"(20\d{2})", s)
    if m:
        return int(m.group(1))
    if len(s) == 8 and s.isdigit():
        return int(s[4:8])
    return 2026


def ensure_topic_tables(c) -> None:
    c.executescript(
        """
        CREATE TABLE IF NOT EXISTS topic3_minat (
            nim TEXT PRIMARY KEY,
            nama_mahasiswa TEXT DEFAULT '',
            angkatan INTEGER DEFAULT 2026,
            no_hp TEXT DEFAULT '',
            keyword_minat TEXT NOT NULL,
            pengalaman_kuliah TEXT DEFAULT '',
            minat_sma TEXT DEFAULT '',
            prestasi_sma TEXT DEFAULT '',
            kategori_utama TEXT NOT NULL,
            skor_kecocokan REAL DEFAULT 0,
            distribusi_json TEXT DEFAULT '{}',
            top_keywords_json TEXT DEFAULT '[]',
            sumber_input TEXT DEFAULT 'Portal Mahasiswa',
            updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS topic3_prestasi (
            id INTEGER PRIMARY KEY,
            nim TEXT NOT NULL,
            nama_mahasiswa TEXT NOT NULL,
            no_hp TEXT DEFAULT '',
            angkatan INTEGER NOT NULL,
            tahun INTEGER DEFAULT 2026,
            jenis_prestasi TEXT NOT NULL,
            tingkat TEXT NOT NULL,
            nama_kegiatan TEXT NOT NULL,
            tempat_pelaksanaan TEXT NOT NULL,
            waktu_kegiatan TEXT NOT NULL,
            prestasi_diraih TEXT NOT NULL,
            nama_pembimbing TEXT DEFAULT '',
            jenjang_prestasi TEXT DEFAULT 'Saat Kuliah',
            surat_tugas TEXT DEFAULT '',
            bukti_keikutsertaan TEXT DEFAULT '',
            tautan_bukti TEXT DEFAULT '',
            sertifikat TEXT DEFAULT '',
            status_verifikasi TEXT DEFAULT 'Menunggu Verifikasi Kajur',
            catatan_verifikasi TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS topic3_invites (
            token TEXT PRIMARY KEY,
            target_scope TEXT NOT NULL,
            label TEXT NOT NULL,
            created_by TEXT NOT NULL,
            is_active INTEGER DEFAULT 1,
            created_at TEXT NOT NULL,
            form_mode TEXT DEFAULT 'minat'
        );
        CREATE TABLE IF NOT EXISTS topic3_beasiswa (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nim TEXT NOT NULL,
            nama_mahasiswa TEXT NOT NULL,
            nama_beasiswa TEXT NOT NULL,
            penyelenggara TEXT NOT NULL,
            tahun_mulai INTEGER NOT NULL,
            tahun_selesai INTEGER,
            besaran_per_tahun INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS topic3_arsip_minat (
            nim TEXT PRIMARY KEY,
            nama_mahasiswa TEXT NOT NULL,
            angkatan INTEGER NOT NULL DEFAULT 2022,
            status_mahasiswa TEXT DEFAULT 'Lulus',
            no_hp TEXT DEFAULT '',
            keyword_minat TEXT NOT NULL,
            prestasi_sma TEXT DEFAULT '',
            kategori_utama TEXT DEFAULT '',
            skor_kecocokan REAL DEFAULT 0,
            distribusi_json TEXT DEFAULT '[]',
            top_keywords_json TEXT DEFAULT '[]',
            updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS topic3_arsip_prestasi (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nim TEXT NOT NULL,
            nama_mahasiswa TEXT NOT NULL,
            angkatan INTEGER NOT NULL,
            tahun INTEGER NOT NULL,
            jenis_prestasi TEXT NOT NULL DEFAULT 'Akademik',
            tingkat TEXT NOT NULL DEFAULT 'Nasional',
            nama_kegiatan TEXT NOT NULL,
            prestasi_diraih TEXT NOT NULL,
            bukti_keikutsertaan TEXT DEFAULT '',
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS integrated_migrations (
            name TEXT PRIMARY KEY
        );
        """
    )
    cols = {r["name"] for r in c.execute("PRAGMA table_info(topic3_invites)").fetchall()}
    if "form_mode" not in cols:
        c.execute("ALTER TABLE topic3_invites ADD COLUMN form_mode TEXT DEFAULT 'minat'")
    p_cols = {r["name"] for r in c.execute("PRAGMA table_info(topic3_prestasi)").fetchall()}
    if "tautan_bukti" not in p_cols:
        c.execute("ALTER TABLE topic3_prestasi ADD COLUMN tautan_bukti TEXT DEFAULT ''")
    c.execute("UPDATE topic3_invites SET form_mode='minat' WHERE form_mode IS NULL OR form_mode='' OR form_mode='minat_prestasi'")
    if c.execute("SELECT 1 FROM topic3_invites WHERE token='ti-uho-minat-2026'").fetchone() and c.execute("SELECT COUNT(*) FROM topic3_invites WHERE form_mode='prestasi'").fetchone()[0] == 0:
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        c.execute(
            """INSERT OR IGNORE INTO topic3_invites (token, target_scope, label, created_by, is_active, created_at, form_mode)
            VALUES (?,?,?,?,?,?,?)""",
            ("ti-uho-prestasi-2026", "Semua Mahasiswa TI UHO", "Tautan Resmi Pelaporan Prestasi TI UHO", "Admin / Kajur TI", 0, now, "prestasi"),
        )
    c.execute("UPDATE topic3_invites SET target_scope='Semua Mahasiswa TI UHO' WHERE target_scope='Semua Mahasiswa TI (Aktif & Maba)'")
    if not c.execute("SELECT 1 FROM integrated_migrations WHERE name='t3-arsip-alumni-v1'").fetchone():
        now_seed = datetime.now(timezone.utc).isoformat(timespec="seconds")
        for r in _load_arsip_minat_2022_base():
            c.execute(
                """INSERT INTO topic3_arsip_minat(nim, nama_mahasiswa, angkatan, status_mahasiswa, no_hp, keyword_minat, prestasi_sma, kategori_utama, skor_kecocokan, distribusi_json, top_keywords_json, updated_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(nim) DO NOTHING""",
                (
                    r["nim"],
                    r["nama"],
                    int(r.get("angkatan") or 2022),
                    r.get("status_default") or "Lulus",
                    r.get("no_hp") or "",
                    r.get("keyword_minat") or "",
                    r.get("prestasi_sma") or "",
                    r.get("kategori_utama") or "",
                    r.get("skor_kecocokan") or 0.0,
                    json.dumps(r.get("recommendations") or [], ensure_ascii=False),
                    json.dumps(r.get("top_keywords") or [], ensure_ascii=False),
                    now_seed,
                ),
            )
        if c.execute("SELECT COUNT(*) FROM topic3_arsip_prestasi").fetchone()[0] == 0:
            for r in _load_arsip_prestasi_alumni():
                c.execute(
                    """INSERT INTO topic3_arsip_prestasi(nim, nama_mahasiswa, angkatan, tahun, jenis_prestasi, tingkat, nama_kegiatan, prestasi_diraih, bukti_keikutsertaan, created_at)
                       VALUES(?,?,?,?,?,?,?,?,?,?)""",
                    (
                        r["nim"],
                        r["nama_mahasiswa"],
                        int(r.get("angkatan") or 2018),
                        int(r.get("tahun") or 2021),
                        r.get("jenis_prestasi") or "Akademik",
                        r.get("tingkat") or "Nasional",
                        r["nama_kegiatan"],
                        r["prestasi_diraih"],
                        r.get("bukti_keikutsertaan") or "",
                        now_seed,
                    ),
                )
        c.execute("INSERT INTO integrated_migrations VALUES('t3-arsip-alumni-v1') ON CONFLICT(name) DO NOTHING")
    # Seed only once, through the central application migration.


def _seed_preview_topic3(c) -> None:
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    minat_csv = ROOT_DIR / "data" / "minat_prestasi" / "topik3_minat_2022_simulasi.csv"
    minat_rows = []
    if minat_csv.is_file():
        from backend.app.core.dataset_loader import source_csv_rows
        for idx, row in enumerate(source_csv_rows(minat_csv)):
                nim = str(row.get("nim") or "").strip().upper()
                minat_txt = str(row.get("minat") or "").strip()
                prs_sma = str(row.get("prestasi_sma") or "").strip()
                if not nim or not minat_txt or not c.execute("SELECT 1 FROM students WHERE nim=?",(nim,)).fetchone():
                    continue
                ang = str(row.get("angkatan") or "").strip()
                res = analyze_interest_tfidf(minat_txt, prs_sma)
                sumber = "Data Angkatan 2022" if ang == "2022" else "Simulasi"
                hp = ""
                minat_rows.append(
                    (
                        nim,
                        hp,
                        minat_txt,
                        "",
                        "",
                        prs_sma,
                        res["fokus_utama"],
                        res["skor_kecocokan"],
                        json.dumps(res["recommendations"], ensure_ascii=False),
                        json.dumps(res["top_keywords"], ensure_ascii=False),
                        sumber,
                        now,
                    )
                )
    else:
        students = c.execute("SELECT nim, cohort, data FROM students ORDER BY cohort DESC, nim").fetchall()
        for idx, r in enumerate(students):
            if idx >= 320 and r["cohort"] < 2025:
                continue
            kw_text, pengalaman, sma_minat, sma_prs, _ = _SAMPLE_INTERESTS[idx % len(_SAMPLE_INTERESTS)]
            res = analyze_interest_tfidf(kw_text, sma_prs)
            hp = ""
            sumber = "Tautan Undangan Minat" if r["cohort"] == 2026 and idx % 2 == 0 else "Simulasi"
            minat_rows.append(
                (
                    r["nim"],
                    hp,
                    kw_text,
                    pengalaman if r["cohort"] <= 2025 else "",
                    sma_minat,
                    sma_prs if idx % 3 == 0 else "",
                    res["fokus_utama"],
                    res["skor_kecocokan"],
                    json.dumps(res["recommendations"], ensure_ascii=False),
                    json.dumps(res["top_keywords"], ensure_ascii=False),
                    sumber,
                    now,
                )
            )
    if minat_rows:
        c.executemany(
            """INSERT OR IGNORE INTO topic3_minat
            (nim, no_hp, keyword_minat, pengalaman_kuliah, minat_sma, prestasi_sma, kategori_utama, skor_kecocokan, distribusi_json, top_keywords_json, sumber_input, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
            minat_rows,
        )

    if c.execute("SELECT COUNT(*) FROM topic3_prestasi").fetchone()[0] == 0:
        prestasi_csv = ROOT_DIR / "data" / "minat_prestasi" / "topik3_prestasi_2022_simulasi.csv"
        prs_rows = []
        if prestasi_csv.is_file():
            from backend.app.core.dataset_loader import source_csv_rows
            for row in source_csv_rows(prestasi_csv):
                    nim = str(row.get("nim") or "").strip().upper()
                    keg = str(row.get("nama_kegiatan") or "").strip()
                    if not nim or not keg or not c.execute("SELECT 1 FROM students WHERE nim=?",(nim,)).fetchone():
                        continue
                    ang_raw = str(row.get("angkatan") or "2022").strip()
                    ang = int(ang_raw) if ang_raw.isdigit() else 2022
                    wkt = str(row.get("waktu_kegiatan") or "2022").strip()
                    prs_rows.append(
                        (
                            nim,
                            str(row.get("nama_mahasiswa") or nim).strip(),
                            "",
                            ang,
                            _extract_year(wkt),
                            str(row.get("jenis_prestasi") or "Akademik").strip(),
                            str(row.get("tingkat") or "Provinsi").strip(),
                            keg,
                            str(row.get("tempat_pelaksanaan") or "").strip(),
                            wkt,
                            str(row.get("prestasi_diraih") or "").strip(),
                            str(row.get("nama_pembimbing") or "").strip(),
                            str(row.get("jenjang_prestasi") or "Saat Kuliah").strip(),
                            "",
                            "",
                            "",
                            str(row.get("status_verifikasi") or "Menunggu Verifikasi Kajur").strip(),
                            "",
                            now,
                        )
                    )
        else:
            students = c.execute("SELECT nim, cohort, data FROM students ORDER BY cohort DESC, nim").fetchall()
            prestasi_samples = [
                ("Akademik", "Nasional", "GEMASTIK XVII — Divisi Pengembangan Perangkat Lunak", "Universitas Indonesia / Daring", "2025-09-18", 2025, "Finalis", "Rizal Adi Saputra, S.T., M.Kom.", "Saat Kuliah", "contoh_st_gemastik.pdf", "https://prestasi.uho.ac.id/gemastik-ti", "contoh_sertif_gemastik.pdf", "Terverifikasi Kajur"),
                ("Akademik", "Nasional", "PKM-KC — Sistem Cerdas Pemantauan Kampus", "Kemendikbudristek", "2025-08-24", 2025, "Juara 2", "Isnawaty, S.Si., MT.", "Saat Kuliah", "contoh_st_pkm.pdf", "https://prestasi.uho.ac.id/pkm-kc", "contoh_sertif_pkm.pdf", "Menunggu Verifikasi Kajur"),
                ("Non Akademik", "Provinsi", "LIDM — Video Digital & Desain UI/UX Inovatif", "Kendari", "2025-05-12", 2025, "Juara 1", "Asa Hari Wibowo", "Saat Kuliah", "contoh_st_uiux.pdf", "https://prestasi.uho.ac.id/lidm-kendari", "contoh_sertif_uiux.pdf", "Terverifikasi Kajur"),
                ("Akademik", "Nasional", "Hackathon AI Kampus Merdeka", "Jakarta / Daring", "2025-11-10", 2025, "Juara 3", "L.M. Fid Aksara, S.Kom., M.Kom.", "Saat Kuliah", "contoh_st_hack.pdf", "https://prestasi.uho.ac.id/hackathon-ai", "contoh_sertif_hack.pdf", "Menunggu Verifikasi Kajur"),
                ("Non Akademik", "Internasional", "ASEAN University Creative Media & Tech Fest", "Kuala Lumpur / Daring", "2026-02-05", 2026, "Juara Harapan", "Adha Mashur Sajiah, M.Eng.", "Saat Kuliah", "contoh_st_asean.pdf", "https://prestasi.uho.ac.id/asean-fest", "contoh_sertif_asean.pdf", "Terverifikasi Kajur"),
            ]
            for i, st in enumerate(students[:18]):
                d = json.loads(st["data"])
                tpl = prestasi_samples[i % len(prestasi_samples)]
                jenis, tingkat, keg, tmp, wkt, thn, cap, pemb, jenjang, st_doc, bukti, sertif, status = tpl
                eff_thn = max(int(thn), int(st["cohort"] or thn))
                eff_wkt = f"{eff_thn}{wkt[4:]}" if len(wkt) >= 4 else str(eff_thn)
                hp = ""
                prs_rows.append(
                    (st["nim"], d["nama_mahasiswa"], hp, st["cohort"], eff_thn, jenis, tingkat, keg, tmp, eff_wkt, cap, pemb, jenjang, st_doc, bukti, sertif, status, "", now)
                )
        if prs_rows:
            c.executemany(
                """INSERT INTO topic3_prestasi
                (nim, nama_mahasiswa, no_hp, angkatan, tahun, jenis_prestasi, tingkat, nama_kegiatan, tempat_pelaksanaan, waktu_kegiatan, prestasi_diraih, nama_pembimbing, jenjang_prestasi, surat_tugas, bukti_keikutsertaan, sertifikat, status_verifikasi, catatan_verifikasi, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                prs_rows,
            )

    c.execute(
        """INSERT OR IGNORE INTO topic3_invites (token, target_scope, label, created_by, is_active, created_at, form_mode)
        VALUES (?,?,?,?,?,?,?)""",
        ("ti-uho-minat-2026", "Semua Mahasiswa TI UHO", "Tautan Resmi Pengisian Minat Mahasiswa TI UHO", "Admin / Kajur TI", 0, now, "minat"),
    )
    c.execute(
        """INSERT OR IGNORE INTO topic3_invites (token, target_scope, label, created_by, is_active, created_at, form_mode)
        VALUES (?,?,?,?,?,?,?)""",
        ("ti-uho-prestasi-2026", "Semua Mahasiswa TI UHO", "Tautan Resmi Pelaporan Prestasi TI UHO", "Admin / Kajur TI", 0, now, "prestasi"),
    )


def preview_classify_text(text: str, prestasi_sma: str = "") -> tuple[str, float, list[dict], list[str]]:
    """Analisis minat berbasis TF-IDF + daftar rekomendasi berskor (tanpa pengkotakan bidang)."""
    res = analyze_interest_tfidf(text, prestasi_sma)
    return res["fokus_utama"], res["skor_kecocokan"], res["recommendations"], res["top_keywords"]


def build_recommendations(kat: str, dist) -> dict:
    if isinstance(dist, list):
        lomba = [r["name"] for r in dist if r.get("kind") == "Lomba"]
        ukm = [r["name"] for r in dist if r.get("kind") == "UKM"]
        hmj = [r["name"] for r in dist if r.get("kind") == "Organisasi"]
        return {"items": dist, "lomba": lomba, "ukm": ukm, "hmj": hmj, "sekunder": None}
    rec = _TOPIC_BY_NAME.get(kat, FALLBACK_TOPIC)
    sorted_others = sorted([(k, float(v or 0)) for k, v in (dist or {}).items() if k != kat and float(v or 0) > 0], key=lambda x: -x[1])
    sec = None
    if sorted_others:
        sec_kat = sorted_others[0][0]
        sec_rec = _TOPIC_BY_NAME.get(sec_kat, FALLBACK_TOPIC)
        sec = {"kategori": sec_kat, "lomba": sec_rec["lomba"][:2], "ukm": sec_rec["ukm"][:1]}
    return {"items": [], "lomba": rec["lomba"], "ukm": rec["ukm"], "hmj": rec["hmj"], "sekunder": sec}


def _csv_name_matches(csv_name: str, db_name: str) -> bool:
    cn = re.sub(r"[^a-z0-9\s]", " ", (csv_name or "").casefold()).strip()
    dn = re.sub(r"[^a-z0-9\s]", " ", (db_name or "").casefold()).strip()
    if not cn or not dn:
        return True
    c_compact = re.sub(r"\s+", "", cn)
    d_compact = re.sub(r"\s+", "", dn)
    if c_compact == d_compact or c_compact in d_compact or d_compact in c_compact:
        return True
    c_toks = {t for t in cn.split() if len(t) >= 3}
    d_toks = {t for t in dn.split() if len(t) >= 3}
    if c_toks & d_toks:
        return True
    from difflib import SequenceMatcher
    for ct in cn.split():
        for dt in dn.split():
            if len(ct) >= 4 and len(dt) >= 4 and SequenceMatcher(None, ct, dt).ratio() >= 0.78:
                return True
    return SequenceMatcher(None, c_compact, d_compact).ratio() >= 0.65


def import_csv_minat_rows(c, raw_bytes: bytes, return_detail: bool = False):
    ensure_topic_tables(c)
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    count = 0
    skipped = 0
    mismatches: list[str] = []
    for row in reader:
        low_map = {str(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        nim = re.sub(r"\s+", "", (low_map.get("nim") or low_map.get("nomor pendaftaran") or "").upper())
        kw = low_map.get("minat") or low_map.get("keyword_minat") or low_map.get("bidang minat") or ""
        if not nim or not kw or kw in ("-", "—", "n/a", "N/A") or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim):
            skipped += 1
            continue
        hp = _normalize_hp(low_map.get("no_hp") or low_map.get("no hp") or low_map.get("whatsapp") or "")
        nama_csv = (low_map.get("nama_mahasiswa") or low_map.get("nama") or "").strip()
        ang_raw = str(low_map.get("angkatan") or "").strip()
        ident = c.execute("SELECT nim, data, cohort FROM students WHERE upper(nim)=?", (nim,)).fetchone()
        if ident:
            nim = ident["nim"]
            db_name = json.loads(ident["data"])["nama_mahasiswa"]
            if nama_csv and not _csv_name_matches(nama_csv, db_name):
                skipped += 1
                mismatches.append(f"{nim}: {nama_csv} ≠ {db_name}")
                continue
            nama_mhs = db_name
            ang_val = ident["cohort"]
        else:
            nama_mhs = nama_csv or nim
            ang_val = int(ang_raw) if ang_raw.isdigit() and 2018 <= int(ang_raw) <= 2035 else _extract_year(nim)
        prestasi_sma = low_map.get("prestasi_sma") or low_map.get("prestasi saat sma") or ""
        kuliah_rows = c.execute(
            "SELECT nama_kegiatan, prestasi_diraih, tingkat FROM topic3_prestasi WHERE nim=? AND jenjang_prestasi='Saat Kuliah' AND status_verifikasi LIKE 'Terverifikasi%'",
            (nim,),
        ).fetchall()
        kuliah_txt = "; ".join(f"{r['prestasi_diraih']} {r['nama_kegiatan']} ({r['tingkat']})" for r in kuliah_rows)
        combined_p = "; ".join(x for x in (clean_prestasi_text(prestasi_sma), kuliah_txt) if x)
        kat, skor, recs, top_kw = preview_classify_text(kw, combined_p)
        c.execute(
            """INSERT INTO topic3_minat(nim, nama_mahasiswa, angkatan, no_hp, keyword_minat, pengalaman_kuliah, minat_sma, prestasi_sma, kategori_utama, skor_kecocokan, distribusi_json, top_keywords_json, sumber_input, updated_at)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT(nim) DO UPDATE SET
                 nama_mahasiswa=COALESCE(NULLIF(excluded.nama_mahasiswa,''),topic3_minat.nama_mahasiswa),
                 angkatan=excluded.angkatan,
                 no_hp=COALESCE(NULLIF(excluded.no_hp,''),topic3_minat.no_hp),
                 keyword_minat=excluded.keyword_minat,
                 prestasi_sma=excluded.prestasi_sma,
                 kategori_utama=excluded.kategori_utama,
                 skor_kecocokan=excluded.skor_kecocokan,
                 distribusi_json=excluded.distribusi_json,
                 top_keywords_json=excluded.top_keywords_json,
                 sumber_input='Import CSV Kajur',
                 updated_at=excluded.updated_at""",
            (nim, nama_mhs, ang_val, hp, kw, "", "", prestasi_sma, kat, skor, json.dumps(recs, ensure_ascii=False), json.dumps(top_kw, ensure_ascii=False), "Import CSV Kajur", now),
        )
        count += 1
    if return_detail:
        return count, skipped, mismatches
    return count


def import_csv_prestasi_rows(c, raw_bytes: bytes, actor_role: str = "kajur", sync_fn=None, return_detail: bool = False):
    """Import achievement CSV rows into topic3_prestasi (skipping duplicates and NIM-name mismatches)."""
    ensure_topic_tables(c)
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    created = 0
    skipped = 0
    mismatches: list[str] = []
    tingkat_map = {"internasional": "Internasional", "nasional": "Nasional", "provinsi": "Provinsi", "regional": "Provinsi", "lokal": "Lokal"}
    valid_status = {"Menunggu Verifikasi Kajur", "Terverifikasi Kajur", "Terverifikasi Admin Prodi", "Tercatat (Pra-Kuliah)", "Ditolak"}

    for row in reader:
        low_map = {str(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        nim = re.sub(r"\s+", "", (low_map.get("nim") or "").upper())
        kegiatan = (low_map.get("nama_kegiatan") or low_map.get("nama lomba") or "").strip()
        capaian = (low_map.get("prestasi_diraih") or low_map.get("capaian") or low_map.get("juara") or "").strip()
        if not nim or not kegiatan or not capaian or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim):
            skipped += 1
            continue

        nama_csv = (low_map.get("nama_mahasiswa") or low_map.get("nama") or "").strip()
        ident = c.execute("SELECT nim, data, cohort FROM students WHERE upper(nim)=?", (nim,)).fetchone()
        if ident:
            nim = ident["nim"]
            db_name = json.loads(ident["data"])["nama_mahasiswa"]
            if nama_csv and not _csv_name_matches(nama_csv, db_name):
                skipped += 1
                mismatches.append(f"{nim}: {nama_csv} ≠ {db_name}")
                continue
            nama_mhs = db_name
            ang_val = ident["cohort"]
        else:
            nama_mhs = nama_csv or nim
            ang_raw = str(low_map.get("angkatan") or "").strip()
            ang_val = int(ang_raw) if ang_raw.isdigit() and 2018 <= int(ang_raw) <= 2035 else _extract_year(nim)

        hp = _normalize_hp(low_map.get("no_hp") or low_map.get("no hp / wa") or low_map.get("whatsapp") or "")
        jenjang = (low_map.get("jenjang_prestasi") or low_map.get("jenjang") or "Saat Kuliah").strip()
        if jenjang.lower() in ("sma", "saat sma", "pra-kuliah", "pra kuliah", "sebelum kuliah"):
            jenjang = "Saat SMA"
        else:
            jenjang = "Saat Kuliah"

        jenis = (low_map.get("jenis_prestasi") or low_map.get("jenis") or "Akademik").strip()
        jenis = "Non Akademik" if "non" in jenis.lower() else "Akademik"
        t_raw = (low_map.get("tingkat") or "Nasional").strip()
        tingkat = tingkat_map.get(t_raw.lower(), t_raw)
        tempat = (low_map.get("tempat_pelaksanaan") or low_map.get("tempat") or low_map.get("penyelenggara") or "—").strip()
        waktu = (low_map.get("waktu_kegiatan") or low_map.get("waktu") or "2026").strip()
        pembimbing = (low_map.get("nama_pembimbing") or low_map.get("pembimbing") or "").strip()
        bukti = (
            low_map.get("bukti_keikutsertaan")
            or low_map.get("link_bukti_keikutsertaan")
            or low_map.get("link_bukti")
            or ""
        ).strip()
        if bukti and not bukti.startswith(("https://", "http://")):
            bukti = ""
        tahun_raw = str(low_map.get("tahun") or "").strip()
        tahun = int(tahun_raw) if tahun_raw.isdigit() else _extract_year(waktu)

        if jenjang != "Saat Kuliah" or tahun < ang_val:
            skipped += 1
            continue

        sem_raw = str(low_map.get("semester") or "").strip()
        if sem_raw.isdigit() and 1 <= int(sem_raw) <= 20:
            sem = int(sem_raw)
        else:
            sem = max(1, min(14, (tahun - ang_val) * 2 + 1))

        default_status = "Menunggu Verifikasi Kajur"
        status = (low_map.get("status_verifikasi") or default_status).strip()
        if status not in valid_status:
            status = default_status
        if status == "Terverifikasi Kajur" and actor_role not in ("admin", "kajur"):
            status = "Terverifikasi Admin Prodi"

        dup = c.execute(
            "SELECT id FROM topic3_prestasi WHERE upper(nim)=? AND lower(nama_kegiatan)=lower(?) AND lower(prestasi_diraih)=lower(?) AND waktu_kegiatan=?",
            (nim, kegiatan, capaian, waktu),
        ).fetchone()
        if dup:
            skipped += 1
            continue

        catatan = (low_map.get("catatan_verifikasi") or low_map.get("catatan") or "").strip()

        c.execute(
            """INSERT INTO topic3_prestasi(nim,nama_mahasiswa,no_hp,angkatan,tahun,jenis_prestasi,tingkat,nama_kegiatan,tempat_pelaksanaan,waktu_kegiatan,prestasi_diraih,nama_pembimbing,jenjang_prestasi,surat_tugas,bukti_keikutsertaan,sertifikat,status_verifikasi,catatan_verifikasi,created_at)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (nim, nama_mhs, hp, ang_val, tahun, jenis, tingkat, kegiatan, tempat, waktu, capaian, pembimbing, jenjang, "", bukti, "", status, catatan, now),
        )
        pid = c.execute("SELECT MAX(id) FROM topic3_prestasi WHERE nim=?", (nim,)).fetchone()[0]
        c.execute("INSERT INTO integrated_reports(id,semester) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET semester=excluded.semester", (pid, sem))
        if status.startswith("Terverifikasi") and sync_fn:
            row_db = c.execute("SELECT * FROM topic3_prestasi WHERE id=?", (pid,)).fetchone()
            if row_db:
                sync_fn(c, dict(row_db))
        created += 1
    if return_detail:
        return created, skipped, mismatches
    return created, skipped


def build_topic3_kajur_context(c, query_params) -> dict:
    ensure_topic_tables(c)
    view_raw = (query_params.get("view") or "").strip().lower()
    view_mode = "alumni" if view_raw == "alumni" else "aktif"
    q = (query_params.get("q") or "").strip().lower()
    tag_filter = (query_params.get("tag") or "").strip().lower()
    rec_filter = (query_params.get("rec") or query_params.get("kategori") or "").strip()
    year_filter = (query_params.get("year") or "").strip()
    status_filter = (query_params.get("status") or "").strip()
    mhs_status_filter = (query_params.get("mhs_status") or "").strip()
    prestasi_filter = (query_params.get("prestasi") or "").strip()
    sumber_filter = (query_params.get("sumber") or "").strip()
    sort_by = (query_params.get("sort") or "angkatan_desc").strip()

    all_stu_by_nim = {x["nim"]: x for x in student_rows(c, operational=True)}
    act_map = {
        nim_k: st
        for nim_k, st in active_student_map(c).items()
        if MINAT_COHORT_MIN <= int(st.get("angkatan") or 0) <= MINAT_COHORT_MAX
    }
    minat_map = {
        r["nim"]: dict(r)
        for r in c.execute(
            """SELECT nim, no_hp, keyword_minat, pengalaman_kuliah, minat_sma, prestasi_sma,
                      kategori_utama, skor_kecocokan, distribusi_json, top_keywords_json, sumber_input, updated_at
               FROM topic3_minat"""
        ).fetchall()
    }

    combined_items = []
    for st in act_map.values():
        nim_k = st["nim"]
        mr = minat_map.get(nim_k, {})
        combined_items.append(
            {
                "nim": nim_k,
                "nama": st.get("nama_mahasiswa", nim_k),
                "angkatan": st.get("angkatan"),
                "is_aktif": True,
                "advisor": st.get("pembimbing_akademik") or "—",
                "ipk": st.get("ipk_sem4"),
                "no_hp": mr.get("no_hp") or "",
                "keyword_minat": mr.get("keyword_minat") or "",
                "prestasi_sma": mr.get("prestasi_sma") or "",
                "kategori_utama": mr.get("kategori_utama") or "",
                "skor_kecocokan": mr.get("skor_kecocokan"),
                "distribusi_json": mr.get("distribusi_json"),
                "top_keywords_json": mr.get("top_keywords_json"),
                "sumber_input": mr.get("sumber_input") or "—",
            }
        )

    prestasi_by_nim: dict[str, dict[str, list[dict]]] = {}
    for pr in c.execute(
        """SELECT p.id, p.nim, p.tahun, p.jenis_prestasi, p.tingkat, p.nama_kegiatan,
                  p.tempat_pelaksanaan, p.waktu_kegiatan, p.prestasi_diraih, p.nama_pembimbing,
                  p.jenjang_prestasi, p.surat_tugas, p.bukti_keikutsertaan, p.tautan_bukti, p.sertifikat,
                  p.status_verifikasi, p.catatan_verifikasi, COALESCE(ir.semester, 0) AS semester
           FROM topic3_prestasi p
           LEFT JOIN integrated_reports ir ON ir.id = p.id
           ORDER BY p.id DESC"""
    ).fetchall():
        pdict = dict(pr)
        if pdict["nim"] not in act_map:
            continue
        bucket = prestasi_by_nim.setdefault(pdict["nim"], {"kuliah": [], "pra": []})
        if str(pdict.get("jenjang_prestasi") or "") == "Saat Kuliah":
            bucket["kuliah"].append(pdict)
        else:
            bucket["pra"].append(pdict)

    records = []
    pop_kw_students: dict[str, set[str]] = {}
    pop_kw_rep_term: dict[str, str] = {}
    pop_rec1_counter: Counter[tuple[str, str]] = Counter()
    pop_rec2_counter: Counter[tuple[str, str]] = Counter()
    pop_lomba1_counter: Counter[tuple[str, str]] = Counter()
    pop_lomba2_counter: Counter[tuple[str, str]] = Counter()
    pop_ukm1_counter: Counter[tuple[str, str]] = Counter()
    pop_ukm2_counter: Counter[tuple[str, str]] = Counter()
    sources_set: set[str] = set()
    filled_count = 0
    aktif_count = 0
    aktif_filled = 0
    bibit_unclaimed = 0
    aktif_strong_match = 0
    aktif_berprestasi_kuliah = 0
    cat_pool: set[str] = set()
    kpi_mhs_count = 0
    kpi_scope_filled = 0
    kpi_prestasi_awal = 0
    kpi_berprestasi_kuliah = 0
    kpi_kw_counter: Counter[str] = Counter()
    cohort_set: set[int] = set()
    talents = []
    for r in combined_items:
        cohort_set.add(int(r["angkatan"] or 2026))
        has_minat = bool(r["keyword_minat"])
        top_kw = json.loads(r["top_keywords_json"]) if (has_minat and r["top_keywords_json"]) else []
        raw_dist = json.loads(r["distribusi_json"]) if (has_minat and r["distribusi_json"]) else []
        recs_list = raw_dist if isinstance(raw_dist, list) else []
        if has_minat:
            filled_count += 1
            if r["sumber_input"]:
                sources_set.add(r["sumber_input"])
        hp = r["no_hp"] or ""
        kat = r["kategori_utama"] or ""
        pb = prestasi_by_nim.get(r["nim"], {"kuliah": [], "pra": []})
        is_aktif = bool(r["is_aktif"])
        pra_items = extract_prestasi_items(r["prestasi_sma"] or "")
        has_pra = bool(pra_items or pb["pra"])
        has_kuliah = bool(pb["kuliah"])
        has_kuliah_ver = any(str(x.get("status_verifikasi") or "").startswith("Terverifikasi") for x in pb["kuliah"])
        is_bibit = is_aktif and has_pra and not has_kuliah
        is_strong = is_aktif and has_minat and float(r["skor_kecocokan"] or 0) >= 60.0
        if is_aktif:
            aktif_count += 1
            if has_minat:
                aktif_filled += 1
            if is_bibit:
                bibit_unclaimed += 1
            if is_strong:
                aktif_strong_match += 1
            if has_kuliah_ver:
                aktif_berprestasi_kuliah += 1
        rec = {
            "nim": r["nim"],
            "nama": r["nama"],
            "angkatan": r["angkatan"],
            "is_aktif": is_aktif,
            "is_bibit": is_bibit,
            "has_pra": has_pra,
            "has_kuliah_ver": has_kuliah_ver,
            "advisor": r["advisor"],
            "ipk": r["ipk"],
            "no_hp": hp,
            "wa_url": format_wa_url(hp),
            "minat": r["keyword_minat"] or "",
            "keyword_minat": r["keyword_minat"] or "",
            "prestasi_sma": r["prestasi_sma"] or "",
            "prestasi_sma_items": pra_items,
            "prestasi_kuliah": pb["kuliah"],
            "prestasi_pra_kuliah": pb["pra"],
            "kategori_utama": kat or "Belum Mengisi Minat",
            "skor_kecocokan": r["skor_kecocokan"],
            "top_keywords": top_kw,
            "top_keyword_labels": [{"term": t, "label": format_term_label(t)} for t in top_kw if is_display_interest_term(t)],
            "recommendations": recs_list,
            "rekomendasi": build_recommendations(kat, raw_dist) if has_minat else None,
            "sumber_input": r["sumber_input"] or "—",
            "lomba_top": (recs_list[0]["name"] if recs_list else (kat if has_minat else "")),
        }
        all_lomba_ukm = [it for it in recs_list if it.get("kind") != "Organisasi"]
        for it in all_lomba_ukm[:1]:
            if it.get("name"):
                cat_pool.add(it["name"])
        if len(talents) < 6 and has_minat and hp:
            talents.append(rec)
        if status_filter == "sudah" and not has_minat:
            continue
        if status_filter == "belum" and has_minat:
            continue
        if (status_filter == "aktif" or mhs_status_filter == "aktif") and not is_aktif:
            continue
        if status_filter == "bibit" and not is_bibit:
            continue
        if status_filter == "kandidat" and not is_strong:
            continue
        if prestasi_filter == "punya" and not (has_kuliah_ver or has_pra):
            continue
        if prestasi_filter == "kuliah" and not has_kuliah_ver:
            continue
        if prestasi_filter == "pra" and not has_pra:
            continue
        if prestasi_filter == "belum" and (has_kuliah_ver or has_pra):
            continue
        if year_filter and str(rec["angkatan"]) != year_filter:
            continue
        if sumber_filter and rec["sumber_input"] != sumber_filter:
            continue
        if tag_filter and tag_filter not in [t.lower() for t in top_kw] and format_term_label(tag_filter).lower() not in [format_term_label(t).lower() for t in top_kw]:
            continue
        if rec_filter and rec_filter not in [x.get("name", "") for x in recs_list] and rec["kategori_utama"] != rec_filter:
            continue
        if q:
            from backend.app.shared.phone_utils import match_phone_query
            nim_match = rec["nim"].lower().startswith(q) or (
                rec["no_hp"] and (q in rec["no_hp"].lower() or match_phone_query(rec["no_hp"], q))
            )
            name_match = bool(re.search(rf"(?<![a-z0-9]){re.escape(q)}(?![a-z0-9])", rec["nama"].lower()))
            topic_hay = " ".join(
                [
                    rec["minat"],
                    rec["prestasi_sma"],
                    " ".join(top_kw),
                    " ".join(format_term_label(t) for t in top_kw),
                    " ".join(x.get("name", "") for x in recs_list),
                ]
            ).lower()
            word_match = bool(re.search(rf"(?<![a-z0-9\-]){re.escape(q)}(?![a-z0-9\-])", topic_hay))
            if not (nim_match or name_match or word_match):
                continue
        records.append(rec)

    def _sort_minat_rows(items: list[dict]) -> None:
        if sort_by == "angkatan_asc":
            items.sort(key=lambda x: (int(x["angkatan"] or 0), x["nim"]))
        elif sort_by == "nim_asc":
            items.sort(key=lambda x: str(x["nim"]).casefold())
        elif sort_by == "nim_desc":
            items.sort(key=lambda x: str(x["nim"]).casefold(), reverse=True)
        elif sort_by == "skor_desc":
            items.sort(key=lambda x: (x["skor_kecocokan"] is None, -(x["skor_kecocokan"] or 0), -int(x["angkatan"] or 0), x["nim"]))
        elif sort_by == "skor_asc":
            items.sort(key=lambda x: (x["skor_kecocokan"] is None, (x["skor_kecocokan"] or 0), -int(x["angkatan"] or 0), x["nim"]))
        elif sort_by == "nama_asc":
            items.sort(key=lambda x: (x["nama"].casefold(), x["nim"]))
        elif sort_by == "nama_desc":
            items.sort(key=lambda x: x["nim"])
            items.sort(key=lambda x: x["nama"].casefold(), reverse=True)
        else:
            items.sort(key=lambda x: (-int(x["angkatan"] or 0), x["nim"]))

    _sort_minat_rows(records)

    # Isolated alumni archive from topic3_arsip_minat (kept separate from active 2023-2026 KPIs & tables)
    all_alumni_minat: list[dict] = []
    for ar in c.execute("SELECT * FROM topic3_arsip_minat ORDER BY angkatan DESC, nim").fetchall():
        st_live = all_stu_by_nim.get(ar["nim"])
        st_raw = str((st_live or {}).get("status_mahasiswa") or ar["status_mahasiswa"] or "lulus").strip().lower()
        status_lbl = "Aktif" if st_raw == "aktif" else ("DO" if st_raw == "do" else "Lulus")
        kw_val = ar["keyword_minat"] or ""
        prs_sma = ar["prestasi_sma"] or ""
        hp_val = ar["no_hp"] or ""
        try:
            ar_recs = json.loads(ar["distribusi_json"] or "[]")
            if not isinstance(ar_recs, list):
                ar_recs = []
        except Exception:
            ar_recs = []
        try:
            ar_kw = json.loads(ar["top_keywords_json"] or "[]")
            if not isinstance(ar_kw, list):
                ar_kw = []
        except Exception:
            ar_kw = []
        kat_val = ar["kategori_utama"] or ""
        all_alumni_minat.append(
            {
                "nim": ar["nim"],
                "nama": ar["nama_mahasiswa"] or ar["nim"],
                "angkatan": int(ar["angkatan"] or 2022),
                "status_mahasiswa": status_lbl,
                "is_aktif": status_lbl == "Aktif",
                "advisor": (st_live or {}).get("pembimbing_akademik") or "—",
                "ipk": (st_live or {}).get("ipk_sem4"),
                "no_hp": hp_val,
                "wa_url": format_wa_url(hp_val),
                "minat": kw_val,
                "keyword_minat": kw_val,
                "prestasi_sma": prs_sma,
                "prestasi_sma_items": extract_prestasi_items(prs_sma),
                "prestasi_kuliah": [],
                "prestasi_pra_kuliah": [],
                "kategori_utama": kat_val or "Belum Mengisi Minat",
                "skor_kecocokan": ar["skor_kecocokan"] if kw_val else None,
                "top_keywords": ar_kw,
                "top_keyword_labels": [
                    {"term": t, "label": format_term_label(t)} for t in ar_kw if is_display_interest_term(t)
                ],
                "recommendations": ar_recs,
                "sumber_input": f"Arsip Angkatan {ar['angkatan'] or 2022}",
                "lomba_top": (ar_recs[0]["name"] if ar_recs else kat_val),
            }
        )

    alumni_status_f = (query_params.get("arsip_status") or "").strip().lower()
    alumni_records: list[dict] = []
    for rec in all_alumni_minat:
        if alumni_status_f and rec["status_mahasiswa"].lower() != alumni_status_f:
            continue
        if q and view_mode == "alumni":
            from backend.app.shared.phone_utils import match_phone_query
            nim_match = rec["nim"].lower().startswith(q) or (
                rec["no_hp"] and (q in rec["no_hp"].lower() or match_phone_query(rec["no_hp"], q))
            )
            name_match = bool(re.search(rf"(?<![a-z0-9]){re.escape(q)}(?![a-z0-9])", rec["nama"].lower()))
            top_kw = rec.get("top_keywords") or []
            recs_list = rec.get("recommendations") or []
            topic_hay = " ".join(
                [
                    rec["minat"],
                    rec["prestasi_sma"],
                    " ".join(top_kw),
                    " ".join(format_term_label(t) for t in top_kw),
                    " ".join(x.get("name", "") for x in recs_list),
                ]
            ).lower()
            word_match = bool(re.search(rf"(?<![a-z0-9\-]){re.escape(q)}(?![a-z0-9\-])", topic_hay))
            if not (nim_match or name_match or word_match):
                continue
        alumni_records.append(rec)
    _sort_minat_rows(alumni_records)
    alumni_lulus_count = sum(1 for r in all_alumni_minat if r["status_mahasiswa"] != "Aktif")
    alumni_aktif_count = sum(1 for r in all_alumni_minat if r["status_mahasiswa"] == "Aktif")

    invites = [
        dict(x)
        for x in c.execute(
            "SELECT token, target_scope, label, created_by, is_active, created_at, COALESCE(form_mode, 'minat') AS form_mode FROM topic3_invites WHERE COALESCE(form_mode, 'minat') = 'minat' ORDER BY is_active DESC, created_at DESC LIMIT 8"
        ).fetchall()
    ]
    all_act_kuliah = [x for b in prestasi_by_nim.values() for x in b["kuliah"]]
    all_act_pra = [x for b in prestasi_by_nim.values() for x in b["pra"]]
    prestasi_pending_kuliah = sum(1 for x in all_act_kuliah if str(x.get("status_verifikasi") or "").startswith("Menunggu"))
    prestasi_pending_pra = sum(1 for x in all_act_pra if str(x.get("status_verifikasi") or "").startswith("Menunggu"))
    prestasi_pending = prestasi_pending_kuliah + prestasi_pending_pra
    prestasi_total = len(all_act_kuliah) + len(all_act_pra)
    mhs_berprestasi_kuliah = len({x["nim"] for x in all_act_kuliah if str(x.get("status_verifikasi") or "").startswith("Terverifikasi")})
    pra_nims = {r["nim"] for r in combined_items if str(r.get("prestasi_sma") or "").strip()} | {
        x["nim"] for x in all_act_pra
    }
    mhs_berprestasi_pra = len(pra_nims)
    total_mhs = len(combined_items)
    participation_pct = round((filled_count / total_mhs) * 100, 1) if total_mhs else 0.0
    aktif_prestasi_pct = round((aktif_berprestasi_kuliah / aktif_count) * 100, 1) if aktif_count else 0.0
    for rec in records:
        kpi_mhs_count += 1
        rec_has_minat = bool(rec["keyword_minat"])
        top_kw = rec.get("top_keywords") or []
        recs_list = rec.get("recommendations") or []
        if rec_has_minat:
            kpi_scope_filled += 1
            seen_lbls: set[str] = set()
            for t in top_kw:
                if not is_display_interest_term(t):
                    continue
                lbl = format_term_label(t)
                if lbl not in seen_lbls:
                    seen_lbls.add(lbl)
                    kpi_kw_counter[lbl] += 1
                pop_kw_students.setdefault(lbl, set()).add(rec["nim"])
                pop_kw_rep_term.setdefault(lbl, t)
            lomba_ukm_only = [it for it in recs_list if it.get("kind") != "Organisasi"]
            if len(lomba_ukm_only) >= 1:
                pop_rec1_counter[(lomba_ukm_only[0].get("name", ""), lomba_ukm_only[0].get("kind", "Rekomendasi"))] += 1
            if len(lomba_ukm_only) >= 2:
                pop_rec2_counter[(lomba_ukm_only[1].get("name", ""), lomba_ukm_only[1].get("kind", "Rekomendasi"))] += 1
            lomba_only = [it for it in lomba_ukm_only if it.get("kind") == "Lomba"]
            ukm_only = [it for it in lomba_ukm_only if it.get("kind") == "UKM"]
            if len(lomba_only) >= 1:
                pop_lomba1_counter[(lomba_only[0].get("name", ""), "Lomba")] += 1
            if len(lomba_only) >= 2:
                pop_lomba2_counter[(lomba_only[1].get("name", ""), "Lomba")] += 1
            if len(ukm_only) >= 1:
                pop_ukm1_counter[(ukm_only[0].get("name", ""), "UKM")] += 1
            if len(ukm_only) >= 2:
                pop_ukm2_counter[(ukm_only[1].get("name", ""), "UKM")] += 1
        if rec.get("is_bibit"):
            kpi_prestasi_awal += 1
        if rec.get("has_kuliah_ver"):
            kpi_berprestasi_kuliah += 1

    kpi_top_term = kpi_kw_counter.most_common(1)[0] if kpi_kw_counter else None
    kpi_top_term_key = pop_kw_rep_term.get(kpi_top_term[0], "") if kpi_top_term else ""
    kpi_berprestasi_pct = round((kpi_berprestasi_kuliah / kpi_mhs_count) * 100, 1) if kpi_mhs_count else 0.0
    kpi_data = {
        "cohort": year_filter or "",
        "mhs_count": kpi_mhs_count,
        "scope_filled": kpi_scope_filled,
        "prestasi_awal": kpi_prestasi_awal,
        "top_interest_label": kpi_top_term[0] if kpi_top_term else "",
        "top_interest_term": kpi_top_term_key,
        "top_interest_count": kpi_top_term[1] if kpi_top_term else 0,
        "berprestasi_kuliah": kpi_berprestasi_kuliah,
        "berprestasi_pct": kpi_berprestasi_pct,
    }

    popular_interests = [
        {"term": pop_kw_rep_term[lbl], "label": lbl, "count": len(nims)}
        for lbl, nims in sorted(pop_kw_students.items(), key=lambda kv: (-len(kv[1]), kv[0]))[:12]
        if nims
    ]
    popular_recs_1 = [
        {"name": name, "kind": kind, "count": cnt}
        for (name, kind), cnt in pop_rec1_counter.most_common(8)
        if cnt > 0 and name
    ]
    popular_recs_2 = [
        {"name": name, "kind": kind, "count": cnt}
        for (name, kind), cnt in pop_rec2_counter.most_common(8)
        if cnt > 0 and name
    ]
    popular_lomba_1 = [{"name": n, "kind": k, "count": cnt} for (n, k), cnt in pop_lomba1_counter.most_common(6) if cnt > 0 and n]
    popular_lomba_2 = [{"name": n, "kind": k, "count": cnt} for (n, k), cnt in pop_lomba2_counter.most_common(6) if cnt > 0 and n]
    popular_ukm_1 = [{"name": n, "kind": k, "count": cnt} for (n, k), cnt in pop_ukm1_counter.most_common(6) if cnt > 0 and n]
    popular_ukm_2 = [{"name": n, "kind": k, "count": cnt} for (n, k), cnt in pop_ukm2_counter.most_common(6) if cnt > 0 and n]
    popular_recs = popular_recs_1

    return {
        "total_mhs": total_mhs,
        "filled_count": filled_count,
        "unfilled_count": total_mhs - filled_count,
        "participation_pct": participation_pct,
        "aktif_count": aktif_count,
        "aktif_filled": aktif_filled,
        "bibit_unclaimed": bibit_unclaimed,
        "aktif_strong_match": aktif_strong_match,
        "aktif_berprestasi_kuliah": aktif_berprestasi_kuliah,
        "aktif_prestasi_pct": aktif_prestasi_pct,
        "kpi": kpi_data,
        "mhs_berprestasi_kuliah": mhs_berprestasi_kuliah,
        "mhs_berprestasi_pra": mhs_berprestasi_pra,
        "prestasi_pending": prestasi_pending,
        "prestasi_pending_kuliah": prestasi_pending_kuliah,
        "prestasi_pending_pra": prestasi_pending_pra,
        "prestasi_total": prestasi_total,
        "popular_interests": popular_interests,
        "popular_recs": popular_recs,
        "popular_recs_1": popular_recs_1,
        "popular_recs_2": popular_recs_2,
        "popular_lomba_1": popular_lomba_1,
        "popular_lomba_2": popular_lomba_2,
        "popular_ukm_1": popular_ukm_1,
        "popular_ukm_2": popular_ukm_2,
        "categories": sorted(cat_pool) or [r["name"] for r in popular_recs],
        "cat_counts": popular_recs,
        "sources": sorted(sources_set) or ["Data Angkatan 2022", "Simulasi", "Portal Mahasiswa", "Tautan Undangan Minat", "Import CSV Kajur"],
        "talents": talents,
        "records": records,
        "view_mode": view_mode,
        "alumni_total": len(all_alumni_minat),
        "alumni_lulus_count": alumni_lulus_count,
        "alumni_aktif_count": alumni_aktif_count,
        "alumni_records": alumni_records,
        "invites": invites,
        "years": sorted(cohort_set, reverse=True),
        "suggest_students": [
            {
                "nim": x["nim"],
                "nama": x["nama"],
                "angkatan": x["angkatan"],
                "has_minat": bool(x["keyword_minat"]),
                "minat": (x["keyword_minat"] or "")[:70],
            }
            for x in combined_items
        ],
    }


def build_topic3_prestasi_kajur(c, query_params) -> dict:
    ensure_topic_tables(c)
    q = (query_params.get("q") or "").strip().lower()
    status_f = (query_params.get("status") or "").strip()
    tingkat_f = (query_params.get("tingkat") or "").strip()
    jenjang_f = (query_params.get("jenjang") or "").strip()
    tahun_f = (query_params.get("tahun") or "").strip()
    angkatan_f = (query_params.get("angkatan") or "").strip()
    sort_by = (query_params.get("sort") or "menunggu_desc").strip()
    view_raw = (query_params.get("view") or "").strip().lower()
    if view_raw in ("mahasiswa", "laporan", "alumni"):
        view_mode = view_raw
    else:
        view_mode = "laporan"

    act_map = active_student_map(c)
    all_rows = [
        dict(r)
        for r in c.execute(
            """SELECT p.*, ir.semester AS semester
               FROM topic3_prestasi p
               LEFT JOIN integrated_reports ir ON ir.id = p.id
               WHERE p.jenjang_prestasi = 'Saat Kuliah'
               ORDER BY p.id DESC"""
        ).fetchall()
        if r["nim"] in act_map
    ]
    for r in all_rows:
        r["wa_url"] = format_wa_url(r.get("no_hp", ""))
    filtered = []
    for r in all_rows:
        if status_f:
            if status_f == "Terverifikasi":
                if not r["status_verifikasi"].startswith("Terverifikasi"):
                    continue
            elif r["status_verifikasi"] != status_f:
                continue
        if tingkat_f and r["tingkat"] != tingkat_f:
            continue
        if jenjang_f and r["jenjang_prestasi"] != jenjang_f:
            continue
        if tahun_f and str(r.get("tahun", "")) != tahun_f:
            continue
        if angkatan_f and str(r.get("angkatan", "")) != angkatan_f:
            continue
        if q:
            from backend.app.shared.phone_utils import match_phone_query
            hay_p = f"{r['nim']} {r['nama_mahasiswa']} {r['nama_kegiatan']} {r.get('tempat_pelaksanaan') or ''} {r['prestasi_diraih']} {r['nama_pembimbing']} {r.get('no_hp') or ''}".lower()
            if q not in hay_p and not match_phone_query(r.get("no_hp"), q):
                continue
        filtered.append(r)

    tingkat_rank = {"Internasional": 4, "Nasional": 3, "Provinsi": 2, "Lokal": 1}
    filtered.sort(
        key=lambda r: (int(r.get("tahun") or 0), str(r.get("waktu_kegiatan") or ""), int(r.get("id") or 0)),
        reverse=True,
    )
    if sort_by == "menunggu_asc":
        filtered.sort(key=lambda r: 1 if str(r.get("status_verifikasi") or "").startswith("Menunggu") else 0)
    elif sort_by == "terbaru_desc":
        pass
    elif sort_by == "terbaru_asc":
        filtered.sort(key=lambda r: (int(r.get("tahun") or 0), str(r.get("waktu_kegiatan") or ""), int(r.get("id") or 0)))
    elif sort_by == "nama_asc":
        filtered.sort(key=lambda r: str(r.get("nama_mahasiswa") or "").casefold())
    elif sort_by == "nama_desc":
        filtered.sort(key=lambda r: str(r.get("nama_mahasiswa") or "").casefold(), reverse=True)
    elif sort_by == "nim_asc":
        filtered.sort(key=lambda r: str(r.get("nim") or "").casefold())
    elif sort_by == "nim_desc":
        filtered.sort(key=lambda r: str(r.get("nim") or "").casefold(), reverse=True)
    elif sort_by == "tingkat_desc":
        filtered.sort(key=lambda r: (0 if r.get("tingkat") in tingkat_rank else 1, -tingkat_rank.get(r.get("tingkat") or "", 0)))
    elif sort_by == "tingkat_asc":
        filtered.sort(key=lambda r: (0 if r.get("tingkat") in tingkat_rank else 1, tingkat_rank.get(r.get("tingkat") or "", 99)))
    else:
        filtered.sort(key=lambda r: 0 if str(r.get("status_verifikasi") or "").startswith("Menunggu") else 1)

    invites = [
        dict(x)
        for x in c.execute(
            "SELECT token, target_scope, label, created_by, is_active, created_at, COALESCE(form_mode, 'minat') AS form_mode FROM topic3_invites WHERE COALESCE(form_mode, 'minat') = 'prestasi' ORDER BY is_active DESC, created_at DESC LIMIT 8"
        ).fetchall()
    ]

    stu_pool: dict[str, dict] = {
        nim_k: {"nim": nim_k, "nama": st.get("nama_mahasiswa", nim_k), "angkatan": st.get("angkatan"), "count": 0}
        for nim_k, st in act_map.items()
    }
    aktif_nims: set[str] = set(act_map.keys())
    act_counts: Counter[tuple[str, str, str]] = Counter()
    adv_counts: Counter[str] = Counter()
    for r in all_rows:
        nim_k = r["nim"]
        if nim_k in stu_pool:
            stu_pool[nim_k]["count"] += 1
        if r.get("nama_kegiatan"):
            act_counts[(r["nama_kegiatan"], str(r.get("tahun") or ""), r.get("tingkat") or "")] += 1
        adv = (r.get("nama_pembimbing") or "").strip()
        if adv and adv not in ("—", "-", "Tanpa pembimbing"):
            adv_counts[adv] += 1

    kuliah_rows = [r for r in all_rows if r.get("jenjang_prestasi") == "Saat Kuliah"]
    pra_rows = [r for r in all_rows if r.get("jenjang_prestasi") != "Saat Kuliah"]
    kuliah_ver = [r for r in kuliah_rows if str(r.get("status_verifikasi") or "").startswith("Terverifikasi")]
    kuliah_intl = sum(1 for r in kuliah_ver if r.get("tingkat") == "Internasional")
    kuliah_nas = sum(1 for r in kuliah_ver if r.get("tingkat") == "Nasional")
    kuliah_podium = sum(
        1
        for r in kuliah_ver
        if re.search(r"juara\s*[123]\b|emas|perak|perunggu", str(r.get("prestasi_diraih") or ""), re.I)
    )
    kuliah_mhs_nims = {r["nim"] for r in kuliah_ver}
    aktif_count = len(aktif_nims)
    aktif_mhs_berprestasi = len(kuliah_mhs_nims & aktif_nims) if aktif_nims else len(kuliah_mhs_nims)
    aktif_berprestasi_pct = round((aktif_mhs_berprestasi / aktif_count) * 100, 1) if aktif_count else 0.0
    menunggu_kuliah = sum(1 for r in kuliah_rows if str(r.get("status_verifikasi") or "").startswith("Menunggu"))
    menunggu_pra = sum(1 for r in pra_rows if str(r.get("status_verifikasi") or "").startswith("Menunggu"))
    filtered_ver = [r for r in filtered if str(r.get("status_verifikasi") or "").startswith("Terverifikasi")]
    filtered_menunggu = [r for r in filtered if str(r.get("status_verifikasi") or "").startswith("Menunggu")]
    years_sorted = sorted({r["tahun"] for r in filtered if r.get("tahun")}, reverse=True)
    year_counts = [
        {
            "year": y,
            "total": sum(1 for r in filtered if r.get("tahun") == y),
            "kuliah": sum(1 for r in filtered_ver if r.get("tahun") == y),
            "pra": 0,
        }
        for y in years_sorted
    ]
    all_years_sorted = sorted({r["tahun"] for r in all_rows if r.get("tahun")}, reverse=True)
    year_chips = [
        {
            "year": y,
            "total": sum(1 for r in all_rows if r.get("tahun") == y and (not angkatan_f or str(r.get("angkatan", "")) == angkatan_f)),
        }
        for y in all_years_sorted
    ]
    latest_y = year_counts[0] if year_counts else None
    prev_y = year_counts[1] if len(year_counts) > 1 else None

    scope_rows = filtered
    scope_kuliah = [r for r in scope_rows if r.get("jenjang_prestasi") == "Saat Kuliah"]
    scope_kuliah_ver = filtered_ver
    scope_intl = sum(1 for r in scope_kuliah_ver if r.get("tingkat") == "Internasional")
    scope_nas = sum(1 for r in scope_kuliah_ver if r.get("tingkat") == "Nasional")
    scope_juara = sum(
        1
        for r in scope_kuliah_ver
        if re.search(r"juara\s*[123]\b|emas|perak|perunggu", str(r.get("prestasi_diraih") or ""), re.I)
    )
    scope_menunggu_kuliah = len(filtered_menunggu)
    scope_menunggu_pra = 0
    scope_pra_tercatat = 0
    scope_years = sorted({r["tahun"] for r in scope_kuliah_ver if r.get("tahun")}, reverse=True)
    target_year = int(tahun_f) if tahun_f.isdigit() else (scope_years[0] if scope_years else (latest_y["year"] if latest_y else None))
    target_year_count = sum(1 for r in scope_kuliah_ver if r.get("tahun") == target_year) if target_year else 0
    cohorts = sorted({int(r["angkatan"]) for r in all_rows if r.get("angkatan")}, reverse=True)

    grouped_map: dict[str, list[dict]] = {}
    for r in filtered:
        grouped_map.setdefault(r["nim"], []).append(r)

    student_rows = []
    for nim_k, reps in grouped_map.items():
        reps_sorted = sorted(
            reps,
            key=lambda x: (
                0 if str(x.get("status_verifikasi") or "").startswith("Menunggu") else 1,
                -(int(x.get("tahun") or 0)),
                str(x.get("waktu_kegiatan") or ""),
                -(int(x.get("id") or 0)),
            ),
        )
        head = reps_sorted[0]
        hp_val = next((x.get("no_hp") for x in reps_sorted if x.get("no_hp")), "")
        wa_val = next((x.get("wa_url") for x in reps_sorted if x.get("wa_url")), "")
        best_rank = max((tingkat_rank.get(x.get("tingkat") or "", 0) for x in reps_sorted), default=0)
        best_tingkat = next((k for k, v in tingkat_rank.items() if v == best_rank), head.get("tingkat") or "—")
        men_cnt = sum(1 for x in reps_sorted if str(x.get("status_verifikasi") or "").startswith("Menunggu"))
        ver_cnt = sum(1 for x in reps_sorted if str(x.get("status_verifikasi") or "").startswith("Terverifikasi"))
        ter_cnt = sum(1 for x in reps_sorted if str(x.get("status_verifikasi") or "") == "Tercatat (Pra-Kuliah)")
        dit_cnt = sum(1 for x in reps_sorted if str(x.get("status_verifikasi") or "") == "Ditolak")
        kul_cnt = sum(1 for x in reps_sorted if x.get("jenjang_prestasi") == "Saat Kuliah")
        pra_cnt = len(reps_sorted) - kul_cnt
        max_year = max((int(x.get("tahun") or 0) for x in reps_sorted), default=0)
        max_date = max((str(x.get("waktu_kegiatan") or "") for x in reps_sorted), default="")
        student_rows.append(
            {
                "nim": nim_k,
                "nama_mahasiswa": head.get("nama_mahasiswa") or nim_k,
                "angkatan": head.get("angkatan") or 2026,
                "no_hp": hp_val,
                "wa_url": wa_val,
                "total": len(reps_sorted),
                "kuliah_count": kul_cnt,
                "pra_count": pra_cnt,
                "menunggu_count": men_cnt,
                "terverifikasi_count": ver_cnt,
                "tercatat_count": ter_cnt,
                "ditolak_count": dit_cnt,
                "highest_tingkat": best_tingkat,
                "highest_rank": best_rank,
                "highest_year": max_year,
                "max_date": max_date,
                "latest": head,
                "reports": reps_sorted,
            }
        )

    if sort_by == "nama_asc":
        student_rows.sort(key=lambda x: (str(x["nama_mahasiswa"]).casefold(), x["nim"]))
    elif sort_by == "nama_desc":
        student_rows.sort(key=lambda x: x["nim"])
        student_rows.sort(key=lambda x: str(x["nama_mahasiswa"]).casefold(), reverse=True)
    elif sort_by == "nim_asc":
        student_rows.sort(key=lambda x: str(x["nim"]).casefold())
    elif sort_by == "nim_desc":
        student_rows.sort(key=lambda x: str(x["nim"]).casefold(), reverse=True)
    elif sort_by == "tingkat_desc":
        student_rows.sort(key=lambda x: (-x["highest_rank"], -x["total"], str(x["nama_mahasiswa"]).casefold()))
    elif sort_by == "tingkat_asc":
        student_rows.sort(key=lambda x: (x["highest_rank"] or 99, x["total"], str(x["nama_mahasiswa"]).casefold()))
    elif sort_by == "terbaru_desc":
        student_rows.sort(key=lambda x: (-x["highest_year"], x["max_date"], x["nim"]), reverse=False)
        student_rows.sort(key=lambda x: (x["highest_year"], x["max_date"]), reverse=True)
    elif sort_by == "terbaru_asc":
        student_rows.sort(key=lambda x: (x["highest_year"], x["max_date"], x["nim"]))
    elif sort_by == "menunggu_asc":
        student_rows.sort(key=lambda x: (1 if x["menunggu_count"] > 0 else 0, -x["total"], str(x["nama_mahasiswa"]).casefold()))
    else:
        student_rows.sort(key=lambda x: (0 if x["menunggu_count"] > 0 else 1, -x["highest_year"], -x["total"], str(x["nama_mahasiswa"]).casefold()))

    # Isolated alumni archive from topic3_arsip_prestasi (kept separate from active KPIs and student_rows)
    all_alumni_rows = [
        {
            "id": int(r["id"]),
            "nim": r["nim"],
            "nama_mahasiswa": r["nama_mahasiswa"],
            "no_hp": "",
            "wa_url": "",
            "angkatan": int(r["angkatan"] or 2018),
            "tahun": int(r["tahun"] or 2021),
            "jenis_prestasi": r["jenis_prestasi"] or "Akademik",
            "tingkat": r["tingkat"] or "Nasional",
            "nama_kegiatan": r["nama_kegiatan"],
            "tempat_pelaksanaan": "",
            "waktu_kegiatan": str(r["tahun"] or 2021),
            "prestasi_diraih": r["prestasi_diraih"],
            "nama_pembimbing": "",
            "jenjang_prestasi": "Saat Kuliah",
            "surat_tugas": "",
            "bukti_keikutsertaan": r["bukti_keikutsertaan"] or "",
            "tautan_bukti": r["bukti_keikutsertaan"] or "",
            "sertifikat": "",
            "status_verifikasi": "Arsip Alumni",
            "catatan_verifikasi": "",
            "semester": 0,
        }
        for r in c.execute("SELECT * FROM topic3_arsip_prestasi ORDER BY tahun DESC, id DESC").fetchall()
    ]
    alumni_jenis_f = (query_params.get("jenis") or "").strip()
    alumni_rows = []
    for r in all_alumni_rows:
        if tingkat_f and r["tingkat"] != tingkat_f:
            continue
        if tahun_f and str(r.get("tahun", "")) != tahun_f:
            continue
        if angkatan_f and str(r.get("angkatan", "")) != angkatan_f:
            continue
        if alumni_jenis_f and r.get("jenis_prestasi") != alumni_jenis_f:
            continue
        if q and view_mode == "alumni":
            hay = f"{r['nim']} {r['nama_mahasiswa']} {r['nama_kegiatan']} {r['prestasi_diraih']} {r['tingkat']} {r['tahun']}".lower()
            if q not in hay:
                continue
        alumni_rows.append(r)

    if sort_by == "nama_asc":
        alumni_rows.sort(key=lambda r: (str(r.get("nama_mahasiswa") or "").casefold(), r["nim"]))
    elif sort_by == "nama_desc":
        alumni_rows.sort(key=lambda r: r["nim"])
        alumni_rows.sort(key=lambda r: str(r.get("nama_mahasiswa") or "").casefold(), reverse=True)
    elif sort_by == "nim_asc":
        alumni_rows.sort(key=lambda r: str(r.get("nim") or "").casefold())
    elif sort_by == "nim_desc":
        alumni_rows.sort(key=lambda r: str(r.get("nim") or "").casefold(), reverse=True)
    elif sort_by == "tingkat_desc":
        alumni_rows.sort(key=lambda r: (0 if r.get("tingkat") in tingkat_rank else 1, -tingkat_rank.get(r.get("tingkat") or "", 0), -(int(r.get("tahun") or 0))))
    elif sort_by == "tingkat_asc":
        alumni_rows.sort(key=lambda r: (0 if r.get("tingkat") in tingkat_rank else 1, tingkat_rank.get(r.get("tingkat") or "", 99), -(int(r.get("tahun") or 0))))
    elif sort_by == "terbaru_asc":
        alumni_rows.sort(key=lambda r: (int(r.get("tahun") or 0), str(r.get("nim") or "")))
    else:
        alumni_rows.sort(key=lambda r: (int(r.get("tahun") or 0), -tingkat_rank.get(r.get("tingkat") or "", 0)), reverse=True)

    alumni_years = sorted({int(r["tahun"]) for r in all_alumni_rows if r.get("tahun")}, reverse=True)
    alumni_cohorts = sorted({int(r["angkatan"]) for r in all_alumni_rows if r.get("angkatan")}, reverse=True)
    alumni_year_chips = [
        {"year": y, "total": sum(1 for r in all_alumni_rows if r.get("tahun") == y and (not angkatan_f or str(r.get("angkatan", "")) == angkatan_f))}
        for y in alumni_years
    ]

    return {
        "total": len(all_rows),
        "menunggu": sum(1 for r in all_rows if r["status_verifikasi"].startswith("Menunggu")),
        "terverifikasi": sum(1 for r in all_rows if r["status_verifikasi"].startswith("Terverifikasi")),
        "ditolak": sum(1 for r in all_rows if r["status_verifikasi"] == "Ditolak"),
        "aktif_count": aktif_count,
        "aktif_berprestasi_pct": aktif_berprestasi_pct,
        "kuliah_total": len(kuliah_rows),
        "kuliah_terverifikasi": len(kuliah_ver),
        "kuliah_mhs_count": len(kuliah_mhs_nims),
        "kuliah_intl": kuliah_intl,
        "kuliah_nasional": kuliah_nas,
        "kuliah_intl_nas": kuliah_intl + kuliah_nas,
        "kuliah_podium": kuliah_podium,
        "menunggu_kuliah": menunggu_kuliah,
        "menunggu_pra": menunggu_pra,
        "latest_year": latest_y["year"] if latest_y else None,
        "latest_year_total": latest_y["total"] if latest_y else 0,
        "latest_year_kuliah": latest_y["kuliah"] if latest_y else 0,
        "prev_year": prev_y["year"] if prev_y else None,
        "prev_year_total": prev_y["total"] if prev_y else 0,
        "year_counts": year_counts,
        "year_chips": [yc for yc in year_chips if yc["total"] > 0],
        "cohorts": cohorts,
        "kpi": {
            "angkatan": angkatan_f,
            "mhs_berprestasi": len({r["nim"] for r in scope_kuliah_ver}),
            "kuliah_total": len(scope_kuliah),
            "kuliah_ver": len(scope_kuliah_ver),
            "juara_utama": scope_juara,
            "intl": scope_intl,
            "nasional": scope_nas,
            "year_label": target_year,
            "year_count": target_year_count,
            "all_count": len(scope_rows),
            "menunggu": scope_menunggu_kuliah,
            "menunggu_kuliah": scope_menunggu_kuliah,
            "menunggu_pra": scope_menunggu_pra,
            "pra_tercatat": scope_pra_tercatat,
        },
        "years": all_years_sorted,
        "rows": filtered,
        "student_rows": student_rows,
        "alumni_total": len(all_alumni_rows),
        "alumni_rows": alumni_rows,
        "alumni_years": alumni_years,
        "alumni_cohorts": alumni_cohorts,
        "alumni_year_chips": [yc for yc in alumni_year_chips if yc["total"] > 0],
        "view_mode": view_mode,
        "invites": invites,
        "suggest_students": sorted(stu_pool.values(), key=lambda x: (-int(x.get("count") or 0), -int(x.get("angkatan") or 0), x["nim"])),
        "suggest_activities": [
            {"nama_kegiatan": nm, "tahun": th, "tingkat": tg, "count": cnt}
            for (nm, th, tg), cnt in act_counts.most_common(40)
        ],
        "suggest_advisors": [{"nama": nm, "count": cnt} for nm, cnt in adv_counts.most_common(25)],
    }


def build_topic3_student_context(c, nim: str) -> dict:
    ensure_topic_tables(c)
    act_map = active_student_map(c)
    if nim not in act_map:
        return {"nim": nim, "nama": nim, "angkatan": None, "advisor": "—", "minat": None, "prestasi": []}
    st = act_map[nim]
    m = c.execute("SELECT * FROM topic3_minat WHERE nim=?", (nim,)).fetchone()
    minat = None
    if m:
        kat = m["kategori_utama"]
        raw_dist = json.loads(m["distribusi_json"] or "[]")
        top_kw = json.loads(m["top_keywords_json"] or "[]")
        recs_list = raw_dist if isinstance(raw_dist, list) else []
        pra_clean = clean_prestasi_text(m["prestasi_sma"] or "")
        kul_rows = c.execute(
            "SELECT nama_kegiatan, prestasi_diraih, tingkat FROM topic3_prestasi WHERE nim=? AND jenjang_prestasi='Saat Kuliah' AND status_verifikasi LIKE 'Terverifikasi%'",
            (nim,),
        ).fetchall()
        kul_txt = "; ".join(f"{r['prestasi_diraih']} {r['nama_kegiatan']} ({r['tingkat']})" for r in kul_rows)
        comb_p = "; ".join(x for x in (pra_clean, kul_txt) if x)
        fresh = analyze_interest_tfidf(m["keyword_minat"] or "", comb_p, top_k_rec=10)
        lomba_top3 = (fresh.get("lomba_recommendations") or [])[:3]
        ukm_top3 = (fresh.get("ukm_recommendations") or [])[:3]
        minat = {
            "no_hp": m["no_hp"] or "",
            "minat": m["keyword_minat"],
            "keyword_minat": m["keyword_minat"],
            "prestasi_sma": m["prestasi_sma"],
            "kategori_utama": kat,
            "skor_kecocokan": m["skor_kecocokan"],
            "recommendations": recs_list,
            "lomba_top3": lomba_top3,
            "ukm_top3": ukm_top3,
            "distribusi": raw_dist,
            "top_keywords": top_kw,
            "top_keyword_labels": [{"term": t, "label": format_term_label(t)} for t in top_kw if is_display_interest_term(t)],
            "sumber_input": m["sumber_input"],
            "updated_at": m["updated_at"],
            "rekomendasi": build_recommendations(kat, raw_dist),
        }
    prestasi = [
        dict(r)
        for r in c.execute(
            """SELECT p.*, ir.semester AS semester
               FROM topic3_prestasi p
               LEFT JOIN integrated_reports ir ON ir.id = p.id
               WHERE p.nim=? AND p.jenjang_prestasi = 'Saat Kuliah'
               ORDER BY p.id DESC""",
            (nim,),
        ).fetchall()
    ]
    prestasi_pra_legacy = [
        dict(r)
        for r in c.execute(
            """SELECT p.*, ir.semester AS semester
               FROM topic3_prestasi p
               LEFT JOIN integrated_reports ir ON ir.id = p.id
               WHERE p.nim=? AND p.jenjang_prestasi != 'Saat Kuliah'
               ORDER BY p.id DESC""",
            (nim,),
        ).fetchall()
    ]
    return {
        "nim": nim,
        "nama": st.get("nama_mahasiswa", nim),
        "angkatan": st.get("angkatan"),
        "advisor": st.get("pembimbing_akademik") or "—",
        "minat": minat,
        "prestasi": prestasi,
        "prestasi_pra_legacy": prestasi_pra_legacy,
    }


def _parse_rupiah(raw) -> int:
    digits = re.sub(r"\D", "", str(raw or ""))
    return int(digits) if digits else 0


def import_csv_beasiswa_rows(c, raw_bytes: bytes) -> tuple[int, int, list[str]]:
    ensure_topic_tables(c)
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    created = 0
    skipped = 0
    mismatches: list[str] = []

    for row in reader:
        low = {str(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        nim = re.sub(r"\s+", "", (low.get("nim") or "").upper())
        nama_csv = (low.get("nama") or low.get("nama_mahasiswa") or "").strip()
        beasiswa = (low.get("nama_beasiswa") or low.get("nama beasiswa") or low.get("beasiswa") or "").strip()
        penyelenggara = (low.get("penyelenggara") or "").strip()
        tm_raw = str(low.get("tahun_mulai") or low.get("tahun_menerima") or low.get("tahun menerima") or "").strip()
        ts_raw = str(low.get("tahun_selesai") or low.get("tahun selesai") or "").strip()
        besaran_raw = low.get("besaran_per_tahun") or low.get("besaran beasiswa/tahun (rp)") or low.get("besaran") or "0"
        if not nim or not beasiswa or not penyelenggara or not tm_raw.isdigit() or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim):
            skipped += 1
            continue
        tahun_mulai = int(tm_raw)
        if not (2015 <= tahun_mulai <= 2035):
            skipped += 1
            continue
        tahun_selesai = int(ts_raw) if ts_raw.isdigit() else None
        if tahun_selesai is not None and (tahun_selesai < tahun_mulai or tahun_selesai > 2040):
            skipped += 1
            continue
        ident = c.execute("SELECT nim, data FROM students WHERE upper(nim)=?", (nim,)).fetchone()
        if ident:
            nim = ident["nim"]
            db_name = json.loads(ident["data"])["nama_mahasiswa"]
            if nama_csv and not _csv_name_matches(nama_csv, db_name):
                skipped += 1
                mismatches.append(f"{nim}: {nama_csv} ≠ {db_name}")
                continue
            nama_mhs = db_name
        else:
            nama_mhs = nama_csv or nim
        dup = c.execute(
            "SELECT id FROM topic3_beasiswa WHERE upper(nim)=? AND lower(nama_beasiswa)=lower(?) AND tahun_mulai=?",
            (nim, beasiswa, tahun_mulai),
        ).fetchone()
        if dup:
            skipped += 1
            continue
        besaran = _parse_rupiah(besaran_raw)
        c.execute(
            """INSERT INTO topic3_beasiswa(nim, nama_mahasiswa, nama_beasiswa, penyelenggara, tahun_mulai, tahun_selesai, besaran_per_tahun, created_at)
               VALUES(?,?,?,?,?,?,?,?)""",
            (nim, nama_mhs, beasiswa, penyelenggara, tahun_mulai, tahun_selesai, besaran, now),
        )
        created += 1
    return created, skipped, mismatches


def build_topic3_beasiswa_kajur(c, query_params) -> dict:
    ensure_topic_tables(c)
    q = (query_params.get("q") or "").strip().lower()
    tahun_f = (query_params.get("tahun") or "").strip()
    penyelenggara_f = (query_params.get("penyelenggara") or "").strip()
    status_f = (query_params.get("status") or "").strip().lower()
    sort_by = (query_params.get("sort") or "terbaru_desc").strip()
    cur_year = min(2026, datetime.now().year)

    act_map = active_student_map(c)
    all_rows = [
        dict(r)
        for r in c.execute("SELECT * FROM topic3_beasiswa ORDER BY tahun_mulai DESC, id DESC").fetchall()
        if r["nim"] in act_map
    ]
    for r in all_rows:
        st = act_map[r["nim"]]
        r["nama_mahasiswa"] = st.get("nama_mahasiswa", r.get("nama_mahasiswa") or r["nim"])
        r["angkatan"] = st.get("angkatan")
        ts = r.get("tahun_selesai")
        r["is_berjalan"] = ts is None or int(ts) >= cur_year

    filtered = []
    for r in all_rows:
        if tahun_f and str(r.get("tahun_mulai") or "") != tahun_f:
            continue
        if penyelenggara_f and str(r.get("penyelenggara") or "") != penyelenggara_f:
            continue
        if status_f == "berjalan" and not r["is_berjalan"]:
            continue
        if status_f == "selesai" and r["is_berjalan"]:
            continue
        if q:
            hay = f"{r['nim']} {r['nama_mahasiswa']} {r['nama_beasiswa']} {r['penyelenggara']} {r['tahun_mulai']} {r.get('tahun_selesai') or ''}".lower()
            if q not in hay:
                continue
        filtered.append(r)

    if sort_by == "nama_asc":
        filtered.sort(key=lambda r: (str(r["nama_mahasiswa"]).casefold(), r["nim"]))
    elif sort_by == "nama_desc":
        filtered.sort(key=lambda r: r["nim"])
        filtered.sort(key=lambda r: str(r["nama_mahasiswa"]).casefold(), reverse=True)
    elif sort_by == "nim_asc":
        filtered.sort(key=lambda r: str(r["nim"]).casefold())
    elif sort_by == "nim_desc":
        filtered.sort(key=lambda r: str(r["nim"]).casefold(), reverse=True)
    elif sort_by == "besaran_desc":
        filtered.sort(key=lambda r: (-int(r.get("besaran_per_tahun") or 0), -int(r.get("tahun_mulai") or 0), r["nim"]))
    elif sort_by == "besaran_asc":
        filtered.sort(key=lambda r: (int(r.get("besaran_per_tahun") or 0), -int(r.get("tahun_mulai") or 0), r["nim"]))
    elif sort_by == "terbaru_asc":
        filtered.sort(key=lambda r: (int(r.get("tahun_mulai") or 0), int(r.get("id") or 0)))
    else:
        filtered.sort(key=lambda r: (int(r.get("tahun_mulai") or 0), int(r.get("id") or 0)), reverse=True)

    years = sorted({int(r["tahun_mulai"]) for r in all_rows if r.get("tahun_mulai")}, reverse=True)
    penyelenggara_list = sorted({str(r["penyelenggara"]) for r in all_rows if r.get("penyelenggara")})
    stu_pool = sorted(
        (
            {"nim": nim_k, "nama": st.get("nama_mahasiswa", nim_k), "angkatan": st.get("angkatan")}
            for nim_k, st in act_map.items()
        ),
        key=lambda x: (-int(x.get("angkatan") or 0), x["nim"]),
    )
    total_nominal = sum(int(r.get("besaran_per_tahun") or 0) for r in filtered)
    return {
        "rows": filtered,
        "years": years,
        "penyelenggara_list": penyelenggara_list,
        "suggest_students": stu_pool,
        "kpi": {
            "penerima": len({r["nim"] for r in filtered}),
            "total": len(filtered),
            "berjalan": sum(1 for r in filtered if r["is_berjalan"]),
            "total_besaran": total_nominal,
        },
    }


def build_topic3_beasiswa_student(c, nim: str) -> dict:
    ensure_topic_tables(c)
    act_map = active_student_map(c)
    st = act_map.get(nim, {})
    rows = [
        dict(r)
        for r in c.execute("SELECT * FROM topic3_beasiswa WHERE nim=? ORDER BY tahun_mulai DESC, id DESC", (nim,)).fetchall()
    ]
    return {
        "nim": nim,
        "nama": st.get("nama_mahasiswa", nim),
        "angkatan": st.get("angkatan"),
        "rows": rows,
    }


def import_csv_arsip_minat_rows(c, raw_bytes: bytes) -> tuple[int, int]:
    ensure_topic_tables(c)
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    count = 0
    skipped = 0
    for row in reader:
        low = {str(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        nim = re.sub(r"\s+", "", (low.get("nim") or "").upper())
        kw = low.get("minat") or low.get("keyword_minat") or low.get("bidang minat") or ""
        if not nim or not kw or kw in ("-", "—") or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim):
            skipped += 1
            continue
        nama = (low.get("nama_mahasiswa") or low.get("nama") or nim).strip()
        ang_raw = str(low.get("angkatan") or "").strip()
        ang_val = int(ang_raw) if ang_raw.isdigit() and 2010 <= int(ang_raw) <= 2035 else _extract_year(nim)
        st_raw = (low.get("status_mahasiswa") or low.get("status") or "Lulus").strip()
        st_val = "Aktif" if st_raw.lower() == "aktif" else ("DO" if st_raw.lower() == "do" else "Lulus")
        hp = _normalize_hp(low.get("no_hp") or low.get("no. wa") or low.get("whatsapp") or "")
        prs_sma = low.get("prestasi_sma") or low.get("prestasi sebelum kuliah") or ""
        kat, skor, recs, top_kw = preview_classify_text(kw, clean_prestasi_text(prs_sma))
        c.execute(
            """INSERT INTO topic3_arsip_minat(nim, nama_mahasiswa, angkatan, status_mahasiswa, no_hp, keyword_minat, prestasi_sma, kategori_utama, skor_kecocokan, distribusi_json, top_keywords_json, updated_at)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT(nim) DO UPDATE SET
                 nama_mahasiswa=excluded.nama_mahasiswa,
                 angkatan=excluded.angkatan,
                 status_mahasiswa=excluded.status_mahasiswa,
                 no_hp=COALESCE(NULLIF(excluded.no_hp,''),topic3_arsip_minat.no_hp),
                 keyword_minat=excluded.keyword_minat,
                 prestasi_sma=excluded.prestasi_sma,
                 kategori_utama=excluded.kategori_utama,
                 skor_kecocokan=excluded.skor_kecocokan,
                 distribusi_json=excluded.distribusi_json,
                 top_keywords_json=excluded.top_keywords_json,
                 updated_at=excluded.updated_at""",
            (nim, nama, ang_val, st_val, hp, kw, prs_sma, kat, skor, json.dumps(recs, ensure_ascii=False), json.dumps(top_kw, ensure_ascii=False), now),
        )
        count += 1
    return count, skipped


def import_csv_arsip_prestasi_rows(c, raw_bytes: bytes) -> tuple[int, int]:
    ensure_topic_tables(c)
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    tingkat_map = {"internasional": "Internasional", "nasional": "Nasional", "provinsi": "Provinsi", "regional": "Provinsi", "lokal": "Lokal"}
    created = 0
    skipped = 0
    for row in reader:
        low = {str(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        nim = re.sub(r"\s+", "", (low.get("nim") or "").upper())
        keg = (low.get("nama_kegiatan") or low.get("nama kegiatan") or "").strip()
        cap = (low.get("prestasi_diraih") or low.get("capaian") or low.get("prestasi yang dicapai") or "").strip()
        if not nim or not keg or not cap or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim):
            skipped += 1
            continue
        nama = (low.get("nama_mahasiswa") or low.get("nama") or nim).strip()
        ang_raw = str(low.get("angkatan") or "").strip()
        ang_val = int(ang_raw) if ang_raw.isdigit() and 2010 <= int(ang_raw) <= 2035 else _extract_year(nim)
        thn_raw = str(low.get("tahun") or "").strip()
        thn_val = int(thn_raw) if thn_raw.isdigit() and 2010 <= int(thn_raw) <= 2035 else 2021
        j_raw = (low.get("jenis_prestasi") or low.get("jenis") or "Akademik").strip()
        jenis = "Non Akademik" if "non" in j_raw.lower() else "Akademik"
        t_raw = (low.get("tingkat") or low.get("tingkat / level") or "Nasional").strip()
        tingkat = tingkat_map.get(t_raw.lower(), t_raw)
        bukti = (low.get("bukti_keikutsertaan") or low.get("berkas bukti") or low.get("link_bukti") or "").strip()
        if bukti and not bukti.startswith(("https://", "http://")):
            bukti = ""
        dup = c.execute(
            "SELECT id FROM topic3_arsip_prestasi WHERE upper(nim)=? AND lower(nama_kegiatan)=lower(?) AND tahun=?",
            (nim, keg, thn_val),
        ).fetchone()
        if dup:
            skipped += 1
            continue
        c.execute(
            """INSERT INTO topic3_arsip_prestasi(nim, nama_mahasiswa, angkatan, tahun, jenis_prestasi, tingkat, nama_kegiatan, prestasi_diraih, bukti_keikutsertaan, created_at)
               VALUES(?,?,?,?,?,?,?,?,?,?)""",
            (nim, nama, ang_val, thn_val, jenis, tingkat, keg, cap, bukti, now),
        )
        created += 1
    return created, skipped
