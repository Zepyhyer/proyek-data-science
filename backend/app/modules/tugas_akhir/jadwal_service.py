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
        """Muat jadwal Jumat live hasil optimasi model MILP (SciPy HiGHS) jika ada; mulai kosong tanpa jadwal bawaan."""
        bench_file = DATA_DIR / "jadwal_jumat_milp.json"
        if bench_file.is_file():
            try:
                blob = json.loads(bench_file.read_text(encoding="utf-8"))
                self.friday_benchmark = blob.get("benchmark") or []
                self.friday_meta = dict(
                    solver=blob.get("solver") or "SciPy HiGHS MILP",
                    metode=blob.get("metode_terpilih") or "MILP Jumat Toleransi (Maks 2/slot)",
                    generated_at=blob.get("generated_at") or "",
                    meta=blob.get("meta") or {},
                    audit=blob.get("audit") or {},
                )
            except Exception:
                self.friday_benchmark = self.d.get("benchmark") or []
                self.friday_meta = {}
        else:
            self.friday_benchmark = self.d.get("benchmark") or []
            self.friday_meta = {}

        live_file = DB.parent / "jadwal_jumat_live.json"
        if live_file.is_file():
            try:
                live_blob = json.loads(live_file.read_text(encoding="utf-8"))
                self.friday_schedule = live_blob.get("schedule") or []
                if live_blob.get("benchmark"):
                    self.friday_benchmark = live_blob["benchmark"]
                if live_blob.get("meta") is not None or live_blob.get("audit") is not None:
                    self.friday_meta = dict(
                        solver=live_blob.get("solver") or "SciPy HiGHS MILP",
                        metode=live_blob.get("metode_terpilih") or "MILP Jumat Toleransi (Maks 2/slot)",
                        generated_at=live_blob.get("generated_at") or "",
                        meta=live_blob.get("meta") or {},
                        audit=live_blob.get("audit") or {},
                    )
                return
            except Exception:
                pass
        self.friday_schedule = []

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
            st_j = str(r["status_jadwal"] or "Fix").strip() if "status_jadwal" in r.keys() else "Fix"
            if st_j not in ("Rekomendasi Model", "Fix"):
                st_j = "Fix"
            u_parts = [x.strip() for x in str(r["penguji"] or "").split("/") if x.strip()]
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
                    Ketua_Penguji=u_parts[0] if u_parts else "",
                    Anggota_Penguji=u_parts[1:] if len(u_parts) > 1 else [],
                    Pembimbing_Keys=p_keys,
                    Penguji_Keys=u_keys,
                    Konflik=r["konflik"] or "Aman",
                    status_jadwal=st_j,
                    is_fix=(st_j == "Fix"),
                    otomatis_model=(st_j == "Rekomendasi Model"),
                    ditetapkan_admin=True,
                    oleh=r["oleh"],
                    created_at=r["created_at"],
                )
            )
        return out

    def all_exam_candidates(self):
        """Kandidat ujian siap jadwal hanya berasal dari pengajuan judul baru yang sudah ditetapkan P1/P2/Penguji."""
        grad = self.graduated_map()
        with connect() as c:
            inactive = {r["nim"] for r in student_rows(c) if r["status_mahasiswa"] != "aktif"}
        grad = {**grad, **{nim: {} for nim in inactive}}
        subs = self.list_pengajuan("admin", "")
        out = []
        seen_ids = set()

        # Pengajuan baru yang SUDAH ditetapkan resmi oleh Prodi (belum lulus) dan punya P1/P2/Penguji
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
        return out

    def occupied_slots(self):
        """Seluruh slot ujian aktif (Admin DB + jadwal otomatis Jumat live)."""
        out = []
        for s in self.list_admin_jadwal():
            out.append(
                dict(
                    Tanggal=s["Tanggal"],
                    Jam=s["Jam"],
                    Ruang=s["Ruang"],
                    Jenis=s["Jenis"],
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
                    Jenis=s.get("Jenis") or "Proposal",
                    NIM=norm_nim(s.get("NIM")),
                    Mahasiswa=s["Mahasiswa"],
                    keys=sorted(set([*s.get("Pembimbing_Keys", []), *s.get("Penguji_Keys", [])])),
                    sumber="Otomatis Jumat",
                    jadwal_id=None,
                )
            )
        return out

    @staticmethod
    def _stage_rank(jenis):
        return {
            "Proposal": 1,
            "Hasil": 2,
            "Sidang Komisi": 2,
            "Skripsi": 3,
            "Tugas Akhir": 3,
            "Sidang": 3,
        }.get(str(jenis or "").strip(), 0)

    @classmethod
    def _min_stage_gap_days(cls, prev_jenis, next_jenis):
        rp, rn = cls._stage_rank(prev_jenis), cls._stage_rank(next_jenis)
        if rp == 1 and rn == 3:
            return 60
        return 30

    def _validate_jadwal_slot(
        self, tanggal, jam, ruang, jenis, nim, nama, all_doc_keys, exclude_jid=None, ref_date=None
    ):
        try:
            dt = datetime.strptime(tanggal, "%Y-%m-%d")
        except ValueError:
            raise ValueError("Format tanggal ujian harus YYYY-MM-DD.")
        wd = dt.weekday()
        if wd != 4:
            raise ValueError(
                f"Jadwal ujian hanya dilaksanakan pada hari Jumat. Tanggal {tanggal} jatuh pada hari {HARI_PY[wd]}."
            )
        base_d = ref_date or date.today()
        min_allowed_d = base_d + timedelta(days=30)
        if dt.date() < min_allowed_d:
            raise ValueError(
                f"Tanggal ujian minimal 30 hari ke depan sejak pengajuan berkas (paling cepat {min_allowed_d.isoformat()})."
            )
        slot_obj = next((s for s in SLOT_UJIAN if s["jam"] == jam), None)
        if not slot_obj:
            raise ValueError(
                "Pilih sesi ujian resmi hari Jumat: Pagi (08:00 - 10:00), Siang (13:00 - 15:00), atau Sore (15:30 - 17:30)."
            )
        if ruang not in self.d["rooms"]:
            raise ValueError("Pilih ruangan resmi Prodi TI yang valid.")
        if jenis not in JENIS_UJIAN:
            raise ValueError("Jenis ujian tidak valid.")
        if not all_doc_keys:
            raise ValueError("Kandidat belum memiliki Pembimbing dan Penguji lengkap.")

        existing_all = [x for x in self.occupied_slots() if exclude_jid is None or x.get("jadwal_id") != exclude_jid]
        same_slot = [x for x in existing_all if x["Tanggal"] == tanggal and ranges_overlap(x["Jam"], jam)]

        same_day_stu = next(
            (
                x
                for x in existing_all
                if x["Tanggal"] == tanggal
                and ((x["NIM"] and norm_nim(x["NIM"]) == norm_nim(nim)) or tokens(x["Mahasiswa"]) == tokens(nama))
            ),
            None,
        )
        if same_day_stu:
            prev_j = same_day_stu.get("Jenis") or "ujian lain"
            raise ValueError(
                f"Mahasiswa {nama} sudah terjadwal ujian {prev_j} pada Jumat {tanggal} ({same_day_stu['Jam']}). "
                f"Tahap ujian berbeda tidak boleh berada pada tanggal yang sama."
            )

        cur_rank = self._stage_rank(jenis)
        if cur_rank:
            for x in existing_all:
                if not ((x["NIM"] and norm_nim(x["NIM"]) == norm_nim(nim)) or tokens(x["Mahasiswa"]) == tokens(nama)):
                    continue
                other_rank = self._stage_rank(x.get("Jenis"))
                if not other_rank or other_rank == cur_rank:
                    continue
                try:
                    other_dt = datetime.strptime(x["Tanggal"], "%Y-%m-%d").date()
                except ValueError:
                    continue
                if other_rank < cur_rank:
                    min_next = other_dt + timedelta(days=30)
                    if dt.date() < min_next:
                        raise ValueError(
                            f"Tanggal ujian {jenis} ({tanggal}) minimal 30 hari setelah jadwal {x.get('Jenis')} ({x['Tanggal']}), paling cepat {min_next.isoformat()}."
                        )
                if other_rank > cur_rank:
                    max_prev = other_dt - timedelta(days=30)
                    if dt.date() > max_prev:
                        raise ValueError(
                            f"Tanggal ujian {jenis} ({tanggal}) harus minimal 30 hari sebelum jadwal {x.get('Jenis')} ({x['Tanggal']})."
                        )

        room_hit = next((x for x in same_slot if x["Ruang"] == ruang), None)
        if room_hit:
            raise ValueError(
                f"Ruang {ruang} sudah digunakan oleh {room_hit['Mahasiswa']} pada Jumat {tanggal} ({room_hit['Jam']})."
            )

        teach_errors = []
        over2_errors = []
        parallel_notes = []
        for dk in all_doc_keys:
            dname = self._pretty_doc(dk)
            tc = self._teach_conflict_jumat(dk, jam)
            if tc:
                teach_errors.append(
                    f'{dname} sedang mengajar "{tc[1]}" pada Jumat {tc[0]} (bentrok dengan sesi {slot_obj["label"]} {jam})'
                )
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
        return slot_obj, konflik

    def auto_schedule_friday_student(self, nim, nama, angkatan, jenis, p_keys, u_keys, pembimbing, penguji):
        """Susun jadwal ujian otomatis khusus hari Jumat untuk satu mahasiswa agar bebas tabrakan.

        Status awal: 'Rekomendasi Model' (dapat diedit dan di-fix-kan oleh Kajur/Admin).
        """
        nim_std = norm_nim(nim)
        existing_admin = self.list_admin_jadwal()
        already = next((x for x in existing_admin if norm_nim(x.get("NIM")) == nim_std and x.get("Jenis") == jenis), None)
        if already:
            return already

        p_clean = list(dict.fromkeys(k for k in (p_keys or []) if k))
        u_clean = list(dict.fromkeys(k for k in (u_keys or []) if k and k not in p_clean))
        docs = list(dict.fromkeys([*p_clean, *u_clean]))
        if not docs:
            return None

        today = date.today()
        min_start = today + timedelta(days=30)
        occupied = self.occupied_slots()
        stu_used_dates = set()
        for x in occupied:
            if (x["NIM"] and norm_nim(x["NIM"]) == nim_std) or tokens(x["Mahasiswa"]) == tokens(nama):
                stu_used_dates.add(x["Tanggal"])
                try:
                    prev_d = date.fromisoformat(x["Tanggal"])
                except ValueError:
                    continue
                gap_days = self._min_stage_gap_days(x.get("Jenis"), jenis)
                cand_min = prev_d + timedelta(days=gap_days)
                if cand_min > min_start:
                    min_start = cand_min

        offset = (4 - min_start.weekday()) % 7
        start_fri = min_start + timedelta(days=offset)
        fridays = [(start_fri + timedelta(weeks=w)).isoformat() for w in range(24)]
        rooms = self.d["rooms"]

        best = None
        for wi, tgl in enumerate(fridays):
            if tgl in stu_used_dates:
                continue
            day_slots = [x for x in occupied if x["Tanggal"] == tgl]
            day_doc_load = sum(1 for x in day_slots for dk in docs if dk in (x.get("keys") or []))
            for si, slot in enumerate(SLOT_UJIAN):
                jam = slot["jam"]
                if any(self._teach_conflict_jumat(dk, jam) for dk in docs):
                    continue
                same_slot = [x for x in day_slots if ranges_overlap(x["Jam"], jam)]
                if any(
                    (x["NIM"] and norm_nim(x["NIM"]) == nim_std) or tokens(x["Mahasiswa"]) == tokens(nama)
                    for x in same_slot
                ):
                    continue
                used_rooms = {x["Ruang"] for x in same_slot}
                free_rooms = [rg for rg in rooms if rg not in used_rooms]
                if not free_rooms:
                    continue
                counts = [sum(1 for x in same_slot if dk in (x.get("keys") or [])) for dk in docs]
                if any(cnt >= MAX_SESI_PER_JAM for cnt in counts):
                    continue
                overlap_sum = sum(counts)
                score = (overlap_sum, wi, si, day_doc_load)
                if best is None or score < best[0]:
                    parallel_notes = []
                    for dk in docs:
                        others = [x for x in same_slot if dk in (x.get("keys") or [])]
                        if others:
                            parallel_notes.append(f"{self._pretty_doc(dk)} (2/{MAX_SESI_PER_JAM} · {others[0]['Ruang']})")
                    best = (
                        score,
                        tgl,
                        slot["label"],
                        jam,
                        free_rooms[0],
                        "; ".join(parallel_notes) if parallel_notes else "Aman",
                    )
                if overlap_sum == 0:
                    break
            if best and best[0][0] == 0:
                break

        if not best:
            return None
        _, tgl, lbl, jam, rg, konflik = best
        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute(
                """INSERT INTO topik1_jadwal
                (nim, mahasiswa, angkatan, jenis, tanggal, hari, slot_label, jam, ruang,
                 pembimbing, penguji, pembimbing_keys, penguji_keys, konflik, status_jadwal, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    nim_std,
                    nama,
                    str(angkatan or ""),
                    jenis,
                    tgl,
                    "Jumat",
                    lbl,
                    jam,
                    rg,
                    pembimbing,
                    penguji,
                    json.dumps(p_clean),
                    json.dumps(u_clean),
                    konflik,
                    "Rekomendasi Model",
                    "Sistem Penjadwalan Prodi",
                    ts,
                ),
            )
            created_id = c.execute("SELECT MAX(id) AS id FROM topik1_jadwal").fetchone()["id"]
        return next((x for x in self.list_admin_jadwal() if x["id"] == created_id), None)

    def sync_draft_jadwal_penguji(self, nim, p_keys, u_keys, pembimbing, penguji):
        """Sinkronkan daftar penguji pada jadwal 'Rekomendasi Model' (belum Fix) jika Kajur mengubah Penguji."""
        nim_std = norm_nim(nim)
        drafts = [
            x
            for x in self.list_admin_jadwal()
            if norm_nim(x.get("NIM")) == nim_std and x.get("status_jadwal") == "Rekomendasi Model"
        ]
        if not drafts:
            return
        p_clean = list(dict.fromkeys(k for k in (p_keys or []) if k))
        u_clean = list(dict.fromkeys(k for k in (u_keys or []) if k and k not in p_clean))
        all_docs = list(dict.fromkeys([*p_clean, *u_clean]))
        for dr in drafts:
            try:
                _, konflik = self._validate_jadwal_slot(
                    dr["Tanggal"],
                    dr["Jam"],
                    dr["Ruang"],
                    dr["Jenis"],
                    nim_std,
                    dr["Mahasiswa"],
                    all_docs,
                    exclude_jid=dr["id"],
                    ref_date=self._parse_ref_date(dr.get("created_at")),
                )
                with connect() as c:
                    ensure_pengajuan_table(c)
                    c.execute(
                        "UPDATE topik1_jadwal SET pembimbing=?, penguji=?, pembimbing_keys=?, penguji_keys=?, konflik=? WHERE id=?",
                        (pembimbing, penguji, json.dumps(p_clean), json.dumps(u_clean), konflik, dr["id"]),
                    )
            except ValueError:
                # Jika slot lama bentrok dengan penguji baru, susun ulang slot Jumat otomatis bebas bentrok
                with connect() as c:
                    ensure_pengajuan_table(c)
                    c.execute("DELETE FROM topik1_jadwal WHERE id=?", (dr["id"],))
                self.auto_schedule_friday_student(
                    nim_std, dr["Mahasiswa"], dr["Angkatan"], dr["Jenis"], p_clean, u_clean, pembimbing, penguji
                )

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

        jenis = jenis_in or cand["jenis"] or "Proposal"
        p_keys = list(dict.fromkeys(cand["p_keys"]))
        u_keys = list(dict.fromkeys(cand["u_keys"]))
        all_doc_keys = list(dict.fromkeys([*p_keys, *u_keys]))
        slot_obj, konflik = self._validate_jadwal_slot(
            tanggal, jam, ruang, jenis, cand["nim"], cand["nama"], all_doc_keys
        )
        ts = now_iso()

        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute(
                """INSERT INTO topik1_jadwal
                (nim, mahasiswa, angkatan, jenis, tanggal, hari, slot_label, jam, ruang,
                 pembimbing, penguji, pembimbing_keys, penguji_keys, konflik, status_jadwal, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    cand["nim"],
                    cand["nama"],
                    cand["angkatan"],
                    jenis,
                    tanggal,
                    "Jumat",
                    slot_obj["label"],
                    jam,
                    ruang,
                    cand["pembimbing"],
                    cand["penguji"],
                    json.dumps(p_keys),
                    json.dumps(u_keys),
                    konflik,
                    "Fix",
                    actor,
                    ts,
                ),
            )
            created_id = c.execute("SELECT MAX(id) AS id FROM topik1_jadwal").fetchone()["id"]
        created = next((x for x in self.list_admin_jadwal() if x["id"] == created_id), None)
        return created

    @staticmethod
    def _parse_ref_date(iso_str):
        try:
            return date.fromisoformat(str(iso_str or "")[:10])
        except ValueError:
            return date.today()

    def update_jadwal(self, jid, params, actor):
        """Ubah tanggal (Jumat), sesi/jam, ruang, atau jenis jadwal ujian dan opsional langsung di-fix-kan."""
        allowed = {"jenis", "tanggal", "jam", "ruang", "fix"}
        if set(params) - allowed:
            raise ValueError("Parameter perubahan jadwal ujian tidak dikenal.")
        cur = next((x for x in self.list_admin_jadwal() if x["id"] == jid), None)
        if not cur:
            raise ValueError("Jadwal ujian tidak ditemukan.")
        tanggal = str(params.get("tanggal") or cur["Tanggal"]).strip()
        jam = str(params.get("jam") or cur["Jam"]).strip()
        ruang = str(params.get("ruang") or cur["Ruang"]).strip()
        jenis = str(params.get("jenis") or cur["Jenis"]).strip()
        do_fix = bool(params.get("fix"))
        all_doc_keys = list(dict.fromkeys([*(cur.get("Pembimbing_Keys") or []), *(cur.get("Penguji_Keys") or [])]))
        ref_d = self._parse_ref_date(cur.get("created_at"))
        slot_obj, konflik = self._validate_jadwal_slot(
            tanggal, jam, ruang, jenis, cur["NIM"], cur["Mahasiswa"], all_doc_keys, exclude_jid=jid, ref_date=ref_d
        )
        new_status = "Fix" if (do_fix or cur.get("status_jadwal") == "Fix") else "Rekomendasi Model"
        new_oleh = actor if new_status == "Fix" else f"{actor} (Disesuaikan)"
        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute(
                """UPDATE topik1_jadwal
                SET jenis=?, tanggal=?, hari='Jumat', slot_label=?, jam=?, ruang=?, konflik=?, status_jadwal=?, oleh=?
                WHERE id=?""",
                (jenis, tanggal, slot_obj["label"], jam, ruang, konflik, new_status, new_oleh, jid),
            )
        return next((x for x in self.list_admin_jadwal() if x["id"] == jid), None)

    def fix_jadwal(self, jid, actor):
        """Konfirmasi/tetapkan (Fix) jadwal ujian menjadi jadwal resmi Kajur."""
        cur = next((x for x in self.list_admin_jadwal() if x["id"] == jid), None)
        if not cur:
            raise ValueError("Jadwal ujian tidak ditemukan.")
        if cur.get("status_jadwal") == "Fix":
            return cur
        all_doc_keys = list(dict.fromkeys([*(cur.get("Pembimbing_Keys") or []), *(cur.get("Penguji_Keys") or [])]))
        ref_d = self._parse_ref_date(cur.get("created_at"))
        _, konflik = self._validate_jadwal_slot(
            cur["Tanggal"], cur["Jam"], cur["Ruang"], cur["Jenis"], cur["NIM"], cur["Mahasiswa"], all_doc_keys, exclude_jid=jid, ref_date=ref_d
        )
        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute(
                "UPDATE topik1_jadwal SET status_jadwal='Fix', konflik=?, oleh=? WHERE id=?",
                (konflik, actor, jid),
            )
        return next((x for x in self.list_admin_jadwal() if x["id"] == jid), None)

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
            ensure_pengajuan_table(c)
            inactive = {r["nim"] for r in student_rows(c) if r["status_mahasiswa"] != "aktif"}
            penguji_ov = {
                norm_nim(r["nim"]): (r["penguji"], self._parse_json_list(r["penguji_keys"]))
                for r in c.execute("SELECT nim, penguji, penguji_keys FROM topik1_penguji_override").fetchall()
                if str(r["penguji"] or "").strip()
            }
        grad = {**grad, **{nim: {} for nim in inactive}}
        sched = []
        for s in self.friday_schedule:
            nk = norm_nim(s.get("NIM"))
            if nk in grad:
                continue
            if nk in penguji_ov:
                sc = dict(s)
                sc["Penguji"] = penguji_ov[nk][0]
                if penguji_ov[nk][1]:
                    sc["Penguji_Keys"] = penguji_ov[nk][1]
                sched.append(sc)
            else:
                sched.append(s)
        real = list(admin_rows)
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
                u_keys_s = s.get("Penguji_Keys") or []
                u_parts_s = [x.strip() for x in str(s.get("Penguji") or "").split("/") if x.strip()]
                is_ketua_u = bool(key and u_keys_s and u_keys_s[0] == key) or (
                    bool(u_parts_s) and self.is_person(u_parts_s[0], key, t)
                )
                is_ang_u = bool(key and key in u_keys_s[1:]) or any(
                    self.is_person(nm, key, t) for nm in u_parts_s[1:]
                )
                is_u = is_ketua_u or is_ang_u or self.is_person(s.get("Penguji"), key, t)
                if not (is_p or is_u):
                    continue
                u_lbl = "Ketua Penguji" if is_ketua_u else "Anggota Penguji"
                peran = f"Pembimbing & {u_lbl}" if (is_p and is_u) else ("Pembimbing" if is_p else u_lbl)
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
