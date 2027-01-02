"""API JSON Topik 1. Dipasang di ``/api/topik1/*`` (prefix /api dilepas oleh ApiPrefix di app.py)."""
import io
import json
import secrets
import zipfile
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from starlette.datastructures import UploadFile

from .service import (
    ALUR,
    BATAS_HARI,
    CATATAN,
    JENIS_UJIAN,
    MAX_SESI_PER_JAM,
    SLOT_UJIAN,
    UNIFORM_CAPACITY,
    DataMissing,
    store,
    upload_dir,
)
from .store_helpers import (
    KOMISI_DOCS,
    KOMISI_DOC_BY_KEY,
    MIN_SELESAI_HARI,
    PROPOSAL_DOCS,
    PROPOSAL_DOC_BY_KEY,
    SKRIPSI_DOCS,
    SKRIPSI_DOC_BY_KEY,
    YUDISIUM_DOCS,
    YUDISIUM_DOC_BY_KEY,
)

# section -> role yang boleh mengakses
ACCESS = {
    "status": {"mahasiswa"},
    "pengajuan": {"mahasiswa", "admin"},
    "dosen-ta": {"dosen"},
    "ringkasan": {"admin"},
    "monitoring": {"admin"},
    "jadwal": {"mahasiswa", "dosen", "admin"},
    "beban": {"dosen", "admin"},
    "opsi": {"admin"},
}



