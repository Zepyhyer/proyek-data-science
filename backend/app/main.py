"""Monitoring TI UHO — FastAPI application entrypoint and SPA page dispatcher."""
from contextlib import asynccontextmanager
import os
import secrets
import time

from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from jinja2 import Environment, FileSystemLoader, select_autoescape
from starlette.middleware.sessions import SessionMiddleware

from backend.app.core.config import DB, MODEL_VERSION, ROOT, SNAPSHOT
from backend.app.core.database import (
    connect,
    init,
    now,
    reminders,
    stamp,
    student_onboarding_status,
    verify_password,
    lock_student,
    audit,
)
from backend.app.core.advisor_names import KAJUR_OFFICIAL_NAME
from backend.app.core.integration_bridge import init_integration, payload as integrated_payload
from backend.app.core.navigation import EXTRA_ALLOWED_PAGES, INTEGRATED_PAGES, NAV, ROLES
from backend.app.core.security import (
    csrf,
    flash,
    form,
    local_allowed,
    need,
    owned,
    redirect,
    safe_next,
    scope,
    strict_initial_account,
    text_field,
    user,
)
from backend.app.modules.akademik.service import achievements, filtered, paginate, stats, status
from backend.app.modules.bimbingan.service import appointments, completed_meetings, confirmations, get_confirmation, pa_request_rows

