"""Compatibility entrypoint for `uvicorn app:app` and direct module imports."""
import sys
from backend.app import main as _main

sys.modules[__name__] = _main
