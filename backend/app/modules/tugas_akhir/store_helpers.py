"""Konstanta, skema SQL, dan fungsi pembantu Topik 1 (Tugas Akhir)."""
import os
import re
from datetime import datetime, timezone
from pathlib import Path

from backend.app.core.config import ROOT
from .engine import norm

DATA_DIR = Path(os.environ.get("TOPIK1_DATA", ROOT / "data" / "tugas_akhir"))

# Ambang monitoring dari revisi Pak Rizal: Proposal 90 hari, Skripsi/TA 180 hari.
BATAS_HARI = {"Proposal": 90, "Skripsi": 180, "Tugas Akhir": 180}
ALUR = ["Belum Proposal", "Proposal", "Skripsi / Tugas Akhir", "Wisuda"]

# Kuota seragam per semester untuk seluruh dosen (TI maupun Nonbase); soft limit (boleh lebih dengan tanda OVER).
UNIFORM_CAPACITY = {"P1": 8, "P2": 8, "Penguji": 12}

# Batas keras penjadwalan ujian: khusus hari Jumat, 3 sesi resmi, maks. 2 mahasiswa/jam per dosen.
MAX_SESI_PER_JAM = 2
HARI_PY = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
JENIS_UJIAN = ("Proposal", "Hasil", "Skripsi", "Tugas Akhir", "Sidang")
SLOT_UJIAN = [
    {"label": "Pagi", "jam": "08:00 - 10:00"},
    {"label": "Siang", "jam": "13:00 - 15:00"},
    {"label": "Sore", "jam": "15:30 - 17:30"},
]

CATATAN = [
    "Alur TA mengikuti standar universitas (2 tahap): mahasiswa mengajukan judul dengan melampirkan Dokumen Pengajuan Tugas Akhir dan Dokumen Kartu Bimbingan Tugas Akhir (format PDF atau DOCX, status Menunggu Seleksi), lalu Admin Prodi / Kajur meninjau dokumen, kemiripan judul, dan rekomendasi dosen untuk menetapkan Pembimbing 1 & Pembimbing 2 terlebih dahulu.",
    "Setelah proposal disetujui pembimbing (ACC Layak Ujian), Admin Prodi menetapkan 1-3 Dosen Penguji pada menu Seleksi & Penetapan sehingga mahasiswa siap dijadwalkan ujian pada hari Jumat.",
    "Jadwal ujian ditetapkan oleh Admin Prodi khusus pada hari Jumat dengan 3 sesi resmi: Pagi (08:00 - 10:00), Siang (13:00 - 15:00), dan Sore (15:30 - 17:30).",
    "Jadwal Otomatis Jumat (57 kandidat) dioptimasi menggunakan model MILP (SciPy HiGHS) khusus hari Jumat: 57/57 terjadwal valid, maks. 2 mahasiswa/jam per dosen (12 irisan paralel 2/2, maks. 2 ujian/dosen/Jumat), dan bebas bentrok jadwal mengajar Jumat.",
    "Kuota bimbingan diseragamkan untuk seluruh dosen (TI maupun Nonbase): maks. 8 Pembimbing 1, 8 Pembimbing 2, dan 12 Penguji per semester. Sistem memakai batas lunak (soft limit): beban aktif otomatis berkurang saat mahasiswa ditandai Lulus, bertambah saat ada pengajuan baru, dan jika melebihi kuota tetap bisa ditetapkan dengan tanda OVER.",
]

LIMITS = dict(title=300, abstract=5000, role=10, p1=150, p2=150, kbk=20)

