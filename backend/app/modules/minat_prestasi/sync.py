"""Integration helpers for Topik 3 (Minat & Prestasi): schema seeding, verification sync, and advisor view payload."""
from __future__ import annotations

from collections.abc import Mapping
import json
import re

from fastapi import HTTPException

from backend.app.core.database import (
    connect,
    lock_student,
    now,
    recalculate,
    stamp,
    student_rows,
)
from .ui_context import _seed_preview_topic3, ensure_topic_tables


def ensure_topic3_schema(c) -> None:
    """Ensure Topik 3 and integration bridge tables exist."""
    c.executescript(
        """
        CREATE TABLE IF NOT EXISTS integrated_migrations(name TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS integrated_reports(id INTEGER PRIMARY KEY,semester INTEGER NOT NULL,achievement_id TEXT);
        """
    )
    ensure_topic_tables(c)


def seed_topic3_sources(c) -> None:
    """Seed and backfill Topik 3 tables once via the 'topik3-source' migration."""
    ensure_topic3_schema(c)
    if not c.execute("SELECT 1 FROM integrated_migrations WHERE name='topik3-source'").fetchone():
        _seed_preview_topic3(c)
        for r in c.execute("SELECT nim,data,cohort FROM students").fetchall():
            name = json.loads(r["data"])["nama_mahasiswa"]
            c.execute("UPDATE topic3_minat SET nama_mahasiswa=?,angkatan=? WHERE nim=?", (name, r["cohort"], r["nim"]))
            c.execute("UPDATE topic3_prestasi SET nama_mahasiswa=?,angkatan=? WHERE nim=?", (name, r["cohort"], r["nim"]))
        c.execute("INSERT INTO integrated_migrations VALUES('topik3-source')")


def init_topic3(c=None) -> None:
    """Initialize Topik 3 tables and one-time source backfill."""
    if c is not None:
        seed_topic3_sources(c)
        return
    with connect() as conn:
        seed_topic3_sources(conn)


def report_semester(f, jenjang, cohort):
    if jenjang == "Saat SMA":
        return 0
    try:
        sem = int(f.get("semester", ""))
    except ValueError:
        raise HTTPException(400, "Semester wajib diisi.")
    maxsem = min(24, max(0, (now().year - int(cohort or now().year)) * 12 + now().month - 8) // 6 + 1)
    if not 1 <= sem <= maxsem:
        raise HTTPException(400, f"Semester saat kuliah harus 1–{maxsem} sesuai semester berjalan mahasiswa.")
    return sem


def sync_report(c, row):
    # Archived reports without an explicit semester never alter the original prediction dataset.
    meta = c.execute("SELECT * FROM integrated_reports WHERE id=?", (row["id"],)).fetchone()
    if not meta or not meta["semester"]:
        return
    nim = row["nim"]
    if not c.execute("SELECT 1 FROM students WHERE nim=?", (nim,)).fetchone():
        return
    lock_student(c, nim)
    sem = meta["semester"]
    title = row["nama_kegiatan"]
    existing = c.execute(
        "SELECT a.id FROM achievements a LEFT JOIN achievement_details d ON d.id=a.id LEFT JOIN achievement_seed_metadata m ON m.id=a.id WHERE a.nim=? AND a.semester=? AND a.state<>'Ditolak' AND (lower(a.title)=lower(?) OR lower(d.title)=lower(?) OR lower(m.title)=lower(?))",
        (nim, sem, title, title, title),
    ).fetchone()
    if not existing:
        existing = c.execute(
            "SELECT id FROM achievements WHERE nim=? AND semester=? AND verified=1 AND lower(replace(category,'-',' '))=lower(replace(?,'-',' ')) AND lower(level)=lower(?) AND lower(result)=lower(?)",
            (nim, sem, row["jenis_prestasi"], row["tingkat"], row["prestasi_diraih"]),
        ).fetchone()
    if existing:
        aid = existing["id"]
        c.execute("UPDATE achievements SET verified=1,state='Terverifikasi' WHERE id=? AND state='Menunggu verifikasi' AND source='lokal'", (aid,))
        recalculate(c, [nim])
    else:
        aid = "t3-" + str(row["id"])
        result = row["prestasi_diraih"]
        kind = "prestasi" if re.search(r"juara|finalis|lolos|lulus|medali|harapan|penghargaan|pendanaan|pemenang", result, re.I) else "kegiatan"
        c.execute(
            "INSERT INTO achievements(id,nim,event_id,kind,category,level,result,semester,verified,state,source,title,evidence,created) VALUES(?,?,?,?,?,?,?,?,1,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET nim=excluded.nim,kind=excluded.kind,category=excluded.category,level=excluded.level,result=excluded.result,semester=excluded.semester,verified=1,state='Terverifikasi',title=excluded.title",
            (aid, nim, aid, kind, row["jenis_prestasi"], row["tingkat"], result, sem, "Terverifikasi", "lokal", title, "Laporan bukti prestasi #" + str(row["id"]), stamp()),
        )
        recalculate(c, [nim])
    c.execute("UPDATE integrated_reports SET achievement_id=? WHERE id=?", (aid, row["id"]))


def unsync_report(c, pid: int, nim: str) -> None:
    """Remove locally synced achievement when unverified or deleted and recalculate prediction."""
    meta = c.execute("SELECT achievement_id FROM integrated_reports WHERE id=?", (pid,)).fetchone()
    if meta and meta["achievement_id"] == f"t3-{pid}":
        aid = meta["achievement_id"]
        c.execute("UPDATE integrated_reports SET achievement_id=NULL WHERE id=?", (pid,))
        c.execute("DELETE FROM achievement_details WHERE id=?", (aid,))
        c.execute("DELETE FROM achievement_seed_metadata WHERE id=?", (aid,))
        c.execute("DELETE FROM achievements WHERE id=? AND source='lokal'", (aid,))
    if c.execute("SELECT 1 FROM students WHERE nim=?", (nim,)).fetchone():
        recalculate(c, [nim])


def minat_bimbingan_payload(c, advisor_ref) -> dict:
    """Build advisor view payload for mentored students' interest mappings."""
    ref = advisor_ref["ref"] if isinstance(advisor_ref, Mapping) else advisor_ref
    rows = []
    for r in c.execute(
        "SELECT s.nim,s.data,s.cohort,m.keyword_minat,m.prestasi_sma,m.kategori_utama,m.skor_kecocokan,m.top_keywords_json,m.distribusi_json,m.sumber_input FROM students s LEFT JOIN topic3_minat m ON s.nim=m.nim WHERE s.advisor=? ORDER BY s.cohort DESC,s.nim",
        (ref,),
    ):
        d = dict(r)
        sd = json.loads(d.pop("data"))
        kw = json.loads(d.pop("top_keywords_json") or "[]") if d.get("keyword_minat") else []
        recs = json.loads(d.pop("distribusi_json") or "[]") if d.get("keyword_minat") else []
        rows.append(
            {
                **d,
                "name": sd["nama_mahasiswa"],
                "status_mahasiswa": sd.get("status_mahasiswa", "aktif"),
                "top_keywords": kw,
                "recommendations": recs if isinstance(recs, list) else [],
            }
        )
    return {"interest_rows": rows, "interest_years": sorted({r["cohort"] for r in rows}, reverse=True)}
