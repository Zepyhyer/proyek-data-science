"""Konstanta, skema SQL, dan fungsi pembantu Topik 1 (Tugas Akhir)."""
import os
import re
from datetime import date, datetime, timezone
from pathlib import Path

from backend.app.core.config import ROOT
from .engine import NON_KETUA_PENGUJI_KEYS, norm

DATA_DIR = Path(os.environ.get("TOPIK1_DATA", ROOT / "data" / "tugas_akhir"))

# Ambang monitoring:
# - Sudah penetapan pembimbing namun Belum Proposal: maks. 90 hari (peringatan oranye)
# - Sudah Proposal menuju Sidang Komisi / Skripsi: maks. 180 hari (peringatan merah)
# Default MIN_SELESAI_HARI=0 untuk mode demo agar alur Proposal -> Skripsi -> Lulus bisa diuji di hari yang sama.
BATAS_HARI = {
    "Belum Proposal": 90,
    "Proposal": 180,
    "Sidang Komisi": 180,
    "Skripsi": 180,
    "Tugas Akhir": 180,
    "Ujian Skripsi": 180,
    "Yudisium / Kelulusan": 180,
}
MIN_SELESAI_HARI = max(0, int(os.environ.get("TA_MIN_SELESAI_HARI", "0") or 0))
# Default STRICT_EXAM_DATE=0 untuk mode demo agar tahap setelah Proposal/Skripsi & Tandai Lulus
# langsung aktif setelah jadwal ujian terbentuk tanpa harus menunggu hari Jumat terlewati.
STRICT_EXAM_DATE = os.environ.get("TA_STRICT_EXAM_DATE", "0").strip() == "1"
ALUR = ["Belum Proposal", "Proposal", "Sidang Komisi", "Ujian Skripsi", "Wisuda"]
TAHAP_PENGAJUAN = (
    "Pengajuan Judul",
    "Pengajuan Proposal",
    "Sidang Komisi",
    "Ujian Skripsi",
    "Yudisium / Kelulusan",
)

# 12 berkas pendaftaran ujian proposal sesuai SOP Jurusan Teknik Informatika UHO.
# Set TA_REQUIRE_PROPOSAL_DOCS=1 untuk mewajibkan seluruh 12 berkas saat maju ke Pengajuan Proposal
# (default 0 untuk mode demo agar mahasiswa dapat mengunggah sebagian/seluruh berkas atau langsung lanjut).
REQUIRE_PROPOSAL_DOCS = os.environ.get("TA_REQUIRE_PROPOSAL_DOCS", "0").strip() == "1"
PROPOSAL_DOCS = (
    ("formulir_pendaftaran", 1, "Formulir pendaftaran ujian proposal", "SOP Jurusan"),
    ("bukti_ukt", 2, "Bukti pembayaran UKT semester berjalan", "Pasal 63 ayat (2)"),
    ("krs_ta", 3, "KRS semester berjalan yang memprogramkan Tugas Akhir (EEA68080)", "Pasal 90 ayat (4)"),
    ("transkrip_sementara", 4, "Transkrip nilai sementara (minimal 120 SKS lulus)", "SOP Jurusan"),
    ("ijazah_sma", 5, "Fotokopi ijazah SMA/sederajat", ""),
    ("kesediaan_pembimbing", 6, "Surat Kesediaan Pembimbing", "SOP Jurusan"),
    (
        "kartu_bimbingan",
        7,
        "Kartu bimbingan tahap proposal dari setiap pembimbing, minimal 4 dan maksimal 8 kali (Lampiran 2)",
        "SOP Jurusan",
    ),
    (
        "lembar_persetujuan",
        8,
        "Lembar persetujuan ujian proposal yang ditandatangani kedua pembimbing",
        "SOP Jurusan",
    ),
    (
        "bukti_kehadiran",
        9,
        "Bukti Kehadiran Peserta Ujian Proposal, minimal 7 kali (Lampiran 5)",
        "SOP Jurusan",
    ),
    ("sertifikat_toefl", 10, "Bukti/Sertifikat TOEFL yang dikeluarkan UPA Bahasa UHO", "SOP Jurusan"),
    (
        "naskah_proposal",
        11,
        "Naskah proposal (BAB I–III) cetak sesuai jumlah pembimbing dan penguji, serta PDF",
        "SOP Jurusan",
    ),
    ("cek_similarity", 12, "Hasil cek similarity proposal (paling tinggi 20%)", "Pasal 120 ayat (11); SOP Jurusan"),
)
PROPOSAL_DOC_BY_KEY = {
    key: {"key": key, "no": no, "label": label, "dasar": dasar}
    for key, no, label, dasar in PROPOSAL_DOCS
}

