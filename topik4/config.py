import json
import os
from pathlib import Path
from dotenv import load_dotenv

TOPIK4_DIR = Path(__file__).resolve().parent
ROOT_DIR = TOPIK4_DIR.parent

load_dotenv(ROOT_DIR / ".env")

ML_BASE_PATH = ROOT_DIR / "data" / "topik4"
DATA_PATH = ML_BASE_PATH / "Dataset"
OUTPUT_PATH = ML_BASE_PATH / "output"
MODEL_PATH = ROOT_DIR / "model" / "topik4"
EMB_PATH = ML_BASE_PATH / "embeddings"
SBERT_PATH = MODEL_PATH / "sbert"

raw_db_url = os.environ.get("TOPIK4_DATABASE_URL", "").strip() or os.environ.get("DATABASE_URL", "").strip()
if raw_db_url.startswith("postgres://"):
    raw_db_url = raw_db_url.replace("postgres://", "postgresql://", 1)
if raw_db_url.startswith("postgresql+psycopg://"):
    raw_db_url = raw_db_url.replace("postgresql+psycopg://", "postgresql://", 1)
DATABASE_URL = raw_db_url


def load_json_safe(file_path: Path) -> dict:
    if file_path.exists():
        try:
            return json.loads(file_path.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


_meta = load_json_safe(OUTPUT_PATH / "metadata_integrasi.json")
_params = load_json_safe(OUTPUT_PATH / "parameter_run.json")

DEFAULT_AMBANG_UTAMA = float(
    os.environ.get("AMBANG_UTAMA_OVERRIDE")
    or _meta.get("ambang_kemiripan")
    or _meta.get("ambang_utama")
    or _params.get("ambang_utama")
    or 0.344
)
DEFAULT_AMBANG_DOMAIN = float(
    os.environ.get("AMBANG_DOMAIN_OVERRIDE")
    or _meta.get("ambang_domain")
    or _params.get("ambang_domain")
    or 0.110
)
DEFAULT_AMBANG_ROADMAP = float(
    os.environ.get("AMBANG_ROADMAP_OVERRIDE")
    or _meta.get("ambang_roadmap")
    or 0.22
)
MODEL_SBERT_NAME = (
    _meta.get("model_name")
    or _params.get("model")
    or _params.get("model_name")
    or "paraphrase-multilingual-MiniLM-L12-v2"
)
