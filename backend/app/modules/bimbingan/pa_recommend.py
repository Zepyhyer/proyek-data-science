"""Rekomendasi Dosen PA berdasarkan kecocokan minat mahasiswa dan beban bimbingan aktif."""
from collections import Counter
import json
import re

from backend.app.core.database import student_rows
from backend.app.modules.edom import lecturer_key
from backend.app.modules.tugas_akhir.service import store


def optimasi_pa_payload(c, q) -> dict:
    rows = student_rows(c)
    nim = q.get("nim", "")
    chosen = next(
        (r for r in rows if r["nim"] == nim and r["status_mahasiswa"] == "aktif"),
        None,
    )
    result = []
    chosen_minat = None
    if chosen:
        m = c.execute(
            "SELECT keyword_minat,kategori_utama,top_keywords_json FROM topic3_minat WHERE nim=?",
            (nim,),
        ).fetchone()
        if m:
            chosen_minat = {
                "keyword_minat": m["keyword_minat"],
                "kategori_utama": m["kategori_utama"],
                "top_keywords": json.loads(m["top_keywords_json"] or "[]"),
            }
        profiles = store().live_profiles()
        loads = Counter(
            r["pembimbing_akademik"]
            for r in rows
            if r["status_mahasiswa"] == "aktif"
        )
        words = (
            set(
                re.findall(
                    r"\w{3,}",
                    (m["keyword_minat"] + " " + m["kategori_utama"]).lower(),
                )
            )
            if m
            else set()
        )
        for r in c.execute("SELECT name FROM advisor_catalog"):
            name = r["name"]
            prof = next(
                (
                    v
                    for v in profiles
                    if lecturer_key(
                        str(v.get("Dosen") or v.get("nama") or v.get("name") or "")
                    )
                    == lecturer_key(name)
                ),
                {},
            )
            descriptors = str(prof.get("Kata", "")) + " " + str(prof.get("KBK", ""))
            match = words & set(re.findall(r"\w{3,}", descriptors.lower()))
            result.append(
                {
                    "name": name,
                    "load": loads[name],
                    "match": sorted(match),
                    "score": len(match),
                }
            )
        result.sort(key=lambda x: (-x["score"], x["load"], x["name"]))
    return {
        "pa_options": result,
        "pa_students": [
            {
                "nim": r["nim"],
                "name": r["nama_mahasiswa"],
                "cohort": r["angkatan"],
                "pa": r["pembimbing_akademik"],
            }
            for r in rows
            if r["status_mahasiswa"] == "aktif"
        ],
        "pa_selected": chosen["pembimbing_akademik"] if chosen else None,
        "pa_minat": chosen_minat,
    }
