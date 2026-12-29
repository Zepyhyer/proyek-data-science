"""FastAPI routers and payload builders for Topik 5 (EDOM — Evaluasi Dosen oleh Mahasiswa).

Dirancang agar dapat diakses langsung di /edom tanpa menunggu dataset CSV mahasiswa V6,
serta mendukung pemisahan data per semester (YYYY.1 Ganjil / YYYY.2 Genap), upload CSV/XLSX,
serta portal kuesioner EDOM (edom-isi, edom-saya, edom-kelola).
"""
from __future__ import annotations

import csv
import io
import json
import re
import secrets
import uuid
import zipfile
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response

from backend.app.core.config import ROOT
from backend.app.core.database import connect, lock_student, now, stamp, student_rows
from .aggregator import QUESTIONS, aggregates, lecturer_key
from .runtime_service import (
    ALLOWED_UPLOAD_FILES,
    CSV_FILES,
    DEFAULT_SEMESTER,
    DOSEN_ASPEK_CSV,
    PERKULIAHAN_XLSX,
    SEMESTERS_DIR,
    UPLOAD_ALIASES,
    XLSX_FILE,
    clear_edom_cache,
    format_semester_label,
    list_semesters,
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
        with connect() as c:
            data["portal_aggregates"] = aggregates(c)
            data["portal_periods"] = [
                dict(r)
                for r in c.execute(
                    "SELECT p.*,(SELECT COUNT(*) FROM edom_assignments a WHERE a.code=p.code) AS total,(SELECT COUNT(*) FROM edom_assignments a WHERE a.code=p.code AND a.submitted=1) AS submitted FROM edom_periods p ORDER BY p.code DESC"
                )
            ]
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
        if not secrets.compare_digest(req.headers.get("x-csrf-token", ""), csrf_fn(req)):
            raise HTTPException(403, "Token formulir tidak valid.")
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
            if matched.endswith(".csv"):
                try:
                    reader = csv.DictReader(io.StringIO(content.decode("utf-8-sig")))
                    if not reader.fieldnames or len(reader.fieldnames) < 2:
                        raise ValueError()
                    original = resolve_data_file(matched, DEFAULT_SEMESTER)
                    if original.is_file() and matched != DOSEN_ASPEK_CSV:
                        with original.open(encoding="utf-8-sig") as source:
                            if set(csv.DictReader(source).fieldnames or []) != set(reader.fieldnames):
                                raise ValueError()
                except Exception:
                    raise HTTPException(400, "Header CSV tidak sesuai: " + matched)
            else:
                try:
                    with zipfile.ZipFile(io.BytesIO(content)) as z:
                        if "xl/workbook.xml" not in z.namelist() or sum(x.file_size for x in z.infolist()) > 80 * 1024 * 1024:
                            raise ValueError()
                except Exception:
                    raise HTTPException(400, "XLSX tidak valid.")
            tmp = target_dir / (matched + ".tmp")
            tmp.write_bytes(content)
            tmp.replace(target_dir / matched)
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


def edom_payload(c, u, p, q) -> dict:
    """Build page context payload for edom-saya, edom-isi, and edom-kelola."""
    if p == 'edom-saya':
        try:
            sem = validate_semester_code(q.get('semester'))
        except ValueError:
            raise HTTPException(400, 'Semester tidak valid.')
        edom_data = load_edom_data(sem)
        hist = [r for r in edom_data.get('dosen', []) if lecturer_key(r['dosen']) == lecturer_key(u['ref'])]
        sems = list_semesters()
        perk_src = edom_data.get('perkuliahan') or {}
        perk_sem = edom_data.get('semester_label') or sem
        if not perk_src.get('available'):
            alt = next((s for s in sems if s.get('perkuliahan_available')), None)
            if alt:
                alt_data = load_edom_data(alt['code'])
                perk_src = alt_data.get('perkuliahan') or {}
                perk_sem = alt_data.get('semester_label') or alt['label']
        perk_own = [r for r in perk_src.get('dosen', []) if lecturer_key(r['dosen']) == lecturer_key(u['ref'])]
        return {
            'edom_own': hist if len(hist) == 1 and (hist[0].get('n_mahasiswa') or 0) >= 5 else [],
            'edom_perkuliahan_own': perk_own if len(perk_own) == 1 else [],
            'edom_perkuliahan_semester': perk_sem,
            'edom_semesters': sems,
            'edom_aggregates': aggregates(c, u['ref']),
            'questions': QUESTIONS,
        }
    if p == 'edom-isi':
        return {
            'edom_assignments': [
                dict(r)
                for r in c.execute(
                    "SELECT a.id,a.course,a.lecturer,a.submitted,p.label,p.is_open,p.demo FROM edom_assignments a JOIN edom_periods p ON p.code=a.code WHERE a.nim=? ORDER BY a.code DESC,a.course",
                    (u['ref'],),
                )
            ],
            'questions': QUESTIONS,
        }
    if p == 'edom-kelola':
        periods = [
            dict(r)
            for r in c.execute(
                "SELECT p.*, (SELECT COUNT(*) FROM edom_assignments a WHERE a.code=p.code) AS total,(SELECT COUNT(*) FROM edom_assignments a WHERE a.code=p.code AND a.submitted=1) AS submitted FROM edom_periods p ORDER BY p.code DESC"
            )
        ]
        cohorts = [r['cohort'] for r in c.execute("SELECT DISTINCT cohort FROM students ORDER BY cohort DESC")]
        submissions = []
        for r in c.execute(
            """
            SELECT a.id, a.code, a.nim, a.course, a.lecturer,
                   p.label AS period_label, p.is_open,
                   s.cohort, s.data AS student_data
            FROM edom_assignments a
            JOIN edom_periods p ON p.code = a.code
            LEFT JOIN students s ON s.nim = a.nim
            WHERE a.submitted = 1
            ORDER BY a.code DESC, s.cohort DESC, a.nim ASC, a.course ASC
            """
        ):
            sd = json.loads(r['student_data']) if r['student_data'] else {}
            submissions.append({
                'id': r['id'],
                'code': r['code'],
                'period_label': r['period_label'],
                'is_open': r['is_open'],
                'nim': r['nim'],
                'nama': sd.get('nama_mahasiswa') or sd.get('Nama_Mahasiswa') or r['nim'],
                'cohort': r['cohort'],
                'course': r['course'],
                'lecturer': r['lecturer'],
                'status': 'Sudah diisi',
            })
        return {
            'edom_periods': periods,
            'edom_submissions': submissions,
            'edom_aggregates': aggregates(c),
            'questions': QUESTIONS,
            'edom_lecturers': [r['name'] for r in c.execute("SELECT name FROM advisor_catalog ORDER BY name")],
            'edom_cohorts': cohorts,
        }
    return {}


def create_edom_portal_router(need, form, flash, redirect) -> APIRouter:
    """Create FastAPI router for interactive EDOM portal actions (submit, period, toggle, assign)."""
    r = APIRouter()

    @r.post('/edom/submit')
    async def submit(req: Request):
        u = need(req, 'mahasiswa')
        f = await form(req)
        ident = str(f.get('assignment', ''))
        try:
            scores = [int(f.get('q' + str(i), 0)) for i in range(len(QUESTIONS))]
        except ValueError:
            raise HTTPException(400, 'Skor tidak valid.')
        if any(not 1 <= x <= 5 for x in scores):
            raise HTTPException(400, 'Lengkapi nilai 1–5.')
        comment = str(f.get('comment', '')).strip()
        if len(comment) > 1500:
            raise HTTPException(400, 'Komentar maksimal 1500 karakter.')
        with connect() as c:
            lock_student(c, u['ref'])
            a = c.execute(
                "SELECT a.*,p.is_open FROM edom_assignments a JOIN edom_periods p ON p.code=a.code WHERE a.id=? AND a.nim=?",
                (ident, u['ref']),
            ).fetchone()
            if not a:
                raise HTTPException(404)
            c.execute("UPDATE edom_periods SET is_open=is_open WHERE code=?", (a['code'],))
            active = c.execute("SELECT is_open FROM edom_periods WHERE code=?", (a['code'],)).fetchone()
            if a['submitted'] or not active['is_open']:
                raise HTTPException(409, 'Sudah diisi atau periode ditutup.')
            c.execute("UPDATE edom_assignments SET submitted=1 WHERE id=?", (ident,))
            c.execute(
                "INSERT INTO edom_responses VALUES(?,?,?,?,?,?)",
                (uuid.uuid4().hex, a['code'], a['course'], a['lecturer'], json.dumps(scores), comment),
            )
        flash(req, 'Evaluasi berhasil dikirim.')
        return redirect('/edom-isi')

    @r.post('/edom/period')
    async def period(req: Request):
        need(req, 'admin', 'kajur')
        f = await form(req)
        code = str(f.get('code', '')).strip()
        label = str(f.get('label', '')).strip()
        if not re.fullmatch(r'\d{4}\.[12]', code) or not 1 <= len(label) <= 150:
            raise HTTPException(400, 'Kode semester atau nama periode tidak valid.')
        with connect() as c:
            if c.execute("SELECT 1 FROM edom_periods WHERE code=?", (code,)).fetchone():
                raise HTTPException(409, 'Periode telah ada.')
            c.execute("INSERT INTO edom_periods VALUES(?,?,0,0)", (code, label))
        flash(req, 'Periode dibuat.')
        return redirect('/edom-kelola')

    @r.post('/edom/toggle')
    async def toggle(req: Request):
        need(req, 'admin', 'kajur')
        f = await form(req)
        with connect() as c:
            code = str(f.get('code', ''))
            row = c.execute("SELECT is_open FROM edom_periods WHERE code=?", (code,)).fetchone()
            if not row:
                raise HTTPException(404)
            if not row['is_open'] and c.execute("SELECT 1 FROM edom_responses WHERE code=?", (code,)).fetchone():
                raise HTTPException(
                    409,
                    'Periode dengan hasil telah ditutup. Buat periode baru untuk menjaga kerahasiaan hasil.',
                )
            c.execute("UPDATE edom_periods SET is_open=? WHERE code=?", (0 if row['is_open'] else 1, code))
        flash(req, 'Periode diperbarui.')
        return redirect('/edom-kelola')

    @r.post('/edom/assign')
    async def assign(req: Request):
        need(req, 'admin', 'kajur')
        f = await form(req)
        nim = str(f.get('nim', '')).strip().upper()
        course = str(f.get('course', '')).strip()
        lecturer = str(f.get('lecturer', ''))
        code = str(f.get('code', ''))
        if not 1 <= len(course) <= 200:
            raise HTTPException(400, 'Mata kuliah tidak valid.')
        with connect() as c:
            period_row = c.execute("SELECT * FROM edom_periods WHERE code=?", (code,)).fetchone()
            if not period_row:
                raise HTTPException(404, 'Periode tidak ditemukan.')
            if not period_row['is_open'] and c.execute("SELECT 1 FROM edom_responses WHERE code=?", (code,)).fetchone():
                raise HTTPException(409, 'Periode sudah ditutup final karena memiliki hasil responden.')
            if (
                not c.execute("SELECT 1 FROM students WHERE nim=?", (nim,)).fetchone()
                or not c.execute("SELECT 1 FROM advisor_catalog WHERE name=?", (lecturer,)).fetchone()
            ):
                raise HTTPException(400, 'Mahasiswa atau dosen tidak terdaftar.')
            c.execute(
                "INSERT OR IGNORE INTO edom_assignments(id,code,nim,course,lecturer) VALUES(?,?,?,?,?)",
                (uuid.uuid4().hex, code, nim, course, lecturer),
            )
        flash(req, 'Penugasan disimpan.')
        return redirect('/edom-kelola')

    @r.post('/edom/assign-cohort')
    async def assign_cohort(req: Request):
        need(req, 'admin', 'kajur')
        f = await form(req)
        course = str(f.get('course', '')).strip()
        lecturer = str(f.get('lecturer', ''))
        code = str(f.get('code', ''))
        try:
            cohort = int(f.get('cohort', ''))
        except ValueError:
            raise HTTPException(400, 'Angkatan tidak valid.')
        if not 1 <= len(course) <= 200:
            raise HTTPException(400, 'Mata kuliah tidak valid.')
        with connect() as c:
            period_row = c.execute("SELECT * FROM edom_periods WHERE code=?", (code,)).fetchone()
            if not period_row:
                raise HTTPException(404, 'Periode tidak ditemukan.')
            if not period_row['is_open'] and c.execute("SELECT 1 FROM edom_responses WHERE code=?", (code,)).fetchone():
                raise HTTPException(409, 'Periode sudah ditutup final karena memiliki hasil responden.')
            if not c.execute("SELECT 1 FROM advisor_catalog WHERE name=?", (lecturer,)).fetchone():
                raise HTTPException(400, 'Dosen tidak terdaftar.')
            rows = [s for s in student_rows(c, 'WHERE cohort=?', (cohort,)) if s['status_mahasiswa'] == 'aktif']
            if not rows:
                raise HTTPException(404, 'Tidak ada mahasiswa aktif pada angkatan tersebut.')
            added = 0
            for s in rows:
                cur = c.execute(
                    "INSERT OR IGNORE INTO edom_assignments(id,code,nim,course,lecturer) VALUES(?,?,?,?,?)",
                    (uuid.uuid4().hex, code, s['nim'], course, lecturer),
                )
                added += cur.rowcount
        flash(req, f'Penugasan ditambahkan untuk {added} mahasiswa aktif angkatan {cohort}.')
        return redirect('/edom-kelola')

    return r