DB.parent.mkdir(parents=True, exist_ok=True)
keyfile = DB.parent / "session.key"
if not keyfile.exists():
    try:
        fd = os.open(keyfile, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(secrets.token_hex(32))
    except FileExistsError:
        pass


@asynccontextmanager
async def lifespan(app):
    init()
    init_integration()
    yield


app = FastAPI(
    title="Sistem Informasi Akademik Terpadu TI UHO",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")
frontend_dist = ROOT / "frontend/dist-topik2"
if not (frontend_dist / "index.html").is_file():
    frontend_dist = ROOT / "frontend/dist"
app.mount("/assets", StaticFiles(directory=frontend_dist / "assets"), name="frontend-assets")
env = Environment(loader=FileSystemLoader(ROOT / "templates"), autoescape=select_autoescape(["html"]))
env.filters["status"] = status
env.filters["fmt"] = lambda x: "—" if x is None else str(round(x, 2)).replace(".", ",") if isinstance(x, float) else str(x)


SESSION_IDLE_SECONDS = max(60, int(os.getenv("MONITOR_SESSION_IDLE_SECONDS", str(10 * 60))))


@app.middleware("http")
async def account_gate(req: Request, call_next):
    try:
        length = int(req.headers.get("content-length", "0"))
    except ValueError:
        return Response("Ukuran permintaan tidak valid.", 400)
    if length > 12 * 1024 * 1024:
        return Response("Ukuran permintaan melebihi 12 MB.", 413)
    if req.method in ("POST", "PUT", "PATCH") and req.headers.get("transfer-encoding"):
        return Response("Gunakan Content-Length.", 411)
    u = user(req)
    if u and u["local_initial"] and not local_allowed(req, strict=strict_initial_account(u)):
        req.session.clear()
        return redirect("/")
    if u:
        now_ts = int(time.time())
        last_active = req.session.get("last_active")
        if last_active is not None and (now_ts - int(last_active)) > SESSION_IDLE_SECONDS:
            was_kajur = u["role"] == "kajur"
            req.session.clear()
            mins = max(1, SESSION_IDLE_SECONDS // 60)
            flash(req, f"Sesi berakhir otomatis karena tidak ada aktivitas selama {mins} menit. Silakan masuk kembali.")
            return redirect("/kajur/login" if was_kajur else "/")
        if req.headers.get("x-portal-background") != "1" and not req.url.path.startswith(("/static/", "/assets/")):
            if last_active is None or (now_ts - int(last_active)) >= 30:
                req.session["last_active"] = now_ts
        if u["role"] == "mahasiswa":
            allowed_onb = req.url.path in ("/lengkapi-data", "/logout", "/session/ping") or req.url.path.startswith(
                ("/static/", "/assets/", "/account-photo/", "/profile-file/")
            )
            if not allowed_onb:
                with connect() as c:
                    needs_onb = student_onboarding_status(c, u["ref"])["needs_onboarding"]
                if needs_onb:
                    if req.method == "GET":
                        return redirect("/lengkapi-data")
                    return JSONResponse(
                        {"detail": "Silakan lengkapi data diri Anda terlebih dahulu.", "redirect": "/lengkapi-data"},
                        status_code=403,
                    )
    res = await call_next(req)
    if not req.url.path.startswith("/static/"):
        res.headers["Cache-Control"] = "no-store"
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["X-Frame-Options"] = "DENY"
    res.headers["Referrer-Policy"] = "same-origin"
    res.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
        "script-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    )
    return res


app.add_middleware(
    SessionMiddleware,
    secret_key=os.getenv("MONITOR_SESSION_SECRET", "").strip() or keyfile.read_text(),
    same_site="lax",
    https_only=os.getenv("MONITOR_HTTPS") == "1",
    max_age=max(3600, SESSION_IDLE_SECONDS * 6),
)


def render(req: Request, template: str = "page.html", **ctx):
    u = ctx.pop("u", None)
    base = {
        "csrf": csrf(req),
        "flash": req.session.pop("flash", None),
        "snapshot": SNAPSHOT,
        "model_version": MODEL_VERSION,
        "role_label": ROLES.get(u["role"]) if u else None,
        "nav": NAV[u["role"]] if u else [],
        "u": u,
        "page": None,
        "title": "Masuk",
        "query": {},
        "display_name": u["ref"] if u else "",
        "avatar_url": None,
        "has_photo": False,
        "session_idle_seconds": SESSION_IDLE_SECONDS,
        "selected": "dosen",
        "error": None,
    }
    if u:
        with connect() as c:
            c.execute(
                "CREATE TABLE IF NOT EXISTS user_photos("
                "uid INTEGER PRIMARY KEY REFERENCES users(id),"
                "photo BLOB NOT NULL,photo_type TEXT NOT NULL,updated_at TEXT NOT NULL)"
            )
            up = c.execute("SELECT updated_at FROM user_photos WHERE uid=?", (u["id"],)).fetchone()
            if up:
                base["avatar_url"] = f"/account-photo/{u['id']}?v={up['updated_at']}"
                base["has_photo"] = True
            if u["role"] == "mahasiswa":
                own = owned(c, u, u["ref"])
                base["display_name"] = own["nama_mahasiswa"]
                base["nav"] = [
                    n
                    for n in NAV[u["role"]]
                    if n[0] != "pa" or (own["status_mahasiswa"] == "aktif" and not own["pembimbing_akademik"])
                ]
                if not base["has_photo"]:
                    pr = c.execute("SELECT photo_type FROM profiles WHERE nim=? AND photo IS NOT NULL", (u["ref"],)).fetchone()
                    if pr and pr["photo_type"]:
                        base["avatar_url"] = f"/profile-file/{u['ref']}/photo"
                        base["has_photo"] = True
    if u and u["role"] == "kajur":
        base["display_name"] = KAJUR_OFFICIAL_NAME
    context = base | ctx
    if req.headers.get("accept") == "application/json" or req.scope.get("portal_api"):
        from backend.app.shared.portal_contract import make_payload

        with connect() as c:
            payload = make_payload(
                context, c, scope, reminders, confirmations, appointments, achievements, pa_request_rows, filtered, req
            )
            if u and context.get("page") in INTEGRATED_PAGES:
                payload.update(integrated_payload(c, u, context["page"], req.query_params))
        return JSONResponse(jsonable_encoder(payload))
    if req.query_params.get("classic") == "1" or req.headers.get("x-portal-classic") == "1":
        return HTMLResponse(env.get_template(template).render(**context))
    return HTMLResponse((frontend_dist / "index.html").read_text(encoding="utf-8"))


@app.exception_handler(HTTPException)
async def error_page(req, exc):
    if req.scope.get("portal_api") or req.headers.get("accept") == "application/json":
        return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)
    return HTMLResponse(
        env.get_template("error.html").render(message=str(exc.detail), code=exc.status_code),
        status_code=exc.status_code,
    )


@app.get("/")
@app.get("/login")
def home(req: Request):
    nxt = safe_next(req.query_params.get("next"))
    u = user(req)
    if u:
        return redirect(nxt or "/dashboard")
    extra = {"next_url": nxt}
    if nxt.startswith(("/isi-minat", "/lapor-prestasi", "/maba-form")):
        extra.update(
            selected="mahasiswa",
            invite_notice="Masuk dengan akun mahasiswa (NIM) untuk langsung mengisi formulir.",
        )
    return render(req, "login.html", **extra)


@app.get("/kajur/login")
def kajur_home(req: Request):
    u = user(req)
    if u and u["role"] == "kajur":
        return redirect("/dashboard")
    return render(req, "login.html", kajur_login=True, selected="kajur", title="Portal Ketua Jurusan")


_failures = {}


@app.post("/login")
@app.post("/kajur/login")
async def login(req: Request):
    f = await form(req)
    is_kajur = req.url.path == "/kajur/login"
    role = "kajur" if is_kajur else str(f.get("role", ""))
    nxt = safe_next(f.get("next") or req.query_params.get("next"))

    def login_error(message):
        return render(
            req,
            "login.html",
            error=message,
            selected=role,
            kajur_login=is_kajur,
            next_url=nxt,
            title="Portal Ketua Jurusan" if is_kajur else "Masuk",
        )

    if not is_kajur and role not in ("admin", "dosen", "mahasiswa"):
        raise HTTPException(403, "Gunakan halaman login sesuai peran.")
    ident = str(f.get("identity", "")).strip()
    pw = str(f.get("password", ""))
    with connect() as c:
        r = c.execute("SELECT * FROM users WHERE role=? AND lower(login)=lower(?)", (role, ident)).fetchone()
        if not r:
            r = c.execute(
                "SELECT u.* FROM login_aliases a JOIN users u ON u.id=a.user_id WHERE a.role=? AND u.role=? AND lower(a.alias)=lower(?)",
                (role, role, ident),
            ).fetchone()
    t = time.monotonic()
    key = (role, (r["login"] if r else ident).casefold())
    for k, v in list(_failures.items()):
        if t - v[0] > 300:
            _failures.pop(k, None)
    if _failures.get(key, (0, 0))[1] >= 8:
        return login_error("Terlalu banyak percobaan. Coba kembali dalam 5 menit.")
    if not r or len(pw) > 128 or not verify_password(pw, r["password"]):
        if len(_failures) < 5000 or key in _failures:
            _failures[key] = (t, _failures.get(key, (t, 0))[1] + 1)
        return login_error("Identitas atau kata sandi tidak sesuai.")
    if r["local_initial"] and not local_allowed(req, strict=strict_initial_account(r)):
        return login_error("Akun awal hanya dapat digunakan secara lokal. Hubungi admin.")
    _failures.pop(key, None)
    req.session.clear()
    req.session.update(uid=r["id"], auth_version=r["auth_version"], last_active=int(time.time()))
    if role == "mahasiswa":
        with connect() as c:
            s = owned(c, dict(r), r["ref"])
            if s["status_mahasiswa"] == "aktif":
                c.execute(
                    "UPDATE students SET reminder_anchor=COALESCE(reminder_anchor,?) WHERE nim=?",
                    (now().date().isoformat(), r["ref"]),
                )
            needs_onb = student_onboarding_status(c, r["ref"])["needs_onboarding"]
        if needs_onb:
            return redirect("/lengkapi-data")
        if nxt:
            return redirect(nxt)
    return redirect("/dashboard")


@app.post("/logout")
async def logout(req: Request):
    await form(req)
    u = user(req)
    req.session.clear()
    return redirect("/kajur/login" if u and u["role"] == "kajur" else "/")


@app.get("/session/ping")
def session_ping(req: Request):
    u = user(req)
    return JSONResponse({"ok": bool(u), "idle": SESSION_IDLE_SECONDS})


@app.post("/alert/{key}")
async def update_alert(req: Request, key: str):
    u = need(req, "dosen", "kajur", "admin")
    f = await form(req)
    state = text_field(f, "status", 60)
    if state not in ("Belum ditindaklanjuti", "Dalam pendampingan", "Sudah ditindaklanjuti"):
        raise HTTPException(400, "Status tidak valid.")
    from backend.app.shared.portal_contract import alerts_for

    with connect() as c:
        alerts = alerts_for(c, u, scope(c, u), reminders)
        a = next((r for r in alerts if r["id"] == key), None)
        if not a:
            raise HTTPException(404)
        if not a.get("trackable"):
            raise HTTPException(400, "Buka halaman terkait untuk menindaklanjuti.")
        if a["nim"]:
            lock_student(c, a["nim"])
            owned(c, u, a["nim"])
        if a["topic"] == 2:
            c.execute(
                "INSERT INTO alert_tracking(alert_key,nim,state,updated_at) VALUES(?,?,?,?) ON CONFLICT(alert_key) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at",
                (key, a["nim"], state, stamp()),
            )
        else:
            c.execute(
                "INSERT INTO portal_alert_state VALUES(?,?,?) ON CONFLICT(alert_key) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at",
                (key, state, stamp()),
            )
        audit(c, u, "Tindak lanjut peringatan", a["nim"], a["status"], state)
    flash(req, "Status pendampingan diperbarui.")
    return redirect("/peringatan")


@app.post("/read-notifications")
async def read_notifications(req: Request):
    u = need(req)
    f = await form(req)
    nxt = safe_next(f.get("next"))
    from backend.app.shared.portal_contract import alerts_for

    with connect() as c:
        for a in alerts_for(c, u, scope(c, u), reminders):
            c.execute(
                "INSERT INTO notification_reads(uid,alert_key,read_at) VALUES(?,?,?) ON CONFLICT(uid,alert_key) DO UPDATE SET read_at=excluded.read_at",
                (u["id"], a["id"], stamp()),
            )
    flash(req, "Peringatan yang tersedia telah ditandai dibaca.")
    return redirect(nxt or "/notifikasi")


from backend.app.modules.administrasi.router import create_administrasi_router
from backend.app.modules.akademik.onboarding import create_onboarding_router
from backend.app.modules.akademik.router import create_akademik_router
from backend.app.modules.asisten.router import create_asisten_router
from backend.app.modules.bimbingan.router import create_bimbingan_router
from backend.app.modules.edom.router import create_edom_portal_router, create_topic5_router
from backend.app.modules.minat_prestasi.router import create_topic3_router
from backend.app.modules.riset.router import router as topik4_router
from backend.app.modules.tugas_akhir.router import create_topik1_router

app.include_router(create_onboarding_router(render))
app.include_router(create_akademik_router(render, lambda: now()))
app.include_router(create_bimbingan_router(render, lambda: now(), keyfile))
app.include_router(create_administrasi_router(render))
app.include_router(create_asisten_router())
app.include_router(create_topik1_router(user, csrf))
app.include_router(topik4_router)
app.include_router(create_topic3_router(connect, user, owned, form, flash, redirect, render))
edom_router = create_topic5_router(user, csrf, lambda: (True, None), lambda req, u: {})
edom_router.routes[:] = [r for r in edom_router.routes if r.path != "/edom"]
app.include_router(edom_router)
app.include_router(create_edom_portal_router(need, form, flash, redirect))


@app.get("/{page}")
def page(req: Request, page: str):
    u = user(req)
    if not u:
        return redirect("/")
    titles = {p: t for p, t, _ in NAV[u["role"]]}
    titles.update(EXTRA_ALLOWED_PAGES.get(u["role"], {}))
    titles["notifikasi"] = "Notifikasi"
    if page == "nilai" and u["role"] == "mahasiswa":
        return redirect("/monitoring")
    if page not in titles:
        if req.scope.get("portal_api") or req.headers.get("accept") == "application/json" or req.query_params.get("classic") == "1":
            raise HTTPException(404)
        return HTMLResponse((frontend_dist / "index.html").read_text(encoding="utf-8"))
    common = {"u": u, "page": page, "title": titles[page], "query": dict(req.query_params)}
    if page in INTEGRATED_PAGES:
        return render(req, **common)
    with connect() as c:
        rows = scope(c, u)
        s = rows[0] if u["role"] == "mahasiswa" and rows else None
        rs = reminders(c, rows)
        stats_all = stats(rows)
        shown = filtered(req, rows)
        if page == "peringatan":
            shown = [
                x
                for x in shown
                if x["status_mahasiswa"] == "aktif"
                and (
                    x["prediction"].get("perlu_tindak_lanjut_pa")
                    or rs[x["nim"]]["overdue"]
                    or not x["pembimbing_akademik"]
                    or not rs[x["nim"]]["anchor"]
                )
            ]
        table, p, pages, links = paginate(req, shown)
        common |= {
            "s": s,
            "stats": stats_all,
            "rows": table,
            "total_filtered": len(shown),
            "pg": p,
            "pages": pages,
            "pagination": links,
            "reminders": rs,
            "years": sorted({x["angkatan"] for x in rows}, reverse=True),
            "advisors": sorted({x["pembimbing_akademik"] for x in rows if x["pembimbing_akademik"]}),
            "states": sorted({status(x) for x in rows}),
            "reminder": rs.get(s["nim"]) if s else None,
        }
        if page in ("dashboard", "bimbingan"):
            common["appointments"] = appointments(c, u)
        if page == "dashboard":
            common["pa_pending"] = sum(r["state"] == "Menunggu" for r in pa_request_rows(c, u))
        if page in ("dashboard", "konfirmasi", "bimbingan"):
            common["confirm"] = confirmations(c, u)
        if page == "prestasi":
            a = achievements(c, u)
            q = req.query_params.get("q", "").casefold()
            state = req.query_params.get("review", "")
            a = [
                x
                for x in a
                if (
                    not q
                    or q
                    in (
                        x["nim"]
                        + " "
                        + x["name"]
                        + " "
                        + (x["title"] or "")
                        + " "
                        + (x.get("detail_title") or "")
                        + " "
                        + (x.get("illustrative_title") or "")
                        + " "
                        + (x.get("result") or "")
                        + " "
                        + (x.get("category") or "")
                        + " "
                        + (x.get("level") or "")
                        + " "
                        + (x.get("period") or "")
                    ).casefold()
                )
                and (not state or x["state"] == state)
            ]
            common["achievements"], common["pg"], common["pages"], common["pagination"] = paginate(req, a, 20)
        if page in ("dosen", "pengguna") and u["role"] in ("admin", "kajur"):
            common["advisors"] = [r["name"] for r in c.execute("SELECT name FROM advisor_catalog ORDER BY name")]
        if page == "dosen":
            common["directory"] = [
                {"name": pa, "stats": stats([x for x in rows if x["pembimbing_akademik"] == pa])}
                for pa in common["advisors"]
            ]
        if page == "pengguna":
            common["accounts"] = [
                dict(r) for r in c.execute("SELECT id,role,ref,login,local_initial FROM users ORDER BY role,login")
            ]
        if page == "profil" and s:
            r = c.execute(
                "SELECT phone,email,bio,photo_type,CASE WHEN document IS NULL THEN 0 ELSE 1 END AS has_document FROM profiles WHERE nim=?",
                (s["nim"],),
            ).fetchone()
            common["profile"] = dict(r) if r else {}
            common["profile_achievements"] = [a for a in achievements(c, u) if a["state"] == "Terverifikasi"]
        if s and page in ("dashboard", "monitoring"):
            common["history"] = [
                dict(r) for r in c.execute("SELECT * FROM notes WHERE nim=? AND shared=1 ORDER BY created DESC", (s["nim"],))
            ]
    return render(req, **common)


class ApiPrefix:
    """Same-origin API used by the original React navigation and forms."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].startswith("/api/"):
            scope = dict(scope)
            scope["path"] = scope["path"][4:]
            scope["raw_path"] = (
                scope.get("raw_path", scope["path"].encode())[4:]
                if "raw_path" in scope
                else scope["path"].encode()
            )
            scope["portal_api"] = True

            async def rewrite(message):
                if message["type"] == "http.response.start":
                    message = dict(message)
                    message["headers"] = [
                        (k, b"/api" + v if k == b"location" and v.startswith(b"/") and not v.startswith(b"//") else v)
                        for k, v in message["headers"]
                    ]
                await send(message)

            return await self.app(scope, receive, rewrite)
        await self.app(scope, receive, send)


app.add_middleware(ApiPrefix)

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", "8000")))
