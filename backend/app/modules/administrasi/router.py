"""FastAPI routes for Modul Administrasi: manajemen pengguna, ubah sandi, dan audit log."""
import json
import os
import re
import secrets
from fastapi import APIRouter, HTTPException, Request

from backend.app.core.database import (
    audit,
    connect,
    create_account,
    hash_password,
    lock_student,
    recalculate,
    stamp,
    verify_password,
)
from backend.app.core.security import flash, form, need, redirect, text_field
from backend.app.modules.akademik.service import paginate, save_student_record


def create_administrasi_router(render) -> APIRouter:
    router = APIRouter()

    @router.post("/password")
    async def password(req: Request):
        u = need(req)
        f = await form(req)
        old = str(f.get("old", ""))
        new = str(f.get("new", ""))
        confirm = str(f.get("confirm", ""))
        with connect() as c:
            r = c.execute("SELECT password FROM users WHERE id=?", (u["id"],)).fetchone()
            if (
                len(old) > 128
                or not verify_password(old, r["password"])
                or not 12 <= len(new) <= 128
                or new != confirm
                or new.casefold() in (u["login"].casefold(), old.casefold())
                or new.isdigit()
            ):
                raise HTTPException(400, "Sandi lama salah atau sandi baru harus 12–128 karakter dan berbeda.")
            c.execute(
                "UPDATE users SET password=?,local_initial=0,auth_version=auth_version+1 WHERE id=?",
                (hash_password(new), u["id"]),
            )
            audit(c, u, "Ubah kata sandi", u["login"], None, {"status": "diperbarui"})
        req.session["auth_version"] = u["auth_version"] + 1
        flash(req, "Kata sandi diperbarui.")
        return redirect("/pengaturan")

    @router.post("/pengguna/mahasiswa-baru")
    async def provision_maba(req: Request):
        u = need(req, "kajur")
        f = await form(req)
        nim = text_field(f, "nim", 32).upper()
        if not re.fullmatch(r"E1E1\d{2}[A-Z0-9]{2,8}", nim):
            raise HTTPException(
                400,
                "Format NIM wajib diawali E1E1 + 2 digit angkatan + nomor urut (contoh: E1E126001).",
            )
        derived_angkatan = 2000 + int(nim[4:6])
        if not 2015 <= derived_angkatan <= 2035:
            raise HTTPException(400, "Angkatan pada NIM harus berada di antara 2015 dan 2035.")
        ang_in = text_field(f, "angkatan", 10, False)
        if ang_in and ang_in != str(derived_angkatan):
            raise HTTPException(400, f"Angkatan harus sesuai dengan NIM ({derived_angkatan}).")

        nama = text_field(f, "nama_mahasiswa", 160, False)
        advisor = text_field(f, "advisor", 160, False)
        jenis_kelamin = text_field(f, "jenis_kelamin", 40, False)
        jalur_masuk = text_field(f, "jalur_masuk", 60, False)
        asal_daerah = text_field(f, "asal_daerah", 100, False)
        no_hp = text_field(f, "no_hp", 30, False)
        email = text_field(f, "email", 120, False)
        if email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            raise HTTPException(400, "Format alamat email tidak valid.")
        if no_hp and not re.fullmatch(r"[0-9+\-\s()]{8,25}", no_hp):
            raise HTTPException(400, "Nomor HP harus 8–25 karakter angka.")

        password_mode = str(f.get("password_mode", "nim")).strip().lower()
        if password_mode not in ("nim", "auto", "custom"):
            raise HTTPException(400, "Mode kata sandi tidak valid.")
        custom_pw = str(f.get("custom_password", ""))
        if password_mode == "custom":
            if not 6 <= len(custom_pw) <= 128:
                raise HTTPException(400, "Kata sandi manual harus 6–128 karakter.")
            pw_val = custom_pw
        elif password_mode == "auto":
            pw_val = secrets.token_urlsafe(12)
        else:
            pw_val = nim

        try:
            with connect() as c:
                if c.execute(
                    "SELECT 1 FROM users WHERE role='mahasiswa' AND (lower(login)=lower(?) OR upper(ref)=?)",
                    (nim, nim),
                ).fetchone():
                    raise HTTPException(400, f"Akun mahasiswa untuk NIM {nim} sudah terdaftar.")

                existing_stu = c.execute(
                    "SELECT nim, advisor, cohort, data FROM students WHERE upper(nim)=?",
                    (nim,),
                ).fetchone()
                if not existing_stu:
                    if len(nama) < 2:
                        raise HTTPException(400, "Nama lengkap mahasiswa wajib diisi (minimal 2 karakter).")
                    save_student_record(
                        c,
                        u,
                        {
                            "nim": nim,
                            "nama_mahasiswa": nama,
                            "angkatan": str(derived_angkatan),
                            "status_mahasiswa": "aktif",
                            "advisor": advisor,
                            "jenis_kelamin": jenis_kelamin,
                            "jalur_masuk": jalur_masuk,
                            "asal_daerah": asal_daerah,
                        },
                        is_create=True,
                        reason="Pendaftaran mahasiswa baru & pembuatan akun oleh Ketua Jurusan",
                        audit_fn=audit,
                        lock_fn=lock_student,
                        recalculate_fn=recalculate,
                        stamp_fn=stamp,
                    )
                    if no_hp or email:
                        c.execute(
                            "INSERT INTO profiles(nim, phone, email) VALUES(?,?,?) "
                            "ON CONFLICT(nim) DO UPDATE SET "
                            "phone=COALESCE(NULLIF(excluded.phone,''), profiles.phone), "
                            "email=COALESCE(NULLIF(excluded.email,''), profiles.email)",
                            (nim, no_hp or None, email or None),
                        )
                    student_created = True
                    student_name = nama
                    student_advisor = advisor or "Belum ditetapkan"
                    student_angkatan = derived_angkatan
                else:
                    stu_data = json.loads(existing_stu["data"])
                    student_created = False
                    student_name = stu_data.get("nama_mahasiswa") or nama or nim
                    student_advisor = existing_stu["advisor"] or "Belum ditetapkan"
                    student_angkatan = existing_stu["cohort"] or derived_angkatan

                ident, created_pw = create_account(c, "mahasiswa", nim, login=nim, password=pw_val)
                c.execute(
                    "UPDATE users SET local_initial=0 WHERE role='mahasiswa' AND lower(login)=lower(?)",
                    (ident,),
                )
                audit(
                    c,
                    u,
                    "Buat akun mahasiswa baru",
                    ident,
                    None,
                    {
                        "role": "mahasiswa",
                        "nama": student_name,
                        "angkatan": student_angkatan,
                        "data_baru": student_created,
                        "mode_sandi": password_mode,
                    },
                )
                accounts = [
                    dict(r) for r in c.execute("SELECT id,role,ref,login,local_initial FROM users ORDER BY role,login")
                ]
                advisors = [r["name"] for r in c.execute("SELECT name FROM advisor_catalog ORDER BY name")]
        except ValueError as e:
            raise HTTPException(400, str(e))

        return render(
            req,
            u=u,
            page="pengguna",
            title="Manajemen Pengguna",
            generated={
                "login": ident,
                "password": created_pw,
                "name": student_name,
                "angkatan": student_angkatan,
                "advisor": student_advisor,
                "student_created": student_created,
                "password_mode": password_mode,
                "kind": "maba",
            },
            accounts=accounts,
            advisors=advisors,
        )

    @router.post("/pengguna/create")
    async def provision(req: Request):
        u = need(req, "admin", "kajur")
        f = await form(req)
        role = str(f.get("role", ""))
        ref = text_field(f, "ref", 160, False)
        login = text_field(f, "login", 80, False)
        allowed = ("dosen", "mahasiswa", "admin", "kajur") if u["role"] == "kajur" else ("dosen", "mahasiswa")
        if role not in allowed:
            raise HTTPException(403, "Peran tidak diizinkan.")
        try:
            with connect() as c:
                ident, pw = create_account(c, role, ref, login)
                if os.getenv("MONITOR_PRODUCTION") == "1":
                    c.execute("UPDATE users SET local_initial=0 WHERE role=? AND lower(login)=lower(?)", (role, ident))
                audit(c, u, "Buat akun", ident, None, {"role": role})
                accounts = [
                    dict(r) for r in c.execute("SELECT id,role,ref,login,local_initial FROM users ORDER BY role,login")
                ]
                advisors = [r["name"] for r in c.execute("SELECT name FROM advisor_catalog ORDER BY name")]
        except ValueError as e:
            raise HTTPException(400, str(e))
        return render(
            req,
            u=u,
            page="pengguna",
            title="Akun Baru",
            generated={"login": ident, "password": pw, "kind": "create"},
            accounts=accounts,
            advisors=advisors,
        )

    @router.post("/pengguna/{uid}/reset")
    async def reset_account(req: Request, uid: int):
        u = need(req, "admin", "kajur")
        f = await form(req)
        if f.get("confirm") != "yes":
            raise HTTPException(400, "Konfirmasi reset diperlukan.")
        with connect() as c:
            r = c.execute("SELECT login,role FROM users WHERE id=?", (uid,)).fetchone()
            if not r:
                raise HTTPException(404)
            if r["role"] == "kajur" or (u["role"] == "admin" and r["role"] == "admin"):
                raise HTTPException(403, "Reset akun berprivilege tidak diizinkan.")
            pw = secrets.token_urlsafe(15)
            is_local_initial = 0 if os.getenv("MONITOR_PRODUCTION") == "1" else 1
            c.execute(
                "UPDATE users SET password=?,local_initial=?,auth_version=auth_version+1 WHERE id=?",
                (hash_password(pw), is_local_initial, uid),
            )
            audit(c, u, "Reset kata sandi", r["login"], None, {"role": r["role"]})
            accounts = [
                dict(row) for row in c.execute("SELECT id,role,ref,login,local_initial FROM users ORDER BY role,login")
            ]
            advisors = [row["name"] for row in c.execute("SELECT name FROM advisor_catalog ORDER BY name")]
        return render(
            req,
            u=u,
            page="pengguna",
            title="Reset Password",
            generated={"login": r["login"], "password": pw, "kind": "reset"},
            accounts=accounts,
            advisors=advisors,
        )

    @router.get("/audit")
    def audit_page(req: Request):
        u = need(req, "kajur")
        q = req.query_params.get("q", "").casefold().strip()
        with connect() as c:
            records = [dict(r) for r in c.execute("SELECT * FROM audit_log ORDER BY created DESC,id DESC")]
        if q:
            records = [
                r
                for r in records
                if q
                in " ".join(
                    str(r[k] or "")
                    for k in ("actor", "action", "target", "before_value", "after_value", "reason")
                ).casefold()
            ]
        rows, pg, pages, pagination = paginate(req, records, 20)
        return render(
            req,
            u=u,
            page="audit",
            title="Riwayat Perubahan",
            query=dict(req.query_params),
            audit_rows=rows,
            pg=pg,
            pages=pages,
            pagination=pagination,
            total_filtered=len(records),
        )

    return router
