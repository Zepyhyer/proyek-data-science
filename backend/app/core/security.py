"""Session, CSRF, scope authorization, and request validation helpers."""
import os
import secrets
from fastapi import HTTPException, Request
from fastapi.responses import RedirectResponse

from .config import EXTRA_STUDENT_ACCOUNTS
from .database import connect, student_rows


def redirect(url: str):
    return RedirectResponse(url, status_code=303)


def csrf(req: Request) -> str:
    if "csrf" not in req.session:
        req.session["csrf"] = secrets.token_urlsafe(32)
    return req.session["csrf"]


async def form(req: Request):
    f = await req.form(max_files=3, max_fields=30, max_part_size=6 * 1024 * 1024)
    if not secrets.compare_digest(str(f.get("csrf", "")), csrf(req)):
        raise HTTPException(403, "Token formulir tidak valid. Muat ulang halaman.")
    return f


def flash(req: Request, msg: str) -> None:
    req.session["flash"] = msg


def user(req: Request):
    uid = req.session.get("uid")
    if not uid:
        return None
    if hasattr(req.state, "identity"):
        return req.state.identity
    with connect() as c:
        r = c.execute(
            "SELECT id,role,login,ref,local_initial,auth_version FROM users WHERE id=?",
            (uid,),
        ).fetchone()
    u = dict(r) if r and r["auth_version"] == req.session.get("auth_version") else None
    req.state.identity = u
    return u


def need(req: Request, *roles):
    u = user(req)
    if not u or (roles and u["role"] not in roles):
        raise HTTPException(403, "Akses tidak diizinkan.")
    return u


def local_allowed(req: Request, strict: bool = False) -> bool:
    if os.environ.get("MONITOR_PRODUCTION") != "1" and os.environ.get("MONITOR_LOCAL_ONLY") != "1":
        return True
    loopback = req.url.hostname in ("localhost", "127.0.0.1", "::1") and not any(
        req.headers.get(k)
        for k in ("x-forwarded-host", "x-forwarded-for", "cf-connecting-ip", "cf-ray")
    )
    if strict or os.environ.get("MONITOR_PRODUCTION") == "1":
        return (
            loopback
            and req.client is not None
            and req.client.host in ("127.0.0.1", "::1", "localhost", "testclient")
        )
    return os.environ.get("MONITOR_DEMO_ONLINE") == "1" or loopback


def strict_initial_account(account) -> bool:
    return (account["role"] == "kajur" and str(account["login"]).lower() == "kajur") or (
        account["role"] == "mahasiswa"
        and (
            account["ref"] in EXTRA_STUDENT_ACCOUNTS
            or str(account["ref"]).startswith("E1E124")
        )
    )


def _raw_scope(c, u):
    if u["role"] in ("admin", "kajur"):
        return student_rows(c)
    if u["role"] == "dosen":
        return student_rows(c, "WHERE advisor=?", (u["ref"],))
    if u["role"] == "mahasiswa":
        return student_rows(c, "WHERE nim=?", (u["ref"],))
    return []


def scope(c, u):
    from backend.app.modules.akademik.khs import overlay
    return overlay(c, u, _raw_scope(c, u))


def owned(c, u, nim: str):
    s = student_rows(c, "WHERE nim=?", (nim,))
    if (
        not s
        or (u["role"] == "dosen" and s[0]["pembimbing_akademik"] != u["ref"])
        or (u["role"] == "mahasiswa" and u["ref"] != nim)
    ):
        raise HTTPException(404, "Mahasiswa tidak ditemukan.")
    from backend.app.modules.akademik.khs import overlay
    return overlay(c, u, s)[0]


def query_scope(u, alias: str = ""):
    pre = alias + "." if alias else ""
    if u["role"] == "dosen":
        return " WHERE " + pre + "advisor=?", (u["ref"],)
    if u["role"] == "mahasiswa":
        return " WHERE " + pre + "nim=?", (u["ref"],)
    return "", ()


def text_field(f, key: str, maximum: int = 300, required: bool = True) -> str:
    s = str(f.get(key, "")).strip()
    if (required and not s) or len(s) > maximum:
        raise HTTPException(400, f"Isian {key} tidak valid (maksimal {maximum} karakter).")
    return s


def safe_next(raw) -> str:
    s = str(raw or "").strip()
    if s.startswith("/") and not s.startswith("//") and "\n" not in s and "\r" not in s:
        return s
    return ""