# 6 berkas pendaftaran sidang komisi sesuai SOP Jurusan Teknik Informatika UHO.
# Set TA_REQUIRE_KOMISI_DOCS=1 untuk mewajibkan seluruh 6 berkas saat maju ke Sidang Komisi
# (default 0 untuk mode demo agar mahasiswa dapat mengunggah sebagian/seluruh berkas atau langsung lanjut).
REQUIRE_KOMISI_DOCS = os.environ.get("TA_REQUIRE_KOMISI_DOCS", "0").strip() == "1"
KOMISI_DOCS = (
    ("formulir_komisi", 1, "Formulir pendaftaran sidang komisi", "SOP Jurusan"),
    ("krs_komisi", 2, "KRS semester berjalan yang memprogramkan Tugas Akhir", "Pasal 90 ayat (4)"),
    ("berita_acara_proposal", 3, "Berita acara ujian proposal", "Pasal 122 ayat (2) huruf d"),
    (
        "kartu_bimbingan_komisi",
        4,
        "Kartu bimbingan tahap sidang komisi dari setiap pembimbing, minimal 4 dan maksimal 8 kali (Lampiran 2)",
        "SOP Jurusan",
    ),
    ("naskah_hasil", 5, "Naskah hasil penelitian (BAB I–VI) untuk kedua pembimbing", "SOP Jurusan"),
    ("bahan_presentasi", 6, "Bahan presentasi hasil penelitian", "SOP Jurusan"),
)
KOMISI_DOC_BY_KEY = {
    key: {"key": key, "no": no, "label": label, "dasar": dasar}
    for key, no, label, dasar in KOMISI_DOCS
}

# 14 berkas pendaftaran ujian skripsi sesuai SOP Jurusan Teknik Informatika UHO.
# Set TA_REQUIRE_SKRIPSI_DOCS=1 untuk mewajibkan seluruh 14 berkas saat maju ke Ujian Skripsi
# (default 0 untuk mode demo agar mahasiswa dapat mengunggah sebagian/seluruh berkas atau langsung lanjut).
REQUIRE_SKRIPSI_DOCS = os.environ.get("TA_REQUIRE_SKRIPSI_DOCS", "0").strip() == "1"
SKRIPSI_DOCS = (
    ("formulir_skripsi", 1, "Formulir pendaftaran ujian skripsi", "SOP Jurusan"),
    (
        "bukti_ukt_skripsi",
        2,
        "Bukti pembayaran UKT semester berjalan / bebas tanggungan biaya",
        "Pasal 119 huruf l",
    ),
    ("krs_skripsi", 3, "KRS semester berjalan yang memprogramkan Tugas Akhir", "Pasal 90 ayat (4)"),
    (
        "transkrip_skripsi",
        4,
        "Transkrip nilai: seluruh mata kuliah kecuali TA lulus tanpa nilai E, IPK ≥ 2,76",
        "Pasal 122 ayat (2) huruf a–b",
    ),
    ("surat_tugas_pembimbing", 5, "Surat Tugas Pembimbing Yang Masih Berlaku", "SOP Jurusan"),
    ("daftar_hadir_komisi", 6, "Daftar Hadir Peserta Sidang Komisi (Lampiran 7)", "SOP Jurusan"),
    ("berita_acara_komisi", 7, "Berita Acara Sidang Komisi (Lampiran 8)", "SOP Jurusan"),
    ("kartu_bimbingan_lengkap", 8, "Kartu Bimbingan Lengkap", "Pasal 120 ayat (6)–(8)"),
    (
        "lembar_persetujuan_skripsi",
        9,
        "Lembar persetujuan ujian skripsi yang ditandatangani kedua pembimbing",
        "SOP Jurusan",
    ),
    ("sertifikat_toefl_skripsi", 10, "Bukti/Sertifikat TOEFL", "SOP Jurusan"),
    (
        "bebas_plagiat",
        11,
        "Surat pernyataan bebas plagiat bermeterai (Lampiran 10)",
        "Pasal 120 ayat (11)",
    ),
    (
        "naskah_skripsi",
        12,
        "Naskah skripsi cetak untuk 2 pembimbing dan 3 penguji, serta PDF",
        "SOP Jurusan",
    ),
    ("cek_similarity_skripsi", 13, "Hasil cek similarity naskah skripsi (paling tinggi 20%)", "SOP Jurusan"),
    ("bukti_submisi_jurnal", 14, "Bukti submisi artikel jurnal dari hasil skripsi", "SOP Jurusan"),
)
SKRIPSI_DOC_BY_KEY = {
    key: {"key": key, "no": no, "label": label, "dasar": dasar}
    for key, no, label, dasar in SKRIPSI_DOCS
}

