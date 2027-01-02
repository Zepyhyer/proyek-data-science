"""Layanan pengajuan judul TA, penetapan pembimbing/penguji, dan persetujuan ujian."""
import json
from pathlib import Path

from backend.app.core.database import connect
from backend.app.shared.phone_utils import student_phone_map
from .engine import NON_KETUA_PENGUJI_KEYS, norm
from .store_helpers import (
    KOMISI_DOCS,
    KOMISI_DOC_BY_KEY,
    LIMITS,
    PROPOSAL_DOCS,
    PROPOSAL_DOC_BY_KEY,
    REQUIRE_KOMISI_DOCS,
    REQUIRE_PROPOSAL_DOCS,
    REQUIRE_SKRIPSI_DOCS,
    REQUIRE_YUDISIUM_DOCS,
    SKRIPSI_DOCS,
    SKRIPSI_DOC_BY_KEY,
    STRICT_EXAM_DATE,
    TAHAP_PENGAJUAN,
    UNIFORM_CAPACITY,
    YUDISIUM_DOCS,
    YUDISIUM_DOC_BY_KEY,
    ensure_pengajuan_table,
    exam_schedule_passed,
    norm_nim,
    now_iso,
    tokens,
    upload_dir,
)


STAGE_TO_JENIS = {
    "Pengajuan Proposal": ("Proposal", "Ajukan Jadwal Ujian Proposal"),
    "Ujian Skripsi": ("Skripsi", "Ajukan Jadwal Ujian Skripsi"),
}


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

    def _fmt_dosen_label(self, raw_name, key_hint=""):
        if key_hint and key_hint in self.profile_by_key:
            return self.profile_by_key[key_hint]["Dosen"]
        txt = " ".join(str(raw_name or "").split())
        if not txt:
            return ""
        k = self.dosen_key(txt)
        return self.profile_by_key[k]["Dosen"] if (k and k in self.profile_by_key) else txt

    def _fmt_penguji_str(self, raw_str, keys_list=None):
        if keys_list:
            parts = [self._pretty_doc(k) for k in keys_list if k]
            if parts:
                return " / ".join(parts)
        parts = [self._fmt_dosen_label(x) for x in str(raw_str or "").split("/") if x.strip()]
        return " / ".join(parts)

    def _format_item(self, item, hist):
        raw_keys = item.get("penguji_keys") or ""
        try:
            keys_list = json.loads(raw_keys) if raw_keys.startswith("[") else [k for k in raw_keys.split("|") if k]
        except Exception:
            keys_list = []
        if item.get("p1_nama") or item.get("p1_key"):
            item["p1_nama"] = self._fmt_dosen_label(item.get("p1_nama"), item.get("p1_key") or "")
        if item.get("p2_nama") or item.get("p2_key"):
            item["p2_nama"] = self._fmt_dosen_label(item.get("p2_nama"), item.get("p2_key") or "")
        if item.get("penguji_nama") or keys_list:
            item["penguji_nama"] = self._fmt_penguji_str(item.get("penguji_nama"), keys_list)
        if item.get("pa"):
            item["pa"] = self._fmt_dosen_label(item.get("pa"))
        norm_hist = []
        for h in hist:
            hc = dict(h)
            for col in ("p1_lama", "p2_lama", "p1_baru", "p2_baru"):
                if hc.get(col):
                    hc[col] = self._fmt_dosen_label(hc[col])
            for col in ("penguji_lama", "penguji_baru"):
                if hc.get(col):
                    hc[col] = self._fmt_penguji_str(hc[col])
            norm_hist.append(hc)
        hist = norm_hist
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
        penguji_list = [x.strip() for x in (item.get("penguji_nama") or "").split("/") if x.strip()]
        item["penguji_list"] = penguji_list
        item["ketua_penguji_key"] = keys_list[0] if keys_list else ""
        item["ketua_penguji_nama"] = penguji_list[0] if penguji_list else ""
        item["anggota_penguji_keys"] = keys_list[1:] if len(keys_list) > 1 else []
        item["anggota_penguji_list"] = penguji_list[1:] if len(penguji_list) > 1 else []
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
        prop_docs = {}
        for r in c.execute("SELECT * FROM topik1_proposal_berkas").fetchall():
            prop_docs.setdefault(r["pengajuan_id"], {})[r["doc_key"]] = dict(r)
        komisi_docs = {}
        for r in c.execute("SELECT * FROM topik1_komisi_berkas").fetchall():
            komisi_docs.setdefault(r["pengajuan_id"], {})[r["doc_key"]] = dict(r)
        skripsi_docs = {}
        for r in c.execute("SELECT * FROM topik1_skripsi_berkas").fetchall():
            skripsi_docs.setdefault(r["pengajuan_id"], {})[r["doc_key"]] = dict(r)
        yudisium_docs = {}
        for r in c.execute("SELECT * FROM topik1_yudisium_berkas").fetchall():
            yudisium_docs.setdefault(r["pengajuan_id"], {})[r["doc_key"]] = dict(r)
        kelulusan_map = {
            norm_nim(r["nim"]): dict(r)
            for r in c.execute("SELECT * FROM topik1_kelulusan").fetchall()
        }
        primary_phones, _ = student_phone_map(c)
        jadwal_list_by_nim = {}
        for jr in c.execute("SELECT * FROM topik1_jadwal ORDER BY id DESC").fetchall():
            jn = norm_nim(jr["nim"])
            st_j = str(jr["status_jadwal"] or "Fix").strip() if "status_jadwal" in jr.keys() else "Fix"
            jadwal_list_by_nim.setdefault(jn, []).append(
                dict(
                    id=jr["id"],
                    Tanggal=jr["tanggal"],
                    Hari=jr["hari"],
                    Slot=jr["slot_label"],
                    Jam=jr["jam"],
                    Ruang=jr["ruang"],
                    Jenis=jr["jenis"],
                    Konflik=jr["konflik"] or "Aman",
                    status_jadwal=st_j,
                    is_fix=(st_j == "Fix"),
                    oleh=jr["oleh"],
                )
            )
        for item in items:
            m = metas.get(item["id"], {})
            cur_stage = str(m.get("tahap_pengajuan") or "").strip()
            if cur_stage not in TAHAP_PENGAJUAN:
                cur_stage = TAHAP_PENGAJUAN[0]
            nim_k = norm_nim(item.get("nim"))
            grad_rec = kelulusan_map.get(nim_k)
            base_mon = getattr(self, "monitor_by_nim", {}).get(nim_k)
            base_grad = bool(base_mon and (base_mon.get("tahap") == "Wisuda" or base_mon.get("kategori") == "Lulus"))
            sudah_lulus = bool(grad_rec or base_grad)
            lulus_oleh = (grad_rec.get("oleh") or "Ketua Jurusan") if grad_rec else ("Data Awal" if base_grad else "")
            lulus_at = (grad_rec.get("updated_at") or "") if grad_rec else ""
            stage_idx = TAHAP_PENGAJUAN.index(cur_stage)
            next_stage = (
                ""
                if sudah_lulus
                else (TAHAP_PENGAJUAN[stage_idx + 1] if stage_idx + 1 < len(TAHAP_PENGAJUAN) else "")
            )
            uploaded_map = prop_docs.get(item["id"], {})
            berkas_list = []
            uploaded_cnt = 0
            for key, no, label, dasar in PROPOSAL_DOCS:
                rec = uploaded_map.get(key)
                has_file = bool(rec and str(rec.get("file_name") or "").strip())
                if has_file:
                    uploaded_cnt += 1
                berkas_list.append(
                    dict(
                        no=no,
                        key=key,
                        label=label,
                        dasar=dasar,
                        uploaded=has_file,
                        orig_name=(rec.get("orig_name") or "") if has_file else "",
                        uploaded_at=(rec.get("uploaded_at") or "") if has_file else "",
                        url=f"/api/topik1/pengajuan/{item['id']}/berkas-proposal/{key}" if has_file else "",
                    )
                )
            komisi_map = komisi_docs.get(item["id"], {})
            komisi_list = []
            komisi_cnt = 0
            for key, no, label, dasar in KOMISI_DOCS:
                rec = komisi_map.get(key)
                has_file = bool(rec and str(rec.get("file_name") or "").strip())
                if has_file:
                    komisi_cnt += 1
                komisi_list.append(
                    dict(
                        no=no,
                        key=key,
                        label=label,
                        dasar=dasar,
                        uploaded=has_file,
                        orig_name=(rec.get("orig_name") or "") if has_file else "",
                        uploaded_at=(rec.get("uploaded_at") or "") if has_file else "",
                        url=f"/api/topik1/pengajuan/{item['id']}/berkas-komisi/{key}" if has_file else "",
                    )
                )
            skripsi_map = skripsi_docs.get(item["id"], {})
            skripsi_list = []
            skripsi_cnt = 0
            for key, no, label, dasar in SKRIPSI_DOCS:
                rec = skripsi_map.get(key)
                has_file = bool(rec and str(rec.get("file_name") or "").strip())
                if has_file:
                    skripsi_cnt += 1
                skripsi_list.append(
                    dict(
                        no=no,
                        key=key,
                        label=label,
                        dasar=dasar,
                        uploaded=has_file,
                        orig_name=(rec.get("orig_name") or "") if has_file else "",
                        uploaded_at=(rec.get("uploaded_at") or "") if has_file else "",
                        url=f"/api/topik1/pengajuan/{item['id']}/berkas-skripsi/{key}" if has_file else "",
                    )
                )
            yudisium_map = yudisium_docs.get(item["id"], {})
            yudisium_list = []
            yudisium_cnt = 0
            for key, no, label, dasar in YUDISIUM_DOCS:
                rec = yudisium_map.get(key)
                has_file = bool(rec and str(rec.get("file_name") or "").strip())
                if has_file:
                    yudisium_cnt += 1
                yudisium_list.append(
                    dict(
                        no=no,
                        key=key,
                        label=label,
                        dasar=dasar,
                        uploaded=has_file,
                        orig_name=(rec.get("orig_name") or "") if has_file else "",
                        uploaded_at=(rec.get("uploaded_at") or "") if has_file else "",
                        url=f"/api/topik1/pengajuan/{item['id']}/berkas-yudisium/{key}" if has_file else "",
                    )
                )
            j_list = jadwal_list_by_nim.get(nim_k, [])
            jadwal_proposal = next((j for j in j_list if j["Jenis"] == "Proposal"), None)
            jadwal_skripsi = next((j for j in j_list if j["Jenis"] == "Skripsi"), None)
            ujian_proposal_selesai = exam_schedule_passed(jadwal_proposal)
            ujian_skripsi_selesai = exam_schedule_passed(jadwal_skripsi)

            stage_info = None if sudah_lulus else STAGE_TO_JENIS.get(cur_stage)
            jenis_tahap_ini = stage_info[0] if stage_info else ""
            label_ajukan = stage_info[1] if stage_info else ""
            jadwal_tahap_ini = (
                next((j for j in j_list if j["Jenis"] == jenis_tahap_ini), None) if jenis_tahap_ini else None
            )
            bisa_ajukan_jadwal = bool(
                not sudah_lulus
                and item.get("status") == "Ditetapkan"
                and jenis_tahap_ini
                and jadwal_tahap_ini is None
            )

            bisa_lanjut_tahap = False
            alasan_tunggu_tahap = ""
            if sudah_lulus or item.get("status") == "Ditolak":
                bisa_lanjut_tahap = False
            elif not STRICT_EXAM_DATE:
                bisa_lanjut_tahap = True
            elif item.get("status") != "Ditetapkan":
                bisa_lanjut_tahap = False
                alasan_tunggu_tahap = "Menunggu penetapan Pembimbing 1 & 2 oleh Ketua Jurusan / Prodi."
            elif cur_stage == "Pengajuan Judul":
                bisa_lanjut_tahap = True
            elif cur_stage == "Pengajuan Proposal":
                if not jadwal_proposal:
                    alasan_tunggu_tahap = (
                        "Ajukan jadwal Ujian Proposal terlebih dahulu. Tahap Sidang Komisi baru aktif setelah jadwal Ujian Proposal selesai dilaksanakan."
                    )
                elif not ujian_proposal_selesai:
                    alasan_tunggu_tahap = (
                        f"Menunggu pelaksanaan Ujian Proposal ({jadwal_proposal['Hari']}, {jadwal_proposal['Tanggal']} pukul {jadwal_proposal['Jam']}). "
                        "Tombol lanjut tahap otomatis aktif setelah jadwal ujian terlewati."
                    )
                else:
                    bisa_lanjut_tahap = True
            elif cur_stage == "Sidang Komisi":
                bisa_lanjut_tahap = True
            elif cur_stage == "Ujian Skripsi":
                if not jadwal_skripsi:
                    alasan_tunggu_tahap = (
                        "Ajukan jadwal Ujian Skripsi terlebih dahulu. Tahap Yudisium / Kelulusan baru aktif setelah jadwal Ujian Skripsi selesai dilaksanakan."
                    )
                elif not ujian_skripsi_selesai:
                    alasan_tunggu_tahap = (
                        f"Menunggu pelaksanaan Ujian Skripsi ({jadwal_skripsi['Hari']}, {jadwal_skripsi['Tanggal']} pukul {jadwal_skripsi['Jam']}). "
                        "Tombol lanjut tahap otomatis aktif setelah jadwal ujian terlewati."
                    )
                else:
                    bisa_lanjut_tahap = True

            bisa_tandai_lulus = False
            alasan_belum_lulus = ""
            if sudah_lulus:
                alasan_belum_lulus = "Mahasiswa sudah berstatus Lulus / Wisuda."
            elif item.get("status") != "Ditetapkan":
                alasan_belum_lulus = "Pembimbing 1 & 2 belum ditetapkan."
            elif not STRICT_EXAM_DATE and not REQUIRE_YUDISIUM_DOCS:
                bisa_tandai_lulus = True
            elif cur_stage != "Yudisium / Kelulusan":
                if cur_stage == "Ujian Skripsi" and jadwal_skripsi and not ujian_skripsi_selesai:
                    alasan_belum_lulus = (
                        f"Menunggu pelaksanaan Ujian Skripsi ({jadwal_skripsi['Hari']}, {jadwal_skripsi['Tanggal']} pukul {jadwal_skripsi['Jam']}) "
                        f"serta kelengkapan berkas Yudisium ({yudisium_cnt}/{len(YUDISIUM_DOCS)})."
                    )
                else:
                    alasan_belum_lulus = (
                        f"Mahasiswa masih di tahap {cur_stage}. Harus menyelesaikan Ujian Skripsi dan melengkapi seluruh berkas Yudisium ({yudisium_cnt}/{len(YUDISIUM_DOCS)}) terlebih dahulu."
                    )
            elif not ujian_skripsi_selesai:
                alasan_belum_lulus = (
                    f"Jadwal Ujian Skripsi ({jadwal_skripsi['Hari']}, {jadwal_skripsi['Tanggal']} pukul {jadwal_skripsi['Jam']}) belum terlewati."
                    if jadwal_skripsi
                    else "Mahasiswa belum memiliki jadwal Ujian Skripsi yang telah terlaksana."
                )
            elif REQUIRE_YUDISIUM_DOCS and yudisium_cnt < len(YUDISIUM_DOCS):
                alasan_belum_lulus = (
                    f"Berkas Yudisium belum lengkap ({yudisium_cnt}/{len(YUDISIUM_DOCS)}). "
                    "Tandai Lulus baru aktif setelah seluruh berkas Yudisium lengkap."
                )
            else:
                bisa_tandai_lulus = True

            item.update({
                "hp": primary_phones.get(nim_k, ""),
                "kemiripan_skor": m.get("kemiripan_skor"),
                "kemiripan_status": m.get("kemiripan_status") or "",
                "acc_pembimbing": bool(m.get("acc_pembimbing")),
                "acc_oleh": m.get("acc_oleh") or "",
                "acc_at": m.get("acc_at") or "",
                "tahap_pengajuan": "Wisuda / Lulus" if sudah_lulus else cur_stage,
                "tahap_berikutnya": next_stage,
                "sudah_lulus": sudah_lulus,
                "lulus_oleh": lulus_oleh,
                "lulus_at": lulus_at,
                "berkas_proposal": berkas_list,
                "berkas_proposal_count": uploaded_cnt,
                "berkas_proposal_total": len(PROPOSAL_DOCS),
                "berkas_proposal_required": REQUIRE_PROPOSAL_DOCS,
                "berkas_komisi": komisi_list,
                "berkas_komisi_count": komisi_cnt,
                "berkas_komisi_total": len(KOMISI_DOCS),
                "berkas_komisi_required": REQUIRE_KOMISI_DOCS,
                "berkas_skripsi": skripsi_list,
                "berkas_skripsi_count": skripsi_cnt,
                "berkas_skripsi_total": len(SKRIPSI_DOCS),
                "berkas_skripsi_required": REQUIRE_SKRIPSI_DOCS,
                "berkas_yudisium": yudisium_list,
                "berkas_yudisium_count": yudisium_cnt,
                "berkas_yudisium_total": len(YUDISIUM_DOCS),
                "berkas_yudisium_required": REQUIRE_YUDISIUM_DOCS,
                "jadwal_ujian": j_list[0] if j_list else None,
                "jadwal_ujian_list": j_list,
                "jadwal_tahap_ini": jadwal_tahap_ini,
                "jenis_ujian_tahap_ini": jenis_tahap_ini,
                "bisa_ajukan_jadwal": bisa_ajukan_jadwal,
                "label_ajukan_jadwal": label_ajukan,
                "ujian_proposal_selesai": ujian_proposal_selesai,
                "ujian_skripsi_selesai": ujian_skripsi_selesai,
                "bisa_lanjut_tahap": bisa_lanjut_tahap,
                "alasan_tunggu_tahap": alasan_tunggu_tahap,
                "bisa_tandai_lulus": bisa_tandai_lulus,
                "alasan_belum_lulus": alasan_belum_lulus,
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

    def get_proposal_berkas_file(self, pid, doc_key, role, ref):
        """Kembalikan (bytes, media_type, download_name) untuk salah satu dari 12 berkas ujian proposal."""
        if doc_key not in PROPOSAL_DOC_BY_KEY:
            raise ValueError("Jenis berkas proposal tidak dikenali.")
        with connect() as c:
            ensure_pengajuan_table(c)
            r = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not r:
                raise ValueError("Pengajuan judul tidak ditemukan.")
            row = dict(r)
            doc_rec = c.execute(
                "SELECT * FROM topik1_proposal_berkas WHERE pengajuan_id=? AND doc_key=?",
                (pid, doc_key),
            ).fetchone()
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
        fname = str((doc_rec["file_name"] if doc_rec else "") or "").strip()
        if not fname or Path(fname).name != fname:
            raise ValueError("Berkas proposal belum diunggah.")
        fpath = upload_dir() / fname
        if not fpath.is_file():
            raise ValueError("Berkas proposal tidak ditemukan di penyimpanan.")
        ext = fpath.suffix.lower()
        media_map = {
            ".pdf": "application/pdf",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
        }
        media = media_map.get(ext, "application/octet-stream")
        dl_name = f"proposal-{doc_key}-{norm_nim(row['nim'])}{ext}"
        return fpath.read_bytes(), media, dl_name

    def get_komisi_berkas_file(self, pid, doc_key, role, ref):
        """Kembalikan (bytes, media_type, download_name) untuk salah satu dari 6 berkas sidang komisi."""
        if doc_key not in KOMISI_DOC_BY_KEY:
            raise ValueError("Jenis berkas sidang komisi tidak dikenali.")
        with connect() as c:
            ensure_pengajuan_table(c)
            r = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not r:
                raise ValueError("Pengajuan judul tidak ditemukan.")
            row = dict(r)
            doc_rec = c.execute(
                "SELECT * FROM topik1_komisi_berkas WHERE pengajuan_id=? AND doc_key=?",
                (pid, doc_key),
            ).fetchone()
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
        fname = str((doc_rec["file_name"] if doc_rec else "") or "").strip()
        if not fname or Path(fname).name != fname:
            raise ValueError("Berkas sidang komisi belum diunggah.")
        fpath = upload_dir() / fname
        if not fpath.is_file():
            raise ValueError("Berkas sidang komisi tidak ditemukan di penyimpanan.")
        ext = fpath.suffix.lower()
        media_map = {
            ".pdf": "application/pdf",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            ".ppt": "application/vnd.ms-powerpoint",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
        }
        media = media_map.get(ext, "application/octet-stream")
        dl_name = f"sidang-komisi-{doc_key}-{norm_nim(row['nim'])}{ext}"
        return fpath.read_bytes(), media, dl_name

    def _upsert_komisi_berkas(self, c, pid, komisi_files, ts):
        replaced = []
        if not komisi_files:
            return replaced
        existing = {
            r["doc_key"]: r["file_name"]
            for r in c.execute("SELECT doc_key, file_name FROM topik1_komisi_berkas WHERE pengajuan_id=?", (pid,)).fetchall()
        }
        for doc_key, info in komisi_files.items():
            if doc_key not in KOMISI_DOC_BY_KEY:
                continue
            fname, orig_name = info
            old_fn = existing.get(doc_key, "")
            if old_fn and old_fn != fname and Path(old_fn).name == old_fn:
                replaced.append(old_fn)
            c.execute(
                "INSERT INTO topik1_komisi_berkas(pengajuan_id, doc_key, file_name, orig_name, uploaded_at) "
                "VALUES (?,?,?,?,?) "
                "ON CONFLICT(pengajuan_id, doc_key) DO UPDATE SET "
                "file_name=excluded.file_name, orig_name=excluded.orig_name, uploaded_at=excluded.uploaded_at",
                (pid, doc_key, fname, orig_name[:180], ts),
            )
        return replaced

    def save_komisi_berkas(self, nim, pid, komisi_files):
        """Unggah atau perbarui sebagian/seluruh 6 berkas pendaftaran sidang komisi."""
        if not komisi_files:
            raise ValueError("Pilih minimal satu berkas sidang komisi untuk diunggah.")
        ts = now_iso()
        replaced = []
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not row or norm_nim(row["nim"]) != norm_nim(nim):
                raise ValueError("Pengajuan tidak ditemukan.")
            if row["status"] != "Ditetapkan":
                raise ValueError("Berkas sidang komisi baru dapat diunggah setelah Pembimbing 1 & 2 ditetapkan.")
            replaced = self._upsert_komisi_berkas(c, pid, komisi_files, ts)
            total_uploaded = c.execute(
                "SELECT COUNT(*) AS n FROM topik1_komisi_berkas WHERE pengajuan_id=?",
                (pid,),
            ).fetchone()["n"]
            c.execute("UPDATE topik1_pengajuan SET updated_at=? WHERE id=?", (ts, pid))
            c.execute(
                """INSERT INTO topik1_riwayat
                (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    pid,
                    "Berkas Sidang Komisi",
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    f"Mahasiswa mengunggah {len(komisi_files)} berkas sidang komisi (total {total_uploaded}/{len(KOMISI_DOCS)} berkas terunggah).",
                    "Mahasiswa",
                    ts,
                ),
            )
            updated = dict(c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone())
            self._attach_history(c, [updated])
        up = upload_dir()
        for fn in replaced:
            (up / fn).unlink(missing_ok=True)
        return updated

    def get_skripsi_berkas_file(self, pid, doc_key, role, ref):
        """Kembalikan (bytes, media_type, download_name) untuk salah satu dari 14 berkas ujian skripsi."""
        if doc_key not in SKRIPSI_DOC_BY_KEY:
            raise ValueError("Jenis berkas ujian skripsi tidak dikenali.")
        with connect() as c:
            ensure_pengajuan_table(c)
            r = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not r:
                raise ValueError("Pengajuan judul tidak ditemukan.")
            row = dict(r)
            doc_rec = c.execute(
                "SELECT * FROM topik1_skripsi_berkas WHERE pengajuan_id=? AND doc_key=?",
                (pid, doc_key),
            ).fetchone()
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
        fname = str((doc_rec["file_name"] if doc_rec else "") or "").strip()
        if not fname or Path(fname).name != fname:
            raise ValueError("Berkas ujian skripsi belum diunggah.")
        fpath = upload_dir() / fname
        if not fpath.is_file():
            raise ValueError("Berkas ujian skripsi tidak ditemukan di penyimpanan.")
        ext = fpath.suffix.lower()
        media_map = {
            ".pdf": "application/pdf",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
        }
        media = media_map.get(ext, "application/octet-stream")
        dl_name = f"ujian-skripsi-{doc_key}-{norm_nim(row['nim'])}{ext}"
        return fpath.read_bytes(), media, dl_name

    def _upsert_skripsi_berkas(self, c, pid, skripsi_files, ts):
        replaced = []
        if not skripsi_files:
            return replaced
        existing = {
            r["doc_key"]: r["file_name"]
            for r in c.execute("SELECT doc_key, file_name FROM topik1_skripsi_berkas WHERE pengajuan_id=?", (pid,)).fetchall()
        }
        for doc_key, info in skripsi_files.items():
            if doc_key not in SKRIPSI_DOC_BY_KEY:
                continue
            fname, orig_name = info
            old_fn = existing.get(doc_key, "")
            if old_fn and old_fn != fname and Path(old_fn).name == old_fn:
                replaced.append(old_fn)
            c.execute(
                "INSERT INTO topik1_skripsi_berkas(pengajuan_id, doc_key, file_name, orig_name, uploaded_at) "
                "VALUES (?,?,?,?,?) "
                "ON CONFLICT(pengajuan_id, doc_key) DO UPDATE SET "
                "file_name=excluded.file_name, orig_name=excluded.orig_name, uploaded_at=excluded.uploaded_at",
                (pid, doc_key, fname, orig_name[:180], ts),
            )
        return replaced

    def save_skripsi_berkas(self, nim, pid, skripsi_files):
        """Unggah atau perbarui sebagian/seluruh 14 berkas pendaftaran ujian skripsi."""
        if not skripsi_files:
            raise ValueError("Pilih minimal satu berkas ujian skripsi untuk diunggah.")
        ts = now_iso()
        replaced = []
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not row or norm_nim(row["nim"]) != norm_nim(nim):
                raise ValueError("Pengajuan tidak ditemukan.")
            if row["status"] != "Ditetapkan":
                raise ValueError("Berkas ujian skripsi baru dapat diunggah setelah Pembimbing 1 & 2 ditetapkan.")
            replaced = self._upsert_skripsi_berkas(c, pid, skripsi_files, ts)
            total_uploaded = c.execute(
                "SELECT COUNT(*) AS n FROM topik1_skripsi_berkas WHERE pengajuan_id=?",
                (pid,),
            ).fetchone()["n"]
            c.execute("UPDATE topik1_pengajuan SET updated_at=? WHERE id=?", (ts, pid))
            c.execute(
                """INSERT INTO topik1_riwayat
                (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    pid,
                    "Berkas Ujian Skripsi",
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    f"Mahasiswa mengunggah {len(skripsi_files)} berkas ujian skripsi (total {total_uploaded}/{len(SKRIPSI_DOCS)} berkas terunggah).",
                    "Mahasiswa",
                    ts,
                ),
            )
            updated = dict(c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone())
            self._attach_history(c, [updated])
        up = upload_dir()
        for fn in replaced:
            (up / fn).unlink(missing_ok=True)
        return updated

    def _upsert_proposal_berkas(self, c, pid, proposal_files, ts):
        replaced = []
        if not proposal_files:
            return replaced
        existing = {
            r["doc_key"]: r["file_name"]
            for r in c.execute("SELECT doc_key, file_name FROM topik1_proposal_berkas WHERE pengajuan_id=?", (pid,)).fetchall()
        }
        for doc_key, info in proposal_files.items():
            if doc_key not in PROPOSAL_DOC_BY_KEY:
                continue
            fname, orig_name = info
            old_fn = existing.get(doc_key, "")
            if old_fn and old_fn != fname and Path(old_fn).name == old_fn:
                replaced.append(old_fn)
            c.execute(
                "INSERT INTO topik1_proposal_berkas(pengajuan_id, doc_key, file_name, orig_name, uploaded_at) "
                "VALUES (?,?,?,?,?) "
                "ON CONFLICT(pengajuan_id, doc_key) DO UPDATE SET "
                "file_name=excluded.file_name, orig_name=excluded.orig_name, uploaded_at=excluded.uploaded_at",
                (pid, doc_key, fname, orig_name[:180], ts),
            )
        return replaced

    def save_proposal_berkas(self, nim, pid, proposal_files):
        """Unggah atau perbarui sebagian/seluruh 12 berkas pendaftaran ujian proposal."""
        if not proposal_files:
            raise ValueError("Pilih minimal satu berkas proposal untuk diunggah.")
        ts = now_iso()
        replaced = []
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not row or norm_nim(row["nim"]) != norm_nim(nim):
                raise ValueError("Pengajuan tidak ditemukan.")
            if row["status"] != "Ditetapkan":
                raise ValueError("Berkas ujian proposal baru dapat diunggah setelah Pembimbing 1 & 2 ditetapkan.")
            replaced = self._upsert_proposal_berkas(c, pid, proposal_files, ts)
            total_uploaded = c.execute(
                "SELECT COUNT(*) AS n FROM topik1_proposal_berkas WHERE pengajuan_id=?",
                (pid,),
            ).fetchone()["n"]
            c.execute("UPDATE topik1_pengajuan SET updated_at=? WHERE id=?", (ts, pid))
            c.execute(
                """INSERT INTO topik1_riwayat
                (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    pid,
                    "Berkas Proposal",
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    f"Mahasiswa mengunggah {len(proposal_files)} berkas ujian proposal (total {total_uploaded}/{len(PROPOSAL_DOCS)} berkas terunggah).",
                    "Mahasiswa",
                    ts,
                ),
            )
            updated = dict(c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone())
            self._attach_history(c, [updated])
        up = upload_dir()
        for fn in replaced:
            (up / fn).unlink(missing_ok=True)
        return updated

    def get_yudisium_berkas_file(self, pid, doc_key, role, ref):
        """Kembalikan (bytes, media_type, download_name) untuk salah satu berkas yudisium / kelulusan."""
        if doc_key not in YUDISIUM_DOC_BY_KEY:
            raise ValueError("Jenis berkas yudisium tidak dikenali.")
        with connect() as c:
            ensure_pengajuan_table(c)
            r = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not r:
                raise ValueError("Pengajuan judul tidak ditemukan.")
            row = dict(r)
            doc_rec = c.execute(
                "SELECT * FROM topik1_yudisium_berkas WHERE pengajuan_id=? AND doc_key=?",
                (pid, doc_key),
            ).fetchone()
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
        fname = str((doc_rec["file_name"] if doc_rec else "") or "").strip()
        if not fname or Path(fname).name != fname:
            raise ValueError("Berkas yudisium belum diunggah.")
        fpath = upload_dir() / fname
        if not fpath.is_file():
            raise ValueError("Berkas yudisium tidak ditemukan di penyimpanan.")
        ext = fpath.suffix.lower()
        media_map = {
            ".pdf": "application/pdf",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
        }
        media = media_map.get(ext, "application/octet-stream")
        dl_name = f"yudisium-{doc_key}-{norm_nim(row['nim'])}{ext}"
        return fpath.read_bytes(), media, dl_name

    def _upsert_yudisium_berkas(self, c, pid, yudisium_files, ts):
        replaced = []
        if not yudisium_files:
            return replaced
        existing = {
            r["doc_key"]: r["file_name"]
            for r in c.execute("SELECT doc_key, file_name FROM topik1_yudisium_berkas WHERE pengajuan_id=?", (pid,)).fetchall()
        }
        for doc_key, info in yudisium_files.items():
            if doc_key not in YUDISIUM_DOC_BY_KEY:
                continue
            fname, orig_name = info
            old_fn = existing.get(doc_key, "")
            if old_fn and old_fn != fname and Path(old_fn).name == old_fn:
                replaced.append(old_fn)
            c.execute(
                "INSERT INTO topik1_yudisium_berkas(pengajuan_id, doc_key, file_name, orig_name, uploaded_at) "
                "VALUES (?,?,?,?,?) "
                "ON CONFLICT(pengajuan_id, doc_key) DO UPDATE SET "
                "file_name=excluded.file_name, orig_name=excluded.orig_name, uploaded_at=excluded.uploaded_at",
                (pid, doc_key, fname, orig_name[:180], ts),
            )
        return replaced

    def save_yudisium_berkas(self, nim, pid, yudisium_files):
        """Unggah atau perbarui sebagian/seluruh berkas kelengkapan Yudisium / Kelulusan."""
        if not yudisium_files:
            raise ValueError("Pilih minimal satu berkas yudisium untuk diunggah.")
        ts = now_iso()
        replaced = []
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not row or norm_nim(row["nim"]) != norm_nim(nim):
                raise ValueError("Pengajuan tidak ditemukan.")
            if row["status"] != "Ditetapkan":
                raise ValueError("Berkas yudisium baru dapat diunggah setelah Pembimbing 1 & 2 ditetapkan.")
            replaced = self._upsert_yudisium_berkas(c, pid, yudisium_files, ts)
            total_uploaded = c.execute(
                "SELECT COUNT(*) AS n FROM topik1_yudisium_berkas WHERE pengajuan_id=?",
                (pid,),
            ).fetchone()["n"]
            c.execute("UPDATE topik1_pengajuan SET updated_at=? WHERE id=?", (ts, pid))
            c.execute(
                """INSERT INTO topik1_riwayat
                (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    pid,
                    "Berkas Yudisium",
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    row["p1_nama"] or "",
                    row["p2_nama"] or "",
                    row["penguji_nama"] or "",
                    f"Mahasiswa mengunggah {len(yudisium_files)} berkas yudisium (total {total_uploaded}/{len(YUDISIUM_DOCS)} berkas terunggah).",
                    "Mahasiswa",
                    ts,
                ),
            )
            updated = dict(c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone())
            self._attach_history(c, [updated])
        up = upload_dir()
        for fn in replaced:
            (up / fn).unlink(missing_ok=True)
        return updated

    def advance_tahap_pengajuan(self, nim, pid, proposal_files=None, komisi_files=None, skripsi_files=None, yudisium_files=None):
        ts = now_iso()
        replaced = []
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not row or norm_nim(row["nim"]) != norm_nim(nim):
                raise ValueError("Pengajuan tidak ditemukan.")
            if row["status"] == "Ditolak":
                raise ValueError("Pengajuan yang ditolak tidak dapat dilanjutkan ke tahap berikutnya.")
            if row["status"] != "Ditetapkan":
                if STRICT_EXAM_DATE:
                    raise ValueError(
                        "Tahap pengajuan baru dapat dilanjutkan setelah Pembimbing 1 & 2 ditetapkan oleh Ketua Jurusan / Prodi."
                    )
                c.execute(
                    "UPDATE topik1_pengajuan SET status='Ditetapkan', ditetapkan_oleh=?, updated_at=? WHERE id=?",
                    ("Penetapan Otomatis (Demo)", ts, pid),
                )
                row = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            nim_std = norm_nim(row["nim"])
            if c.execute("SELECT 1 FROM topik1_kelulusan WHERE nim=?", (nim_std,)).fetchone():
                raise ValueError("Tugas Akhir Anda sudah berstatus Lulus / Wisuda.")
            meta = c.execute(
                "SELECT tahap_pengajuan FROM topik1_pengajuan_meta WHERE pengajuan_id=?",
                (pid,),
            ).fetchone()
            cur_stage = str((meta["tahap_pengajuan"] if meta else "") or "").strip()
            if cur_stage not in TAHAP_PENGAJUAN:
                cur_stage = TAHAP_PENGAJUAN[0]
            idx = TAHAP_PENGAJUAN.index(cur_stage)
            if idx + 1 >= len(TAHAP_PENGAJUAN):
                raise ValueError("Pengajuan sudah berada pada tahap Yudisium / Kelulusan dan menunggu pengesahan Lulus oleh Ketua Jurusan.")
            next_stage = TAHAP_PENGAJUAN[idx + 1]

            # Validasi ketat: tahap setelah Proposal/Skripsi baru terbuka bila jadwal ujian sebelumnya sudah lewat
            # (hanya ditegakkan bila TA_STRICT_EXAM_DATE=1; default 0 untuk kelancaran demo/simulasi).
            if STRICT_EXAM_DATE and cur_stage == "Pengajuan Proposal":
                j_prop = c.execute(
                    "SELECT * FROM topik1_jadwal WHERE UPPER(TRIM(nim))=? AND jenis='Proposal' ORDER BY id DESC LIMIT 1",
                    (nim_std,),
                ).fetchone()
                if not j_prop:
                    raise ValueError(
                        "Anda belum mengajukan jadwal Ujian Proposal. Ajukan jadwal dan selesaikan Ujian Proposal terlebih dahulu sebelum melanjutkan ke Sidang Komisi."
                    )
                if not exam_schedule_passed(dict(j_prop)):
                    raise ValueError(
                        f"Tahap Sidang Komisi belum terbuka karena jadwal Ujian Proposal ({j_prop['hari']}, {j_prop['tanggal']} pukul {j_prop['jam']}) belum selesai dilaksanakan."
                    )
            elif STRICT_EXAM_DATE and cur_stage == "Ujian Skripsi":
                j_skrip = c.execute(
                    "SELECT * FROM topik1_jadwal WHERE UPPER(TRIM(nim))=? AND jenis='Skripsi' ORDER BY id DESC LIMIT 1",
                    (nim_std,),
                ).fetchone()
                if not j_skrip:
                    raise ValueError(
                        "Anda belum mengajukan jadwal Ujian Skripsi. Ajukan jadwal dan selesaikan Ujian Skripsi terlebih dahulu sebelum melanjutkan ke Yudisium / Kelulusan."
                    )
                if not exam_schedule_passed(dict(j_skrip)):
                    raise ValueError(
                        f"Tahap Yudisium / Kelulusan belum terbuka karena jadwal Ujian Skripsi ({j_skrip['hari']}, {j_skrip['tanggal']} pukul {j_skrip['jam']}) belum selesai dilaksanakan."
                    )

            auto_jadwal = None
            auto_penguji_added = False
            auto_u_keys = []
            auto_u_nama = ""
            if next_stage == "Pengajuan Proposal":
                existing_keys = {
                    r["doc_key"]
                    for r in c.execute(
                        "SELECT doc_key FROM topik1_proposal_berkas WHERE pengajuan_id=?",
                        (pid,),
                    ).fetchall()
                }
                combined_keys = existing_keys | set((proposal_files or {}).keys())
                if REQUIRE_PROPOSAL_DOCS:
                    missing = [label for key, _, label, _ in PROPOSAL_DOCS if key not in combined_keys]
                    if missing:
                        raise ValueError(
                            f"Lengkapi seluruh {len(PROPOSAL_DOCS)} berkas pendaftaran ujian proposal terlebih dahulu "
                            f"(masih kurang {len(missing)} berkas: {missing[0]})."
                        )
                replaced = self._upsert_proposal_berkas(c, pid, proposal_files, ts)
                total_uploaded = len(combined_keys)

                # Siapkan Tim Penguji otomatis oleh model jika belum ditetapkan Kajur agar jadwal Jumat bebas bentrok
                cur_u_keys = self._parse_json_list(row["penguji_keys"])
                p1k, p2k = row["p1_key"] or "", row["p2_key"] or ""
                if not cur_u_keys and p1k and p2k:
                    loads = self.live_loads()
                    r3 = self.engine.recommend(
                        title=row["judul"] or "",
                        abstract=row["abstrak"] or "",
                        role="Penguji",
                        p1=p1k,
                        p2=p2k,
                        top_k=3,
                        filter_quota=True,
                        loads_override=loads,
                        caps_override=UNIFORM_CAPACITY,
                    )
                    if len(r3["rows"]) < 3:
                        r3 = self.engine.recommend(
                            title=row["judul"] or "",
                            abstract=row["abstrak"] or "",
                            role="Penguji",
                            p1=p1k,
                            p2=p2k,
                            top_k=3,
                            filter_quota=False,
                            loads_override=loads,
                            caps_override=UNIFORM_CAPACITY,
                        )
                    auto_u_keys = [x["key"] for x in r3["rows"][:3]]
                    auto_u_nama = " / ".join(self._pretty_doc(k) for k in auto_u_keys)
                    if auto_u_keys:
                        auto_penguji_added = True
                        c.execute(
                            "UPDATE topik1_pengajuan SET penguji_keys=?, penguji_nama=?, updated_at=? WHERE id=?",
                            (json.dumps(auto_u_keys), auto_u_nama, ts, pid),
                        )
                else:
                    auto_u_keys = cur_u_keys
                    auto_u_nama = row["penguji_nama"] or " / ".join(self._pretty_doc(k) for k in auto_u_keys)

                note = (
                    f"Tahap pengajuan dilanjutkan dari {cur_stage} ke {next_stage} "
                    f"({total_uploaded}/{len(PROPOSAL_DOCS)} berkas ujian proposal terunggah)."
                )
            elif next_stage == "Sidang Komisi":
                existing_komisi = {
                    r["doc_key"]
                    for r in c.execute(
                        "SELECT doc_key FROM topik1_komisi_berkas WHERE pengajuan_id=?",
                        (pid,),
                    ).fetchall()
                }
                combined_komisi = existing_komisi | set((komisi_files or {}).keys())
                if REQUIRE_KOMISI_DOCS:
                    missing = [label for key, _, label, _ in KOMISI_DOCS if key not in combined_komisi]
                    if missing:
                        raise ValueError(
                            f"Lengkapi seluruh {len(KOMISI_DOCS)} berkas pendaftaran sidang komisi terlebih dahulu "
                            f"(masih kurang {len(missing)} berkas: {missing[0]})."
                        )
                replaced = self._upsert_komisi_berkas(c, pid, komisi_files, ts)
                total_komisi = len(combined_komisi)
                auto_u_keys = self._parse_json_list(row["penguji_keys"])
                auto_u_nama = row["penguji_nama"] or " / ".join(self._pretty_doc(k) for k in auto_u_keys)
                note = (
                    f"Tahap pengajuan dilanjutkan dari {cur_stage} ke {next_stage} "
                    f"({total_komisi}/{len(KOMISI_DOCS)} berkas sidang komisi terunggah)."
                )
            elif next_stage == "Ujian Skripsi":
                existing_skripsi = {
                    r["doc_key"]
                    for r in c.execute(
                        "SELECT doc_key FROM topik1_skripsi_berkas WHERE pengajuan_id=?",
                        (pid,),
                    ).fetchall()
                }
                combined_skripsi = existing_skripsi | set((skripsi_files or {}).keys())
                if REQUIRE_SKRIPSI_DOCS:
                    missing = [label for key, _, label, _ in SKRIPSI_DOCS if key not in combined_skripsi]
                    if missing:
                        raise ValueError(
                            f"Lengkapi seluruh {len(SKRIPSI_DOCS)} berkas pendaftaran ujian skripsi terlebih dahulu "
                            f"(masih kurang {len(missing)} berkas: {missing[0]})."
                        )
                replaced = self._upsert_skripsi_berkas(c, pid, skripsi_files, ts)
                total_skripsi = len(combined_skripsi)
                auto_u_keys = self._parse_json_list(row["penguji_keys"])
                auto_u_nama = row["penguji_nama"] or " / ".join(self._pretty_doc(k) for k in auto_u_keys)
                note = (
                    f"Tahap pengajuan dilanjutkan dari {cur_stage} ke {next_stage} "
                    f"({total_skripsi}/{len(SKRIPSI_DOCS)} berkas ujian skripsi terunggah)."
                )
            elif next_stage == "Yudisium / Kelulusan":
                existing_yud = {
                    r["doc_key"]
                    for r in c.execute(
                        "SELECT doc_key FROM topik1_yudisium_berkas WHERE pengajuan_id=?",
                        (pid,),
                    ).fetchall()
                }
                combined_yud = existing_yud | set((yudisium_files or {}).keys())
                if REQUIRE_YUDISIUM_DOCS:
                    missing = [label for key, _, label, _ in YUDISIUM_DOCS if key not in combined_yud]
                    if missing:
                        raise ValueError(
                            f"Lengkapi seluruh {len(YUDISIUM_DOCS)} berkas Yudisium terlebih dahulu "
                            f"(masih kurang {len(missing)} berkas: {missing[0]})."
                        )
                replaced = self._upsert_yudisium_berkas(c, pid, yudisium_files, ts)
                total_yud = len(combined_yud)
                auto_u_keys = self._parse_json_list(row["penguji_keys"])
                auto_u_nama = row["penguji_nama"] or " / ".join(self._pretty_doc(k) for k in auto_u_keys)
                note = (
                    f"Tahap pengajuan dilanjutkan dari {cur_stage} ke {next_stage} "
                    f"({total_yud}/{len(YUDISIUM_DOCS)} berkas yudisium terunggah)."
                )
            else:
                note = f"Tahap pengajuan dilanjutkan dari {cur_stage} ke {next_stage}."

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
                    auto_u_nama if auto_penguji_added else (row["penguji_nama"] or ""),
                    note,
                    "Mahasiswa",
                    ts,
                ),
            )
            snap_row = dict(row)

        with connect() as c:
            ensure_pengajuan_table(c)
            updated = dict(c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone())
            self._attach_history(c, [updated])
        up = upload_dir()
        for fn in replaced:
            (up / fn).unlink(missing_ok=True)
        return updated

    def request_jadwal_ujian(self, nim, pid):
        """Mahasiswa mengajukan jadwal ujian hari Jumat saat siap maju pada tahap aktifnya."""
        ts = now_iso()
        with connect() as c:
            ensure_pengajuan_table(c)
            row = c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone()
            if not row or norm_nim(row["nim"]) != norm_nim(nim):
                raise ValueError("Pengajuan judul tidak ditemukan.")
            if row["status"] != "Ditetapkan":
                raise ValueError("Jadwal ujian baru dapat diajukan setelah Pembimbing 1 & 2 ditetapkan.")
            meta = c.execute(
                "SELECT tahap_pengajuan FROM topik1_pengajuan_meta WHERE pengajuan_id=?",
                (pid,),
            ).fetchone()
            cur_stage = str((meta["tahap_pengajuan"] if meta else "") or "").strip()
            stage_info = STAGE_TO_JENIS.get(cur_stage)
            if not stage_info:
                if cur_stage == "Sidang Komisi":
                    raise ValueError(
                        "Tahap Sidang Komisi tidak memerlukan pengajuan jadwal ujian. "
                        "Lanjutkan ke tahap Ujian Skripsi apabila sudah siap mengajukan jadwal Ujian Skripsi."
                    )
                raise ValueError(
                    "Lanjutkan ke tahap Pengajuan Proposal terlebih dahulu sebelum mengajukan jadwal ujian."
                )
            jenis = stage_info[0]
            nim_std = norm_nim(row["nim"])
            already = c.execute(
                "SELECT id, tanggal, jam, ruang FROM topik1_jadwal WHERE UPPER(TRIM(nim))=? AND jenis=?",
                (nim_std, jenis),
            ).fetchone()
            if already:
                raise ValueError(
                    f"Jadwal ujian {jenis} Anda sudah tersedia pada Jumat, {already['tanggal']} ({already['jam']}) di {already['ruang']}."
                )

            p1k, p2k = row["p1_key"] or "", row["p2_key"] or ""
            u_keys = self._parse_json_list(row["penguji_keys"])
            u_nama = row["penguji_nama"] or " / ".join(self._pretty_doc(k) for k in u_keys)
            if not u_keys and p1k and p2k:
                loads = self.live_loads()
                r3 = self.engine.recommend(
                    title=row["judul"] or "",
                    abstract=row["abstrak"] or "",
                    role="Penguji",
                    p1=p1k,
                    p2=p2k,
                    top_k=3,
                    filter_quota=True,
                    loads_override=loads,
                    caps_override=UNIFORM_CAPACITY,
                )
                if len(r3["rows"]) < 3:
                    r3 = self.engine.recommend(
                        title=row["judul"] or "",
                        abstract=row["abstrak"] or "",
                        role="Penguji",
                        p1=p1k,
                        p2=p2k,
                        top_k=3,
                        filter_quota=False,
                        loads_override=loads,
                        caps_override=UNIFORM_CAPACITY,
                    )
                u_keys = [x["key"] for x in r3["rows"][:3]]
                u_nama = " / ".join(self._pretty_doc(k) for k in u_keys)
                if u_keys:
                    c.execute(
                        "UPDATE topik1_pengajuan SET penguji_keys=?, penguji_nama=?, updated_at=? WHERE id=?",
                        (json.dumps(u_keys), u_nama, ts, pid),
                    )
            snap_row = dict(row)

        p_keys = [k for k in (snap_row.get("p1_key"), snap_row.get("p2_key")) if k]
        p_disp = " / ".join(self._pretty_doc(k) for k in p_keys)
        auto_jadwal = self.auto_schedule_friday_student(
            nim=snap_row["nim"],
            nama=snap_row["nama"],
            angkatan=snap_row.get("angkatan") or "",
            jenis=jenis,
            p_keys=p_keys,
            u_keys=u_keys,
            pembimbing=p_disp,
            penguji=u_nama,
        )
        if not auto_jadwal:
            raise ValueError("Belum tersedia slot ujian hari Jumat yang bebas bentrok. Hubungi Admin Prodi.")

        with connect() as c:
            ensure_pengajuan_table(c)
            c.execute("UPDATE topik1_pengajuan SET updated_at=? WHERE id=?", (ts, pid))
            c.execute(
                """INSERT INTO topik1_riwayat
                (pengajuan_id, aksi, p1_lama, p2_lama, penguji_lama, p1_baru, p2_baru, penguji_baru, catatan, oleh, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    pid,
                    "Ajukan Jadwal",
                    snap_row.get("p1_nama") or "",
                    snap_row.get("p2_nama") or "",
                    snap_row.get("penguji_nama") or "",
                    snap_row.get("p1_nama") or "",
                    snap_row.get("p2_nama") or "",
                    u_nama,
                    f"Mahasiswa mengajukan jadwal ujian {jenis}: {auto_jadwal['Hari']}, {auto_jadwal['Tanggal']} ({auto_jadwal['Jam']}) di {auto_jadwal['Ruang']}.",
                    "Mahasiswa",
                    ts,
                ),
            )
            updated = dict(c.execute("SELECT * FROM topik1_pengajuan WHERE id=?", (pid,)).fetchone())
            self._attach_history(c, [updated])
        updated["auto_jadwal"] = auto_jadwal
        return updated

    def cancel_pengajuan(self, nim, pid):
        prop_files = []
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
            prop_files = [
                str(r["file_name"] or "").strip()
                for r in c.execute("SELECT file_name FROM topik1_proposal_berkas WHERE pengajuan_id=?", (pid,)).fetchall()
            ]
            komisi_files_del = [
                str(r["file_name"] or "").strip()
                for r in c.execute("SELECT file_name FROM topik1_komisi_berkas WHERE pengajuan_id=?", (pid,)).fetchall()
            ]
            skripsi_files_del = [
                str(r["file_name"] or "").strip()
                for r in c.execute("SELECT file_name FROM topik1_skripsi_berkas WHERE pengajuan_id=?", (pid,)).fetchall()
            ]
            yudisium_files_del = [
                str(r["file_name"] or "").strip()
                for r in c.execute("SELECT file_name FROM topik1_yudisium_berkas WHERE pengajuan_id=?", (pid,)).fetchall()
            ]
            c.execute("DELETE FROM topik1_proposal_berkas WHERE pengajuan_id=?", (pid,))
            c.execute("DELETE FROM topik1_komisi_berkas WHERE pengajuan_id=?", (pid,))
            c.execute("DELETE FROM topik1_skripsi_berkas WHERE pengajuan_id=?", (pid,))
            c.execute("DELETE FROM topik1_yudisium_berkas WHERE pengajuan_id=?", (pid,))
            c.execute("DELETE FROM topik1_pengajuan_meta WHERE pengajuan_id=?", (pid,))
            c.execute("DELETE FROM topik1_riwayat WHERE pengajuan_id=?", (pid,))
            c.execute("DELETE FROM topik1_pengajuan WHERE id=?", (pid,))
        up = upload_dir()
        for fn in (pa_f, kbk_f, plag_f, *prop_files, *komisi_files_del, *skripsi_files_del, *yudisium_files_del):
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
            if penguji_keys and penguji_keys[0] in NON_KETUA_PENGUJI_KEYS:
                raise ValueError(
                    f"{self.profile_by_key[penguji_keys[0]]['Dosen']} tidak dapat ditetapkan sebagai Ketua Penguji (hanya dapat menjadi Anggota Penguji)."
                )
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
            else:
                # Pembimbing yang sudah ditetapkan terkunci dan tidak dapat diubah lagi.
                if p1 != row["p1_key"] or p2 != row["p2_key"]:
                    raise ValueError("Pembimbing 1 & 2 sudah ditetapkan dan tidak dapat diubah lagi.")
                if penguji_keys is None:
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
        if penguji_keys:
            self.sync_draft_jadwal_penguji(
                updated["nim"], [p1, p2], penguji_keys, f"{p1_nama} / {p2_nama}", penguji_nama
            )
            with connect() as c:
                ensure_pengajuan_table(c)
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
            if role not in ("admin", "kajur"):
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
