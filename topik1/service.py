"""Logika data Topik 1: pembatasan data per role, pengajuan judul TA otomatis, dan mesin rekomendasi."""
import json
import os
import re
import shutil
import subprocess
import sys
import time
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path

from backend.app.core.database import connect
from .engine import Engine, norm

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = Path(os.environ.get("TOPIK1_DATA", ROOT / "data" / "topik1"))

# Ambang monitoring dari revisi Pak Rizal: Proposal 90 hari, Skripsi/TA 180 hari.
BATAS_HARI = {"Proposal": 90, "Skripsi": 180, "Tugas Akhir": 180}
ALUR = ["Belum Proposal", "Proposal", "Skripsi / Tugas Akhir", "Wisuda"]

# Kuota seragam per semester untuk seluruh dosen (TI maupun MIPA); soft limit (boleh lebih dengan tanda OVER).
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
    for col in ("penguji_keys", "penguji_nama"):
        if col not in cols_p:
            c.execute(f"ALTER TABLE topik1_pengajuan ADD COLUMN {col} TEXT NOT NULL DEFAULT ''")
    cols_h = _table_columns(c, "topik1_riwayat")
    for col in ("penguji_lama", "penguji_baru"):
        if col not in cols_h:
            c.execute(f"ALTER TABLE topik1_riwayat ADD COLUMN {col} TEXT NOT NULL DEFAULT ''")