# 5 berkas dummy kelengkapan Yudisium / Penyelesaian Skripsi (sementara hingga daftar SOP final ditetapkan).
# Masuk ke tahap Yudisium bisa parsial, namun tombol Tandai Lulus oleh Kajur/Admin baru aktif
# setelah jadwal Ujian Skripsi terlewati dan seluruh 5 berkas Yudisium ini lengkap.
REQUIRE_YUDISIUM_DOCS = os.environ.get("TA_REQUIRE_YUDISIUM_DOCS", "0").strip() == "1"
YUDISIUM_DOCS = (
    (
        "lembar_pengesahan_skripsi",
        1,
        "Lembar Pengesahan Skripsi yang ditandatangani Pembimbing, Penguji, dan Ketua Jurusan",
        "SOP Jurusan (Dummy)",
    ),
    (
        "naskah_skripsi_final",
        2,
        "Naskah Skripsi Final Hasil Revisi (PDF)",
        "SOP Jurusan (Dummy)",
    ),
    (
        "surat_bebas_pustaka",
        3,
        "Surat Keterangan Bebas Pustaka / Perpustakaan",
        "SOP Jurusan (Dummy)",
    ),
    (
        "bukti_penyerahan_skripsi",
        4,
        "Bukti Penyerahan Skripsi & Artikel Jurnal ke Jurusan",
        "SOP Jurusan (Dummy)",
    ),
    (
        "formulir_yudisium",
        5,
        "Formulir Pendaftaran Yudisium / Wisuda",
        "SOP Jurusan (Dummy)",
    ),
)
YUDISIUM_DOC_BY_KEY = {
    key: {"key": key, "no": no, "label": label, "dasar": dasar}
    for key, no, label, dasar in YUDISIUM_DOCS
}


def exam_schedule_passed(jadwal_row, now_dt=None):
    """Kembalikan True jika jadwal ujian sudah ada (dan telah terlewati bila TA_STRICT_EXAM_DATE=1)."""
    if not jadwal_row:
        return False
    tgl = str(jadwal_row.get("Tanggal") or jadwal_row.get("tanggal") or "").strip()[:10]
    jam = str(jadwal_row.get("Jam") or jadwal_row.get("jam") or "").strip()
    if not tgl:
        return False
    try:
        d = date.fromisoformat(tgl)
    except ValueError:
        return False
    if not STRICT_EXAM_DATE:
        return True
    end_h, end_m = 23, 59
    if "-" in jam:
        end_part = jam.split("-")[-1].strip()
        m = re.match(r"^(\d{1,2}):(\d{2})$", end_part)
        if m:
            end_h, end_m = min(23, int(m.group(1))), min(59, int(m.group(2)))
    end_dt = datetime(d.year, d.month, d.day, end_h, end_m)
    cur = now_dt or datetime.now()
    return cur >= end_dt


def semester_from_date(date_str):
    """Konversi tanggal YYYY-MM-DD (atau ISO datetime) ke label semester akademik UHO.

    Aturan kalender akademik UHO:
    - Agustus s.d. Januari  -> Ganjil YYYY/(YYYY+1)
    - Februari s.d. Juli    -> Genap (YYYY-1)/YYYY
    """
    raw = str(date_str or "").strip()
    m = re.match(r"^(\d{4})-(\d{2})(?:-(\d{2}))?", raw)
    if not m:
        return ""
    y = int(m.group(1))
    mo = int(m.group(2))
    if mo >= 8:
        return f"Ganjil {y}/{y + 1}"
    if mo == 1:
        return f"Ganjil {y - 1}/{y}"
    return f"Genap {y - 1}/{y}"


def current_semester_label(today_d=None):
    d = today_d or date.today()
    return semester_from_date(d.isoformat())


