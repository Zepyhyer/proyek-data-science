"""FastAPI router for Topik 5 (EDOM — Evaluasi Dosen oleh Mahasiswa).

Dirancang agar dapat diakses langsung di /edom tanpa menunggu dataset CSV mahasiswa V6,
serta mendukung pemisahan data per semester (YYYY.1 Ganjil / YYYY.2 Genap) dan upload CSV/XLSX.
"""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response

from topic5_runtime import (
    ALLOWED_UPLOAD_FILES,
    CSV_FILES,
    DEFAULT_SEMESTER,
    PERKULIAHAN_XLSX,
    ROOT,
    SEMESTERS_DIR,
    UPLOAD_ALIASES,
    XLSX_FILE,
    clear_edom_cache,
    format_semester_label,
    load_edom_data,
    resolve_data_file,
    validate_semester_code,
)


def _safe_semester(semester: str | None) -> str:
    try:
        return validate_semester_code(semester)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


def _require_edom_access(req: Request, user_fn):
    u = user_fn(req)
    if not u or u.get("role") not in ("admin", "kajur"):
        raise HTTPException(403, "Menu Evaluasi EDOM hanya tersedia untuk Admin dan Kajur.")
    return u


def create_topic5_router(user_fn, csrf_fn, v6_status_fn, render_fn, default_nav=None) -> APIRouter:
    router = APIRouter()

    @router.get("/edom", response_class=HTMLResponse)
    def edom_page(req: Request):
        u = _require_edom_access(req, user_fn)
        built = ROOT / "frontend" / "dist" / "index.html"
        if req.headers.get("accept") == "application/json":
            v6_ready, v6_error = v6_status_fn()
            tab = req.query_params.get("tab", "ringkasan")
            sem = _safe_semester(req.query_params.get("semester", DEFAULT_SEMESTER))
            payload = {
                "page": "edom",
                "title": "Evaluasi Dosen (EDOM)",
                "u": u,
                "csrf": csrf_fn(req),
                "v6_ready": v6_ready,
                "v6_error": v6_error,
                "edom": load_edom_data(sem),
                "edom_tab": tab,
                "nav": list(default_nav or []),
                "model_version": "Analisis EDOM Terpadu",
            }
            if u:
                ctx = render_fn(req, u)
                payload.update(ctx)
            return JSONResponse(payload)
        if built.is_file():
            return HTMLResponse(built.read_text(encoding="utf-8"))
        return HTMLResponse(
            "<h1>Frontend React belum dibangun</h1><p>Jalankan <code>cd frontend && npm.cmd run build</code>.</p>",
            status_code=503,
        )

    @router.get("/edom/data")
    def edom_data(req: Request, semester: str = DEFAULT_SEMESTER):
        _require_edom_access(req, user_fn)
        sem = _safe_semester(semester)
        data = load_edom_data(sem)
        from backend.app.core.database import connect
        from integration import aggregates
        with connect() as c:
            data["portal_aggregates"] = aggregates(c)
            data["portal_periods"] = [dict(r) for r in c.execute("SELECT p.*,(SELECT COUNT(*) FROM edom_assignments a WHERE a.code=p.code) AS total,(SELECT COUNT(*) FROM edom_assignments a WHERE a.code=p.code AND a.submitted=1) AS submitted FROM edom_periods p ORDER BY p.code DESC")]
        return JSONResponse(data)

    @router.post("/edom/upload")
    async def edom_upload(
        req: Request,
        tahun: str = Form(""),
        periode: str = Form(""),
        semester: str = Form(""),
        files: list[UploadFile] = File(...),
    ):
        _require_edom_access(req, user_fn)
        import secrets
        if not secrets.compare_digest(req.headers.get("x-csrf-token",""),csrf_fn(req)): raise HTTPException(403,"Token formulir tidak valid.")
        if semester.strip():
            sem_code = _safe_semester(semester)
        else:
            yr = tahun.strip()
            pr = periode.strip()
            if not (yr.isdigit() and len(yr) == 4):
                raise HTTPException(400, "Tahun harus 4 digit angka (contoh: 2025).")
            if pr not in ("1", "2"):
                raise HTTPException(400, "Semester harus 1 (Ganjil) atau 2 (Genap).")
            sem_code = f"{yr}.{pr}"

        if not files:
            raise HTTPException(400, "Pilih minimal satu file CSV atau Excel.")

        target_dir = SEMESTERS_DIR / sem_code
        target_dir.mkdir(parents=True, exist_ok=True)

        saved: list[str] = []
        skipped: list[str] = []
        for up in files:
            raw_name = Path(up.filename or "").name.strip()
            if not raw_name:
                continue
            canonical = UPLOAD_ALIASES.get(raw_name.lower(), raw_name)
            # Match case-insensitively against allowed filenames
            allowed_map = {name.lower(): name for name in ALLOWED_UPLOAD_FILES}
            matched = allowed_map.get(canonical.lower())
            if not matched:
                skipped.append(raw_name)
                continue
            content = await up.read()
            if len(content) > 25 * 1024 * 1024:
                raise HTTPException(400, f"Ukuran file {raw_name} melebihi batas 25 MB.")
            import csv,io,zipfile
            if matched.endswith(".csv"):
                try:
                    reader=csv.DictReader(io.StringIO(content.decode("utf-8-sig")))
                    if not reader.fieldnames or len(reader.fieldnames)<2: raise ValueError()
                    original=resolve_data_file(matched,DEFAULT_SEMESTER)
                    if original.is_file():
                        with original.open(encoding="utf-8-sig") as source:
                            if set(csv.DictReader(source).fieldnames or []) != set(reader.fieldnames): raise ValueError()
                except Exception: raise HTTPException(400,"Header CSV tidak sesuai: "+matched)
            else:
                try:
                    with zipfile.ZipFile(io.BytesIO(content)) as z:
                        if "xl/workbook.xml" not in z.namelist() or sum(x.file_size for x in z.infolist())>80*1024*1024: raise ValueError()
                except Exception: raise HTTPException(400,"XLSX tidak valid.")
            tmp=target_dir/(matched+".tmp")
            tmp.write_bytes(content); tmp.replace(target_dir/matched)
            saved.append(matched)

        if not saved:
            raise HTTPException(
                400,
                "Tidak ada file yang dikenali. Gunakan nama file standar EDOM (mis. hasil_per_aspek.csv, hasil_per_dosen.csv, hasil_per_kelas.csv, dll.).",
            )

        clear_edom_cache()
        return JSONResponse({
            "ok": True,
            "semester": sem_code,
            "semester_label": format_semester_label(sem_code),
            "saved": saved,
            "skipped": skipped,
            "edom": load_edom_data(sem_code),
        })

    @router.get("/edom/export/xlsx")
    def edom_export_xlsx(req: Request, semester: str = DEFAULT_SEMESTER):
        _require_edom_access(req, user_fn)
        sem = _safe_semester(semester)
        path = resolve_data_file(XLSX_FILE, sem)
        if not path.is_file():
            raise HTTPException(404, f"File ringkasan Excel untuk semester {sem} tidak ditemukan.")
        return FileResponse(
            path,
            filename=f"{sem}_{XLSX_FILE}",
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )

    @router.get("/edom/export/perkuliahan_xlsx")
    def edom_export_perkuliahan_xlsx(req: Request, semester: str = DEFAULT_SEMESTER):
        _require_edom_access(req, user_fn)
        sem = _safe_semester(semester)
        path = resolve_data_file(PERKULIAHAN_XLSX, sem)
        if not path.is_file():
            raise HTTPException(404, f"File Excel evaluasi perkuliahan untuk semester {sem} tidak ditemukan.")
        return FileResponse(
            path,
            filename=f"{sem}_{PERKULIAHAN_XLSX}",
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )

    @router.get("/edom/export/laporan_ai")
    def edom_export_laporan_ai(req: Request, semester: str = DEFAULT_SEMESTER):
        _require_edom_access(req, user_fn)
        sem = _safe_semester(semester)
        md = (load_edom_data(sem).get("laporan_ai") or {}).get("markdown", "")
        return Response(
            content=md.encode("utf-8"),
            media_type="text/markdown; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="laporan_ai_edom_{sem}.md"'},
        )

    @router.get("/edom/export/{key}")
    def edom_export_csv(req: Request, key: str, semester: str = DEFAULT_SEMESTER):
        _require_edom_access(req, user_fn)
        sem = _safe_semester(semester)
        filename = CSV_FILES.get(key)
        if not filename:
            raise HTTPException(404, "File CSV tidak ditemukan.")
        path = resolve_data_file(filename, sem)
        if not path.is_file():
            raise HTTPException(404, f"File {filename} untuk semester {sem} belum tersedia.")
        return FileResponse(path, filename=f"{sem}_{filename}", media_type="text/csv; charset=utf-8")

    return router