def create_topik1_router(user, csrf):
    router = APIRouter(prefix="/topik1", tags=["Topik 1 - Pembimbing, Penguji, Monitoring TA"])

    def current(req: Request, allowed_roles):
        u = user(req)
        if not u:
            raise HTTPException(401, "Silakan masuk kembali.")
        if u["role"] == "kajur" and "admin" in allowed_roles:
            u = dict(u, role="admin", actual_role="kajur")
        if u["role"] not in allowed_roles:
            raise HTTPException(403, "Akun ini tidak memiliki akses ke fitur tersebut.")
        try:
            return u, store()
        except DataMissing as exc:
            raise HTTPException(503, str(exc))

    async def read_json_csrf(req: Request):
        header = req.headers.get("x-csrf-token", "")
        if not secrets.compare_digest(header, csrf(req)):
            raise HTTPException(403, "Token tidak valid. Muat ulang halaman.")
        try:
            body = await req.json()
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise HTTPException(400, "Isi permintaan harus objek JSON.")
        if not isinstance(body, dict):
            raise HTTPException(400, "Isi permintaan harus objek JSON.")
        return body

    @router.post("/rekomendasi")
    async def post_rekomendasi(req: Request):
        u, st = current(req, {"admin"})
        body = await read_json_csrf(req)
        try:
            return JSONResponse(st.recommend(body, u["role"]))
        except PermissionError as exc:
            raise HTTPException(403, str(exc))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    async def _save_upload(file_obj, kind: str, label: str, required: bool = False) -> str:
        if not isinstance(file_obj, UploadFile) or not file_obj.filename:
            if required:
                raise HTTPException(400, f"{label} wajib diunggah (PDF atau DOCX).")
            return ""
        ext = Path(file_obj.filename).suffix.lower()
        if ext not in (".pdf", ".docx"):
            raise HTTPException(400, f"Format {label} hanya mendukung PDF atau DOCX.")
        data = await file_obj.read(5 * 1024 * 1024 + 1)
        if not data or len(data) > 5 * 1024 * 1024:
            raise HTTPException(400, f"Ukuran {label} maksimal 5 MB dan tidak boleh kosong.")
        if ext == ".pdf":
            if not data.startswith(b"%PDF-"):
                raise HTTPException(400, f"{label} harus berupa berkas PDF yang valid.")
        else:
            try:
                with zipfile.ZipFile(io.BytesIO(data)) as z:
                    names = set(z.namelist())
                    if "[Content_Types].xml" not in names or "word/document.xml" not in names:
                        raise ValueError()
                    if sum(info.file_size for info in z.infolist()) > 50 * 1024 * 1024:
                        raise ValueError()
            except Exception:
                raise HTTPException(400, f"{label} harus berupa berkas DOCX yang valid.")
        fname = f"{kind}_{secrets.token_hex(16)}{ext}"
        (upload_dir() / fname).write_bytes(data)
        return fname

    @router.post("/pengajuan")
    async def post_pengajuan(req: Request):
        u, st = current(req, {"mahasiswa"})
        ctype = (req.headers.get("content-type") or "").lower()
        saved_files = []
        if "multipart/form-data" in ctype or "application/x-www-form-urlencoded" in ctype:
            f = await req.form(max_files=5, max_fields=20, max_part_size=6 * 1024 * 1024)
            tok = req.headers.get("x-csrf-token", "") or str(f.get("csrf", ""))
            if not secrets.compare_digest(tok, csrf(req)):
                raise HTTPException(403, "Token tidak valid. Muat ulang halaman.")
            try:
                pa_file = await _save_upload(f.get("surat_pa"), "pa", "Dokumen Pengajuan Judul Tugas Akhir", required=False)
                if pa_file:
                    saved_files.append(pa_file)
                kbk_file = await _save_upload(
                    f.get("surat_kbk"), "kbk", "Dokumen Matriks Tugas Akhir", required=False
                )
                if kbk_file:
                    saved_files.append(kbk_file)
                plag_file = await _save_upload(
                    f.get("surat_plagiarisme"), "plagiarisme", "Dokumen Kemiripan Judul (Plagiarisme)", required=False
                )
                if plag_file:
                    saved_files.append(plag_file)
            except Exception:
                up = upload_dir()
                for fn in saved_files:
                    (up / fn).unlink(missing_ok=True)
                raise
            body = {
                "judul": str(f.get("judul") or ""),
                "abstrak": str(f.get("abstrak") or ""),
                "kbk": str(f.get("kbk") or ""),
                "surat_pa_file": pa_file,
                "surat_kbk_file": kbk_file,
                "surat_plagiarisme_file": plag_file,
            }
        else:
            raw_json = await read_json_csrf(req)
            body = {
                "judul": str(raw_json.get("judul") or ""),
                "abstrak": str(raw_json.get("abstrak") or ""),
                "kbk": str(raw_json.get("kbk") or ""),
                "surat_pa_file": "",
                "surat_kbk_file": "",
                "surat_plagiarisme_file": "",
            }
        try:
            created = st.create_pengajuan(u["ref"], body)
            return JSONResponse(dict(item=st._mask_for_mahasiswa(created), items=st.list_pengajuan("mahasiswa", u["ref"])))
        except ValueError as exc:
            up = upload_dir()
            for fn in saved_files:
                (up / fn).unlink(missing_ok=True)
            raise HTTPException(400, str(exc))

    @router.get("/pengajuan/{pid}/berkas/{kind}")
    def get_pengajuan_berkas(req: Request, pid: int, kind: str, download: str = ""):
        if kind not in ("pa", "kbk", "plagiarisme"):
            raise HTTPException(404, "Berkas tidak ditemukan.")
        u, st = current(req, {"mahasiswa", "dosen", "admin"})
        try:
            data, media, dl_name = st.get_pengajuan_file(pid, kind, u["role"], u["ref"])
        except PermissionError as exc:
            raise HTTPException(403, str(exc))
        except ValueError as exc:
            raise HTTPException(404, str(exc))
        disp = "attachment" if download == "1" else "inline"
        return Response(
            data,
            media_type=media,
            headers={"Content-Disposition": f'{disp}; filename="{dl_name}"'},
        )

    async def _save_stage_upload(
        file_obj,
        prefix: str,
        doc_key: str,
        label: str,
        allow_slides: bool = False,
        max_mb: int = 5,
    ):
        if not isinstance(file_obj, UploadFile) or not file_obj.filename:
            return None
        ext = Path(file_obj.filename).suffix.lower()
        allowed = (
            (".pdf", ".docx", ".pptx", ".ppt", ".jpg", ".jpeg", ".png", ".webp")
            if allow_slides
            else (".pdf", ".docx", ".jpg", ".jpeg", ".png", ".webp")
        )
        fmt_desc = "PDF, DOCX, PPTX, PPT, JPG, PNG, atau WebP" if allow_slides else "PDF, DOCX, JPG, PNG, atau WebP"
        if ext not in allowed:
            raise HTTPException(400, f"Format {label} hanya mendukung {fmt_desc}.")
        limit_bytes = max_mb * 1024 * 1024
        data = await file_obj.read(limit_bytes + 1)
        if not data or len(data) > limit_bytes:
            raise HTTPException(400, f"Ukuran {label} maksimal {max_mb} MB dan tidak boleh kosong.")
        if ext == ".pdf":
            if not data.startswith(b"%PDF-"):
                raise HTTPException(400, f"{label} harus berupa berkas PDF yang valid.")
        elif ext == ".docx":
            try:
                with zipfile.ZipFile(io.BytesIO(data)) as z:
                    names = set(z.namelist())
                    if "[Content_Types].xml" not in names or "word/document.xml" not in names:
                        raise ValueError()
                    if sum(info.file_size for info in z.infolist()) > 50 * 1024 * 1024:
                        raise ValueError()
            except Exception:
                raise HTTPException(400, f"{label} harus berupa berkas DOCX yang valid.")
        elif ext == ".pptx":
            try:
                with zipfile.ZipFile(io.BytesIO(data)) as z:
                    names = set(z.namelist())
                    if "[Content_Types].xml" not in names or not any(n.startswith("ppt/") for n in names):
                        raise ValueError()
                    if sum(info.file_size for info in z.infolist()) > 80 * 1024 * 1024:
                        raise ValueError()
            except Exception:
                raise HTTPException(400, f"{label} harus berupa berkas PPTX yang valid.")
        elif ext == ".ppt":
            if not data.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
                raise HTTPException(400, f"{label} harus berupa berkas PPT yang valid.")
        else:
            try:
                from PIL import Image
                with Image.open(io.BytesIO(data)) as img:
                    img.verify()
            except Exception:
                raise HTTPException(400, f"{label} harus berupa gambar JPG/PNG/WebP yang valid.")
        fname = f"{prefix}_{doc_key}_{secrets.token_hex(12)}{ext}"
        (upload_dir() / fname).write_bytes(data)
        orig_name = Path(file_obj.filename).name[:180]
        return fname, orig_name

    async def _extract_proposal_form(req: Request):
        f = await req.form(max_files=16, max_fields=32, max_part_size=6 * 1024 * 1024)
        tok = req.headers.get("x-csrf-token", "") or str(f.get("csrf", ""))
        if not secrets.compare_digest(tok, csrf(req)):
            raise HTTPException(403, "Token tidak valid. Muat ulang halaman.")
        saved = {}
        try:
            for doc_key, _, label, _ in PROPOSAL_DOCS:
                part = f.get(f"doc_{doc_key}") or f.get(doc_key)
                res = await _save_stage_upload(part, "prop", doc_key, label, allow_slides=False, max_mb=5)
                if res:
                    saved[doc_key] = res
        except Exception:
            up = upload_dir()
            for fn, _ in saved.values():
                (up / fn).unlink(missing_ok=True)
            raise
        return saved

    async def _extract_komisi_form(req: Request):
        f = await req.form(max_files=10, max_fields=24, max_part_size=11 * 1024 * 1024)
        tok = req.headers.get("x-csrf-token", "") or str(f.get("csrf", ""))
        if not secrets.compare_digest(tok, csrf(req)):
            raise HTTPException(403, "Token tidak valid. Muat ulang halaman.")
        saved = {}
        try:
            for doc_key, _, label, _ in KOMISI_DOCS:
                part = f.get(f"doc_{doc_key}") or f.get(doc_key)
                res = await _save_stage_upload(part, "komisi", doc_key, label, allow_slides=True, max_mb=10)
                if res:
                    saved[doc_key] = res
        except Exception:
            up = upload_dir()
            for fn, _ in saved.values():
                (up / fn).unlink(missing_ok=True)
            raise
        return saved

    async def _extract_skripsi_form(req: Request):
        f = await req.form(max_files=18, max_fields=36, max_part_size=11 * 1024 * 1024)
        tok = req.headers.get("x-csrf-token", "") or str(f.get("csrf", ""))
        if not secrets.compare_digest(tok, csrf(req)):
            raise HTTPException(403, "Token tidak valid. Muat ulang halaman.")
        saved = {}
        try:
            for doc_key, _, label, _ in SKRIPSI_DOCS:
                part = f.get(f"doc_{doc_key}") or f.get(doc_key)
                res = await _save_stage_upload(part, "skripsi", doc_key, label, allow_slides=False, max_mb=10)
                if res:
                    saved[doc_key] = res
        except Exception:
            up = upload_dir()
            for fn, _ in saved.values():
                (up / fn).unlink(missing_ok=True)
            raise
        return saved

    async def _extract_yudisium_form(req: Request):
        f = await req.form(max_files=10, max_fields=30, max_part_size=11 * 1024 * 1024)
        tok = req.headers.get("x-csrf-token", "") or str(f.get("csrf", ""))
        if not secrets.compare_digest(tok, csrf(req)):
            raise HTTPException(403, "Token tidak valid. Muat ulang halaman.")
        saved = {}
        try:
            for doc_key, _, label, _ in YUDISIUM_DOCS:
                part = f.get(f"doc_{doc_key}") or f.get(doc_key)
                res = await _save_stage_upload(part, "yudisium", doc_key, label, allow_slides=False, max_mb=10)
                if res:
                    saved[doc_key] = res
        except Exception:
            up = upload_dir()
            for fn, _ in saved.values():
                (up / fn).unlink(missing_ok=True)
            raise
        return saved

    async def _extract_stage_forms(req: Request):
        f = await req.form(max_files=42, max_fields=70, max_part_size=11 * 1024 * 1024)
        tok = req.headers.get("x-csrf-token", "") or str(f.get("csrf", ""))
        if not secrets.compare_digest(tok, csrf(req)):
            raise HTTPException(403, "Token tidak valid. Muat ulang halaman.")
        prop_saved = {}
        komisi_saved = {}
        skripsi_saved = {}
        yudisium_saved = {}
        try:
            for doc_key, _, label, _ in PROPOSAL_DOCS:
                part = f.get(f"doc_{doc_key}") or f.get(doc_key)
                res = await _save_stage_upload(part, "prop", doc_key, label, allow_slides=False, max_mb=5)
                if res:
                    prop_saved[doc_key] = res
            for doc_key, _, label, _ in KOMISI_DOCS:
                part = f.get(f"doc_{doc_key}") or f.get(doc_key)
                res = await _save_stage_upload(part, "komisi", doc_key, label, allow_slides=True, max_mb=10)
                if res:
                    komisi_saved[doc_key] = res
            for doc_key, _, label, _ in SKRIPSI_DOCS:
                part = f.get(f"doc_{doc_key}") or f.get(doc_key)
                res = await _save_stage_upload(part, "skripsi", doc_key, label, allow_slides=False, max_mb=10)
                if res:
                    skripsi_saved[doc_key] = res
            for doc_key, _, label, _ in YUDISIUM_DOCS:
                part = f.get(f"doc_{doc_key}") or f.get(doc_key)
                res = await _save_stage_upload(part, "yudisium", doc_key, label, allow_slides=False, max_mb=10)
                if res:
                    yudisium_saved[doc_key] = res
        except Exception:
            up = upload_dir()
            for fn, _ in (*prop_saved.values(), *komisi_saved.values(), *skripsi_saved.values(), *yudisium_saved.values()):
                (up / fn).unlink(missing_ok=True)
            raise
        return prop_saved, komisi_saved, skripsi_saved, yudisium_saved

    @router.post("/pengajuan/{pid}/tahap-berikutnya")
    async def post_pengajuan_tahap_berikutnya(req: Request, pid: int):
        u, st = current(req, {"mahasiswa"})
        ctype = (req.headers.get("content-type") or "").lower()
        proposal_files = {}
        komisi_files = {}
        skripsi_files = {}
        yudisium_files = {}
        if "multipart/form-data" in ctype or "application/x-www-form-urlencoded" in ctype:
            proposal_files, komisi_files, skripsi_files, yudisium_files = await _extract_stage_forms(req)
        else:
            await read_json_csrf(req)
        try:
            updated = st.advance_tahap_pengajuan(
                u["ref"],
                pid,
                proposal_files=proposal_files,
                komisi_files=komisi_files,
                skripsi_files=skripsi_files,
                yudisium_files=yudisium_files,
            )
            sched, real = st.scoped_schedule("mahasiswa", u["ref"])
            mon_rows = st.scoped_monitor("mahasiswa", u["ref"])
            return JSONResponse(
                dict(
                    item=st._mask_for_mahasiswa(updated),
                    items=st.list_pengajuan("mahasiswa", u["ref"]),
                    auto_jadwal=updated.get("auto_jadwal"),
                    row=mon_rows[0] if mon_rows else None,
                    jadwal=sched,
                    jadwal_riil=real,
                )
            )
        except ValueError as exc:
            up = upload_dir()
            for fn, _ in (*proposal_files.values(), *komisi_files.values(), *skripsi_files.values(), *yudisium_files.values()):
                (up / fn).unlink(missing_ok=True)
            raise HTTPException(400, str(exc))

    @router.post("/pengajuan/{pid}/ajukan-jadwal")
    async def post_pengajuan_ajukan_jadwal(req: Request, pid: int):
        u, st = current(req, {"mahasiswa"})
        await read_json_csrf(req)
        try:
            updated = st.request_jadwal_ujian(u["ref"], pid)
            mon_rows = st.scoped_monitor("mahasiswa", u["ref"])
            return JSONResponse(
                dict(
                    item=st._mask_for_mahasiswa(updated),
                    items=st.list_pengajuan("mahasiswa", u["ref"]),
                    auto_jadwal=updated.get("auto_jadwal"),
                    row=mon_rows[0] if mon_rows else None,
                    **jadwal_payload(st, "mahasiswa", u["ref"]),
                )
            )
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/pengajuan/{pid}/berkas-proposal")
    async def post_pengajuan_berkas_proposal(req: Request, pid: int):
        u, st = current(req, {"mahasiswa"})
        proposal_files = await _extract_proposal_form(req)
        try:
            updated = st.save_proposal_berkas(u["ref"], pid, proposal_files)
            return JSONResponse(dict(item=st._mask_for_mahasiswa(updated), items=st.list_pengajuan("mahasiswa", u["ref"])))
        except ValueError as exc:
            up = upload_dir()
            for fn, _ in proposal_files.values():
                (up / fn).unlink(missing_ok=True)
            raise HTTPException(400, str(exc))

    @router.get("/pengajuan/{pid}/berkas-proposal/{doc_key}")
    def get_pengajuan_berkas_proposal(req: Request, pid: int, doc_key: str, download: str = ""):
        if doc_key not in PROPOSAL_DOC_BY_KEY:
            raise HTTPException(404, "Berkas tidak ditemukan.")
        u, st = current(req, {"mahasiswa", "dosen", "admin"})
        try:
            data, media, dl_name = st.get_proposal_berkas_file(pid, doc_key, u["role"], u["ref"])
        except PermissionError as exc:
            raise HTTPException(403, str(exc))
        except ValueError as exc:
            raise HTTPException(404, str(exc))
        disp = "attachment" if download == "1" else "inline"
        return Response(
            data,
            media_type=media,
            headers={"Content-Disposition": f'{disp}; filename="{dl_name}"'},
        )

    @router.post("/pengajuan/{pid}/berkas-komisi")
    async def post_pengajuan_berkas_komisi(req: Request, pid: int):
        u, st = current(req, {"mahasiswa"})
        komisi_files = await _extract_komisi_form(req)
        try:
            updated = st.save_komisi_berkas(u["ref"], pid, komisi_files)
            return JSONResponse(dict(item=st._mask_for_mahasiswa(updated), items=st.list_pengajuan("mahasiswa", u["ref"])))
        except ValueError as exc:
            up = upload_dir()
            for fn, _ in komisi_files.values():
                (up / fn).unlink(missing_ok=True)
            raise HTTPException(400, str(exc))

    @router.get("/pengajuan/{pid}/berkas-komisi/{doc_key}")
    def get_pengajuan_berkas_komisi(req: Request, pid: int, doc_key: str, download: str = ""):
        if doc_key not in KOMISI_DOC_BY_KEY:
            raise HTTPException(404, "Berkas tidak ditemukan.")
        u, st = current(req, {"mahasiswa", "dosen", "admin"})
        try:
            data, media, dl_name = st.get_komisi_berkas_file(pid, doc_key, u["role"], u["ref"])
        except PermissionError as exc:
            raise HTTPException(403, str(exc))
        except ValueError as exc:
            raise HTTPException(404, str(exc))
        disp = "attachment" if download == "1" else "inline"
        return Response(
            data,
            media_type=media,
            headers={"Content-Disposition": f'{disp}; filename="{dl_name}"'},
        )

    @router.post("/pengajuan/{pid}/berkas-skripsi")
    async def post_pengajuan_berkas_skripsi(req: Request, pid: int):
        u, st = current(req, {"mahasiswa"})
        skripsi_files = await _extract_skripsi_form(req)
        try:
            updated = st.save_skripsi_berkas(u["ref"], pid, skripsi_files)
            return JSONResponse(dict(item=st._mask_for_mahasiswa(updated), items=st.list_pengajuan("mahasiswa", u["ref"])))
        except ValueError as exc:
            up = upload_dir()
            for fn, _ in skripsi_files.values():
                (up / fn).unlink(missing_ok=True)
            raise HTTPException(400, str(exc))

    @router.get("/pengajuan/{pid}/berkas-skripsi/{doc_key}")
    def get_pengajuan_berkas_skripsi(req: Request, pid: int, doc_key: str, download: str = ""):
        if doc_key not in SKRIPSI_DOC_BY_KEY:
            raise HTTPException(404, "Berkas tidak ditemukan.")
        u, st = current(req, {"mahasiswa", "dosen", "admin"})
        try:
            data, media, dl_name = st.get_skripsi_berkas_file(pid, doc_key, u["role"], u["ref"])
        except PermissionError as exc:
            raise HTTPException(403, str(exc))
        except ValueError as exc:
            raise HTTPException(404, str(exc))
        disp = "attachment" if download == "1" else "inline"
        return Response(
            data,
            media_type=media,
            headers={"Content-Disposition": f'{disp}; filename="{dl_name}"'},
        )

    @router.post("/pengajuan/{pid}/berkas-yudisium")
    async def post_pengajuan_berkas_yudisium(req: Request, pid: int):
        u, st = current(req, {"mahasiswa"})
        yudisium_files = await _extract_yudisium_form(req)
        try:
            updated = st.save_yudisium_berkas(u["ref"], pid, yudisium_files)
            return JSONResponse(dict(item=st._mask_for_mahasiswa(updated), items=st.list_pengajuan("mahasiswa", u["ref"])))
        except ValueError as exc:
            up = upload_dir()
            for fn, _ in yudisium_files.values():
                (up / fn).unlink(missing_ok=True)
            raise HTTPException(400, str(exc))

    @router.get("/pengajuan/{pid}/berkas-yudisium/{doc_key}")
    def get_pengajuan_berkas_yudisium(req: Request, pid: int, doc_key: str, download: str = ""):
        if doc_key not in YUDISIUM_DOC_BY_KEY:
            raise HTTPException(404, "Berkas tidak ditemukan.")
        u, st = current(req, {"mahasiswa", "dosen", "admin"})
        try:
            data, media, dl_name = st.get_yudisium_berkas_file(pid, doc_key, u["role"], u["ref"])
        except PermissionError as exc:
            raise HTTPException(403, str(exc))
        except ValueError as exc:
            raise HTTPException(404, str(exc))
        disp = "attachment" if download == "1" else "inline"
        return Response(
            data,
            media_type=media,
            headers={"Content-Disposition": f'{disp}; filename="{dl_name}"'},
        )

    @router.post("/pengajuan/{pid}/revisi")
    async def post_revisi_pengajuan(req: Request, pid: int):
        u, st = current(req, {"mahasiswa"})
        ctype = (req.headers.get("content-type") or "").lower()
        saved_files = []
        if "multipart/form-data" in ctype or "application/x-www-form-urlencoded" in ctype:
            f = await req.form(max_files=5, max_fields=20, max_part_size=6 * 1024 * 1024)
            tok = req.headers.get("x-csrf-token", "") or str(f.get("csrf", ""))
            if not secrets.compare_digest(tok, csrf(req)):
                raise HTTPException(403, "Token tidak valid. Muat ulang halaman.")
            try:
                pa_file = await _save_upload(f.get("surat_pa"), "pa", "Dokumen Pengajuan Judul Tugas Akhir", required=False)
                if pa_file:
                    saved_files.append(pa_file)
                kbk_file = await _save_upload(
                    f.get("surat_kbk"), "kbk", "Dokumen Matriks Tugas Akhir", required=False
                )
                if kbk_file:
                    saved_files.append(kbk_file)
                plag_file = await _save_upload(
                    f.get("surat_plagiarisme"), "plagiarisme", "Dokumen Kemiripan Judul (Plagiarisme)", required=False
                )
                if plag_file:
                    saved_files.append(plag_file)
            except Exception:
                up = upload_dir()
                for fn in saved_files:
                    (up / fn).unlink(missing_ok=True)
                raise
            body = {
                "judul": str(f.get("judul") or ""),
                "abstrak": str(f.get("abstrak") or ""),
                "kbk": str(f.get("kbk") or ""),
                "surat_pa_file": pa_file,
                "surat_kbk_file": kbk_file,
                "surat_plagiarisme_file": plag_file,
            }
        else:
            raw_json = await read_json_csrf(req)
            body = {
                "judul": str(raw_json.get("judul") or ""),
                "abstrak": str(raw_json.get("abstrak") or ""),
                "kbk": str(raw_json.get("kbk") or ""),
                "surat_pa_file": "",
                "surat_kbk_file": "",
                "surat_plagiarisme_file": "",
            }
        try:
            updated = st.revise_pengajuan(u["ref"], pid, body)
            return JSONResponse(dict(item=st._mask_for_mahasiswa(updated), items=st.list_pengajuan("mahasiswa", u["ref"])))
        except ValueError as exc:
            up = upload_dir()
            for fn in saved_files:
                (up / fn).unlink(missing_ok=True)
            raise HTTPException(400, str(exc))

    @router.post("/pengajuan/{pid}/batal")
    async def post_batal_pengajuan(req: Request, pid: int):
        u, st = current(req, {"mahasiswa"})
        await read_json_csrf(req)
        try:
            st.cancel_pengajuan(u["ref"], pid)
            return JSONResponse(dict(ok=True, items=st.list_pengajuan("mahasiswa", u["ref"])))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/pengajuan/{pid}/tetapkan")
    async def post_tetapkan_pengajuan(req: Request, pid: int):
        u, st = current(req, {"admin"})
        body = await read_json_csrf(req)
        actor = "Ketua Jurusan" if u.get("actual_role") == "kajur" else "Administrator"
        try:
            updated = st.assign_pengajuan(pid, body, actor)
            return JSONResponse(
                dict(
                    item=updated,
                    items=st.list_pengajuan(u["role"], u["ref"]),
                    dosen=st.options()["dosen"],
                )
            )
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/pengajuan/{pid}/tolak")
    async def post_tolak_pengajuan(req: Request, pid: int):
        u, st = current(req, {"admin"})
        body = await read_json_csrf(req)
        actor = "Ketua Jurusan" if u.get("actual_role") == "kajur" else "Administrator"
        try:
            updated = st.reject_pengajuan(pid, body, actor)
            return JSONResponse(
                dict(
                    item=updated,
                    items=st.list_pengajuan(u["role"], u["ref"]),
                    dosen=st.options()["dosen"],
                )
            )
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/pengajuan/{pid}/acc-pembimbing")
    async def post_acc_pembimbing(req: Request, pid: int):
        u, st = current(req, {"dosen", "admin"})
        await read_json_csrf(req)
        actual = u.get("actual_role") or u["role"]
        try:
            updated = st.acc_pembimbing_pengajuan(pid, u["ref"], actual)
            return JSONResponse(dict(item=updated, items=st.list_pengajuan(u["role"], u["ref"])))
        except PermissionError as exc:
            raise HTTPException(403, str(exc))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.get("/penguji-skor")
    def get_penguji_skor(req: Request, nim: str = "", judul: str = "", penguji: str = ""):
        _, st = current(req, {"admin", "dosen", "mahasiswa"})
        p_list = [x.strip() for x in str(penguji or "").split("||") if x.strip()]
        if not p_list and penguji:
            p_list = [x.strip() for x in str(penguji).split("/") if x.strip()]
        return JSONResponse(st.score_penguji_for_student(nim=nim, judul=judul, penguji_list=p_list))

    @router.post("/penguji-urutan")
    async def post_reorder_penguji(req: Request):
        u, st = current(req, {"admin"})
        body = await read_json_csrf(req)
        nim = str(body.get("nim") or "").strip()
        penguji = body.get("penguji") or []
        actor = "Ketua Jurusan" if u.get("actual_role") == "kajur" else "Administrator"
        try:
            res = st.reorder_penguji(nim, penguji, actor)
            return JSONResponse(res)
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/monitoring/{nim}/tahap")
    async def post_monitoring_tahap(req: Request, nim: str):
        u, st = current(req, {"admin"})
        body = await read_json_csrf(req)
        tahap = str(body.get("tahap") or "").strip()
        actor = "Ketua Jurusan" if u.get("actual_role") == "kajur" else "Administrator"
        try:
            res = st.set_tahap(nim, tahap, actor)
            return monitoring_payload(st, u, res)
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/monitoring/{nim}/lulus")
    async def post_monitoring_lulus(req: Request, nim: str):
        u, st = current(req, {"admin"})
        await read_json_csrf(req)
        try:
            res = st.mark_lulus(nim, "Ketua Jurusan" if u.get("actual_role") == "kajur" else "Administrator")
            return monitoring_payload(st, u, res)
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/monitoring/{nim}/batal-lulus")
    async def post_monitoring_batal_lulus(req: Request, nim: str):
        u, st = current(req, {"admin"})
        await read_json_csrf(req)
        try:
            res = st.unmark_lulus(nim)
            return monitoring_payload(st, u, res)
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    def monitoring_actor(u):
        return "Ketua Jurusan" if u.get("actual_role") == "kajur" else "Administrator"

    def monitoring_payload(st, u, res, **extra):
        rows = st.scoped_monitor("admin", u["ref"])
        st_stats = st.stats(rows)
        q75_live, sum_live = st.live_summary(rows=rows)
        return JSONResponse(
            dict(
                result=res,
                rows=rows,
                stats=st_stats,
                q75=q75_live,
                ringkasan_dosen=sum_live,
                angkatan=sorted({r["angkatan"] for r in rows}),
                tahun_lulus_list=sorted(st_stats.get("lulus_per_tahun", {}).keys(), reverse=True),
                **extra,
            )
        )

    @router.post("/monitoring")
    async def post_monitoring_tambah(req: Request):
        u, st = current(req, {"admin"})
        body = await read_json_csrf(req)
        try:
            return monitoring_payload(st, u, st.add_mahasiswa_ta(body, monitoring_actor(u)))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.get("/monitoring/template")
    def get_monitoring_template(req: Request, fmt: str = "xlsx"):
        _, st = current(req, {"admin"})
        data, media, dl_name = st.build_mahasiswa_ta_template(fmt=fmt)
        return Response(
            data,
            media_type=media,
            headers={"Content-Disposition": f'attachment; filename="{dl_name}"'},
        )

    @router.post("/monitoring/import")
    async def post_monitoring_import(req: Request):
        u, st = current(req, {"admin"})
        f = await req.form(max_files=2, max_fields=10, max_part_size=6 * 1024 * 1024)
        tok = req.headers.get("x-csrf-token", "") or str(f.get("csrf", ""))
        if not secrets.compare_digest(tok, csrf(req)):
            raise HTTPException(403, "Token tidak valid. Muat ulang halaman.")
        file_obj = f.get("file")
        if not isinstance(file_obj, UploadFile) or not file_obj.filename:
            raise HTTPException(400, "Pilih berkas CSV atau Excel (.xlsx) terlebih dahulu.")
        ext = Path(file_obj.filename).suffix.lower()
        if ext not in (".csv", ".xlsx"):
            raise HTTPException(400, "Format berkas hanya mendukung CSV (.csv) atau Excel (.xlsx).")
        raw = await file_obj.read(5 * 1024 * 1024 + 1)
        if not raw or len(raw) > 5 * 1024 * 1024:
            raise HTTPException(400, "Ukuran berkas maksimal 5 MB dan tidak boleh kosong.")
        if ext == ".xlsx":
            try:
                with zipfile.ZipFile(io.BytesIO(raw)) as z:
                    if "[Content_Types].xml" not in set(z.namelist()):
                        raise ValueError()
                    if sum(info.file_size for info in z.infolist()) > 50 * 1024 * 1024:
                        raise ValueError()
            except Exception:
                raise HTTPException(400, "Berkas harus berupa file Excel (.xlsx) yang valid.")
        update_existing = str(f.get("update_existing") or "").strip().lower() in ("1", "true", "ya", "yes", "on")
        try:
            res = st.import_mahasiswa_ta_file(file_obj.filename, raw, monitoring_actor(u), update_existing=update_existing)
            return monitoring_payload(st, u, res)
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/monitoring/{nim}/ubah")
    async def post_monitoring_ubah(req: Request, nim: str):
        u, st = current(req, {"admin"})
        body = await read_json_csrf(req)
        try:
            return monitoring_payload(st, u, st.update_mahasiswa_ta(nim, body, monitoring_actor(u)))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/monitoring/{nim}/hapus")
    async def post_monitoring_hapus(req: Request, nim: str):
        u, st = current(req, {"admin"})
        await read_json_csrf(req)
        try:
            return monitoring_payload(st, u, st.delete_mahasiswa_ta(nim, monitoring_actor(u)))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    def jadwal_payload(st, role, ref):
        d = st.d
        sched, real = st.scoped_schedule(role, ref)
        is_admin = role == "admin"
        key = st.dosen_key(ref) if role == "dosen" else None
        dosen_nama = (st.profile_by_key[key]["Dosen"] if (key and key in st.profile_by_key) else ref) if role == "dosen" else None
        cands = st.all_exam_candidates() if is_admin else []
        pengajuan_aktif = None
        if role == "mahasiswa":
            my_subs = st.list_pengajuan("mahasiswa", ref)
            pengajuan_aktif = next((x for x in my_subs if x.get("status") == "Ditetapkan"), None)
        return dict(
            jadwal=sched,
            jadwal_riil=real,
            rooms=d["rooms"],
            slots=SLOT_UJIAN,
            jenis_list=[j for j in JENIS_UJIAN if j != "Sidang Komisi"],
            max_sesi_per_jam=MAX_SESI_PER_JAM,
            dosen_nama=dosen_nama,
            pengajuan_aktif=pengajuan_aktif,
            benchmark=st.friday_benchmark if is_admin else [],
            milp_meta=st.friday_meta if is_admin else None,
            total_kandidat=len(cands) if is_admin else None,
            exam_candidates=cands,
            occupied_slots=st.occupied_slots() if is_admin else [],
            teaching_busy=d["teaching_busy"] if is_admin else {},
            doc_names={p["key"]: p["Dosen"] for p in d["profiles"]} if is_admin else {},
        )

    @router.post("/jadwal")
    async def post_jadwal(req: Request):
        u, st = current(req, {"admin"})
        body = await read_json_csrf(req)
        try:
            created = st.create_jadwal(body, monitoring_actor(u))
            return JSONResponse(dict(item=created, **jadwal_payload(st, "admin", u["ref"])))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/jadwal/{jid}/ubah")
    async def post_ubah_jadwal(req: Request, jid: int):
        u, st = current(req, {"admin"})
        body = await read_json_csrf(req)
        try:
            updated = st.update_jadwal(jid, body, monitoring_actor(u))
            return JSONResponse(dict(item=updated, **jadwal_payload(st, "admin", u["ref"])))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/jadwal/{jid}/fix")
    async def post_fix_jadwal(req: Request, jid: int):
        u, st = current(req, {"admin"})
        await read_json_csrf(req)
        try:
            updated = st.fix_jadwal(jid, monitoring_actor(u))
            return JSONResponse(dict(item=updated, **jadwal_payload(st, "admin", u["ref"])))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/jadwal/{jid}/hapus")
    async def post_hapus_jadwal(req: Request, jid: int):
        u, st = current(req, {"admin"})
        await read_json_csrf(req)
        try:
            deleted = st.delete_jadwal(jid)
            return JSONResponse(dict(deleted=deleted, **jadwal_payload(st, "admin", u["ref"])))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/jadwal/optimasi-milp")
    async def post_optimasi_milp(req: Request):
        u, st = current(req, {"admin"})
        await read_json_csrf(req)
        try:
            meta = st.run_milp_friday()
            return JSONResponse(jadwal_payload(st, "admin", u["ref"]) | {"milp_meta": meta})
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.get("/{section}")
    def get_section(req: Request, section: str):
        if section not in ACCESS:
            raise HTTPException(404, "Tidak ditemukan.")
        u, st = current(req, ACCESS[section])
        role, ref = u["role"], u["ref"]
        d = st.d
        out = dict(role=role, catatan=CATATAN)

        if section == "status":
            rows = st.scoped_monitor(role, ref)
            sched, real = st.scoped_schedule(role, ref)
            pengajuan = st.list_pengajuan(role, ref)
            out.update(
                found=bool(rows),
                row=rows[0] if rows else None,
                alur=ALUR,
                batas=BATAS_HARI,
                min_selesai_hari=MIN_SELESAI_HARI,
                jadwal=sched,
                jadwal_riil=real,
                pengajuan=pengajuan,
                kbk=sorted(set(st.engine.groups)),
            )
        elif section == "pengajuan":
            out.update(
                items=st.list_pengajuan(role, ref),
                kbk=sorted(set(st.engine.groups)),
            )
        elif section == "dosen-ta":
            out.update(st.dosen_ta(ref))
        elif section == "monitoring":
            rows = st.scoped_monitor(role, ref)
            st_stats = st.stats(rows)
            q75_live, sum_live = st.live_summary(rows=rows if role == "admin" else None)
            out.update(
                rows=rows,
                stats=st_stats,
                q75=q75_live,
                batas=BATAS_HARI,
                min_selesai_hari=MIN_SELESAI_HARI,
                angkatan=sorted({r["angkatan"] for r in rows}),
                tahun_lulus_list=sorted(st_stats.get("lulus_per_tahun", {}).keys(), reverse=True),
                ringkasan_dosen=sum_live if role == "admin" else [],
                dosen_options=st.dosen_titled_options() if role == "admin" else [],
                pa_options=st.pa_options() if role == "admin" else [],
            )
        elif section == "jadwal":
            out.update(jadwal_payload(st, role, ref))
        elif section == "beban":
            out.update(st.beban(role, ref))
        elif section == "ringkasan":
            rows = st.scoped_monitor("admin", ref)
            sched, real = st.scoped_schedule("admin", ref)
            live = st.live_profiles(rows=rows)
            q75_live, _ = st.live_summary(rows=rows)
            titled_map = st._titled_dosen_map()

            def _brief_mhs(r):
                return dict(
                    nim=r["nim"],
                    nama=r["nama"],
                    hp=r.get("hp") or "",
                    angkatan=r["angkatan"],
                    tahap=r["tahap"],
                    hari_n=r["hari_n"],
                    batas_hari=r.get("batas_hari"),
                    lewat_batas=bool(r.get("lewat_batas")),
                    lewat_batas_tone=r.get("lewat_batas_tone") or "",
                    kategori=r["kategori"],
                    tahun_lulus=r.get("tahun_lulus") or "",
                    P1=r.get("P1") or "",
                    P2=r.get("P2") or "",
                )

            lewat_rows = sorted(
                [
                    r
                    for r in rows
                    if r.get("kategori") == "Melewati Batas"
                    or str(r.get("kategori", "")).startswith("Periksa")
                    or r["lewat_batas"]
                ],
                key=lambda r: -(r["hari_n"] or 0),
            )
            aktif_rows = sorted(
                [r for r in rows if r["tahap"] in ("Belum Proposal", "Proposal", "Sidang Komisi", "Skripsi")],
                key=lambda r: (r["tahap"], -(r["hari_n"] or 0), r["nama"].casefold()),
            )
            lulus_rows = sorted(
                [r for r in rows if r["kategori"] == "Lulus"],
                key=lambda r: (-(int(r["angkatan"]) if str(r["angkatan"]).isdigit() else 0), r["nama"].casefold()),
            )
            out.update(
                stats=st.stats(rows),
                batas=BATAS_HARI,
                q75=q75_live,
                jadwal_total=len(sched),
                jadwal_riil_total=len(real),
                kandidat=len(st.all_exam_candidates()),
                pengajuan_menunggu=st.count_pengajuan_otomatis(),
                profiles=[
                    dict(
                        key=p["key"],
                        Dosen=p["Dosen"],
                        Dosen_Gelar=titled_map.get(p["key"], p["Dosen"]),
                        KBK=p["KBK"],
                        Status=p["Status"],
                        Homebase=p["Homebase"],
                        P1=p["P1"],
                        P2=p["P2"],
                        Total_Pembimbing=p["Total_Pembimbing"],
                        Ketua_Penguji=p["Ketua_Penguji"],
                        Anggota_Penguji_1=p["Anggota_Penguji_1"],
                        Anggota_Penguji_2=p["Anggota_Penguji_2"],
                        Anggota_Penguji=p["Anggota_Penguji"],
                        Penguji=p["Penguji"],
                        Lulus=p["Lulus"],
                        Lulus_P1=p["Lulus_P1"],
                        Lulus_P2=p["Lulus_P2"],
                        Kapasitas_Pembimbing=p["Kapasitas_Pembimbing"],
                        Kapasitas_P1=p["Kapasitas_P1"],
                        Kapasitas_P2=p["Kapasitas_P2"],
                        Kapasitas_Ketua_Penguji=p["Kapasitas_Ketua_Penguji"],
                        Kapasitas_Anggota_Penguji=p["Kapasitas_Anggota_Penguji"],
                        Kapasitas_Penguji=p["Kapasitas_Penguji"],
                        sisa_pembimbing=p["sisa_pembimbing"],
                        sisa_p1=p["sisa_p1"],
                        sisa_p2=p["sisa_p2"],
                        sisa_ketua_penguji=p["sisa_ketua_penguji"],
                        sisa_anggota_penguji=p["sisa_anggota_penguji"],
                        over_pembimbing=p["over_pembimbing"],
                        over_p1=p["over_p1"],
                        over_p2=p["over_p2"],
                        over_ketua_penguji=p["over_ketua_penguji"],
                        over_anggota_penguji=p["over_anggota_penguji"],
                        over_penguji=p["over_penguji"],
                        is_over=p["is_over"],
                        bisa_ketua_penguji=p["bisa_ketua_penguji"],
                    )
                    for p in live
                ],
                capacity=dict(UNIFORM_CAPACITY),
                top_lewat=lewat_rows[:8],
                list_lewat_batas=[_brief_mhs(r) for r in lewat_rows],
                list_sedang_ta=[_brief_mhs(r) for r in aktif_rows],
                list_lulus=[_brief_mhs(r) for r in lulus_rows],
                list_jadwal_riil=real,
            )
        elif section == "opsi":
            out.update(
                **st.options(),
                pengajuan=st.list_pengajuan(role, ref),
            )
        return JSONResponse(out)

    return router
