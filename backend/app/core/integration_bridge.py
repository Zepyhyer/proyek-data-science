"""Cross-module initialization and integrated page payload dispatcher."""
import json
import math
import os
import uuid

from backend.app.core.config import ROOT
from backend.app.core.database import connect
from .config import DEMO
from backend.app.modules.bimbingan.pa_recommend import optimasi_pa_payload
from backend.app.modules.edom.router import edom_payload
from backend.app.modules.minat_prestasi.router import build_topic3_admin_extra
from backend.app.modules.minat_prestasi.sync import minat_bimbingan_payload, seed_topic3_sources
from backend.app.modules.minat_prestasi.ui_context import build_topic3_student_context
from backend.app.modules.tugas_akhir.service import ensure_pengajuan_table
from backend.app.shared.alerts import init_portal


def init_integration() -> None:
    from backend.app.modules.minat_prestasi import router as t3
    from .config import DB
    t3.UPLOAD_DIR_T3=DB.parent/'uploads'
    t3.UPLOAD_DIR_T3.mkdir(parents=True,exist_ok=True)
    with connect() as c:
        c.executescript(
            """
            CREATE TABLE IF NOT EXISTS integrated_migrations(name TEXT PRIMARY KEY);
            CREATE TABLE IF NOT EXISTS integrated_reports(id INTEGER PRIMARY KEY,semester INTEGER NOT NULL,achievement_id TEXT);
            CREATE TABLE IF NOT EXISTS edom_periods(code TEXT PRIMARY KEY,label TEXT NOT NULL,is_open INTEGER NOT NULL,demo INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS edom_assignments(id TEXT PRIMARY KEY,code TEXT NOT NULL REFERENCES edom_periods(code),nim TEXT NOT NULL REFERENCES students(nim),course TEXT NOT NULL,lecturer TEXT NOT NULL,submitted INTEGER NOT NULL DEFAULT 0,UNIQUE(code,nim,course,lecturer));
            CREATE TABLE IF NOT EXISTS edom_responses(id TEXT PRIMARY KEY,code TEXT NOT NULL REFERENCES edom_periods(code),course TEXT NOT NULL,lecturer TEXT NOT NULL,scores TEXT NOT NULL,comment TEXT);
            """
        )
        ensure_pengajuan_table(c)
        if DEMO:
            seed_topic3_sources(c)
        else:
            from backend.app.modules.minat_prestasi.sync import ensure_topic3_schema
            ensure_topic3_schema(c)
            c.execute("INSERT INTO integrated_migrations(name) VALUES('topik3-source') ON CONFLICT(name) DO NOTHING")
        if DEMO and not c.execute("SELECT 1 FROM integrated_migrations WHERE name='edom-demo'").fetchone():
            c.execute("INSERT INTO edom_periods VALUES(?,?,1,1)", ("uji-edom-2024", "Simulasi EDOM angkatan 2024"))
            lecturers = [
                r["ref"] for r in c.execute("SELECT ref FROM users WHERE role='dosen' ORDER BY ref")
            ] or [r["name"] for r in c.execute("SELECT name FROM advisor_catalog ORDER BY name")]
            for i, r in enumerate(c.execute("SELECT nim FROM students WHERE cohort=2024 ORDER BY nim").fetchall()):
                if lecturers:
                    c.execute(
                        "INSERT INTO edom_assignments(id,code,nim,course,lecturer) VALUES(?,?,?,?,?)",
                        (uuid.uuid4().hex, "uji-edom-2024", r["nim"], "Mata kuliah simulasi", lecturers[i % len(lecturers)]),
                    )
            c.execute("INSERT INTO integrated_migrations VALUES('edom-demo')")
        init_portal(c)


def payload(c, u, p, q) -> dict:
    if p in ("minat-bakat", "minat-simulasi", "prestasi-detail"):
        try:
            pg = max(1, int(q.get("p", q.get("page", 1))))
        except ValueError:
            pg = 1
        return build_topic3_admin_extra(c, p, q, pg, math)
    if p in ("minat-saya", "prestasi-saya"):
        return {"topic3": build_topic3_student_context(c, u["ref"])}
    if p == "minat-bimbingan":
        return minat_bimbingan_payload(c, u)
    if p == "optimasi-pa":
        return optimasi_pa_payload(c, q)
    if p in ("edom-saya", "edom-isi", "edom-kelola"):
        return edom_payload(c, u, p, q)
    return {}
