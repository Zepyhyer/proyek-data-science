"""Layanan monitoring TA, kelulusan, dan beban bimbingan dosen secara real-time."""
import csv
import io
import json
import math
import re
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta

from pathlib import Path

from backend.app.core.config import ROOT
from backend.app.core.database import connect
from backend.app.shared.phone_utils import student_phone_map
from .engine import NON_KETUA_PENGUJI_KEYS, norm
from .store_helpers import (
    BATAS_HARI,
    MIN_SELESAI_HARI,
    UNIFORM_CAPACITY,
    current_semester_label,
    ensure_pengajuan_table,
    norm_nim,
    now_iso,
    semester_from_date,
    semester_sort_key,
    tokens,
    upload_dir,
)


MANUAL_TAHAP = ("Belum Proposal", "Proposal", "Sidang Komisi", "Skripsi", "Wisuda")


class MonitoringMixin:
    """Mixin monitoring TA, kelulusan manual, dan rekap beban/profil dosen."""

    # ------------------------------------------------ mahasiswa TA tambahan (CRUD)
    def _manual_row(self, r):
        """Ubah satu catatan tabel topik1_mahasiswa_ta menjadi baris format Monitoring TA."""
        tahap = r["tahap"]
        batas = BATAS_HARI.get(tahap)
        hari = ""
        if tahap in ("Belum Proposal", "Proposal", "Sidang Komisi", "Skripsi") and r.get("tgl_mulai"):
            try:
                hari = max(0, (date.today() - date.fromisoformat(r["tgl_mulai"])).days)
            except ValueError:
                hari = ""
        if tahap == "Wisuda":
            kategori = "Lulus"
        elif hari != "" and batas and hari > batas:
            kategori = "Melewati Batas"
        elif tahap == "Belum Proposal" and hari == "":
            kategori = "Belum proposal"
        else:
            kategori = "Dalam batas"
        return dict(
            nim=r["nim"],
            nama=r["nama"],
            hp=r.get("hp") or "",
            pa=r.get("pa") or "",
            angkatan=str(r.get("angkatan") or ""),
            tahap=tahap,
            hari=hari,
            kategori=kategori,
            P1=r.get("p1_nama") or "",
            P2=r.get("p2_nama") or "",
            manual=True,
            tahap_dasar=tahap,
            tgl_mulai=r.get("tgl_mulai") or "",
            dibuat_oleh=r.get("created_by") or "",
            dibuat_at=r.get("created_at") or "",
        )

    def manual_monitor_rows(self):
        with connect() as c:
            ensure_pengajuan_table(c)
            recs = c.execute("SELECT * FROM topik1_mahasiswa_ta ORDER BY created_at DESC, nim").fetchall()
        if not recs:
            return []
        titled = self._titled_dosen_map()
        out = []
        for r in recs:
            row = self._manual_row(dict(r))
            for col in ("P1", "P2"):
                if row[col]:
                    k = self.dosen_key(row[col])
                    if k in titled:
                        row[col] = titled[k]
            out.append(row)
        return out

    def manual_row(self, nim):
        nim_std = norm_nim(nim)
        return next((r for r in self.manual_monitor_rows() if norm_nim(r["nim"]) == nim_std), None)

    def _titled_dosen_map(self):
        """Peta kunci dosen -> nama lengkap bergelar (utamakan nama kanonik bergelar dari profiles & summary)."""
        titled = {}
        for k, p in self.profile_by_key.items():
            if p.get("Dosen"):
                titled[k] = p["Dosen"]

        def register(raw_name):
            clean = " ".join(str(raw_name or "").split())
            if not clean:
                return
            k = self.dosen_key(clean)
            if k and k not in titled:
                titled[k] = clean

        for s in self.d.get("summary", []):
            register(s.get("Dosen"))
        dosen_csv = ROOT / "data" / "riset" / "Dataset" / "dosen.csv"
        if dosen_csv.is_file():
            with dosen_csv.open(encoding="utf-8-sig", newline="") as fh:
                for r in csv.DictReader(fh, delimiter=";"):
                    register(r.get("nama_dosen"))
        with connect() as c:
            ensure_pengajuan_table(c)
            for r in c.execute("SELECT DISTINCT advisor FROM students WHERE advisor IS NOT NULL").fetchall():
                register(r["advisor"])
        for m in self.d.get("monitor", []):
            register(m.get("pa"))
            register(m.get("P1"))
            register(m.get("P2"))
            for part in str(m.get("penguji") or "").split("/"):
                register(part)
        return titled

    def _format_dosen_name(self, raw_name, titled_map=None):
        clean = " ".join(str(raw_name or "").split())
        if not clean:
            return ""
        tmap = titled_map if titled_map is not None else self._titled_dosen_map()
        k = self.dosen_key(clean)
        return tmap.get(k, clean) if k else clean

    def _format_penguji_str(self, raw_penguji, titled_map=None):
        parts = [x.strip() for x in str(raw_penguji or "").split("/") if x.strip() and x.strip() not in ("-", "—")]
        if not parts:
            return ""
        tmap = titled_map if titled_map is not None else self._titled_dosen_map()
        return " / ".join(self._format_dosen_name(p, tmap) for p in parts)

    def dosen_titled_options(self):
        """Daftar 18 dosen kandidat (Pembimbing 1 & 2) dengan nama lengkap bergelar."""
        titled = self._titled_dosen_map()
        return sorted((titled[p["key"]] for p in self.d.get("profiles", [])), key=lambda x: x.casefold())

    def pa_options(self):
        """Daftar unik nama dosen IT bergelar untuk dropdown Dosen PA."""
        titled = self._titled_dosen_map()
        by_key = {}

        def add_name(name):
            clean = self._format_dosen_name(name, titled)
            if not clean:
                return
            k = self.dosen_key(clean) or norm(clean)
            if k not in by_key:
                by_key[k] = clean

        for nm in self.dosen_titled_options():
            add_name(nm)
        with connect() as c:
            ensure_pengajuan_table(c)
            for r in c.execute("SELECT DISTINCT advisor FROM students WHERE advisor IS NOT NULL").fetchall():
                add_name(r["advisor"])
        for m in self.d.get("monitor", []):
            add_name(m.get("pa"))
        return sorted(by_key.values(), key=lambda x: x.casefold())

    def _dosen_canonical(self, name, label, allow_names=()):
        name = " ".join(str(name or "").split())
        if not name:
            return ""
        key = self.dosen_key(name)
        if key and key in self.profile_by_key:
            return self._titled_dosen_map().get(key, self.profile_by_key[key]["Dosen"])
        allowed_clean = {" ".join(str(x or "").split()).casefold() for x in (allow_names or ()) if str(x or "").strip()}
        if name.casefold() in allowed_clean:
            return self._format_dosen_name(name)
        raise ValueError(f"{label} harus dipilih dari daftar dosen kandidat.")

    def _clean_mahasiswa_ta(self, body, allow_existing_dosen=()):
        def text(key, limit, label):
            v = " ".join(str(body.get(key) or "").split())
            if len(v) > limit:
                raise ValueError(f"{label} maksimal {limit} karakter.")
            return v

        nama = text("nama", 120, "Nama mahasiswa")
        if not nama:
            raise ValueError("Nama mahasiswa wajib diisi.")
        hp = text("hp", 20, "No. HP")
        if hp and not re.fullmatch(r"[0-9+\-\s()]{5,20}", hp):
            raise ValueError("No. HP hanya boleh berisi angka, spasi, +, -, atau tanda kurung.")
        pa = text("pa", 150, "Dosen PA")
        angkatan = text("angkatan", 4, "Angkatan")
        if not re.fullmatch(r"20\d{2}", angkatan):
            raise ValueError("Angkatan harus berupa tahun, misalnya 2022.")
        tahap = str(body.get("tahap") or "").strip()
        if tahap == "Tugas Akhir":
            tahap = "Belum Proposal" if not str(body.get("tgl_mulai") or "").strip() else "Skripsi"
        if tahap not in MANUAL_TAHAP:
            raise ValueError(f"Tahap harus salah satu dari: {', '.join(MANUAL_TAHAP)}.")
        tgl = str(body.get("tgl_mulai") or "").strip()
        if tahap == "Wisuda":
            tgl = ""
        elif tgl:
            try:
                d = date.fromisoformat(tgl)
            except ValueError:
                raise ValueError("Tanggal mulai tidak valid.")
            if d > date.today() + timedelta(days=1):
                raise ValueError("Tanggal mulai tidak boleh di masa depan.")
        elif tahap != "Belum Proposal":
            tgl = date.today().isoformat()
        p1 = self._dosen_canonical(body.get("p1"), "Pembimbing 1", allow_names=allow_existing_dosen)
        p2 = self._dosen_canonical(body.get("p2"), "Pembimbing 2", allow_names=allow_existing_dosen)
        if p2 and not p1:
            raise ValueError("Isi Pembimbing 1 terlebih dahulu sebelum Pembimbing 2.")
        if p1 and p1 == p2:
            raise ValueError("Pembimbing 1 dan Pembimbing 2 tidak boleh orang yang sama.")

        has_penguji_fields = any(
            k in body for k in ("ketua_penguji", "anggota_penguji_1", "anggota_penguji_2")
        )
        ketua_u = self._dosen_canonical(body.get("ketua_penguji"), "Ketua Penguji", allow_names=allow_existing_dosen)
        ang1_u = self._dosen_canonical(body.get("anggota_penguji_1"), "Anggota Penguji 1", allow_names=allow_existing_dosen)
        ang2_u = self._dosen_canonical(body.get("anggota_penguji_2"), "Anggota Penguji 2", allow_names=allow_existing_dosen)
        if (ang1_u or ang2_u) and not ketua_u:
            raise ValueError("Isi Ketua Penguji terlebih dahulu sebelum Anggota Penguji.")
        if ketua_u and self.dosen_key(ketua_u) in NON_KETUA_PENGUJI_KEYS:
            raise ValueError(
                f"{ketua_u} tidak dapat ditetapkan sebagai Ketua Penguji (hanya dapat menjadi Anggota Penguji)."
            )
        penguji_names = [x for x in (ketua_u, ang1_u, ang2_u) if x]
        penguji_sigs = [self.dosen_key(x) or norm(x) for x in penguji_names]
        if len(set(penguji_sigs)) != len(penguji_sigs):
            raise ValueError("Ketua Penguji, Anggota Penguji 1, dan Anggota Penguji 2 tidak boleh orang yang sama.")
        bimb_sigs = {self.dosen_key(x) or norm(x) for x in (p1, p2) if x}
        if any(sig in bimb_sigs for sig in penguji_sigs):
            raise ValueError("Dosen Pembimbing tidak boleh merangkap sebagai Dosen Penguji pada mahasiswa yang sama.")
        penguji_str = " / ".join(penguji_names)
        penguji_keys = [k for x in penguji_names for k in [self.dosen_key(x)] if k]

        return dict(
            nama=nama,
            hp=hp,
            pa=pa,
            angkatan=angkatan,
            tahap=tahap,
            tgl_mulai=tgl,
            p1_nama=p1,
            p2_nama=p2,
            has_penguji_fields=has_penguji_fields,
            penguji_str=penguji_str,
            penguji_keys=penguji_keys,
        )

    def _sync_penguji_override(self, c, nim_std, penguji_str, penguji_keys, actor, ts):
        keys_json = json.dumps(penguji_keys)
        c.execute(
            """INSERT INTO topik1_penguji_override (nim, penguji, penguji_keys, updated_by, updated_at)
            VALUES (?,?,?,?,?)
            ON CONFLICT(nim) DO UPDATE SET
                penguji=excluded.penguji,
                penguji_keys=excluded.penguji_keys,
                updated_by=excluded.updated_by,
                updated_at=excluded.updated_at""",
            (nim_std, penguji_str, keys_json, actor, ts),
        )
        sub_rows = c.execute(
            "SELECT * FROM topik1_pengajuan WHERE UPPER(TRIM(nim))=? AND status!='Ditolak'",
            (nim_std,),
        ).fetchall()
        for sr in sub_rows:
            old_u = sr["penguji_nama"] or ""
            if old_u != penguji_str:
                c.execute(
                    "UPDATE topik1_pengajuan SET penguji_keys=?, penguji_nama=?, updated_at=? WHERE id=?",
                    (keys_json, penguji_str, ts, sr["id"]),
                )
                c.execute(
                    """INSERT INTO topik1_riwayat
                    (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                    (
                        sr["id"],
                        "Diubah",
                        sr["p1_nama"] or "",
                        sr["p2_nama"] or "",
                        old_u,
                        sr["p1_nama"] or "",
                        sr["p2_nama"] or "",
                        penguji_str,
                        "Tim Penguji diperbarui melalui Monitoring TA.",
                        actor,
                        ts,
                    ),
                )
        c.execute(
            "UPDATE topik1_jadwal SET penguji=?, penguji_keys=? WHERE UPPER(TRIM(nim))=?",
            (penguji_str, keys_json, nim_std),
        )

    def hidden_monitor_nims(self):
        with connect() as c:
            ensure_pengajuan_table(c)
            rows = c.execute("SELECT nim FROM topik1_monitor_hidden").fetchall()
        return {norm_nim(r["nim"]) for r in rows}

    def add_mahasiswa_ta(self, body, actor):
        nim_std = norm_nim(body.get("nim"))
        if not re.fullmatch(r"E1E1\d{5,11}", nim_std):
            raise ValueError("NIM wajib diawali E1E1 diikuti 2 digit angkatan dan nomor urut (contoh: E1E124001).")
        if nim_std in self.monitor_by_nim and nim_std not in self.hidden_monitor_nims():
            raise ValueError("NIM ini sudah terdaftar pada data Monitoring TA awal.")
        with connect() as c:
            ensure_pengajuan_table(c)
            if c.execute("SELECT nim FROM topik1_mahasiswa_ta WHERE nim=?", (nim_std,)).fetchone():
                raise ValueError("NIM ini sudah ditambahkan sebelumnya.")
            ident = next(
                (dict(r) for r in c.execute("SELECT nim,cohort,advisor,data FROM students") if norm_nim(r["nim"]) == nim_std),
                None,
            )
        raw = json.loads(ident["data"]) if ident else {}
        if raw.get("status_mahasiswa") == "do":
            raise ValueError("Mahasiswa berstatus DO tidak dapat ditambahkan ke Monitoring TA.")
        if raw.get("status_mahasiswa") == "lulus":
            raise ValueError("Mahasiswa ini sudah berstatus lulus.")
        merged = dict(body)
        prefill = (
            ("nama", raw.get("nama_mahasiswa")),
            ("hp", re.sub(r"[^0-9+\-\s()]", "", str(raw.get("no_hp") or ""))[:20]),
            ("pa", ident["advisor"] if ident else ""),
        )
        for key, val in prefill:
            if not str(merged.get(key) or "").strip() and val:
                merged[key] = str(val)
        # Angkatan selalu diturunkan dari 2 digit setelah E1E1 (mis. E1E124... -> 2024)
        merged["angkatan"] = "20" + nim_std[4:6]
        data = self._clean_mahasiswa_ta(merged, allow_existing_dosen=self.pa_options())
        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute(
                "INSERT INTO topik1_mahasiswa_ta "
                "(nim,nama,hp,pa,angkatan,tahap,tgl_mulai,p1_nama,p2_nama,created_by,created_at,updated_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                (nim_std, data["nama"], data["hp"], data["pa"], data["angkatan"], data["tahap"], data["tgl_mulai"],
                 data["p1_nama"], data["p2_nama"], actor, ts, ts),
            )
            c.execute("DELETE FROM topik1_tahap_override WHERE nim=?", (nim_std,))
            c.execute("DELETE FROM topik1_kelulusan WHERE nim=?", (nim_std,))
            c.execute("DELETE FROM topik1_monitor_hidden WHERE nim=?", (nim_std,))
            if data["has_penguji_fields"] and data["penguji_str"]:
                self._sync_penguji_override(c, nim_std, data["penguji_str"], data["penguji_keys"], actor, ts)
        return dict(nim=nim_std, nama=data["nama"])

    def update_mahasiswa_ta(self, nim, body, actor):
        nim_std = norm_nim(nim)
        hidden = self.hidden_monitor_nims()
        existing_manual = self.manual_row(nim_std)
        existing_base = None if nim_std in hidden else self.monitor_by_nim.get(nim_std)
        existing_sub = next(
            (s for s in self.list_pengajuan("admin", "") if norm_nim(s.get("nim")) == nim_std and s.get("status") == "Ditetapkan"),
            None,
        )
        if not existing_manual and not existing_base and not existing_sub:
            raise ValueError("Data mahasiswa pada Monitoring TA tidak ditemukan.")

        ref_row = existing_manual or existing_base or {}
        with connect() as c:
            ensure_pengajuan_table(c)
            ov_u_row = c.execute(
                "SELECT penguji FROM topik1_penguji_override WHERE nim=?", (nim_std,)
            ).fetchone()
        ov_u_str = (ov_u_row["penguji"] if ov_u_row else "") or ""
        existing_u_parts = [
            x.strip()
            for raw_u in (
                ov_u_str,
                ref_row.get("penguji") or "",
                (existing_base.get("penguji") if existing_base else "") or "",
                (existing_sub.get("penguji_nama") if existing_sub else "") or "",
            )
            for x in str(raw_u).split("/")
            if x.strip()
        ]
        allow_existing = [
            *self.pa_options(),
            ref_row.get("P1") or "",
            ref_row.get("P2") or "",
            (existing_sub.get("p1_nama") if existing_sub else "") or "",
            (existing_sub.get("p2_nama") if existing_sub else "") or "",
            *existing_u_parts,
        ]
        merged = dict(body)
        m_nim = re.match(r"^E1E1(\d{2})", nim_std)
        if m_nim:
            merged["angkatan"] = "20" + m_nim.group(1)
        elif not str(merged.get("angkatan") or "").strip():
            merged["angkatan"] = str(ref_row.get("angkatan") or (existing_sub.get("angkatan") if existing_sub else "") or "")
        if not str(merged.get("tgl_mulai") or "").strip():
            if existing_manual and existing_manual.get("tgl_mulai"):
                merged["tgl_mulai"] = existing_manual["tgl_mulai"]
            elif existing_base and existing_base.get("hari") not in ("", None):
                try:
                    h_days = max(0, int(float(existing_base["hari"])))
                    merged["tgl_mulai"] = (date.today() - timedelta(days=h_days)).isoformat()
                except (TypeError, ValueError):
                    pass

        data = self._clean_mahasiswa_ta(merged, allow_existing_dosen=allow_existing)
        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute(
                "INSERT INTO topik1_mahasiswa_ta "
                "(nim,nama,hp,pa,angkatan,tahap,tgl_mulai,p1_nama,p2_nama,created_by,created_at,updated_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?) "
                "ON CONFLICT(nim) DO UPDATE SET "
                "nama=excluded.nama, hp=excluded.hp, pa=excluded.pa, angkatan=excluded.angkatan, "
                "tahap=excluded.tahap, tgl_mulai=excluded.tgl_mulai, p1_nama=excluded.p1_nama, "
                "p2_nama=excluded.p2_nama, updated_at=excluded.updated_at",
                (
                    nim_std,
                    data["nama"],
                    data["hp"],
                    data["pa"],
                    data["angkatan"],
                    data["tahap"],
                    data["tgl_mulai"],
                    data["p1_nama"],
                    data["p2_nama"],
                    actor,
                    ts,
                    ts,
                ),
            )
            c.execute("DELETE FROM topik1_tahap_override WHERE nim=?", (nim_std,))
            c.execute("DELETE FROM topik1_monitor_hidden WHERE nim=?", (nim_std,))
            if data["tahap"] != "Wisuda":
                c.execute("DELETE FROM topik1_kelulusan WHERE nim=?", (nim_std,))
            if data["has_penguji_fields"]:
                self._sync_penguji_override(c, nim_std, data["penguji_str"], data["penguji_keys"], actor, ts)
        return dict(nim=nim_std, nama=data["nama"])

    def delete_mahasiswa_ta(self, nim, actor="Administrator"):
        nim_std = norm_nim(nim)
        hidden = self.hidden_monitor_nims()
        manual = self.manual_row(nim_std)
        base = None if nim_std in hidden else self.monitor_by_nim.get(nim_std)
        files_to_unlink = []
        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            if c.execute("SELECT id FROM topik1_jadwal WHERE nim=?", (nim_std,)).fetchone():
                raise ValueError("Mahasiswa ini masih memiliki jadwal ujian. Hapus jadwal ujiannya terlebih dahulu.")
            sub_rows = c.execute(
                "SELECT id, nama, surat_pa_file, surat_kbk_file, surat_plagiarisme_file FROM topik1_pengajuan WHERE nim=? AND status='Ditetapkan'",
                (nim_std,),
            ).fetchall()
            if not manual and not base and not sub_rows:
                raise ValueError("Data mahasiswa pada Monitoring TA tidak ditemukan.")
            nama = (
                (manual["nama"] if manual else "")
                or (sub_rows[0]["nama"] if sub_rows else "")
                or (base["nama"] if base else "")
                or nim_std
            )
            c.execute("DELETE FROM topik1_mahasiswa_ta WHERE nim=?", (nim_std,))
            c.execute("DELETE FROM topik1_tahap_override WHERE nim=?", (nim_std,))
            c.execute("DELETE FROM topik1_penguji_override WHERE nim=?", (nim_std,))
            c.execute("DELETE FROM topik1_kelulusan WHERE nim=?", (nim_std,))
            for sr in sub_rows:
                pid = sr["id"]
                for pr in c.execute("SELECT file_name FROM topik1_proposal_berkas WHERE pengajuan_id=?", (pid,)).fetchall():
                    pfn = str(pr["file_name"] or "").strip()
                    if pfn and Path(pfn).name == pfn:
                        files_to_unlink.append(pfn)
                c.execute("DELETE FROM topik1_proposal_berkas WHERE pengajuan_id=?", (pid,))
                c.execute("DELETE FROM topik1_pengajuan_meta WHERE pengajuan_id=?", (pid,))
                c.execute("DELETE FROM topik1_riwayat WHERE pengajuan_id=?", (pid,))
                c.execute("DELETE FROM topik1_pengajuan WHERE id=?", (pid,))
                for col in ("surat_pa_file", "surat_kbk_file", "surat_plagiarisme_file"):
                    fn = str(sr[col] or "").strip()
                    if fn and Path(fn).name == fn:
                        files_to_unlink.append(fn)
            if nim_std in self.monitor_by_nim:
                c.execute(
                    "INSERT INTO topik1_monitor_hidden (nim, oleh, updated_at) VALUES (?,?,?) "
                    "ON CONFLICT(nim) DO UPDATE SET oleh=excluded.oleh, updated_at=excluded.updated_at",
                    (nim_std, actor, ts),
                )
        up = upload_dir()
        for fn in files_to_unlink:
            (up / fn).unlink(missing_ok=True)
        return dict(nim=nim_std, nama=nama)

    # ------------------------------------------------ impor massal CSV / XLSX
    def build_mahasiswa_ta_template(self, fmt="xlsx"):
        """Buat file template siap isi (.xlsx atau .csv) untuk impor massal Monitoring TA."""
        headers = [
            "NIM",
            "Nama",
            "No HP",
            "Dosen PA",
            "Tahap",
            "Tanggal Mulai",
            "Pembimbing 1",
            "Pembimbing 2",
            "Ketua Penguji",
            "Anggota Penguji 1",
            "Anggota Penguji 2",
        ]
        sample_row = [
            "E1E124001",
            "Contoh Mahasiswa",
            "081234567890",
            "Isnawaty, S.Si., M.T.",
            "Proposal",
            date.today().isoformat(),
            "Bambang Pramono, S.Si., M.T.",
            "Sutardi, S.Kom., M.T.",
            "Jumadil Nangi, S.Kom., M.Kom.",
            "Asa Hari Wibowo, S.T., M.Eng.",
            "Ilham Julian Efendi, S.T., M.T.",
        ]
        fmt_clean = str(fmt or "xlsx").strip().lower()
        if fmt_clean == "csv":
            buf = io.StringIO()
            w = csv.writer(buf)
            w.writerow(headers)
            w.writerow(sample_row)
            return (
                buf.getvalue().encode("utf-8-sig"),
                "text/csv; charset=utf-8",
                "Template Mahasiswa TA.csv",
            )

        import openpyxl
        from openpyxl.styles import Alignment, Font, PatternFill

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Mahasiswa TA"
        ws.append(headers)
        ws.append(sample_row)

        hdr_fill = PatternFill(start_color="1D4ED8", end_color="1D4ED8", fill_type="solid")
        hdr_font = Font(bold=True, color="FFFFFF", size=11)
        for col_idx, col_name in enumerate(headers, start=1):
            cell = ws.cell(row=1, column=col_idx)
            cell.fill = hdr_fill
            cell.font = hdr_font
            cell.alignment = Alignment(horizontal="center", vertical="center")
            width = max(len(col_name) + 4, len(str(sample_row[col_idx - 1])) + 4, 16)
            ws.column_dimensions[openpyxl.utils.get_column_letter(col_idx)].width = min(width, 36)
        ws.freeze_panes = "A2"

        ws_info = wb.create_sheet("Petunjuk")
        notes = [
            ("Kolom", "Keterangan"),
            ("NIM", "Wajib. Format E1E1 diikuti 2 digit angkatan dan nomor urut (contoh: E1E124001)."),
            ("Nama", "Wajib jika NIM belum terdaftar di portal. Jika sudah terdaftar, boleh dikosongkan (otomatis terisi)."),
            ("No HP", "Opsional. Otomatis diambil dari data portal jika dikosongkan."),
            ("Dosen PA", "Opsional. Otomatis diambil dari data portal jika dikosongkan."),
            ("Tahap", "Opsional (default: Belum Proposal). Pilihan: Belum Proposal, Proposal, Sidang Komisi, Skripsi, Wisuda."),
            ("Tanggal Mulai", "Opsional. Format YYYY-MM-DD (contoh: 2026-12-30)."),
            ("Pembimbing 1 / Pembimbing 2", "Opsional. Nama dosen pembimbing (boleh tanpa gelar jika sesuai nama dosen TI)."),
            ("Ketua Penguji", "Opsional. Tidak boleh pembimbing, dan tidak boleh Muhammad Irwan Syahib / Ryan Rinaldi Hadistio."),
            ("Anggota Penguji 1 / Anggota Penguji 2", "Opsional. Isi Ketua Penguji terlebih dahulu. Tidak boleh sama dengan pembimbing atau sesama penguji."),
        ]
        for r_idx, pair in enumerate(notes, start=1):
            ws_info.append(list(pair))
            if r_idx == 1:
                for c_idx in (1, 2):
                    c_obj = ws_info.cell(row=1, column=c_idx)
                    c_obj.fill = hdr_fill
                    c_obj.font = hdr_font
        ws_info.column_dimensions["A"].width = 34
        ws_info.column_dimensions["B"].width = 96

        out = io.BytesIO()
        wb.save(out)
        return (
            out.getvalue(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Template Mahasiswa TA.xlsx",
        )

    @staticmethod
    def _normalize_import_date(val):
        if val is None:
            return ""
        if isinstance(val, datetime):
            return val.date().isoformat()
        if isinstance(val, date):
            return val.isoformat()
        s = " ".join(str(val).split()).strip()
        if not s or s in ("-", "—"):
            return ""
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
            return s
        for fmt in ("%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d", "%m/%d/%Y", "%b %d, %Y", "%d %b %Y", "%d %B %Y"):
            try:
                return datetime.strptime(s, fmt).date().isoformat()
            except ValueError:
                continue
        return s

    @staticmethod
    def _normalize_import_tahap(val):
        s = " ".join(str(val or "").split()).strip()
        if not s or s in ("-", "—"):
            return ""
        low = s.casefold()
        mapping = {
            "belum proposal": "Belum Proposal",
            "belum_proposal": "Belum Proposal",
            "penetapan pembimbing": "Belum Proposal",
            "proposal": "Proposal",
            "ujian proposal": "Proposal",
            "pengajuan proposal": "Proposal",
            "sidang komisi": "Sidang Komisi",
            "komisi": "Sidang Komisi",
            "skripsi": "Skripsi",
            "ujian skripsi": "Skripsi",
            "ujian akhir": "Skripsi",
            "tugas akhir": "Skripsi",
            "wisuda": "Wisuda",
            "lulus": "Wisuda",
        }
        return mapping.get(low, s)

    @staticmethod
    def _parse_tabular_rows(filename, raw_bytes):
        """Baca baris dictionary dari berkas CSV atau XLSX."""
        ext = Path(str(filename or "")).suffix.lower()
        if ext == ".csv":
            text = None
            for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
                try:
                    text = raw_bytes.decode(enc)
                    break
                except UnicodeDecodeError:
                    continue
            if text is None:
                raise ValueError("Berkas CSV tidak dapat dibaca. Pastikan encoding UTF-8.")
            lines = [ln for ln in text.splitlines() if ln.strip()]
            if len(lines) < 2:
                raise ValueError("Berkas CSV kosong atau hanya berisi baris judul kolom.")
            sample = "\n".join(lines[:10])
            delim = ","
            try:
                dialect = csv.Sniffer().sniff(sample, delimiters=",;\t")
                delim = dialect.delimiter
            except Exception:
                delim = ";" if lines[0].count(";") > lines[0].count(",") else ","
            reader = csv.reader(io.StringIO(text), delimiter=delim)
            raw_rows = list(reader)
        elif ext == ".xlsx":
            import openpyxl

            try:
                wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), data_only=True, read_only=True)
            except Exception:
                raise ValueError("Berkas XLSX rusak atau bukan format Excel (.xlsx) yang valid.")
            try:
                ws = wb.active
                raw_rows = [list(r) for r in ws.iter_rows(values_only=True)]
            finally:
                wb.close()
        else:
            raise ValueError("Format berkas hanya mendukung CSV (.csv) atau Excel (.xlsx).")

        # Cari baris header (baris pertama yang memuat kolom NIM)
        hdr_idx = None
        for idx, row in enumerate(raw_rows[:15]):
            cells = [re.sub(r"[^a-z0-9]+", "_", str(c or "").strip().casefold()).strip("_") for c in row]
            if any(c in ("nim", "no_nim", "nomor_induk") for c in cells):
                hdr_idx = idx
                break
        if hdr_idx is None:
            raise ValueError("Kolom 'NIM' tidak ditemukan pada baris judul berkas. Gunakan template yang tersedia.")

        headers = [
            re.sub(r"[^a-z0-9]+", "_", str(c or "").strip().casefold()).strip("_")
            for c in raw_rows[hdr_idx]
        ]
        parsed = []
        for offset, row in enumerate(raw_rows[hdr_idx + 1 :], start=hdr_idx + 2):
            if not any(v is not None and str(v).strip() != "" for v in row):
                continue
            item = {}
            for c_idx, key in enumerate(headers):
                if not key or c_idx >= len(row):
                    continue
                val = row[c_idx]
                if isinstance(val, float) and val.is_integer():
                    val = str(int(val))
                item[key] = val
            parsed.append((offset, item))
        if not parsed:
            raise ValueError("Tidak ada baris data mahasiswa yang ditemukan pada berkas.")
        return parsed

    def import_mahasiswa_ta_file(self, filename, raw_bytes, actor, update_existing=False):
        """Impor massal mahasiswa TA dari berkas CSV atau XLSX."""
        parsed_rows = self._parse_tabular_rows(filename, raw_bytes)

        def pick(row_dict, *aliases):
            for a in aliases:
                v = row_dict.get(a)
                if v is not None and str(v).strip() != "":
                    return v
            return ""

        def clean_str(val):
            if val is None:
                return ""
            if isinstance(val, (date, datetime)):
                return self._normalize_import_date(val)
            s = " ".join(str(val).split()).strip()
            return "" if s in ("-", "—") else s

        current_rows = {norm_nim(r["nim"]): r for r in self.scoped_monitor("admin", "")}
        added_nims = []
        updated_nims = []
        skipped = 0
        errors = []
        seen_in_file = set()

        for line_no, raw_item in parsed_rows:
            raw_nim = clean_str(pick(raw_item, "nim", "no_nim", "nomor_induk"))
            nim_std = norm_nim(raw_nim)
            nama_val = clean_str(pick(raw_item, "nama", "nama_mahasiswa", "mahasiswa", "nama_lengkap"))
            if not nim_std:
                skipped += 1
                continue
            if nim_std in seen_in_file:
                errors.append(
                    dict(baris=line_no, nim=nim_std, nama=nama_val, pesan="NIM duplikat di dalam berkas (dilewati).")
                )
                continue
            seen_in_file.add(nim_std)

            hp_val = clean_str(pick(raw_item, "no_hp", "hp", "whatsapp", "no_wa", "telepon", "telp"))
            pa_val = clean_str(pick(raw_item, "dosen_pa", "pa", "pembimbing_akademik"))
            tahap_raw = clean_str(pick(raw_item, "tahap", "tahap_ta", "tahapan"))
            tahap_val = self._normalize_import_tahap(tahap_raw)
            tgl_val = self._normalize_import_date(
                pick(raw_item, "tanggal_mulai", "tgl_mulai", "tanggal_ujian", "tgl_ujian", "tanggal", "tgl_proposal")
            )
            p1_val = clean_str(pick(raw_item, "pembimbing_1", "p1", "pembimbing_utama", "pembimbing1"))
            p2_val = clean_str(pick(raw_item, "pembimbing_2", "p2", "pembimbing_pendamping", "pembimbing2"))
            ketua_val = clean_str(pick(raw_item, "ketua_penguji", "ketua", "penguji_1", "penguji1"))
            ang1_val = clean_str(pick(raw_item, "anggota_penguji_1", "anggota_1", "penguji_2", "penguji2"))
            ang2_val = clean_str(pick(raw_item, "anggota_penguji_2", "anggota_2", "penguji_3", "penguji3"))

            # Dukung juga 1 kolom gabungan 'penguji' dipisah '/' atau ';'
            if not (ketua_val or ang1_val or ang2_val):
                comb_u = clean_str(pick(raw_item, "penguji", "tim_penguji", "dosen_penguji"))
                if comb_u:
                    parts_u = [x.strip() for x in re.split(r"[/;|]", comb_u) if x.strip()]
                    ketua_val = parts_u[0] if len(parts_u) >= 1 else ""
                    ang1_val = parts_u[1] if len(parts_u) >= 2 else ""
                    ang2_val = parts_u[2] if len(parts_u) >= 3 else ""

            existing = current_rows.get(nim_std)
            if existing and not update_existing:
                skipped += 1
                continue

            try:
                if existing and update_existing:
                    ex_u = [x.strip() for x in str(existing.get("penguji") or "").split("/") if x.strip()]
                    body = dict(
                        nama=nama_val or existing.get("nama") or nim_std,
                        hp=hp_val or existing.get("hp") or "",
                        pa=pa_val or existing.get("pa") or "",
                        angkatan=existing.get("angkatan") or "",
                        tahap=tahap_val or existing.get("tahap") or "Belum Proposal",
                        tgl_mulai=tgl_val or existing.get("tgl_mulai") or existing.get("tgl_ujian") or "",
                        p1=p1_val or existing.get("P1") or "",
                        p2=p2_val or existing.get("P2") or "",
                    )
                    if ketua_val or ang1_val or ang2_val:
                        body["ketua_penguji"] = ketua_val or (ex_u[0] if len(ex_u) >= 1 else "")
                        body["anggota_penguji_1"] = ang1_val or (ex_u[1] if len(ex_u) >= 2 else "")
                        body["anggota_penguji_2"] = ang2_val or (ex_u[2] if len(ex_u) >= 3 else "")
                    self.update_mahasiswa_ta(nim_std, body, actor)
                    updated_nims.append(nim_std)
                else:
                    body = dict(
                        nim=nim_std,
                        nama=nama_val,
                        hp=hp_val,
                        pa=pa_val,
                        tahap=tahap_val or "Belum Proposal",
                        tgl_mulai=tgl_val,
                        p1=p1_val,
                        p2=p2_val,
                        ketua_penguji=ketua_val,
                        anggota_penguji_1=ang1_val,
                        anggota_penguji_2=ang2_val,
                    )
                    self.add_mahasiswa_ta(body, actor)
                    added_nims.append(nim_std)
            except ValueError as exc:
                errors.append(dict(baris=line_no, nim=nim_std, nama=nama_val, pesan=str(exc)))

        return dict(
            total_rows=len(parsed_rows),
            added=len(added_nims),
            updated=len(updated_nims),
            skipped=skipped,
            failed=len(errors),
            errors=errors[:30],
            added_nims=added_nims[:20],
            updated_nims=updated_nims[:20],
        )

    def graduated_map(self):
        with connect() as c:
            ensure_pengajuan_table(c)
            rows = c.execute("SELECT nim, status_lulus, oleh, updated_at FROM topik1_kelulusan").fetchall()
            hidden = {norm_nim(r["nim"]) for r in c.execute("SELECT nim FROM topik1_monitor_hidden").fetchall()}
            manual_tahap = {
                norm_nim(r["nim"]): r["tahap"]
                for r in c.execute("SELECT nim, tahap FROM topik1_mahasiswa_ta").fetchall()
            }
            stage_ov = {
                norm_nim(r["nim"]): r["tahap"]
                for r in c.execute("SELECT nim, tahap FROM topik1_tahap_override").fetchall()
            }
            source = [(r["nim"], json.loads(r["data"]).get("status_mahasiswa")) for r in c.execute("SELECT nim,data FROM students")]
        out = {norm_nim(r["nim"]): dict(r) for r in rows}
        for nim_m, m_tahap in manual_tahap.items():
            if m_tahap == "Wisuda":
                out.setdefault(nim_m, {"nim": nim_m, "status_lulus": "Lulus", "oleh": "Monitoring TA", "updated_at": "", "source_only": True})
        for m in self.d["monitor"]:
            nim_m = norm_nim(m["nim"])
            if nim_m in hidden or nim_m in manual_tahap:
                continue
            if nim_m in stage_ov and stage_ov[nim_m] != "Wisuda":
                continue
            if m.get("tahap") == "Wisuda":
                out.setdefault(nim_m, {"nim": m["nim"], "status_lulus": "Lulus", "oleh": "Sumber TA", "updated_at": "", "source_only": True})
        for nim, status in source:
            if status == "lulus" and norm_nim(nim) not in self.monitor_by_nim:
                out.setdefault(norm_nim(nim), {"nim": nim, "status_lulus": "Lulus", "oleh": "Status sumber akademik", "updated_at": "", "source_only": True})
        return out

    def _active_monitor_target(self, nim_std):
        hidden = self.hidden_monitor_nims()
        row = self.manual_row(nim_std)
        if not row and nim_std not in hidden:
            row = self.monitor_by_nim.get(nim_std)
        if not row:
            sub = next((s for s in self.list_pengajuan("admin", "") if norm_nim(s.get("nim")) == nim_std and s.get("status") == "Ditetapkan"), None)
            if sub:
                row = {"nama": sub.get("nama") or nim_std, "P1": sub.get("p1_nama") or "", "P2": sub.get("p2_nama") or ""}
        return row

    def _validate_can_finish(self, nim_std):
        """Pastikan mahasiswa memenuhi syarat kelulusan sebelum ditandai Lulus / Wisuda."""
        sub = next(
            (
                s
                for s in self.list_pengajuan("admin", "")
                if norm_nim(s.get("nim")) == nim_std and s.get("status") == "Ditetapkan"
            ),
            None,
        )
        if sub and not sub.get("sudah_lulus") and not sub.get("bisa_tandai_lulus"):
            raise ValueError(
                sub.get("alasan_belum_lulus")
                or "Mahasiswa belum memenuhi syarat kelulusan (jadwal Ujian Skripsi selesai & seluruh berkas Yudisium lengkap)."
            )
        cur = next((r for r in self.scoped_monitor("admin", "") if norm_nim(r.get("nim")) == nim_std), None)
        if not cur:
            return
        tahap = cur.get("tahap") or ""
        hari_n = cur.get("hari_n")
        if tahap == "Belum Proposal":
            raise ValueError(
                "Mahasiswa yang masih pada tahap Belum Proposal belum dapat langsung ditandai Lulus / Wisuda."
            )
        if MIN_SELESAI_HARI > 0 and hari_n is not None and hari_n < MIN_SELESAI_HARI:
            raise ValueError(
                f"Mahasiswa belum dapat menyelesaikan TA karena lama pengerjaan baru {hari_n} hari "
                f"(minimal {MIN_SELESAI_HARI} hari pengerjaan)."
            )

    def _validate_proposal_to_skripsi(self, nim_std):
        """Pastikan perpindahan dari Proposal ke Skripsi memenuhi batas minimal hari pengerjaan (jika aktif)."""
        if MIN_SELESAI_HARI <= 0:
            return
        cur = next((r for r in self.scoped_monitor("admin", "") if norm_nim(r.get("nim")) == nim_std), None)
        if not cur:
            return
        if cur.get("tahap") == "Proposal" and cur.get("hari_n") is not None and cur["hari_n"] < MIN_SELESAI_HARI:
            raise ValueError(
                f"Mahasiswa belum dapat naik dari Proposal ke Skripsi karena lama pengerjaan Proposal baru {cur['hari_n']} hari "
                f"(minimal {MIN_SELESAI_HARI} hari)."
            )

    def mark_lulus(self, nim, actor):
        nim_std = norm_nim(nim)
        row = self._active_monitor_target(nim_std)
        if not row:
            raise ValueError("Data mahasiswa pada Monitoring TA tidak ditemukan.")
        if row.get("tahap") == "Wisuda" or row.get("kategori") == "Lulus":
            raise ValueError("Mahasiswa ini sudah berstatus Lulus / Wisuda.")
        self._validate_can_finish(nim_std)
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
            sub_row = c.execute(
                "SELECT * FROM topik1_pengajuan WHERE UPPER(TRIM(nim))=? AND status='Ditetapkan' ORDER BY id DESC LIMIT 1",
                (nim_std,),
            ).fetchone()
            if sub_row:
                c.execute("UPDATE topik1_pengajuan SET updated_at=? WHERE id=?", (ts, sub_row["id"]))
                c.execute(
                    """INSERT INTO topik1_riwayat
                    (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                    (
                        sub_row["id"],
                        "Lulus / Wisuda",
                        sub_row["p1_nama"] or "",
                        sub_row["p2_nama"] or "",
                        sub_row["penguji_nama"] or "",
                        sub_row["p1_nama"] or "",
                        sub_row["p2_nama"] or "",
                        sub_row["penguji_nama"] or "",
                        "Seluruh tahapan Tugas Akhir selesai dan disahkan Lulus / Wisuda.",
                        actor,
                        ts,
                    ),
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
        row = self._active_monitor_target(nim_std)
        if not row:
            raise ValueError("Data mahasiswa tidak ditemukan.")
        with connect() as c:
            ensure_pengajuan_table(c)
            exists = c.execute("SELECT nim FROM topik1_kelulusan WHERE nim=?", (nim_std,)).fetchone()
            if not exists:
                raise ValueError("Status kelulusan mahasiswa ini berasal dari data awal dan tidak dapat dibatalkan.")
            c.execute("DELETE FROM topik1_kelulusan WHERE nim=?", (nim_std,))
        return dict(nim=nim_std, nama=row["nama"])

    def reorder_penguji(self, nim, penguji_list, actor):
        """Simpan urutan baru Tim Penguji (indeks 0 = Ketua Penguji, indeks 1.. = Anggota Penguji)."""
        nim_std = norm_nim(nim)
        if not nim_std:
            raise ValueError("NIM mahasiswa wajib diisi.")
        if not isinstance(penguji_list, list) or not penguji_list:
            raise ValueError("Daftar urutan penguji tidak boleh kosong.")
        titled_map = self._titled_dosen_map()
        cleaned_names = []
        cleaned_keys = []
        seen = set()
        for raw in penguji_list:
            txt = " ".join(str(raw or "").split())
            if not txt:
                continue
            k = self.dosen_key(txt)
            disp = titled_map.get(k) if (k and k in titled_map) else self._format_dosen_name(txt, titled_map)
            sig = k or norm(disp)
            if not sig or sig in seen:
                continue
            seen.add(sig)
            cleaned_names.append(disp)
            if k:
                cleaned_keys.append(k)
        if not cleaned_names:
            raise ValueError("Minimal satu nama dosen penguji yang valid diperlukan.")
        if self.dosen_key(cleaned_names[0]) in NON_KETUA_PENGUJI_KEYS:
            raise ValueError(
                f"{cleaned_names[0]} tidak dapat ditetapkan sebagai Ketua Penguji (hanya dapat menjadi Anggota Penguji)."
            )

        penguji_str = " / ".join(cleaned_names)
        keys_json = json.dumps(cleaned_keys)
        ts = now_iso()

        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute(
                """INSERT INTO topik1_penguji_override (nim, penguji, penguji_keys, updated_by, updated_at)
                VALUES (?,?,?,?,?)
                ON CONFLICT(nim) DO UPDATE SET
                    penguji=excluded.penguji,
                    penguji_keys=excluded.penguji_keys,
                    updated_by=excluded.updated_by,
                    updated_at=excluded.updated_at""",
                (nim_std, penguji_str, keys_json, actor, ts),
            )
            sub_rows = c.execute(
                "SELECT * FROM topik1_pengajuan WHERE UPPER(TRIM(nim))=? AND status!='Ditolak'",
                (nim_std,),
            ).fetchall()
            for sr in sub_rows:
                old_u = sr["penguji_nama"] or ""
                if old_u != penguji_str:
                    c.execute(
                        "UPDATE topik1_pengajuan SET penguji_keys=?, penguji_nama=?, updated_at=? WHERE id=?",
                        (keys_json, penguji_str, ts, sr["id"]),
                    )
                    c.execute(
                        """INSERT INTO topik1_riwayat
                        (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                        VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                        (
                            sr["id"],
                            "Diubah",
                            sr["p1_nama"] or "",
                            sr["p2_nama"] or "",
                            old_u,
                            sr["p1_nama"] or "",
                            sr["p2_nama"] or "",
                            penguji_str,
                            f"Urutan Tim Penguji diperbarui. Ketua Penguji: {cleaned_names[0]}.",
                            actor,
                            ts,
                        ),
                    )
            c.execute(
                "UPDATE topik1_jadwal SET penguji=?, penguji_keys=? WHERE UPPER(TRIM(nim))=?",
                (penguji_str, keys_json, nim_std),
            )

        return dict(
            ok=True,
            nim=nim_std,
            penguji=penguji_str,
            penguji_list=cleaned_names,
            penguji_keys=cleaned_keys,
            ketua_penguji=cleaned_names[0],
            anggota_penguji=cleaned_names[1:],
            updated_at=ts,
        )

    def score_penguji_for_student(self, nim="", judul="", penguji_list=None):
        """Hitung skor rekomendasi model (%) untuk setiap dosen penguji pada judul mahasiswa."""
        nim_std = norm_nim(nim)
        title_txt = str(judul or "").strip()
        abs_txt = ""
        if nim_std:
            with connect() as c:
                ensure_pengajuan_table(c)
                sr = c.execute(
                    "SELECT judul, abstrak, penguji_nama FROM topik1_pengajuan WHERE UPPER(TRIM(nim))=? ORDER BY id DESC LIMIT 1",
                    (nim_std,),
                ).fetchone()
                if sr:
                    if not title_txt:
                        title_txt = str(sr["judul"] or "").strip()
                    abs_txt = str(sr["abstrak"] or "").strip()
                    if not penguji_list and sr["penguji_nama"]:
                        penguji_list = [x.strip() for x in str(sr["penguji_nama"]).split("/") if x.strip()]
            base_mon = self.monitor_by_nim.get(nim_std)
            if base_mon:
                if not title_txt:
                    title_txt = str(base_mon.get("judul") or "").strip()
                if not penguji_list and base_mon.get("penguji"):
                    penguji_list = [x.strip() for x in str(base_mon.get("penguji")).split("/") if x.strip()]

        names = [str(x or "").strip() for x in (penguji_list or []) if str(x or "").strip()]
        if not names:
            return dict(nim=nim_std, scores={})

        key_to_idx = {k: i for i, k in enumerate(self.engine.keys)}
        rel_scores = {}
        if norm(title_txt):
            feats = self.engine.features(title_txt + " " + abs_txt)
            rel_scores = self.engine.rank(feats, group=None)
        loads = self.live_loads()
        cap = int(UNIFORM_CAPACITY.get("Penguji", 8))

        out_scores = {}
        for nm in names:
            dk = self.dosen_key(nm)
            idx = key_to_idx.get(dk) if dk else None
            if idx is None or not rel_scores:
                out_scores[nm] = dict(skor_persen=None, relevansi_persen=None, beban_penguji=None)
                continue
            rel = float(rel_scores.get(idx, 0.0))
            used = int(loads.get(dk, {}).get("Penguji", 0))
            left = max(0, cap - used)
            score = 0.75 * rel + 0.25 * (left / cap if cap else 0.0)
            out_scores[nm] = dict(
                skor_persen=round(min(100.0, max(0.0, score * 100.0)), 1),
                relevansi_persen=round(min(100.0, max(0.0, rel * 100.0)), 1),
                beban_penguji=used,
                kapasitas=cap,
            )
        return dict(nim=nim_std, scores=out_scores)

    def _distinct_mk_count(self, dosen_key):
        """Hitung jumlah mata kuliah unik pada jadwal mengajar dosen (teaching_busy)."""
        dmap = (self.d.get("teaching_busy") or {}).get(dosen_key) or {}
        seen = set()
        for slots in dmap.values():
            for raw_mk in slots.values():
                for part in str(raw_mk or "").split(" · "):
                    base = part.split(" (Kls ")[0].strip()
                    if base:
                        seen.add(base.casefold())
        return len(seen)

    def live_profiles(self, rows=None):
        """Hitung beban P1, P2, Ketua Penguji, Anggota Penguji 1 & 2, Lulus, TA, MK, dan status OVER secara real-time.

        - Sumber kebenaran tunggal: seluruh baris Monitoring TA live (data awal - terhapus + manual CRUD + pengajuan Ditetapkan).
        - Kuota seragam per semester untuk semua dosen (TI & Nonbase):
          * Pembimbing 1 (P1) = maks. 8
          * Pembimbing 2 (P2) = maks. 8
          * Ketua Penguji = maks. 8
          * Anggota Penguji (gabungan Anggota Penguji 1 + Anggota Penguji 2) = maks. 8
        - Mahasiswa yang ditandai Lulus / Wisuda otomatis mengurangi beban aktif (-1) serta menambah Lulus (+1).
        """
        mon_rows = rows if rows is not None else self.scoped_monitor("admin", "")
        act_p1 = Counter()
        act_p2 = Counter()
        act_ketua_u = Counter()
        act_ang1_u = Counter()
        act_ang2_u = Counter()
        act_ang_u = Counter()
        act_u = Counter()
        lulus_cnt = Counter()
        lulus_p1_cnt = Counter()
        lulus_p2_cnt = Counter()
        lulus_by_sem = defaultdict(Counter)
        lulus_p1_by_sem = defaultdict(Counter)
        lulus_p2_by_sem = defaultdict(Counter)
        ta_cnt = Counter()
        ta_riwayat_cnt = Counter()

        for r in mon_rows:
            is_lulus = r.get("tahap") == "Wisuda" or r.get("kategori") == "Lulus"
            is_do = r.get("tahap") == "DO"
            p1k = self.dosen_key(r.get("P1"))
            p2k = self.dosen_key(r.get("P2"))
            u_keys = self.extract_keys(r.get("penguji"))

            distinct_p = list(dict.fromkeys(k for k in (p1k, p2k) if k and k in self.profile_by_key))
            for pk in distinct_p:
                ta_riwayat_cnt[pk] += 1
                if not is_lulus and not is_do:
                    ta_cnt[pk] += 1

            if is_lulus:
                sem_lbl = str(r.get("semester_lulus") or "").strip()
                for pk in distinct_p:
                    lulus_cnt[pk] += 1
                    if sem_lbl:
                        lulus_by_sem[pk][sem_lbl] += 1
                if p1k and p1k in self.profile_by_key:
                    lulus_p1_cnt[p1k] += 1
                    if sem_lbl:
                        lulus_p1_by_sem[p1k][sem_lbl] += 1
                if p2k and p2k in self.profile_by_key:
                    lulus_p2_cnt[p2k] += 1
                    if sem_lbl:
                        lulus_p2_by_sem[p2k][sem_lbl] += 1
            else:
                if p1k in self.profile_by_key:
                    act_p1[p1k] += 1
                if p2k in self.profile_by_key:
                    act_p2[p2k] += 1
                for idx_u, uk in enumerate(u_keys):
                    if uk not in self.profile_by_key:
                        continue
                    act_u[uk] += 1
                    if idx_u == 0:
                        act_ketua_u[uk] += 1
                    elif idx_u == 1:
                        act_ang1_u[uk] += 1
                        act_ang_u[uk] += 1
                    else:
                        act_ang2_u[uk] += 1
                        act_ang_u[uk] += 1

        cap_p1 = UNIFORM_CAPACITY["P1"]
        cap_p2 = UNIFORM_CAPACITY["P2"]
        cap_ketua = UNIFORM_CAPACITY["Ketua_Penguji"]
        cap_ang = UNIFORM_CAPACITY["Anggota_Penguji"]
        cap_u = UNIFORM_CAPACITY["Penguji"]

        out = []
        for p in self.d["profiles"]:
            k = p["key"]
            row = dict(p)
            p1 = int(act_p1[k])
            p2 = int(act_p2[k])
            ketua_u = int(act_ketua_u[k])
            ang1_u = int(act_ang1_u[k])
            ang2_u = int(act_ang2_u[k])
            ang_u = int(act_ang_u[k])
            pu = int(act_u[k])
            total_bimb = p1 + p2
            sisa_p1 = max(0, cap_p1 - p1)
            sisa_p2 = max(0, cap_p2 - p2)
            over_p1 = max(0, p1 - cap_p1)
            over_p2 = max(0, p2 - cap_p2)
            sisa_ketua = max(0, cap_ketua - ketua_u)
            over_ketua = max(0, ketua_u - cap_ketua)
            sisa_ang = max(0, cap_ang - ang_u)
            over_ang = max(0, ang_u - cap_ang)
            lulus = int(lulus_cnt[k])
            lulus_p1 = int(lulus_p1_cnt[k])
            lulus_p2 = int(lulus_p2_cnt[k])
            ta_total = int(ta_cnt[k])
            ta_riwayat = int(ta_riwayat_cnt[k])
            mk_live = self._distinct_mk_count(k)
            base_p1 = int(p.get("P1") or 0)
            base_p2 = int(p.get("P2") or 0)
            base_u = int(p.get("Penguji") or 0)
            base_lulus = int(p.get("Lulus") or 0)
            row.update(
                MK=str(mk_live) if mk_live > 0 else str(p.get("MK") or "0"),
                TA=str(ta_total),
                TA_Riwayat=str(ta_riwayat),
                P1=p1,
                P2=p2,
                Total_Pembimbing=total_bimb,
                Ketua_Penguji=ketua_u,
                Anggota_Penguji_1=ang1_u,
                Anggota_Penguji_2=ang2_u,
                Anggota_Penguji=ang_u,
                Penguji=pu,
                Lulus=lulus,
                Lulus_P1=lulus_p1,
                Lulus_P2=lulus_p2,
                lulus_per_semester=dict(lulus_by_sem[k]),
                lulus_p1_per_semester=dict(lulus_p1_by_sem[k]),
                lulus_p2_per_semester=dict(lulus_p2_by_sem[k]),
                Kapasitas_Pembimbing=cap_p1 + cap_p2,
                Kapasitas_P1=cap_p1,
                Kapasitas_P2=cap_p2,
                Kapasitas_Ketua_Penguji=cap_ketua,
                Kapasitas_Anggota_Penguji=cap_ang,
                Kapasitas_Penguji=cap_u,
                sisa_pembimbing=sisa_p1 + sisa_p2,
                sisa_p1=sisa_p1,
                sisa_p2=sisa_p2,
                sisa_ketua_penguji=sisa_ketua,
                sisa_anggota_penguji=sisa_ang,
                sisa_penguji=sisa_ketua + sisa_ang,
                over_pembimbing=over_p1 + over_p2,
                over_p1=over_p1,
                over_p2=over_p2,
                over_ketua_penguji=over_ketua,
                over_anggota_penguji=over_ang,
                over_penguji=over_ketua + over_ang,
                is_over=(p1 > cap_p1) or (p2 > cap_p2) or (ketua_u > cap_ketua) or (ang_u > cap_ang),
                bisa_ketua_penguji=(k not in NON_KETUA_PENGUJI_KEYS),
                baru_p1=max(0, p1 - base_p1),
                baru_p2=max(0, p2 - base_p2),
                baru_penguji=max(0, pu - base_u),
                lulus_baru=lulus - base_lulus,
            )
            out.append(row)
        return out

    def live_summary(self, rows=None):
        """Hitung kuartil Q75 dan Rekap Pembimbing per Dosen secara real-time dari Monitoring TA live."""
        mon_rows = rows if rows is not None else self.scoped_monitor("admin", "")
        titled_map = self._titled_dosen_map()
        measured_days = []
        active_by_adv = defaultdict(set)
        by_adv = defaultdict(dict)
        overdue_by_adv = defaultdict(dict)
        disp_name = dict(titled_map)
        is_homebase = {}

        for p in self.d.get("profiles", []):
            disp_name[p["key"]] = p["Dosen"]
            is_homebase[p["key"]] = bool(p.get("Homebase"))
        for s in self.d.get("summary", []):
            sk = self.dosen_key(s.get("Dosen")) or norm(s.get("Dosen") or "")
            if sk:
                disp_name.setdefault(sk, s.get("Dosen") or sk)
                is_homebase.setdefault(sk, str(s.get("Status") or "").strip() == "Homebase TI")

        for r in mon_rows:
            if r.get("tahap") in ("Wisuda", "DO") or r.get("kategori") == "Lulus":
                continue
            hari_n = r.get("hari_n")
            if hari_n is not None:
                measured_days.append(hari_n)
            lewat = bool(r.get("lewat_batas") or r.get("kategori") == "Melewati Batas")
            tone = r.get("lewat_batas_tone") or ("warning" if (lewat and r.get("tahap") == "Belum Proposal") else ("danger" if lewat else ""))
            nim_k = norm_nim(r.get("nim")) or norm(r.get("nama") or "")
            for col, peran_lbl in (("P1", "Pembimbing 1"), ("P2", "Pembimbing 2")):
                raw_nm = self._format_dosen_name(r.get(col), titled_map)
                if not raw_nm:
                    continue
                dk = self.dosen_key(raw_nm) or norm(raw_nm)
                if not dk:
                    continue
                disp_name.setdefault(dk, raw_nm)
                active_by_adv[dk].add(nim_k)
                if hari_n is not None:
                    by_adv[dk][nim_k] = (hari_n, lewat, tone)
                if lewat:
                    overdue_by_adv[dk][nim_k] = dict(
                        nim=r.get("nim") or "",
                        nama=r.get("nama") or "",
                        angkatan=str(r.get("angkatan") or ""),
                        tahap=r.get("tahap") or "",
                        hari_n=hari_n,
                        batas_hari=r.get("batas_hari"),
                        lewat_batas_tone=tone,
                        peran=peran_lbl,
                        judul=r.get("judul") or "",
                        hp=r.get("hp") or "",
                    )

        if measured_days:
            s_days = sorted(measured_days)
            pos = 0.75 * (len(s_days) - 1)
            lo_i = int(math.floor(pos))
            hi_i = int(math.ceil(pos))
            q75 = round(s_days[lo_i] + (s_days[hi_i] - s_days[lo_i]) * (pos - lo_i), 1)
        else:
            q75 = float(self.d.get("monitor_q75") or 0.0)

        z = 1.959963984540054
        summary = []
        for dk in active_by_adv:
            stu_map = by_adv.get(dk, {})
            items = list(stu_map.values())
            n = len(items)
            overdue_list = sorted(
                overdue_by_adv[dk].values(),
                key=lambda x: (-(x["hari_n"] or 0), x["nama"].casefold()),
            )
            lewat_n = len(overdue_list)
            lewat_orange_n = sum(1 for m in overdue_list if m.get("lewat_batas_tone") == "warning")
            lewat_red_n = lewat_n - lewat_orange_n
            above_q75 = sum(1 for h, _, _ in items if h > q75)
            terlama = max((h for h, _, _ in items), default=None)
            pct = round((above_q75 / n) * 100.0, 1) if n else 0.0
            if n > 0:
                pr = above_q75 / n
                denom = 1.0 + (z * z) / n
                center = (pr + (z * z) / (2.0 * n)) / denom
                half = (z * math.sqrt((pr * (1.0 - pr) + (z * z) / (4.0 * n)) / n)) / denom
                lo95 = round(max(0.0, (center - half) * 100.0), 1)
                hi95 = round(min(100.0, (center + half) * 100.0), 1)
            else:
                lo95, hi95 = 0.0, 0.0
            summary.append(
                dict(
                    Dosen=disp_name.get(dk, dk),
                    Status="Homebase TI" if is_homebase.get(dk, False) else "Nonbase",
                    aktif_bimbingan=len(active_by_adv[dk]),
                    terukur=str(n),
                    melewati_batas=str(lewat_n),
                    melewati_batas_orange=str(lewat_orange_n),
                    melewati_batas_red=str(lewat_red_n),
                    melewati_batas_students=overdue_list,
                    di_atas_Q75=str(above_q75),
                    terlama=f"{float(terlama):.1f}" if terlama is not None else "",
                    persen_Q75=f"{pct:.1f}",
                    lo95=f"{lo95:.1f}",
                    hi95=f"{hi95:.1f}",
                    sampel_kecil="True" if n < 5 else "False",
                )
            )
        summary.sort(
            key=lambda s: (
                -int(s["melewati_batas"]),
                -int(s["terukur"]),
                -(float(s["terlama"]) if s["terlama"] else -1.0),
                s["Dosen"].casefold(),
            )
        )
        return q75, summary

    def live_loads(self):
        return {
            p["key"]: {
                "P1": p["P1"],
                "P2": p["P2"],
                "Ketua_Penguji": p["Ketua_Penguji"],
                "Anggota_Penguji": p["Anggota_Penguji"],
                "Penguji": p["Penguji"],
            }
            for p in self.live_profiles()
        }

    def set_tahap(self, nim, tahap, actor):
        allowed = MANUAL_TAHAP
        if tahap not in allowed:
            raise ValueError(f"Tahap harus salah satu dari: {', '.join(allowed)}.")
        nim_std = norm_nim(nim)
        hidden = self.hidden_monitor_nims()
        manual = self.manual_row(nim_std)
        row = manual if manual else (None if nim_std in hidden else self.monitor_by_nim.get(nim_std))
        if not row:
            sub = next((s for s in self.list_pengajuan("admin", "") if norm_nim(s.get("nim")) == nim_std and s.get("status") == "Ditetapkan"), None)
            if not sub:
                raise ValueError("Data mahasiswa pada Monitoring TA tidak ditemukan.")
            row = {"nama": sub.get("nama") or nim_std, "P1": sub.get("p1_nama") or "", "P2": sub.get("p2_nama") or ""}
        if row.get("tahap") == "DO":
            raise ValueError("Tahap mahasiswa berstatus DO tidak dapat diubah di Monitoring TA.")
        if tahap == "Wisuda":
            if row.get("tahap") != "Wisuda":
                self._validate_can_finish(nim_std)
        elif tahap == "Skripsi":
            self._validate_proposal_to_skripsi(nim_std)
        ts = now_iso()
        affected = []
        with connect() as c:
            ensure_pengajuan_table(c)
            if tahap == "Wisuda":
                c.execute("DELETE FROM topik1_tahap_override WHERE nim=?", (nim_std,))
                if manual:
                    c.execute("UPDATE topik1_mahasiswa_ta SET tahap='Wisuda', updated_at=? WHERE nim=?", (ts, nim_std))
                if row.get("tahap") != "Wisuda":
                    c.execute(
                        "INSERT INTO topik1_kelulusan (nim, status_lulus, oleh, updated_at) VALUES (?,?,?,?) "
                        "ON CONFLICT(nim) DO UPDATE SET status_lulus=excluded.status_lulus, oleh=excluded.oleh, updated_at=excluded.updated_at",
                        (nim_std, "Lulus", actor, ts),
                    )
                sub_row = c.execute(
                    "SELECT * FROM topik1_pengajuan WHERE UPPER(TRIM(nim))=? AND status='Ditetapkan' ORDER BY id DESC LIMIT 1",
                    (nim_std,),
                ).fetchone()
                if sub_row:
                    c.execute("UPDATE topik1_pengajuan SET updated_at=? WHERE id=?", (ts, sub_row["id"]))
                    c.execute(
                        """INSERT INTO topik1_riwayat
                        (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                        VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                        (
                            sub_row["id"],
                            "Lulus / Wisuda",
                            sub_row["p1_nama"] or "",
                            sub_row["p2_nama"] or "",
                            sub_row["penguji_nama"] or "",
                            sub_row["p1_nama"] or "",
                            sub_row["p2_nama"] or "",
                            sub_row["penguji_nama"] or "",
                            "Seluruh tahapan Tugas Akhir selesai dan disahkan Lulus / Wisuda.",
                            actor,
                            ts,
                        ),
                    )
                p1k = self.dosen_key(row.get("P1"))
                p2k = self.dosen_key(row.get("P2"))
                if p1k and p1k in self.profile_by_key:
                    affected.append(f"Pembimbing 1 ({self.profile_by_key[p1k]['Dosen']})")
                if p2k and p2k in self.profile_by_key:
                    affected.append(f"Pembimbing 2 ({self.profile_by_key[p2k]['Dosen']})")
            elif manual:
                c.execute("DELETE FROM topik1_kelulusan WHERE nim=?", (nim_std,))
                c.execute(
                    "UPDATE topik1_mahasiswa_ta SET tahap=?, updated_at=?, "
                    "tgl_mulai=CASE WHEN tgl_mulai='' AND ?!='' THEN ? ELSE tgl_mulai END WHERE nim=?",
                    (tahap, ts, tahap, date.today().isoformat(), nim_std),
                )
            else:
                c.execute("DELETE FROM topik1_kelulusan WHERE nim=?", (nim_std,))
                c.execute(
                    "INSERT INTO topik1_tahap_override(nim, tahap, updated_by, updated_at) VALUES(?,?,?,?) "
                    "ON CONFLICT(nim) DO UPDATE SET tahap=excluded.tahap, updated_by=excluded.updated_by, updated_at=excluded.updated_at",
                    (nim_std, tahap, actor, ts),
                )
        return dict(nim=nim_std, nama=row["nama"], tahap=tahap, affected=affected, updated_at=ts)

    def _grad_year_map(self):
        """Peta NIM standar -> tahun lulus (4 digit) dari Dataset_TA_Gabungan FIX.csv."""
        cached = getattr(self, "_grad_year_cache", None)
        if cached is not None:
            return cached
        mapping = {}
        csv_path = ROOT / "data" / "riset" / "Dataset" / "Dataset_TA_Gabungan FIX.csv"
        if csv_path.is_file():
            try:
                with csv_path.open(encoding="utf-8-sig", newline="") as fh:
                    for r in csv.DictReader(fh, delimiter=";"):
                        nim_k = norm_nim(r.get("NIM"))
                        if not nim_k:
                            continue
                        for col in ("TANGGAL SKRIPSI", "TANGGAL UJIAN"):
                            m = re.search(r"(20\d{2})", str(r.get(col) or ""))
                            if m:
                                mapping[nim_k] = m.group(1)
                                break
            except Exception:
                pass
        self._grad_year_cache = mapping
        return mapping

    def student_view(self, row, grad=None, stage_overrides=None):
        out = dict(row)
        nim_std = norm_nim(row.get("nim"))
        overridden = False
        if out.get("tahap") == "Tugas Akhir":
            if out.get("hari") in ("", None) and not str(out.get("tgl_ujian") or "").strip():
                out["tahap"] = "Belum Proposal"
                out["kategori"] = "Belum proposal"
            else:
                out["tahap"] = "Skripsi"
        if stage_overrides and nim_std in stage_overrides and out.get("tahap") != "DO":
            ov = stage_overrides[nim_std]
            ov_tahap = ov["tahap"] if isinstance(ov, dict) else ov
            ov_ts = ov.get("updated_at", "") if isinstance(ov, dict) else ""
            out["tahap"] = ov_tahap
            overridden = True
            if out.get("hari") in ("", None) and ov_ts:
                try:
                    out["hari"] = max(0, (datetime.now() - datetime.fromisoformat(str(ov_ts)[:19])).days)
                except ValueError:
                    out["hari"] = 0
        ginfo = (grad or {}).get(nim_std)
        if ginfo and out.get("tahap") not in ("Wisuda", "DO"):
            out["tahap"] = "Wisuda"
            out["kategori"] = "Lulus"
            out["lulus_manual"] = not ginfo.get("source_only", False)
            out["lulus_at"] = ginfo.get("updated_at") or ""
        else:
            out["lulus_manual"] = False
            out["lulus_at"] = (ginfo.get("updated_at") or "") if ginfo else ""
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
        out["lewat_batas_tone"] = (
            "warning"
            if (out["lewat_batas"] and tahap == "Belum Proposal")
            else ("danger" if out["lewat_batas"] else "")
        )
        if tahap == "Wisuda" or out.get("kategori") == "Lulus":
            out["kategori"] = "Lulus"
        elif tahap == "DO":
            out["kategori"] = "DO"
        elif out["lewat_batas"]:
            out["kategori"] = "Melewati Batas"
        elif tahap == "Belum Proposal":
            out["kategori"] = "Dalam batas" if hari_n is not None else "Belum proposal"
        elif hari_n is not None:
            out["kategori"] = "Dalam batas"
        else:
            out["kategori"] = "Belum ada tanggal ujian"
        tahun_lulus = ""
        semester_lulus = ""
        if out.get("kategori") == "Lulus" or out.get("tahap") == "Wisuda":
            lulus_dt_src = str(out.get("lulus_at") or "").strip() or str(out.get("tgl_ujian") or "").strip()
            semester_lulus = semester_from_date(lulus_dt_src)
            m_ts = re.search(r"(20\d{2})", str(out.get("lulus_at") or ""))
            if m_ts:
                tahun_lulus = m_ts.group(1)
            else:
                m_row = re.search(r"(20\d{2})", str(out.get("tahun_lulus") or out.get("tgl_ujian") or ""))
                tahun_lulus = m_row.group(1) if m_row else self._grad_year_map().get(nim_std, "")
            if not semester_lulus and tahun_lulus:
                semester_lulus = f"Tahun {tahun_lulus}"
        out["tahun_lulus"] = tahun_lulus
        out["semester_lulus"] = semester_lulus
        u_parts = [x.strip() for x in str(out.get("penguji") or "").split("/") if x.strip()]
        if len(u_parts) > 1 and self.dosen_key(u_parts[0]) in NON_KETUA_PENGUJI_KEYS:
            elig_idx = next((i for i, nm in enumerate(u_parts) if self.dosen_key(nm) not in NON_KETUA_PENGUJI_KEYS), None)
            if elig_idx is not None:
                u_parts.insert(0, u_parts.pop(elig_idx))
                out["penguji"] = " / ".join(u_parts)
        out["ketua_penguji"] = u_parts[0] if u_parts else ""
        out["anggota_penguji"] = u_parts[1:] if len(u_parts) > 1 else []
        has_portal = bool(out.get("has_portal_pengajuan"))
        out["has_portal_pengajuan"] = has_portal
        if not has_portal:
            out["bisa_tandai_lulus"] = out.get("tahap") not in ("Wisuda", "DO", "Belum Proposal") and out.get("kategori") != "Lulus"
            out["alasan_belum_lulus"] = (
                "Mahasiswa masih tahap Belum Proposal." if out.get("tahap") == "Belum Proposal" else ""
            )
        return out

    def scoped_monitor(self, role, ref):
        """Baris monitoring sesuai role. Admin: semua, dosen: PA/P1/P2, mahasiswa: diri sendiri."""
        with connect() as c:
            ensure_pengajuan_table(c)
            shared = {norm_nim(r["nim"]): dict(r) for r in c.execute("SELECT nim,cohort,advisor,data FROM students")}
            stage_overrides = {
                norm_nim(r["nim"]): {"tahap": r["tahap"], "updated_at": r["updated_at"]}
                for r in c.execute("SELECT nim,tahap,updated_at FROM topik1_tahap_override").fetchall()
            }
            penguji_overrides = {
                norm_nim(r["nim"]): str(r["penguji"] or "").strip()
                for r in c.execute("SELECT nim,penguji FROM topik1_penguji_override").fetchall()
            }
            hidden = {norm_nim(r["nim"]) for r in c.execute("SELECT nim FROM topik1_monitor_hidden").fetchall()}
            fallback_phones, _ = student_phone_map(c, include_monitor_json=False)
        titled_map = self._titled_dosen_map()
        rows = []
        row_by_nim = {}
        for mrow in self.manual_monitor_rows():
            if mrow.get("pa"):
                mrow["pa"] = self._format_dosen_name(mrow["pa"], titled_map)
            nim_k = norm_nim(mrow["nim"])
            base_orig = self.monitor_by_nim.get(nim_k)
            if base_orig:
                for k_keep in ("penguji", "tahun_lulus", "tgl_ujian", "judul"):
                    if base_orig.get(k_keep) and not mrow.get(k_keep):
                        mrow[k_keep] = base_orig[k_keep]
                if not mrow.get("hp") and base_orig.get("hp"):
                    mrow["hp"] = base_orig["hp"]
            if not mrow.get("hp") and fallback_phones.get(nim_k):
                mrow["hp"] = fallback_phones[nim_k]
            row_by_nim[nim_k] = mrow
            rows.append(mrow)
        for original in self.d["monitor"]:
            r = dict(original)
            nim_std = norm_nim(r["nim"])
            if nim_std in hidden or nim_std in row_by_nim:
                continue
            ident = shared.get(nim_std)
            if ident:
                raw = json.loads(ident["data"])
                pa_raw = ident["advisor"] or r.get("pa") or ""
                r.update(
                    nama=raw["nama_mahasiswa"],
                    angkatan=str(ident["cohort"]),
                    pa=self._format_dosen_name(pa_raw, titled_map),
                )
            elif r.get("pa"):
                r["pa"] = self._format_dosen_name(r["pa"], titled_map)
            if not str(r.get("hp") or "").strip() and fallback_phones.get(nim_std):
                r["hp"] = fallback_phones[nim_std]
            row_by_nim[nim_std] = r
            rows.append(r)
        for s in self.list_pengajuan("admin", ""):
            if s.get("status") != "Ditetapkan":
                continue
            nim_std = norm_nim(s.get("nim"))
            if not nim_std:
                continue
            if nim_std in row_by_nim:
                existing = row_by_nim[nim_std]
                if existing.get("tahap") not in ("Wisuda", "DO"):
                    is_edited = bool(existing.get("manual"))
                    if s.get("p1_nama") and (not is_edited or not existing.get("P1")):
                        existing["P1"] = s["p1_nama"]
                    if s.get("p2_nama") and (not is_edited or not existing.get("P2")):
                        existing["P2"] = s["p2_nama"]
                    if s.get("penguji_nama"):
                        existing["penguji"] = s["penguji_nama"]
                    if s.get("judul"):
                        existing["judul"] = s["judul"]
                    existing["pengajuan_id"] = s.get("id")
                    existing["pengajuan_status"] = s.get("status") or ""
                    existing["pengajuan_updated_at"] = s.get("updated_at") or ""
                    existing["has_portal_pengajuan"] = True
                    existing["tahap_pengajuan"] = s.get("tahap_pengajuan") or ""
                    existing["berkas_yudisium_count"] = s.get("berkas_yudisium_count", 0)
                    existing["berkas_yudisium_total"] = s.get("berkas_yudisium_total", 5)
                    existing["ujian_skripsi_selesai"] = bool(s.get("ujian_skripsi_selesai"))
                    existing["bisa_tandai_lulus"] = bool(s.get("bisa_tandai_lulus"))
                    existing["alasan_belum_lulus"] = s.get("alasan_belum_lulus") or ""
                    if not is_edited:
                        tp = s.get("tahap_pengajuan")
                        tahap_sub = (
                            "Skripsi"
                            if tp in ("Ujian Skripsi", "Yudisium / Kelulusan")
                            else (
                                "Sidang Komisi"
                                if tp == "Sidang Komisi"
                                else ("Proposal" if tp == "Pengajuan Proposal" else "Belum Proposal")
                            )
                        )
                        if tahap_sub in ("Proposal", "Sidang Komisi", "Skripsi") or existing.get("tahap") == "Belum Proposal":
                            existing["tahap"] = tahap_sub
                            if existing.get("hari") in ("", None):
                                try:
                                    ts_ref = str(s.get("updated_at") or s.get("created_at") or "")[:19]
                                    hari_val = max(0, (datetime.now() - datetime.fromisoformat(ts_ref)).days) if ts_ref else 0
                                except Exception:
                                    hari_val = 0
                                existing["hari"] = hari_val
                            batas_sub = BATAS_HARI.get(tahap_sub, 180)
                            try:
                                h_num = int(float(existing.get("hari")))
                            except (TypeError, ValueError):
                                h_num = 0
                            existing["kategori"] = "Melewati Batas" if h_num > batas_sub else "Dalam batas"
                continue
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
            tp = s.get("tahap_pengajuan")
            tahap_sub = (
                "Skripsi"
                if tp in ("Ujian Skripsi", "Yudisium / Kelulusan")
                else (
                    "Sidang Komisi"
                    if tp == "Sidang Komisi"
                    else ("Proposal" if tp == "Pengajuan Proposal" else "Belum Proposal")
                )
            )
            batas_sub = BATAS_HARI.get(tahap_sub, 180)
            kat_val = "DO" if st_mhs == "do" else ("Melewati Batas" if hari_val > batas_sub else "Dalam batas")
            new_row = dict(
                nim=nim_std,
                nama=raw.get("nama_mahasiswa") or s.get("nama") or nim_std,
                hp=raw.get("no_hp") or fallback_phones.get(nim_std) or "",
                angkatan=str(ident["cohort"]) if ident else str(s.get("angkatan") or ""),
                pa=self._format_dosen_name((ident["advisor"] or "") if ident else "", titled_map),
                judul=s.get("judul") or "",
                tahap="DO" if st_mhs == "do" else tahap_sub,
                hari=hari_val,
                kategori=kat_val,
                P1=s.get("p1_nama") or "",
                P2=s.get("p2_nama") or "",
                penguji=s.get("penguji_nama") or "",
                pengajuan_id=s.get("id"),
                pengajuan_status=s.get("status") or "",
                pengajuan_updated_at=s.get("updated_at") or "",
                has_portal_pengajuan=True,
                tahap_pengajuan=tp or "",
                berkas_yudisium_count=s.get("berkas_yudisium_count", 0),
                berkas_yudisium_total=s.get("berkas_yudisium_total", 5),
                ujian_skripsi_selesai=bool(s.get("ujian_skripsi_selesai")),
                bisa_tandai_lulus=bool(s.get("bisa_tandai_lulus")),
                alasan_belum_lulus=s.get("alasan_belum_lulus") or "",
            )
            row_by_nim[nim_std] = new_row
            rows.append(new_row)
        if penguji_overrides:
            for r in rows:
                nk = norm_nim(r.get("nim"))
                if nk in penguji_overrides:
                    r["penguji"] = penguji_overrides[nk]
        for r in rows:
            if r.get("P1"):
                r["P1"] = self._format_dosen_name(r["P1"], titled_map)
            if r.get("P2"):
                r["P2"] = self._format_dosen_name(r["P2"], titled_map)
            if r.get("pa"):
                r["pa"] = self._format_dosen_name(r["pa"], titled_map)
            if r.get("penguji"):
                r["penguji"] = self._format_penguji_str(r["penguji"], titled_map)

        def _monitor_sort_key(v):
            is_done = v.get("tahap") in ("Wisuda", "DO") or v.get("kategori") == "Lulus"
            if is_done:
                yr = int(v["tahun_lulus"]) if str(v.get("tahun_lulus") or "").isdigit() else 0
                return (2, -yr, str(v.get("nim") or ""))
            h = v.get("hari_n")
            if h is not None:
                return (0, -int(h), str(v.get("nama") or "").casefold(), str(v.get("nim") or ""))
            return (1, str(v.get("angkatan") or ""), str(v.get("nim") or ""))

        grad = self.graduated_map()
        if role == "admin":
            views = [self.student_view(r, grad, stage_overrides) | {"peran": []} for r in rows]
            views.sort(key=_monitor_sort_key)
            return views
        if role == "mahasiswa":
            r = next((x for x in rows if norm_nim(x["nim"]) == norm_nim(ref)), None)
            return [self.student_view(r, grad, stage_overrides) | {"peran": []}] if r else []
        key, t = self.dosen_key(ref), tokens(ref)
        out = []
        for r in rows:
            peran = self.monitor_roles(r, key, t)
            if peran:
                out.append(self.student_view(r, grad, stage_overrides) | {"peran": peran})
        out.sort(key=_monitor_sort_key)
        return out

    def stats(self, rows):
        c = Counter(r["tahap"] for r in rows)
        k = Counter(r["kategori"] for r in rows)
        lulus_years = Counter(
            str(r.get("tahun_lulus") or "")
            for r in rows
            if (r.get("kategori") == "Lulus" or r.get("tahap") == "Wisuda") and r.get("tahun_lulus")
        )
        return dict(
            total=len(rows),
            aktif=sum(1 for r in rows if r["tahap"] in ("Belum Proposal", "Proposal", "Sidang Komisi", "Skripsi")),
            belum_proposal=k.get("Belum proposal", 0),
            wisuda=c.get("Wisuda", 0),
            lulus=k.get("Lulus", 0),
            lulus_per_tahun=dict(sorted(lulus_years.items(), reverse=True)),
            dalam_batas=k.get("Dalam batas", 0),
            belum_tgl=k.get("Belum ada tanggal ujian", 0),
            periksa=sum(
                1
                for r in rows
                if r.get("kategori") == "Melewati Batas" or str(r.get("kategori", "")).startswith("Periksa")
            ),
            lewat_batas=sum(1 for r in rows if r["lewat_batas"]),
            lewat_batas_orange=sum(1 for r in rows if r["lewat_batas"] and r.get("lewat_batas_tone") == "warning"),
            lewat_batas_red=sum(1 for r in rows if r["lewat_batas"] and r.get("lewat_batas_tone") != "warning"),
            per_tahap=dict(c),
            per_angkatan=dict(sorted(Counter(r["angkatan"] for r in rows).items())),
            per_kategori=dict(k),
        )

    def beban(self, role, ref):
        mon_rows = self.scoped_monitor("admin", "")
        _, live_sum = self.live_summary(rows=mon_rows)
        sum_by_name = {norm(s["Dosen"]): s for s in live_sum if int(s.get("terukur") or 0) > 0}
        measured_by_key = defaultdict(list)
        ta_students_by_key = defaultdict(list)
        for r in mon_rows:
            is_lulus = r.get("tahap") == "Wisuda" or r.get("kategori") == "Lulus"
            if is_lulus or r.get("tahap") == "DO":
                continue
            p1k = self.dosen_key(r.get("P1"))
            p2k = self.dosen_key(r.get("P2"))
            distinct_p = list(dict.fromkeys(k for k in (p1k, p2k) if k and k in self.profile_by_key))
            for pk in distinct_p:
                if pk == p1k and pk == p2k:
                    peran_ta = "Pembimbing 1 & 2"
                elif pk == p1k:
                    peran_ta = "Pembimbing 1"
                else:
                    peran_ta = "Pembimbing 2"
                ta_students_by_key[pk].append(
                    dict(
                        nim=r.get("nim") or "",
                        nama=r.get("nama") or "",
                        angkatan=str(r.get("angkatan") or ""),
                        tahap=r.get("tahap") or "",
                        peran=peran_ta,
                        is_lulus=False,
                    )
                )

            hari_n = r.get("hari_n")
            if hari_n is None:
                continue
            lewat = bool(r.get("lewat_batas") or r.get("kategori") == "Melewati Batas")
            seen_dk = set()
            for col, peran_lbl in (("P1", "Pembimbing 1"), ("P2", "Pembimbing 2")):
                raw_nm = " ".join(str(r.get(col) or "").split())
                if not raw_nm:
                    continue
                dk = self.dosen_key(raw_nm) or norm(raw_nm)
                if not dk or dk in seen_dk:
                    continue
                seen_dk.add(dk)
                measured_by_key[dk].append(
                    dict(
                        nim=r.get("nim") or "",
                        nama=r.get("nama") or "",
                        angkatan=str(r.get("angkatan") or ""),
                        tahap=r.get("tahap") or "",
                        hari_n=hari_n,
                        batas_hari=r.get("batas_hari"),
                        kategori=r.get("kategori") or "",
                        lewat_batas=lewat,
                        lewat_batas_tone=r.get("lewat_batas_tone") or "",
                        peran=peran_lbl,
                        judul=r.get("judul") or "",
                        hp=r.get("hp") or "",
                    )
                )
        for dk in measured_by_key:
            measured_by_key[dk].sort(key=lambda x: (0 if x["lewat_batas"] else 1, -(x["hari_n"] or 0), x["nama"].casefold()))
        for dk in ta_students_by_key:
            ta_students_by_key[dk].sort(
                key=lambda x: (
                    1 if x["is_lulus"] else 0,
                    -(int(x["angkatan"]) if x["angkatan"].isdigit() else 0),
                    x["nama"].casefold(),
                )
            )

        sem_totals = Counter()
        for r in mon_rows:
            if (r.get("tahap") == "Wisuda" or r.get("kategori") == "Lulus") and r.get("semester_lulus"):
                sem_totals[r["semester_lulus"]] += 1
        cur_sem = current_semester_label()
        if cur_sem and cur_sem not in sem_totals:
            sem_totals[cur_sem] = 0
        ordered_sems = sorted(sem_totals.keys(), key=semester_sort_key, reverse=True)
        semester_options = [
            dict(value=s, label=s, total=int(sem_totals[s])) for s in ordered_sems
        ]
        default_semester = cur_sem if cur_sem in sem_totals else (ordered_sems[0] if ordered_sems else "")
        profiles = []
        mine = self.dosen_key(ref) if role == "dosen" else None
        for p in self.live_profiles(rows=mon_rows):
            if role == "dosen" and p["key"] != mine:
                continue
            row = dict(p)
            row["monitoring"] = sum_by_name.get(norm(p["Dosen"]))
            row["monitoring_students"] = measured_by_key.get(p["key"], [])
            row["ta_students"] = ta_students_by_key.get(p["key"], [])
            row["saya"] = p["key"] == mine
            profiles.append(row)
        allowed_keys = [p["key"] for p in sorted(self.d["profiles"], key=lambda x: x["Dosen"].casefold())]
        raw_busy = self.d["teaching_busy"]
        busy = {k: raw_busy[k] for k in allowed_keys if k in raw_busy}
        if role == "dosen":
            busy = {k: v for k, v in busy.items() if k == mine}
        return dict(
            profiles=profiles,
            mine=mine,
            capacity=dict(UNIFORM_CAPACITY),
            teaching_busy=busy,
            semester_options=semester_options,
            default_semester=default_semester,
        )

    def dosen_ta(self, ref):
        """Rekap jumlah dan daftar TA dosen 100% sinkron dengan Monitoring TA & Profil Beban Dosen."""
        key, t = self.dosen_key(ref), tokens(ref)
        mon_rows = self.scoped_monitor("admin", "")
        live = {p["key"]: p for p in self.live_profiles(rows=mon_rows)}
        profile = live.get(key) if key else None
        grad = self.graduated_map()
        all_subs = self.list_pengajuan("admin", ref)

        sub_by_nim = {}
        my_pengajuan = []
        new_p1 = new_p2 = new_penguji = 0
        for item in all_subs:
            if item.get("status") != "Ditetapkan":
                continue
            nim_s = norm_nim(item.get("nim"))
            if nim_s in grad:
                continue
            sub_by_nim[nim_s] = item
            is_p1 = bool(key and item.get("p1_key") == key) or self.is_person(item.get("p1_nama"), key, t)
            is_p2 = bool(key and item.get("p2_key") == key) or self.is_person(item.get("p2_nama"), key, t)
            u_keys_it = item.get("penguji_keys_list") or []
            u_list_it = item.get("penguji_list") or []
            is_ketua_u = bool(key and u_keys_it and u_keys_it[0] == key) or (
                bool(u_list_it) and self.is_person(u_list_it[0], key, t)
            )
            is_ang_u = bool(key and key in u_keys_it[1:]) or any(
                self.is_person(nm, key, t) for nm in u_list_it[1:]
            )
            is_u = is_ketua_u or is_ang_u or self.is_person(item.get("penguji_nama"), key, t)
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
                peran_sub.append("Ketua Penguji" if is_ketua_u else "Anggota Penguji")
                new_penguji += 1
            my_pengajuan.append(item | {"peran_saya": peran_sub})

        items = []
        for r in mon_rows:
            is_p1 = self.is_person(r.get("P1"), key, t)
            is_p2 = self.is_person(r.get("P2"), key, t)
            u_parts_r = [x.strip() for x in str(r.get("penguji") or "").split("/") if x.strip()]
            is_ketua_r = bool(u_parts_r) and self.is_person(u_parts_r[0], key, t)
            is_ang_r = any(self.is_person(nm, key, t) for nm in u_parts_r[1:])
            is_u = is_ketua_r or is_ang_r or self.is_person(r.get("penguji"), key, t)
            if not (is_p1 or is_p2 or is_u):
                continue
            nim_k = norm_nim(r.get("nim"))
            sub = sub_by_nim.get(nim_k)
            peran = []
            if is_p1:
                peran.append("Pembimbing 1")
            if is_p2:
                peran.append("Pembimbing 2")
            if is_u:
                peran.append("Ketua Penguji" if is_ketua_r else "Anggota Penguji")
            sumber = []
            if sub:
                sumber.append("Pengajuan Baru")
            elif r.get("manual"):
                sumber.append("Input Manual")
            else:
                sumber.append("Data Prodi")
            items.append(
                dict(
                    id=nim_k or norm(r.get("nama") or ""),
                    nim=r.get("nim") or "",
                    nama=r.get("nama") or "",
                    hp=r.get("hp") or "",
                    angkatan=str(r.get("angkatan") or ""),
                    peran=peran,
                    tahap=r.get("tahap") or "",
                    kategori=r.get("kategori") or "",
                    hari_n=r.get("hari_n"),
                    batas_hari=r.get("batas_hari"),
                    lewat_batas=bool(r.get("lewat_batas")),
                    lewat_batas_tone=r.get("lewat_batas_tone") or "",
                    judul=(sub.get("judul") if sub else "") or r.get("judul") or "",
                    p1=r.get("P1") or "",
                    p2=r.get("P2") or "",
                    penguji=r.get("penguji") or "",
                    sumber=sumber,
                    status_pengajuan=(sub.get("status") if sub else "") or r.get("pengajuan_status") or "",
                    updated_at=(sub.get("updated_at") if sub else "") or r.get("pengajuan_updated_at") or "",
                )
            )

        items.sort(
            key=lambda x: (
                0 if "Pengajuan Baru" in x["sumber"] else 1,
                0 if x["tahap"] != "Wisuda" else 1,
                x["nama"].casefold(),
            )
        )

        aktif_items = [x for x in items if x["tahap"] != "Wisuda"]
        p1_list = [x for x in items if "Pembimbing 1" in x["peran"]]
        p2_list = [x for x in items if "Pembimbing 2" in x["peran"]]
        penguji_list = [x for x in items if "Ketua Penguji" in x["peran"] or "Anggota Penguji" in x["peran"] or "Penguji" in x["peran"]]

        p1_aktif = profile["P1"] if profile else sum(1 for x in p1_list if x["tahap"] != "Wisuda")
        p2_aktif = profile["P2"] if profile else sum(1 for x in p2_list if x["tahap"] != "Wisuda")
        ketua_aktif = profile["Ketua_Penguji"] if profile else sum(1 for x in items if x["tahap"] != "Wisuda" and "Ketua Penguji" in x["peran"])
        ang1_aktif = profile["Anggota_Penguji_1"] if profile else 0
        ang2_aktif = profile["Anggota_Penguji_2"] if profile else 0
        ang_aktif = profile["Anggota_Penguji"] if profile else sum(1 for x in items if x["tahap"] != "Wisuda" and "Anggota Penguji" in x["peran"])
        u_aktif = profile["Penguji"] if profile else sum(1 for x in penguji_list if x["tahap"] != "Wisuda")
        cap_p1 = UNIFORM_CAPACITY["P1"]
        cap_p2 = UNIFORM_CAPACITY["P2"]
        cap_ketua = UNIFORM_CAPACITY["Ketua_Penguji"]
        cap_ang = UNIFORM_CAPACITY["Anggota_Penguji"]
        cap_u = UNIFORM_CAPACITY["Penguji"]
        total_bimb = p1_aktif + p2_aktif
        sisa_p1 = max(0, cap_p1 - p1_aktif)
        sisa_p2 = max(0, cap_p2 - p2_aktif)
        over_p1 = max(0, p1_aktif - cap_p1)
        over_p2 = max(0, p2_aktif - cap_p2)
        sisa_ketua = max(0, cap_ketua - ketua_aktif)
        over_ketua = max(0, ketua_aktif - cap_ketua)
        sisa_ang = max(0, cap_ang - ang_aktif)
        over_ang = max(0, ang_aktif - cap_ang)

        return dict(
            dosen=profile["Dosen"] if profile else ref,
            profile=profile,
            summary=dict(
                p1_aktif=p1_aktif,
                p2_aktif=p2_aktif,
                total_pembimbing_aktif=total_bimb,
                ketua_penguji_aktif=ketua_aktif,
                anggota_penguji_1_aktif=ang1_aktif,
                anggota_penguji_2_aktif=ang2_aktif,
                anggota_penguji_aktif=ang_aktif,
                penguji_aktif=u_aktif,
                kapasitas_pembimbing=cap_p1 + cap_p2,
                kapasitas_p1=cap_p1,
                kapasitas_p2=cap_p2,
                kapasitas_ketua_penguji=cap_ketua,
                kapasitas_anggota_penguji=cap_ang,
                kapasitas_penguji=cap_u,
                sisa_pembimbing=sisa_p1 + sisa_p2,
                sisa_p1=sisa_p1,
                sisa_p2=sisa_p2,
                sisa_ketua_penguji=sisa_ketua,
                sisa_anggota_penguji=sisa_ang,
                over_pembimbing=over_p1 + over_p2,
                over_p1=over_p1,
                over_p2=over_p2,
                over_ketua_penguji=over_ketua,
                over_anggota_penguji=over_ang,
                over_penguji=over_ketua + over_ang,
                lulus=profile["Lulus"] if profile else sum(1 for x in items if x["tahap"] == "Wisuda" and ("Pembimbing 1" in x["peran"] or "Pembimbing 2" in x["peran"])),
                lulus_p1=profile["Lulus_P1"] if profile else sum(1 for x in items if x["tahap"] == "Wisuda" and "Pembimbing 1" in x["peran"]),
                lulus_p2=profile["Lulus_P2"] if profile else sum(1 for x in items if x["tahap"] == "Wisuda" and "Pembimbing 2" in x["peran"]),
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
