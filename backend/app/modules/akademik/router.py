"""FastAPI routes for Modul Akademik: prediksi studi, profil, catatan, ekspor CSV, dan prestasi lokal."""
import csv
import io
import os
import re
import secrets
from datetime import datetime

from fastapi import APIRouter, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse, Response
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.datastructures import UploadFile

from backend.app.core.config import MANIFEST, MODEL, MODEL_VERSION, SNAPSHOT
from backend.app.core.database import (
    audit,
    connect,
    lock_student,
    recalculate,
    reminders,
    stamp,
)
from backend.app.core.security import flash, form, need, owned, redirect, scope, text_field
from .service import (
    completeness_info,
    delay_factors,
    delay_months,
    display_status,
    filtered,
    import_students_csv_rows,
    is_risky_student,
    manual_prediction,
    parse_nim_upload_bytes,
    remove_unused_student,
    risk_sort_key,
    save_mandiri_draft,
    save_student_record,
)


from .exports import export_file

def create_akademik_router(render, now_fn) -> APIRouter:
    router = APIRouter()

    @router.get("/model-results")
    def prediction_api(req: Request):
        u = need(req, "dosen", "mahasiswa", "kajur")
        with connect() as c:
            rows = filtered(req, scope(c, u))
        return {
            "model": MODEL_VERSION,
            "tanggal_data": SNAPSHOT,
            "ambang_bulan": 48,
            "data": [
                s["prediction"]
                for s in rows
            ],
        }

    @router.post("/predict/manual")
    async def predict_manual(req: Request):
        u = need(req,"mahasiswa","kajur","dosen")
        f = await form(req)
        mode = str(f.get("mode", "cohort"))
        selected = None
        if mode not in ("cohort", "student"):
            raise HTTPException(400, "Mode simulasi tidak valid.")
        if u["role"] == "mahasiswa" and mode != "student":
            raise HTTPException(403, "Mahasiswa hanya dapat menyimulasikan prediksi dirinya sendiri.")
        if mode == "student":
            nim = text_field(f, "nim", 30)
            with connect() as c:
                selected = owned(c, u, nim)
            if u["role"]=="mahasiswa" and not selected.get("mandiri_complete"):
                raise HTTPException(403, "Lengkapi data akademik terlebih dahulu.")
            if selected["status_mahasiswa"] != "aktif":
                raise HTTPException(400, "Pilih mahasiswa aktif.")
            if str(f.get("angkatan", "")) != str(selected["angkatan"]):
                raise HTTPException(400, "Angkatan harus sesuai mahasiswa yang dipilih.")
        try:
            result = manual_prediction(f, MODEL, MANIFEST)
            if selected:
                result["student"] = {"nim": selected["nim"], "name": selected["nama_mahasiswa"]}
            return JSONResponse(jsonable_encoder(result))
        except ValueError as e:
            raise HTTPException(400, str(e))

    @router.post("/predict")
    async def predict(req: Request):
        u = need(req, "dosen", "kajur")
        f = await form(req)
        from backend.app.core.config import MODEL6
        if not MODEL6:raise HTTPException(409,"Menunggu model kelulusan.")
        nim = str(f.get("nim", ""))
        with connect() as c:
            rows = [owned(c, u, nim)] if nim else scope(c, u)
            if not nim and f.get("year"):
                rows = [s for s in rows if str(s["angkatan"]) == f.get("year")]
            for s in sorted(rows, key=lambda a: a["nim"]):
                lock_student(c, s["nim"])
            result = recalculate(c, [s["nim"] for s in rows])
            audit(
                c,
                u,
                "Hitung ulang prediksi",
                nim or "cakupan pengguna",
                None,
                {"jumlah": len(result), "model": MODEL_VERSION},
            )
        flash(
            req,
            f'Estimasi berhasil diperbarui: {sum(p["lama_studi_perkiraan_bulan"] is not None for p in result)} dari {len(result)} mahasiswa.',
        )
        return redirect("/detail/" + nim if nim else "/prediksi")

    @router.post("/akademik/mandiri")
    async def save_student_mandiri(req: Request):
        u = need(req, "mahasiswa")
        f = await form(req)
        fields = {k: str(v) for k, v in f.items() if k != "csrf" and not isinstance(v, UploadFile)}
        try:
            with connect() as c:
                is_complete, info = save_mandiri_draft(
                    c,
                    u,
                    u["ref"],
                    fields,
                    audit_fn=audit,
                    lock_fn=lock_student,
                    recalculate_fn=recalculate,
                )
        except ValueError as e:
            raise HTTPException(400, str(e))
        if is_complete:
            flash(req, "Data akademik semester 1–4 lengkap dan tersimpan.")
        else:
            flash(req, f"Draf akademik tersimpan ({info['completeness_label']}). Lengkapi sampai semester 4 agar hasil prediksi terbuka.")
        return redirect("/prediksi")

    @router.get("/prediksi/template-nim")
    def prediction_nim_template(req: Request):
        u = need(req, "dosen", "kajur")
        fmt_type = (req.query_params.get("format") or req.query_params.get("fmt") or "csv").strip().lower()
        sample_nims = []
        with connect() as c:
            scoped = [s for s in scope(c, u) if s["status_mahasiswa"] == "aktif"]
            sample_nims = [s["nim"] for s in scoped[:5]]
        if fmt_type == "xlsx":
            import pandas as pd
            buf = io.BytesIO()
            pd.DataFrame({"NIM": sample_nims}).to_excel(buf, index=False)
            return Response(
                buf.getvalue(),
                media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                headers={"Content-Disposition": "attachment; filename=template-daftar-nim-prediksi.xlsx"},
            )
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["NIM"])
        for n in sample_nims:
            w.writerow([n])
        return Response(
            "﻿" + buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=template-daftar-nim-prediksi.csv"},
        )

    @router.post("/prediksi/upload-nim")
    async def prediction_upload_nim(req: Request):
        u = need(req, "dosen", "kajur")
        f = await form(req)
        action = str(f.get("action", "preview")).strip().lower()
        nims = []
        up = f.get("file")
        if isinstance(up, UploadFile) and up.filename:
            raw = await up.read(5 * 1024 * 1024 + 1)
            if not raw or len(raw) > 5 * 1024 * 1024:
                raise HTTPException(400, "Berkas kosong atau melebihi batas 5 MB.")
            try:
                nims = parse_nim_upload_bytes(raw, up.filename)
            except ValueError as e:
                raise HTTPException(400, str(e))
        elif f.get("nims"):
            nims = [x.strip().upper() for x in str(f.get("nims")).split(",") if x.strip()]
        else:
            raise HTTPException(400, "Pilih berkas Excel atau CSV berisi daftar NIM terlebih dahulu.")

        with connect() as c:
            scoped_rows = scope(c, u)
            from backend.app.core.config import MODEL6
            if action not in ('preview','process') or len(nims)>1000:
                raise HTTPException(400,"Unggahan tidak valid.")
            if action=='process' and not MODEL6:raise HTTPException(409,'Menunggu model kelulusan.')
            nims=list(dict.fromkeys(nims))
            scoped_map = {s["nim"].upper(): s for s in scoped_rows}
            ready_nims = []
            details = []
            counts = {"ready": 0, "incomplete": 0, "out_of_scope": 0}
            for nim in nims:
                st = scoped_map.get(nim)
                if not st:
                    counts["out_of_scope"] += 1
                    details.append({"nim": nim, "name": "—", "angkatan": None, "bucket": "out_of_scope", "reason": "Di luar cakupan bimbingan atau NIM tidak ditemukan"})
                    continue
                comp = completeness_info(st)
                if st["status_mahasiswa"] != "aktif":
                    counts["incomplete"] += 1
                    details.append({"nim": st["nim"], "name": st["nama_mahasiswa"], "angkatan": st["angkatan"], "bucket": "incomplete", "reason": f"Status studi {st['status_mahasiswa']}"})
                elif not comp["is_complete_sem4"]:
                    counts["incomplete"] += 1
                    details.append({"nim": st["nim"], "name": st["nama_mahasiswa"], "angkatan": st["angkatan"], "bucket": "incomplete", "reason": f"Data belum lengkap ({comp['completeness_label']})"})
                else:
                    counts["ready"] += 1
                    ready_nims.append(st["nim"])
                    details.append({"nim": st["nim"], "name": st["nama_mahasiswa"], "angkatan": st["angkatan"], "bucket": "ready", "reason": "Siap diproses (data tersimpan lengkap)"})

            processed = []
            risky_nims = []
            if action == "process":
                if not ready_nims:
                    raise HTTPException(400, "Tidak ada NIM siap diproses dalam cakupan Anda.")
                for rn in sorted(ready_nims):
                    lock_student(c, rn)
                recalculate(c, ready_nims)
                refreshed = {s["nim"]: s for s in scope(c, u)}
                for rn in ready_nims:
                    st = refreshed.get(rn)
                    if not st:
                        continue
                    p = st.get("prediction") or {}
                    late = is_risky_student(st)
                    if late:
                        risky_nims.append(rn)
                    processed.append({
                        "nim": rn,
                        "name": st["nama_mahasiswa"],
                        "angkatan": st["angkatan"],
                        "status": display_status(st),
                        "lama_studi_bulan": p.get("lama_studi_perkiraan_bulan"),
                        "lama_studi_teks": p.get("lama_studi_perkiraan_teks"),
                        "perkiraan_lulus": p.get("perkiraan_bulan_lulus"),
                        "selisih_bulan": delay_months(st) if late else 0,
                    })
                processed.sort(key=lambda x: (-x["selisih_bulan"], x["nim"]))
                audit(
                    c,
                    u,
                    "Prediksi berdasarkan NIM",
                    f"{len(ready_nims)} mahasiswa",
                    None,
                    {"jumlah": len(ready_nims), "berisiko": len(risky_nims), "model": MODEL_VERSION},
                )
        return JSONResponse(
            jsonable_encoder({
                "action": action,
                "total_rows": len(nims),
                "counts": counts,
                "ready_nims": ready_nims,
                "risky_nims": risky_nims,
                "details": details,
                "processed": processed,
            })
        )

    @router.post("/mahasiswa-berisiko/teruskan")
    async def forward(req: Request):
        u=need(req,"kajur")
        f=await form(req)
        ids=set(str(f.get("nims","")).split(","))
        with connect() as c:
            targets=[s for s in scope(c,u) if s['nim'] in ids and is_risky_student(s) and s['pembimbing_akademik']]
            if not targets:raise HTTPException(400,"Pilih mahasiswa berisiko yang sudah memiliki PA.")
            for s in targets:
                audit(c,u,"Rekomendasi pendampingan PA",s['nim'],None,{'pa':s['pembimbing_akademik']})
        flash(req,f"{len(targets)} rekomendasi diteruskan ke portal PA.")
        return redirect("/mahasiswa-berisiko")

    @router.get("/mahasiswa-berisiko/export")
    def export_risky_students(req: Request):
        u = need(req, "kajur", "admin", "dosen")
        fmt_type = (req.query_params.get("format") or req.query_params.get("fmt") or "csv").strip().lower()
        nims_param = req.query_params.get("nims", "").strip()
        wanted_nims = {x.strip().upper() for x in nims_param.split(",") if x.strip()} if nims_param else None
        with connect() as c:
            rows = filtered(req, scope(c, u))
        risky = [s for s in rows if is_risky_student(s) and (not wanted_nims or s["nim"].upper() in wanted_nims)]
        risky.sort(key=risk_sort_key)

        return export_file(risky,fmt_type,u["role"],True)

    @router.get("/detail/{nim}")
    def detail(req: Request, nim: str):
        u = need(req, "admin", "dosen", "mahasiswa", "kajur")
        with connect() as c:
            s = owned(c, u, nim)
            r = reminders(c, [s])[nim]
            pr = c.execute(
                "SELECT phone,email,bio,photo_type,CASE WHEN document IS NULL THEN 0 ELSE 1 END AS has_document FROM profiles WHERE nim=?",
                (nim,),
            ).fetchone()
            history = (
                [dict(n) for n in c.execute("SELECT * FROM notes WHERE nim=? ORDER BY created DESC", (nim,))]
                if u["role"] == "kajur"
                else []
                if u["role"] == "admin"
                else [
                    dict(n)
                    for n in c.execute(
                        "SELECT * FROM notes WHERE nim=? AND "
                        + ("advisor=?" if u["role"] == "dosen" else "shared=1")
                        + " ORDER BY created DESC",
                        (nim, u["ref"]) if u["role"] == "dosen" else (nim,),
                    )
                ]
            )
        return render(
            req,
            u=u,
            page="detail",
            title="Detail Mahasiswa",
            s=s,
            reminder=r,
            profile=dict(pr) if pr else {},
            history=history,
        )

    @router.post("/note/{nim}")
    async def add_note(req: Request, nim: str):
        u = need(req, "dosen")
        f = await form(req)
        body = text_field(f, "body", 3000)
        with connect() as c:
            lock_student(c, nim)
            owned(c, u, nim)
            note_id = secrets.token_hex(12)
            c.execute(
                "INSERT INTO notes VALUES(?,?,?,?,?,?)",
                (note_id, nim, u["ref"], body, int(f.get("shared") == "yes"), stamp()),
            )
            scheduled = text_field(f, "scheduled", 10, False)
            if scheduled:
                try:
                    datetime.strptime(scheduled, "%Y-%m-%d")
                except ValueError:
                    raise HTTPException(400, "Tanggal catatan tidak valid.")
                c.execute("INSERT INTO note_schedule(id,scheduled) VALUES(?,?)", (note_id, scheduled))
            audit(c, u, "Tambah catatan pendampingan", nim, None, {"dibagikan": f.get("shared") == "yes"})
        flash(req, "Catatan pendampingan tersimpan.")
        return redirect("/detail/" + nim)

    @router.post("/mahasiswa/create")
    async def create_student(req: Request):
        u = need(req, "kajur")
        f = await form(req)
        reason = text_field(f, "reason", 500, False) or "Penambahan data mahasiswa baru"
        fields = {k: str(v) for k, v in f.items() if k != "csrf" and not isinstance(v, UploadFile)}
        try:
            with connect() as c:
                nim = save_student_record(
                    c,
                    u,
                    fields,
                    is_create=True,
                    reason=reason,
                    audit_fn=audit,
                    lock_fn=lock_student,
                    recalculate_fn=recalculate,
                    stamp_fn=stamp,
                )
        except ValueError as e:
            raise HTTPException(400, str(e))
        flash(req, f"Data mahasiswa {nim} berhasil ditambahkan.")
        return redirect("/detail/" + nim)

    @router.post("/detail/{nim}/academic")
    async def update_academic(req: Request, nim: str):
        u = need(req, "kajur")
        f = await form(req)
        reason = text_field(f, "reason", 500)
        fields = {k: str(v) for k, v in f.items() if k != "csrf" and not isinstance(v, UploadFile)}
        fields["nim"] = nim
        try:
            with connect() as c:
                updated_nim = save_student_record(
                    c,
                    u,
                    fields,
                    is_create=False,
                    reason=reason,
                    audit_fn=audit,
                    lock_fn=lock_student,
                    recalculate_fn=recalculate,
                    stamp_fn=stamp,
                )
        except ValueError as e:
            raise HTTPException(400, str(e))
        flash(req, f"Data akademik {updated_nim} diperbarui dan estimasi kelulusan dihitung ulang.")
        return redirect("/detail/" + updated_nim)

    @router.post("/detail/{nim}/delete")
    async def delete_student(req: Request, nim: str):
        u = need(req, "kajur")
        f = await form(req)
        confirm_nim = text_field(f, "confirm_nim", 40)
        reason = text_field(f, "reason", 500)
        try:
            with connect() as c:
                remove_unused_student(
                    c,
                    u,
                    nim,
                    confirm_nim,
                    reason,
                    audit_fn=audit,
                    lock_fn=lock_student,
                )
        except ValueError as e:
            msg = str(e)
            raise HTTPException(409 if "riwayat" in msg or "akun" in msg else 400, msg)
        flash(req, f"Data mahasiswa {nim.upper()} yang belum memiliki aktivitas telah dihapus.")
        return redirect("/mahasiswa")

    @router.get("/mahasiswa/template-csv")
    def student_template_csv(req: Request):
        need(req, "kajur")
        cols = [
            "nim", "nama_mahasiswa", "angkatan", "status_mahasiswa", "dosen_pa",
            "jenis_kelamin", "jalur_masuk", "asal_daerah", "golongan_ukt",
            "status_sem1", "ips_sem1", "status_sem2", "ips_sem2",
            "status_sem3", "ips_sem3", "status_sem4", "ips_sem4",
            "ipk_sem4", "sks_sem1", "sks_sem2", "sks_sem3", "sks_sem4",
        ]
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(cols)
        return Response(
            "\ufeff" + buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=template-data-mahasiswa-ti-uho.csv"},
        )

    @router.post("/mahasiswa/import")
    async def import_students_csv(req: Request):
        u = need(req, "kajur")
        f = await form(req)
        up = f.get("file")
        if not isinstance(up, UploadFile) or not up.filename:
            raise HTTPException(400, "Pilih file CSV data mahasiswa terlebih dahulu.")
        raw = await up.read(5 * 1024 * 1024 + 1)
        if not raw or len(raw) > 5 * 1024 * 1024:
            raise HTTPException(400, "File CSV kosong atau melebihi batas 5 MB.")
        try:
            with connect() as c:
                created, updated, errors = import_students_csv_rows(
                    c,
                    u,
                    raw,
                    audit_fn=audit,
                    lock_fn=lock_student,
                    recalculate_fn=recalculate,
                    stamp_fn=stamp,
                )
        except ValueError as e:
            raise HTTPException(400, str(e))
        msg = f"Impor CSV selesai: {created} ditambah, {updated} diperbarui."
        if errors:
            msg += f" {len(errors)} baris dilewati ({'; '.join(errors[:3])})."
        flash(req, msg)
        return redirect("/mahasiswa")

    @router.get("/export")
    def export(req: Request):
        u = need(req, "admin", "dosen", "kajur")
        with connect() as c:
            rows = filtered(req, scope(c, u))
        return export_file(rows,req.query_params.get('format','csv'),u['role'],rekap=req.query_params.get('rekap')=='angkatan')

    async def upload_bytes(f, key, max_size):
        obj = f.get(key)
        if not isinstance(obj, UploadFile) or not obj.filename:
            return None
        data = await obj.read(max_size + 1)
        if not data or len(data) > max_size:
            raise HTTPException(400, "Berkas kosong atau melebihi batas ukuran.")
        return data

    def _ensure_user_photos(c):
        c.execute(
            "CREATE TABLE IF NOT EXISTS user_photos("
            "uid INTEGER PRIMARY KEY REFERENCES users(id),"
            "photo BLOB NOT NULL,photo_type TEXT NOT NULL,updated_at TEXT NOT NULL)"
        )

    def _encode_profile_webp(raw_bytes: bytes) -> bytes:
        try:
            with Image.open(io.BytesIO(raw_bytes)) as im:
                if im.format not in ("WEBP", "PNG", "JPEG") or im.width * im.height > 16_000_000:
                    raise ValueError()
                im = ImageOps.exif_transpose(im)
                if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
                    rgba = im.convert("RGBA")
                    bg = Image.new("RGB", rgba.size, (248, 250, 253))
                    bg.paste(rgba, mask=rgba.split()[-1])
                    im = bg
                else:
                    im = im.convert("RGB")
                im = ImageOps.fit(im, (450, 600), method=Image.Resampling.LANCZOS, centering=(0.5, 0.4))
                out = io.BytesIO()
                im.save(out, "WEBP", quality=82, method=6)
                return out.getvalue()
        except (UnidentifiedImageError, ValueError, OSError, Image.DecompressionBombError):
            raise HTTPException(400, "Foto harus berformat WebP, PNG, atau JPG yang valid (maks. 3 MB).")

    @router.post("/profil")
    async def upload_profile(req: Request):
        u = need(req, "mahasiswa")
        f = await form(req)
        phone = text_field(f, "phone", 40, False)
        email = text_field(f, "email", 160, False)
        bio = text_field(f, "bio", 1000, False)
        if email and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise HTTPException(400, "Format email tidak valid.")
        photo = await upload_bytes(f, "photo", 3 * 1024 * 1024)
        doc = await upload_bytes(f, "document", 5 * 1024 * 1024)
        if photo:
            photo = _encode_profile_webp(photo)
        if doc and not (doc.startswith(b"%PDF-") and b"%%EOF" in doc[-2048:]):
            raise HTTPException(400, "Dokumen harus PDF yang valid (maks. 5 MB).")
        with connect() as c:
            lock_student(c, u["ref"])
            _ensure_user_photos(c)
            previous = c.execute("SELECT bio,phone,email FROM profiles WHERE nim=?", (u["ref"],)).fetchone()
            if "bio" not in f and previous:
                bio = previous["bio"] or ""
            c.execute(
                "INSERT INTO profiles(nim,phone,email,bio,photo,photo_type,document) VALUES(?,?,?,?,?,?,?) ON CONFLICT(nim) DO UPDATE SET phone=excluded.phone,email=excluded.email,bio=excluded.bio,photo=COALESCE(excluded.photo,profiles.photo),photo_type=COALESCE(excluded.photo_type,profiles.photo_type),document=COALESCE(excluded.document,profiles.document)",
                (u["ref"], phone, email, bio, photo, "image/webp" if photo else None, doc),
            )
            if photo:
                c.execute(
                    "INSERT INTO user_photos(uid,photo,photo_type,updated_at) VALUES(?,?,?,?) "
                    "ON CONFLICT(uid) DO UPDATE SET photo=excluded.photo,photo_type=excluded.photo_type,updated_at=excluded.updated_at",
                    (u["id"], photo, "image/webp", stamp()),
                )
            audit(c, u, "Perbarui profil", u["ref"], None, {"foto_diperbarui": bool(photo), "dokumen_diperbarui": bool(doc)})
        flash(req, "Profil berhasil diperbarui (foto otomatis dikompres ke WebP). Data akademik resmi tidak diubah.")
        return redirect("/profil")

    @router.post("/account/photo")
    async def upload_account_photo(req: Request):
        u = need(req, "mahasiswa", "dosen", "admin", "kajur")
        f = await form(req)
        photo = await upload_bytes(f, "photo", 3 * 1024 * 1024)
        if not photo:
            raise HTTPException(400, "Pilih berkas foto profil terlebih dahulu (WebP, PNG, atau JPG, maks. 3 MB).")
        photo = _encode_profile_webp(photo)
        ts = stamp()
        with connect() as c:
            _ensure_user_photos(c)
            c.execute(
                "INSERT INTO user_photos(uid,photo,photo_type,updated_at) VALUES(?,?,?,?) "
                "ON CONFLICT(uid) DO UPDATE SET photo=excluded.photo,photo_type=excluded.photo_type,updated_at=excluded.updated_at",
                (u["id"], photo, "image/webp", ts),
            )
            if u["role"] == "mahasiswa":
                lock_student(c, u["ref"])
                c.execute(
                    "INSERT INTO profiles(nim,phone,email,bio,photo,photo_type,document) VALUES(?,NULL,NULL,NULL,?,?,NULL) "
                    "ON CONFLICT(nim) DO UPDATE SET photo=excluded.photo,photo_type=excluded.photo_type",
                    (u["ref"], photo, "image/webp"),
                )
            audit(c, u, "Perbarui foto profil", u["ref"], None, {"foto_diperbarui": True})
        flash(req, "Foto profil berhasil disimpan dalam format WebP yang ringan.")
        return redirect("/pengaturan")

    @router.post("/account/photo/delete")
    async def delete_account_photo(req: Request):
        u = need(req, "mahasiswa", "dosen", "admin", "kajur")
        await form(req)
        with connect() as c:
            _ensure_user_photos(c)
            c.execute("DELETE FROM user_photos WHERE uid=?", (u["id"],))
            if u["role"] == "mahasiswa":
                lock_student(c, u["ref"])
                c.execute("UPDATE profiles SET photo=NULL, photo_type=NULL WHERE nim=?", (u["ref"],))
            audit(c, u, "Hapus foto profil", u["ref"], None, {"foto_diperbarui": False})
        flash(req, "Foto profil telah dihapus.")
        return redirect("/pengaturan")

    @router.get("/account-photo/{uid}")
    def account_photo(req: Request, uid: int):
        u = need(req, "admin", "dosen", "mahasiswa", "kajur")
        with connect() as c:
            _ensure_user_photos(c)
            target = c.execute("SELECT id,role,ref FROM users WHERE id=?", (uid,)).fetchone()
            if not target:
                raise HTTPException(404)
            if target["role"] == "mahasiswa" and target["id"] != u["id"]:
                owned(c, u, target["ref"])
            r = c.execute("SELECT photo,photo_type FROM user_photos WHERE uid=?", (uid,)).fetchone()
            if not r and target["role"] == "mahasiswa":
                p = c.execute("SELECT photo,photo_type FROM profiles WHERE nim=?", (target["ref"],)).fetchone()
                if p and p["photo"] is not None:
                    r = p
        if not r or r["photo"] is None:
            raise HTTPException(404)
        return Response(
            bytes(r["photo"]),
            media_type=r["photo_type"] or "image/webp",
            headers={"Content-Disposition": "inline"},
        )

    @router.get("/profile-file/{nim}/{kind}")
    def profile_file(req: Request, nim: str, kind: str):
        u = need(req, "admin", "dosen", "mahasiswa", "kajur")
        with connect() as c:
            owned(c, u, nim)
            r = c.execute("SELECT photo,photo_type,document FROM profiles WHERE nim=?", (nim,)).fetchone()
        if not r or kind not in ("photo", "document") or r[kind] is None:
            raise HTTPException(404)
        return Response(
            bytes(r[kind]),
            media_type=(r["photo_type"] or "image/webp") if kind == "photo" else "application/pdf",
            headers={
                "Content-Disposition": "inline"
                if kind == "photo"
                else "attachment; filename=profil-" + nim + ".pdf"
            },
        )

    @router.post("/prestasi/add")
    async def add_achievement(req: Request):
        u = need(req, "mahasiswa")
        f = await form(req)
        kind = str(f.get("kind", ""))
        title = text_field(f, "title", 180)
        category = text_field(f, "category", 80)
        level = text_field(f, "level", 80)
        result = text_field(f, "result", 120)
        evidence = text_field(f, "evidence", 500)
        period = text_field(f, "period", 80, False)
        try:
            semester = int(str(f.get("semester", "")))
        except ValueError:
            raise HTTPException(400, "Semester tidak valid.")
        if kind == "prestasi" and category.casefold() == "organisasi":
            raise HTTPException(400, "Jabatan organisasi dicatat sebagai kegiatan, bukan prestasi lomba.")
        if kind == "prestasi" and result.casefold() in ("peserta", "partisipasi", "keikutsertaan", "tidak ada", "-"):
            raise HTTPException(400, "Partisipasi tanpa capaian harus diajukan sebagai kegiatan.")
        if kind not in ("prestasi", "kegiatan") or not 1 <= semester <= 24:
            raise HTTPException(400, "Jenis atau semester tidak valid.")
        with connect() as c:
            lock_student(c, u["ref"])
            s = owned(c, u, u["ref"])
            if s["status_mahasiswa"] != "aktif":
                raise HTTPException(400, "Hanya mahasiswa aktif yang dapat mengajukan.")
            cur_now = now_fn()
            elapsed = max(0, (cur_now.year - s["angkatan"]) * 12 + cur_now.month - 8)
            maxsem = min(24, elapsed // 6 + 1)
            if semester > maxsem:
                raise HTTPException(400, "Semester kegiatan belum berjalan.")
            if c.execute(
                "SELECT 1 FROM achievements WHERE nim=? AND lower(title)=lower(?) AND semester=? AND source=? AND state<>?",
                (u["ref"], title, semester, "lokal", "Ditolak"),
            ).fetchone():
                raise HTTPException(409, "Kegiatan dengan nama dan semester sama sudah diajukan.")
            id = secrets.token_hex(12)
            c.execute(
                "INSERT INTO achievements(id,nim,event_id,kind,category,level,result,semester,verified,state,source,title,evidence,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (id, u["ref"], "lokal-" + id, kind, category, level, result, semester, 0, "Menunggu verifikasi", "lokal", title, evidence, stamp()),
            )
            if period:
                c.execute("INSERT INTO achievement_details(id,period) VALUES(?,?)", (id, period))
            audit(c, u, "Ajukan prestasi/kegiatan", id, None, {"jenis": kind, "status": "Menunggu verifikasi"})
        flash(req, "Catatan dikirim. Prestasi kuliah terverifikasi hingga semester 4 otomatis diperhitungkan dalam estimasi kelulusan.")
        return redirect("/prestasi")

    @router.post("/prestasi/{aid}/detail")
    async def achievement_detail(req: Request, aid: str):
        u = need(req, "mahasiswa")
        f = await form(req)
        title = text_field(f, "title", 180)
        period = text_field(f, "period", 80, False)
        evidence = text_field(f, "evidence", 500)
        with connect() as c:
            r = c.execute("SELECT * FROM achievements WHERE id=?", (aid,)).fetchone()
            if not r or r["nim"] != u["ref"] or r["source"] != "simulasi":
                raise HTTPException(404, "Catatan prestasi tidak ditemukan.")
            lock_student(c, r["nim"])
            old = c.execute("SELECT * FROM achievement_details WHERE id=?", (aid,)).fetchone()
            if old and old["state"] == "Terverifikasi":
                raise HTTPException(409, "Detail sudah terverifikasi.")
            c.execute(
                "INSERT INTO achievement_details(id,title,period,evidence,state) VALUES(?,?,?,?,'Menunggu verifikasi') ON CONFLICT(id) DO UPDATE SET title=excluded.title,period=excluded.period,evidence=excluded.evidence,state=excluded.state,review_note=NULL",
                (aid, title, period, evidence),
            )
            audit(c, u, "Lengkapi nama prestasi", aid, None, {"nama": title, "periode": period})
        flash(req, "Detail prestasi diajukan untuk verifikasi.")
        return redirect("/prestasi")

    @router.post("/prestasi/{aid}/detail/verify")
    async def verify_achievement_detail(req: Request, aid: str):
        u = need(req, "admin", "dosen", "kajur")
        f = await form(req)
        action = str(f.get("action", ""))
        note = text_field(f, "note", 500, False)
        if action not in ("approve", "reject") or (action == "reject" and not note):
            raise HTTPException(400, "Tindakan atau alasan tidak valid.")
        with connect() as c:
            r = c.execute(
                "SELECT a.nim,d.state FROM achievements a JOIN achievement_details d ON d.id=a.id WHERE a.id=?",
                (aid,),
            ).fetchone()
            if not r:
                raise HTTPException(404)
            lock_student(c, r["nim"])
            owned(c, u, r["nim"])
            current = c.execute("SELECT state FROM achievement_details WHERE id=?", (aid,)).fetchone()
            if current["state"] != "Menunggu verifikasi":
                raise HTTPException(409, "Detail sudah diputuskan.")
            state = "Terverifikasi" if action == "approve" else "Ditolak"
            c.execute("UPDATE achievement_details SET state=?,review_note=? WHERE id=?", (state, note, aid))
            audit(c, u, "Verifikasi detail prestasi", aid, "Menunggu verifikasi", state, note)
        flash(req, "Verifikasi detail tersimpan.")
        return redirect("/prestasi")

    @router.post("/prestasi/{aid}/verify")
    async def verify_achievement(req: Request, aid: str):
        u = need(req, "dosen", "admin", "kajur")
        f = await form(req)
        action = str(f.get("action", ""))
        note = text_field(f, "note", 500, False)
        if action not in ("approve", "reject") or (action == "reject" and not note):
            raise HTTPException(400, "Alasan penolakan wajib diisi.")
        with connect() as c:
            p = c.execute("SELECT * FROM achievements WHERE id=?", (aid,)).fetchone()
            if not p:
                raise HTTPException(404)
            lock_student(c, p["nim"])
            s = owned(c, u, p["nim"])
            p = c.execute("SELECT * FROM achievements WHERE id=?", (aid,)).fetchone()
            if p["source"] != "lokal" or p["state"] != "Menunggu verifikasi":
                raise HTTPException(409, "Catatan ini tidak menunggu verifikasi lokal.")
            if action == "approve" and p["kind"] == "prestasi" and s["prestasi_sumber"] == "simulasi":
                dup = c.execute(
                    "SELECT 1 FROM achievements WHERE nim=? AND id<>? AND kind='prestasi' AND verified=1 AND source<>'topik3' AND semester=? AND lower(category)=lower(?) AND lower(level)=lower(?) AND lower(result)=lower(?)",
                    (p["nim"], aid, p["semester"], p["category"], p["level"], p["result"]),
                ).fetchone()
                if dup:
                    raise HTTPException(409, "Detail sama dengan catatan terverifikasi. Rekonsiliasi sebelum menghitung event baru.")
            c.execute(
                "UPDATE achievements SET verified=?,state=?,review_note=? WHERE id=?",
                (int(action == "approve"), "Terverifikasi" if action == "approve" else "Ditolak", note, aid),
            )
            recalculate(c, [p["nim"]])
            audit(c, u, "Verifikasi prestasi", aid, p["state"], "Terverifikasi" if action == "approve" else "Ditolak", note)
        flash(req, "Verifikasi tersimpan; fitur dan estimasi diperbarui sesuai cakupan sumber.")
        return redirect("/prestasi")

    return router