_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS topik1_pengajuan (
    id INTEGER PRIMARY KEY,
    nim TEXT NOT NULL,
    nama TEXT NOT NULL,
    angkatan TEXT NOT NULL,
    pa TEXT NOT NULL,
    judul TEXT NOT NULL,
    abstrak TEXT NOT NULL,
    kbk_pilihan TEXT NOT NULL,
    kbk_prediksi TEXT NOT NULL,
    status TEXT NOT NULL,
    p1_key TEXT NOT NULL,
    p1_nama TEXT NOT NULL,
    p2_key TEXT NOT NULL,
    p2_nama TEXT NOT NULL,
    penguji_keys TEXT NOT NULL DEFAULT '',
    penguji_nama TEXT NOT NULL DEFAULT '',
    surat_pa_file TEXT NOT NULL DEFAULT '',
    surat_kbk_file TEXT NOT NULL DEFAULT '',
    catatan TEXT NOT NULL,
    ditetapkan_oleh TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
)
"""

_HISTORY_SQL = """
CREATE TABLE IF NOT EXISTS topik1_riwayat (
    id INTEGER PRIMARY KEY,
    pengajuan_id INTEGER NOT NULL,
    aksi TEXT NOT NULL,
    p1_lama TEXT NOT NULL,
    p2_lama TEXT NOT NULL,
    penguji_lama TEXT NOT NULL DEFAULT '',
    p1_baru TEXT NOT NULL,
    p2_baru TEXT NOT NULL,
    penguji_baru TEXT NOT NULL DEFAULT '',
    catatan TEXT NOT NULL,
    oleh TEXT NOT NULL,
    created_at TEXT NOT NULL
)
"""

_KELULUSAN_SQL = """
CREATE TABLE IF NOT EXISTS topik1_kelulusan (
    nim TEXT PRIMARY KEY,
    status_lulus TEXT NOT NULL,
    oleh TEXT NOT NULL,
    updated_at TEXT NOT NULL
)
"""

_JADWAL_SQL = """
CREATE TABLE IF NOT EXISTS topik1_jadwal (
    id INTEGER PRIMARY KEY,
    nim TEXT NOT NULL,
    mahasiswa TEXT NOT NULL,
    angkatan TEXT NOT NULL,
    jenis TEXT NOT NULL,
    tanggal TEXT NOT NULL,
    hari TEXT NOT NULL,
    slot_label TEXT NOT NULL,
    jam TEXT NOT NULL,
    ruang TEXT NOT NULL,
    pembimbing TEXT NOT NULL,
    penguji TEXT NOT NULL,
    pembimbing_keys TEXT NOT NULL,
    penguji_keys TEXT NOT NULL,
    konflik TEXT NOT NULL,
    oleh TEXT NOT NULL,
    created_at TEXT NOT NULL
)
"""


class DataMissing(RuntimeError):
    pass


def _to_min(hm):
    h, m = str(hm).strip().split(":")
    return int(h) * 60 + int(m)


def ranges_overlap(jam_a, jam_b):
    """Cek apakah dua rentang jam 'HH:MM - HH:MM' saling tumpang tindih."""
    try:
        a1, a2 = (_to_min(x) for x in str(jam_a).split("-"))
        b1, b2 = (_to_min(x) for x in str(jam_b).split("-"))
        return a1 < b2 and b1 < a2
    except Exception:
        return str(jam_a).strip() == str(jam_b).strip()


def norm_nim(nim):
    nim = (nim or "").strip().upper()
    return re.sub(r"^EIE", "E1E", nim)


def tokens(text):
    return set(norm(text or "").split())


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _table_columns(c, table):
    if os.getenv("DATABASE_URL", "").strip():
        rows = c.execute(
            "SELECT column_name AS name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=?",
            (table,),
        ).fetchall()
    else:
        rows = c.execute(f"PRAGMA table_info({table})").fetchall()
    return {r["name"] for r in rows}


def upload_dir():
    from backend.app.core.config import DB
    d = DB.parent / "uploads" / "topik1"
    d.mkdir(parents=True, exist_ok=True)
    return d


def ensure_pengajuan_table(c):
    c.execute(_TABLE_SQL)
    c.execute(_HISTORY_SQL)
    c.execute(_KELULUSAN_SQL)
    c.execute(_JADWAL_SQL)
    c.execute(
        """CREATE TABLE IF NOT EXISTS topik1_pengajuan_meta (
            pengajuan_id INTEGER PRIMARY KEY,
            kemiripan_skor REAL,
            kemiripan_status TEXT NOT NULL DEFAULT '',
            acc_pembimbing INTEGER NOT NULL DEFAULT 0,
            acc_oleh TEXT NOT NULL DEFAULT '',
            acc_at TEXT NOT NULL DEFAULT ''
        )"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS topik1_tahap_override (
            nim TEXT PRIMARY KEY,
            tahap TEXT NOT NULL,
            updated_by TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )"""
    )
    cols_p = _table_columns(c, "topik1_pengajuan")
    for col in ("penguji_keys", "penguji_nama", "surat_pa_file", "surat_kbk_file"):
        if col not in cols_p:
            c.execute(f"ALTER TABLE topik1_pengajuan ADD COLUMN {col} TEXT NOT NULL DEFAULT ''")
    cols_h = _table_columns(c, "topik1_riwayat")
    for col in ("penguji_lama", "penguji_baru"):
        if col not in cols_h:
            c.execute(f"ALTER TABLE topik1_riwayat ADD COLUMN {col} TEXT NOT NULL DEFAULT ''")
