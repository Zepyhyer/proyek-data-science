"""Hanya untuk salinan lokal. Jangan hubungkan launcher ini ke database bersama."""
import os
import sys
from pathlib import Path

import uvicorn

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
sys.path.insert(0, str(ROOT))
os.environ.update(
    MONITOR_LOCAL_ONLY="1",
    MONITOR_PRODUCTION="0",
    MONITOR_DB=str(ROOT / "instance/monitor_v72.db"),
    DATABASE_URL="",
    GROQ_DISABLED="1",
    MONITOR_HTTPS="0",
    MONITOR_SESSION_SECRET="",
    MONITOR_TEST_FIXTURES="0",
    MONITOR_DEMO_ONLINE="0",
    MONITOR_BOOTSTRAP_ADMIN_PASSWORD="",
    MONITOR_BOOTSTRAP_KAJUR_PASSWORD="",
)

if __name__ == "__main__":
    uvicorn.run("app:app", host="127.0.0.1", port=8000)
