"""FastAPI routes for Modul Bimbingan: jadwal, konfirmasi 4 sesi, PDF kartu kontrol, dan PA."""
from datetime import datetime, timedelta
from html import escape
import os
import re
import secrets

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse, Response

from backend.app.core.advisor_names import KAJUR_OFFICIAL_NAME, canonical_advisor_name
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
        u = need(req, "dosen", "mahasiswa", "admin", "kajur")
        f = await form(req)
        action = str(f.get("action", ""))
        note = text_field(f, "response", 500, False)
        cur_now = now_fn()
        is_mgr = u["role"] in ("admin", "kajur")
        with connect() as c:
            r = c.execute("SELECT * FROM mentoring WHERE id=?", (mid,)).fetchone()
            if not r:
                raise HTTPException(404)
            if is_mgr and not note:
                raise HTTPException(400, "Alasan tindakan pengelola prodi wajib diisi.")
            if u["role"] == "dosen" or is_mgr:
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
            if action == "cancel" and u["role"] == "dosen" and old in ("Menunggu PA", "Disetujui"):
                state = "Dibatalkan"
            elif (u["role"] == "dosen" or is_mgr) and action == "approve" and old == "Menunggu PA":
                if cur_now >= datetime.fromisoformat(r["start_at"]):
                    raise HTTPException(400, "Waktu permintaan telah lewat, minta jadwal baru.")
                if c.execute(
                    "SELECT 1 FROM mentoring WHERE advisor=? AND state='Disetujui' AND id<>? AND start_at<? AND end_at>?",
                    (r["advisor"], mid, r["end_at"], r["start_at"]),
                ).fetchone():
                    raise HTTPException(409, "Waktu bentrok dengan jadwal PA yang dikonfirmasi.")
                state = "Disetujui"
            elif (u["role"] == "dosen" or is_mgr) and action == "reject" and old == "Menunggu PA":
                state = "Ditolak"
            elif (u["role"] == "dosen" or is_mgr) and action == "complete" and old == "Disetujui":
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
            audit(c, u, "Status bimbingan", mid, old, state, note if state == "Ditolak" or is_mgr else None)
            if state == "Selesai":
                sync_confirmation(c, r["nim"])
        flash(req, "Status bimbingan diperbarui. Empat sesi selesai akan otomatis diteruskan ke Kajur.")
        return redirect("/bimbingan")

    @router.post("/bimbingan/{mid}/messages")
    async def add_mentoring_message(req: Request, mid: str):
        u = need(req, "dosen", "mahasiswa", "admin", "kajur")
        f = await form(req)
        body = text_field(f, "body", 2000)
        with connect() as c:
            r = c.execute("SELECT * FROM mentoring WHERE id=?", (mid,)).fetchone()
            if not r:
                raise HTTPException(404, "Sesi bimbingan tidak ditemukan.")
            if u["role"] == "mahasiswa" and r["nim"] != u["ref"]:
                raise HTTPException(404)
            if u["role"] == "dosen" and r["advisor"] != u["ref"]:
                raise HTTPException(404)
            if r["state"] not in ("Disetujui", "Selesai"):
                raise HTTPException(
                    409,
                    "Catatan dua arah hanya tersedia setelah jadwal bimbingan dikonfirmasi oleh Dosen PA.",
                )
            lock_student(c, r["nim"])
            s = owned(c, u, r["nim"])
            if u["role"] == "mahasiswa":
                sender_name = s["nama_mahasiswa"]
            elif u["role"] == "kajur":
                sender_name = KAJUR_OFFICIAL_NAME
            elif u["role"] == "admin":
                sender_name = "Administrator"
            else:
                sender_name = canonical_advisor_name(u["ref"]) or u["ref"]
            msg_id = secrets.token_hex(12)
            created_ts = stamp()
            c.execute(
                "INSERT INTO mentoring_messages(id,mentoring_id,sender_role,sender_login,sender_name,body,created) VALUES(?,?,?,?,?,?,?)",
                (msg_id, mid, u["role"], u["login"], sender_name, body, created_ts),
            )
            audit(
                c,
                u,
                "Kirim catatan sesi bimbingan",
                mid,
                None,
                {"nim": r["nim"], "pengirim": sender_name},
            )
        flash(req, "Catatan sesi bimbingan terkirim.")
        return redirect("/bimbingan")

    @router.post("/konfirmasi/bulk-decision")
    async def bulk_decision(req: Request):
        u = need(req, "admin", "kajur")
        f = await form(req)
        mode = str(f.get("mode", "selected")).strip().lower()
        if mode not in ("selected", "all"):
            raise HTTPException(400, "Mode pengesahan massal tidak valid.")
        raw_ids = []
        if hasattr(f, "getlist"):
            for item in f.getlist("ids"):
                raw_ids.extend([x.strip() for x in str(item).split(",") if x.strip()])
        elif f.get("ids"):
            raw_ids.extend([x.strip() for x in str(f.get("ids")).split(",") if x.strip()])
        approved = []
        skipped = 0
        with connect() as c:
            if mode == "all":
                candidates = [
                    dict(r)
                    for r in c.execute(
                        "SELECT * FROM confirmations WHERE state='Menunggu Kajur' ORDER BY created ASC"
                    )
                ]
            else:
                if not raw_ids:
                    raise HTTPException(400, "Pilih minimal satu kartu bimbingan untuk disetujui.")
                placeholders = ",".join("?" for _ in raw_ids)
                candidates = [
                    dict(r)
                    for r in c.execute(
                        f"SELECT * FROM confirmations WHERE id IN ({placeholders}) ORDER BY created ASC",
                        raw_ids,
                    )
                ]
            ts = stamp()
            for item in candidates:
                lock_student(c, item["nim"])
                fresh = c.execute("SELECT * FROM confirmations WHERE id=?", (item["id"],)).fetchone()
                if not fresh or fresh["state"] != "Menunggu Kajur":
                    skipped += 1
                    continue
                try:
                    completed_meetings(c, fresh)
                except HTTPException:
                    skipped += 1
                    continue
                c.execute(
                    "UPDATE confirmations SET state='Disetujui Kajur',decided=?,decision_by=?,note='' WHERE id=?",
                    (ts, u["login"], fresh["id"]),
                )
                audit(
                    c,
                    u,
                    "Pengesahan massal kartu bimbingan",
                    fresh["id"],
                    fresh["state"],
                    "Disetujui Kajur",
                    f"Pengesahan massal ({'Setujui semua' if mode == 'all' else 'Setujui terpilih'}) untuk {fresh['nim']}",
                )
                approved.append(fresh["nim"])
        if not approved:
            raise HTTPException(409, "Tidak ada kartu yang memenuhi syarat 4 sesi selesai untuk disahkan.")
        msg = f"{len(approved)} kartu bimbingan berhasil disahkan. PDF kini dapat diunduh."
        if skipped:
            msg += f" ({skipped} kartu dilewati.)"
        flash(req, msg)
        return redirect("/konfirmasi")

    @router.post("/konfirmasi/{cid}/decision")
    async def decision(req: Request, cid: str):
        u = need(req, "admin", "kajur")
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
            c.execute(
                "UPDATE confirmations SET state=?,decided=?,decision_by=?,note=? WHERE id=?",
                ("Disetujui Kajur" if action == "confirm" else "Perlu perbaikan", stamp(), u["login"], note, cid),
            )
            audit(c, u, "Keputusan konfirmasi", cid, r["state"], "Disetujui Kajur" if action == "confirm" else "Perlu perbaikan", note)
        flash(req, "Keputusan Kajur tersimpan.")
        return redirect("/konfirmasi")

    @router.post("/konfirmasi/{cid}/resubmit")
    async def resubmit(req: Request, cid: str):
        u = need(req, "dosen", "admin", "kajur")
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
        token = verification_token(keyfile.read_text(encoding="utf-8"), r, meetings)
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
                            token, verification_token(keyfile.read_text(encoding="utf-8"), r, meetings)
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
        u = need(req, "admin", "kajur", "dosen", "mahasiswa")
        with connect() as c:
            context = pa_context(c, u, req, owned)
        return render(
            req,
            u=u,
            page="pa",
            title="Penetapan Dosen PA" if u["role"] in ("admin", "kajur") else "Informasi Dosen PA",
            query=dict(req.query_params),
            **context,
        )

    @router.post("/pa/request")
    async def submit_pa(req: Request):
        u = need(req, "mahasiswa", "dosen")
        f = await form(req)
        reason = text_field(f, "reason", 500, False)
        nim = u["ref"] if u["role"] == "mahasiswa" else text_field(f, "nim", 30)
        advisor = u["ref"] if u["role"] == "dosen" else text_field(f, "advisor", 160)
        with connect() as c:
            lock_student(c, nim)
            rows = student_rows(c, "WHERE nim=?", (nim,))
            if not rows:
                raise HTTPException(404, "Mahasiswa tidak ditemukan.")
            s = rows[0]
            if s["status_mahasiswa"] != "aktif" or s["pembimbing_akademik"]:
                raise HTTPException(
                    409,
                    "Pengajuan hanya untuk mahasiswa aktif tanpa PA. Hubungi Kajur untuk perubahan PA yang sudah ditetapkan.",
                )
            if (
                not c.execute("SELECT 1 FROM advisor_catalog WHERE name=?", (advisor,)).fetchone()
                or not c.execute("SELECT 1 FROM users WHERE role='dosen' AND ref=?", (advisor,)).fetchone()
            ):
                raise HTTPException(400, "Dosen tidak tersedia sebagai PA dengan akun aktif.")
            if not c.execute("SELECT 1 FROM users WHERE role='mahasiswa' AND ref=?", (nim,)).fetchone():
                raise HTTPException(400, "Mahasiswa belum memiliki akun; hubungi admin.")
            if c.execute("SELECT 1 FROM pa_requests WHERE nim=? AND state='Menunggu'", (nim,)).fetchone():
                raise HTTPException(409, "Sudah ada pengajuan PA yang menunggu.")
            rid = secrets.token_hex(12)
            c.execute(
                "INSERT INTO pa_requests(id,nim,advisor,initiator,creator,state,reason,created) VALUES(?,?,?,?,?,'Menunggu',?,?)",
                (rid, nim, advisor, u["role"], u["login"], reason, stamp()),
            )
            audit(c, u, "Ajukan PA", rid, None, {"nim": nim, "pa": advisor, "status": "Menunggu"}, reason)
        flash(req, "Pengajuan PA dikirim. PA tetap kosong sampai pihak tujuan menyetujui.")
        return redirect("/pa")

    @router.post("/pa/change-request")
    async def submit_pa_change(req: Request):
        u = need(req, "mahasiswa")
        f = await form(req)
        advisor = text_field(f, "advisor", 160)
        reason = text_field(f, "reason", 450)
        nim = u["ref"]
        with connect() as c:
            lock_student(c, nim)
            s = owned(c, u, nim)
            if s["status_mahasiswa"] != "aktif" or not s["pembimbing_akademik"]:
                raise HTTPException(409, "Permohonan pindah PA hanya untuk mahasiswa aktif yang sudah memiliki PA.")
            if s["pembimbing_akademik"] == advisor:
                raise HTTPException(400, "Pilih dosen PA tujuan yang berbeda dari PA saat ini.")
            if (
                not c.execute("SELECT 1 FROM advisor_catalog WHERE name=?", (advisor,)).fetchone()
                or not c.execute("SELECT 1 FROM users WHERE role='dosen' AND ref=?", (advisor,)).fetchone()
            ):
                raise HTTPException(400, "Dosen tujuan tidak tersedia dengan akun aktif.")
            if c.execute("SELECT 1 FROM pa_requests WHERE nim=? AND state='Menunggu'", (nim,)).fetchone():
                raise HTTPException(409, "Sudah ada permohonan PA yang menunggu keputusan.")
            rid = secrets.token_hex(12)
            c.execute(
                "INSERT INTO pa_requests(id,nim,advisor,initiator,creator,state,reason,created) VALUES(?,?,?,?,?,'Menunggu',?,?)",
                (rid, nim, advisor, "mahasiswa", u["login"], "[Permohonan Pindah PA] " + reason, stamp()),
            )
            audit(
                c,
                u,
                "Ajukan pindah PA",
                rid,
                s["pembimbing_akademik"],
                {"pa_tujuan": advisor, "status": "Menunggu"},
                reason,
            )
        flash(req, "Permohonan pindah PA dikirim untuk ditinjau Ketua Jurusan.")
        return redirect("/pa")

    @router.post("/pa/{rid}/decision")
    async def decide_pa(req: Request, rid: str):
        u = need(req, "mahasiswa", "dosen", "admin", "kajur")
        f = await form(req)
        action = str(f.get("action", ""))
        note = text_field(f, "note", 500, False)
        is_mgr = u["role"] in ("admin", "kajur")
        if action not in ("approve", "reject", "cancel") or (action == "reject" and not note) or (is_mgr and not note):
            raise HTTPException(400, "Tindakan tidak valid atau alasan belum diisi.")
        with connect() as c:
            r = c.execute("SELECT * FROM pa_requests WHERE id=?", (rid,)).fetchone()
            if not r:
                raise HTTPException(404)
            lock_student(c, r["nim"])
            r = c.execute("SELECT * FROM pa_requests WHERE id=?", (rid,)).fetchone()
            is_transfer = str(r["reason"] or "").startswith("[Permohonan Pindah PA]")
            participant = (u["role"] == "mahasiswa" and u["ref"] == r["nim"]) or (
                u["role"] == "dosen" and u["ref"] == r["advisor"]
            )
            if not participant and not is_mgr:
                raise HTTPException(404)
            if is_transfer and not is_mgr and not (u["role"] == "mahasiswa" and action == "cancel"):
                raise HTTPException(403, "Permohonan pindah PA hanya dapat disetujui atau ditolak oleh Ketua Jurusan / Admin.")
            if not is_mgr:
                sender = u["role"] == r["initiator"]
                if (action == "cancel" and not sender) or (action != "cancel" and sender):
                    raise HTTPException(403, "Hanya pihak penerima dapat menyetujui/menolak; pengirim dapat membatalkan.")
            if r["state"] != "Menunggu":
                raise HTTPException(409, "Pengajuan sudah diputuskan.")
            s = student_rows(c, "WHERE nim=?", (r["nim"],))[0]
            if action == "approve":
                if s["status_mahasiswa"] != "aktif" or (s["pembimbing_akademik"] and not is_transfer):
                    raise HTTPException(409, "Mahasiswa bukan lagi aktif tanpa PA.")
                source = "Penetapan Kajur" if u["role"] == "kajur" else ("Penetapan Admin" if u["role"] == "admin" else "Pengajuan disetujui")
                change_pa(c, u, s, r["advisor"], source, note or "Persetujuan pihak tujuan", rid)
            state = {"approve": "Disetujui", "reject": "Ditolak", "cancel": "Dibatalkan"}[action]
            c.execute(
                "UPDATE pa_requests SET state=?,decided=?,decision_by=?,decision_note=? WHERE id=?",
                (state, stamp(), u["login"], note, rid),
            )
            audit(c, u, "Keputusan pengajuan PA", rid, "Menunggu", state, note)
        flash(req, "Keputusan pengajuan PA tersimpan.")
        return redirect("/pa")

    @router.post("/pa/assign")
    async def assign_pa(req: Request):
        u = need(req, "admin", "kajur")
        f = await form(req)
        nim = text_field(f, "nim", 30)
        advisor = canonical_advisor_name(text_field(f, "advisor", 160, False)) or None
        reason = text_field(f, "reason", 500)
        expected = canonical_advisor_name(text_field(f, "expected_pa", 160, False)) if "expected_pa" in f else "__SKIP__"
        with connect() as c:
            lock_student(c, nim)
            s = owned(c, u, nim)
            if expected != "__SKIP__" and s["pembimbing_akademik"] != expected:
                raise HTTPException(409, "PA sudah berubah. Muat ulang halaman sebelum menetapkan.")
            if advisor and not c.execute("SELECT 1 FROM advisor_catalog WHERE name=?", (advisor,)).fetchone():
                raise HTTPException(400, "PA harus dari daftar dosen terdaftar berdasarkan SK.")
            try:
                change_pa(c, u, s, advisor, "Penetapan Kajur" if advisor else "Dibatalkan Kajur", reason)
            except ValueError as e:
                raise HTTPException(409, str(e))
        flash(req, "Penetapan PA diperbarui; pengajuan dan jadwal terbuka PA lama dibatalkan. Riwayat selesai dipertahankan.")
        return redirect("/pa?q=" + nim)

    return router
