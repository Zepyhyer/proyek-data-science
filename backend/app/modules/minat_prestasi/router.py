"""Isolated FastAPI router and page-context helper for Topik 3 (Minat & Prestasi)."""
from __future__ import annotations

import csv
from datetime import datetime, timezone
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
from backend.app.core.database import lock_student
from .service import analyze_interest_tfidf, format_term_label
from .sync import report_semester, sync_report
from .ui_context import (
    TOPICS_CATALOG,
    _extract_year,
    _normalize_hp,
    build_recommendations,
    build_topic3_kajur_context,
    build_topic3_prestasi_kajur,
    build_topic3_student_context,
    ensure_topic_tables,
    import_csv_minat_rows,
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
        extra["topic3_prestasi"] = t3p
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

    def _name_matches(input_name: str, expected_name: str) -> bool:
        in_tokens = [t for t in re.findall(r"[a-z0-9]+", input_name.casefold()) if len(t) >= 3]
        db_tokens = [t for t in re.findall(r"[a-z0-9]+", expected_name.casefold()) if len(t) >= 3]
        if in_tokens and db_tokens:
            return bool(set(in_tokens) & set(db_tokens))
        return " ".join(re.findall(r"[a-z0-9]+", input_name.casefold())) == " ".join(
            re.findall(r"[a-z0-9]+", expected_name.casefold())
        )

    @router.get("/maba-form")
    def invite_login(req: Request):
        token = (req.query_params.get("token") or "").strip()
        u = user(req)
        maba_result = req.session.pop("maba_form_result", None)
        with connect() as c:
            ensure_topic_tables(c)
            inv = (
                c.execute(
                    "SELECT token,target_scope,label,is_active FROM topic3_invites WHERE token=?",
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
                    title="Tautan Undangan Minat",
                    invite=None,
                    invite_invalid=True,
                    invite_closed=bool(inv and not inv["is_active"]),
                )
            if u and u["role"] in ("admin", "kajur", "dosen"):
                notice = (
                    "Mode Pratinjau Dosen PA: mahasiswa dapat langsung mengisi formulir ini tanpa login."
                    if u["role"] == "dosen"
                    else "Mode Pratinjau Admin/Kajur: tautan aktif dan dapat langsung diisi mahasiswa tanpa login. Buka di jendela Incognito/Private bila ingin mencoba pengisian sebagai Maba."
                )
                return render(
                    req,
                    "login.html",
                    u=u,
                    page="maba-form",
                    title="Pratinjau Tautan Undangan Minat",
                    invite=dict(inv),
                    invite_preview=True,
                    invite_notice=notice,
                )
            if u and u["role"] == "mahasiswa":
                ident = owned(c, u, u["ref"])
                scope_txt = inv["target_scope"] or ""
                out_of_scope = (
                    ("2026" in scope_txt and "Baru" in scope_txt and ident["angkatan"] != 2026)
                    or ("2023" in scope_txt and not (2023 <= ident["angkatan"] <= 2025 and ident["status_mahasiswa"] == "aktif"))
                )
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
            title=inv["label"] or "Formulir Minat & Bakat Mahasiswa",
            invite=dict(inv),
            invite_invalid=False,
            invite_preview=False,
            maba_result=maba_result,
        )

    @router.post("/maba-form/submit")
    async def maba_form_submit(req: Request):
        u = user(req)
        if u and u["role"] in ("admin", "kajur", "dosen"):
            raise HTTPException(400, "Sesi staf aktif. Gunakan jendela Incognito/Private untuk menguji kirim formulir Maba.")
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
        if len(nama_lengkap) < 2 or len(nama_lengkap) > 160:
            raise HTTPException(400, "Masukkan nama lengkap yang valid.")
        if not kw or len(kw) > 3000 or len(prestasi_sma) > 2000:
            raise HTTPException(400, "Minat wajib diisi (maksimum 3000 karakter).")

        ip_key = (req.client.host if req.client else "unknown") + ":" + token
        now_ts = time.monotonic()
        recent = [ts for ts in _maba_submits.get(ip_key, []) if now_ts - ts < 60]
        if len(recent) >= 20:
            raise HTTPException(429, "Terlalu banyak pengiriman dari perangkat ini. Coba lagi sebentar.")
        recent.append(now_ts)
        _maba_submits[ip_key] = recent

        with connect() as c:
            ensure_topic_tables(c)
            inv = c.execute(
                "SELECT token,target_scope,label,is_active FROM topic3_invites WHERE token=?",
                (token,),
            ).fetchone()
            if not inv or not inv["is_active"]:
                raise HTTPException(400, "Tautan undangan tidak valid atau sudah ditutup.")
            scope_txt = inv["target_scope"] or ""
            student_row = c.execute("SELECT nim, cohort, data FROM students WHERE upper(nim)=?", (nim,)).fetchone()
            existing_minat = c.execute(
                "SELECT nim, nama_mahasiswa, sumber_input FROM topic3_minat WHERE upper(nim)=?",
                (nim,),
            ).fetchone()
            has_account = c.execute(
                "SELECT 1 FROM users WHERE role='mahasiswa' AND upper(ref)=?",
                (nim,),
            ).fetchone()

            if student_row:
                sdata = json.loads(student_row["data"])
                db_name = str(sdata.get("nama_mahasiswa") or "")
                db_cohort = int(student_row["cohort"])
                if (
                    ("2026" in scope_txt and "Baru" in scope_txt and db_cohort != 2026)
                    or ("2023" in scope_txt and not (2023 <= db_cohort <= 2025 and sdata.get("status_mahasiswa") == "aktif"))
                ):
                    raise HTTPException(400, f"Tautan undangan ini ditujukan untuk {scope_txt}.")
                if db_name and not _name_matches(nama_lengkap, db_name):
                    raise HTTPException(400, "Nama lengkap tidak sesuai dengan data NIM tersebut. Periksa kembali NIM dan nama Anda.")
                if existing_minat and existing_minat["sumber_input"] == "Portal Mahasiswa":
                    raise HTTPException(400, "Minat untuk NIM ini sudah terdaftar lewat akun portal. Silakan login sebagai Mahasiswa untuk mengubahnya.")
                if has_account and existing_minat and existing_minat["sumber_input"] not in ("Simulasi", "Tautan Undangan Minat", ""):
                    raise HTTPException(400, "Minat untuk NIM ini sudah dikelola melalui akun portal. Silakan login sebagai Mahasiswa untuk memperbarui.")
                final_name = db_name or nama_lengkap
                final_cohort = db_cohort
                final_nim = student_row["nim"]
            else:
                if existing_minat and existing_minat["nama_mahasiswa"] and not _name_matches(nama_lengkap, existing_minat["nama_mahasiswa"]):
                    raise HTTPException(400, "NIM tersebut sudah mengisi melalui tautan ini dengan nama berbeda.")
                final_name = nama_lengkap
                final_nim = nim
                if "2026" in scope_txt and "Baru" in scope_txt:
                    final_cohort = 2026
                elif angkatan_raw.isdigit() and 2018 <= int(angkatan_raw) <= 2030:
                    final_cohort = int(angkatan_raw)
                else:
                    final_cohort = _extract_year(nim)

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
        return redirect(f"/maba-form?token={token}")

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
        if not kw or len(kw)>3000 or any(len(x)>2000 for x in (pengalaman,minat_sma,prestasi_sma)):
            raise HTTPException(400, "Minat wajib diisi; maksimum 3000 karakter.")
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
        flash(req, "Minat & rekomendasi berhasil diperbarui.")
        return redirect("/minat-saya")

    @router.post("/minat/invite")
    async def minat_invite(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin","kajur"):
            raise HTTPException(403)
        f = await form(req)
        scope_target = str(f.get("target_scope", "Semua Mahasiswa TI (Aktif & Maba)")).strip()
        label = str(f.get("label", "Tautan Pengisian Minat TI UHO")).strip()
        token = "ti-" + secrets.token_urlsafe(6).lower()
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with connect() as c:
            ensure_topic_tables(c)
            c.execute(
                "INSERT INTO topic3_invites(token,target_scope,label,created_by,is_active,created_at) VALUES(?,?,?,?,?,?)",
                (token, scope_target, label, "Admin TI", 1, now),
            )
        flash(req, f"Tautan undangan baru dibuat dan dibuka: /maba-form?token={token}")
        return redirect("/minat-bakat")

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
            row = c.execute("SELECT token,is_active FROM topic3_invites WHERE token=?", (token,)).fetchone()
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
            "Tautan undangan dibuka (aktif) agar dapat diisi."
            if next_state
            else "Tautan undangan dimatikan (ditutup) sehingga tidak bisa diisi.",
        )
        return redirect("/minat-bakat")

    @router.post("/minat/invite/close-all")
    async def minat_invite_close_all(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin","kajur"):
            raise HTTPException(403)
        await form(req)
        with connect() as c:
            ensure_topic_tables(c)
            c.execute("UPDATE topic3_invites SET is_active=0")
        flash(req, "Semua tautan undangan pengisian minat telah dimatikan (ditutup).")
        return redirect("/minat-bakat")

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
            n = import_csv_minat_rows(c, raw)
        flash(req, f"{n} data minat mahasiswa berhasil diimpor dari CSV.")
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
        if not u or u["role"] not in ("admin","kajur"):
            raise HTTPException(403)
        with connect() as c:
            ctx = build_topic3_kajur_context(c, req.query_params)
        o = io.StringIO()
        w = csv.writer(o)
        w.writerow(
            [
                "NIM",
                "Nama Mahasiswa",
                "Angkatan",
                "Dosen PA",
                "Minat",
                "Prestasi SMA",
                "Kata Kunci Minat",
                "Rekomendasi Utama",
                "Skor Tertinggi (%)",
                "Daftar Rekomendasi & Skor",
                "Sumber Input",
            ]
        )
        safe = lambda x: "'" + x if isinstance(x, str) and x.startswith(("=", "+", "-", "@", "\t", "\r")) else x
        for r in ctx["records"]:
            recs_str = "; ".join(f"{x['name']} ({x['score']}%)" for x in r.get("recommendations", []))
            w.writerow(
                [
                    safe(x)
                    for x in [
                        r["nim"],
                        r["nama"],
                        r["angkatan"],
                        r["advisor"],
                        r["minat"],
                        r["prestasi_sma"],
                        ", ".join(r["top_keywords"]),
                        r["lomba_top"] or r["kategori_utama"],
                        r["skor_kecocokan"] or "",
                        recs_str,
                        r["sumber_input"],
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
        return FileResponse(p, filename=safe_name)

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
        link_bukti = str(f.get("link_bukti_keikutsertaan", "")).strip()
        if not kegiatan or not tempat or not waktu or not capaian:
            raise HTTPException(400, "Lengkapi kolom wajib laporan prestasi.")
        st_file = await _save_t3_upload(f.get("file_surat_tugas"), "ST")
        bk_file = await _save_t3_upload(f.get("file_bukti_keikutsertaan"), "BK")
        sr_file = await _save_t3_upload(f.get("file_sertifikat"), "SR")
        if link_bukti and not link_bukti.startswith(("https://","http://")): raise HTTPException(400,"Tautan bukti harus HTTP/HTTPS.")
        bukti_val = link_bukti or bk_file
        tahun = _extract_year(waktu)
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with connect() as c:
            ensure_topic_tables(c)
            st = owned(c, u, u["ref"])
            nama = st["nama_mahasiswa"]
            sem=report_semester(f,jenjang,st["angkatan"])
            c.execute(
                """INSERT INTO topic3_prestasi(nim,nama_mahasiswa,no_hp,angkatan,tahun,jenis_prestasi,tingkat,nama_kegiatan,tempat_pelaksanaan,waktu_kegiatan,prestasi_diraih,nama_pembimbing,jenjang_prestasi,surat_tugas,bukti_keikutsertaan,sertifikat,status_verifikasi,catatan_verifikasi,created_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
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
                    bukti_val,
                    sr_file,
                    "Menunggu Verifikasi Kajur",
                    "",
                    now,
                ),
            )
            pid=c.execute("SELECT MAX(id) FROM topic3_prestasi WHERE nim=?",(u["ref"],)).fetchone()[0]
            c.execute("INSERT INTO integrated_reports(id,semester) VALUES(?,?)",(pid,sem))
        flash(req, "Laporan prestasi terkirim dan menunggu verifikasi.")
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
        link_bukti = str(f.get("link_bukti_keikutsertaan", "")).strip()
        if not kegiatan or not tempat or not waktu or not capaian:
            raise HTTPException(400, "Lengkapi kolom wajib laporan prestasi.")
        with connect() as c:
            ensure_topic_tables(c)
            row = c.execute("SELECT * FROM topic3_prestasi WHERE id=? AND nim=?", (pid, u["ref"])).fetchone()
            if not row:
                raise HTTPException(404, "Laporan prestasi tidak ditemukan.")
            if row["status_verifikasi"] == "Terverifikasi Kajur":
                raise HTTPException(403, "Prestasi yang sudah terverifikasi Kajur tidak dapat diubah.")
            st_file = await _save_t3_upload(f.get("file_surat_tugas"), "ST") or row["surat_tugas"]
            bk_file = await _save_t3_upload(f.get("file_bukti_keikutsertaan"), "BK")
            sr_file = await _save_t3_upload(f.get("file_sertifikat"), "SR") or row["sertifikat"]
            if link_bukti and not link_bukti.startswith(("https://","http://")): raise HTTPException(400,"Tautan tidak valid.")
            bukti_val = link_bukti or bk_file or row["bukti_keikutsertaan"]
            tahun = _extract_year(waktu)
            c.execute(
                """UPDATE topic3_prestasi
                   SET no_hp=?,tahun=?,jenis_prestasi=?,tingkat=?,nama_kegiatan=?,tempat_pelaksanaan=?,waktu_kegiatan=?,prestasi_diraih=?,nama_pembimbing=?,jenjang_prestasi=?,surat_tugas=?,bukti_keikutsertaan=?,sertifikat=?,status_verifikasi='Menunggu Verifikasi Kajur',catatan_verifikasi=''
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
                    bukti_val,
                    sr_file,
                    pid,
                    u["ref"],
                ),
            )
            sem=report_semester(f,jenjang,row["angkatan"])
            c.execute("INSERT INTO integrated_reports(id,semester) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET semester=excluded.semester",(pid,sem))
        flash(req, f"Laporan prestasi #{pid} berhasil diperbarui dan menunggu verifikasi.")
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
        if status not in ("Terverifikasi Kajur", "Terverifikasi Admin Prodi", "Ditolak", "Menunggu Verifikasi Kajur"):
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
            if status in ("Terverifikasi Kajur","Terverifikasi Admin Prodi"): sync_report(c,dict(row))
            c.execute("UPDATE topic3_prestasi SET status_verifikasi=?,catatan_verifikasi=? WHERE id=?", (status, catatan, pid))
        flash(req, f"Status prestasi #{pid} diperbarui: {status}.")
        return redirect("/prestasi-detail")

    @router.get("/prestasi-bukti/export")
    def prestasi_export(req: Request):
        u = user(req)
        if not u or u["role"] not in ("admin","kajur"):
            raise HTTPException(403)
        with connect() as c:
            ctx = build_topic3_prestasi_kajur(c, req.query_params)
        o = io.StringIO()
        w = csv.writer(o)
        w.writerow(
            [
                "ID",
                "NIM",
                "Nama Mahasiswa",
                "No HP / WA",
                "Angkatan",
                "Tahun",
                "Jenjang",
                "Jenis",
                "Tingkat",
                "Nama Kegiatan",
                "Tempat",
                "Waktu",
                "Capaian",
                "Pembimbing",
                "Surat Tugas",
                "Bukti Keikutsertaan",
                "Sertifikat",
                "Status Verifikasi",
                "Catatan Kajur",
            ]
        )
        safe = lambda x: "'" + x if isinstance(x, str) and x.startswith(("=", "+", "-", "@", "\t", "\r")) else x
        for r in ctx["rows"]:
            w.writerow(
                [
                    safe(x)
                    for x in [
                        r["id"],
                        r["nim"],
                        r["nama_mahasiswa"],
                        r.get("no_hp", ""),
                        r["angkatan"],
                        r.get("tahun", ""),
                        r["jenjang_prestasi"],
                        r["jenis_prestasi"],
                        r["tingkat"],
                        r["nama_kegiatan"],
                        r["tempat_pelaksanaan"],
                        r["waktu_kegiatan"],
                        r["prestasi_diraih"],
                        r["nama_pembimbing"],
                        r.get("surat_tugas", ""),
                        r.get("bukti_keikutsertaan", ""),
                        r.get("sertifikat", ""),
                        r["status_verifikasi"],
                        r.get("catatan_verifikasi", ""),
                    ]
                ]
            )
        return StreamingResponse(
            iter(["\ufeff" + o.getvalue()]),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=rekap-prestasi-ti-uho.csv"},
        )

    return router
