"""Query and workflow helpers for Bimbingan, Konfirmasi, and PA."""
import json
from fastapi import HTTPException

from backend.app.core.database import student_rows
from backend.app.core.security import query_scope
from backend.app.modules.akademik.service import paginate


def confirmations(c, u):
    w, params = query_scope(u, "f")
    result = []
    for r in c.execute(
        "SELECT f.*,s.data FROM confirmations f JOIN students s ON f.nim=s.nim"
        + w
        + " ORDER BY f.created DESC",
        params,
    ):
        sessions = []
        for mid in json.loads(r["session_ids"]):
            meeting = c.execute(
                "SELECT start_at,end_at,completed_date,state,advisor,CASE WHEN EXISTS(SELECT 1 FROM mentoring_demo md WHERE md.id=mentoring.id) THEN 1 ELSE 0 END AS demo FROM mentoring WHERE id=? AND nim=?",
                (mid, r["nim"]),
            ).fetchone()
            if meeting:
                sessions.append(dict(meeting))
        result.append(
            dict(r) | {"name": json.loads(r["data"])["nama_mahasiswa"], "sessions": sessions}
        )
    return result


def appointments(c, u):
    w, params = query_scope(u, "m")
    return [
        dict(r)
        | {
            "name": json.loads(r["data"])["nama_mahasiswa"],
            "topic": r["topic"].replace(" (contoh)", "") if r["demo"] else r["topic"],
            "response": r["response"] if r["state"] == "Ditolak" else None,
        }
        for r in c.execute(
            "SELECT m.*,s.data,CASE WHEN EXISTS(SELECT 1 FROM mentoring_demo md WHERE md.id=m.id) THEN 1 ELSE 0 END AS demo FROM mentoring m JOIN students s ON m.nim=s.nim"
            + w
            + " ORDER BY m.start_at DESC",
            params,
        )
    ]


def completed_meetings(c, r):
    meetings = [
        c.execute(
            "SELECT * FROM mentoring WHERE id=? AND nim=? AND state=?",
            (i, r["nim"], "Selesai"),
        ).fetchone()
        for i in json.loads(r["session_ids"])
    ]
    if len(set(json.loads(r["session_ids"]))) != 4 or len(meetings) != 4 or any(m is None for m in meetings):
        raise HTTPException(409, "Riwayat sesi tidak lengkap.")
    return [dict(m) for m in meetings]


def get_confirmation(c, u, cid):
    r = c.execute(
        "SELECT f.*,s.data FROM confirmations f JOIN students s ON f.nim=s.nim WHERE f.id=?",
        (cid,),
    ).fetchone()
    if not r or (u["role"] == "mahasiswa" and r["nim"] != u["ref"]) or (u["role"] == "dosen" and r["advisor"] != u["ref"]):
        raise HTTPException(404)
    return r


def pa_request_rows(c, u):
    sql = "SELECT p.*,s.data,s.advisor AS current_pa FROM pa_requests p JOIN students s ON s.nim=p.nim"
    where, args = ("", ())
    if u["role"] == "mahasiswa":
        where, args = " WHERE p.nim=?", (u["ref"],)
    elif u["role"] == "dosen":
        where, args = " WHERE p.advisor=?", (u["ref"],)
    return [
        dict(r) | {"name": json.loads(r["data"])["nama_mahasiswa"]}
        for r in c.execute(sql + where + " ORDER BY p.created DESC,p.id", args)
    ]


def pa_context(c, u, req, owned_fn):
    all_requests = []
    current = None
    available = []
    candidates = []
    q = req.query_params.get("q", "").strip().casefold()
    registered = {r["ref"] for r in c.execute("SELECT ref FROM users WHERE role='dosen'")}
    catalog = [
        {"name": r["name"], "login_ready": r["name"] in registered}
        for r in c.execute("SELECT name FROM advisor_catalog ORDER BY name")
    ]
    if u["role"] == "mahasiswa":
        current = owned_fn(c, u, u["ref"])
        available = [a for a in catalog if a["login_ready"]]
    elif u["role"] in ("dosen", "kajur"):
        active_accounts = {
            r["ref"] for r in c.execute("SELECT ref FROM users WHERE role='mahasiswa'")
        }
        if q:
            pending_nims = {
                r["nim"] for r in c.execute("SELECT nim FROM pa_requests WHERE state='Menunggu'")
            }
            for s in student_rows(c):
                if q not in (s["nim"] + " " + s["nama_mahasiswa"]).casefold():
                    continue
                if u["role"] == "dosen" and (
                    s["pembimbing_akademik"] or s["status_mahasiswa"] != "aktif"
                ):
                    continue
                candidates.append(
                    {
                        "nim": s["nim"],
                        "name": s["nama_mahasiswa"],
                        "cohort": s["angkatan"],
                        "pa": s["pembimbing_akademik"],
                        "original": s["pa_original"],
                        "source": s["pa_source"],
                        "status": s["status_mahasiswa"],
                        "pending": s["nim"] in pending_nims,
                        "account": s["nim"] in active_accounts,
                    }
                )
    state = req.query_params.get("state", "")
    displayed = [r for r in all_requests if not state or r["state"] == state]
    page_rows, pg, pages, pagination = paginate(req, displayed, 20)
    return {
        "current": current,
        "available": available,
        "catalog": catalog,
        "candidates": candidates[:30],
        "candidate_count": len(candidates),
        "pa_requests": page_rows,
        "request_total": len(displayed),
        "pending_count": sum(r["state"] == "Menunggu" for r in all_requests),
        "pg": pg,
        "pages": pages,
        "pagination": pagination,
    }
