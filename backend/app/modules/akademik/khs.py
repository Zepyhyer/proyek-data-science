"""Snapshot KHS pribadi. Data latihan V9 tidak pernah menjadi isian mahasiswa."""

import csv
import json
import math
from functools import lru_cache

import pandas as pd
from fastapi import HTTPException

from backend.app.core.config import MANIFEST, MODEL, ROOT
from backend.app.core.database import connect

from .service import bulan_bulat, estimasi_fitur, get_bundle, teks_durasi

FIELDS = [f"{key}{i}" for key in ("ips", "sks") for i in range(1, 5)] + ["ipk_sem4"]
MONTHS = "lama_studi_perkiraan_bulan"


@lru_cache(maxsize=1)
def local_sk():
    file = ROOT / "private/advisors.json"
    return json.loads(file.read_text(encoding="utf-8")) if file.is_file() else {}


def install():
    with connect() as c:
        for name in local_sk().get("names", []):
            c.execute("INSERT INTO advisor_catalog(name) VALUES(?) ON CONFLICT(name) DO NOTHING", (name,))
        c.executescript("""
        CREATE TABLE IF NOT EXISTS t2_khs(
          nim TEXT PRIMARY KEY REFERENCES students(nim), body TEXT NOT NULL,
          result TEXT, version INTEGER NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS t2_chat(
          id TEXT PRIMARY KEY, mid TEXT NOT NULL REFERENCES mentoring(id),
          author TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS t2_chat_mid ON t2_chat(mid);
        CREATE TABLE IF NOT EXISTS t2_events(
          id TEXT PRIMARY KEY, nim TEXT NOT NULL, recipient TEXT NOT NULL,
          body TEXT NOT NULL, target TEXT NOT NULL, created TEXT NOT NULL);
        """)


@lru_cache(maxsize=1)
def directory():
    path = ROOT / "data/tugas_akhir/csv_siap_db/dosen_profil.csv"
    with path.open(encoding="utf-8-sig") as src:
        return {r["key"].strip().casefold(): r["nama_dosen"] for r in csv.DictReader(src)}


def full_name(name):
    return directory().get((name or "").strip().casefold(), name)


def parse(fields, draft=False):
    values = {}
    for key in FIELDS:
        raw = str(fields.get(key) if fields.get(key) is not None else "").strip().replace(",", ".")
        if not raw and draft:
            continue
        try:
            n = float(raw)
        except ValueError:
            raise HTTPException(422, f"{key.upper()} wajib berupa angka.")
        credits = key.startswith("sks")
        if not math.isfinite(n) or not (0 <= n <= (30 if credits else 4)) or (credits and not n.is_integer()):
            raise HTTPException(422, "SKS tiap semester harus bilangan bulat 0–30. IPS dan IPK harus 0–4.")
        values[key] = int(n) if credits else n
    if all(f"sks{i}" in values for i in range(1, 5)):
        values["sks_kumulatif_sem4"] = sum(values[f"sks{i}"] for i in range(1, 5))
        if not draft and not values["sks_kumulatif_sem4"]:
            raise HTTPException(422, "Jumlah SKS harus lebih dari nol.")
    return values


def infer(data, cohort):
    """Kontrak pengganti model. Kesembilan input KHS + total. Tanpa identitas."""
    bundle = get_bundle(str(MODEL), str(MANIFEST))
    # Ridge V9: freeze retired covariates at their training means, zero after scaling.
    defaults = dict(zip(bundle["fitur"], bundle["model"].named_steps["scale"].mean_))
    frame = pd.DataFrame([{**defaults, **data}])
    months = int(bulan_bulat(estimasi_fitur(bundle, frame), bundle["batas_bulan"])[0])
    graduation = pd.Timestamp(year=int(cohort), month=8, day=1) + pd.DateOffset(months=months)
    late = months > 48
    return {
        MONTHS: months,
        "durasi": teks_durasi(months),
        "model": "V9-Ridge-KHS-1",
        "perkiraan_bulan_lulus": graduation.strftime("%Y-%m"),
        "melewati_ambang": late,
        "melewati_batas_berjalan": False,
        "perlu_tindak_lanjut_pa": late,
        "alasan_tindak_lanjut_pa": f"Estimasi melebihi 48 bulan sebanyak {months - 48} bulan."
        if late
        else None,
        "alasan": "Simulasi sementara berdasarkan IPK dan total SKS semester 4.",
        "ekstrapolasi": data["sks_kumulatif_sem4"] > 91,
    }


def overlay(c, u, rows):
    if not rows:
        return rows
    role = u["role"]
    # Pull only records in scope, including after a PA transfer.
    sql = "SELECT k.* FROM t2_khs k JOIN students s ON k.nim=s.nim"
    if len(rows) == 1:
        records = c.execute(sql + " WHERE k.nim=?", (rows[0]["nim"],))
    elif role == "dosen":
        records = c.execute(sql + " WHERE s.advisor=?", (u["ref"],))
    else:
        records = c.execute(sql)
    saved = {r["nim"]: r for r in records}
    for s in rows:
        r = saved.get(s["nim"])
        if not r and role != "mahasiswa":
            s["asal_hasil"] = "Arsip V9"
            continue
        ready = bool(r and r["result"])
        owner = role in ("mahasiswa", "kajur")
        data = json.loads(r["body"]) if r and (owner or (ready and role == "dosen")) else {}
        if owner:
            s["khs"] = {"data": data, "version": r["version"] if r else 0, "ready": ready}
        s["asal_hasil"] = "KHS" if ready else "Belum lengkap"
        s["prediction"] = (
            json.loads(r["result"])
            if ready and s["status_mahasiswa"] == "aktif"
            else {
                MONTHS: None,
                "alasan": "Lengkapi KHS semester 1–4." if not ready else "Mahasiswa tidak aktif.",
            }
        )
        for i in range(1, 5):
            s[f"ips_sem{i}"] = data.get(f"ips{i}")
            s[f"status_sem{i}"] = "aktif" if data.get(f"ips{i}") is not None else None
        s.update(
            ipk_sem4=data.get("ipk_sem4"),
            ipk_terakhir_tersedia=data.get("ipk_sem4"),
            sks_kumulatif_sem4=data.get("sks_kumulatif_sem4"),
            semester_ipk_terakhir=4,
            jml_mk_mengulang=None,
            sks_per_semester=[data.get(f"sks{i}") for i in range(1, 5)],
        )
    return rows


def months(s):
    return (s["prediction"].get(MONTHS) or 0) if s["status_mahasiswa"] == "aktif" else 0


def totals(rows):
    values = [months(s) for s in rows if months(s)]
    return {
        "total": len(rows),
        "predicted": len(values),
        "safe": sum(v <= 48 for v in values),
        "late": sum(v > 48 for v in values),
        "pending": len(rows) - len(values),
        "mean": round(sum(values) / len(values), 1) if values else None,
    }
