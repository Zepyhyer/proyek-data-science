"""Layanan penjadwalan ujian hari Jumat (MILP & manual Admin Prodi)."""
import json
import os
import shutil
import subprocess
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

from backend.app.core.config import ROOT
from backend.app.core.database import DB, connect, student_rows
from .store_helpers import (
    DATA_DIR,
    HARI_PY,
    JENIS_UJIAN,
    MAX_SESI_PER_JAM,
    SLOT_UJIAN,
    ensure_pengajuan_table,
    norm_nim,
    now_iso,
    ranges_overlap,
    tokens,
)


class JadwalMixin:
    """Mixin jadwal ujian TA hari Jumat, optimasi MILP, dan kandidat ujian."""

    def _load_friday_milp(self):
        """Muat jadwal Jumat hasil optimasi model MILP (SciPy HiGHS) jika tersedia."""
        live_file = DB.parent / "jadwal_jumat_live.json"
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
                    [py, "-m", "backend.app.modules.tugas_akhir.milp_jumat", "--operational"],
                    cwd=str(ROOT),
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
        with connect() as c:
            inactive = {r["nim"] for r in student_rows(c) if r["status_mahasiswa"] != "aktif"}
        grad = {**grad, **{nim: {} for nim in inactive}}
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
        grad = self.graduated_map()
        with connect() as c:
            inactive = {r["nim"] for r in student_rows(c) if r["status_mahasiswa"] != "aktif"}
        grad = {**grad, **{nim: {} for nim in inactive}}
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
        grad = self.graduated_map()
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
