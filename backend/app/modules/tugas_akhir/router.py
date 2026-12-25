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

    async def _save_upload(file_obj, kind: str, label: str) -> str:
        if not isinstance(file_obj, UploadFile) or not file_obj.filename:
            raise HTTPException(400, f"{label} wajib diunggah (PDF atau DOCX).")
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
        if "multipart/form-data" in ctype:
            f = await req.form(max_files=4, max_fields=20, max_part_size=6 * 1024 * 1024)
            tok = req.headers.get("x-csrf-token", "") or str(f.get("csrf", ""))
            if not secrets.compare_digest(tok, csrf(req)):
                raise HTTPException(403, "Token tidak valid. Muat ulang halaman.")
            pa_file = await _save_upload(f.get("surat_pa"), "pa", "Dokumen Pengajuan Tugas Akhir")
            saved_files.append(pa_file)
            try:
                kbk_file = await _save_upload(f.get("surat_kbk"), "kbk", "Dokumen Kartu Bimbingan Tugas Akhir")
                saved_files.append(kbk_file)
            except Exception:
                (upload_dir() / pa_file).unlink(missing_ok=True)
                raise
            body = {
                "judul": str(f.get("judul") or ""),
                "abstrak": str(f.get("abstrak") or ""),
                "kbk": str(f.get("kbk") or ""),
                "surat_pa_file": pa_file,
                "surat_kbk_file": kbk_file,
            }
        else:
            await read_json_csrf(req)
            raise HTTPException(
                400,
                "Dokumen Pengajuan Tugas Akhir dan Dokumen Kartu Bimbingan Tugas Akhir wajib diunggah (PDF atau DOCX).",
            )
        try:
            created = st.create_pengajuan(u["ref"], body)
            return JSONResponse(dict(item=created, items=st.list_pengajuan("mahasiswa", u["ref"])))
        except ValueError as exc:
            up = upload_dir()
            for fn in saved_files:
                (up / fn).unlink(missing_ok=True)
            raise HTTPException(400, str(exc))

    @router.get("/pengajuan/{pid}/berkas/{kind}")
    def get_pengajuan_berkas(req: Request, pid: int, kind: str, download: str = ""):
        if kind not in ("pa", "kbk"):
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

    @router.post("/monitoring/{nim}/tahap")
    async def post_monitoring_tahap(req: Request, nim: str):
        u, st = current(req, {"admin"})
        body = await read_json_csrf(req)
        tahap = str(body.get("tahap") or "").strip()
        actor = "Ketua Jurusan" if u.get("actual_role") == "kajur" else "Administrator"
        try:
            res = st.set_tahap(nim, tahap, actor)
            rows = st.scoped_monitor("admin", u["ref"])
            return JSONResponse(dict(result=res, rows=rows, stats=st.stats(rows)))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/monitoring/{nim}/lulus")
    async def post_monitoring_lulus(req: Request, nim: str):
        u, st = current(req, {"admin"})
        await read_json_csrf(req)
        try:
            res = st.mark_lulus(nim, "Ketua Jurusan" if u.get("actual_role") == "kajur" else "Administrator")
            rows = st.scoped_monitor("admin", u["ref"])
            return JSONResponse(dict(result=res, rows=rows, stats=st.stats(rows)))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @router.post("/monitoring/{nim}/batal-lulus")
    async def post_monitoring_batal_lulus(req: Request, nim: str):
        u, st = current(req, {"admin"})
        await read_json_csrf(req)
        try:
            res = st.unmark_lulus(nim)
            rows = st.scoped_monitor("admin", u["ref"])
            return JSONResponse(dict(result=res, rows=rows, stats=st.stats(rows)))
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    def jadwal_payload(st, role, ref):
        d = st.d
        sched, real = st.scoped_schedule(role, ref)
        is_admin = role == "admin"
        key = st.dosen_key(ref) if role == "dosen" else None
        dosen_nama = (st.profile_by_key[key]["Dosen"] if (key and key in st.profile_by_key) else ref) if role == "dosen" else None
        cands = st.all_exam_candidates() if is_admin else []
        return dict(
            jadwal=sched,
            jadwal_riil=real,
            rooms=d["rooms"],
            slots=SLOT_UJIAN,
            jenis_list=list(JENIS_UJIAN),
            max_sesi_per_jam=MAX_SESI_PER_JAM,
            dosen_nama=dosen_nama,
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
            created = st.create_jadwal(body, "Administrator")
            return JSONResponse(dict(item=created, **jadwal_payload(st, "admin", u["ref"])))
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
                jadwal=sched,
                jadwal_riil=real,
                pengajuan=pengajuan,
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
            out.update(
                rows=rows,
                stats=st.stats(rows),
                q75=d["monitor_q75"],
                batas=BATAS_HARI,
                angkatan=sorted({r["angkatan"] for r in rows}),
                ringkasan_dosen=d["summary"] if role == "admin" else [],
            )
        elif section == "jadwal":
            out.update(jadwal_payload(st, role, ref))
        elif section == "beban":
            out.update(st.beban(role, ref))
        elif section == "ringkasan":
            rows = st.scoped_monitor("admin", ref)
            sched, real = st.scoped_schedule("admin", ref)
            live = st.live_profiles()
            out.update(
                stats=st.stats(rows),
                q75=d["monitor_q75"],
                jadwal_total=len(sched),
                jadwal_riil_total=len(real),
                kandidat=len(st.all_exam_candidates()),
                pengajuan_menunggu=st.count_pengajuan_otomatis(),
                profiles=[
                    dict(
                        key=p["key"],
                        Dosen=p["Dosen"],
                        KBK=p["KBK"],
                        Status=p["Status"],
                        Homebase=p["Homebase"],
                        P1=p["P1"],
                        P2=p["P2"],
                        Penguji=p["Penguji"],
                        Kapasitas_P1=p["Kapasitas_P1"],
                        Kapasitas_P2=p["Kapasitas_P2"],
                        Kapasitas_Penguji=p["Kapasitas_Penguji"],
                        over_p1=p["over_p1"],
                        over_p2=p["over_p2"],
                        over_penguji=p["over_penguji"],
                        is_over=p["is_over"],
                    )
                    for p in live
                ],
                capacity=dict(UNIFORM_CAPACITY),
                top_lewat=sorted(
                    [r for r in rows if r["lewat_batas"]],
                    key=lambda r: -(r["hari_n"] or 0),
                )[:8],
            )
        elif section == "opsi":
            out.update(
                **st.options(),
                pengajuan=st.list_pengajuan(role, ref),
            )
        return JSONResponse(out)

    return router
