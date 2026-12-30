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
from .ui_context import _seed_preview_topic3, ensure_topic_tables, preview_classify_text
from .service import clean_prestasi_for_model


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
    if not c.execute("SELECT 1 FROM integrated_migrations WHERE name='topic3-pra-kuliah-tercatat-v1'").fetchone():
        c.execute(
            "UPDATE topic3_prestasi SET status_verifikasi='Tercatat (Pra-Kuliah)' "
            "WHERE jenjang_prestasi='Saat SMA' AND status_verifikasi='Menunggu Verifikasi Kajur'"
        )
        c.execute("INSERT INTO integrated_migrations VALUES('topic3-pra-kuliah-tercatat-v1')")
    if not c.execute("SELECT 1 FROM integrated_migrations WHERE name='topic3-pilihan-a-clean-v1'").fetchone():
        for pr in c.execute("SELECT id, nim, nama_kegiatan FROM topic3_prestasi WHERE jenjang_prestasi!='Saat Kuliah'").fetchall():
            m = c.execute("SELECT prestasi_sma FROM topic3_minat WHERE nim=?", (pr["nim"],)).fetchone()
            if m and not str(m["prestasi_sma"] or "").strip() and str(pr["nama_kegiatan"] or "").strip():
                c.execute("UPDATE topic3_minat SET prestasi_sma=? WHERE nim=?", (pr["nama_kegiatan"], pr["nim"]))
        to_del = c.execute(
            """SELECT id, nim FROM topic3_prestasi
               WHERE jenjang_prestasi != 'Saat Kuliah'
                  OR (created_at = '2026-12-23T17:02:58+00:00'
                      AND coalesce(bukti_keikutsertaan, '') = ''
                      AND coalesce(surat_tugas, '') = ''
                      AND coalesce(sertifikat, '') = '')"""
        ).fetchall()
        for r in to_del:
            unsync_report(c, r["id"], r["nim"])
            c.execute("DELETE FROM integrated_reports WHERE id=?", (r["id"],))
            c.execute("DELETE FROM topic3_prestasi WHERE id=?", (r["id"],))
        c.execute("INSERT INTO integrated_migrations VALUES('topic3-pilihan-a-clean-v1')")
    if not c.execute("SELECT 1 FROM integrated_migrations WHERE name='topic3-recalc-60-40-v2'").fetchone():
        for mr in c.execute("SELECT nim FROM topic3_minat").fetchall():
            sync_student_minat_score(c, mr["nim"])
        c.execute("INSERT INTO integrated_migrations VALUES('topic3-recalc-60-40-v2')")
    if not c.execute("SELECT 1 FROM integrated_migrations WHERE name='topic3-recalc-v3-catalog-sep'").fetchone():
        for mr in c.execute("SELECT nim FROM topic3_minat").fetchall():
            sync_student_minat_score(c, mr["nim"])
        c.execute("INSERT INTO integrated_migrations VALUES('topic3-recalc-v3-catalog-sep')")
    if not c.execute("SELECT 1 FROM integrated_migrations WHERE name='topic3-recalc-v4-canonical-syn'").fetchone():
        for mr in c.execute("SELECT nim FROM topic3_minat").fetchall():
            sync_student_minat_score(c, mr["nim"])
        c.execute("INSERT INTO integrated_migrations VALUES('topic3-recalc-v4-canonical-syn')")


def sync_student_minat_score(c, nim: str) -> None:
    """Hitung ulang skor & rekomendasi Topik 3 mahasiswa (60% Prestasi + 40% Minat)."""
    m = c.execute("SELECT keyword_minat, prestasi_sma FROM topic3_minat WHERE nim=?", (nim,)).fetchone()
    if not m:
        return
    kw = str(m["keyword_minat"] or "").strip()
    pra = clean_prestasi_for_model(m["prestasi_sma"] or "")
    kul_rows = c.execute(
        "SELECT nama_kegiatan, prestasi_diraih, tingkat FROM topic3_prestasi WHERE nim=? AND jenjang_prestasi='Saat Kuliah' AND status_verifikasi LIKE 'Terverifikasi%'",
        (nim,),
    ).fetchall()
    kul_txt = "; ".join(f"{r['prestasi_diraih']} {r['nama_kegiatan']} ({r['tingkat']})" for r in kul_rows)
    combined_p = "; ".join(x for x in (pra, kul_txt) if x)
    kat, skor, recs, top_kw = preview_classify_text(kw, combined_p)
    c.execute(
        "UPDATE topic3_minat SET kategori_utama=?, skor_kecocokan=?, distribusi_json=?, top_keywords_json=? WHERE nim=?",
        (kat, skor, json.dumps(recs, ensure_ascii=False), json.dumps(top_kw, ensure_ascii=False), nim),
    )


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
    """Build advisor view payload for active mentored students' interest mappings."""
    from .service import format_term_label, is_display_interest_term
    from .ui_context import active_student_map

    ref = advisor_ref["ref"] if isinstance(advisor_ref, Mapping) else advisor_ref
    act_map = active_student_map(c)
    rows = []
    for r in c.execute(
        "SELECT s.nim,s.cohort,m.keyword_minat,m.prestasi_sma,m.kategori_utama,m.skor_kecocokan,m.top_keywords_json,m.distribusi_json,m.sumber_input FROM students s LEFT JOIN topic3_minat m ON s.nim=m.nim WHERE s.advisor=? ORDER BY s.cohort DESC,s.nim",
        (ref,),
    ):
        if r["nim"] not in act_map:
            continue
        d = dict(r)
        st = act_map[r["nim"]]
        kw = json.loads(d.pop("top_keywords_json") or "[]") if d.get("keyword_minat") else []
        recs = json.loads(d.pop("distribusi_json") or "[]") if d.get("keyword_minat") else []
        rows.append(
            {
                **d,
                "name": st.get("nama_mahasiswa", r["nim"]),
                "status_mahasiswa": "aktif",
                "top_keywords": kw,
                "top_keyword_labels": [{"term": t, "label": format_term_label(t)} for t in kw if is_display_interest_term(t)],
                "recommendations": recs if isinstance(recs, list) else [],
            }
        )
    return {"interest_rows": rows, "interest_years": sorted({r["cohort"] for r in rows}, reverse=True)}
