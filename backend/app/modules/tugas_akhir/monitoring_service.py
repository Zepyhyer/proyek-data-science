"""Layanan monitoring TA, kelulusan, dan beban bimbingan dosen secara real-time."""
import json
from collections import Counter
from datetime import datetime

from backend.app.core.database import connect
from .engine import norm
from .store_helpers import (
    BATAS_HARI,
    UNIFORM_CAPACITY,
    ensure_pengajuan_table,
    norm_nim,
    now_iso,
    tokens,
)


class MonitoringMixin:
    """Mixin monitoring TA, kelulusan manual, dan rekap beban/profil dosen."""

    def graduated_map(self):
        with connect() as c:
            ensure_pengajuan_table(c)
            rows = c.execute("SELECT nim, status_lulus, oleh, updated_at FROM topik1_kelulusan").fetchall()
            source = [(r["nim"], json.loads(r["data"]).get("status_mahasiswa")) for r in c.execute("SELECT nim,data FROM students")]
        out = {norm_nim(r["nim"]): dict(r) for r in rows}
        for m in self.d["monitor"]:
            if m.get("tahap") == "Wisuda":
                out.setdefault(norm_nim(m["nim"]), {"nim": m["nim"], "status_lulus": "Lulus", "oleh": "Sumber TA", "updated_at": "", "source_only": True})
        for nim, status in source:
            if status == "lulus" and norm_nim(nim) not in self.monitor_by_nim:
                out.setdefault(norm_nim(nim), {"nim": nim, "status_lulus": "Lulus", "oleh": "Status sumber akademik", "updated_at": "", "source_only": True})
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

        - Kuota seragam per semester untuk semua dosen (TI & Nonbase): P1=8, P2=8, Penguji=12.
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

    def set_tahap(self, nim, tahap, actor):
        allowed = ("Belum Proposal", "Proposal", "Skripsi", "Wisuda")
        if tahap not in allowed:
            raise ValueError(f"Tahap harus salah satu dari: {', '.join(allowed)}.")
        nim_std = norm_nim(nim)
        row = self.monitor_by_nim.get(nim_std)
        if not row:
            sub = next((s for s in self.list_pengajuan("admin", "") if norm_nim(s.get("nim")) == nim_std and s.get("status") == "Ditetapkan"), None)
            if not sub:
                raise ValueError("Data mahasiswa pada Monitoring TA tidak ditemukan.")
            row = {"nama": sub.get("nama") or nim_std, "P1": sub.get("p1_nama") or "", "P2": sub.get("p2_nama") or ""}
        if row.get("tahap") == "Wisuda" or row.get("kategori") == "Lulus":
            raise ValueError("Status kelulusan mahasiswa ini berasal dari data awal dan tidak dapat diubah.")
        ts = now_iso()
        affected = []
        with connect() as c:
            ensure_pengajuan_table(c)
            if tahap == "Wisuda":
                c.execute(
                    "INSERT INTO topik1_kelulusan (nim, status_lulus, oleh, updated_at) VALUES (?,?,?,?) "
                    "ON CONFLICT(nim) DO UPDATE SET status_lulus=excluded.status_lulus, oleh=excluded.oleh, updated_at=excluded.updated_at",
                    (nim_std, "Lulus", actor, ts),
                )
                p1k = self.dosen_key(row.get("P1"))
                p2k = self.dosen_key(row.get("P2"))
                if p1k and p1k in self.profile_by_key:
                    affected.append(f"Pembimbing 1 ({self.profile_by_key[p1k]['Dosen']})")
                if p2k and p2k in self.profile_by_key:
                    affected.append(f"Pembimbing 2 ({self.profile_by_key[p2k]['Dosen']})")
            else:
                c.execute("DELETE FROM topik1_kelulusan WHERE nim=?", (nim_std,))
                c.execute(
                    "INSERT INTO topik1_tahap_override(nim, tahap, updated_by, updated_at) VALUES(?,?,?,?) "
                    "ON CONFLICT(nim) DO UPDATE SET tahap=excluded.tahap, updated_by=excluded.updated_by, updated_at=excluded.updated_at",
                    (nim_std, tahap, actor, ts),
                )
        return dict(nim=nim_std, nama=row["nama"], tahap=tahap, affected=affected, updated_at=ts)

    def student_view(self, row, grad=None, stage_overrides=None):
        out = dict(row)
        nim_std = norm_nim(row.get("nim"))
        if stage_overrides and nim_std in stage_overrides and out.get("tahap") not in ("Wisuda", "DO"):
            out["tahap"] = stage_overrides[nim_std]
            if out.get("kategori") in ("Belum Proposal", "Lulus"):
                out["kategori"] = "Dalam Batas Wajar"
        ginfo = (grad or {}).get(nim_std)
        if ginfo and out.get("tahap") not in ("Wisuda", "DO"):
            out["tahap"] = "Wisuda"
            out["kategori"] = "Lulus"
            out["lulus_manual"] = not ginfo.get("source_only", False)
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
            shared = {norm_nim(r["nim"]): dict(r) for r in c.execute("SELECT nim,cohort,advisor,data FROM students")}
            stage_overrides = {norm_nim(r["nim"]): r["tahap"] for r in c.execute("SELECT nim,tahap FROM topik1_tahap_override").fetchall()}
        rows = []
        seen_nims = set()
        for original in self.d["monitor"]:
            r = dict(original)
            nim_std = norm_nim(r["nim"])
            seen_nims.add(nim_std)
            ident = shared.get(nim_std)
            if ident:
                raw = json.loads(ident["data"])
                r.update(nama=raw["nama_mahasiswa"], angkatan=str(ident["cohort"]), pa=ident["advisor"] or "")
                if raw.get("status_mahasiswa") == "do":
                    r.update(tahap="DO", kategori="DO")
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
            r = next((x for x in rows if norm_nim(x["nim"]) == norm_nim(ref)), None)
            return [self.student_view(r, grad, stage_overrides) | {"peran": []}] if r else []
        key, t = self.dosen_key(ref), tokens(ref)
        out = []
        for r in rows:
            peran = self.monitor_roles(r, key, t)
            if peran:
                out.append(self.student_view(r, grad, stage_overrides) | {"peran": peran})
        return out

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

        # 3. Pengajuan judul baru mahasiswa (P1, P2, Penguji) — hanya yang sudah disahkan Prodi/Kajur ('Ditetapkan') & belum lulus
        my_pengajuan = []
        new_p1 = new_p2 = new_penguji = 0
        for item in all_subs:
            if item.get("status") != "Ditetapkan":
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
                rec["kategori"] = "Disahkan Prodi" if item.get("status") == "Ditetapkan" else "Menunggu Seleksi Prodi"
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