def semester_sort_key(label):
    """Urutkan semester terbaru di atas (Genap 2025/2026 > Ganjil 2025/2026 > Genap 2024/2025)."""
    s = str(label or "").strip()
    m = re.match(r"^(Ganjil|Genap)\s+(\d{4})/(\d{4})$", s, re.I)
    if m:
        term = 1 if m.group(1).lower() == "ganjil" else 2
        return (2, int(m.group(2)), term, s)
    m_yr = re.search(r"(20\d{2})", s)
    if m_yr:
        return (1, int(m_yr.group(1)), 0, s)
    return (0, 0, 0, s)

# Kuota seragam per semester untuk seluruh dosen (TI maupun Nonbase); soft limit (boleh lebih dengan tanda OVER).
# Pembimbing 1 = 8, Pembimbing 2 = 8, Ketua Penguji = 8, dan Anggota Penguji (gabungan Anggota 1 + Anggota 2) = 8.
UNIFORM_CAPACITY = {
    "P1": 8,
    "P2": 8,
    "Ketua_Penguji": 8,
    "Anggota_Penguji": 8,
    "Penguji": 8,
}

# Batas keras penjadwalan ujian: khusus hari Jumat, 3 sesi resmi, maks. 2 mahasiswa/jam per dosen.
MAX_SESI_PER_JAM = 2
HARI_PY = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
JENIS_UJIAN = ("Proposal", "Hasil", "Skripsi", "Tugas Akhir", "Sidang", "Sidang Komisi")
SLOT_UJIAN = [
    {"label": "Pagi", "jam": "08:00 - 10:00"},
    {"label": "Siang", "jam": "13:00 - 15:00"},
    {"label": "Sore", "jam": "15:30 - 17:30"},
]

