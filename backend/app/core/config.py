"""Application paths, model constants, and runtime configuration."""
from pathlib import Path
from zoneinfo import ZoneInfo
import os

ROOT = Path(__file__).resolve().parents[3]
try:
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env", override=False)
except Exception:
    pass

DATA_DIR = ROOT / "data"
DB = Path(os.environ.get("MONITOR_DB", ROOT / "instance/monitor_v72.db"))
MODEL = ROOT / "model/akademik/model_lama_studi_siap_integrasi.joblib"
MANIFEST = ROOT / "model/akademik/manifest_model_revisi.json"
LEGACY_ACCOUNTS = ROOT / "seed/akun_v6_hash.json"
DOSEN_ACCOUNTS = ROOT / "seed/akun_dosen_hash.json"
EXTRA_STUDENT_ACCOUNTS = {
    "E1E124019": "THALIA DWI PUSPITA AYU",
    "E1E124021": "WA ODE INDAH NURRAMADHANI",
    "E1E124037": "GILANG SYAH FITRAH RAMADHAN",
    "E1E124003": "AQNY DANU UTAMI",
    "E1E124022": "WA RAHMIYANTI",
}
SNAPSHOT = "2026-08-31"
TZ = ZoneInfo("Asia/Makassar")
MODEL_VERSION = "V7.2 · Ridge Regression"
