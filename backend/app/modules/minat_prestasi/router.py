"""Isolated FastAPI router and page-context helper for Topik 3 (Minat & Prestasi)."""
from __future__ import annotations

import csv
from datetime import date, datetime, timezone
import io
import json
from pathlib import Path
import re
import secrets
import time
from urllib.parse import urlencode

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse

from backend.app.core.config import ROOT
from backend.app.core.database import lock_student, recalculate
from .service import analyze_interest_tfidf, format_term_label
from .sync import report_semester, sync_report, sync_student_minat_score, unsync_report
from .ui_context import (
    TOPICS_CATALOG,
    _extract_year,
    _normalize_hp,
    build_recommendations,
    build_topic3_beasiswa_kajur,
    build_topic3_beasiswa_student,
    build_topic3_kajur_context,
    build_topic3_prestasi_kajur,
    build_topic3_student_context,
    ensure_topic_tables,
    import_csv_arsip_minat_rows,
    import_csv_arsip_prestasi_rows,
    import_csv_beasiswa_rows,
    import_csv_minat_rows,
    import_csv_prestasi_rows,
    preview_classify_text,
)

UPLOAD_DIR_T3 = ROOT / "instance" / "uploads"
UPLOAD_DIR_T3.mkdir(parents=True, exist_ok=True)


def build_topic3_admin_extra(c, page: str, query_params, pg: int, math_mod) -> dict:
    extra: dict = {}
    if page in ("minat-bakat", "minat-simulasi"):
        t3 = build_topic3_kajur_context(c, query_params)
        t3_recs = t3["records"]
        t3_pages = max(1, math_mod.ceil(len(t3_recs) / 20))
        t3_pg = min(pg, t3_pages)
        t3["table_rows"] = t3_recs[(t3_pg - 1) * 20 : t3_pg * 20]
        t3["pg"] = t3_pg
        t3["pages"] = t3_pages
        a_recs = t3.get("alumni_records") or []
        a_pages = max(1, math_mod.ceil(len(a_recs) / 20))
        a_pg = min(pg, a_pages)
        t3["alumni_table_rows"] = a_recs[(a_pg - 1) * 20 : a_pg * 20]
        t3["alumni_pg"] = a_pg
        t3["alumni_pages"] = a_pages
        if page == "minat-simulasi" and query_params.get("sim"):
            try:
                t3["sim_result"] = json.loads(query_params.get("sim"))
            except Exception:
                pass
        extra["topic3"] = t3
    elif page == "prestasi-detail":
        t3p = build_topic3_prestasi_kajur(c, query_params)
        t3p_rows = t3p["rows"]
        t3p_pages = max(1, math_mod.ceil(len(t3p_rows) / 15))
        t3p_pg = min(pg, t3p_pages)
        t3p["table_rows"] = t3p_rows[(t3p_pg - 1) * 15 : t3p_pg * 15]
        t3p["pg"] = t3p_pg
        t3p["pages"] = t3p_pages
        s_rows = t3p.get("student_rows") or []
        s_pages = max(1, math_mod.ceil(len(s_rows) / 15))
        s_pg = min(pg, s_pages)
        t3p["student_table_rows"] = s_rows[(s_pg - 1) * 15 : s_pg * 15]
        t3p["student_pg"] = s_pg
        t3p["student_pages"] = s_pages
        a_rows = t3p.get("alumni_rows") or []
        a_pages = max(1, math_mod.ceil(len(a_rows) / 15))
        a_pg = min(pg, a_pages)
        t3p["alumni_table_rows"] = a_rows[(a_pg - 1) * 15 : a_pg * 15]
        t3p["alumni_pg"] = a_pg
        t3p["alumni_pages"] = a_pages
        extra["topic3_prestasi"] = t3p
    elif page == "beasiswa":
        b_ctx = build_topic3_beasiswa_kajur(c, query_params)
        b_rows = b_ctx["rows"]
        b_pages = max(1, math_mod.ceil(len(b_rows) / 15))
        b_pg = min(pg, b_pages)
        b_ctx["table_rows"] = b_rows[(b_pg - 1) * 15 : b_pg * 15]
        b_ctx["pg"] = b_pg
        b_ctx["pages"] = b_pages
        extra["topic3_beasiswa"] = b_ctx
    return extra


