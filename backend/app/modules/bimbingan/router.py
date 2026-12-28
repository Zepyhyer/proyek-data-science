"""FastAPI routes for Modul Bimbingan: jadwal, konfirmasi 4 sesi, PDF kartu kontrol, dan PA."""
from datetime import datetime, timedelta
from html import escape
import os
import re
import secrets

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse, Response

from backend.app.core.config import ROOT, TZ
from backend.app.core.database import (
    audit,
    change_pa,
    connect,
    lock_student,
    stamp,
    student_rows,
    sync_confirmation,
)
from backend.app.core.security import flash, form, need, owned, redirect, text_field
from .control_card import draw_control_card, verification_token
from .service import completed_meetings, get_confirmation, pa_context


def create_bimbingan_router(render, now_fn, keyfile) -> APIRouter:
    router = APIRouter()

    def parse_time(raw):
        try:
            d = datetime.fromisoformat(raw)
            if d.tzinfo is not None or len(raw) != 16:
                raise ValueError()
            return d.replace(tzinfo=TZ)
        except ValueError:
            raise HTTPException(400, "Tanggal dan jam harus valid (WITA).")

    @router.post("/bimbingan/request")
    async def request_mentoring(req: Request):
        u = need(req, "mahasiswa")
        f = await form(req)
        raw = str(f.get("start", "")) or (str(f.get("date", "")) + "T" + str(f.get("time", "")))
        start = parse_time(raw)
        end = parse_time(str(f.get("end", ""))) if f.get("end") else start + timedelta(minutes=30)
        topic = text_field(f, "topic", 500)
        cur_now = now_fn()
        if start <= cur_now or end <= start or (end - start).total_seconds() > 8 * 3600:
            raise HTTPException(400, "Pilih tanggal dan waktu bimbingan di masa depan (WITA).")
        nim = u["ref"]
        with connect() as c:
            lock_student(c, nim)
            s = owned(c, u, nim)
            pa = s["pembimbing_akademik"]
            if s["status_mahasiswa"] != "aktif" or not pa:
                raise HTTPException(400, "Bimbingan hanya untuk mahasiswa aktif dengan PA terdata.")
            a, b = start.isoformat(timespec="seconds"), end.isoformat(timespec="seconds")
            if c.execute(
                "SELECT 1 FROM mentoring WHERE nim=? AND state IN ('Menunggu PA','Disetujui') AND start_at<? AND end_at>?",
                (nim, b, a),
            ).fetchone():
                raise HTTPException(409, "Jadwal bertabrakan dengan permintaan atau jadwal Anda.")
            c.execute(
                "INSERT INTO mentoring(id,nim,advisor,start_at,end_at,topic,state,request_at) VALUES(?,?,?,?,?,?,?,?)",
                (secrets.token_hex(12), nim, pa, a, b, topic, "Menunggu PA", stamp()),
            )
            c.execute(
                "UPDATE students SET reminder_anchor=COALESCE(reminder_anchor,?) WHERE nim=?",
                (cur_now.date().isoformat(), nim),
            )
            audit(c, u, "Ajukan jadwal bimbingan", nim, None, {"pa": pa, "jadwal": a})
        flash(req, "Permintaan bimbingan telah diajukan.")
        return redirect("/bimbingan")

    @router.post("/bimbingan/{mid}/action")
    async def mentoring_action(req: Request, mid: str):
        u = need(req, "dosen", "mahasiswa", "kajur")
        f = await form(req)
        action = str(f.get("action", ""))
        note = text_field(f, "response", 500, False)
        cur_now = now_fn()
        with connect() as c:
            r = c.execute("SELECT * FROM mentoring WHERE id=?", (mid,)).fetchone()
            if not r:
                raise HTTPException(404)
            if u["role"] == "kajur" and not note:
                raise HTTPException(400, "Alasan tindakan Kajur wajib diisi.")
            if u["role"] in ("dosen", "kajur"):
                if u["role"] == "dosen" and r["advisor"] != u["ref"]:
                    raise HTTPException(404)
                for nim in sorted(
                    {x["nim"] for x in student_rows(c, "WHERE advisor=?", (r["advisor"],))}
                    | {r["nim"]}
                ):
                    lock_student(c, nim)
            else:
                lock_student(c, r["nim"])
            r = c.execute("SELECT * FROM mentoring WHERE id=?", (mid,)).fetchone()
            owned(c, u, r["nim"])
            old = r["state"]
            if u["role"] == "mahasiswa":
                raise HTTPException(403, "Pembatalan dan perubahan status hanya dilakukan oleh dosen PA.")
            if action == "cancel" and u["role"] in ("dosen","kajur") and old in ("Menunggu PA", "Disetujui"):
                state = "Dibatalkan"
            elif u["role"] in ("dosen", "kajur") and action == "approve" and old == "Menunggu PA":
                if cur_now >= datetime.fromisoformat(r["start_at"]):
                    raise HTTPException(400, "Waktu permintaan telah lewat, minta jadwal baru.")
                if c.execute(
                    "SELECT 1 FROM mentoring WHERE advisor=? AND state='Disetujui' AND id<>? AND start_at<? AND end_at>?",
                    (r["advisor"], mid, r["end_at"], r["start_at"]),
                ).fetchone():
                    raise HTTPException(409, "Waktu bentrok dengan jadwal PA yang dikonfirmasi.")
                state = "Disetujui"
            elif u["role"] in ("dosen", "kajur") and action == "reject" and old == "Menunggu PA":
                state = "Ditolak"
            elif u["role"] in ("dosen", "kajur") and action == "complete" and old == "Disetujui":
                state = "Selesai"
            else:
                raise HTTPException(409, "Perubahan status ini tidak diizinkan.")
            early_demo = state == "Selesai" and cur_now < datetime.fromisoformat(r["end_at"])
            if early_demo and (os.getenv("MONITOR_PRODUCTION") == "1" or os.getenv("MONITOR_ALLOW_EARLY_DEMO") == "0"):
                raise HTTPException(400, "Sesi bimbingan hanya dapat ditandai selesai setelah jadwal berakhir.")
            c.execute(
                "UPDATE mentoring SET state=?,response=?,completed_at=?,completed_date=? WHERE id=?",
                (
                    state,
                    note if state == "Ditolak" else None,
                    stamp() if state == "Selesai" else None,
                    cur_now.date().isoformat() if state == "Selesai" else None,
                    mid,
                ),
            )
            if early_demo:
                c.execute("INSERT INTO mentoring_demo(id) VALUES(?) ON CONFLICT(id) DO NOTHING", (mid,))
            audit(c, u, "Status bimbingan", mid, old, state, note if state == "Ditolak" or u["role"] == "kajur" else None)
            if state == "Selesai":
                sync_confirmation(c, r["nim"])
        flash(req, "Status bimbingan diperbarui. Empat sesi selesai akan otomatis diteruskan ke Kajur.")
        return redirect("/bimbingan")

    @router.post("/konfirmasi/{cid}/decision")
    async def decision(req: Request, cid: str):
        u = need(req, "kajur")
        f = await form(req)
        action = str(f.get("action", ""))
        note = text_field(f, "note", 500, False)
        if action not in ("confirm", "reject") or (action == "reject" and not note):
            raise HTTPException(400, "Alasan penolakan wajib diisi.")
        if action == "confirm":
            note = ""
        with connect() as c:
            r = get_confirmation(c, u, cid)
            lock_student(c, r["nim"])
            r = get_confirmation(c, u, cid)
            if r["state"] != "Menunggu Kajur":
                raise HTTPException(409, "Pengajuan sudah diputuskan.")
            if action == "confirm":
                completed_meetings(c,r)
            from ..akademik.topik2 import event
            event(c,r["nim"],"mahasiswa","Kartu disahkan." if action=="confirm" else "Kartu perlu perbaikan.","/konfirmasi")
            c.execute(
                "UPDATE confirmations SET state=?,decided=?,decision_by=?,note=? WHERE id=?",
                ("Disetujui Kajur" if action == "confirm" else "Perlu perbaikan", stamp(), u["login"], note, cid),
            )
            audit(c, u, "Keputusan konfirmasi", cid, r["state"], "Disetujui Kajur" if action == "confirm" else "Perlu perbaikan", note)
        flash(req, "Keputusan Kajur tersimpan.")
        return redirect("/konfirmasi")

    @router.post("/konfirmasi/{cid}/resubmit")
    async def resubmit(req: Request, cid: str):
        u = need(req, "dosen", "kajur")
        f = await form(req)
        note = text_field(f, "note", 500)
        with connect() as c:
            r = get_confirmation(c, u, cid)
            lock_student(c, r["nim"])
            r = get_confirmation(c, u, cid)
            if r["state"] != "Perlu perbaikan":
                raise HTTPException(409, "Pengajuan tidak perlu dikirim ulang.")
            c.execute(
                "UPDATE confirmations SET state='Menunggu Kajur',note=?,decided=NULL,decision_by=NULL WHERE id=?",
                ("Tanggapan PA: " + note, cid),
            )
            audit(c, u, "Kirim ulang konfirmasi", cid, r["state"], "Menunggu Kajur", note)
        flash(req, "Konfirmasi dikirim ulang ke Kajur.")
        return redirect("/konfirmasi")

    @router.get("/konfirmasi/{cid}/pdf")
    def confirmation_pdf(req: Request, cid: str):
        u = need(req, "admin", "dosen", "mahasiswa", "kajur")
        with connect() as c:
            r = get_confirmation(c, u, cid)
            if r["state"] != "Disetujui Kajur":
                raise HTTPException(409, "PDF tersedia setelah disetujui Kajur.")
            meetings = completed_meetings(c, r)
            r = dict(r)
            contains_demo = any(
                c.execute("SELECT 1 FROM mentoring_demo WHERE id=?", (m["id"],)).fetchone()
                for m in meetings
            )
        token = verification_token(keyfile.read_text(), r, meetings)
        base = str(req.base_url).rstrip("/")
        verify_url = base + "/verifikasi-kartu/" + r["id"] + "?token=" + token
        document = draw_control_card(ROOT, r, meetings, verify_url, contains_demo)
        return Response(
            document,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename=kartu-kontrol-{r["nim"]}-{r["cycle"]}.pdf'},
        )

    @router.get("/verifikasi-kartu/{cid}")
    def verify_control_card(req: Request, cid: str, token: str = ""):
        valid = False
        decided = None
        if re.fullmatch(r"[a-f0-9]{40}", token) and re.fullmatch(r"[a-f0-9]{24}", cid):
            with connect() as c:
                r = c.execute(
                    "SELECT f.*,s.data FROM confirmations f JOIN students s ON f.nim=s.nim WHERE f.id=?",
                    (cid,),
                ).fetchone()
                if r and r["state"] == "Disetujui Kajur":
                    try:
                        meetings = completed_meetings(c, r)
                        valid = secrets.compare_digest(
                            token, verification_token(keyfile.read_text(), r, meetings)
                        )
                        decided = r["decided"] if valid else None
                    except HTTPException:
                        pass
        payload = {
            "valid": valid,
            "status": "Disetujui Kajur (verifikasi internal simulasi)" if valid else "Kode verifikasi tidak valid",
            "reference": cid if valid else None,
            "decided": decided,
        }
        if req.scope.get("portal_api") or req.headers.get("accept") == "application/json":
            return JSONResponse(payload, status_code=200 if valid else 404)
        html = f"""<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Verifikasi kartu kontrol</title><body style="margin:20px;font:16px system-ui;background:#f1f5fb;color:#173455"><main style="max-width:600px;margin:40px auto;padding:24px;background:white;border-radius:16px"><h1>Verifikasi kartu kontrol</h1><h2 style="color:{'#187451' if valid else '#b52d46'}">{escape(payload['status'])}</h2>{f'<p>Referensi: {escape(cid)}</p><p>Waktu persetujuan: {escape(str(decided))}</p>' if valid else ''}<p>Dokumen simulasi proyek, bukan surat resmi atau tanda tangan elektronik tersertifikasi.</p><p>QR memvalidasi persetujuan yang tersimpan pada aplikasi ini, bukan identitas penandatangan resmi.</p><a href="/login">Kembali ke portal</a></main></body></html>"""
        return HTMLResponse(html, status_code=200 if valid else 404)

    @router.get("/pa")
    def pa_page(req: Request):
        u = need(req, "kajur")
        with connect() as c:
            context = pa_context(c, u, req, owned)
        return render(
            req,
            u=u,
            page="pa",
            title="Penetapan Dosen PA",
            query=dict(req.query_params),
            **context,
        )

    @router.post("/pa/assign")
    async def assign_pa(req: Request):
        u = need(req, "kajur")
        f = await form(req)
        nim = text_field(f, "nim", 30)
        advisor = text_field(f, "advisor", 160, False) or None
        reason = text_field(f, "reason", 500)
        expected = text_field(f, "expected_pa", 160, False) or None
        with connect() as c:
            lock_student(c, nim)
            s = owned(c, u, nim)
            if s["pembimbing_akademik"] != expected:
                raise HTTPException(409, "PA sudah berubah. Muat ulang halaman sebelum menetapkan.")
            if advisor and not c.execute("SELECT 1 FROM advisor_catalog WHERE name=?", (advisor,)).fetchone():
                raise HTTPException(400, "PA harus dari daftar dosen terdaftar berdasarkan SK.")
            try:
                from ..akademik.topik2 import event
                event(c,nim,'mahasiswa','Penetapan dosen PA diperbarui oleh Kajur.','/profil')
                if advisor:
                    event(c,nim,'dosen','Penetapan mahasiswa bimbingan diperbarui oleh Kajur.','/mahasiswa?q='+nim)
                change_pa(c, u, s, advisor, "Penetapan Kajur" if advisor else "Dibatalkan Kajur", reason)
            except ValueError as e:
                raise HTTPException(409, str(e))
        flash(req, "Penetapan PA diperbarui; jadwal terbuka PA lama dibatalkan. Riwayat selesai dipertahankan.")
        return redirect("/pa?q=" + nim)

    return router
