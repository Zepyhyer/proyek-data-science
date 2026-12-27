"""Impor dataset Excel Tugas Akhir (angkatan 2020-2023) ke artefak runtime data/tugas_akhir/.

Penggunaan:
    python scripts/import_ta_excel.py
    python scripts/import_ta_excel.py --excel data/tugas_akhir/sumber/Data_Tugas_Akhir_Mahasiswa_Informatika_2020_2023.xlsx
"""
import argparse
import json
import math
import re
import sqlite3
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

import numpy as np
import openpyxl

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.modules.tugas_akhir.milp_jumat import run_friday_milp_benchmark
from backend.app.modules.tugas_akhir.store_helpers import BATAS_HARI, UNIFORM_CAPACITY

DEFAULT_EXCEL = ROOT / "data" / "tugas_akhir" / "sumber" / "Data_Tugas_Akhir_Mahasiswa_Informatika_2020_2023.xlsx"
DATA_JSON = ROOT / "data" / "tugas_akhir" / "data.json"
MILP_JSON = ROOT / "data" / "tugas_akhir" / "jadwal_jumat_milp.json"
DB_PATH = ROOT / "instance" / "monitor_v72.db"

# Peta kanonik dosen bergelar resmi (kunci -> (Nama Lengkap Bergelar, Homebase TI?))
CANONICAL_LECTURERS = {
    # 18 dosen kandidat utama (selaras dengan profiles & index.bin)
    "adha mashur sajiah": ("Adha Mashur Sajiah, S.T., M.Eng.", True),
    "asa hari wibowo": ("Asa Hari Wibowo, S.T., M.Eng.", True),
    "bambang pramono": ("Bambang Pramono, S.Si., M.T.", True),
    "ilham julian efendi": ("Ilham Julian Efendi, S.T., M.T.", False),
    "isnawaty": ("Isnawaty, S.Si., M.T.", True),
    "jumadil nangi": ("Jumadil Nangi, S.Kom., M.Kom.", True),
    "l m fid aksara": ("L.M. Fid Aksara, S.Kom., M.Kom.", True),
    "la ode muhammad bahtiar aksara": ("La Ode Muhammad Bahtiar Aksara, S.T., M.T.", True),
    "la ode muhammad golok jaya": ("Prof. Dr. Ir. La Ode Muhammad Golok Jaya, S.T., M.T.", True),
    "la surimi": ("La Surimi, S.Si., M.Cs.", False),
    "muh yamin": ("Dr. Ir. Muh. Yamin, S.T., M.Eng., MTA.", True),
    "muhammad irwan syahib": ("Muhammad Irwan Syahib, S.T., M.Kom.", True),
    "natalis ransi": ("Dr. Natalis Ransi, S.Si., M.Cs.", False),
    "rizal adi saputra": ("Rizal Adi Saputra, S.T., M.Kom.", True),
    "ryan rinaldi hadistio": ("Ryan Rinaldi Hadistio, S.Kom., M.Kom.", True),
    "statiswaty": ("Statiswaty, S.T., MMSI.", True),
    "subardin": ("Ir. Subardin, S.T., M.T.", False),
    "sutardi": ("Sutardi, S.Kom., M.T.", True),
    # Dosen tambahan / nonbase / pimpinan luar 18 kandidat
    "muhammad ihsan sarita": ("Dr. Ir. Muhammad Ihsan Sarita, M.Kom.", True),
    "achmad nur aliansyah": ("Achmad Nur Aliansyah, S.T., M.T.", False),
    "asrul sani": ("Prof. Drs. Asrul Sani, M.Sc., Ph.D.", False),
    "mustarum musaruddin": ("Prof. Ir. Mustarum Musaruddin, S.T., MIT., Ph.D.", False),
    "nani restati siregar": ("Dr. Nani Restati Siregar, S.Psi., M.Si.", False),
    "dwi rinnarsuri noraduola": ("Dr. Dwi Rinnarsuri Noraduola, S.T., M.Sc.", False),
    "hasmina tari mokui": ("Ir. Hasmina Tari Mokui, S.T., M.Eng., Ph.D.", False),
    "kobajashi togo isamu": ("Kobajashi Togo Isamu, S.Pi., M.P.", False),
    "nita zelfia dinianti luzi mulyawati": ("Nita Zelfia Dinianti Luzi Mulyawati, S.T., M.T.", False),
    "andi tenriawaru": ("Dr. Andi Tenriawaru, S.Si., M.Si.", False),
    "agustan": ("Dr. Ir. Agustan, S.T., M.Si.", False),
    "masykur kimsan": ("Masykur Kimsan, S.T., M.T.", False),
    "syamsu alam": ("Dr. Syamsu Alam, S.P., M.Sc.", False),
    "asminar": ("Dr. Ir. Asminar, S.T., M.T.", False),
    "rahmad prajono": ("Rahmad Prajono, S.Pd., M.Sc.", False),
    "try sugiyarto": ("Dr. Try Sugiyarto, S.T., M.T.", False),
    "muhammad nadzirin anshari": ("Dr. Ir. Muhammad Nadzirin Anshari, S.Kom., M.T.", False),
    "ferdinand murni hamundu": ("Ferdinand Murni Hamundu, S.T., M.Sc., Ph.D.", False),
    "ranno marlany rachman": ("Dr. Ir. Ranno Marlany Rachman, S.T., M.Kes.", False),
    "lukas kano mangalla": ("Prof. Lukas Kano Mangalla, S.T., M.T.", False),
    "erich nov putra razak": ("Erich Nov Putra Razak", False),
    "ridwan syah nuhun": ("Dr. Ridwan Syah Nuhun, S.T., M.T.", False),
    "arman": ("Dr. Arman, S.Si., M.Si.", False),
    "gusti ngurah adhi wibowo": ("Dr. Gusti Ngurah Adhi Wibowo, S.Si., M.Si.", False),
}

