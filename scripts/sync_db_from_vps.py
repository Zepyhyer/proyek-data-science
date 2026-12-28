"""Sinkronisasi aman database VPS (https://kcv24.my.id) -> Laptop Lokal (1x input password SSH).

- Otomatis membuat backup database lokal ke instance/backups/
- Membuat snapshot SQLite konsisten di VPS via sqlite3.backup() dan mengalirkan bytes mentah dalam 1 sesi SSH
- Memverifikasi integritas SQLite (PRAGMA integrity_check = ok) sebelum mengganti instance/monitor_v72.db
"""
import argparse
import os
import shutil
import sqlite3
import subprocess
import sys
from datetime import datetime
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
LOCAL_DB = REPO_ROOT / "instance" / "monitor_v72.db"
BACKUP_DIR = REPO_ROOT / "instance" / "backups"
TMP_DB = REPO_ROOT / "instance" / "monitor_v72.vps_download.tmp"


def main():
    ap = argparse.ArgumentParser(description="Tarik database terkonfirmasi dari VPS ke lokal secara aman.")
    ap.add_argument("--host", default="38.101.58.186")
    ap.add_argument("--port", default="20109")
    ap.add_argument("--user", default="root")
    ap.add_argument("--remote-db", default="/opt/proyek-data-science/instance/monitor_v72.db")
    ap.add_argument("--include-uploads", action="store_true")
    args = ap.parse_args()

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    if LOCAL_DB.exists():
        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_path = BACKUP_DIR / f"monitor_v72_local_{stamp}.db"
        shutil.copy2(LOCAL_DB, backup_path)
        print(f"[BACKUP] Database lokal disimpan ke: {backup_path}")

    target = f"{args.user}@{args.host}"
    remote_py = (
        "import os, sqlite3, sys, tempfile; "
        "fd, tmp = tempfile.mkstemp(suffix='.db'); os.close(fd); "
        f"src = sqlite3.connect('{args.remote_db}'); dst = sqlite3.connect(tmp); "
        "src.backup(dst); dst.close(); src.close(); "
        "data = open(tmp, 'rb').read(); os.unlink(tmp); "
        "sys.stdout.buffer.write(data); sys.stdout.buffer.flush()"
    )

    print(f"[1/2] Mengambil snapshot database terbaru dari VPS ({target}:{args.port})...")
    print("      Masukkan password root VPS Anda (cukup 1x, ketikan tidak terlihat lalu tekan Enter).")

    cmd = ["ssh", "-p", str(args.port), target, f'python3 -c "{remote_py}"']
    with open(TMP_DB, "wb") as out:
        proc = subprocess.run(cmd, stdout=out)

    if proc.returncode != 0:
        TMP_DB.unlink(missing_ok=True)
        print(f"[ERROR] SSH gagal (exit code {proc.returncode}). Database lokal tidak diubah.", file=sys.stderr)
        sys.exit(proc.returncode)

    size = TMP_DB.stat().st_size if TMP_DB.exists() else 0
    if size < 4096:
        TMP_DB.unlink(missing_ok=True)
        print(f"[ERROR] Ukuran file unduhan terlalu kecil ({size} bytes). Database lokal tidak diubah.", file=sys.stderr)
        sys.exit(2)

    c = sqlite3.connect(str(TMP_DB))
    try:
        chk = c.execute("PRAGMA integrity_check").fetchone()[0]
        if chk != "ok":
            raise RuntimeError(f"PRAGMA integrity_check gagal: {chk}")
        tables = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}
        stats = []
        for t in (
            "topik1_kelulusan",
            "topik1_tahap_override",
            "topik1_mahasiswa_ta",
            "topik1_monitor_hidden",
            "topik1_pengajuan",
            "topik1_jadwal",
        ):
            if t in tables:
                n = c.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
                stats.append(f"{t}={n}")
    finally:
        c.close()

    print(f"[OK] Snapshot VPS valid ({size:,} bytes, integrity=ok): " + ", ".join(stats))
    print(f"[2/2] Mengganti {LOCAL_DB} dengan snapshot VPS...")
    os.replace(TMP_DB, LOCAL_DB)
    for ext in ("-wal", "-shm"):
        Path(str(LOCAL_DB) + ext).unlink(missing_ok=True)

    if args.include_uploads:
        local_up = REPO_ROOT / "instance" / "uploads"
        local_up.mkdir(parents=True, exist_ok=True)
        print("[EXTRA] Menyinkronkan folder uploads dari VPS...")
        subprocess.run(
            ["scp", "-P", str(args.port), "-r", f"{target}:/opt/proyek-data-science/instance/uploads/*", str(local_up)],
            check=False,
        )

    print("\n[SELESAI] Database lokal sekarang 100% sama dengan data terkonfirmasi di VPS!")


if __name__ == "__main__":
    main()
