"""Utilitas pencocokan & pemetaan No. HP mahasiswa lintas modul."""
import json
import re
from pathlib import Path

from backend.app.core.config import ROOT
from backend.app.core.database import connect

_INVISIBLE_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\ufeff]")
_DASH_RE = re.compile(r"[–—−]")
_PREFIX_RE = re.compile(r"^(?:no\.?\s*hp|hp|wa|whatsapp|telp|telepon|phone)\s*[:\-]?\s*", re.I)
_PHONE_CHARS_RE = re.compile(r"^[\d+\-\s().]+$")
_NON_DIGIT_RE = re.compile(r"\D+")

_MONITOR_HP_CACHE = {"mtime": None, "data": {}}


def clean_phone_text(value) -> str:
    txt = str(value or "")
    txt = _INVISIBLE_RE.sub("", txt).replace("\u00a0", " ")
    txt = _DASH_RE.sub("-", txt)
    return txt.strip()


def _to_local(digits: str) -> str:
    if digits.startswith("62"):
        return "0" + digits[2:]
    if digits.startswith("8"):
        return "0" + digits
    return digits


def _to_intl(digits: str) -> str:
    if digits.startswith("0"):
        return "62" + digits[1:]
    if digits.startswith("8"):
        return "62" + digits
    return digits


def _to_core(digits: str) -> str:
    if digits.startswith("628"):
        return digits[2:]
    if digits.startswith("08"):
        return digits[1:]
    return digits


def match_phone_query(hp_value, query) -> bool:
    """Cocokkan query pencarian nomor HP dalam berbagai format (08 / 628 / +62 / spasi / strip)."""
    q_raw = _PREFIX_RE.sub("", clean_phone_text(query)).strip()
    if not q_raw or not _PHONE_CHARS_RE.fullmatch(q_raw):
        return False
    hp_digits = _NON_DIGIT_RE.sub("", clean_phone_text(hp_value))
    q_digits = _NON_DIGIT_RE.sub("", q_raw)
    if len(hp_digits) < 3 or len(q_digits) < 2:
        return False

    hp_local = _to_local(hp_digits)
    q_local = _to_local(q_digits)
    hp_intl = _to_intl(hp_digits)
    q_intl = _to_intl(q_digits)

    if (
        q_digits in hp_digits
        or q_local in hp_local
        or q_intl in hp_intl
        or q_digits in hp_local
        or q_digits in hp_intl
    ):
        return True

    if q_raw.startswith(("0", "62", "+62", "8")):
        q_core = _to_core(q_digits)
        hp_core = _to_core(hp_digits)
        if len(q_core) >= 2 and q_core in hp_core:
            return True

    return False


def _load_monitor_json_phones() -> dict[str, str]:
    path = ROOT / "data" / "tugas_akhir" / "data.json"
    if not path.is_file():
        return {}
    try:
        mtime = path.stat().st_mtime
    except OSError:
        return {}
    if _MONITOR_HP_CACHE["mtime"] == mtime:
        return _MONITOR_HP_CACHE["data"]
    out: dict[str, str] = {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        for row in raw.get("monitor", []):
            nim = str(row.get("nim") or "").strip().upper()
            hp = clean_phone_text(row.get("hp"))
            if nim and hp and nim not in out:
                out[nim] = hp
    except Exception:
        out = {}
    _MONITOR_HP_CACHE["mtime"] = mtime
    _MONITOR_HP_CACHE["data"] = out
    return out


def student_phone_map(conn=None, include_monitor_json: bool = True) -> tuple[dict[str, str], dict[str, list[str]]]:
    """Kumpulkan peta NIM -> nomor HP utama dan seluruh nomor HP unik dari seluruh sumber portal."""
    primary: dict[str, str] = {}
    all_map: dict[str, list[str]] = {}

    def register(nim_raw, hp_raw):
        nim = str(nim_raw or "").strip().upper()
        hp = clean_phone_text(hp_raw)
        if not nim or not hp or not any(ch.isdigit() for ch in hp):
            return
        if nim not in primary:
            primary[nim] = hp
        bucket = all_map.setdefault(nim, [])
        if hp not in bucket:
            bucket.append(hp)

    def collect(c):
        tables = {
            r[0]
            for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        if "topik1_mahasiswa_ta" in tables:
            for r in c.execute("SELECT nim, hp FROM topik1_mahasiswa_ta WHERE hp IS NOT NULL AND TRIM(hp) != ''").fetchall():
                register(r[0], r[1])
        if include_monitor_json:
            for nim, hp in _load_monitor_json_phones().items():
                register(nim, hp)
        if "profiles" in tables:
            for r in c.execute("SELECT nim, phone FROM profiles WHERE phone IS NOT NULL AND TRIM(phone) != ''").fetchall():
                register(r[0], r[1])
        if "students" in tables:
            for r in c.execute("SELECT nim, data FROM students").fetchall():
                try:
                    data = json.loads(r[1])
                except Exception:
                    continue
                if data.get("no_hp"):
                    register(r[0], data.get("no_hp"))
        if "topic3_minat" in tables:
            for r in c.execute("SELECT nim, no_hp FROM topic3_minat WHERE no_hp IS NOT NULL AND TRIM(no_hp) != ''").fetchall():
                register(r[0], r[1])
        if "topic3_prestasi" in tables:
            for r in c.execute("SELECT nim, no_hp FROM topic3_prestasi WHERE no_hp IS NOT NULL AND TRIM(no_hp) != ''").fetchall():
                register(r[0], r[1])

    if conn is not None:
        collect(conn)
    else:
        with connect() as c:
            collect(c)
    return primary, all_map