# Pola pencocokan toleran singkatan / salah ketik OCR pada dokumen Excel
ALIAS_PATTERNS = [
    ("l m fid aksara", ("fid aksara",)),
    ("la ode muhammad bahtiar aksara", ("bahtiar aksara",)),
    ("la ode muhammad golok jaya", ("golok jaya",)),
    ("muhammad ihsan sarita", ("ihsan sarita",)),
    ("muhammad irwan syahib", ("irwan syahib", "invan syahib", "irvvan syahib")),
    ("ilham julian efendi", ("ilham julian efendi", "ilham julian effendi")),
    ("jumadil nangi", ("jumadil nangi", "jumadi nangi")),
    ("muh yamin", ("muh yamin", "muhammad yamin")),
    ("rahmad prajono", ("rahmad prajono", "rahmat prajono")),
    ("adha mashur sajiah", ("adha mashur sajiah",)),
    ("asa hari wibowo", ("asa hari wibowo",)),
    ("bambang pramono", ("bambang pramono",)),
    ("isnawaty", ("isnawaty",)),
    ("la surimi", ("la surimi",)),
    ("natalis ransi", ("natalis ransi",)),
    ("rizal adi saputra", ("rizal adi saputra",)),
    ("ryan rinaldi hadistio", ("ryan rinaldi hadistio",)),
    ("statiswaty", ("statiswaty",)),
    ("subardin", ("subardin",)),
    ("sutardi", ("sutardi",)),
    ("achmad nur aliansyah", ("achmad nur aliansyah",)),
    ("asrul sani", ("asrul sani",)),
    ("mustarum musaruddin", ("mustarum musaruddin",)),
    ("nani restati siregar", ("nani restati siregar",)),
    ("dwi rinnarsuri noraduola", ("dwi rinnarsuri noraduola",)),
    ("hasmina tari mokui", ("hasmina tari mokui",)),
    ("kobajashi togo isamu", ("kobajashi togo isamu",)),
    ("nita zelfia dinianti luzi mulyawati", ("nita zelfia",)),
    ("andi tenriawaru", ("andi tenriawaru",)),
    ("agustan", ("agustan",)),
    ("masykur kimsan", ("masykur kimsan",)),
    ("syamsu alam", ("syamsu alam",)),
    ("asminar", ("asminar",)),
    ("try sugiyarto", ("try sugiyarto",)),
    ("muhammad nadzirin anshari", ("nadzirin anshari",)),
    ("ferdinand murni hamundu", ("ferdinand murni hamundu",)),
    ("ranno marlany rachman", ("ranno marlany rachman",)),
    ("lukas kano mangalla", ("lukas kano mangalla",)),
    ("erich nov putra razak", ("erich nov putra razak",)),
    ("ridwan syah nuhun", ("ridwan syah nuhun",)),
    ("gusti ngurah adhi wibowo", ("gusti ngurah adhi wibowo",)),
    ("arman", ("arman",)),
]


