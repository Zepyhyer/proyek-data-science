"""Layanan pengajuan judul TA, penetapan pembimbing/penguji, dan persetujuan ujian."""
import json
from pathlib import Path

from backend.app.core.database import connect
from .engine import norm
from .store_helpers import (
    LIMITS,
    TAHAP_PENGAJUAN,
    UNIFORM_CAPACITY,
    ensure_pengajuan_table,
    norm_nim,
    now_iso,
    tokens,
    upload_dir,
)


class PengajuanMixin:
    """Mixin pengajuan judul Tugas Akhir dan riwayat penetapannya."""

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
        pa_f = str(item.pop("surat_pa_file", "") or "").strip()
        kbk_f = str(item.pop("surat_kbk_file", "") or "").strip()
        plag_f = str(item.pop("surat_plagiarisme_file", "") or "").strip()
        item["has_surat_pa"] = bool(pa_f)
        item["has_surat_kbk"] = bool(kbk_f)
        item["has_surat_plagiarisme"] = bool(plag_f)
        item["surat_pa_url"] = f"/api/topik1/pengajuan/{item['id']}/berkas/pa" if pa_f else ""
        item["surat_kbk_url"] = f"/api/topik1/pengajuan/{item['id']}/berkas/kbk" if kbk_f else ""
        item["surat_plagiarisme_url"] = f"/api/topik1/pengajuan/{item['id']}/berkas/plagiarisme" if plag_f else ""
        item["penguji_keys_list"] = keys_list
        item["penguji_list"] = [x.strip() for x in (item.get("penguji_nama") or "").split("/") if x.strip()]
        item["riwayat"] = hist
        admin_edits = sum(1 for h in hist if h.get("aksi") in ("Diubah", "Ditetapkan", "Dipulihkan"))
        revisi_count = sum(1 for h in hist if h.get("aksi") == "Direvisi")
        last_reject = next((h for h in hist if h.get("aksi") == "Ditolak"), None)
        item["jumlah_perubahan"] = admin_edits
        item["diubah"] = admin_edits > 0
        item["jumlah_revisi"] = revisi_count
        item["direvisi"] = revisi_count > 0
        item["catatan_penolakan_terakhir"] = str((last_reject or {}).get("catatan") or "").strip()
        item["ditolak_terakhir_oleh"] = str((last_reject or {}).get("oleh") or "").strip()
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
            cur_stage = str(m.get("tahap_pengajuan") or "").strip()
            if cur_stage not in TAHAP_PENGAJUAN:
                cur_stage = TAHAP_PENGAJUAN[0]
            stage_idx = TAHAP_PENGAJUAN.index(cur_stage)
            next_stage = TAHAP_PENGAJUAN[stage_idx + 1] if stage_idx + 1 < len(TAHAP_PENGAJUAN) else ""
            item.update({
                "kemiripan_skor": m.get("kemiripan_skor"),
                "kemiripan_status": m.get("kemiripan_status") or "",
                "acc_pembimbing": bool(m.get("acc_pembimbing")),
                "acc_oleh": m.get("acc_oleh") or "",
                "acc_at": m.get("acc_at") or "",
                "tahap_pengajuan": cur_stage,
                "tahap_berikutnya": next_stage,
            })
            self._format_item(item, by_pid.get(item["id"], []))
        return items

    def _mask_for_mahasiswa(self, item):
        """Sembunyikan rekomendasi Pembimbing & Penguji dari akun mahasiswa sebelum ditetapkan Kajur/Prodi."""
        out = dict(item)
        if out.get("status") != "Ditetapkan":
            out["p1_key"] = ""
            out["p1_nama"] = ""
            out["p2_key"] = ""
            out["p2_nama"] = ""
            out["penguji_keys"] = "[]"
            out["penguji_keys_list"] = []
            out["penguji_nama"] = ""
            out["penguji_list"] = []
            masked_hist = []
            for h in out.get("riwayat") or []:
                hc = dict(h)
                if hc.get("aksi") in ("Otomatis", "Direvisi", "Diajukan"):
                    hc["p1_lama"] = ""
                    hc["p2_lama"] = ""
                    hc["penguji_lama"] = ""
                    hc["p1_baru"] = ""
                    hc["p2_baru"] = ""
                    hc["penguji_baru"] = ""
                    if hc.get("aksi") == "Otomatis":
                        hc["aksi"] = "Diajukan"
                        hc["oleh"] = "Mahasiswa"
                        hc["catatan"] = "Judul diajukan dan menunggu penetapan Pembimbing 1 & 2 oleh Ketua Jurusan / Prodi."
                    elif hc.get("aksi") == "Direvisi":
                        hc["catatan"] = "Pengajuan direvisi mahasiswa dan menunggu penetapan Pembimbing 1 & 2 oleh Ketua Jurusan / Prodi."
                masked_hist.append(hc)
            out["riwayat"] = masked_hist
        return out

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
            formatted = self._attach_history(c, out)
            if role == "mahasiswa":
                return [self._mask_for_mahasiswa(it) for it in formatted]
            return formatted

    def count_pengajuan_otomatis(self):
        with connect() as c:
            ensure_pengajuan_table(c)
            r = c.execute("SELECT COUNT(*) n FROM topik1_pengajuan WHERE status IN ('Otomatis','Menunggu')").fetchone()
            return int(r["n"]) if r else 0

    def create_pengajuan(self, nim, params):
        if set(params) - {"judul", "abstrak", "kbk", "surat_pa_file", "surat_kbk_file", "surat_plagiarisme_file"}:
            raise ValueError("Parameter pengajuan tidak dikenal.")
        judul = str(params.get("judul") or "").strip()
        abstrak = str(params.get("abstrak") or "").strip()
        kbk = str(params.get("kbk") or "").strip()
        surat_pa_file = str(params.get("surat_pa_file") or "").strip()
        surat_kbk_file = str(params.get("surat_kbk_file") or "").strip()
        surat_plagiarisme_file = str(params.get("surat_plagiarisme_file") or "").strip()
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
        predicted_kbk = picked["predicted"] or ""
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
                 surat_pa_file, surat_kbk_file, surat_plagiarisme_file, catatan, ditetapkan_oleh, created_at, updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    norm_nim(nim_std),
                    nama,
                    angkatan,
                    pa,
                    judul,
                    abstrak,
                    kbk,
                    predicted_kbk,
                    "Otomatis",
                    picked["p1_key"],
                    picked["p1_nama"],
                    picked["p2_key"],
                    picked["p2_nama"],
                    "[]",
                    "",
                    surat_pa_file,
                    surat_kbk_file,
                    surat_plagiarisme_file,
                    "",
                    "Sistem (Rekomendasi Otomatis)",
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
            c.execute(
                "INSERT INTO topik1_pengajuan_meta(pengajuan_id, kemiripan_skor, kemiripan_status, tahap_pengajuan) VALUES(?,?,?,?) "
                "ON CONFLICT(pengajuan_id) DO UPDATE SET kemiripan_skor=excluded.kemiripan_skor, kemiripan_status=excluded.kemiripan_status, tahap_pengajuan=excluded.tahap_pengajuan",
                (row["id"], sim_skor, sim_status, TAHAP_PENGAJUAN[0]),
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
                    "",
                    "Pembimbing 1 & 2 dipilih otomatis berdasarkan rekomendasi teratas; Tim Penguji belum ditetapkan.",
                    "Sistem (Rekomendasi)",
                    ts,
                ),
            )
            self._attach_history(c, [row])
        return row

    def get_pengajuan_file(self, pid, kind, role, ref):
        if kind not in ("pa", "kbk", "plagiarisme"):
            raise ValueError("Jenis berkas tidak valid.")
        with connect() as c:
            ensure_pengajuan_table(c)
            r = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
        if not r:
            raise ValueError("Pengajuan judul tidak ditemukan.")
        row = dict(r)
        if role == "mahasiswa":
            if norm_nim(row["nim"]) != norm_nim(ref):
                raise PermissionError("Anda tidak memiliki akses ke berkas pengajuan ini.")
        elif role == "dosen":
            key, t = self.dosen_key(ref), tokens(ref)
            try:
                u_keys = json.loads(row.get("penguji_keys") or "[]")
            except Exception:
                u_keys = []
            allowed = (
                self.is_person(row.get("pa"), key, t)
                or (key and row.get("p1_key") == key)
                or (key and row.get("p2_key") == key)
                or (key and key in u_keys)
                or self.is_person(row.get("p1_nama"), key, t)
                or self.is_person(row.get("p2_nama"), key, t)
                or self.is_person(row.get("penguji_nama"), key, t)
            )
            if not allowed:
                raise PermissionError("Anda tidak memiliki akses ke berkas pengajuan ini.")
        elif role != "admin":
            raise PermissionError("Akses berkas tidak diizinkan.")
        col_map = {
            "pa": ("surat_pa_file", "dokumen-pengajuan-judul-ta"),
            "kbk": ("surat_kbk_file", "dokumen-matriks-ta"),
            "plagiarisme": ("surat_plagiarisme_file", "dokumen-kemiripan-judul-ta"),
        }
        col_name, slug = col_map[kind]
        fname = str(row.get(col_name) or "").strip()
        if not fname or Path(fname).name != fname:
            raise ValueError("Berkas dokumen tidak tersedia.")
        fpath = upload_dir() / fname
        if not fpath.is_file():
            raise ValueError("Berkas dokumen tidak ditemukan.")
        ext = fpath.suffix.lower()
        if ext == ".pdf":
            media = "application/pdf"
        elif ext == ".docx":
            media = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        else:
            media = "application/octet-stream"
        dl_name = f"{slug}-{norm_nim(row['nim'])}{ext}"
        return fpath.read_bytes(), media, dl_name

    def advance_tahap_pengajuan(self, nim, pid):
        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not row or norm_nim(row["nim"]) != norm_nim(nim):
                raise ValueError("Pengajuan tidak ditemukan.")
            if row["status"] == "Ditolak":
                raise ValueError("Pengajuan yang ditolak tidak dapat dilanjutkan ke tahap berikutnya.")
            if row["status"] != "Ditetapkan":
                raise ValueError(
                    "Tahap pengajuan baru dapat dilanjutkan setelah Pembimbing 1 & 2 ditetapkan oleh Ketua Jurusan / Prodi."
                )
            meta = c.execute(
                "SELECT tahap_pengajuan FROM topik1_pengajuan_meta WHERE pengajuan_id=?",
                (pid,),
            ).fetchone()
            cur_stage = str((meta["tahap_pengajuan"] if meta else "") or "").strip()
            if cur_stage not in TAHAP_PENGAJUAN:
                cur_stage = TAHAP_PENGAJUAN[0]
            idx = TAHAP_PENGAJUAN.index(cur_stage)
            if idx + 1 >= len(TAHAP_PENGAJUAN):
                raise ValueError("Pengajuan sudah berada pada tahap akhir (Sidang Komisi).")
            next_stage = TAHAP_PENGAJUAN[idx + 1]
            c.execute(
                "INSERT INTO topik1_pengajuan_meta(pengajuan_id, tahap_pengajuan) VALUES(?,?) "
                "ON CONFLICT(pengajuan_id) DO UPDATE SET tahap_pengajuan=excluded.tahap_pengajuan",
                (pid, next_stage),
            )
            c.execute("UPDATE topik1_pengajuan SET updated_at=? WHERE id=?", (ts, pid))
            c.execute(
                """INSERT INTO topik1_riwayat
                (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    pid,
                    "Tahap",
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    f"Tahap pengajuan dilanjutkan dari {cur_stage} ke {next_stage}.",
                    "Mahasiswa",
                    ts,
                ),
            )
            updated = dict(c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone())
            self._attach_history(c, [updated])
        return updated

    def cancel_pengajuan(self, nim, pid):
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute(
                "SELECT id, nim, status, surat_pa_file, surat_kbk_file, surat_plagiarisme_file FROM topik1_pengajuan WHERE id=?",
                (pid,),
            ).fetchone()
            if not row or norm_nim(row["nim"]) != norm_nim(nim):
                raise ValueError("Pengajuan tidak ditemukan.")
            if row["status"] == "Ditetapkan":
                raise ValueError("Pengajuan yang sudah ditetapkan/diperbarui Admin tidak dapat dibatalkan.")
            if row["status"] == "Ditolak":
                raise ValueError("Pengajuan yang sudah ditolak Admin tetap tersimpan sebagai riwayat. Silakan ajukan judul baru.")
            pa_f = str(row["surat_pa_file"] or "").strip()
            kbk_f = str(row["surat_kbk_file"] or "").strip()
            plag_f = str(row["surat_plagiarisme_file"] or "").strip()
            c.execute("DELETE FROM topik1_pengajuan_meta WHERE pengajuan_id=?", (pid,))
            c.execute("DELETE FROM topik1_riwayat WHERE pengajuan_id=?", (pid,))
            c.execute("DELETE FROM topik1_pengajuan WHERE id=?", (pid,))
        up = upload_dir()
        for fn in (pa_f, kbk_f, plag_f):
            if fn and Path(fn).name == fn:
                (up / fn).unlink(missing_ok=True)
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
            if len(penguji_keys) > 3:
                raise ValueError("Pilih maksimal 3 dosen penguji yang berbeda.")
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

            if row["status"] != "Ditetapkan":
                # Tahap 1: Penetapan Pembimbing 1 & 2 terlebih dahulu; Tim Penguji belum ditetapkan.
                if penguji_keys:
                    raise ValueError(
                        "Tetapkan Pembimbing 1 & 2 terlebih dahulu. Tim Penguji ditetapkan pada tahap berikutnya setelah Pembimbing disahkan."
                    )
                penguji_keys = []
            elif penguji_keys is None:
                # Tahap 2: Pertahankan penguji yang sudah ada jika tidak dikirim ulang.
                old_raw = row["penguji_keys"] or ""
                try:
                    existing = json.loads(old_raw) if old_raw.startswith("[") else []
                except Exception:
                    existing = []
                penguji_keys = [k for k in existing if k in self.profile_by_key and k not in (p1, p2)][:3]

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
                changed_dosen = (
                    row["p1_key"] != p1
                    or row["p2_key"] != p2
                    or (row["penguji_nama"] or "") != penguji_nama
                )
                aksi = "Diubah" if (row["status"] == "Ditetapkan" or changed_dosen) else "Ditetapkan"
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

    def revise_pengajuan(self, nim, pid, params):
        if set(params) - {"judul", "abstrak", "kbk", "surat_pa_file", "surat_kbk_file", "surat_plagiarisme_file"}:
            raise ValueError("Parameter revisi pengajuan tidak dikenal.")
        judul = str(params.get("judul") or "").strip()
        abstrak = str(params.get("abstrak") or "").strip()
        kbk = str(params.get("kbk") or "").strip()
        new_pa_file = str(params.get("surat_pa_file") or "").strip()
        new_kbk_file = str(params.get("surat_kbk_file") or "").strip()
        new_plag_file = str(params.get("surat_plagiarisme_file") or "").strip()
        if not norm(judul):
            raise ValueError("Judul tugas akhir wajib diisi dengan huruf atau angka.")
        if len(judul) > LIMITS["title"]:
            raise ValueError(f"Judul maksimal {LIMITS['title']} karakter.")
        if len(abstrak) > LIMITS["abstract"]:
            raise ValueError(f"Abstrak maksimal {LIMITS['abstract']} karakter.")
        if kbk and kbk not in set(self.engine.groups):
            raise ValueError("Bidang keahlian (KBK) tidak dikenal.")

        if norm_nim(nim) in self.graduated_map():
            raise ValueError("Mahasiswa telah lulus dan tidak dapat merevisi pengajuan judul TA.")

        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not row or norm_nim(row["nim"]) != norm_nim(nim):
                raise ValueError("Pengajuan judul tidak ditemukan.")
            if row["status"] != "Ditolak":
                raise ValueError("Hanya pengajuan judul yang ditolak yang dapat direvisi.")
            st_row = c.execute("SELECT data FROM students WHERE nim=?", (norm_nim(row["nim"]),)).fetchone()
            if st_row:
                st_data = json.loads(st_row["data"])
                if str(st_data.get("status_mahasiswa", "aktif")).lower() != "aktif":
                    raise ValueError("Hanya mahasiswa berstatus aktif yang dapat merevisi pengajuan Tugas Akhir.")
            other_active = c.execute(
                "SELECT id FROM topik1_pengajuan WHERE nim=? AND id<>? AND status IN ('Otomatis','Menunggu','Ditetapkan')",
                (norm_nim(row["nim"]), pid),
            ).fetchone()
            if other_active:
                raise ValueError(
                    "Anda sudah memiliki pengajuan judul aktif lainnya. Batalkan pengajuan aktif tersebut terlebih dahulu sebelum merevisi pengajuan ini."
                )
            old_row = dict(row)

        picked = self._auto_pick(judul, abstrak, kbk)
        predicted_kbk = picked["predicted"] or ""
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

        old_pa = str(old_row.get("surat_pa_file") or "").strip()
        old_kbk = str(old_row.get("surat_kbk_file") or "").strip()
        old_plag = str(old_row.get("surat_plagiarisme_file") or "").strip()
        final_pa = new_pa_file or old_pa
        final_kbk = new_kbk_file or old_kbk
        final_plag = new_plag_file or old_plag
        replaced_files = [
            fn for fn, nv in ((old_pa, new_pa_file), (old_kbk, new_kbk_file), (old_plag, new_plag_file))
            if nv and fn and fn != nv
        ]

        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute(
                """UPDATE topik1_pengajuan
                SET judul=?, abstrak=?, kbk_pilihan=?, kbk_prediksi=?, status='Otomatis',
                    p1_key=?, p1_nama=?, p2_key=?, p2_nama=?, penguji_keys='[]', penguji_nama='',
                    surat_pa_file=?, surat_kbk_file=?, surat_plagiarisme_file=?,
                    catatan='', ditetapkan_oleh='Sistem (Revisi Mahasiswa)', updated_at=?
                WHERE id=?""",
                (
                    judul,
                    abstrak,
                    kbk,
                    predicted_kbk,
                    picked["p1_key"],
                    picked["p1_nama"],
                    picked["p2_key"],
                    picked["p2_nama"],
                    final_pa,
                    final_kbk,
                    final_plag,
                    ts,
                    pid,
                ),
            )
            c.execute(
                "INSERT INTO topik1_pengajuan_meta(pengajuan_id, kemiripan_skor, kemiripan_status, acc_pembimbing, acc_oleh, acc_at, tahap_pengajuan) "
                "VALUES(?,?,?,0,'','',?) "
                "ON CONFLICT(pengajuan_id) DO UPDATE SET "
                "kemiripan_skor=excluded.kemiripan_skor, kemiripan_status=excluded.kemiripan_status, "
                "acc_pembimbing=0, acc_oleh='', acc_at='', tahap_pengajuan=excluded.tahap_pengajuan",
                (pid, sim_skor, sim_status, TAHAP_PENGAJUAN[0]),
            )
            c.execute(
                """INSERT INTO topik1_riwayat
                (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    pid,
                    "Direvisi",
                    old_row.get("p1_nama") or "",
                    old_row.get("p2_nama") or "",
                    old_row.get("penguji_nama") or "",
                    picked["p1_nama"],
                    picked["p2_nama"],
                    "",
                    f'Mahasiswa merevisi pengajuan judul: "{judul}". Pembimbing 1 & 2 direkomendasikan ulang secara otomatis.',
                    "Mahasiswa",
                    ts,
                ),
            )
            updated = dict(c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone())
            self._attach_history(c, [updated])

        up = upload_dir()
        for fn in replaced_files:
            if fn and Path(fn).name == fn:
                (up / fn).unlink(missing_ok=True)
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
