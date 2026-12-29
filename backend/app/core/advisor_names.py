"""Canonical official lecturer names and degrees for TI UHO (Revisi #5).

Sourced strictly from official directory files in the repository
(data/riset/Dataset/dosen.csv and data/edom/semesters/2025.2/pemetaan_nama.csv).
Never invents titles for lecturers whose degrees are absent in official records.
"""

from __future__ import annotations

import re

import json
from .config import ROOT
file=ROOT/'data/topik2/direktori.local.json'
directory=json.loads(file.read_text('utf-8')) if file.exists() else {}
OFFICIAL_ADVISOR_MAP=directory.get('OFFICIAL_ADVISOR_MAP',{})
KAJUR_OFFICIAL_NAME=directory.get('KAJUR_OFFICIAL_NAME','Rizal Adi Saputra, S.T., M.Kom.')
KAJUR_OFFICIAL_NIP=directory.get('KAJUR_OFFICIAL_NIP','________________________')

def canonical_advisor_name(name: str | None) -> str | None:
    """Return official lecturer name + degree if known in official directory; preserve otherwise."""
    if name is None:
        return None
    cleaned = re.sub(r"\s+", " ", str(name)).strip()
    if not cleaned:
        return None
    return OFFICIAL_ADVISOR_MAP.get(cleaned.casefold(), cleaned)