def norm_text(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode()
    return " ".join(re.sub(r"[^a-z0-9\s]", " ", s.lower()).split())


def norm_nim(v) -> str:
    s = re.sub(r"[^A-Z0-9]", "", str(v or "").strip().upper())
    return re.sub(r"^EIE", "E1E", s)


def clean_title(v) -> str:
    s = " ".join(str(v or "").split())
    s = re.sub(r"^\[#\d+\]\s*", "", s)
    return s.strip()


def resolve_lecturer(raw: str):
    """Kembalikan (key, display_name) kanonik untuk satu baris nama dosen."""
    txt = norm_text(raw)
    if not txt:
        return None, ""
    for key, patterns in ALIAS_PATTERNS:
        for pat in patterns:
            if pat == "arman":
                # Hindari salah cocok dengan substring seperti 'herman' / 'darmawan'
                if re.search(r"\barman\b", txt):
                    return key, CANONICAL_LECTURERS[key][0]
            elif pat in txt:
                return key, CANONICAL_LECTURERS[key][0]
    raise ValueError(f"Nama dosen belum dikenali: {raw!r} (norm={txt!r})")


def parse_date(val):
    if val is None or val == "":
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    s = str(val).strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(s[:10], fmt).date()
        except ValueError:
            continue
    return None


def wilson_ci_pct(k: int, n: int, z: float = 1.959963984540054):
    if n <= 0:
        return 0.0, 0.0
    p = k / n
    denom = 1.0 + (z * z) / n
    center = (p + (z * z) / (2.0 * n)) / denom
    half = (z * math.sqrt((p * (1.0 - p) + (z * z) / (4.0 * n)) / n)) / denom
    return round(max(0.0, (center - half) * 100.0), 1), round(min(100.0, (center + half) * 100.0), 1)


def load_excel_records(excel_path: Path):
    wb = openpyxl.load_workbook(excel_path, data_only=True)
    by_nim = {}
    raw_count = 0
    dup_count = 0

    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        hrow = None
        col_idx = {}
        for r in range(1, 8):
            vals = [str(ws.cell(r, c).value or "").strip().upper() for c in range(1, ws.max_column + 1)]
            if "NIM" in vals and "NAMA" in vals:
                hrow = r
                col_idx = {v: i + 1 for i, v in enumerate(vals) if v}
                break
        if hrow is None:
            continue

        for r in range(hrow + 1, ws.max_row + 1):
            nim = norm_nim(ws.cell(r, col_idx["NIM"]).value)
            nama_raw = ws.cell(r, col_idx["NAMA"]).value
            if not nim and not nama_raw:
                continue
            raw_count += 1
            rec = {k: ws.cell(r, ci).value for k, ci in col_idx.items()}
            rec["sheet"] = str(sheet_name).strip()
            rec["nim"] = nim
            rec["excel_row"] = r

            if nim in by_nim:
                dup_count += 1
                prev = by_nim[nim]
                prev_score = (
                    1 if str(prev.get("PENGUJI") or "").strip() else 0,
                    0 if str(prev.get("JUDUL") or "").strip().startswith("[#") else 1,
                    1 if (prev.get("TANGGAL SKRIPSI") or prev.get("TANGGAL UJIAN") or prev.get("TANGGAL PROPOSAL")) else 0,
                )
                curr_score = (
                    1 if str(rec.get("PENGUJI") or "").strip() else 0,
                    0 if str(rec.get("JUDUL") or "").strip().startswith("[#") else 1,
                    1 if (rec.get("TANGGAL SKRIPSI") or rec.get("TANGGAL UJIAN") or rec.get("TANGGAL PROPOSAL")) else 0,
                )
                if curr_score > prev_score:
                    by_nim[nim] = rec
            else:
                by_nim[nim] = rec

    return list(by_nim.values()), raw_count, dup_count


def load_enrichment(existing_data: dict):
    """Ambil No. HP dan Dosen PA dari data.json sebelumnya + tabel students SQLite agar tidak hilang."""
    hp_map = {}
    pa_map = {}
    for row in existing_data.get("monitor", []):
        nk = norm_nim(row.get("nim"))
        if not nk:
            continue
        if str(row.get("hp") or "").strip():
            hp_map[nk] = str(row["hp"]).strip()
        if str(row.get("pa") or "").strip():
            pa_map[nk] = str(row["pa"]).strip()

    if DB_PATH.is_file():
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        try:
            for r in conn.execute("SELECT nim, advisor, data FROM students").fetchall():
                nk = norm_nim(r["nim"])
                if not nk:
                    continue
                if str(r["advisor"] or "").strip():
                    pa_map[nk] = str(r["advisor"]).strip()
                if nk not in hp_map:
                    try:
                        raw = json.loads(r["data"])
                        hp_val = str(raw.get("no_hp") or "").strip()
                        if hp_val:
                            hp_map[nk] = hp_val
                    except Exception:
                        pass
        finally:
            conn.close()
    return hp_map, pa_map


def build_dataset(excel_path: Path, ref_date: date):
    existing = json.loads(DATA_JSON.read_text(encoding="utf-8"))
    hp_map, pa_map = load_enrichment(existing)
    records, raw_count, dup_count = load_excel_records(excel_path)

    monitor_rows = []
    exam_candidates = []

    p1_active = Counter()
    p2_active = Counter()
    u_active = Counter()
    lulus_cnt = Counter()
    total_ta_cnt = Counter()

    active_measured_days = []
    # (advisor_key -> list of (hari, lewat_batas))
    advisor_measured = defaultdict(list)

    for rec in records:
        nim = rec["nim"]
        angkatan = rec["sheet"] if re.fullmatch(r"20\d{2}", rec["sheet"]) else ("20" + nim[4:6])
        nama = " ".join(str(rec.get("NAMA") or "").split())
        judul = clean_title(rec.get("JUDUL"))
        tahap = " ".join(str(rec.get("STATUS") or "").split())
        if tahap not in ("Wisuda", "Skripsi", "Proposal", "Tugas Akhir", "Belum Proposal"):
            raise ValueError(f"Status tidak dikenal untuk {nim}: {tahap!r}")

        p_lines = [ln.strip() for ln in re.split(r"[\r\n]+", str(rec.get("PEMBIMBING") or "")) if ln.strip()]
        u_lines = [ln.strip() for ln in re.split(r"[\r\n]+", str(rec.get("PENGUJI") or "")) if ln.strip()]

        p_resolved = [resolve_lecturer(x) for x in p_lines]
        u_resolved = [resolve_lecturer(x) for x in u_lines]

        p1_key, p1_name = p_resolved[0] if len(p_resolved) >= 1 else (None, "")
        p2_key, p2_name = p_resolved[1] if len(p_resolved) >= 2 else (None, "")
        u_keys = list(dict.fromkeys(k for k, _ in u_resolved if k))
        u_names = list(dict.fromkeys(nm for _, nm in u_resolved if nm))

        # Tanggal ujian / proposal / skripsi
        tgl = (
            parse_date(rec.get("TANGGAL SKRIPSI"))
            or parse_date(rec.get("TANGGAL UJIAN"))
            or parse_date(rec.get("TANGGAL PROPOSAL"))
        )
        tgl_iso = tgl.isoformat() if tgl else ""

        if tahap == "Wisuda":
            hari_str = ""
            hari_n = None
            kategori = "Lulus"
            tahun_lulus = str(tgl.year) if tgl else ""
        else:
            tahun_lulus = ""
            if tgl is not None:
                hari_n = max(0, (ref_date - tgl).days)
                hari_str = str(hari_n)
                batas = BATAS_HARI.get(tahap)
                if batas and hari_n > batas:
                    kategori = "Melewati Batas"
                else:
                    kategori = "Dalam batas"
            else:
                hari_n = None
                hari_str = ""
                kategori = "Belum ada tanggal ujian"

        pa_raw = pa_map.get(nim, "")
        pa_clean = pa_raw
        if pa_raw:
            try:
                _, pa_clean = resolve_lecturer(pa_raw)
            except ValueError:
                pa_clean = pa_raw

        monitor_rows.append(
            dict(
                nim=nim,
                nama=nama,
                hp=hp_map.get(nim, ""),
                pa=pa_clean,
                angkatan=str(angkatan),
                judul=judul,
                tahap=tahap,
                hari=hari_str,
                kategori=kategori,
                P1=p1_name,
                P2=p2_name,
                penguji=" / ".join(u_names),
                tgl_ujian=tgl_iso,
                tahun_lulus=tahun_lulus,
            )
        )

        # Hitung beban dosen
        distinct_p = list(dict.fromkeys(k for k in (p1_key, p2_key) if k))
        for pk in distinct_p:
            total_ta_cnt[pk] += 1

        if tahap == "Wisuda":
            for pk in distinct_p:
                lulus_cnt[pk] += 1
        else:
            if p1_key:
                p1_active[p1_key] += 1
            if p2_key:
                p2_active[p2_key] += 1
            for uk in u_keys:
                u_active[uk] += 1

            if hari_n is not None:
                active_measured_days.append(hari_n)
                lewat = kategori == "Melewati Batas"
                for pk in distinct_p:
                    advisor_measured[pk].append((hari_n, lewat))

            # Kandidat ujian (aktif dengan Pembimbing & Penguji lengkap)
            if distinct_p and u_keys:
                p_disp = " / ".join(nm for _, nm in p_resolved if nm)
                exam_candidates.append(
                    dict(
                        nim=nim,
                        nama=nama,
                        angkatan=str(angkatan),
                        jenis=tahap,
                        pembimbing=p_disp,
                        penguji=" / ".join(u_names),
                        p_keys=distinct_p,
                        u_keys=u_keys,
                    )
                )

    # Urutkan monitor_rows: Melewati Batas (terlama) -> Dalam batas (terlama) -> Belum ada tanggal -> Lulus
    kat_rank = {"Melewati Batas": 0, "Dalam batas": 1, "Belum ada tanggal ujian": 2, "Lulus": 3}
    monitor_rows.sort(
        key=lambda r: (
            kat_rank.get(r["kategori"], 9),
            -(int(r["hari"]) if str(r["hari"]).isdigit() else -1),
            r["angkatan"],
            r["nim"],
        )
    )
    exam_candidates.sort(key=lambda c: (c["angkatan"], c["nim"]))

    monitor_q75 = round(float(np.percentile(active_measured_days, 75)), 1) if active_measured_days else 0.0

    # Rekap per dosen (summary)
    summary_rows = []
    for dk, items in advisor_measured.items():
        nama_d, is_hb = CANONICAL_LECTURERS[dk]
        n = len(items)
        lewat_n = sum(1 for _, lw in items if lw)
        above_q75 = sum(1 for h, _ in items if h > monitor_q75)
        terlama = max(h for h, _ in items)
        pct = round((above_q75 / n) * 100.0, 1) if n else 0.0
        lo95, hi95 = wilson_ci_pct(above_q75, n)
        summary_rows.append(
            dict(
                Dosen=nama_d,
                Status="Homebase TI" if is_hb else "Nonbase",
                terukur=str(n),
                melewati_batas=str(lewat_n),
                di_atas_Q75=str(above_q75),
                terlama=f"{float(terlama):.1f}",
                persen_Q75=f"{pct:.1f}",
                lo95=f"{lo95:.1f}",
                hi95=f"{hi95:.1f}",
                sampel_kecil="True" if n < 5 else "False",
            )
        )
    summary_rows.sort(
        key=lambda s: (-int(s["melewati_batas"]), -int(s["terukur"]), -float(s["terlama"]), s["Dosen"].casefold())
    )

    # Perbarui profil 18 dosen kandidat (pertahankan urutan & metadata KBK/MK/Pub/Kata agar index.bin 100% sinkron)
    updated_profiles = []
    updated_capacities = {}
    for p in existing["profiles"]:
        k = p["key"]
        row = dict(p)
        if k in CANONICAL_LECTURERS:
            row["Dosen"] = CANONICAL_LECTURERS[k][0]
        row["Status"] = "Homebase TI" if p.get("Homebase") else "Nonbase"
        row["P1"] = int(p1_active[k])
        row["P2"] = int(p2_active[k])
        row["Penguji"] = int(u_active[k])
        row["Lulus"] = int(lulus_cnt[k])
        row["TA"] = str(total_ta_cnt[k])
        row["Kapasitas_P1"] = UNIFORM_CAPACITY["P1"]
        row["Kapasitas_P2"] = UNIFORM_CAPACITY["P2"]
        row["Kapasitas_Penguji"] = UNIFORM_CAPACITY["Penguji"]
        updated_profiles.append(row)
        updated_capacities[k] = dict(UNIFORM_CAPACITY)

    new_data = dict(existing)
    new_data["profiles"] = updated_profiles
    new_data["capacity"] = dict(UNIFORM_CAPACITY)
    new_data["capacities"] = updated_capacities
    new_data["monitor"] = monitor_rows
    new_data["monitor_q75"] = monitor_q75
    new_data["summary"] = summary_rows
    new_data["exam_candidates"] = exam_candidates

    # Jalankan optimasi MILP Jumat untuk kandidat ujian baru
    milp_result = run_friday_milp_benchmark(new_data, start_friday="2027-01-08", n_fridays=15, time_limit=15.0)
    new_data["schedule"] = milp_result["schedule"]
    new_data["benchmark"] = milp_result["benchmark"]

    DATA_JSON.write_text(json.dumps(new_data, ensure_ascii=False, indent=2), encoding="utf-8")
    MILP_JSON.write_text(json.dumps(milp_result, ensure_ascii=False, indent=2), encoding="utf-8")

    # Ringkasan hasil impor
    per_ang = Counter(r["angkatan"] for r in monitor_rows)
    per_tahap = Counter(r["tahap"] for r in monitor_rows)
    per_kat = Counter(r["kategori"] for r in monitor_rows)
    per_thn_lulus = Counter(r["tahun_lulus"] for r in monitor_rows if r["tahap"] == "Wisuda" and r["tahun_lulus"])

    report = dict(
        excel_source=str(excel_path),
        ref_date=ref_date.isoformat(),
        raw_rows=raw_count,
        duplicates_removed=dup_count,
        unique_students=len(monitor_rows),
        per_angkatan=dict(sorted(per_ang.items())),
        per_tahap=dict(per_tahap),
        per_kategori=dict(per_kat),
        lulus_per_tahun=dict(sorted(per_thn_lulus.items(), reverse=True)),
        monitor_q75=monitor_q75,
        summary_lecturers=len(summary_rows),
        exam_candidates=len(exam_candidates),
        milp_method=milp_result["metode_terpilih"],
        milp_valid=milp_result["audit"]["valid"],
        milp_scheduled=milp_result["audit"]["total_terjadwal"],
    )
    return report, updated_profiles


def main():
    ap = argparse.ArgumentParser(description="Impor dataset Excel Tugas Akhir ke data/tugas_akhir/.")
    ap.add_argument("--excel", default=str(DEFAULT_EXCEL), help="Path workbook Excel sumber.")
    ap.add_argument("--ref-date", default=date.today().isoformat(), help="Tanggal acuan hitung durasi (YYYY-MM-DD).")
    args = ap.parse_args()

    report, profiles = build_dataset(Path(args.excel), date.fromisoformat(args.ref_date))
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print("\n=== Profil 18 Dosen Kandidat (Beban Aktif & Lulus Baru) ===")
    for p in profiles:
        print(
            f"  {p['Dosen']:32s} | {p['Status']:11s} | P1={p['P1']:2d}/8  P2={p['P2']:2d}/8  "
            f"Penguji={p['Penguji']:2d}/8  Lulus={p['Lulus']:2d}  TotalTA={p['TA']}"
        )


if __name__ == "__main__":
    main()