class Store:
    def __init__(self):
        data_file, index_file = DATA_DIR / "data.json", DATA_DIR / "index.bin"
        if not data_file.is_file() or not index_file.is_file():
            raise DataMissing(
                "Data Topik 1 belum tersedia. Salin data.json dan index.bin ke folder data/topik1/."
            )
        self.d = json.loads(data_file.read_text(encoding="utf-8"))
        from backend.app.core.dataset_loader import source_frame
        monitor=source_frame(data_file,'monitor',as_text=True)
        if monitor is not None:self.d['monitor']=monitor.fillna('').to_dict('records')
        self.engine = Engine(index_file)
        self.keys = set(self.engine.keys)
        for row in self.d["schedule"]:
            self.keys.update(row.get("Pembimbing_Keys", []))
            self.keys.update(row.get("Penguji_Keys", []))
        for row in self.d["exam_candidates"]:
            self.keys.update(row.get("p_keys", []))
            self.keys.update(row.get("u_keys", []))
        self.profile_by_key = {p["key"]: p for p in self.d["profiles"]}
        self.summary_by_name = {norm(s["Dosen"]): s for s in self.d["summary"]}
        self.monitor_by_nim = {norm_nim(r["nim"]): r for r in self.d["monitor"]}
        self.friday_schedule = []
        self.friday_benchmark = []
        self.friday_meta = {}
        self._load_friday_milp()

    def _load_friday_milp(self):
        """Muat jadwal Jumat hasil optimasi model MILP (SciPy HiGHS) jika tersedia."""
        from backend.app.core.database import DB
        live_file=DB.parent/"jadwal_jumat_live.json"
        milp_file = live_file if live_file.is_file() else DATA_DIR / "jadwal_jumat_milp.json"
        if milp_file.is_file():
            try:
                blob = json.loads(milp_file.read_text(encoding="utf-8"))
                sched = blob.get("schedule") or []
                if sched or (live_file.is_file() and "schedule" in blob):
                    self.friday_schedule = sched
                    self.friday_benchmark = blob.get("benchmark") or []
                    self.friday_meta = dict(
                        solver=blob.get("solver") or "SciPy HiGHS MILP",
                        metode=blob.get("metode_terpilih") or "MILP Jumat Toleransi (Maks 2/slot)",
                        generated_at=blob.get("generated_at") or "",
                        meta=blob.get("meta") or {},
                        audit=blob.get("audit") or {},
                    )
                    return
            except Exception:
                pass
        # Fallback aman bila berkas hasil MILP belum dibangkitkan
        self.friday_schedule = self._build_friday_schedule()
        self.friday_benchmark = self.d.get("benchmark") or []
        self.friday_meta = dict(
            solver="Fallback Heuristik",
            metode="Heuristik Jumat (Maks 2/slot)",
            generated_at="",
            meta={},
            audit={},
        )

    def run_milp_friday(self):
        """Jalankan ulang model optimasi MILP khusus hari Jumat (SciPy HiGHS) dan muat ulang hasilnya."""
        milp_script = Path(__file__).resolve().parent / "milp_jumat.py"
        if not milp_script.is_file():
            raise ValueError("Modul solver MILP Jumat tidak ditemukan.")
        candidates_py = [sys.executable]
        sys_py = shutil.which("python")
        if sys_py and os.path.abspath(sys_py) != os.path.abspath(sys.executable):
            candidates_py.append(sys_py)

        last_err = ""
        for py in candidates_py:
            try:
                chk = subprocess.run(
                    [py, "-c", "import scipy.optimize"],
                    capture_output=True,
                    text=True,
                    timeout=10,
                )
                if chk.returncode != 0:
                    last_err = chk.stderr.strip() or "SciPy belum tersedia."
                    continue
                proc = subprocess.run(
                    [py, str(milp_script), "--operational"],
                    capture_output=True,
                    text=True,
                    timeout=90,
                )
                if proc.returncode != 0:
                    raise ValueError(proc.stderr.strip() or proc.stdout.strip() or "Optimasi MILP gagal.")
                self._load_friday_milp()
                return self.friday_meta
            except subprocess.TimeoutExpired:
                raise ValueError("Waktu eksekusi solver MILP melebihi batas.")
        raise ValueError(f"SciPy tidak tersedia untuk menjalankan optimasi MILP ulang ({last_err}).")

    def _teach_conflict_jumat(self, dk, jam):
        """Kembalikan (jam_ajar, nama_mk) jika dosen mengajar pada Jumat yang tumpang tindih dengan jam ujian."""
        for tjam, mk in (self.d["teaching_busy"].get(dk) or {}).get("Jumat", {}).items():
            if ranges_overlap(tjam, jam):
                return tjam, mk
        return None

    def _build_friday_schedule(self):
        """Susun jadwal otomatis 57 kandidat khusus hari Jumat (Pagi 08:00-10:00, Siang 13:00-15:00, Sore 15:30-17:30).

        Mematuhi aturan keras: khusus Jumat, bebas bentrok mengajar Jumat, 1 ruangan per sesi,
        dan maksimal 2 mahasiswa per dosen pada jam yang sama.
        """
        rooms = self.d["rooms"]
        fridays = [(date(2027, 1, 8) + timedelta(weeks=w)).isoformat() for w in range(20)]
        room_used = set()
        doc_slot = {}
        rows = []

        for idx, cand in enumerate(self.d["exam_candidates"], 1):
            p_keys = list(dict.fromkeys(cand.get("p_keys") or []))
            u_keys = list(dict.fromkeys(cand.get("u_keys") or []))
            docs = list(dict.fromkeys([*p_keys, *u_keys]))
            best = None
            for wi, tgl in enumerate(fridays):
                for si, slot in enumerate(SLOT_UJIAN):
                    jam = slot["jam"]
                    if any(self._teach_conflict_jumat(dk, jam) for dk in docs):
                        continue
                    counts = [len(doc_slot.get((tgl, jam, dk), [])) for dk in docs]
                    if any(c >= MAX_SESI_PER_JAM for c in counts):
                        continue
                    free_rooms = [r for r in rooms if (tgl, jam, r) not in room_used]
                    if not free_rooms:
                        continue
                    score = (sum(counts), wi, si)
                    if best is None or score < best[0]:
                        best = (score, tgl, slot["label"], jam, free_rooms[0])
                    if sum(counts) == 0:
                        break
                if best and best[0][0] == 0:
                    break
            if not best:
                continue
            _, tgl, lbl, jam, rg = best
            room_used.add((tgl, jam, rg))
            overlaps_notes = []
            for dk in docs:
                prev = doc_slot.get((tgl, jam, dk), [])
                if prev:
                    overlaps_notes.append(f"{self._pretty_doc(dk)} (2/{MAX_SESI_PER_JAM} · {prev[0][1]})")
                doc_slot.setdefault((tgl, jam, dk), []).append((cand["nama"], rg))
            rows.append(
                dict(
                    No=str(idx),
                    Tanggal=tgl,
                    Hari="Jumat",
                    Slot=lbl,
                    Jam=jam,
                    Ruang=rg,
                    NIM=norm_nim(cand.get("nim")),
                    Mahasiswa=cand["nama"],
                    Angkatan=str(cand.get("angkatan") or ""),
                    Jenis=cand.get("jenis") or "Proposal",
                    Pembimbing=cand.get("pembimbing") or "",
                    Penguji=cand.get("penguji") or "",
                    Pembimbing_Keys=p_keys,
                    Penguji_Keys=u_keys,
                    Konflik="; ".join(overlaps_notes) if overlaps_notes else "Aman",
                )
            )
        rows.sort(key=lambda r: (r["Tanggal"], [s["jam"] for s in SLOT_UJIAN].index(r["Jam"]), r["Ruang"]))
        for i, r in enumerate(rows, 1):
            r["No"] = str(i)
        return rows

    # ---------------------------------------------------------------- identitas
    def dosen_key(self, ref):
        """Cari kunci dosen (mis. 'isnawaty') dari nama akun, abaikan gelar."""
        t = tokens(ref)
        found = [k for k in self.keys if set(k.split()) <= t]
        return max(found, key=lambda k: len(k.split())) if found else None

    def extract_keys(self, text):
        """Ekstrak semua kunci dosen unik dari teks daftar dosen dipisah '/'."""
        out = []
        for part in (text or "").split("/"):
            k = self.dosen_key(part)
            if k and k not in out:
                out.append(k)
        return out

    def is_person(self, text, key, ref_tokens):
        """Apakah teks (mungkin berisi beberapa nama dipisah '/') memuat dosen tersebut."""
        for part in (text or "").split("/"):
            t = tokens(part)
            if not t:
                continue
            if key and set(key.split()) <= t:
                return True
            if not key and t <= ref_tokens:
                return True
        return False

    def monitor_roles(self, row, key, ref_tokens):
        roles = []
        if self.is_person(row.get("pa"), key, ref_tokens):
            roles.append("PA")
        if self.is_person(row.get("P1"), key, ref_tokens):
            roles.append("P1")
        if self.is_person(row.get("P2"), key, ref_tokens):
            roles.append("P2")
        return roles

    # ---------------------------------------------------------- pengajuan judul
    def _student_meta(self, nim):
        with connect() as c:
            r = c.execute("SELECT nim, advisor, cohort, data FROM students WHERE nim=?", (nim,)).fetchone()
            if r:
                d = json.loads(r["data"])
                return r["nim"], d.get("nama_mahasiswa") or nim, str(r["cohort"] or ""), str(r["advisor"] or "")
        mon=self.monitor_by_nim.get(norm_nim(nim))
        if mon: return mon["nim"],mon["nama"],str(mon.get("angkatan") or ""),str(mon.get("pa") or "")
        return nim, nim, "", ""

    # ------------------------------------------------------- kuota & kelulusan
    def graduated_map(self):
        with connect() as c:
            ensure_pengajuan_table(c)
            rows = c.execute("SELECT nim, status_lulus, oleh, updated_at FROM topik1_kelulusan").fetchall()
            source=[(r['nim'],json.loads(r['data']).get('status_mahasiswa')) for r in c.execute("SELECT nim,data FROM students")]
        out={norm_nim(r["nim"]):dict(r) for r in rows}
        for m in self.d['monitor']:
            if m.get('tahap')=='Wisuda':out.setdefault(norm_nim(m['nim']),{'nim':m['nim'],'status_lulus':'Lulus','oleh':'Sumber TA','updated_at':'','source_only':True})
        for nim,status in source:
            if status=='lulus' and norm_nim(nim) not in self.monitor_by_nim:out.setdefault(norm_nim(nim),{'nim':nim,'status_lulus':'Lulus','oleh':'Status sumber akademik','updated_at':'','source_only':True})
        return out

    def mark_lulus(self, nim, actor):
        nim_std = norm_nim(nim)
        row = self.monitor_by_nim.get(nim_std)
        if not row:
            raise ValueError("Data mahasiswa pada Monitoring TA tidak ditemukan.")
        if row.get("tahap") == "Wisuda" or row.get("kategori") == "Lulus":
            raise ValueError("Mahasiswa ini sudah berstatus Lulus / Wisuda.")
        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            exists = c.execute("SELECT nim FROM topik1_kelulusan WHERE nim=?", (nim_std,)).fetchone()
            if exists:
                raise ValueError("Mahasiswa ini sudah ditandai Lulus.")
            c.execute(
                "INSERT INTO topik1_kelulusan (nim, status_lulus, oleh, updated_at) VALUES (?,?,?,?)",
                (nim_std, "Lulus", actor, ts),
            )
        affected = []
        p1k = self.dosen_key(row.get("P1"))
        p2k = self.dosen_key(row.get("P2"))
        if p1k and p1k in self.profile_by_key:
            affected.append(f"Pembimbing 1 ({self.profile_by_key[p1k]['Dosen']})")
        if p2k and p2k in self.profile_by_key:
            affected.append(f"Pembimbing 2 ({self.profile_by_key[p2k]['Dosen']})")
        return dict(nim=nim_std, nama=row["nama"], affected=affected, updated_at=ts)

    def unmark_lulus(self, nim):
        nim_std = norm_nim(nim)
        row = self.monitor_by_nim.get(nim_std)
        if not row:
            raise ValueError("Data mahasiswa tidak ditemukan.")
        with connect() as c:
            ensure_pengajuan_table(c)
            exists = c.execute("SELECT nim FROM topik1_kelulusan WHERE nim=?", (nim_std,)).fetchone()
            if not exists:
                raise ValueError("Status kelulusan mahasiswa ini berasal dari data awal dan tidak dapat dibatalkan.")
            c.execute("DELETE FROM topik1_kelulusan WHERE nim=?", (nim_std,))
        return dict(nim=nim_std, nama=row["nama"])

    def live_profiles(self):
        """Hitung beban P1, P2, Penguji, Lulus, dan status OVER secara real-time.

        - Kuota seragam per semester untuk semua dosen (TI & MIPA): P1=8, P2=8, Penguji=12.
        - Mahasiswa yang ditandai Lulus mengurangi beban aktif pembimbingnya (-1) dan menambah Lulus (+1).
        - Pengajuan judul baru yang aktif (bukan Ditolak dan mahasiswanya belum lulus) menambah beban aktif (+1).
        """
        grad = self.graduated_map()
        subs = self.list_pengajuan("admin", "")

        delta_p1 = Counter()
        delta_p2 = Counter()
        delta_u = Counter()
        delta_lulus = Counter()
        baru_p1 = Counter()
        baru_p2 = Counter()
        baru_u = Counter()

        # 1. Kurangi beban dari mahasiswa aktif di monitor yang baru ditandai Lulus
        for nim_std in grad:
            mon = self.monitor_by_nim.get(nim_std)
            if not mon or mon.get("tahap") == "Wisuda" or mon.get("kategori") == "Lulus":
                continue
            p1k = self.dosen_key(mon.get("P1"))
            p2k = self.dosen_key(mon.get("P2"))
            if p1k in self.profile_by_key:
                delta_p1[p1k] -= 1
                delta_lulus[p1k] += 1
            if p2k in self.profile_by_key:
                delta_p2[p2k] -= 1
                if p2k != p1k:
                    delta_lulus[p2k] += 1

        # 2. Tambah beban dari pengajuan judul yang SUDAH ditetapkan resmi oleh Prodi (belum lulus)
        for item in subs:
            if item.get("status") != "Ditetapkan":
                continue
            nim_std = norm_nim(item.get("nim"))
            if nim_std in grad:
                continue
            mon = self.monitor_by_nim.get(nim_std)
            if mon and (mon.get("tahap") == "Wisuda" or mon.get("kategori") == "Lulus"):
                continue
            base_p1 = self.dosen_key(mon.get("P1")) if mon else None
            base_p2 = self.dosen_key(mon.get("P2")) if mon else None

            p1k = item.get("p1_key") or ""
            p2k = item.get("p2_key") or ""
            if p1k in self.profile_by_key and p1k != base_p1:
                delta_p1[p1k] += 1
                baru_p1[p1k] += 1
            if p2k in self.profile_by_key and p2k != base_p2:
                delta_p2[p2k] += 1
                baru_p2[p2k] += 1
            for uk in item.get("penguji_keys_list") or []:
                if uk in self.profile_by_key:
                    delta_u[uk] += 1
                    baru_u[uk] += 1

        cap_p1 = UNIFORM_CAPACITY["P1"]
        cap_p2 = UNIFORM_CAPACITY["P2"]
        cap_u = UNIFORM_CAPACITY["Penguji"]

        out = []
        for p in self.d["profiles"]:
            k = p["key"]
            row = dict(p)
            p1 = max(0, int(p["P1"]) + delta_p1[k])
            p2 = max(0, int(p["P2"]) + delta_p2[k])
            pu = max(0, int(p["Penguji"]) + delta_u[k])
            lulus = max(0, int(p["Lulus"]) + delta_lulus[k])
            row.update(
                P1=p1,
                P2=p2,
                Penguji=pu,
                Lulus=lulus,
                Kapasitas_P1=cap_p1,
                Kapasitas_P2=cap_p2,
                Kapasitas_Penguji=cap_u,
                sisa_p1=max(0, cap_p1 - p1),
                sisa_p2=max(0, cap_p2 - p2),
                sisa_penguji=max(0, cap_u - pu),
                over_p1=max(0, p1 - cap_p1),
                over_p2=max(0, p2 - cap_p2),
                over_penguji=max(0, pu - cap_u),
                is_over=(p1 > cap_p1) or (p2 > cap_p2) or (pu > cap_u),
                baru_p1=baru_p1[k],
                baru_p2=baru_p2[k],
                baru_penguji=baru_u[k],
                lulus_baru=delta_lulus[k],
            )
            out.append(row)
        return out

    def live_loads(self):
        return {
            p["key"]: {"P1": p["P1"], "P2": p["P2"], "Penguji": p["Penguji"]}
            for p in self.live_profiles()
        }

    def _auto_pick(self, judul, abstrak, kbk):
        """Jalankan rekomendasi otomatis memakai beban dinamis & kuota seragam (soft limit)."""
        loads = self.live_loads()
        r1 = self.engine.recommend(
            title=judul, abstract=abstrak, role="P1", kbk=kbk, top_k=3,
            filter_quota=True, loads_override=loads, caps_override=UNIFORM_CAPACITY,
        )
        if not r1["rows"]:
            r1 = self.engine.recommend(
                title=judul, abstract=abstrak, role="P1", kbk=kbk, top_k=3,
                filter_quota=False, loads_override=loads, caps_override=UNIFORM_CAPACITY,
            )
        p1 = r1["rows"][0]

        r2 = self.engine.recommend(
            title=judul, abstract=abstrak, role="P2", p1=p1["key"], top_k=3,
            filter_quota=True, loads_override=loads, caps_override=UNIFORM_CAPACITY,
        )
        if not r2["rows"]:
            r2 = self.engine.recommend(
                title=judul, abstract=abstrak, role="P2", p1=p1["key"], top_k=3,
                filter_quota=False, loads_override=loads, caps_override=UNIFORM_CAPACITY,
            )
        p2 = r2["rows"][0]

        r3 = self.engine.recommend(
            title=judul, abstract=abstrak, role="Penguji", p1=p1["key"], p2=p2["key"], top_k=3,
            filter_quota=True, loads_override=loads, caps_override=UNIFORM_CAPACITY,
        )
        if len(r3["rows"]) < 3:
            r3 = self.engine.recommend(
                title=judul, abstract=abstrak, role="Penguji", p1=p1["key"], p2=p2["key"], top_k=3,
                filter_quota=False, loads_override=loads, caps_override=UNIFORM_CAPACITY,
            )
        penguji_rows = r3["rows"][:3]
        return dict(
            predicted=r1["predicted"],
            p1_key=p1["key"],
            p1_nama=p1["Dosen"],
            p2_key=p2["key"],
            p2_nama=p2["Dosen"],
            penguji_keys=[x["key"] for x in penguji_rows],
            penguji_nama=" / ".join(x["Dosen"] for x in penguji_rows),
        )

    def _format_item(self, item, hist):
        raw_keys = item.get("penguji_keys") or ""
        try:
            keys_list = json.loads(raw_keys) if raw_keys.startswith("[") else [k for k in raw_keys.split("|") if k]
        except Exception:
            keys_list = []
        item["penguji_keys_list"] = keys_list
        item["penguji_list"] = [x.strip() for x in (item.get("penguji_nama") or "").split("/") if x.strip()]
        item["riwayat"] = hist
        admin_edits = sum(1 for h in hist if h.get("aksi") in ("Diubah", "Ditetapkan", "Dipulihkan"))
        item["jumlah_perubahan"] = admin_edits
        item["diubah"] = admin_edits > 0
        item["ditolak"] = item.get("status") == "Ditolak"
        return item

    def _attach_history(self, c, items):
        if not items:
            return items
        by_pid = {}
        for r in c.execute("SELECT * FROM topik1_riwayat ORDER BY id DESC").fetchall():
            by_pid.setdefault(r["pengajuan_id"], []).append(dict(r))
        metas = {r["pengajuan_id"]: dict(r) for r in c.execute("SELECT * FROM topik1_pengajuan_meta").fetchall()}
        for item in items:
            m = metas.get(item["id"], {})
            item.update({
                "kemiripan_skor": m.get("kemiripan_skor"),
                "kemiripan_status": m.get("kemiripan_status") or "",
                "acc_pembimbing": bool(m.get("acc_pembimbing")),
                "acc_oleh": m.get("acc_oleh") or "",
                "acc_at": m.get("acc_at") or "",
            })
            self._format_item(item, by_pid.get(item["id"], []))
        return items

    def list_pengajuan(self, role, ref):
        with connect() as c:
            ensure_pengajuan_table(c)
            if role == "mahasiswa":
                rows = c.execute(
                    "SELECT * FROM topik1_pengajuan WHERE nim=? ORDER BY id DESC",
                    (norm_nim(ref),),
                ).fetchall()
            else:
                rows = c.execute("SELECT * FROM topik1_pengajuan ORDER BY id DESC").fetchall()
            key = self.dosen_key(ref) if role == "dosen" else None
            t = tokens(ref) if role == "dosen" else set()
            out = []
            for r in rows:
                item = dict(r)
                item["bimbingan_saya"] = bool(role == "dosen" and self.is_person(item.get("pa"), key, t))
                out.append(item)
            return self._attach_history(c, out)

    def count_pengajuan_otomatis(self):
        with connect() as c:
            ensure_pengajuan_table(c)
            r = c.execute("SELECT COUNT(*) n FROM topik1_pengajuan WHERE status IN ('Otomatis','Menunggu')").fetchone()
            return int(r["n"]) if r else 0

    def create_pengajuan(self, nim, params):
        if set(params) - {"judul", "abstrak", "kbk"}:
            raise ValueError("Parameter pengajuan tidak dikenal.")
        judul = str(params.get("judul") or "").strip()
        abstrak = str(params.get("abstrak") or "").strip()
        kbk = str(params.get("kbk") or "").strip()
        if not norm(judul):
            raise ValueError("Judul tugas akhir wajib diisi dengan huruf atau angka.")
        if len(judul) > LIMITS["title"]:
            raise ValueError(f"Judul maksimal {LIMITS['title']} karakter.")
        if len(abstrak) > LIMITS["abstract"]:
            raise ValueError(f"Abstrak maksimal {LIMITS['abstract']} karakter.")
        if kbk and kbk not in set(self.engine.groups):
            raise ValueError("Bidang keahlian (KBK) tidak dikenal.")

        if norm_nim(nim) in self.graduated_map():
            raise ValueError("Mahasiswa telah lulus dan tidak dapat mengajukan judul TA.")
        nim_std, nama, angkatan, pa = self._student_meta(nim)
        with connect() as c:
            ensure_pengajuan_table(c)
            st_row = c.execute("SELECT data FROM students WHERE nim=?", (norm_nim(nim_std),)).fetchone()
            if st_row:
                st_data = json.loads(st_row["data"])
                if str(st_data.get("status_mahasiswa", "aktif")).lower() != "aktif":
                    raise ValueError("Hanya mahasiswa berstatus aktif yang dapat mengajukan judul Tugas Akhir.")
            active_sub = c.execute(
                "SELECT id, status FROM topik1_pengajuan WHERE nim=? AND status IN ('Otomatis','Menunggu','Ditetapkan')",
                (norm_nim(nim_std),),
            ).fetchone()
            if active_sub:
                raise ValueError(
                    "Anda masih memiliki pengajuan judul aktif. Batalkan pengajuan menunggu atau selesaikan pengajuan yang sudah ditetapkan."
                )
        picked = self._auto_pick(judul, abstrak, kbk)
        sim_skor = None
        sim_status = ""
        try:
            from backend.app.modules.riset.router import _get_services
            _, sim_svc = _get_services()
            sim_res = sim_svc.check_similarity(judul=judul, abstrak=abstrak, top_k=1)
            top_hit = (sim_res.get("hasil") or [{}])[0]
            sim_skor = round(float(top_hit.get("skor_utama") or 0.0), 1) if top_hit else 0.0
            sim_status = str(sim_res.get("status_keseluruhan") or "")
        except Exception:
            pass
        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute(
                """INSERT INTO topik1_pengajuan
                (nim, nama, angkatan, pa, judul, abstrak, kbk_pilihan, kbk_prediksi, status,
                 p1_key, p1_nama, p2_key, p2_nama, penguji_keys, penguji_nama,
                 catatan, ditetapkan_oleh, created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    norm_nim(nim_std),
                    nama,
                    angkatan,
                    pa,
                    judul,
                    abstrak,
                    kbk,
                    picked["predicted"],
                    "Otomatis",
                    picked["p1_key"],
                    picked["p1_nama"],
                    picked["p2_key"],
                    picked["p2_nama"],
                    json.dumps(picked["penguji_keys"]),
                    picked["penguji_nama"],
                    "",
                    "Sistem Rekomendasi",
                    ts,
                    ts,
                ),
            )
            row = dict(
                c.execute(
                    "SELECT * FROM topik1_pengajuan WHERE nim=? ORDER BY id DESC LIMIT 1",
                    (norm_nim(nim_std),),
                ).fetchone()
            )
            if sim_skor is not None or sim_status:
                c.execute(
                    "INSERT INTO topik1_pengajuan_meta(pengajuan_id, kemiripan_skor, kemiripan_status) VALUES(?,?,?) ON CONFLICT(pengajuan_id) DO UPDATE SET kemiripan_skor=excluded.kemiripan_skor, kemiripan_status=excluded.kemiripan_status",
                    (row["id"], sim_skor, sim_status),
                )
            c.execute(
                """INSERT INTO topik1_riwayat
                (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    row["id"],
                    "Otomatis",
                    "",
                    "",
                    "",
                    picked["p1_nama"],
                    picked["p2_nama"],
                    picked["penguji_nama"],
                    "Rekomendasi otomatis saat pengajuan judul.",
                    "Sistem Rekomendasi",
                    ts,
                ),
            )
            self._attach_history(c, [row])
        return row

    def cancel_pengajuan(self, nim, pid):
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute(
                "SELECT id, nim, status FROM topik1_pengajuan WHERE id=?",
                (pid,),
            ).fetchone()
            if not row or norm_nim(row["nim"]) != norm_nim(nim):
                raise ValueError("Pengajuan tidak ditemukan.")
            if row["status"] == "Ditetapkan":
                raise ValueError("Pengajuan yang sudah ditetapkan/diperbarui Admin tidak dapat dibatalkan.")
            if row["status"] == "Ditolak":
                raise ValueError("Pengajuan yang sudah ditolak Admin tetap tersimpan sebagai riwayat. Silakan ajukan judul baru.")
            c.execute("DELETE FROM topik1_riwayat WHERE pengajuan_id=?", (pid,))
            c.execute("DELETE FROM topik1_pengajuan WHERE id=?", (pid,))
        return True

    def assign_pengajuan(self, pid, params, actor):
        if set(params) - {"p1", "p2", "penguji", "catatan"}:
            raise ValueError("Parameter penetapan tidak dikenal.")
        p1 = str(params.get("p1") or "").strip()
        p2 = str(params.get("p2") or "").strip()
        catatan = str(params.get("catatan") or "").strip()
        if p1 not in self.profile_by_key:
            raise ValueError("Pilih Pembimbing 1 yang valid.")
        if p2 not in self.profile_by_key or p2 == p1:
            raise ValueError("Pilih Pembimbing 2 yang berbeda dari Pembimbing 1.")
        if len(catatan) > 1000:
            raise ValueError("Catatan maksimal 1000 karakter.")

        penguji_raw = params.get("penguji")
        if penguji_raw is not None:
            if not isinstance(penguji_raw, list):
                raise ValueError("Daftar penguji harus berupa daftar dosen.")
            penguji_keys = []
            for k in penguji_raw:
                ks = str(k or "").strip()
                if not ks:
                    continue
                if ks not in self.profile_by_key:
                    raise ValueError("Dosen penguji tidak valid.")
                if ks in (p1, p2):
                    raise ValueError("Dosen penguji tidak boleh sama dengan Pembimbing 1 atau Pembimbing 2.")
                if ks not in penguji_keys:
                    penguji_keys.append(ks)
            if not (1 <= len(penguji_keys) <= 3):
                raise ValueError("Pilih 1 hingga 3 dosen penguji yang berbeda.")
        else:
            penguji_keys = None

        p1_nama = self.profile_by_key[p1]["Dosen"]
        p2_nama = self.profile_by_key[p2]["Dosen"]
        ts = now_iso()

        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute(
                "SELECT * FROM topik1_pengajuan WHERE id=?",
                (pid,),
            ).fetchone()
            if not row:
                raise ValueError("Pengajuan judul tidak ditemukan.")

            if penguji_keys is None:
                # Pertahankan penguji lama yang tidak bentrok dengan P1/P2 baru; jika kurang lengkapi otomatis.
                old_raw = row["penguji_keys"] or ""
                try:
                    existing = json.loads(old_raw) if old_raw.startswith("[") else []
                except Exception:
                    existing = []
                penguji_keys = [k for k in existing if k in self.profile_by_key and k not in (p1, p2)][:3]
                if not penguji_keys:
                    r3 = self.engine.recommend(
                        title=row["judul"],
                        abstract=row["abstrak"],
                        role="Penguji",
                        p1=p1,
                        p2=p2,
                        top_k=3,
                        filter_quota=False,
                    )
                    penguji_keys = [x["key"] for x in r3["rows"][:3]]

            penguji_nama = " / ".join(self.profile_by_key[k]["Dosen"] for k in penguji_keys)
            penguji_json = json.dumps(penguji_keys)

            changed_any = (
                row["p1_key"] != p1
                or row["p2_key"] != p2
                or (row["penguji_nama"] or "") != penguji_nama
                or (row["catatan"] or "") != catatan
            )
            if row["status"] == "Ditetapkan" and not changed_any:
                raise ValueError("Tidak ada perubahan pada Pembimbing, Penguji, maupun catatan.")

            if row["status"] == "Ditolak":
                aksi = "Dipulihkan"
            else:
                aksi = "Diubah" if (row["status"] == "Ditetapkan" or changed_any) else "Ditetapkan"
            c.execute(
                """UPDATE topik1_pengajuan
                SET status='Ditetapkan', p1_key=?, p1_nama=?, p2_key=?, p2_nama=?,
                    penguji_keys=?, penguji_nama=?, catatan=?, ditetapkan_oleh=?, updated_at=?
                WHERE id=?""",
                (p1, p1_nama, p2, p2_nama, penguji_json, penguji_nama, catatan, actor, ts, pid),
            )
            c.execute(
                """INSERT INTO topik1_riwayat
                (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    pid,
                    aksi,
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    p1_nama,
                    p2_nama,
                    penguji_nama,
                    catatan,
                    actor,
                    ts,
                ),
            )
            updated = dict(c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone())
            self._attach_history(c, [updated])
        return updated

    def reject_pengajuan(self, pid, params, actor):
        if set(params) - {"catatan", "alasan"}:
            raise ValueError("Parameter penolakan tidak dikenal.")
        alasan = str(params.get("alasan") if params.get("alasan") is not None else params.get("catatan") or "").strip()
        if len(alasan) < 3:
            raise ValueError("Alasan penolakan wajib diisi minimal 3 karakter agar mahasiswa mengetahui perbaikan yang diperlukan.")
        if len(alasan) > 1000:
            raise ValueError("Alasan penolakan maksimal 1000 karakter.")

        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute(
                "SELECT * FROM topik1_pengajuan WHERE id=?",
                (pid,),
            ).fetchone()
            if not row:
                raise ValueError("Pengajuan judul tidak ditemukan.")
            if row["status"] == "Ditolak" and (row["catatan"] or "").strip() == alasan:
                raise ValueError("Pengajuan ini sudah berstatus ditolak dengan alasan yang sama.")

            c.execute(
                """UPDATE topik1_pengajuan
                SET status='Ditolak', catatan=?, ditetapkan_oleh=?, updated_at=?
                WHERE id=?""",
                (alasan, actor, ts, pid),
            )
            c.execute(
                """INSERT INTO topik1_riwayat
                (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    pid,
                    "Ditolak",
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    "",
                    "",
                    "",
                    alasan,
                    actor,
                    ts,
                ),
            )
            updated = dict(c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone())
            self._attach_history(c, [updated])
        return updated

    def acc_pembimbing_pengajuan(self, pid, dosen_ref, role="dosen"):
        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not row:
                raise ValueError("Pengajuan judul tidak ditemukan.")
            if row["status"] != "Ditetapkan":
                raise ValueError("Persetujuan ujian hanya untuk judul TA yang sudah disahkan Prodi.")
            if role != "kajur":
                dk = self.dosen_key(dosen_ref)
                is_p1 = bool(dk and row["p1_key"] == dk) or self.is_person(row["p1_nama"], dk, tokens(dosen_ref))
                is_p2 = bool(dk and row["p2_key"] == dk) or self.is_person(row["p2_nama"], dk, tokens(dosen_ref))
                if not (is_p1 or is_p2):
                    raise PermissionError("Hanya Pembimbing 1 atau Pembimbing 2 yang berhak memberi ACC kelayakan ujian.")
            c.execute(
                "INSERT INTO topik1_pengajuan_meta(pengajuan_id, acc_pembimbing, acc_oleh, acc_at) VALUES(?,1,?,?) "
                "ON CONFLICT(pengajuan_id) DO UPDATE SET acc_pembimbing=1, acc_oleh=excluded.acc_oleh, acc_at=excluded.acc_at",
                (pid, dosen_ref, ts),
            )
            c.execute(
                "INSERT INTO topik1_riwayat(pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (pid, "ACC Ujian", row["p1_nama"], row["p2_nama"], row["penguji_nama"], row["p1_nama"], row["p2_nama"], row["penguji_nama"], "Pembimbing menyetujui kelayakan ujian Proposal.", dosen_ref, ts),
            )
            updated = dict(c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone())
            self._attach_history(c, [updated])
        return updated

    def set_tahap(self, nim, tahap, actor):
        allowed = ("Belum Proposal", "Proposal", "Hasil", "Skripsi")
        if tahap not in allowed:
            raise ValueError(f"Tahap harus salah satu dari: {', '.join(allowed)}.")
        nim_std = norm_nim(nim)
        row = self.monitor_by_nim.get(nim_std)
        if not row:
            sub = next((s for s in self.list_pengajuan("admin", "") if norm_nim(s.get("nim")) == nim_std and s.get("status") == "Ditetapkan"), None)
            if not sub:
                raise ValueError("Data mahasiswa pada Monitoring TA tidak ditemukan.")
            row = {"nama": sub.get("nama") or nim_std}
        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute(
                "INSERT INTO topik1_tahap_override(nim, tahap, updated_by, updated_at) VALUES(?,?,?,?) "
                "ON CONFLICT(nim) DO UPDATE SET tahap=excluded.tahap, updated_by=excluded.updated_by, updated_at=excluded.updated_at",
                (nim_std, tahap, actor, ts),
            )
        return dict(nim=nim_std, nama=row["nama"], tahap=tahap, updated_at=ts)

    # ------------------------------------------------------------------ data
    def student_view(self, row, grad=None, stage_overrides=None):
        out = dict(row)
        nim_std = norm_nim(row.get("nim"))
        if stage_overrides and nim_std in stage_overrides and out.get("tahap") not in ("Wisuda", "DO"):
            out["tahap"] = stage_overrides[nim_std]
            if out.get("kategori") in ("Belum Proposal", "Lulus"):
                out["kategori"] = "Dalam Batas Wajar"
        ginfo = (grad or {}).get(nim_std)
        if ginfo and out.get("tahap") not in ("Wisuda","DO"):
            out["tahap"] = "Wisuda"
            out["kategori"] = "Lulus"
            out["lulus_manual"] = not ginfo.get("source_only",False)
            out["lulus_at"] = ginfo.get("updated_at") or ""
        else:
            out["lulus_manual"] = False
            out["lulus_at"] = ""
        tahap = out.get("tahap", "")
        batas = BATAS_HARI.get(tahap)
        hari = out.get("hari")
        try:
            hari_n = int(float(hari)) if hari not in ("", None) else None
        except ValueError:
            hari_n = None
        out["hari_n"] = hari_n
        out["batas_hari"] = batas
        out["sisa_hari"] = (batas - hari_n) if (batas and hari_n is not None) else None
        out["lewat_batas"] = bool(batas and hari_n is not None and hari_n > batas)
        return out

    def scoped_monitor(self, role, ref):
        """Baris monitoring sesuai role. Admin: semua, dosen: PA/P1/P2, mahasiswa: diri sendiri."""
        with connect() as c:
            ensure_pengajuan_table(c)
            shared={norm_nim(r["nim"]):dict(r) for r in c.execute("SELECT nim,cohort,advisor,data FROM students")}
            stage_overrides={norm_nim(r["nim"]):r["tahap"] for r in c.execute("SELECT nim,tahap FROM topik1_tahap_override").fetchall()}
        rows=[]
        seen_nims=set()
        for original in self.d["monitor"]:
            r=dict(original); nim_std=norm_nim(r["nim"]); seen_nims.add(nim_std); ident=shared.get(nim_std)
            if ident:
                raw=json.loads(ident['data'])
                r.update(nama=raw["nama_mahasiswa"],angkatan=str(ident["cohort"]),pa=ident["advisor"] or "")
                if raw.get('status_mahasiswa')=='do':r.update(tahap='DO',kategori='DO')
            rows.append(r)
        for s in self.list_pengajuan("admin", ""):
            if s.get("status") != "Ditetapkan":
                continue
            nim_std = norm_nim(s.get("nim"))
            if not nim_std or nim_std in seen_nims:
                continue
            seen_nims.add(nim_std)
            ident = shared.get(nim_std)
            raw = json.loads(ident["data"]) if ident else {}
            st_mhs = raw.get("status_mahasiswa")
            hari_val = 0
            try:
                ts_ref = str(s.get("updated_at") or s.get("created_at") or "")[:19]
                if ts_ref:
                    hari_val = max(0, (datetime.now() - datetime.fromisoformat(ts_ref)).days)
            except Exception:
                hari_val = 0
            rows.append(dict(
                nim=nim_std,
                nama=raw.get("nama_mahasiswa") or s.get("nama") or nim_std,
                hp=raw.get("no_hp") or "",
                angkatan=str(ident["cohort"]) if ident else str(s.get("angkatan") or ""),
                pa=(ident["advisor"] or "") if ident else "",
                tahap="DO" if st_mhs == "do" else "Proposal",
                hari=hari_val,
                kategori="DO" if st_mhs == "do" else "Dalam Batas Wajar",
                P1=s.get("p1_nama") or "",
                P2=s.get("p2_nama") or "",
            ))
        grad = self.graduated_map()
        if role == "admin":
            return [self.student_view(r, grad, stage_overrides) | {"peran": []} for r in rows]
        if role == "mahasiswa":
            r = next((x for x in rows if norm_nim(x["nim"])==norm_nim(ref)),None)
            return [self.student_view(r, grad, stage_overrides) | {"peran": []}] if r else []
        key, t = self.dosen_key(ref), tokens(ref)
        out = []
        for r in rows:
            peran = self.monitor_roles(r, key, t)
            if peran:
                out.append(self.student_view(r, grad, stage_overrides) | {"peran": peran})
        return out

    # ------------------------------------------------------------ jadwal admin
    def _parse_json_list(self, raw):
        if isinstance(raw, list):
            return [str(x).strip() for x in raw if str(x).strip()]
        raw = str(raw or "").strip()
        if not raw:
            return []
        try:
            arr = json.loads(raw) if raw.startswith("[") else [x.strip() for x in raw.split("|") if x.strip()]
            return [str(x).strip() for x in arr if str(x).strip()]
        except Exception:
            return []

    def _pretty_doc(self, key):
        if key in self.profile_by_key:
            return self.profile_by_key[key]["Dosen"]
        return " ".join(w.capitalize() for w in str(key).split())

    def list_admin_jadwal(self):
        with connect() as c:
            ensure_pengajuan_table(c)
            rows = c.execute("SELECT * FROM topik1_jadwal ORDER BY tanggal ASC, jam ASC, id DESC").fetchall()
        out = []
        for idx, r in enumerate(rows, 1):
            p_keys = self._parse_json_list(r["pembimbing_keys"])
            u_keys = self._parse_json_list(r["penguji_keys"])
            out.append(
                dict(
                    id=r["id"],
                    No=f"A{idx}",
                    Tanggal=r["tanggal"],
                    Hari=r["hari"],
                    Slot=r["slot_label"],
                    Jam=r["jam"],
                    Ruang=r["ruang"],
                    NIM=r["nim"],
                    Mahasiswa=r["mahasiswa"],
                    Angkatan=r["angkatan"],
                    Jenis=r["jenis"],
                    Pembimbing=r["pembimbing"],
                    Penguji=r["penguji"],
                    Pembimbing_Keys=p_keys,
                    Penguji_Keys=u_keys,
                    Konflik=r["konflik"] or "Aman",
                    ditetapkan_admin=True,
                    oleh=r["oleh"],
                    created_at=r["created_at"],
                )
            )
        return out

    def all_exam_candidates(self):
        """Gabungkan pengajuan judul aktif mahasiswa + kandidat ujian siap jadwal dari data prodi."""
        grad = self.graduated_map()
        from backend.app.core.database import student_rows
        with connect() as c:inactive={r["nim"] for r in student_rows(c) if r["status_mahasiswa"]!="aktif"}
        grad={**grad,**{nim:{} for nim in inactive}}
        subs = self.list_pengajuan("admin", "")
        out = []
        seen_ids = set()

        # 1. Pengajuan baru yang SUDAH ditetapkan resmi oleh Prodi (belum lulus) dan punya P1/P2/Penguji
        for s in subs:
            if s.get("status") != "Ditetapkan":
                continue
            nim_std = norm_nim(s.get("nim"))
            if nim_std in grad:
                continue
            p_keys = [k for k in (s.get("p1_key"), s.get("p2_key")) if k]
            u_keys = [k for k in (s.get("penguji_keys_list") or []) if k]
            if not p_keys or not u_keys:
                continue
            cid = f"sub:{s['id']}"
            seen_ids.add(cid)
            out.append(
                dict(
                    cid=cid,
                    nim=nim_std,
                    nama=s.get("nama") or nim_std,
                    angkatan=str(s.get("angkatan") or ""),
                    jenis="Proposal",
                    pembimbing=" / ".join(x for x in (s.get("p1_nama"), s.get("p2_nama")) if x),
                    penguji=s.get("penguji_nama") or "",
                    p_keys=p_keys,
                    u_keys=u_keys,
                    sumber="Pengajuan Baru",
                    judul=s.get("judul") or "",
                )
            )

        # 2. Kandidat ujian dari dataset prodi (kecualikan yang baru ditandai lulus)
        for i, c in enumerate(self.d["exam_candidates"]):
            nim_std = norm_nim(c.get("nim"))
            if nim_std in grad:
                continue
            cid = f"cand:{nim_std}:{i}"
            if cid in seen_ids:
                continue
            out.append(
                dict(
                    cid=cid,
                    nim=nim_std,
                    nama=c.get("nama") or nim_std,
                    angkatan=str(c.get("angkatan") or ""),
                    jenis=c.get("jenis") or "Proposal",
                    pembimbing=c.get("pembimbing") or "",
                    penguji=c.get("penguji") or "",
                    p_keys=list(c.get("p_keys") or []),
                    u_keys=list(c.get("u_keys") or []),
                    sumber="Kandidat Prodi",
                    judul="",
                )
            )
        return out

    def occupied_slots(self):
        """Seluruh slot ujian aktif (Admin DB + jadwal multi-hari + jadwal riil prodi)."""
        out = []
        for s in self.list_admin_jadwal():
            out.append(
                dict(
                    Tanggal=s["Tanggal"],
                    Jam=s["Jam"],
                    Ruang=s["Ruang"],
                    NIM=s["NIM"],
                    Mahasiswa=s["Mahasiswa"],
                    keys=sorted(set(s["Pembimbing_Keys"] + s["Penguji_Keys"])),
                    sumber="Admin",
                    jadwal_id=s["id"],
                )
            )
        for s in self.friday_schedule:
            out.append(
                dict(
                    Tanggal=s["Tanggal"],
                    Jam=s["Jam"],
                    Ruang=s["Ruang"],
                    NIM=norm_nim(s.get("NIM")),
                    Mahasiswa=s["Mahasiswa"],
                    keys=sorted(set([*s.get("Pembimbing_Keys", []), *s.get("Penguji_Keys", [])])),
                    sumber="Otomatis Jumat",
                    jadwal_id=None,
                )
            )
        for s in self.d["schedule_real"]:
            keys = sorted(set(self.extract_keys(s.get("Pembimbing")) + self.extract_keys(s.get("Penguji"))))
            out.append(
                dict(
                    Tanggal=s["Tanggal"],
                    Jam=s["Jam"],
                    Ruang=s["Ruang"],
                    NIM="",
                    Mahasiswa=s["Mahasiswa"],
                    keys=keys,
                    sumber="Riil",
                    jadwal_id=None,
                )
            )
        return out

    def create_jadwal(self, params, actor):
        allowed = {"cid", "nim", "jenis", "tanggal", "jam", "ruang"}
        if set(params) - allowed:
            raise ValueError("Parameter jadwal ujian tidak dikenal.")

        cid = str(params.get("cid") or "").strip()
        nim_in = norm_nim(params.get("nim") or "")
        tanggal = str(params.get("tanggal") or "").strip()
        jam = str(params.get("jam") or "").strip()
        ruang = str(params.get("ruang") or "").strip()
        jenis_in = str(params.get("jenis") or "").strip()

        cands = self.all_exam_candidates()
        cand = next((c for c in cands if cid and c["cid"] == cid), None)
        if not cand and nim_in:
            cand = next((c for c in cands if c["nim"] == nim_in), None)
        if not cand:
            raise ValueError("Pilih kandidat mahasiswa yang valid.")

        try:
            dt = datetime.strptime(tanggal, "%Y-%m-%d")
        except ValueError:
            raise ValueError("Format tanggal ujian harus YYYY-MM-DD.")
        wd = dt.weekday()
        if wd != 4:
            raise ValueError(
                f"Jadwal ujian hanya dilaksanakan pada hari Jumat. Tanggal {tanggal} jatuh pada hari {HARI_PY[wd]}."
            )
        hari = "Jumat"

        slot_obj = next((s for s in SLOT_UJIAN if s["jam"] == jam), None)
        if not slot_obj:
            raise ValueError(
                "Pilih sesi ujian resmi hari Jumat: Pagi (08:00 - 10:00), Siang (13:00 - 15:00), atau Sore (15:30 - 17:30)."
            )
        if ruang not in self.d["rooms"]:
            raise ValueError("Pilih ruangan resmi Prodi TI yang valid.")

        jenis = jenis_in or cand["jenis"] or "Proposal"
        if jenis not in JENIS_UJIAN:
            raise ValueError("Jenis ujian tidak valid.")

        p_keys = list(dict.fromkeys(cand["p_keys"]))
        u_keys = list(dict.fromkeys(cand["u_keys"]))
        all_doc_keys = list(dict.fromkeys([*p_keys, *u_keys]))
        if not all_doc_keys:
            raise ValueError("Kandidat belum memiliki Pembimbing dan Penguji lengkap.")

        existing_all = self.occupied_slots()
        same_slot = [x for x in existing_all if x["Tanggal"] == tanggal and ranges_overlap(x["Jam"], jam)]

        # 1. Cek mahasiswa tidak double-booked pada tanggal & sesi yang tumpang tindih
        stu_hit = next(
            (
                x
                for x in same_slot
                if (x["NIM"] and x["NIM"] == cand["nim"]) or tokens(x["Mahasiswa"]) == tokens(cand["nama"])
            ),
            None,
        )
        if stu_hit:
            raise ValueError(
                f"Mahasiswa {cand['nama']} sudah terjadwal di {stu_hit['Ruang']} pada Jumat {tanggal} ({stu_hit['Jam']})."
            )

        # 2. Cek ruangan tidak dipakai 2 ujian bersamaan
        room_hit = next((x for x in same_slot if x["Ruang"] == ruang), None)
        if room_hit:
            raise ValueError(
                f"Ruang {ruang} sudah digunakan oleh {room_hit['Mahasiswa']} pada Jumat {tanggal} ({room_hit['Jam']})."
            )

        # 3. Cek bentrok jadwal mengajar Jumat (overlap interval) & BATAS KERAS maks. 2 mahasiswa per dosen di jam yang sama
        teach_errors = []
        over2_errors = []
        parallel_notes = []
        for dk in all_doc_keys:
            dname = self._pretty_doc(dk)
            tc = self._teach_conflict_jumat(dk, jam)
            if tc:
                teach_errors.append(f'{dname} sedang mengajar "{tc[1]}" pada Jumat {tc[0]} (bentrok dengan sesi {slot_obj["label"]} {jam})')

            others = [x for x in same_slot if dk in (x.get("keys") or [])]
            if len(others) >= MAX_SESI_PER_JAM:
                mhs_list = ", ".join(f"{o['Mahasiswa']} ({o['Ruang']})" for o in others)
                over2_errors.append(
                    f"{dname} sudah membimbing/menguji {len(others)} mahasiswa pada Jumat {tanggal} sesi {slot_obj['label']} ({jam}) "
                    f"({mhs_list}) — maksimal {MAX_SESI_PER_JAM} mahasiswa di jam yang sama, tidak boleh lebih dari {MAX_SESI_PER_JAM}."
                )
            elif len(others) == 1:
                parallel_notes.append(f"{dname} (2/{MAX_SESI_PER_JAM} · {others[0]['Ruang']})")

        if teach_errors or over2_errors:
            raise ValueError(" | ".join(over2_errors + teach_errors))

        konflik = "; ".join(parallel_notes) if parallel_notes else "Aman"
        ts = now_iso()

        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute(
                """INSERT INTO topik1_jadwal
                (nim, mahasiswa, angkatan, jenis, tanggal, hari, slot_label, jam, ruang,
                 pembimbing, penguji, pembimbing_keys, penguji_keys, konflik, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    cand["nim"],
                    cand["nama"],
                    cand["angkatan"],
                    jenis,
                    tanggal,
                    hari,
                    slot_obj["label"],
                    jam,
                    ruang,
                    cand["pembimbing"],
                    cand["penguji"],
                    json.dumps(p_keys),
                    json.dumps(u_keys),
                    konflik,
                    actor,
                    ts,
                ),
            )
            created_id = c.execute("SELECT MAX(id) AS id FROM topik1_jadwal").fetchone()["id"]
        created = next((x for x in self.list_admin_jadwal() if x["id"] == created_id), None)
        return created

    def delete_jadwal(self, jid):
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute("SELECT id, mahasiswa, tanggal, jam FROM topik1_jadwal WHERE id=?", (jid,)).fetchone()
            if not row:
                raise ValueError("Jadwal ujian tidak ditemukan atau berasal dari data arsip.")
            c.execute("DELETE FROM topik1_jadwal WHERE id=?", (jid,))
        return dict(id=jid, mahasiswa=row["mahasiswa"], tanggal=row["tanggal"], jam=row["jam"])

    def scoped_schedule(self, role, ref):
        admin_rows = self.list_admin_jadwal()
        grad=self.graduated_map()
        from backend.app.core.database import student_rows
        with connect() as c:inactive={r["nim"] for r in student_rows(c) if r["status_mahasiswa"]!="aktif"}
        grad={**grad,**{nim:{} for nim in inactive}}
        sched = [s for s in self.friday_schedule if norm_nim(s.get("NIM")) not in grad]
        real = [*admin_rows, *self.d["schedule_real"]]
        if role == "admin":
            return sched, real
        if role == "mahasiswa":
            nim = norm_nim(ref)
            row = self.monitor_by_nim.get(nim)
            name = tokens(row["nama"]) if row else set()
            return (
                [s for s in sched if norm_nim(s.get("NIM")) == nim],
                [
                    s
                    for s in real
                    if (s.get("NIM") and norm_nim(s.get("NIM")) == nim)
                    or (name and tokens(s.get("Mahasiswa")) == name)
                ],
            )
        key, t = self.dosen_key(ref), tokens(ref)

        def my_conflict(konflik_str):
            if not konflik_str or konflik_str == "Aman":
                return "Aman"
            parts = [p.strip() for p in str(konflik_str).split(";") if p.strip()]
            mine = [p for p in parts if self.is_person(p.split("(")[0], key, t)]
            return "; ".join(mine) if mine else "Aman"

        def filter_rows(rows):
            out = []
            for s in rows:
                is_p = bool(key and key in (s.get("Pembimbing_Keys") or [])) or self.is_person(s.get("Pembimbing"), key, t)
                is_u = bool(key and key in (s.get("Penguji_Keys") or [])) or self.is_person(s.get("Penguji"), key, t)
                if not (is_p or is_u):
                    continue
                peran = "Pembimbing & Penguji" if (is_p and is_u) else ("Pembimbing" if is_p else "Penguji")
                out.append(
                    dict(s)
                    | {
                        "Peran_Saya": peran,
                        "Konflik_Saya": my_conflict(s.get("Konflik")),
                    }
                )
            return out

        return filter_rows(sched), filter_rows(real)

    def scoped_candidates(self, role, ref):
        grad=self.graduated_map()
        cands = [s for s in self.d["exam_candidates"] if norm_nim(s.get("nim")) not in grad]
        if role == "admin":
            return cands
        if role != "dosen":
            return []
        key, t = self.dosen_key(ref), tokens(ref)
        return [
            c
            for c in cands
            if self.is_person(c.get("pembimbing"), key, t)
            or self.is_person(c.get("penguji"), key, t)
        ]

    def stats(self, rows):
        c = Counter(r["tahap"] for r in rows)
        k = Counter(r["kategori"] for r in rows)
        return dict(
            total=len(rows),
            aktif=sum(1 for r in rows if r["tahap"] in ("Proposal", "Skripsi", "Tugas Akhir")),
            belum_proposal=k.get("Belum proposal", 0),
            wisuda=c.get("Wisuda", 0),
            lulus=k.get("Lulus", 0),
            dalam_batas=k.get("Dalam batas", 0),
            belum_tgl=k.get("Belum ada tanggal ujian", 0),
            periksa=sum(1 for r in rows if str(r.get("kategori", "")).startswith("Periksa")),
            lewat_batas=sum(1 for r in rows if r["lewat_batas"]),
            per_tahap=dict(c),
            per_angkatan=dict(sorted(Counter(r["angkatan"] for r in rows).items())),
            per_kategori=dict(k),
        )

    def options(self):
        e = self.engine
        live = self.live_profiles()
        return dict(
            kbk=sorted(set(e.groups)),
            dosen=[
                dict(
                    key=p["key"],
                    Dosen=p["Dosen"],
                    KBK=p["KBK"],
                    Status=p["Status"],
                    Homebase=p["Homebase"],
                    P1=p["P1"],
                    P2=p["P2"],
                    Penguji=p["Penguji"],
                    Lulus=p["Lulus"],
                    Kapasitas_P1=p["Kapasitas_P1"],
                    Kapasitas_P2=p["Kapasitas_P2"],
                    Kapasitas_Penguji=p["Kapasitas_Penguji"],
                    sisa_p1=p["sisa_p1"],
                    sisa_p2=p["sisa_p2"],
                    sisa_penguji=p["sisa_penguji"],
                    over_p1=p["over_p1"],
                    over_p2=p["over_p2"],
                    over_penguji=p["over_penguji"],
                    is_over=p["is_over"],
                )
                for p in live
            ],
            capacity=dict(UNIFORM_CAPACITY),
        )

    def beban(self, role, ref):
        profiles = []
        mine = self.dosen_key(ref) if role == "dosen" else None
        for p in self.live_profiles():
            if role == "dosen" and p["key"] != mine:
                continue
            row = dict(p)
            row["monitoring"] = self.summary_by_name.get(norm(p["Dosen"]))
            row["saya"] = p["key"] == mine
            profiles.append(row)
        busy = self.d["teaching_busy"]
        if role == "dosen":
            busy = {k: v for k, v in busy.items() if k == mine}
        return dict(profiles=profiles, mine=mine, capacity=dict(UNIFORM_CAPACITY), teaching_busy=busy)

    def dosen_ta(self, ref):
        """Rekap jumlah dan daftar TA di mana dosen login menjadi Pembimbing 1, Pembimbing 2, atau Penguji."""
        key, t = self.dosen_key(ref), tokens(ref)
        live = {p["key"]: p for p in self.live_profiles()}
        profile = live.get(key) if key else None
        grad = self.graduated_map()
        all_subs = self.list_pengajuan("admin", ref)

        # Gabungkan data per mahasiswa (kunci = NIM terstandarisasi atau nama ter-normalisasi)
        by_id = {}

        def touch(uid, nim, nama, angkatan):
            if uid not in by_id:
                by_id[uid] = dict(
                    id=uid,
                    nim=nim or "",
                    nama=nama or "",
                    angkatan=str(angkatan or ""),
                    peran=[],
                    tahap="",
                    kategori="",
                    judul="",
                    p1="",
                    p2="",
                    penguji="",
                    sumber=[],
                    status_pengajuan="",
                    updated_at="",
                )
            rec = by_id[uid]
            if nim and not rec["nim"]:
                rec["nim"] = nim
            if nama and not rec["nama"]:
                rec["nama"] = nama
            if angkatan and not rec["angkatan"]:
                rec["angkatan"] = str(angkatan)
            return rec

        def add_role(rec, role_name, src):
            if role_name not in rec["peran"]:
                rec["peran"].append(role_name)
            if src not in rec["sumber"]:
                rec["sumber"].append(src)

        # 1. Data monitoring TA (P1 & P2) — hormati status lulus manual
        for raw_r in self.d["monitor"]:
            r = self.student_view(raw_r, grad)
            is_p1 = self.is_person(r.get("P1"), key, t)
            is_p2 = self.is_person(r.get("P2"), key, t)
            if not (is_p1 or is_p2):
                continue
            uid = norm_nim(r["nim"]) or norm(r["nama"])
            rec = touch(uid, r.get("nim"), r.get("nama"), r.get("angkatan"))
            rec["tahap"] = r.get("tahap") or rec["tahap"]
            rec["kategori"] = r.get("kategori") or rec["kategori"]
            rec["p1"] = r.get("P1") or rec["p1"]
            rec["p2"] = r.get("P2") or rec["p2"]
            if is_p1:
                add_role(rec, "Pembimbing 1", "Data Prodi")
            if is_p2:
                add_role(rec, "Pembimbing 2", "Data Prodi")

        # 2. Kandidat ujian & jadwal ujian (Penguji, P1, P2)
        for c in self.d["exam_candidates"]:
            is_p1 = bool(key and c.get("p_keys") and c["p_keys"][0] == key)
            is_p2 = bool(key and len(c.get("p_keys") or []) > 1 and c["p_keys"][1] == key)
            is_u = bool(key and key in (c.get("u_keys") or [])) or self.is_person(c.get("penguji"), key, t)
            if not (is_p1 or is_p2 or is_u):
                continue
            uid = norm_nim(c.get("nim")) or norm(c.get("nama"))
            rec = touch(uid, c.get("nim"), c.get("nama"), c.get("angkatan"))
            if not rec["tahap"]:
                rec["tahap"] = c.get("jenis") or "Ujian TA"
            if not rec["kategori"]:
                rec["kategori"] = "Siap Ujian"
            parts = [p.strip() for p in (c.get("pembimbing") or "").split("/") if p.strip()]
            if parts and not rec["p1"]:
                rec["p1"] = parts[0]
            if len(parts) > 1 and not rec["p2"]:
                rec["p2"] = parts[1]
            if c.get("penguji"):
                rec["penguji"] = c["penguji"]
            if is_p1:
                add_role(rec, "Pembimbing 1", "Jadwal Ujian")
            if is_p2:
                add_role(rec, "Pembimbing 2", "Jadwal Ujian")
            if is_u:
                add_role(rec, "Penguji", "Jadwal Ujian")

        for s in self.d["schedule_real"]:
            is_u = self.is_person(s.get("Penguji"), key, t)
            is_p = self.is_person(s.get("Pembimbing"), key, t)
            if not (is_u or is_p):
                continue
            mon = next((m for m in self.d["monitor"] if tokens(m["nama"]) == tokens(s.get("Mahasiswa"))), None)
            uid = norm_nim(mon["nim"]) if mon else norm(s.get("Mahasiswa"))
            rec = touch(uid, mon["nim"] if mon else "", s.get("Mahasiswa"), mon["angkatan"] if mon else "")
            if not rec["tahap"]:
                rec["tahap"] = s.get("Jenis") or "Ujian"
            if not rec["kategori"]:
                rec["kategori"] = "Jadwal Riil"
            if s.get("Penguji") and not rec["penguji"]:
                rec["penguji"] = s["Penguji"]
            if is_u:
                add_role(rec, "Penguji", "Jadwal Riil")

        # 3. Pengajuan judul baru mahasiswa (P1, P2, Penguji) — kecualikan yang ditolak atau sudah lulus
        my_pengajuan = []
        new_p1 = new_p2 = new_penguji = 0
        for item in all_subs:
            if item.get("status") == "Ditolak":
                continue
            if norm_nim(item.get("nim")) in grad:
                continue
            is_p1 = bool(key and item.get("p1_key") == key) or self.is_person(item.get("p1_nama"), key, t)
            is_p2 = bool(key and item.get("p2_key") == key) or self.is_person(item.get("p2_nama"), key, t)
            is_u = bool(key and key in (item.get("penguji_keys_list") or [])) or self.is_person(
                item.get("penguji_nama"), key, t
            )
            if not (is_p1 or is_p2 or is_u):
                continue
            peran_sub = []
            if is_p1:
                peran_sub.append("Pembimbing 1")
                new_p1 += 1
            if is_p2:
                peran_sub.append("Pembimbing 2")
                new_p2 += 1
            if is_u:
                peran_sub.append("Penguji")
                new_penguji += 1
            my_pengajuan.append(item | {"peran_saya": peran_sub})

            uid = norm_nim(item.get("nim")) or norm(item.get("nama"))
            rec = touch(uid, item.get("nim"), item.get("nama"), item.get("angkatan"))
            rec["judul"] = item.get("judul") or rec["judul"]
            rec["p1"] = item.get("p1_nama") or rec["p1"]
            rec["p2"] = item.get("p2_nama") or rec["p2"]
            rec["penguji"] = item.get("penguji_nama") or rec["penguji"]
            rec["status_pengajuan"] = item.get("status") or ""
            rec["updated_at"] = item.get("updated_at") or ""
            if not rec["tahap"]:
                rec["tahap"] = "Pengajuan Judul"
            if not rec["kategori"]:
                rec["kategori"] = "Diperbarui Admin" if item.get("status") == "Ditetapkan" else "Rekomendasi Otomatis"
            for pr in peran_sub:
                add_role(rec, pr, "Pengajuan Baru")

        items = sorted(
            by_id.values(),
            key=lambda x: (
                0 if "Pengajuan Baru" in x["sumber"] else 1,
                0 if x["tahap"] not in ("Wisuda",) else 1,
                x["nama"].casefold(),
            ),
        )

        aktif_items = [x for x in items if x["tahap"] != "Wisuda"]
        p1_list = [x for x in items if "Pembimbing 1" in x["peran"]]
        p2_list = [x for x in items if "Pembimbing 2" in x["peran"]]
        penguji_list = [x for x in items if "Penguji" in x["peran"]]

        p1_aktif = profile["P1"] if profile else sum(1 for x in p1_list if x["tahap"] != "Wisuda")
        p2_aktif = profile["P2"] if profile else sum(1 for x in p2_list if x["tahap"] != "Wisuda")
        u_aktif = profile["Penguji"] if profile else len(penguji_list)
        cap_p1 = UNIFORM_CAPACITY["P1"]
        cap_p2 = UNIFORM_CAPACITY["P2"]
        cap_u = UNIFORM_CAPACITY["Penguji"]

        return dict(
            dosen=profile["Dosen"] if profile else ref,
            profile=profile,
            summary=dict(
                p1_aktif=p1_aktif,
                p2_aktif=p2_aktif,
                penguji_aktif=u_aktif,
                kapasitas_p1=cap_p1,
                kapasitas_p2=cap_p2,
                kapasitas_penguji=cap_u,
                over_p1=max(0, p1_aktif - cap_p1),
                over_p2=max(0, p2_aktif - cap_p2),
                over_penguji=max(0, u_aktif - cap_u),
                lulus=profile["Lulus"] if profile else sum(1 for x in items if x["tahap"] == "Wisuda"),
                total_mahasiswa=len(items),
                total_aktif=len(aktif_items),
                total_p1_tercatat=len(p1_list),
                total_p2_tercatat=len(p2_list),
                total_penguji_tercatat=len(penguji_list),
                pengajuan_baru=len(my_pengajuan),
                pengajuan_p1=new_p1,
                pengajuan_p2=new_p2,
                pengajuan_penguji=new_penguji,
            ),
            items=items,
            pengajuan=my_pengajuan,
        )

    def recommend(self, params, role):
        if role != "admin":
            raise PermissionError("Rekomendasi dan penetapan dosen hanya dapat diakses oleh Admin.")
        if set(params) - set(LIMITS) - {"filter_quota", "top_k", "balance", "prioritize_homebase"}:
            raise ValueError("Parameter tidak dikenal.")
        for key, length in LIMITS.items():
            if key in params:
                if not isinstance(params[key], str) or len(params[key]) > length:
                    raise ValueError(f"Periksa {key}. Maksimum {length} karakter.")
                params[key] = params[key].strip()
        params.setdefault("title", "")
        start = time.perf_counter()
        result = self.engine.recommend(
            **params,
            loads_override=self.live_loads(),
            caps_override=UNIFORM_CAPACITY,
        )
        result["elapsed_ms"] = round((time.perf_counter() - start) * 1000, 2)
        result["method"] = "TF-IDF + BM25 + RRF"
        return result


@lru_cache(maxsize=1)
def store():
    return Store()