CATATAN = [
    "Alur TA mengikuti 2 tahap: saat mahasiswa mengajukan judul, sistem menyiapkan rekomendasi Pembimbing 1 & Pembimbing 2 di sisi Ketua Jurusan / Admin Prodi (belum tampil di akun mahasiswa hingga ditetapkan). Ketua Jurusan / Prodi menetapkan Pembimbing 1 & 2 terlebih dahulu tanpa Tim Penguji.",
    "Setelah Pembimbing disahkan dan proposal disetujui pembimbing (ACC Layak Ujian), Ketua Jurusan / Admin Prodi menetapkan 1-3 Dosen Penguji pada menu Seleksi & Penetapan sehingga mahasiswa siap dijadwalkan ujian pada hari Jumat.",
    (
        f"Batas durasi pemantauan TA: sudah penetapan pembimbing namun Belum Proposal maks. 90 hari (peringatan oranye), dan Proposal menuju Skripsi maks. 180 hari (peringatan merah). "
        f"Mahasiswa tidak dapat menyelesaikan TA / ditandai Lulus jika lama pengerjaan kurang dari {MIN_SELESAI_HARI} hari."
        if MIN_SELESAI_HARI > 0
        else "Batas durasi pemantauan TA: sudah penetapan pembimbing namun Belum Proposal maks. 90 hari (peringatan oranye), dan Proposal menuju Skripsi maks. 180 hari (peringatan merah)."
    ),
    "Jadwal ujian ditetapkan oleh Admin Prodi khusus pada hari Jumat dengan 3 sesi resmi: Pagi (08:00 - 10:00), Siang (13:00 - 15:00), dan Sore (15:30 - 17:30).",
    "Jadwal ujian hari Jumat disusun saat mahasiswa menekan tombol Ajukan Jadwal pada tahap Pengajuan Proposal maupun Ujian Skripsi dengan aturan bebas bentrok jadwal mengajar Jumat, jeda minimal 30 hari, dan maksimal 2 mahasiswa/jam per dosen, serta dapat diubah dan dikonfirmasi (Fix) oleh Ketua Jurusan.",
    "Kuota per semester diseragamkan untuk seluruh dosen (TI maupun Nonbase): Pembimbing 1 maks. 8, Pembimbing 2 maks. 8, Ketua Penguji maks. 8, dan Anggota Penguji (gabungan Anggota Penguji 1 + Anggota Penguji 2) maks. 8 mahasiswa. Sistem memakai batas lunak (soft limit): beban aktif otomatis berkurang saat mahasiswa ditandai Lulus, bertambah saat ada pengajuan baru, dan jika melebihi kuota tetap bisa ditetapkan dengan tanda OVER.",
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
    surat_plagiarisme_file TEXT NOT NULL DEFAULT '',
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
    status_jadwal TEXT NOT NULL DEFAULT 'Fix',
    oleh TEXT NOT NULL,
    created_at TEXT NOT NULL
)
"""


_MAHASISWA_TA_SQL = """
CREATE TABLE IF NOT EXISTS topik1_mahasiswa_ta (
    nim TEXT PRIMARY KEY,
    nama TEXT NOT NULL,
    hp TEXT NOT NULL DEFAULT '',
    pa TEXT NOT NULL DEFAULT '',
    angkatan TEXT NOT NULL DEFAULT '',
    tahap TEXT NOT NULL,
    tgl_mulai TEXT NOT NULL DEFAULT '',
    p1_nama TEXT NOT NULL DEFAULT '',
    p2_nama TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
)
"""


_MONITOR_HIDDEN_SQL = """
CREATE TABLE IF NOT EXISTS topik1_monitor_hidden (
    nim TEXT PRIMARY KEY,
    oleh TEXT NOT NULL,
    updated_at TEXT NOT NULL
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
    c.execute(_MAHASISWA_TA_SQL)
    c.execute(_MONITOR_HIDDEN_SQL)
    c.execute(
        """CREATE TABLE IF NOT EXISTS topik1_pengajuan_meta (
            pengajuan_id INTEGER PRIMARY KEY,
            kemiripan_skor REAL,
            kemiripan_status TEXT NOT NULL DEFAULT '',
            acc_pembimbing INTEGER NOT NULL DEFAULT 0,
            acc_oleh TEXT NOT NULL DEFAULT '',
            acc_at TEXT NOT NULL DEFAULT '',
            tahap_pengajuan TEXT NOT NULL DEFAULT 'Pengajuan Judul'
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
    c.execute(
        """CREATE TABLE IF NOT EXISTS topik1_penguji_override (
            nim TEXT PRIMARY KEY,
            penguji TEXT NOT NULL,
            penguji_keys TEXT NOT NULL DEFAULT '[]',
            updated_by TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS topik1_proposal_berkas (
            pengajuan_id INTEGER NOT NULL,
            doc_key TEXT NOT NULL,
            file_name TEXT NOT NULL,
            orig_name TEXT NOT NULL DEFAULT '',
            uploaded_at TEXT NOT NULL,
            PRIMARY KEY (pengajuan_id, doc_key)
        )"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS topik1_komisi_berkas (
            pengajuan_id INTEGER NOT NULL,
            doc_key TEXT NOT NULL,
            file_name TEXT NOT NULL,
            orig_name TEXT NOT NULL DEFAULT '',
            uploaded_at TEXT NOT NULL,
            PRIMARY KEY (pengajuan_id, doc_key)
        )"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS topik1_skripsi_berkas (
            pengajuan_id INTEGER NOT NULL,
            doc_key TEXT NOT NULL,
            file_name TEXT NOT NULL,
            orig_name TEXT NOT NULL DEFAULT '',
            uploaded_at TEXT NOT NULL,
            PRIMARY KEY (pengajuan_id, doc_key)
        )"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS topik1_yudisium_berkas (
            pengajuan_id INTEGER NOT NULL,
            doc_key TEXT NOT NULL,
            file_name TEXT NOT NULL,
            orig_name TEXT NOT NULL DEFAULT '',
            uploaded_at TEXT NOT NULL,
            PRIMARY KEY (pengajuan_id, doc_key)
        )"""
    )
    cols_p = _table_columns(c, "topik1_pengajuan")
    for col in ("penguji_keys", "penguji_nama", "surat_pa_file", "surat_kbk_file", "surat_plagiarisme_file"):
        if col not in cols_p:
            c.execute(f"ALTER TABLE topik1_pengajuan ADD COLUMN {col} TEXT NOT NULL DEFAULT ''")
    cols_m = _table_columns(c, "topik1_pengajuan_meta")
    if "tahap_pengajuan" not in cols_m:
        c.execute("ALTER TABLE topik1_pengajuan_meta ADD COLUMN tahap_pengajuan TEXT NOT NULL DEFAULT 'Pengajuan Judul'")
    cols_h = _table_columns(c, "topik1_riwayat")
    for col in ("penguji_lama", "penguji_baru"):
        if col not in cols_h:
            c.execute(f"ALTER TABLE topik1_riwayat ADD COLUMN {col} TEXT NOT NULL DEFAULT ''")
    cols_j = _table_columns(c, "topik1_jadwal")
    if "status_jadwal" not in cols_j:
        c.execute("ALTER TABLE topik1_jadwal ADD COLUMN status_jadwal TEXT NOT NULL DEFAULT 'Fix'")