def create_topic3_router(connect, user, owned, form, flash, redirect, render) -> APIRouter:
    router = APIRouter()

    async def _save_t3_upload(file_obj, prefix: str) -> str:
        if not file_obj or not getattr(file_obj, "filename", None):
            return ""
        ext = Path(file_obj.filename).suffix.lower()
        if ext not in (".pdf", ".jpg", ".jpeg", ".png", ".webp"):
            raise HTTPException(400, "Format file bukti harus PDF, JPG, PNG, atau WEBP.")
        data = await file_obj.read()
        if len(data) > 5 * 1024 * 1024:
            raise HTTPException(400, "Ukuran file bukti maksimal 5 MB.")
        if ext==".pdf":
            if not data.startswith(b"%PDF-"): raise HTTPException(400,"PDF tidak valid.")
        else:
            from PIL import Image
            try:
                with Image.open(io.BytesIO(data)) as im: im.verify()
            except Exception: raise HTTPException(400,"Gambar tidak valid.")
        fname = f"{prefix}_{secrets.token_hex(16)}{ext}"
        (UPLOAD_DIR_T3 / fname).write_bytes(data)
        return fname

    _maba_submits: dict[str, list[float]] = {}

    def _is_empty_marker(v: str) -> bool:
        s = re.sub(r"\s+", " ", str(v or "")).strip().casefold()
        if not s or s in ("-", "--", "---", "—", "n/a", "na", "none", "null", "tidak ada", "nihil", "kosong"):
            return True
        return not re.sub(r"[\s\-–—_.,:/\\]+", "", s)

    def _has_real_evidence(*vals) -> bool:
        return any(not _is_empty_marker(v) for v in vals)

    def _validate_prestasi_date(waktu: str, cohort: int) -> int:
        w = str(waktu or "").strip()
        today = date.today()
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", w):
            try:
                dt = datetime.strptime(w, "%Y-%m-%d").date()
            except ValueError:
                raise HTTPException(400, "Tanggal kegiatan tidak valid.")
            if dt > today:
                raise HTTPException(400, "Tanggal kegiatan tidak boleh di masa depan.")
            yr = dt.year
        elif re.fullmatch(r"\d{4}", w):
            yr = int(w)
            if yr > today.year:
                raise HTTPException(400, "Tahun kegiatan tidak boleh di masa depan.")
            if yr < 1990:
                raise HTTPException(400, "Tahun kegiatan tidak valid.")
        else:
            raise HTTPException(400, "Format waktu kegiatan harus tanggal YYYY-MM-DD atau tahun YYYY.")
        if cohort and yr < cohort:
            raise HTTPException(400, f"Tahun kegiatan ({yr}) tidak boleh lebih kecil dari angkatan ({cohort}) untuk prestasi Saat Kuliah.")
        return yr

    def _ensure_no_duplicate_prestasi(c, nim: str, kegiatan: str, capaian: str, waktu: str, exclude_pid: int | None = None) -> None:
        row = c.execute(
            """SELECT id FROM topic3_prestasi
               WHERE upper(nim)=? AND lower(trim(nama_kegiatan))=? AND lower(trim(prestasi_diraih))=? AND trim(waktu_kegiatan)=?""",
            (nim.upper(), kegiatan.strip().lower(), capaian.strip().lower(), waktu.strip()),
        ).fetchone()
        if row and (exclude_pid is None or int(row["id"]) != int(exclude_pid)):
            raise HTTPException(400, "Laporan prestasi ganda terdeteksi (kegiatan, capaian, dan waktu yang sama sudah tercatat).")

    def _name_matches(input_name: str, expected_name: str) -> bool:
        in_tokens = [t for t in re.findall(r"[a-z0-9]+", input_name.casefold()) if len(t) >= 2]
        db_tokens = [t for t in re.findall(r"[a-z0-9]+", expected_name.casefold()) if len(t) >= 2]
        if not in_tokens or not db_tokens:
            return False
        common = set(in_tokens) & set(db_tokens)
        if len(db_tokens) == 1:
            return in_tokens == db_tokens
        if len(in_tokens) < 2:
            return len(in_tokens[0]) >= 5 and in_tokens[0] in db_tokens and len(db_tokens) <= 2
        needed = min(2, len(db_tokens))
        return len(common) >= needed and (len(common) / len(in_tokens)) >= 0.5

    def _check_invite_rate(req: Request, token: str) -> None:
        ip_key = (req.client.host if req.client else "unknown") + ":" + token
        now_ts = time.monotonic()
        recent = [ts for ts in _maba_submits.get(ip_key, []) if now_ts - ts < 60]
        if len(recent) >= 20:
            raise HTTPException(429, "Terlalu banyak pengiriman dari perangkat ini. Coba lagi sebentar.")
        recent.append(now_ts)
        _maba_submits[ip_key] = recent

    def _validate_invite_scope(c, token: str, nim: str, nama_lengkap: str, angkatan_raw: str):
        inv = c.execute(
            "SELECT token,target_scope,label,is_active,CASE WHEN form_mode='prestasi' THEN 'prestasi' ELSE 'minat' END AS form_mode FROM topic3_invites WHERE token=?",
            (token,),
        ).fetchone()
        if not inv or not inv["is_active"]:
            raise HTTPException(400, "Tautan undangan tidak valid atau sudah ditutup.")
        scope_txt = inv["target_scope"] or ""
        student_row = c.execute("SELECT nim, cohort, data FROM students WHERE upper(nim)=?", (nim,)).fetchone()
        if student_row:
            sdata = json.loads(student_row["data"])
            db_name = str(sdata.get("nama_mahasiswa") or "")
            db_cohort = int(student_row["cohort"])
            if (
                ("2026" in scope_txt and "Baru" in scope_txt and db_cohort != 2026)
                or ("2027" in scope_txt and "Baru" in scope_txt and db_cohort != 2027)
                or ("2023" in scope_txt and not (2023 <= db_cohort <= 2025 and sdata.get("status_mahasiswa") == "aktif"))
            ):
                raise HTTPException(400, f"Tautan undangan ini ditujukan untuk {scope_txt}.")
            if db_name and not _name_matches(nama_lengkap, db_name):
                raise HTTPException(400, "Nama lengkap tidak sesuai dengan data NIM tersebut. Periksa kembali NIM dan nama Anda.")
            return inv, student_row, student_row["nim"], (db_name or nama_lengkap), db_cohort
        if "2026" in scope_txt and "Baru" in scope_txt:
            cohort = 2026
        elif "2027" in scope_txt and "Baru" in scope_txt:
            cohort = 2027
        elif angkatan_raw.isdigit() and 2018 <= int(angkatan_raw) <= 2035:
            cohort = int(angkatan_raw)
        else:
            cohort = _extract_year(nim)
        return inv, None, nim, nama_lengkap, cohort

    def _parse_prestasi_common(f):
        no_hp = _normalize_hp(str(f.get("no_hp", "")).strip())
        jenis = str(f.get("jenis_prestasi", "Akademik")).strip()
        if jenis not in ("Akademik", "Non Akademik"):
            jenis = "Akademik"
        tingkat = str(f.get("tingkat", "Nasional")).strip()
        if tingkat not in ("Internasional", "Nasional", "Provinsi", "Lokal"):
            tingkat = "Nasional"
        kegiatan = str(f.get("nama_kegiatan", "")).strip()
        tempat = str(f.get("tempat_pelaksanaan", "")).strip()
        waktu = str(f.get("waktu_kegiatan", "")).strip()
        capaian = str(f.get("prestasi_diraih", "")).strip()
        pembimbing = str(f.get("nama_pembimbing", "")).strip()
        jenjang = str(f.get("jenjang_prestasi", "Saat Kuliah")).strip()
        if jenjang.casefold() in ("saat sma", "sma", "pra-kuliah", "pra kuliah", "sebelum kuliah"):
            jenjang = "Saat SMA"
        else:
            jenjang = "Saat Kuliah"
        link_bukti = str(f.get("link_bukti_keikutsertaan", "")).strip()
        if _is_empty_marker(kegiatan) or _is_empty_marker(tempat) or _is_empty_marker(waktu) or _is_empty_marker(capaian):
            raise HTTPException(400, "Lengkapi kolom wajib laporan prestasi (tidak boleh kosong atau hanya tanda '-').")
        if link_bukti and not link_bukti.startswith(("https://", "http://")):
            raise HTTPException(400, "Tautan bukti harus HTTP/HTTPS.")
        return {
            "no_hp": no_hp,
            "jenis": jenis,
            "tingkat": tingkat,
            "kegiatan": kegiatan,
            "tempat": tempat,
            "waktu": waktu,
            "capaian": capaian,
            "pembimbing": pembimbing,
            "jenjang": jenjang,
            "link_bukti": link_bukti,
        }

    @router.get("/isi-minat")
    @router.get("/lapor-prestasi")
    @router.get("/maba-form")
    def invite_login(req: Request):
        token = (req.query_params.get("token") or "").strip()
        u = user(req)
        maba_result = req.session.pop("maba_form_result", None)
        maba_prestasi_result = req.session.pop("maba_prestasi_result", None)
        with connect() as c:
            ensure_topic_tables(c)
            inv = (
                c.execute(
                    "SELECT token,target_scope,label,is_active,CASE WHEN form_mode='prestasi' THEN 'prestasi' ELSE 'minat' END AS form_mode FROM topic3_invites WHERE token=?",
                    (token,),
                ).fetchone()
                if token
                else None
            )
            if not inv or not inv["is_active"]:
                return render(
                    req,
                    "login.html",
                    u=u,
                    page="maba-form",
                    title="Tautan Formulir Mahasiswa",
                    invite=None,
                    invite_invalid=True,
                    invite_closed=bool(inv and not inv["is_active"]),
                )
            if u and u["role"] in ("admin", "kajur", "dosen"):
                notice = (
                    "Mode Pratinjau Dosen PA: mahasiswa dapat langsung mengisi formulir ini tanpa login."
                    if u["role"] == "dosen"
                    else "Mode Pratinjau Admin/Kajur: tautan aktif dan dapat langsung diisi mahasiswa tanpa login. Untuk mencoba mengisi sebagai responden, buka tautan ini di jendela Incognito/Private."
                )
                return render(
                    req,
                    "login.html",
                    u=u,
                    page="maba-form",
                    title="Pratinjau Tautan Undangan",
                    invite=dict(inv),
                    invite_preview=True,
                    invite_notice=notice,
                )
            if u and u["role"] == "mahasiswa":
                ident = owned(c, u, u["ref"])
                scope_txt = inv["target_scope"] or ""
                out_of_scope = (
                    ("2026" in scope_txt and "Baru" in scope_txt and ident["angkatan"] != 2026)
                    or ("2027" in scope_txt and "Baru" in scope_txt and ident["angkatan"] != 2027)
                    or ("2023" in scope_txt and not (2023 <= ident["angkatan"] <= 2025 and ident["status_mahasiswa"] == "aktif"))
                )
                if inv["form_mode"] == "prestasi":
                    flash(req, "Anda sudah masuk ke portal. Silakan laporkan prestasi Anda di halaman ini.")
                    return redirect("/prestasi-saya")
                if out_of_scope:
                    flash(req, f"Tautan undangan tersebut ditujukan untuk {scope_txt}. Anda tetap dapat mengisi minat langsung di halaman ini.")
                    return redirect("/minat-saya")
                req.session["t3_invite_source"] = "Tautan Undangan Minat"
                flash(req, "Silakan isi atau perbarui minat Anda melalui tautan undangan.")
                return redirect("/minat-saya")
        return render(
            req,
            "login.html",
            u=None,
            page="maba-form",
            title=inv["label"] or ("Formulir Lapor Prestasi TI UHO" if inv["form_mode"] == "prestasi" else "Formulir Minat & Bakat TI UHO"),
            invite=dict(inv),
            invite_invalid=False,
            invite_preview=False,
            maba_result=maba_result,
            maba_prestasi_result=maba_prestasi_result,
        )

    @router.post("/isi-minat/submit")
    @router.post("/maba-form/submit")
    async def maba_form_submit(req: Request):
        u = user(req)
        if u and u["role"] in ("admin", "kajur", "dosen"):
            raise HTTPException(400, "Sesi staf aktif. Gunakan jendela Incognito/Private untuk menguji kirim formulir sebagai mahasiswa.")
        f = await form(req)
        token = str(f.get("token", "")).strip()
        nim = str(f.get("nim", "")).strip().upper()
        nama_lengkap = str(f.get("nama_lengkap") or f.get("nama_mahasiswa") or "").strip()
        no_hp = _normalize_hp(str(f.get("no_hp", "")).strip())
        angkatan_raw = str(f.get("angkatan", "")).strip()
        kw = str(f.get("minat") or f.get("keyword_minat") or "").strip()
        prestasi_sma = str(f.get("prestasi_sma", "")).strip()
        if not token:
            raise HTTPException(400, "Token undangan tidak ditemukan.")
        if not nim or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim):
            raise HTTPException(400, "Masukkan NIM atau nomor registrasi yang valid (minimal 4 karakter huruf/angka).")
        if len(nama_lengkap) < 2 or len(nama_lengkap) > 160 or _is_empty_marker(nama_lengkap):
            raise HTTPException(400, "Masukkan nama lengkap yang valid.")
        if _is_empty_marker(kw) or len(kw) > 3000 or len(prestasi_sma) > 2000:
            raise HTTPException(400, "Minat wajib diisi dengan benar (tidak boleh kosong atau hanya tanda '-', maks. 3000 karakter).")

        _check_invite_rate(req, token)

        with connect() as c:
            ensure_topic_tables(c)
            inv, student_row, final_nim, final_name, final_cohort = _validate_invite_scope(c, token, nim, nama_lengkap, angkatan_raw)
            if inv["form_mode"] == "prestasi":
                raise HTTPException(400, "Tautan ini khusus untuk pelaporan prestasi.")
            existing_minat = c.execute(
                "SELECT nim, nama_mahasiswa, sumber_input FROM topic3_minat WHERE upper(nim)=?",
                (nim,),
            ).fetchone()
            has_account = c.execute(
                "SELECT 1 FROM users WHERE role='mahasiswa' AND upper(ref)=?",
                (nim,),
            ).fetchone()

            if student_row:
                if existing_minat and existing_minat["sumber_input"] == "Portal Mahasiswa":
                    raise HTTPException(400, "Minat untuk NIM ini sudah terdaftar lewat akun portal. Silakan login sebagai Mahasiswa untuk mengubahnya.")
                if has_account and existing_minat and existing_minat["sumber_input"] not in ("Simulasi", "Tautan Undangan Minat", ""):
                    raise HTTPException(400, "Minat untuk NIM ini sudah dikelola melalui akun portal. Silakan login sebagai Mahasiswa untuk memperbarui.")
            else:
                if existing_minat and existing_minat["nama_mahasiswa"] and not _name_matches(nama_lengkap, existing_minat["nama_mahasiswa"]):
                    raise HTTPException(400, "NIM tersebut sudah mengisi melalui tautan ini dengan nama berbeda.")

            kat, skor, recs, top_kw = preview_classify_text(kw, prestasi_sma)
            now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
            c.execute(
                """INSERT INTO topic3_minat(nim, nama_mahasiswa, angkatan, no_hp, keyword_minat, pengalaman_kuliah, minat_sma, prestasi_sma, kategori_utama, skor_kecocokan, distribusi_json, top_keywords_json, sumber_input, updated_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                   ON CONFLICT(nim) DO UPDATE SET
                     nama_mahasiswa=COALESCE(NULLIF(excluded.nama_mahasiswa,''), topic3_minat.nama_mahasiswa),
                     angkatan=excluded.angkatan,
                     no_hp=COALESCE(NULLIF(excluded.no_hp,''), topic3_minat.no_hp),
                     keyword_minat=excluded.keyword_minat,
                     prestasi_sma=excluded.prestasi_sma,
                     kategori_utama=excluded.kategori_utama,
                     skor_kecocokan=excluded.skor_kecocokan,
                     distribusi_json=excluded.distribusi_json,
                     top_keywords_json=excluded.top_keywords_json,
                     sumber_input='Tautan Undangan Minat',
                     updated_at=excluded.updated_at""",
                (
                    final_nim,
                    final_name,
                    final_cohort,
                    no_hp,
                    kw,
                    "",
                    "",
                    prestasi_sma,
                    kat,
                    skor,
                    json.dumps(recs, ensure_ascii=False),
                    json.dumps(top_kw, ensure_ascii=False),
                    "Tautan Undangan Minat",
                    now_iso,
                ),
            )
            sync_student_minat_score(c, final_nim)

        req.session["maba_form_result"] = {
            "nim": final_nim,
            "nama_mahasiswa": final_name,
            "angkatan": final_cohort,
            "keyword_minat": kw,
            "prestasi_sma": prestasi_sma,
            "kategori_utama": kat,
            "skor_kecocokan": skor,
            "top_keywords": top_kw,
            "recommendations": recs,
        }
        flash(req, f"Terima kasih, {final_name}! Minat & bakat Anda berhasil disimpan.")
        return redirect(f"/isi-minat?token={token}")

    @router.post("/lapor-prestasi/submit")
    @router.post("/maba-form/prestasi/submit")
    async def maba_form_prestasi_submit(req: Request):
        u = user(req)
        if u and u["role"] in ("admin", "kajur", "dosen"):
            raise HTTPException(400, "Sesi staf aktif. Gunakan jendela Incognito/Private untuk menguji kirim formulir sebagai mahasiswa.")
        f = await form(req)
        token = str(f.get("token", "")).strip()
        nim = str(f.get("nim", "")).strip().upper()
        nama_lengkap = str(f.get("nama_lengkap") or f.get("nama_mahasiswa") or "").strip()
        angkatan_raw = str(f.get("angkatan", "")).strip()
        if not token:
            raise HTTPException(400, "Token undangan tidak ditemukan.")
        if not nim or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim):
            raise HTTPException(400, "Masukkan NIM atau nomor registrasi yang valid (minimal 4 karakter huruf/angka).")
        if len(nama_lengkap) < 2 or len(nama_lengkap) > 160:
            raise HTTPException(400, "Masukkan nama lengkap yang valid.")
        pdata = _parse_prestasi_common(f)
        _check_invite_rate(req, token)

        st_file = await _save_t3_upload(f.get("file_surat_tugas"), "ST")
        bk_file = await _save_t3_upload(f.get("file_bukti_keikutsertaan"), "BK")
        sr_file = await _save_t3_upload(f.get("file_sertifikat"), "SR")
        link_val = pdata["link_bukti"]
        if not any([st_file, bk_file, sr_file, link_val]):
            raise HTTPException(400, "Lampirkan minimal satu bukti prestasi (unggah PDF/gambar atau tempel tautan bukti/publikasi).")
        now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")

        init_status = "Tercatat (Pra-Kuliah)" if pdata["jenjang"] == "Saat SMA" else "Menunggu Verifikasi Kajur"
        with connect() as c:
            ensure_topic_tables(c)
            inv, _, final_nim, final_name, final_cohort = _validate_invite_scope(c, token, nim, nama_lengkap, angkatan_raw)
            if _is_empty_marker(nama_lengkap):
                raise HTTPException(400, "Masukkan nama lengkap yang valid.")
            if inv["form_mode"] != "prestasi":
                raise HTTPException(400, "Tautan ini khusus untuk pengisian minat.")
            if pdata["jenjang"] != "Saat Kuliah":
                raise HTTPException(400, "Prestasi pra-kuliah dicatat melalui formulir Minat & Bakat, bukan Verifikasi Berkas Prestasi.")
            tahun = _validate_prestasi_date(pdata["waktu"], final_cohort)
            _ensure_no_duplicate_prestasi(c, final_nim, pdata["kegiatan"], pdata["capaian"], pdata["waktu"])
            sem = report_semester(f, pdata["jenjang"], final_cohort)
            c.execute(
                """INSERT INTO topic3_prestasi(nim,nama_mahasiswa,no_hp,angkatan,tahun,jenis_prestasi,tingkat,nama_kegiatan,tempat_pelaksanaan,waktu_kegiatan,prestasi_diraih,nama_pembimbing,jenjang_prestasi,surat_tugas,bukti_keikutsertaan,tautan_bukti,sertifikat,status_verifikasi,catatan_verifikasi,created_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    final_nim,
                    final_name,
                    pdata["no_hp"],
                    final_cohort,
                    tahun,
                    pdata["jenis"],
                    pdata["tingkat"],
                    pdata["kegiatan"],
                    pdata["tempat"],
                    pdata["waktu"],
                    pdata["capaian"],
                    pdata["pembimbing"],
                    pdata["jenjang"],
                    st_file,
                    bk_file,
                    link_val,
                    sr_file,
                    init_status,
                    "Dikirim via Tautan Undangan",
                    now_iso,
                ),
            )
            pid = c.execute("SELECT MAX(id) FROM topic3_prestasi WHERE nim=?", (final_nim,)).fetchone()[0]
            c.execute("INSERT INTO integrated_reports(id,semester) VALUES(?,?)", (pid, sem))

        req.session["maba_prestasi_result"] = {
            "nim": final_nim,
            "nama_mahasiswa": final_name,
            "angkatan": final_cohort,
            "nama_kegiatan": pdata["kegiatan"],
            "prestasi_diraih": pdata["capaian"],
            "tingkat": pdata["tingkat"],
            "status_verifikasi": init_status,
        }
        if init_status == "Tercatat (Pra-Kuliah)":
            flash(req, f"Terima kasih, {final_name}! Prestasi pra-kuliah berhasil dicatat.")
        else:
            flash(req, f"Terima kasih, {final_name}! Laporan prestasi berhasil dikirim dan menunggu verifikasi Kajur.")
        return redirect(f"/lapor-prestasi?token={token}")

    @router.post("/minat/save")
    async def minat_save(req: Request):
        u = user(req)
        if not u or u["role"] != "mahasiswa":
            raise HTTPException(403)
        f = await form(req)
        no_hp = _normalize_hp(str(f.get("no_hp", "")).strip())
        kw = str(f.get("minat") or f.get("keyword_minat") or "").strip()
        pengalaman = str(f.get("pengalaman_kuliah", "")).strip()
        minat_sma = str(f.get("minat_sma", "")).strip()
        prestasi_sma = str(f.get("prestasi_sma", "")).strip()
        if _is_empty_marker(kw) or len(kw)>3000 or any(len(x)>2000 for x in (pengalaman,minat_sma,prestasi_sma)):
            raise HTTPException(400, "Minat wajib diisi dengan benar (tidak boleh kosong atau '-', maks. 3000 karakter).")
        kat, skor, recs, top_kw = preview_classify_text(
            " ".join(x for x in (kw, pengalaman, minat_sma) if x), prestasi_sma
        )
        sumber_input = req.session.pop("t3_invite_source", None) or "Portal Mahasiswa"
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with connect() as c:
            ensure_topic_tables(c)
            c.execute(
                """INSERT INTO topic3_minat(nim,no_hp,keyword_minat,pengalaman_kuliah,minat_sma,prestasi_sma,kategori_utama,skor_kecocokan,distribusi_json,top_keywords_json,sumber_input,updated_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
                   ON CONFLICT(nim) DO UPDATE SET no_hp=excluded.no_hp,keyword_minat=excluded.keyword_minat,pengalaman_kuliah=excluded.pengalaman_kuliah,minat_sma=excluded.minat_sma,prestasi_sma=excluded.prestasi_sma,kategori_utama=excluded.kategori_utama,skor_kecocokan=excluded.skor_kecocokan,distribusi_json=excluded.distribusi_json,top_keywords_json=excluded.top_keywords_json,sumber_input=excluded.sumber_input,updated_at=excluded.updated_at""",
                (
                    u["ref"],
                    no_hp,
                    kw,
                    pengalaman,
                    minat_sma,
                    prestasi_sma,
                    kat,
                    skor,
                    json.dumps(recs, ensure_ascii=False),
                    json.dumps(top_kw, ensure_ascii=False),
                    sumber_input,
                    now,
                ),
            )
            sync_student_minat_score(c, u["ref"])
        flash(req, "Minat & rekomendasi berhasil diperbarui.")
        return redirect("/minat-saya")

    @router.post("/minat/admin/save")
    async def minat_admin_save(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        mode = str(f.get("mode", "create")).strip().lower()
        orig_nim = re.sub(r"\s+", "", str(f.get("orig_nim", "")).strip().upper())
        nim = re.sub(r"\s+", "", str(f.get("nim", "")).strip().upper())
        nama = str(f.get("nama_mahasiswa", "")).strip()
        ang_raw = str(f.get("angkatan", "")).strip()
        no_hp = _normalize_hp(str(f.get("no_hp", "")).strip())
        kw = str(f.get("minat") or f.get("keyword_minat") or "").strip()
        prestasi_sma = str(f.get("prestasi_sma", "")).strip()
        if not nim or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim):
            raise HTTPException(400, "NIM tidak valid (minimal 4 karakter huruf/angka tanpa spasi).")
        if _is_empty_marker(kw) or len(kw) > 3000 or len(prestasi_sma) > 2000:
            raise HTTPException(400, "Minat wajib diisi (tidak boleh hanya '-', maksimum 3000 karakter).")

        kat, skor, recs, top_kw = preview_classify_text(kw, prestasi_sma)
        now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with connect() as c:
            ensure_topic_tables(c)
            ident = c.execute("SELECT nim, cohort, data FROM students WHERE upper(nim)=?", (nim,)).fetchone()
            if ident:
                nim = ident["nim"]
                final_name = nama or json.loads(ident["data"])["nama_mahasiswa"]
                final_cohort = int(ang_raw) if ang_raw.isdigit() and 2018 <= int(ang_raw) <= 2035 else ident["cohort"]
            else:
                final_name = nama or nim
                final_cohort = int(ang_raw) if ang_raw.isdigit() and 2018 <= int(ang_raw) <= 2035 else _extract_year(nim)

            if mode == "edit" and orig_nim and orig_nim != nim:
                c.execute("DELETE FROM topic3_minat WHERE upper(nim)=?", (orig_nim,))

            existing = c.execute("SELECT sumber_input FROM topic3_minat WHERE upper(nim)=?", (nim,)).fetchone()
            sumber = existing["sumber_input"] if (mode == "edit" and existing and existing["sumber_input"]) else f"Input {u['role'].title()}"
            c.execute(
                """INSERT INTO topic3_minat(nim, nama_mahasiswa, angkatan, no_hp, keyword_minat, pengalaman_kuliah, minat_sma, prestasi_sma, kategori_utama, skor_kecocokan, distribusi_json, top_keywords_json, sumber_input, updated_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                   ON CONFLICT(nim) DO UPDATE SET
                     nama_mahasiswa=COALESCE(NULLIF(excluded.nama_mahasiswa,''), topic3_minat.nama_mahasiswa),
                     angkatan=excluded.angkatan,
                     no_hp=excluded.no_hp,
                     keyword_minat=excluded.keyword_minat,
                     prestasi_sma=excluded.prestasi_sma,
                     kategori_utama=excluded.kategori_utama,
                     skor_kecocokan=excluded.skor_kecocokan,
                     distribusi_json=excluded.distribusi_json,
                     top_keywords_json=excluded.top_keywords_json,
                     sumber_input=excluded.sumber_input,
                     updated_at=excluded.updated_at""",
                (nim, final_name, final_cohort, no_hp, kw, "", "", prestasi_sma, kat, skor, json.dumps(recs, ensure_ascii=False), json.dumps(top_kw, ensure_ascii=False), sumber, now_iso),
            )
            sync_student_minat_score(c, nim)
        flash(req, f"Data minat {nim} berhasil {'diperbarui' if mode == 'edit' else 'ditambahkan'}.")
        return redirect("/minat-bakat")

    @router.post("/minat/admin/delete")
    async def minat_admin_delete(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        nim = re.sub(r"\s+", "", str(f.get("nim", "")).strip().upper())
        if not nim:
            raise HTTPException(400, "NIM tidak ditemukan.")
        with connect() as c:
            ensure_topic_tables(c)
            c.execute("DELETE FROM topic3_minat WHERE upper(nim)=?", (nim,))
        flash(req, f"Data minat untuk {nim} telah dihapus.")
        return redirect("/minat-bakat")

    @router.post("/minat/admin/bulk-delete")
    async def minat_admin_bulk_delete(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        raw_nims = str(f.get("nims", ""))
        nims = []
        seen = set()
        for tok in raw_nims.split(","):
            n = re.sub(r"\s+", "", tok.strip().upper())
            if n and re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", n) and n not in seen:
                seen.add(n)
                nims.append(n)
        if not nims:
            raise HTTPException(400, "Pilih minimal satu data minat yang akan dihapus.")
        deleted = 0
        with connect() as c:
            ensure_topic_tables(c)
            for i in range(0, len(nims), 200):
                chunk = nims[i : i + 200]
                placeholders = ",".join("?" for _ in chunk)
                cur = c.execute(f"DELETE FROM topic3_minat WHERE upper(nim) IN ({placeholders})", chunk)
                deleted += cur.rowcount or 0
        flash(req, f"{deleted} data minat mahasiswa berhasil dihapus.")
        return redirect("/minat-bakat")

    @router.post("/minat/admin/clear-all")
    async def minat_admin_clear_all(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        confirm_text = str(f.get("confirm_text", "")).strip().upper()
        if confirm_text != "HAPUS":
            raise HTTPException(400, "Ketik HAPUS untuk mengonfirmasi pengosongan semua data minat.")
        with connect() as c:
            ensure_topic_tables(c)
            total = c.execute("SELECT COUNT(*) FROM topic3_minat").fetchone()[0]
            c.execute("DELETE FROM topic3_minat")
        flash(req, f"Seluruh {total} data minat berhasil dikosongkan. Data biodata induk mahasiswa tetap aman.")
        return redirect("/minat-bakat")

    @router.post("/minat/invite")
    async def minat_invite(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin","kajur"):
            raise HTTPException(403)
        f = await form(req)
        scope_target = str(f.get("target_scope", "Semua Mahasiswa TI")).strip()
        form_mode = "prestasi" if str(f.get("form_mode", "minat")).strip() == "prestasi" else "minat"
        default_lbl = "Formulir Lapor Prestasi TI UHO" if form_mode == "prestasi" else "Formulir Minat & Bakat TI UHO"
        label = str(f.get("label", default_lbl)).strip() or default_lbl
        prefix = "prestasi-" if form_mode == "prestasi" else "minat-"
        token = prefix + secrets.token_urlsafe(6).lower()
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with connect() as c:
            ensure_topic_tables(c)
            c.execute(
                "INSERT INTO topic3_invites(token,target_scope,label,created_by,is_active,created_at,form_mode) VALUES(?,?,?,?,?,?,?)",
                (token, scope_target, label, "Admin TI", 1, now, form_mode),
            )
        path = "/lapor-prestasi" if form_mode == "prestasi" else "/isi-minat"
        flash(req, f"Tautan formulir baru dibuat dan dibuka: {path}?token={token}")
        return redirect("/prestasi-detail" if form_mode == "prestasi" else "/minat-bakat")

    @router.post("/minat/invite/toggle")
    async def minat_invite_toggle(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin","kajur"):
            raise HTTPException(403)
        f = await form(req)
        token = str(f.get("token", "")).strip()
        if not token:
            raise HTTPException(400, "Token tautan tidak ditemukan.")
        with connect() as c:
            ensure_topic_tables(c)
            row = c.execute("SELECT token,is_active,COALESCE(form_mode,'minat') AS form_mode FROM topic3_invites WHERE token=?", (token,)).fetchone()
            if not row:
                raise HTTPException(404, "Tautan undangan tidak ditemukan.")
            raw_state = f.get("is_active")
            next_state = (
                1
                if str(raw_state) == "1"
                else 0
                if str(raw_state) == "0"
                else (0 if row["is_active"] else 1)
            )
            c.execute("UPDATE topic3_invites SET is_active=? WHERE token=?", (next_state, token))
        flash(
            req,
            "Tautan formulir dibuka (aktif) agar dapat diisi."
            if next_state
            else "Tautan formulir dimatikan (ditutup) sehingga tidak bisa diisi.",
        )
        return redirect("/prestasi-detail" if row["form_mode"] == "prestasi" else "/minat-bakat")

    @router.post("/minat/invite/close-all")
    async def minat_invite_close_all(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin","kajur"):
            raise HTTPException(403)
        f = await form(req)
        mode = str(f.get("form_mode", "")).strip()
        with connect() as c:
            ensure_topic_tables(c)
            if mode in ("minat", "prestasi"):
                c.execute("UPDATE topic3_invites SET is_active=0 WHERE COALESCE(form_mode,'minat')=?", (mode,))
            else:
                c.execute("UPDATE topic3_invites SET is_active=0")
        flash(req, "Semua tautan formulir prestasi dimatikan (ditutup)." if mode == "prestasi" else "Semua tautan pengisian minat telah dimatikan (ditutup).")
        return redirect("/prestasi-detail" if mode == "prestasi" else "/minat-bakat")

    @router.post("/minat/import-csv")
    async def minat_import_csv(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin","kajur"):
            raise HTTPException(403)
        f = await form(req)
        up = f.get("file")
        if not up or not getattr(up, "filename", None):
            raise HTTPException(400, "Pilih file CSV terlebih dahulu.")
        raw = await up.read()
        with connect() as c:
            n, skipped, mismatches = import_csv_minat_rows(c, raw, return_detail=True)
        msg = f"{n} data minat mahasiswa berhasil diimpor dari CSV."
        if skipped:
            msg += f" {skipped} baris dilewati."
        if mismatches:
            msg += " Nama tidak cocok NIM: " + "; ".join(mismatches[:3]) + ("..." if len(mismatches) > 3 else "")
        flash(req, msg)
        return redirect("/minat-bakat")

    @router.get("/minat/template-csv")
    def minat_template_csv(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin","kajur"):
            raise HTTPException(403)
        csv_txt = (
            "nim,nama_mahasiswa,angkatan,minat,prestasi_sma\n"
            'E1E122099,Contoh Mahasiswa TI,2022,"Design UI/UX, Pengembangan Game; Rohis",Juara 1 Lomba Desain Pelajar\n'
        )
        return StreamingResponse(
            iter(["\ufeff" + csv_txt]),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=template-minat-ti-uho.csv"},
        )

    @router.post("/minat/simulate")
    async def minat_simulate(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin","kajur"):
            raise HTTPException(403)
        f = await form(req)
        teks = str(f.get("teks", "")).strip()
        prs = str(f.get("prestasi_sma", "")).strip()
        if not teks:
            raise HTTPException(400, "Masukkan teks minat simulasi.")
        res = analyze_interest_tfidf(teks, prs)
        sim = {
            "teks": teks,
            "prestasi_sma": prs,
            "kategori_utama": res["fokus_utama"],
            "skor_kecocokan": res["skor_kecocokan"],
            "recommendations": res["recommendations"],
            "top_keywords": res["top_keywords"],
            "keyword_scores": res["keyword_scores"],
            "top_keyword_labels": [{"term": t, "label": format_term_label(t)} for t in res["top_keywords"]],
            "rekomendasi": build_recommendations(res["fokus_utama"], res["recommendations"]),
        }
        return redirect("/minat-simulasi?" + urlencode({"sim": json.dumps(sim, ensure_ascii=False)}))

    @router.get("/minat/export")
    def minat_export(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        with connect() as c:
            ctx = build_topic3_kajur_context(c, req.query_params)
        o = io.StringIO()
        w = csv.writer(o)
        safe = lambda x: "'" + x if isinstance(x, str) and x.startswith(("=", "+", "-", "@", "\t", "\r")) else x
        if ctx.get("view_mode") == "alumni":
            w.writerow(
                [
                    "Nama",
                    "NIM",
                    "Angkatan",
                    "Status",
                    "No. WA",
                    "Minat",
                    "Prestasi Sebelum Kuliah",
                    "Rekomendasi",
                    "Skor (%)",
                    "Kata Kunci Minat",
                    "Sumber Input",
                ]
            )
            for r in ctx.get("alumni_records") or []:
                pra_items = r.get("prestasi_sma_items") or []
                pra_str = "; ".join(pra_items) if pra_items else (r.get("prestasi_sma") or "")
                kw_labels = list(dict.fromkeys(x["label"] for x in (r.get("top_keyword_labels") or [])))
                recs = r.get("recommendations") or []
                rec_top = f"{recs[0]['kind']}: {recs[0]['name']}" if recs else ("Data belum cukup" if r.get("minat") else "")
                w.writerow(
                    [
                        safe(x)
                        for x in [
                            r["nama"],
                            r["nim"],
                            r["angkatan"],
                            r.get("status_mahasiswa") or "Lulus",
                            r["no_hp"],
                            r["minat"],
                            pra_str,
                            rec_top,
                            r["skor_kecocokan"] if r["skor_kecocokan"] is not None else "",
                            ", ".join(kw_labels),
                            r["sumber_input"],
                        ]
                    ]
                )
            return StreamingResponse(
                iter(["\ufeff" + o.getvalue()]),
                media_type="text/csv; charset=utf-8",
                headers={"Content-Disposition": "attachment; filename=arsip-minat-2022-ti-uho.csv"},
            )
        w.writerow(
            [
                "Nama",
                "NIM",
                "Angkatan",
                "No. WA",
                "Minat",
                "Prestasi Saat Kuliah",
                "Prestasi Sebelum Kuliah",
                "Rekomendasi",
                "Skor (%)",
                "Kata Kunci Minat",
                "Sumber Input",
                "Dosen PA",
            ]
        )
        for r in ctx["records"]:
            kul_str = "; ".join(
                f"{x['nama_kegiatan']} ({x['prestasi_diraih']}, {x['tingkat']}, {x['status_verifikasi']})"
                for x in (r.get("prestasi_kuliah") or [])
            )
            pra_items = r.get("prestasi_sma_items") or []
            pra_str = "; ".join(pra_items) if pra_items else (r.get("prestasi_sma") or "")
            kw_labels = list(dict.fromkeys(x["label"] for x in (r.get("top_keyword_labels") or [])))
            recs = r.get("recommendations") or []
            rec_top = f"{recs[0]['kind']}: {recs[0]['name']}" if recs else ("Data belum cukup" if r.get("minat") else "")
            w.writerow(
                [
                    safe(x)
                    for x in [
                        r["nama"],
                        r["nim"],
                        r["angkatan"],
                        r["no_hp"],
                        r["minat"],
                        kul_str,
                        pra_str,
                        rec_top,
                        r["skor_kecocokan"] if r["skor_kecocokan"] is not None else "",
                        ", ".join(kw_labels),
                        r["sumber_input"],
                        r["advisor"],
                    ]
                ]
            )
        return StreamingResponse(
            iter(["\ufeff" + o.getvalue()]),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=rekap-minat-ti-uho.csv"},
        )

    @router.get("/topic3-uploads/{fname}")
    def topic3_upload_file(req: Request, fname: str):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur", "mahasiswa"):
            raise HTTPException(403)
        safe_name = Path(fname).name
        p = UPLOAD_DIR_T3 / safe_name
        if not p.is_file():
            raise HTTPException(404, "Berkas bukti tidak ditemukan.")
        with connect() as c:
            rows=c.execute("SELECT nim FROM topic3_prestasi WHERE surat_tugas=? OR bukti_keikutsertaan=? OR sertifikat=?",(safe_name,safe_name,safe_name)).fetchall()
            if not rows or (u["role"]=="mahasiswa" and not any(r["nim"]==u["ref"] for r in rows)): raise HTTPException(404)
        disp = "attachment" if req.query_params.get("download") == "1" else "inline"
        return FileResponse(p, filename=safe_name, content_disposition_type=disp)

    @router.post("/prestasi-bukti/lapor")
    async def prestasi_lapor(req: Request):
        u = user(req)
        if not u or u["role"] != "mahasiswa":
            raise HTTPException(403)
        f = await form(req)
        no_hp = _normalize_hp(str(f.get("no_hp", "")).strip())
        jenis = str(f.get("jenis_prestasi", "Akademik")).strip()
        tingkat = str(f.get("tingkat", "Nasional")).strip()
        kegiatan = str(f.get("nama_kegiatan", "")).strip()
        tempat = str(f.get("tempat_pelaksanaan", "")).strip()
        waktu = str(f.get("waktu_kegiatan", "")).strip()
        capaian = str(f.get("prestasi_diraih", "")).strip()
        pembimbing = str(f.get("nama_pembimbing", "")).strip()
        jenjang = str(f.get("jenjang_prestasi", "Saat Kuliah")).strip()
        if jenjang.casefold() in ("saat sma", "sma", "pra-kuliah", "pra kuliah", "sebelum kuliah"):
            raise HTTPException(400, "Prestasi sebelum kuliah (Pra-Kuliah) diisi pada menu Minat Saya, bukan Lapor Prestasi Kuliah.")
        jenjang = "Saat Kuliah"
        init_status = "Menunggu Verifikasi Kajur"
        link_bukti = str(f.get("link_bukti_keikutsertaan", "")).strip()
        if _is_empty_marker(kegiatan) or _is_empty_marker(tempat) or _is_empty_marker(waktu) or _is_empty_marker(capaian):
            raise HTTPException(400, "Lengkapi kolom wajib laporan prestasi (tidak boleh kosong atau hanya tanda '-').")
        st_file = await _save_t3_upload(f.get("file_surat_tugas"), "ST")
        bk_file = await _save_t3_upload(f.get("file_bukti_keikutsertaan"), "BK")
        sr_file = await _save_t3_upload(f.get("file_sertifikat"), "SR")
        if link_bukti and not link_bukti.startswith(("https://","http://")): raise HTTPException(400,"Tautan bukti harus HTTP/HTTPS.")
        if not _has_real_evidence(st_file, bk_file, sr_file, link_bukti):
            raise HTTPException(400, "Lampirkan minimal satu bukti prestasi (unggah PDF/gambar atau tempel tautan bukti/publikasi).")
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with connect() as c:
            ensure_topic_tables(c)
            st = owned(c, u, u["ref"])
            tahun = _validate_prestasi_date(waktu, int(st["angkatan"] or 0))
            _ensure_no_duplicate_prestasi(c, u["ref"], kegiatan, capaian, waktu)
            nama = st["nama_mahasiswa"]
            sem=report_semester(f,jenjang,st["angkatan"])
            c.execute(
                """INSERT INTO topic3_prestasi(nim,nama_mahasiswa,no_hp,angkatan,tahun,jenis_prestasi,tingkat,nama_kegiatan,tempat_pelaksanaan,waktu_kegiatan,prestasi_diraih,nama_pembimbing,jenjang_prestasi,surat_tugas,bukti_keikutsertaan,tautan_bukti,sertifikat,status_verifikasi,catatan_verifikasi,created_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    u["ref"],
                    nama,
                    no_hp,
                    st["angkatan"],
                    tahun,
                    jenis,
                    tingkat,
                    kegiatan,
                    tempat,
                    waktu,
                    capaian,
                    pembimbing,
                    jenjang,
                    st_file,
                    bk_file,
                    link_bukti,
                    sr_file,
                    init_status,
                    "",
                    now,
                ),
            )
            pid=c.execute("SELECT MAX(id) FROM topic3_prestasi WHERE nim=?",(u["ref"],)).fetchone()[0]
            c.execute("INSERT INTO integrated_reports(id,semester) VALUES(?,?)",(pid,sem))
        flash(req, "Prestasi pra-kuliah berhasil dicatat sebagai riwayat awal." if init_status == "Tercatat (Pra-Kuliah)" else "Laporan prestasi terkirim dan menunggu verifikasi.")
        return redirect("/prestasi-saya")

    @router.post("/prestasi-bukti/{pid}/edit")
    async def prestasi_edit(req: Request, pid: int):
        u = user(req)
        if not u or u["role"] != "mahasiswa":
            raise HTTPException(403)
        f = await form(req)
        no_hp = _normalize_hp(str(f.get("no_hp", "")).strip())
        jenis = str(f.get("jenis_prestasi", "Akademik")).strip()
        tingkat = str(f.get("tingkat", "Nasional")).strip()
        kegiatan = str(f.get("nama_kegiatan", "")).strip()
        tempat = str(f.get("tempat_pelaksanaan", "")).strip()
        waktu = str(f.get("waktu_kegiatan", "")).strip()
        capaian = str(f.get("prestasi_diraih", "")).strip()
        pembimbing = str(f.get("nama_pembimbing", "")).strip()
        jenjang = str(f.get("jenjang_prestasi", "Saat Kuliah")).strip()
        if jenjang.casefold() in ("saat sma", "sma", "pra-kuliah", "pra kuliah", "sebelum kuliah"):
            raise HTTPException(400, "Prestasi sebelum kuliah (Pra-Kuliah) diisi pada menu Minat Saya.")
        jenjang = "Saat Kuliah"
        next_status = "Menunggu Verifikasi Kajur"
        link_bukti = str(f.get("link_bukti_keikutsertaan", "")).strip()
        if _is_empty_marker(kegiatan) or _is_empty_marker(tempat) or _is_empty_marker(waktu) or _is_empty_marker(capaian):
            raise HTTPException(400, "Lengkapi kolom wajib laporan prestasi (tidak boleh kosong atau hanya tanda '-').")
        with connect() as c:
            ensure_topic_tables(c)
            row = c.execute("SELECT * FROM topic3_prestasi WHERE id=? AND nim=?", (pid, u["ref"])).fetchone()
            if not row:
                raise HTTPException(404, "Laporan prestasi tidak ditemukan.")
            if row["status_verifikasi"] == "Terverifikasi Kajur":
                raise HTTPException(403, "Prestasi yang sudah terverifikasi Kajur tidak dapat diubah.")
            tahun = _validate_prestasi_date(waktu, int(row["angkatan"] or 0))
            _ensure_no_duplicate_prestasi(c, u["ref"], kegiatan, capaian, waktu, exclude_pid=pid)
            st_file = await _save_t3_upload(f.get("file_surat_tugas"), "ST") or row["surat_tugas"]
            bk_new = await _save_t3_upload(f.get("file_bukti_keikutsertaan"), "BK")
            old_bk = "" if str(row["bukti_keikutsertaan"] or "").startswith("http") else (row["bukti_keikutsertaan"] or "")
            bk_file = bk_new or old_bk
            sr_file = await _save_t3_upload(f.get("file_sertifikat"), "SR") or row["sertifikat"]
            if link_bukti and not link_bukti.startswith(("https://","http://")): raise HTTPException(400,"Tautan tidak valid.")
            old_link = row["tautan_bukti"] if "tautan_bukti" in row.keys() else ""
            if not old_link and str(row["bukti_keikutsertaan"] or "").startswith("http"):
                old_link = row["bukti_keikutsertaan"]
            final_link = link_bukti if "link_bukti_keikutsertaan" in f else (old_link or "")
            if not any([st_file, bk_file, sr_file, final_link]):
                raise HTTPException(400, "Lampirkan minimal satu bukti prestasi (unggah PDF/gambar atau tempel tautan bukti/publikasi).")
            c.execute(
                """UPDATE topic3_prestasi
                   SET no_hp=?,tahun=?,jenis_prestasi=?,tingkat=?,nama_kegiatan=?,tempat_pelaksanaan=?,waktu_kegiatan=?,prestasi_diraih=?,nama_pembimbing=?,jenjang_prestasi=?,surat_tugas=?,bukti_keikutsertaan=?,tautan_bukti=?,sertifikat=?,status_verifikasi=?,catatan_verifikasi=''
                   WHERE id=? AND nim=?""",
                (
                    no_hp,
                    tahun,
                    jenis,
                    tingkat,
                    kegiatan,
                    tempat,
                    waktu,
                    capaian,
                    pembimbing,
                    jenjang,
                    st_file,
                    bk_file,
                    final_link,
                    sr_file,
                    next_status,
                    pid,
                    u["ref"],
                ),
            )
            sem=report_semester(f,jenjang,row["angkatan"])
            c.execute("INSERT INTO integrated_reports(id,semester) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET semester=excluded.semester",(pid,sem))
        flash(req, f"Prestasi pra-kuliah #{pid} berhasil diperbarui." if next_status == "Tercatat (Pra-Kuliah)" else f"Laporan prestasi #{pid} berhasil diperbarui dan menunggu verifikasi.")
        return redirect("/prestasi-saya")

    @router.post("/prestasi-bukti/{pid}/delete")
    async def prestasi_delete(req: Request, pid: int):
        u = user(req)
        if not u or u["role"] != "mahasiswa":
            raise HTTPException(403)
        await form(req)
        with connect() as c:
            ensure_topic_tables(c)
            row = c.execute("SELECT id,status_verifikasi FROM topic3_prestasi WHERE id=? AND nim=?", (pid, u["ref"])).fetchone()
            if not row:
                raise HTTPException(404, "Laporan prestasi tidak ditemukan.")
            if row["status_verifikasi"] == "Terverifikasi Kajur":
                raise HTTPException(403, "Prestasi yang sudah terverifikasi Kajur tidak dapat dihapus.")
            c.execute("DELETE FROM integrated_reports WHERE id=?",(pid,))
            c.execute("DELETE FROM topic3_prestasi WHERE id=? AND nim=?", (pid, u["ref"]))
        flash(req, f"Laporan prestasi #{pid} telah dihapus.")
        return redirect("/prestasi-saya")

    @router.post("/prestasi-bukti/{pid}/verify")
    async def prestasi_verify(req: Request, pid: int):
        u = user(req)
        if not u or u["role"] not in ("admin","kajur"):
            raise HTTPException(403)
        f = await form(req)
        status = str(f.get("status", "Terverifikasi Kajur" if u["role"]=="kajur" else "Terverifikasi Admin Prodi")).strip()
        catatan = str(f.get("catatan", "")).strip()
        if status not in ("Terverifikasi Kajur", "Terverifikasi Admin Prodi", "Tercatat (Pra-Kuliah)", "Ditolak", "Menunggu Verifikasi Kajur"):
            raise HTTPException(400)
        if status == "Terverifikasi Kajur" and u["role"] != "kajur":
            status = "Terverifikasi Admin Prodi"
        with connect() as c:
            ensure_topic_tables(c)
            row=c.execute("SELECT * FROM topic3_prestasi WHERE id=?",(pid,)).fetchone()
            if not row: raise HTTPException(404)
            lock_student(c,row["nim"])
            row=c.execute("SELECT * FROM topic3_prestasi WHERE id=?",(pid,)).fetchone()
            if row["status_verifikasi"] in ("Terverifikasi Kajur","Terverifikasi Admin Prodi"): raise HTTPException(409,"Laporan telah terkunci.")
            if status.startswith("Terverifikasi"):
                if not _has_real_evidence(row["surat_tugas"], row["bukti_keikutsertaan"], row["tautan_bukti"], row["sertifikat"]) or _is_empty_marker(row["tempat_pelaksanaan"]):
                    raise HTTPException(400, "Status Terverifikasi wajib melampirkan minimal 1 bukti dan mengisi tempat/penyelenggara.")
                sync_report(c,dict(row))
            c.execute("UPDATE topic3_prestasi SET status_verifikasi=?,catatan_verifikasi=? WHERE id=?", (status, catatan, pid))
            sync_student_minat_score(c, row["nim"])
        flash(req, f"Status prestasi #{pid} diperbarui: {status}.")
        return redirect("/prestasi-detail")

    @router.post("/prestasi-bukti/admin/create")
    async def prestasi_admin_create(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        nim = re.sub(r"\s+", "", str(f.get("nim", "")).strip().upper())
        nama_in = str(f.get("nama_mahasiswa", "")).strip()
        ang_raw = str(f.get("angkatan", "")).strip()
        if not nim or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim):
            raise HTTPException(400, "NIM tidak valid (minimal 4 karakter huruf/angka tanpa spasi).")
        pdata = _parse_prestasi_common(f)
        if pdata["jenjang"] != "Saat Kuliah":
            raise HTTPException(400, "Prestasi pra-kuliah dicatat melalui menu Pemetaan Minat & Bakat.")
        status = str(f.get("status_verifikasi", "Terverifikasi Kajur" if u["role"] == "kajur" else "Terverifikasi Admin Prodi")).strip()
        if status not in ("Menunggu Verifikasi Kajur", "Terverifikasi Kajur", "Terverifikasi Admin Prodi", "Ditolak"):
            status = "Menunggu Verifikasi Kajur"
        if status == "Terverifikasi Kajur" and u["role"] != "kajur":
            status = "Terverifikasi Admin Prodi"
        catatan = str(f.get("catatan_verifikasi", "")).strip()

        st_file = await _save_t3_upload(f.get("file_surat_tugas"), "ST")
        bk_file = await _save_t3_upload(f.get("file_bukti_keikutsertaan"), "BK")
        sr_file = await _save_t3_upload(f.get("file_sertifikat"), "SR")
        link_val = pdata["link_bukti"]
        if status.startswith("Terverifikasi") and (not _has_real_evidence(st_file, bk_file, sr_file, link_val) or _is_empty_marker(pdata["tempat"])):
            raise HTTPException(400, "Status Terverifikasi wajib melampirkan minimal 1 bukti dan mengisi tempat/penyelenggara.")
        now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")

        with connect() as c:
            ensure_topic_tables(c)
            ident = c.execute("SELECT nim, cohort, data FROM students WHERE upper(nim)=?", (nim,)).fetchone()
            if ident:
                nim = ident["nim"]
                final_name = nama_in or json.loads(ident["data"])["nama_mahasiswa"]
                final_cohort = int(ang_raw) if ang_raw.isdigit() and 2018 <= int(ang_raw) <= 2035 else ident["cohort"]
            else:
                final_name = nama_in or nim
                final_cohort = int(ang_raw) if ang_raw.isdigit() and 2018 <= int(ang_raw) <= 2035 else _extract_year(nim)
            tahun = _validate_prestasi_date(pdata["waktu"], final_cohort)
            _ensure_no_duplicate_prestasi(c, nim, pdata["kegiatan"], pdata["capaian"], pdata["waktu"])
            sem = report_semester(f, pdata["jenjang"], final_cohort)
            c.execute(
                """INSERT INTO topic3_prestasi(nim,nama_mahasiswa,no_hp,angkatan,tahun,jenis_prestasi,tingkat,nama_kegiatan,tempat_pelaksanaan,waktu_kegiatan,prestasi_diraih,nama_pembimbing,jenjang_prestasi,surat_tugas,bukti_keikutsertaan,tautan_bukti,sertifikat,status_verifikasi,catatan_verifikasi,created_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    nim, final_name, pdata["no_hp"], final_cohort, tahun,
                    pdata["jenis"], pdata["tingkat"], pdata["kegiatan"], pdata["tempat"],
                    pdata["waktu"], pdata["capaian"], pdata["pembimbing"], pdata["jenjang"],
                    st_file, bk_file, link_val, sr_file, status, catatan, now_iso,
                ),
            )
            pid = c.execute("SELECT MAX(id) FROM topic3_prestasi WHERE nim=?", (nim,)).fetchone()[0]
            c.execute("INSERT INTO integrated_reports(id,semester) VALUES(?,?)", (pid, sem))
            if status.startswith("Terverifikasi"):
                row_db = c.execute("SELECT * FROM topic3_prestasi WHERE id=?", (pid,)).fetchone()
                if row_db:
                    sync_report(c, dict(row_db))
            sync_student_minat_score(c, nim)
        flash(req, f"Data prestasi untuk {nim} berhasil ditambahkan.")
        return redirect("/prestasi-detail")

    @router.post("/prestasi-bukti/{pid}/admin-edit")
    async def prestasi_admin_edit(req: Request, pid: int):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        nim_in = re.sub(r"\s+", "", str(f.get("nim", "")).strip().upper())
        nama_in = str(f.get("nama_mahasiswa", "")).strip()
        ang_raw = str(f.get("angkatan", "")).strip()
        pdata = _parse_prestasi_common(f)
        status = str(f.get("status_verifikasi", "")).strip()
        catatan = str(f.get("catatan_verifikasi", "")).strip()

        with connect() as c:
            ensure_topic_tables(c)
            row = c.execute("SELECT * FROM topic3_prestasi WHERE id=?", (pid,)).fetchone()
            if not row:
                raise HTTPException(404, "Laporan prestasi tidak ditemukan.")
            nim = nim_in if nim_in and re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim_in) else row["nim"]
            final_name = nama_in or row["nama_mahasiswa"]
            final_cohort = int(ang_raw) if ang_raw.isdigit() and 2018 <= int(ang_raw) <= 2035 else row["angkatan"]
            if not status or status not in ("Menunggu Verifikasi Kajur", "Terverifikasi Kajur", "Terverifikasi Admin Prodi", "Tercatat (Pra-Kuliah)", "Ditolak"):
                status = row["status_verifikasi"]
            if status == "Terverifikasi Kajur" and u["role"] != "kajur":
                status = "Terverifikasi Admin Prodi"

            st_file = await _save_t3_upload(f.get("file_surat_tugas"), "ST") or row["surat_tugas"]
            bk_new = await _save_t3_upload(f.get("file_bukti_keikutsertaan"), "BK")
            old_bk = "" if str(row["bukti_keikutsertaan"] or "").startswith("http") else (row["bukti_keikutsertaan"] or "")
            bk_file = bk_new or old_bk
            sr_file = await _save_t3_upload(f.get("file_sertifikat"), "SR") or row["sertifikat"]
            old_link = row["tautan_bukti"] if "tautan_bukti" in row.keys() else ""
            if not old_link and str(row["bukti_keikutsertaan"] or "").startswith("http"):
                old_link = row["bukti_keikutsertaan"]
            link_val = pdata["link_bukti"] if "link_bukti_keikutsertaan" in f else (old_link or "")
            if pdata["jenjang"] != "Saat Kuliah":
                raise HTTPException(400, "Prestasi pra-kuliah dicatat melalui menu Pemetaan Minat & Bakat.")
            tahun = _validate_prestasi_date(pdata["waktu"], final_cohort)
            _ensure_no_duplicate_prestasi(c, nim, pdata["kegiatan"], pdata["capaian"], pdata["waktu"], exclude_pid=pid)
            if status.startswith("Terverifikasi") and (not _has_real_evidence(st_file, bk_file, sr_file, link_val) or _is_empty_marker(pdata["tempat"])):
                raise HTTPException(400, "Status Terverifikasi wajib melampirkan minimal 1 bukti dan mengisi tempat/penyelenggara.")
            sem = report_semester(f, pdata["jenjang"], final_cohort)

            unsync_report(c, pid, row["nim"])
            c.execute(
                """UPDATE topic3_prestasi
                   SET nim=?,nama_mahasiswa=?,no_hp=?,angkatan=?,tahun=?,jenis_prestasi=?,tingkat=?,nama_kegiatan=?,tempat_pelaksanaan=?,waktu_kegiatan=?,prestasi_diraih=?,nama_pembimbing=?,jenjang_prestasi=?,surat_tugas=?,bukti_keikutsertaan=?,tautan_bukti=?,sertifikat=?,status_verifikasi=?,catatan_verifikasi=?
                   WHERE id=?""",
                (
                    nim, final_name, pdata["no_hp"], final_cohort, tahun,
                    pdata["jenis"], pdata["tingkat"], pdata["kegiatan"], pdata["tempat"],
                    pdata["waktu"], pdata["capaian"], pdata["pembimbing"], pdata["jenjang"],
                    st_file, bk_file, link_val, sr_file, status, catatan, pid,
                ),
            )
            c.execute("INSERT INTO integrated_reports(id,semester) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET semester=excluded.semester", (pid, sem))
            if status.startswith("Terverifikasi"):
                row_db = c.execute("SELECT * FROM topic3_prestasi WHERE id=?", (pid,)).fetchone()
                if row_db:
                    sync_report(c, dict(row_db))
            sync_student_minat_score(c, nim)
        flash(req, f"Data prestasi #{pid} berhasil diperbarui.")
        return redirect("/prestasi-detail")

    @router.post("/prestasi-bukti/{pid}/admin-delete")
    async def prestasi_admin_delete(req: Request, pid: int):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        await form(req)
        with connect() as c:
            ensure_topic_tables(c)
            row = c.execute("SELECT id,nim FROM topic3_prestasi WHERE id=?", (pid,)).fetchone()
            if not row:
                raise HTTPException(404, "Laporan prestasi tidak ditemukan.")
            unsync_report(c, pid, row["nim"])
            c.execute("DELETE FROM integrated_reports WHERE id=?", (pid,))
            c.execute("DELETE FROM topic3_prestasi WHERE id=?", (pid,))
            sync_student_minat_score(c, row["nim"])
        flash(req, f"Data prestasi #{pid} telah dihapus.")
        return redirect("/prestasi-detail")

    @router.post("/prestasi-bukti/admin-bulk-delete")
    async def prestasi_admin_bulk_delete(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        raw_ids = str(f.get("ids", ""))
        pids: list[int] = []
        seen: set[int] = set()
        for tok in raw_ids.split(","):
            tok = tok.strip()
            if tok.isdigit():
                val = int(tok)
                if val > 0 and val not in seen:
                    seen.add(val)
                    pids.append(val)
        if not pids:
            raise HTTPException(400, "Pilih minimal satu data prestasi yang akan dihapus.")
        deleted = 0
        with connect() as c:
            ensure_topic_tables(c)
            for pid in pids:
                row = c.execute("SELECT id,nim FROM topic3_prestasi WHERE id=?", (pid,)).fetchone()
                if not row:
                    continue
                unsync_report(c, pid, row["nim"])
                c.execute("DELETE FROM integrated_reports WHERE id=?", (pid,))
                c.execute("DELETE FROM topic3_prestasi WHERE id=?", (pid,))
                deleted += 1
        flash(req, f"{deleted} data prestasi berhasil dihapus.")
        return redirect("/prestasi-detail")

    @router.post("/prestasi-bukti/admin-clear-all")
    async def prestasi_admin_clear_all(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        confirm_text = str(f.get("confirm_text", "")).strip().upper()
        if confirm_text != "HAPUS":
            raise HTTPException(400, "Ketik HAPUS untuk mengonfirmasi pengosongan semua data prestasi.")
        with connect() as c:
            ensure_topic_tables(c)
            rows = c.execute("SELECT id, nim FROM topic3_prestasi").fetchall()
            total = len(rows)
            raw_nims = sorted({r["nim"] for r in rows})
            affected_nims = [n for n in raw_nims if c.execute("SELECT 1 FROM students WHERE nim=?", (n,)).fetchone()]
            aids = [
                r["achievement_id"]
                for r in c.execute("SELECT achievement_id FROM integrated_reports WHERE achievement_id LIKE 't3-%'").fetchall()
            ]
            for i in range(0, len(aids), 200):
                chunk = aids[i : i + 200]
                ph = ",".join("?" for _ in chunk)
                c.execute(f"DELETE FROM achievement_details WHERE id IN ({ph})", chunk)
                c.execute(f"DELETE FROM achievement_seed_metadata WHERE id IN ({ph})", chunk)
                c.execute(f"DELETE FROM achievements WHERE source='lokal' AND id IN ({ph})", chunk)
            c.execute("DELETE FROM integrated_reports")
            c.execute("DELETE FROM topic3_prestasi")
            if affected_nims:
                recalculate(c, affected_nims)
        flash(req, f"Seluruh {total} laporan prestasi berhasil dikosongkan.")
        return redirect("/prestasi-detail")

    @router.post("/prestasi-bukti/import-csv")
    async def prestasi_import_csv(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        up = f.get("file")
        if not up or not getattr(up, "filename", None):
            raise HTTPException(400, "Pilih file CSV prestasi terlebih dahulu.")
        raw = await up.read(5 * 1024 * 1024 + 1)
        if not raw or len(raw) > 5 * 1024 * 1024:
            raise HTTPException(400, "File CSV kosong atau melebihi 5 MB.")
        with connect() as c:
            created, skipped, mismatches = import_csv_prestasi_rows(c, raw, actor_role=u["role"], sync_fn=sync_report, return_detail=True)
        msg = f"Impor CSV prestasi selesai: {created} ditambahkan"
        if skipped:
            msg += f", {skipped} baris dilewati (duplikat/tidak lengkap/salah NIM)"
        if mismatches:
            msg += ". Nama tidak cocok NIM: " + "; ".join(mismatches[:3]) + ("..." if len(mismatches) > 3 else "")
        flash(req, msg + ".")
        return redirect("/prestasi-detail")

    @router.get("/prestasi-bukti/template-csv")
    def prestasi_template_csv(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        csv_txt = (
            "nim,nama_mahasiswa,angkatan,semester,tahun,jenjang_prestasi,jenis_prestasi,tingkat,nama_kegiatan,tempat_pelaksanaan,waktu_kegiatan,prestasi_diraih,nama_pembimbing,bukti_keikutsertaan,status_verifikasi\n"
            'E1E124045,Muhammad Rizky Yamin,2024,5,2026,Saat Kuliah,Akademik,Nasional,"Program Kreativitas Mahasiswa (PKM) 2026",Belmawa Diktisaintek,2026,Finalis,"Rizal Adi Saputra, S.T., M.Kom",https://drive.google.com/,Terverifikasi Kajur\n'
        )
        return StreamingResponse(
            iter(["\ufeff" + csv_txt]),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=template-prestasi-ti-uho.csv"},
        )

    @router.get("/prestasi-bukti/export")
    def prestasi_export(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        with connect() as c:
            ctx = build_topic3_prestasi_kajur(c, req.query_params)
        o = io.StringIO()
        w = csv.writer(o)
        safe = lambda x: "'" + x if isinstance(x, str) and x.startswith(("=", "+", "-", "@", "\t", "\r")) else x
        ev_str = lambda rep: "; ".join(
            v
            for v in [
                rep.get("tautan_bukti", ""),
                rep.get("surat_tugas", ""),
                rep.get("bukti_keikutsertaan", ""),
                rep.get("sertifikat", ""),
            ]
            if v
        )
        if ctx.get("view_mode") == "alumni":
            w.writerow(["Nama", "NIM", "Angkatan", "Tahun", "Jenis", "Tingkat", "Nama Kegiatan", "Capaian", "Berkas Bukti"])
            for r in ctx.get("alumni_rows") or []:
                w.writerow(
                    [
                        safe(x)
                        for x in [
                            r["nama_mahasiswa"],
                            r["nim"],
                            r["angkatan"],
                            r.get("tahun") or "",
                            r.get("jenis_prestasi") or "",
                            r.get("tingkat") or "",
                            r.get("nama_kegiatan") or "",
                            r.get("prestasi_diraih") or "",
                            ev_str(r) or "—",
                        ]
                    ]
                )
            return StreamingResponse(
                iter(["\ufeff" + o.getvalue()]),
                media_type="text/csv; charset=utf-8",
                headers={"Content-Disposition": "attachment; filename=arsip-prestasi-alumni-2017-2021.csv"},
            )
        if ctx.get("view_mode") == "mahasiswa":
            w.writerow(["Nama", "NIM", "Angkatan", "Prestasi", "Tingkat", "Berkas Bukti", "Status"])
            for s in ctx["student_rows"]:
                lat = s.get("latest") or {}
                prs_txt = f"{lat.get('nama_kegiatan') or '—'} ({s['total']} prestasi · {lat.get('prestasi_diraih') or ''})"
                tkt_txt = f"{s.get('highest_tingkat') or '—'}" + (f" ({s['highest_year']})" if s.get("highest_year") else "")
                all_ev = "; ".join(filter(None, (ev_str(rep) for rep in (s.get("reports") or []))))
                if s.get("menunggu_count", 0) > 0:
                    st_lbl = "Menunggu" if (s["menunggu_count"] == 1 and s["total"] == 1) else f"Menunggu ({s['menunggu_count']})"
                elif s.get("terverifikasi_count", 0) > 0:
                    st_lbl = "Terverifikasi"
                else:
                    st_lbl = "Ditolak"
                w.writerow([safe(x) for x in [s["nama_mahasiswa"], s["nim"], s["angkatan"], prs_txt, tkt_txt, all_ev or "—", st_lbl]])
        else:
            w.writerow(["Nama", "NIM", "Angkatan", "Kegiatan", "Tingkat", "Berkas Bukti", "Status"])
            for r in ctx["rows"]:
                keg_txt = f"{r['nama_kegiatan']} · {r['prestasi_diraih']} ({r.get('waktu_kegiatan') or r.get('tahun') or ''})"
                tkt_txt = f"{r['tingkat']} · {r['jenis_prestasi']}" + (f" · Sem {r['semester']}" if r.get("semester") else "")
                st_raw = str(r.get("status_verifikasi") or "")
                st_lbl = "Terverifikasi" if st_raw.startswith("Terverifikasi") else ("Menunggu" if st_raw.startswith("Menunggu") else "Ditolak")
                w.writerow([safe(x) for x in [r["nama_mahasiswa"], r["nim"], r["angkatan"], keg_txt, tkt_txt, ev_str(r) or "—", st_lbl]])
        return StreamingResponse(
            iter(["\ufeff" + o.getvalue()]),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=rekap-prestasi-ti-uho.csv"},
        )

    def _parse_beasiswa_fields(f, require_identity: bool = True):
        nim = re.sub(r"\s+", "", str(f.get("nim", "")).strip().upper())
        nama = str(f.get("nama_mahasiswa", "")).strip()
        beasiswa = str(f.get("nama_beasiswa", "")).strip()
        penyelenggara = str(f.get("penyelenggara", "")).strip()
        tm_raw = str(f.get("tahun_mulai", "")).strip()
        ts_raw = str(f.get("tahun_selesai", "")).strip()
        besaran_digits = re.sub(r"\D", "", str(f.get("besaran_per_tahun", "0")))
        if require_identity and (not nim or not nama or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim)):
            raise HTTPException(400, "Isi NIM dan Nama Mahasiswa dengan format yang valid.")
        if not beasiswa or beasiswa in ("-", "—") or not penyelenggara or penyelenggara in ("-", "—"):
            raise HTTPException(400, "Nama Beasiswa dan Penyelenggara wajib diisi.")
        if not tm_raw.isdigit() or not (2015 <= int(tm_raw) <= 2035):
            raise HTTPException(400, "Tahun Menerima harus berupa tahun valid (2015–2035).")
        tahun_mulai = int(tm_raw)
        tahun_selesai = None
        if ts_raw:
            if not ts_raw.isdigit() or not (tahun_mulai <= int(ts_raw) <= 2040):
                raise HTTPException(400, "Tahun Selesai harus lebih besar atau sama dengan Tahun Menerima.")
            tahun_selesai = int(ts_raw)
        besaran = int(besaran_digits) if besaran_digits else 0
        return nim, nama, beasiswa, penyelenggara, tahun_mulai, tahun_selesai, besaran

    @router.post("/beasiswa/save")
    async def beasiswa_admin_save(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        mode = str(f.get("mode", "create")).strip()
        nim, nama, beasiswa, penyelenggara, tm, ts, besaran = _parse_beasiswa_fields(f, require_identity=True)
        now_ts = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with connect() as c:
            ensure_topic_tables(c)
            st_row = c.execute("SELECT nim, data FROM students WHERE upper(nim)=?", (nim,)).fetchone()
            if st_row:
                nim = st_row["nim"]
                nama = json.loads(st_row["data"]).get("nama_mahasiswa", nama)
            if mode == "edit":
                bid = str(f.get("id", "")).strip()
                if not bid.isdigit():
                    raise HTTPException(400, "ID beasiswa tidak valid.")
                dup = c.execute(
                    "SELECT id FROM topic3_beasiswa WHERE upper(nim)=? AND lower(nama_beasiswa)=lower(?) AND tahun_mulai=? AND id<>?",
                    (nim, beasiswa, tm, int(bid)),
                ).fetchone()
                if dup:
                    raise HTTPException(400, "Data beasiswa yang sama pada tahun tersebut sudah tercatat.")
                c.execute(
                    """UPDATE topic3_beasiswa
                       SET nim=?, nama_mahasiswa=?, nama_beasiswa=?, penyelenggara=?, tahun_mulai=?, tahun_selesai=?, besaran_per_tahun=?
                       WHERE id=?""",
                    (nim, nama, beasiswa, penyelenggara, tm, ts, besaran, int(bid)),
                )
                flash(req, f"Data beasiswa {nama} berhasil diperbarui.")
            else:
                dup = c.execute(
                    "SELECT id FROM topic3_beasiswa WHERE upper(nim)=? AND lower(nama_beasiswa)=lower(?) AND tahun_mulai=?",
                    (nim, beasiswa, tm),
                ).fetchone()
                if dup:
                    raise HTTPException(400, "Data beasiswa untuk mahasiswa dan tahun tersebut sudah ada.")
                c.execute(
                    """INSERT INTO topic3_beasiswa(nim, nama_mahasiswa, nama_beasiswa, penyelenggara, tahun_mulai, tahun_selesai, besaran_per_tahun, created_at)
                       VALUES(?,?,?,?,?,?,?,?)""",
                    (nim, nama, beasiswa, penyelenggara, tm, ts, besaran, now_ts),
                )
                flash(req, f"Data beasiswa {nama} berhasil ditambahkan.")
        return redirect("/beasiswa")

    @router.post("/beasiswa/{bid}/delete")
    async def beasiswa_admin_delete(req: Request, bid: int):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        await form(req)
        with connect() as c:
            ensure_topic_tables(c)
            c.execute("DELETE FROM topic3_beasiswa WHERE id=?", (bid,))
        flash(req, "Data beasiswa dihapus.")
        return redirect("/beasiswa")

    @router.post("/beasiswa/bulk-delete")
    async def beasiswa_admin_bulk_delete(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        ids = [int(x) for x in str(f.get("ids", "")).split(",") if x.strip().isdigit()]
        if not ids:
            raise HTTPException(400, "Pilih minimal satu data beasiswa untuk dihapus.")
        with connect() as c:
            ensure_topic_tables(c)
            for i in range(0, len(ids), 200):
                chunk = ids[i : i + 200]
                ph = ",".join("?" for _ in chunk)
                c.execute(f"DELETE FROM topic3_beasiswa WHERE id IN ({ph})", chunk)
        flash(req, f"{len(ids)} data beasiswa terpilih berhasil dihapus.")
        return redirect("/beasiswa")

    @router.post("/beasiswa/import-csv")
    async def beasiswa_import_csv(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        up = f.get("file")
        if not up or not getattr(up, "filename", None):
            raise HTTPException(400, "Pilih file CSV beasiswa terlebih dahulu.")
        raw = await up.read(5 * 1024 * 1024 + 1)
        if not raw or len(raw) > 5 * 1024 * 1024:
            raise HTTPException(400, "File CSV kosong atau melebihi 5 MB.")
        with connect() as c:
            created, skipped, mismatches = import_csv_beasiswa_rows(c, raw)
        msg = f"Impor CSV beasiswa selesai: {created} ditambahkan"
        if skipped:
            msg += f", {skipped} baris dilewati (duplikat/tidak lengkap/salah NIM)"
        if mismatches:
            msg += ". Nama tidak cocok NIM: " + "; ".join(mismatches[:3]) + ("..." if len(mismatches) > 3 else "")
        flash(req, msg + ".")
        return redirect("/beasiswa")

    @router.get("/beasiswa/template-csv")
    def beasiswa_template_csv(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        csv_txt = (
            "Nama,NIM,Nama Beasiswa,Penyelenggara,Tahun Menerima,Tahun Selesai,Besaran Beasiswa/Tahun (Rp)\n"
            "ABDUL FATAN,E1E126001,KIP-Kuliah,Kemendikbudristek,2026,2030,4800000\n"
        )
        return StreamingResponse(
            iter(["\ufeff" + csv_txt]),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=template-beasiswa-ti-uho.csv"},
        )

    @router.get("/beasiswa/export")
    def beasiswa_export(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        with connect() as c:
            ctx = build_topic3_beasiswa_kajur(c, req.query_params)
        o = io.StringIO()
        w = csv.writer(o)
        safe = lambda x: "'" + x if isinstance(x, str) and x.startswith(("=", "+", "-", "@", "\t", "\r")) else x
        w.writerow(["Nama", "NIM", "Nama Beasiswa", "Penyelenggara", "Tahun Menerima", "Tahun Selesai", "Besaran Beasiswa/Tahun (Rp)"])
        for r in ctx["rows"]:
            w.writerow(
                [
                    safe(x)
                    for x in [
                        r["nama_mahasiswa"],
                        r["nim"],
                        r["nama_beasiswa"],
                        r["penyelenggara"],
                        r["tahun_mulai"],
                        r.get("tahun_selesai") if r.get("tahun_selesai") is not None else "",
                        r.get("besaran_per_tahun") or 0,
                    ]
                ]
            )
        return StreamingResponse(
            iter(["\ufeff" + o.getvalue()]),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=rekap-beasiswa-ti-uho.csv"},
        )

    @router.post("/beasiswa-saya/save")
    async def beasiswa_student_save(req: Request):
        u = user(req)
        if not u or u["role"] != "mahasiswa":
            raise HTTPException(403)
        f = await form(req)
        mode = str(f.get("mode", "create")).strip()
        _, _, beasiswa, penyelenggara, tm, ts, besaran = _parse_beasiswa_fields(f, require_identity=False)
        nim = u["ref"]
        now_ts = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with connect() as c:
            ensure_topic_tables(c)
            st_row = c.execute("SELECT data FROM students WHERE nim=?", (nim,)).fetchone()
            nama = json.loads(st_row["data"]).get("nama_mahasiswa", nim) if st_row else nim
            if mode == "edit":
                bid = str(f.get("id", "")).strip()
                if not bid.isdigit():
                    raise HTTPException(400, "ID beasiswa tidak valid.")
                own = c.execute("SELECT id FROM topic3_beasiswa WHERE id=? AND nim=?", (int(bid), nim)).fetchone()
                if not own:
                    raise HTTPException(403, "Anda hanya dapat mengubah data beasiswa milik sendiri.")
                c.execute(
                    """UPDATE topic3_beasiswa
                       SET nama_mahasiswa=?, nama_beasiswa=?, penyelenggara=?, tahun_mulai=?, tahun_selesai=?, besaran_per_tahun=?
                       WHERE id=? AND nim=?""",
                    (nama, beasiswa, penyelenggara, tm, ts, besaran, int(bid), nim),
                )
                flash(req, "Data beasiswa Anda berhasil diperbarui.")
            else:
                dup = c.execute(
                    "SELECT id FROM topic3_beasiswa WHERE upper(nim)=? AND lower(nama_beasiswa)=lower(?) AND tahun_mulai=?",
                    (nim, beasiswa, tm),
                ).fetchone()
                if dup:
                    raise HTTPException(400, "Data beasiswa tersebut pada tahun yang sama sudah tercatat.")
                c.execute(
                    """INSERT INTO topic3_beasiswa(nim, nama_mahasiswa, nama_beasiswa, penyelenggara, tahun_mulai, tahun_selesai, besaran_per_tahun, created_at)
                       VALUES(?,?,?,?,?,?,?,?)""",
                    (nim, nama, beasiswa, penyelenggara, tm, ts, besaran, now_ts),
                )
                flash(req, "Data beasiswa Anda berhasil disimpan.")
        return redirect("/beasiswa-saya")

    @router.post("/beasiswa-saya/{bid}/delete")
    async def beasiswa_student_delete(req: Request, bid: int):
        u = user(req)
        if not u or u["role"] != "mahasiswa":
            raise HTTPException(403)
        await form(req)
        with connect() as c:
            ensure_topic_tables(c)
            c.execute("DELETE FROM topic3_beasiswa WHERE id=? AND nim=?", (bid, u["ref"]))
        flash(req, "Data beasiswa dihapus.")
        return redirect("/beasiswa-saya")

    @router.post("/minat/arsip/save")
    async def minat_arsip_save(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        mode = str(f.get("mode", "create")).strip()
        orig_nim = re.sub(r"\s+", "", str(f.get("orig_nim", "")).strip().upper())
        nim = re.sub(r"\s+", "", str(f.get("nim", "")).strip().upper())
        nama = str(f.get("nama_mahasiswa", "")).strip()
        ang_raw = str(f.get("angkatan", "2022")).strip()
        st_raw = str(f.get("status_mahasiswa", "Lulus")).strip()
        st_val = "Aktif" if st_raw.lower() == "aktif" else ("DO" if st_raw.lower() == "do" else "Lulus")
        hp = _normalize_hp(str(f.get("no_hp", "")).strip())
        kw = str(f.get("minat", "")).strip()
        prs_sma = str(f.get("prestasi_sma", "")).strip()
        if not nim or not nama or not kw or kw in ("-", "—") or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim):
            raise HTTPException(400, "NIM, Nama, dan Minat arsip alumni wajib diisi dengan valid.")
        ang = int(ang_raw) if ang_raw.isdigit() and 2010 <= int(ang_raw) <= 2035 else _extract_year(nim)
        kat, skor, recs, top_kw = preview_classify_text(kw, prs_sma)
        now_ts = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with connect() as c:
            ensure_topic_tables(c)
            if mode == "edit" and orig_nim and orig_nim != nim:
                c.execute("DELETE FROM topic3_arsip_minat WHERE nim=?", (orig_nim,))
            c.execute(
                """INSERT INTO topic3_arsip_minat(nim, nama_mahasiswa, angkatan, status_mahasiswa, no_hp, keyword_minat, prestasi_sma, kategori_utama, skor_kecocokan, distribusi_json, top_keywords_json, updated_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
                   ON CONFLICT(nim) DO UPDATE SET
                     nama_mahasiswa=excluded.nama_mahasiswa,
                     angkatan=excluded.angkatan,
                     status_mahasiswa=excluded.status_mahasiswa,
                     no_hp=excluded.no_hp,
                     keyword_minat=excluded.keyword_minat,
                     prestasi_sma=excluded.prestasi_sma,
                     kategori_utama=excluded.kategori_utama,
                     skor_kecocokan=excluded.skor_kecocokan,
                     distribusi_json=excluded.distribusi_json,
                     top_keywords_json=excluded.top_keywords_json,
                     updated_at=excluded.updated_at""",
                (nim, nama, ang, st_val, hp, kw, prs_sma, kat, skor, json.dumps(recs, ensure_ascii=False), json.dumps(top_kw, ensure_ascii=False), now_ts),
            )
        flash(req, f"Arsip alumni minat untuk {nama} ({nim}) berhasil disimpan.")
        return redirect("/minat-bakat?view=alumni")

    @router.post("/minat/arsip/delete")
    async def minat_arsip_delete(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        nim = re.sub(r"\s+", "", str(f.get("nim", "")).strip().upper())
        with connect() as c:
            ensure_topic_tables(c)
            c.execute("DELETE FROM topic3_arsip_minat WHERE nim=?", (nim,))
        flash(req, f"Arsip minat {nim} dihapus.")
        return redirect("/minat-bakat?view=alumni")

    @router.post("/minat/arsip/bulk-delete")
    async def minat_arsip_bulk_delete(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        nims = [re.sub(r"\s+", "", x.strip().upper()) for x in str(f.get("nims", "")).split(",") if x.strip()]
        if not nims:
            raise HTTPException(400, "Pilih minimal satu data arsip untuk dihapus.")
        with connect() as c:
            ensure_topic_tables(c)
            for i in range(0, len(nims), 200):
                chunk = nims[i : i + 200]
                ph = ",".join("?" for _ in chunk)
                c.execute(f"DELETE FROM topic3_arsip_minat WHERE nim IN ({ph})", chunk)
        flash(req, f"{len(nims)} data arsip minat alumni berhasil dihapus.")
        return redirect("/minat-bakat?view=alumni")

    @router.post("/minat/arsip/import-csv")
    async def minat_arsip_import_csv(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        up = f.get("file")
        if not up or not getattr(up, "filename", None):
            raise HTTPException(400, "Pilih file CSV arsip minat terlebih dahulu.")
        raw = await up.read(5 * 1024 * 1024 + 1)
        if not raw or len(raw) > 5 * 1024 * 1024:
            raise HTTPException(400, "File CSV kosong atau melebihi 5 MB.")
        with connect() as c:
            count, skipped = import_csv_arsip_minat_rows(c, raw)
        msg = f"Impor CSV arsip minat selesai: {count} ditambahkan/diperbarui"
        if skipped:
            msg += f", {skipped} baris dilewati"
        flash(req, msg + ".")
        return redirect("/minat-bakat?view=alumni")

    @router.get("/minat/arsip/template-csv")
    def minat_arsip_template_csv(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        csv_txt = (
            "nim,nama_mahasiswa,angkatan,status_mahasiswa,no_hp,minat,prestasi_sma\n"
            'E1E122001,ADE SULASTRI,2022,Lulus,085200000001,"Design, Pengembangan Game",Juara 1 Desain Poster\n'
        )
        return StreamingResponse(
            iter(["\ufeff" + csv_txt]),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=template-arsip-minat-ti-uho.csv"},
        )

    @router.post("/prestasi-alumni/save")
    async def prestasi_alumni_save(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        mode = str(f.get("mode", "create")).strip()
        nim = re.sub(r"\s+", "", str(f.get("nim", "")).strip().upper())
        nama = str(f.get("nama_mahasiswa", "")).strip()
        ang_raw = str(f.get("angkatan", "2020")).strip()
        thn_raw = str(f.get("tahun", "2021")).strip()
        jenis_raw = str(f.get("jenis_prestasi", "Akademik")).strip()
        jenis = "Non Akademik" if "non" in jenis_raw.lower() else "Akademik"
        tingkat = str(f.get("tingkat", "Nasional")).strip()
        if tingkat not in ("Internasional", "Nasional", "Provinsi", "Lokal"):
            tingkat = "Nasional"
        keg = str(f.get("nama_kegiatan", "")).strip()
        cap = str(f.get("prestasi_diraih", "")).strip()
        bukti = str(f.get("bukti_keikutsertaan", "")).strip()
        if not nim or not nama or not keg or not cap or not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{3,31}", nim):
            raise HTTPException(400, "NIM, Nama, Nama Kegiatan, dan Capaian Prestasi wajib diisi dengan valid.")
        if bukti and not bukti.startswith(("https://", "http://")):
            raise HTTPException(400, "Tautan bukti harus diawali http:// atau https://.")
        ang = int(ang_raw) if ang_raw.isdigit() and 2010 <= int(ang_raw) <= 2035 else _extract_year(nim)
        thn = int(thn_raw) if thn_raw.isdigit() and 2010 <= int(thn_raw) <= 2035 else 2021
        now_ts = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with connect() as c:
            ensure_topic_tables(c)
            if mode == "edit":
                aid = str(f.get("id", "")).strip()
                if not aid.isdigit():
                    raise HTTPException(400, "ID arsip tidak valid.")
                c.execute(
                    """UPDATE topic3_arsip_prestasi
                       SET nim=?, nama_mahasiswa=?, angkatan=?, tahun=?, jenis_prestasi=?, tingkat=?, nama_kegiatan=?, prestasi_diraih=?, bukti_keikutsertaan=?
                       WHERE id=?""",
                    (nim, nama, ang, thn, jenis, tingkat, keg, cap, bukti, int(aid)),
                )
                flash(req, f"Arsip prestasi {nama} berhasil diperbarui.")
            else:
                dup = c.execute(
                    "SELECT id FROM topic3_arsip_prestasi WHERE upper(nim)=? AND lower(nama_kegiatan)=lower(?) AND tahun=?",
                    (nim, keg, thn),
                ).fetchone()
                if dup:
                    raise HTTPException(400, "Arsip prestasi dengan NIM, kegiatan, dan tahun yang sama sudah tercatat.")
                c.execute(
                    """INSERT INTO topic3_arsip_prestasi(nim, nama_mahasiswa, angkatan, tahun, jenis_prestasi, tingkat, nama_kegiatan, prestasi_diraih, bukti_keikutsertaan, created_at)
                       VALUES(?,?,?,?,?,?,?,?,?,?)""",
                    (nim, nama, ang, thn, jenis, tingkat, keg, cap, bukti, now_ts),
                )
                flash(req, f"Arsip prestasi {nama} berhasil ditambahkan.")
        return redirect("/prestasi-detail?view=alumni")

    @router.post("/prestasi-alumni/{aid}/delete")
    async def prestasi_alumni_delete(req: Request, aid: int):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        await form(req)
        with connect() as c:
            ensure_topic_tables(c)
            c.execute("DELETE FROM topic3_arsip_prestasi WHERE id=?", (aid,))
        flash(req, "Data arsip prestasi alumni dihapus.")
        return redirect("/prestasi-detail?view=alumni")

    @router.post("/prestasi-alumni/bulk-delete")
    async def prestasi_alumni_bulk_delete(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        ids = [int(x) for x in str(f.get("ids", "")).split(",") if x.strip().isdigit()]
        if not ids:
            raise HTTPException(400, "Pilih minimal satu arsip prestasi untuk dihapus.")
        with connect() as c:
            ensure_topic_tables(c)
            for i in range(0, len(ids), 200):
                chunk = ids[i : i + 200]
                ph = ",".join("?" for _ in chunk)
                c.execute(f"DELETE FROM topic3_arsip_prestasi WHERE id IN ({ph})", chunk)
        flash(req, f"{len(ids)} data arsip prestasi alumni berhasil dihapus.")
        return redirect("/prestasi-detail?view=alumni")

    @router.post("/prestasi-alumni/import-csv")
    async def prestasi_alumni_import_csv(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        f = await form(req)
        up = f.get("file")
        if not up or not getattr(up, "filename", None):
            raise HTTPException(400, "Pilih file CSV arsip prestasi terlebih dahulu.")
        raw = await up.read(5 * 1024 * 1024 + 1)
        if not raw or len(raw) > 5 * 1024 * 1024:
            raise HTTPException(400, "File CSV kosong atau melebihi 5 MB.")
        with connect() as c:
            created, skipped = import_csv_arsip_prestasi_rows(c, raw)
        msg = f"Impor CSV arsip prestasi selesai: {created} ditambahkan"
        if skipped:
            msg += f", {skipped} baris dilewati (duplikat/tidak lengkap)"
        flash(req, msg + ".")
        return redirect("/prestasi-detail?view=alumni")

    @router.get("/prestasi-alumni/template-csv")
    def prestasi_alumni_template_csv(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin", "kajur"):
            raise HTTPException(403)
        csv_txt = (
            "nim,nama_mahasiswa,angkatan,tahun,jenis_prestasi,tingkat,nama_kegiatan,prestasi_diraih,bukti_keikutsertaan\n"
            'E1E119039,Abdullah Al Hayad Arafah,2019,2021,Akademik,Nasional,"Socio Technopreneurship Campus 2021 (STC 2021)",Juara Harapan 1,https://drive.google.com/\n'
        )
        return StreamingResponse(
            iter(["\ufeff" + csv_txt]),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=template-arsip-prestasi-ti-uho.csv"},
        )

    return router
