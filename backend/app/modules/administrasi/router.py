"""FastAPI routes for Modul Administrasi: manajemen pengguna, ubah sandi, dan audit log."""
import os
import secrets
from fastapi import APIRouter, HTTPException, Request

from backend.app.core.database import (
    audit,
    connect,
    create_account,
    hash_password,
    verify_password,
)
from backend.app.core.security import flash, form, need, redirect, text_field
from backend.app.modules.akademik.service import paginate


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
        except ValueError as e:
            raise HTTPException(400, str(e))
        return render(
            req,
            u=u,
            page="pengguna",
            title="Akun Baru",
            generated={"login": ident, "password": pw, "kind": "create"},
            accounts=[],
            advisors=[],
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
        return render(
            req,
            u=u,
            page="pengguna",
            title="Reset Password",
            generated={"login": r["login"], "password": pw, "kind": "reset"},
            accounts=[],
            advisors=[],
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
