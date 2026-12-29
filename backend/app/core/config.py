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
MODE = os.getenv("TI_MODE","operasional")
if MODE not in ("demo","operasional"):
    raise RuntimeError("TI_MODE harus demo atau operasional.")
DEMO = MODE == "demo"
if DEMO and os.getenv("DATABASE_URL"):
    raise RuntimeError("Demo hanya untuk SQLite terpisah.")
DB = Path(os.environ.get("MONITOR_DB", ROOT / "instance" / MODE / "portal.db"))
MODEL = ROOT / "model/akademik/model_lama_studi_siap_integrasi.joblib"
MANIFEST = ROOT / "model/akademik/manifest_model_revisi.json"
LEGACY_ACCOUNTS = ROOT / "seed/akun_v6_hash.json"
DOSEN_ACCOUNTS = ROOT / "seed/akun_dosen_hash.json"
EXTRA_STUDENT_ACCOUNTS = {}
SNAPSHOT = "2026-08-31"
TZ = ZoneInfo("Asia/Makassar")
from .model6 import load
MODEL6=load(ROOT, DEMO)
MODEL_VERSION = MODEL6["version"] if MODEL6 else "Belum tersedia"
