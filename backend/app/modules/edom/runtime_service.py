"""Data loader and summary helpers for Topik 5 (EDOM — Evaluasi Dosen oleh Mahasiswa).

Membaca 8 file CSV hasil analisis EDOM dari folder data/ tanpa mengubah file asli.
"""
from __future__ import annotations

import csv
from functools import lru_cache
import re
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

from backend.app.core.config import ROOT

DATA_DIR = ROOT / "data"
SEMESTERS_DIR = DATA_DIR / "edom" / "semesters"
DEFAULT_SEMESTER = "2025.2"
SEMESTER_RE = re.compile(r"^(\d{4})\.([12])$")

CSV_FILES = {
    "evaluasi_model": "evaluasi_model.csv",
    "hasil_per_aspek": "hasil_per_aspek.csv",
    "hasil_per_dimensi": "hasil_per_dimensi.csv",
    "hasil_per_dosen": "hasil_per_dosen.csv",
    "hasil_per_kelas": "hasil_per_kelas.csv",
    "hasil_per_mata_kuliah": "hasil_per_mata_kuliah.csv",
    "pemetaan_nama": "pemetaan_nama.csv",
    "saran_keluhan_tema": "saran_keluhan_tema.csv",
    "topik_profil": "topik_profil.csv",
    "topik_komentar_representatif": "topik_komentar_representatif.csv",
    "topik_sensitivitas_k": "topik_sensitivitas_k.csv",
    "topik_stabilitas_seed": "topik_stabilitas_seed.csv",
}

XLSX_FILE = "ringkasan_EDOM_agregat.xlsx"
PERKULIAHAN_XLSX = "Evaluasi_Perkuliahan_UTS_UAS_PerKelas_Ganjil_2026_2027.xlsx"
DOSEN_ASPEK_CSV = "hasil_per_dosen_aspek.csv"

UPLOAD_ALIASES = {
    "hasil_per_matakuliah.csv": "hasil_per_mata_kuliah.csv",
    "rata_rata_per_pertanyaan_dosen.csv": DOSEN_ASPEK_CSV,
    "hasil_aspek_per_dosen.csv": DOSEN_ASPEK_CSV,
    "aspek_per_dosen.csv": DOSEN_ASPEK_CSV,
}
ALLOWED_UPLOAD_FILES = set(CSV_FILES.values()) | {XLSX_FILE, PERKULIAHAN_XLSX, DOSEN_ASPEK_CSV}


def validate_semester_code(code: str | None) -> str:
    clean = (code or "").strip() or DEFAULT_SEMESTER
    if not SEMESTER_RE.match(clean):
        raise ValueError("Kode semester harus berformat YYYY.1 (Ganjil) atau YYYY.2 (Genap), contoh: 2025.2")
    return clean


def format_semester_label(code: str) -> str:
    m = SEMESTER_RE.match(code or "")
    if not m:
        return code
    tahun, periode = m.group(1), m.group(2)
    jenis = "Ganjil" if periode == "1" else "Genap"
    return f"{code} — Semester {jenis} {tahun}"


def resolve_data_file(filename: str, semester: str = DEFAULT_SEMESTER) -> Path:
    code = validate_semester_code(semester)
    sem_path = SEMESTERS_DIR / code / filename
    if sem_path.is_file():
        return sem_path
    if code == DEFAULT_SEMESTER:
        return DATA_DIR / filename
    return sem_path


def list_semesters() -> list[dict]:
    codes: set[str] = {DEFAULT_SEMESTER}
    if SEMESTERS_DIR.is_dir():
        for entry in SEMESTERS_DIR.iterdir():
            if entry.is_dir() and SEMESTER_RE.match(entry.name):
                codes.add(entry.name)

    def sort_key(c: str):
        m = SEMESTER_RE.match(c)
        return (-int(m.group(1)), -int(m.group(2))) if m else (0, 0)

    items = []
    for code in sorted(codes, key=sort_key):
        m = SEMESTER_RE.match(code)
        tahun = int(m.group(1))
        periode = m.group(2)
        jenis = "Ganjil" if periode == "1" else "Genap"
        csv_count = sum(1 for fn in CSV_FILES.values() if resolve_data_file(fn, code).is_file())
        items.append({
            "code": code,
            "tahun": tahun,
            "periode": periode,
            "jenis": jenis,
            "label": format_semester_label(code),
            "is_default": code == DEFAULT_SEMESTER,
            "csv_count": csv_count,
            "csv_total": len(CSV_FILES),
            "perkuliahan_available": resolve_data_file(PERKULIAHAN_XLSX, code).is_file(),
        })
    return items


def _to_float(val):
    if val is None:
        return None
    s = str(val).strip().replace(",", ".")
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _to_int(val):
    f = _to_float(val)
    return int(round(f)) if f is not None else None


def _read_csv(filename: str, semester: str = DEFAULT_SEMESTER) -> list[dict]:
    path = resolve_data_file(filename, semester)
    if not path.is_file():
        return []
    from backend.app.core.dataset_loader import source_csv_rows
    return source_csv_rows(path)


def _predikat(score: float | None) -> str:
    if score is None:
        return "—"
    if score >= 4.21:
        return "Sangat Baik"
    if score >= 3.41:
        return "Baik"
    if score >= 2.61:
        return "Cukup"
    if score >= 1.81:
        return "Kurang"
    return "Sangat Kurang"


def _col_idx(ref: str) -> int:
    m = re.match(r"([A-Z]+)", ref or "")
    if not m:
        return 0
    idx = 0
    for ch in m.group(1):
        idx = idx * 26 + (ord(ch) - ord("A") + 1)
    return idx - 1


def _norm_key(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").strip()).lower()


def _load_perkuliahan_xlsx(dosen_alias: dict[str, str], edom_by_dosen: dict[str, dict], semester: str = DEFAULT_SEMESTER) -> dict:
    """Parse Evaluasi_Perkuliahan_UTS_UAS_PerKelas_Ganjil_2026_2027.xlsx using stdlib XML."""
    path = resolve_data_file(PERKULIAHAN_XLSX, semester)
    if not path.is_file():
        return {"available": False, "filename": PERKULIAHAN_XLSX, "summary": {}, "kelas": [], "dosen": [], "metode": [], "scatter": []}

    ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with zipfile.ZipFile(path) as z:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in z.namelist():
            ss_root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in ss_root.findall("s:si", ns):
                shared.append("".join(t.text or "" for t in si.findall(".//s:t", ns)))
        sheet_xml = z.read("xl/worksheets/sheet1.xml")

    root = ET.fromstring(sheet_xml)
    raw_rows = root.findall(".//s:sheetData/s:row", ns)

    parsed_rows = []
    for r in raw_rows:
        rnum = int(r.attrib.get("r", 0))
        if rnum < 6:
            continue
        cells = [""] * 12
        for c in r.findall("s:c", ns):
            idx = _col_idx(c.attrib.get("r", ""))
            if idx >= 12:
                continue
            t = c.attrib.get("t")
            if t == "s":
                v = c.find("s:v", ns)
                val = shared[int(v.text)] if v is not None and v.text is not None else ""
            elif t == "inlineStr":
                val = "".join(x.text or "" for x in c.findall(".//s:t", ns))
            else:
                v = c.find("s:v", ns)
                val = v.text if v is not None else ""
            cells[idx] = (val or "").strip()
        if any(cells):
            parsed_rows.append((rnum, cells))

    def normalize_dosen(name: str) -> str:
        clean = re.sub(r"\s+", " ", (name or "").strip())
        mapped = dosen_alias.get(_norm_key(clean))
        if mapped:
            return mapped
        # Try matching exact existing EDOM canonical key without spaces/dots
        return clean

    cur_mk = ""
    cur_kelas_obj = None
    kelas_list: list[dict] = []
    dosen_map: dict[str, dict] = {}
    unique_mk: set[str] = set()

    for _, c in parsed_rows:
        first_low = c[0].lower()
        second_low = c[1].lower()
        if first_low.startswith("total") or second_low.startswith("total") or "rata-rata" in first_low:
            break
        if c[1]:
            cur_mk = c[1]
        if not cur_mk:
            continue

        # New class block when Kelas column is non-empty
        if c[2]:
            m_code = re.match(r"^\[([^\]]+)\]\s*(.*)$", cur_mk)
            kode_mk = m_code.group(1).strip() if m_code else ""
            nama_mk = m_code.group(2).strip() if m_code else cur_mk
            uts_flag = c[8] in ("☑", "✓", "Ya", "ya", "1", "TRUE", "True")
            uas_flag = c[9] in ("☑", "✓", "Ya", "ya", "1", "TRUE", "True")
            cur_kelas_obj = {
                "mk_full": cur_mk,
                "kode_mk": kode_mk,
                "nama_mk": nama_mk,
                "kelas": c[2],
                "waktu": c[3],
                "sudah_uts": uts_flag,
                "sudah_uas": uas_flag,
                "metode_ujian": c[10],
                "saran": c[11],
                "total_offline": 0,
                "total_online": 0,
                "total_pertemuan": 0,
                "tim_dosen": [],
            }
            kelas_list.append(cur_kelas_obj)
            unique_mk.add(cur_mk)
        elif cur_kelas_obj is not None and c[11]:
            cur_kelas_obj["saran"] = (cur_kelas_obj["saran"] + " " + c[11]).strip()

        dosen_raw = c[4]
        if not dosen_raw or cur_kelas_obj is None:
            continue

        off = _to_int(c[5]) or 0
        on = _to_int(c[6]) or 0
        tot = _to_int(c[7])
        if tot is None:
            tot = off + on
        # Guard against blank row where all numeric cells are empty
        has_input = bool(c[5] or c[6] or c[7])

        dosen_norm = normalize_dosen(dosen_raw)
        cur_kelas_obj["tim_dosen"].append({
            "dosen": dosen_norm,
            "dosen_raw": dosen_raw,
            "offline": off,
            "online": on,
            "total_pertemuan": tot,
            "has_input": has_input,
        })
        cur_kelas_obj["total_offline"] += off
        cur_kelas_obj["total_online"] += on
        cur_kelas_obj["total_pertemuan"] += tot

        d_entry = dosen_map.setdefault(dosen_norm, {
            "dosen": dosen_norm,
            "varian_nama": set(),
            "jumlah_kelas": 0,
            "mk_set": set(),
            "total_offline": 0,
            "total_online": 0,
            "total_pertemuan": 0,
            "kelas_sudah_uts": 0,
            "kelas_sudah_uas": 0,
            "daftar_kelas": [],
        })
        d_entry["varian_nama"].add(dosen_raw)
        d_entry["jumlah_kelas"] += 1
        d_entry["mk_set"].add(cur_mk)
        d_entry["total_offline"] += off
        d_entry["total_online"] += on
        d_entry["total_pertemuan"] += tot
        if cur_kelas_obj["sudah_uts"]:
            d_entry["kelas_sudah_uts"] += 1
        if cur_kelas_obj["sudah_uas"]:
            d_entry["kelas_sudah_uas"] += 1
        d_entry["daftar_kelas"].append({
            "kode_mk": cur_kelas_obj["kode_mk"],
            "nama_mk": cur_kelas_obj["nama_mk"],
            "kelas": cur_kelas_obj["kelas"],
            "waktu": cur_kelas_obj["waktu"],
            "offline": off,
            "online": on,
            "total_pertemuan": tot,
            "sudah_uts": cur_kelas_obj["sudah_uts"],
            "sudah_uas": cur_kelas_obj["sudah_uas"],
            "metode_ujian": cur_kelas_obj["metode_ujian"],
        })

    # Finalize class flags
    metode_counter: dict[str, int] = {}
    for k in kelas_list:
        k["has_pertemuan"] = k["total_pertemuan"] > 0
        m_label = k["metode_ujian"] or "Belum Diisi"
        metode_counter[m_label] = metode_counter.get(m_label, 0) + 1

    metode_list = [
        {"metode": m, "jumlah": cnt, "persen": round((cnt / len(kelas_list)) * 100, 1) if kelas_list else 0.0}
        for m, cnt in sorted(metode_counter.items(), key=lambda x: (-x[1], x[0]))
    ]

    # Finalize dosen list
    dosen_list = []
    scatter = []
    for d in dosen_map.values():
        tot = d["total_pertemuan"]
        filled_classes = [k for k in d["daftar_kelas"] if (k.get("total_pertemuan") or 0) > 0]
        n_filled = len(filled_classes)
        filled_tot = sum(k.get("total_pertemuan") or 0 for k in filled_classes)
        avg_filled = round(filled_tot / n_filled, 1) if n_filled else 0.0
        edom_match = edom_by_dosen.get(_norm_key(d["dosen"]))
        rata_kls = round(tot / d["jumlah_kelas"], 2) if d["jumlah_kelas"] else 0.0
        entry = {
            "dosen": d["dosen"],
            "jumlah_kelas": d["jumlah_kelas"],
            "jumlah_kelas_terisi": n_filled,
            "jumlah_mk": len(d["mk_set"]),
            "total_offline": d["total_offline"],
            "total_online": d["total_online"],
            "total_pertemuan": tot,
            "persen_offline": round((d["total_offline"] / tot) * 100, 1) if tot else 0.0,
            "persen_online": round((d["total_online"] / tot) * 100, 1) if tot else 0.0,
            "rata_pertemuan_per_kelas": rata_kls,
            "rata_pertemuan_kelas_terisi": avg_filled,
            "kelas_sudah_uts": d["kelas_sudah_uts"],
            "kelas_sudah_uas": d["kelas_sudah_uas"],
            "daftar_kelas": sorted(d["daftar_kelas"], key=lambda x: (-x["total_pertemuan"], x["nama_mk"])),
            "edom_rata_rata": edom_match["rata_rata"] if edom_match else None,
            "edom_n_isian": edom_match["n_isian"] if edom_match else None,
            "edom_status": edom_match["status_data"] if edom_match else None,
            "edom_predikat": edom_match["predikat"] if edom_match else None,
        }
        dosen_list.append(entry)
        if edom_match and edom_match.get("rata_rata") is not None:
            scatter.append({
                "dosen": d["dosen"],
                "total_pertemuan": tot,
                "rata_pertemuan_per_kelas": rata_kls,
                "jumlah_kelas": d["jumlah_kelas"],
                "jumlah_kelas_terisi": n_filled,
                "rata_pertemuan_kelas_terisi": avg_filled,
                "offline": d["total_offline"],
                "online": d["total_online"],
                "edom_rata_rata": round(edom_match["rata_rata"], 4),
                "edom_n_isian": edom_match["n_isian"],
                "edom_status": edom_match["status_data"],
            })

    # Compute cumulative rank separately, then prioritize filled-class meeting average
    by_total = sorted(
        dosen_list,
        key=lambda x: (-x["total_pertemuan"], -x["rata_pertemuan_per_kelas"], -x["jumlah_kelas"], x["dosen"].lower()),
    )
    for idx, d in enumerate(by_total, 1):
        d["peringkat_total_pertemuan"] = idx

    dosen_list.sort(
        key=lambda x: (
            -x["rata_pertemuan_kelas_terisi"],
            -x["jumlah_kelas_terisi"],
            -x["rata_pertemuan_per_kelas"],
            -x["total_pertemuan"],
            x["dosen"].lower(),
        )
    )
    for idx, d in enumerate(dosen_list, 1):
        d["peringkat_rata_pertemuan"] = idx
        d["peringkat_pertemuan"] = idx

    total_off = sum(k["total_offline"] for k in kelas_list)
    total_on = sum(k["total_online"] for k in kelas_list)
    total_all = total_off + total_on
    n_kelas = len(kelas_list)
    sudah_uts = sum(1 for k in kelas_list if k["sudah_uts"])
    sudah_uas = sum(1 for k in kelas_list if k["sudah_uas"])
    kelas_kosong = sum(1 for k in kelas_list if not k["has_pertemuan"])
    kelas_tanpa_metode = sum(1 for k in kelas_list if not k["metode_ujian"])
    top_dosen = dosen_list[0] if dosen_list else None
    top_total_dosen = by_total[0] if by_total else None

    return {
        "available": True,
        "filename": PERKULIAHAN_XLSX,
        "semester": format_semester_label(semester),
        "summary": {
            "total_mk": len(unique_mk),
            "total_kelas": n_kelas,
            "total_dosen": len(dosen_list),
            "total_offline": total_off,
            "total_online": total_on,
            "total_pertemuan": total_all,
            "persen_offline": round((total_off / total_all) * 100, 1) if total_all else 0.0,
            "persen_online": round((total_on / total_all) * 100, 1) if total_all else 0.0,
            "sudah_uts": sudah_uts,
            "belum_uts": n_kelas - sudah_uts,
            "persen_uts": round((sudah_uts / n_kelas) * 100, 1) if n_kelas else 0.0,
            "sudah_uas": sudah_uas,
            "belum_uas": n_kelas - sudah_uas,
            "persen_uas": round((sudah_uas / n_kelas) * 100, 1) if n_kelas else 0.0,
            "kelas_tanpa_pertemuan": kelas_kosong,
            "kelas_tanpa_metode": kelas_tanpa_metode,
            "top_dosen": {
                "dosen": top_dosen["dosen"],
                "rata_pertemuan_per_kelas": top_dosen["rata_pertemuan_per_kelas"],
                "rata_pertemuan_kelas_terisi": top_dosen["rata_pertemuan_kelas_terisi"],
                "jumlah_kelas_terisi": top_dosen["jumlah_kelas_terisi"],
                "total_pertemuan": top_dosen["total_pertemuan"],
                "total_offline": top_dosen["total_offline"],
                "total_online": top_dosen["total_online"],
                "jumlah_kelas": top_dosen["jumlah_kelas"],
            } if top_dosen else None,
            "top_total_dosen": {
                "dosen": top_total_dosen["dosen"],
                "rata_pertemuan_per_kelas": top_total_dosen["rata_pertemuan_per_kelas"],
                "total_pertemuan": top_total_dosen["total_pertemuan"],
                "total_offline": top_total_dosen["total_offline"],
                "total_online": top_total_dosen["total_online"],
                "jumlah_kelas": top_total_dosen["jumlah_kelas"],
            } if top_total_dosen else None,
        },
        "metode": metode_list,
        "kelas": kelas_list,
        "dosen": dosen_list,
        "scatter": scatter,
    }


def clear_edom_cache() -> None:
    """Reset in-memory cache of loaded EDOM semester datasets after upload/update."""
    _load_edom_data_cached.cache_clear()


@lru_cache(maxsize=8)
def _load_edom_data_cached(sem_code: str) -> dict:
    """Load all Topik 5 EDOM CSV datasets for a validated semester (YYYY.1 / YYYY.2) and compute summaries."""
    file_status = [
        {"key": k, "filename": fn, "exists": resolve_data_file(fn, sem_code).is_file()}
        for k, fn in CSV_FILES.items()
    ]
    missing = [item["filename"] for item in file_status if not item["exists"]]

    eval_rows = _read_csv(CSV_FILES["evaluasi_model"], sem_code)
    model_info = None
    if eval_rows:
        r = eval_rows[0]
        model_info = {
            "model_embedding": r.get("model_embedding", ""),
            "algoritma": r.get("algoritma", ""),
            "k": _to_int(r.get("k")),
            "seed": _to_int(r.get("seed")),
            "jumlah_komentar": _to_int(r.get("jumlah_komentar")),
            "silhouette_cosine": _to_float(r.get("silhouette_cosine")),
            "ari_rata_rata_antar_seed": _to_float(r.get("ari_rata_rata_antar_seed")),
        }

    aspek = []
    for r in _read_csv(CSV_FILES["hasil_per_aspek"], sem_code):
        rata = _to_float(r.get("rata_rata"))
        aspek.append({
            "pertanyaan": r.get("pertanyaan", ""),
            "teks_pertanyaan": r.get("teks_pertanyaan", ""),
            "n_jawaban": _to_int(r.get("n_jawaban")),
            "rata_rata": rata,
            "ci_bawah": _to_float(r.get("ci_bawah")),
            "ci_atas": _to_float(r.get("ci_atas")),
            "median": _to_float(r.get("median")),
            "sd": _to_float(r.get("sd")),
            "persen_nilai_5": _to_float(r.get("persen_nilai_5")),
            "persen_nilai_4_5": _to_float(r.get("persen_nilai_4_5")),
            "persen_nilai_1_3": _to_float(r.get("persen_nilai_1_3")),
            "predikat": (r.get("predikat") or "").strip() or _predikat(rata),
            "peringkat_aspek": _to_int(r.get("peringkat_aspek")),
        })
    def _q_order(item):
        m = re.search(r"(\d+)", str(item.get("pertanyaan") or ""))
        return (int(m.group(1)) if m else 999, item.get("peringkat_aspek") or 999)
    aspek.sort(key=_q_order)

    dimensi = []
    for r in _read_csv(CSV_FILES["hasil_per_dimensi"], sem_code):
        dimensi.append({
            "dimensi": r.get("dimensi", ""),
            "butir": r.get("butir", ""),
            "rata_rata": _to_float(r.get("rata_rata")),
            "ci_bawah": _to_float(r.get("ci_bawah")),
            "ci_atas": _to_float(r.get("ci_atas")),
            "predikat": r.get("predikat", ""),
        })
    dimensi.sort(key=lambda x: -(x["rata_rata"] or 0))

    komentar_by_cluster: dict[int, list[dict]] = {}
    for r in _read_csv(CSV_FILES["topik_komentar_representatif"], sem_code):
        cid = _to_int(r.get("cluster"))
        if cid is None:
            continue
        komentar_by_cluster.setdefault(cid, []).append({
            "peringkat": _to_int(r.get("peringkat")),
            "komentar": r.get("komentar", ""),
        })
    for cid in komentar_by_cluster:
        komentar_by_cluster[cid].sort(key=lambda x: x["peringkat"] or 999)

    topik = []
    for r in _read_csv(CSV_FILES["topik_profil"], sem_code):
        cid = _to_int(r.get("cluster"))
        kw_raw = r.get("kata_kunci", "")
        keywords = [k.strip() for k in kw_raw.split(",") if k.strip()]
        topik.append({
            "cluster": cid,
            "nama_topik": r.get("nama_topik", ""),
            "jumlah_komentar": _to_int(r.get("jumlah_komentar")),
            "persen": _to_float(r.get("persen")),
            "rata_skor_isian": _to_float(r.get("rata_skor_isian")),
            "persen_skor_di_bawah_sangat_baik": _to_float(r.get("persen_skor_di_bawah_sangat_baik")),
            "kata_kunci": keywords,
            "komentar_representatif": komentar_by_cluster.get(cid, []),
        })
    topik.sort(key=lambda x: -(x["jumlah_komentar"] or 0))

    tema_keluhan = []
    for r in _read_csv(CSV_FILES["saran_keluhan_tema"], sem_code):
        tema_keluhan.append({
            "tema": r.get("tema", ""),
            "jumlah_komentar": _to_int(r.get("jumlah_komentar")),
            "komentar_keluhan": _to_int(r.get("komentar_keluhan")),
            "komentar_saran": _to_int(r.get("komentar_saran")),
            "prioritas_tinggi": _to_int(r.get("prioritas_tinggi")),
            "rata_skor_isian": _to_float(r.get("rata_skor_isian")),
            "persen_dari_komentar": _to_float(r.get("persen_dari_komentar")),
        })
    tema_keluhan.sort(key=lambda x: (-(x["prioritas_tinggi"] or 0), -(x["jumlah_komentar"] or 0)))

    sensitivitas_k = []
    for r in _read_csv(CSV_FILES["topik_sensitivitas_k"], sem_code):
        sensitivitas_k.append({
            "k": _to_int(r.get("K")),
            "silhouette_cosine": _to_float(r.get("silhouette_cosine")),
            "cluster_terkecil": _to_int(r.get("cluster_terkecil")),
            "cluster_terbesar": _to_int(r.get("cluster_terbesar")),
            "status": r.get("status", ""),
            "dipakai": str(r.get("dipakai", "")).strip().lower() == "ya",
        })
    sensitivitas_k.sort(key=lambda x: x["k"] or 999)

    stabilitas_seed = []
    for r in _read_csv(CSV_FILES["topik_stabilitas_seed"], sem_code):
        stabilitas_seed.append({
            "seed_uji": _to_int(r.get("seed_uji")),
            "ari_terhadap_model_final": _to_float(r.get("ARI_terhadap_model_final")),
            "silhouette_cosine": _to_float(r.get("silhouette_cosine")),
        })
    stabilitas_seed.sort(key=lambda x: x["seed_uji"] if x["seed_uji"] is not None else 999)

    # --- Per Kelas (Mata Kuliah | Dosen) ---
    kelas = []
    kelas_by_dosen: dict[str, list[dict]] = {}
    for r in _read_csv(CSV_FILES["hasil_per_kelas"], sem_code):
        label = (r.get("kelas") or "").strip()
        if "|" in label:
            mk_name, dosen_name = [part.strip() for part in label.split("|", 1)]
        else:
            mk_name, dosen_name = label, ""
        row = {
            "kelas": label,
            "mata_kuliah": mk_name,
            "dosen": dosen_name,
            "n_isian": _to_int(r.get("n_isian")),
            "n_mahasiswa": _to_int(r.get("n_mahasiswa")),
            "rata_rata": _to_float(r.get("rata_rata")),
            "median": _to_float(r.get("median")),
            "sd": _to_float(r.get("sd")),
            "ci_bawah": _to_float(r.get("ci_bawah")),
            "ci_atas": _to_float(r.get("ci_atas")),
            "persen_nilai_5": _to_float(r.get("persen_nilai_5")),
            "persen_nilai_1_3": _to_float(r.get("persen_nilai_1_3")),
            "persen_isian_seragam": _to_float(r.get("persen_isian_seragam")),
            "rata_rata_tanpa_seragam": _to_float(r.get("rata_rata_tanpa_seragam")),
            "aspek_terendah": r.get("aspek_terendah", ""),
            "predikat": r.get("predikat", ""),
            "status_data": r.get("status_data", ""),
        }
        kelas.append(row)
        if dosen_name:
            kelas_by_dosen.setdefault(dosen_name, []).append(row)
    for dname in kelas_by_dosen:
        kelas_by_dosen[dname].sort(key=lambda x: (-(x["n_isian"] or 0), -(x["rata_rata"] or 0)))

    # --- Per Dosen ---
    dosen = []
    for r in _read_csv(CSV_FILES["hasil_per_dosen"], sem_code):
        name = (r.get("dosen") or "").strip()
        courses = kelas_by_dosen.get(name, [])
        dosen.append({
            "dosen": name,
            "n_isian": _to_int(r.get("n_isian")),
            "n_mahasiswa": _to_int(r.get("n_mahasiswa")),
            "jumlah_mk": len(courses),
            "daftar_mk": courses,
            "rata_rata": _to_float(r.get("rata_rata")),
            "median": _to_float(r.get("median")),
            "sd": _to_float(r.get("sd")),
            "ci_bawah": _to_float(r.get("ci_bawah")),
            "ci_atas": _to_float(r.get("ci_atas")),
            "persen_nilai_5": _to_float(r.get("persen_nilai_5")),
            "persen_nilai_1_3": _to_float(r.get("persen_nilai_1_3")),
            "persen_isian_seragam": _to_float(r.get("persen_isian_seragam")),
            "rata_rata_tanpa_seragam": _to_float(r.get("rata_rata_tanpa_seragam")),
            "aspek_terendah": r.get("aspek_terendah", ""),
            "predikat": r.get("predikat", ""),
            "status_data": r.get("status_data", ""),
        })

    # Rank activity (courses & responses) AND quality score (Memadai n>=5 first, then mean score)
    dosen_by_activity = sorted(
        dosen,
        key=lambda x: (-(x["jumlah_mk"] or 0), -(x["n_isian"] or 0), -(x["n_mahasiswa"] or 0), -(x["rata_rata"] or 0)),
    )
    for idx, d in enumerate(dosen_by_activity, 1):
        d["peringkat_aktif"] = idx
    dosen_by_score = sorted(
        dosen,
        key=lambda x: (0 if x.get("status_data") == "Memadai" else 1, -(x["rata_rata"] or 0), -(x["n_isian"] or 0), (x["dosen"] or "").lower()),
    )
    for idx, d in enumerate(dosen_by_score, 1):
        d["peringkat_skor"] = idx
    dosen = dosen_by_score

    # --- Per Mata Kuliah ---
    mata_kuliah = []
    dosen_count_by_mk: dict[str, int] = {}
    for krow in kelas:
        mk = krow["mata_kuliah"]
        if mk:
            dosen_count_by_mk[mk] = dosen_count_by_mk.get(mk, 0) + 1
    for r in _read_csv(CSV_FILES["hasil_per_mata_kuliah"], sem_code):
        mk_name = (r.get("mata_kuliah") or "").strip()
        mata_kuliah.append({
            "mata_kuliah": mk_name,
            "jumlah_dosen": dosen_count_by_mk.get(mk_name, 0),
            "n_isian": _to_int(r.get("n_isian")),
            "n_mahasiswa": _to_int(r.get("n_mahasiswa")),
            "rata_rata": _to_float(r.get("rata_rata")),
            "median": _to_float(r.get("median")),
            "sd": _to_float(r.get("sd")),
            "ci_bawah": _to_float(r.get("ci_bawah")),
            "ci_atas": _to_float(r.get("ci_atas")),
            "persen_nilai_5": _to_float(r.get("persen_nilai_5")),
            "persen_nilai_1_3": _to_float(r.get("persen_nilai_1_3")),
            "persen_isian_seragam": _to_float(r.get("persen_isian_seragam")),
            "rata_rata_tanpa_seragam": _to_float(r.get("rata_rata_tanpa_seragam")),
            "aspek_terendah": r.get("aspek_terendah", ""),
            "predikat": r.get("predikat", ""),
            "status_data": r.get("status_data", ""),
        })
    mata_kuliah.sort(key=lambda x: (-(x["n_isian"] or 0), -(x["rata_rata"] or 0)))

    # --- Pemetaan Nama (normalisasi summary counts + alias map) ---
    pemetaan_rows = _read_csv(CSV_FILES["pemetaan_nama"], sem_code)
    dosen_alias: dict[str, str] = {}
    for r in pemetaan_rows:
        if (r.get("jenis") or "").strip().lower() == "dosen":
            src = _norm_key(r.get("penulisan_asli") or "")
            dst = (r.get("hasil_seragam") or "").strip()
            if src and dst:
                dosen_alias[src] = dst
    pemetaan_summary = {
        "total_aturan": len(pemetaan_rows),
        "varian_dosen": sum(1 for r in pemetaan_rows if (r.get("jenis") or "").strip().lower() == "dosen"),
        "varian_mk": sum(1 for r in pemetaan_rows if (r.get("jenis") or "").strip().lower() == "mata_kuliah"),
    }

    # --- Evaluasi Perkuliahan UTS/UAS Per Kelas (Excel) ---
    edom_by_dosen = {_norm_key(d["dosen"]): d for d in dosen}
    perkuliahan = _load_perkuliahan_xlsx(dosen_alias, edom_by_dosen, sem_code)
    perk_by_dosen = {_norm_key(d["dosen"]): d for d in perkuliahan.get("dosen", [])}

    # --- Optional: Rata-rata per Pertanyaan (Q1–Q15) per Dosen ---
    dosen_aspek_path = resolve_data_file(DOSEN_ASPEK_CSV, sem_code)
    dosen_aspek_available = dosen_aspek_path.is_file()
    dosen_aspek_map: dict[str, dict[str, float]] = {}
    if dosen_aspek_available:
        with dosen_aspek_path.open(encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            headers = reader.fieldnames or []
            h_low = {h.strip().lower(): h for h in headers}
            dosen_col = h_low.get("dosen") or h_low.get("nama_dosen") or h_low.get("dosen_pengampu")
            q_cols = [h for h in headers if re.match(r"^Q([1-9]|1[0-5])$", h.strip(), re.I)]
            pert_col = h_low.get("pertanyaan") or h_low.get("kode") or h_low.get("aspek")
            val_col = h_low.get("rata_rata") or h_low.get("skor") or h_low.get("nilai")
            if dosen_col and q_cols:
                # Wide format: dosen, Q1, Q2, ..., Q15
                for r in reader:
                    raw_name = (r.get(dosen_col) or "").strip()
                    if not raw_name:
                        continue
                    norm_name = dosen_alias.get(_norm_key(raw_name), raw_name)
                    entry = dosen_aspek_map.setdefault(_norm_key(norm_name), {})
                    for qc in q_cols:
                        v = _to_float(r.get(qc))
                        if v is not None:
                            entry[qc.strip().upper()] = v
            elif dosen_col and pert_col and val_col:
                # Long format: dosen, pertanyaan, rata_rata
                for r in reader:
                    raw_name = (r.get(dosen_col) or "").strip()
                    q_code = (r.get(pert_col) or "").strip().upper()
                    v = _to_float(r.get(val_col))
                    if raw_name and q_code and v is not None:
                        norm_name = dosen_alias.get(_norm_key(raw_name), raw_name)
                        dosen_aspek_map.setdefault(_norm_key(norm_name), {})[q_code] = v

    for d in dosen:
        pm = perk_by_dosen.get(_norm_key(d["dosen"]))
        d["total_pertemuan"] = pm["total_pertemuan"] if pm else None
        d["rata_pertemuan_per_kelas"] = pm["rata_pertemuan_per_kelas"] if pm else None
        d["peringkat_rata_pertemuan"] = pm["peringkat_rata_pertemuan"] if pm else None
        d["peringkat_total_pertemuan"] = pm["peringkat_total_pertemuan"] if pm else None
        d["pertemuan_offline"] = pm["total_offline"] if pm else None
        d["pertemuan_online"] = pm["total_online"] if pm else None
        d["jumlah_kelas_perkuliahan"] = pm["jumlah_kelas"] if pm else None
        d["jumlah_kelas_terisi"] = pm["jumlah_kelas_terisi"] if pm else None
        d["rata_pertemuan_kelas_terisi"] = pm["rata_pertemuan_kelas_terisi"] if pm else None
        d["kelas_sudah_uts"] = pm["kelas_sudah_uts"] if pm else None
        d["kelas_sudah_uas"] = pm["kelas_sudah_uas"] if pm else None
        d["aspek_scores"] = dosen_aspek_map.get(_norm_key(d["dosen"])) or None

    # Highlights for lecturers
    dosen_memadai = [d for d in dosen if d.get("status_data") == "Memadai"]
    dosen_paling_aktif = dosen_by_activity[0] if dosen_by_activity else None
    dosen_isian_terbanyak = max(dosen, key=lambda x: x["n_isian"] or 0) if dosen else None
    dosen_skor_tertinggi = max(dosen_memadai, key=lambda x: x["rata_rata"] or 0) if dosen_memadai else None

    aspect_scores = [a["rata_rata"] for a in aspek if a["rata_rata"] is not None]
    mean_score = sum(aspect_scores) / len(aspect_scores) if aspect_scores else None
    mean_pct_45 = (
        sum(a["persen_nilai_4_5"] for a in aspek if a["persen_nilai_4_5"] is not None) / len(aspek)
        if aspek
        else None
    )
    n_responden = max((a["n_jawaban"] or 0 for a in aspek), default=0)
    aspek_tertinggi = min(aspek, key=lambda x: (x["peringkat_aspek"] if x["peringkat_aspek"] is not None else 999, -(x["rata_rata"] or 0))) if aspek else None
    aspek_terendah = max(aspek, key=lambda x: (x["peringkat_aspek"] if x["peringkat_aspek"] is not None else -1, -(x["rata_rata"] or 0))) if aspek else None

    dimensi_tertinggi = max(dimensi, key=lambda x: x["rata_rata"] or 0) if dimensi else None
    dimensi_terendah = min(dimensi, key=lambda x: x["rata_rata"] or 99) if dimensi else None

    total_tema_komentar = sum(t["jumlah_komentar"] or 0 for t in tema_keluhan)
    total_prioritas_tinggi = sum(t["prioritas_tinggi"] or 0 for t in tema_keluhan)
    total_keluhan = sum(t["komentar_keluhan"] or 0 for t in tema_keluhan)
    total_saran = sum(t["komentar_saran"] or 0 for t in tema_keluhan)

    payload = {
        "semester": sem_code,
        "semester_label": format_semester_label(sem_code),
        "available_semesters": list_semesters(),
        "summary": {
            "n_responden": n_responden,
            "jumlah_aspek": len(aspek),
            "jumlah_dimensi": len(dimensi),
            "rata_keseluruhan": round(mean_score, 4) if mean_score is not None else None,
            "predikat_keseluruhan": _predikat(mean_score),
            "rata_persen_4_5": round(mean_pct_45, 2) if mean_pct_45 is not None else None,
            "jumlah_komentar": (model_info or {}).get("jumlah_komentar") or sum(t["jumlah_komentar"] or 0 for t in topik),
            "jumlah_topik": (model_info or {}).get("k") or len(topik),
            "jumlah_tema_keluhan": len(tema_keluhan),
            "total_tema_komentar": total_tema_komentar,
            "total_keluhan": total_keluhan,
            "total_saran": total_saran,
            "total_prioritas_tinggi": total_prioritas_tinggi,
            "aspek_tertinggi": aspek_tertinggi,
            "aspek_terendah": aspek_terendah,
            "dimensi_tertinggi": dimensi_tertinggi,
            "dimensi_terendah": dimensi_terendah,
            "jumlah_dosen": len(dosen),
            "jumlah_dosen_memadai": len(dosen_memadai),
            "jumlah_mata_kuliah": len(mata_kuliah),
            "jumlah_kelas": len(kelas),
            "dosen_paling_aktif": {
                "dosen": dosen_paling_aktif["dosen"],
                "jumlah_mk": dosen_paling_aktif["jumlah_mk"],
                "n_isian": dosen_paling_aktif["n_isian"],
                "n_mahasiswa": dosen_paling_aktif["n_mahasiswa"],
                "rata_rata": dosen_paling_aktif["rata_rata"],
                "status_data": dosen_paling_aktif["status_data"],
            } if dosen_paling_aktif else None,
            "dosen_isian_terbanyak": {
                "dosen": dosen_isian_terbanyak["dosen"],
                "jumlah_mk": dosen_isian_terbanyak["jumlah_mk"],
                "n_isian": dosen_isian_terbanyak["n_isian"],
                "n_mahasiswa": dosen_isian_terbanyak["n_mahasiswa"],
                "rata_rata": dosen_isian_terbanyak["rata_rata"],
                "status_data": dosen_isian_terbanyak["status_data"],
            } if dosen_isian_terbanyak else None,
            "dosen_skor_tertinggi": {
                "dosen": dosen_skor_tertinggi["dosen"],
                "jumlah_mk": dosen_skor_tertinggi["jumlah_mk"],
                "n_isian": dosen_skor_tertinggi["n_isian"],
                "n_mahasiswa": dosen_skor_tertinggi["n_mahasiswa"],
                "rata_rata": dosen_skor_tertinggi["rata_rata"],
                "status_data": dosen_skor_tertinggi["status_data"],
            } if dosen_skor_tertinggi else None,
        },
        "model_info": model_info,
        "aspek": aspek,
        "dimensi": dimensi,
        "dosen": dosen,
        "kelas": kelas,
        "mata_kuliah": mata_kuliah,
        "pemetaan_summary": pemetaan_summary,
        "perkuliahan": perkuliahan,
        "topik": topik,
        "tema_keluhan": tema_keluhan,
        "sensitivitas_k": sensitivitas_k,
        "stabilitas_seed": stabilitas_seed,
        "files": file_status,
        "missing_files": missing,
        "xlsx_available": resolve_data_file(XLSX_FILE, sem_code).is_file(),
        "xlsx_filename": XLSX_FILE,
        "dosen_aspek_available": dosen_aspek_available,
        "dosen_aspek_filename": DOSEN_ASPEK_CSV,
    }
    payload["laporan_ai"] = build_laporan_ai(payload)
    return payload


def load_edom_data(semester: str | None = None) -> dict:
    """Load all Topik 5 EDOM CSV datasets for a given semester (with safe top-level copy of cached dict)."""
    sem_code = validate_semester_code(semester)
    return dict(_load_edom_data_cached(sem_code))


def _fmt_id(val, dec: int = 2) -> str:
    if val is None:
        return "—"
    return f"{float(val):.{dec}f}".replace(".", ",")


def build_laporan_ai(data: dict) -> dict:
    """Synthesize a deterministic executive summary and actionable report across all EDOM modules."""
    sum_d = data.get("summary") or {}
    aspek = data.get("aspek") or []
    dimensi = data.get("dimensi") or []
    dosen = data.get("dosen") or []
    mk_list = data.get("mata_kuliah") or []
    topik = data.get("topik") or []
    tema = data.get("tema_keluhan") or []
    model = data.get("model_info") or {}
    perk = data.get("perkuliahan") or {}
    perk_sum = perk.get("summary") or {}

    top_aspek = sum_d.get("aspek_tertinggi") or {}
    low_aspek = sum_d.get("aspek_terendah") or {}
    top_dim = sum_d.get("dimensi_tertinggi") or {}
    low_dim = sum_d.get("dimensi_terendah") or {}
    d_aktif = sum_d.get("dosen_paling_aktif") or {}
    d_skor = sum_d.get("dosen_skor_tertinggi") or {}
    perk_top_dosen = perk_sum.get("top_dosen") or {}

    # Top & bottom courses with Memadai status
    mk_memadai = [m for m in mk_list if m.get("status_data") == "Memadai"]
    mk_best = max(mk_memadai, key=lambda x: x.get("rata_rata") or 0) if mk_memadai else None
    mk_low = min(mk_memadai, key=lambda x: x.get("rata_rata") or 99) if mk_memadai else None

    top_topik = topik[0] if topik else {}
    low_score_topik = min(topik, key=lambda x: x.get("rata_skor_isian") or 99) if topik else {}
    high_themes = [t for t in tema if (t.get("prioritas_tinggi") or 0) > 0]

    sem_label = data.get("semester_label") or data.get("semester") or "2025.2"
    # Build executive summary text
    exec_lines = [
        f"Evaluasi Dosen oleh Mahasiswa (EDOM) Program Studi Teknik Informatika pada periode {sem_label} menghimpun {sum_d.get('n_responden', 0)} jawaban kuantitatif pada {sum_d.get('jumlah_aspek', 0)} aspek penilaian dan {sum_d.get('jumlah_komentar', 0)} komentar terbuka.",
        f"Secara keseluruhan, kinerja pembelajaran memperoleh skor rata-rata {_fmt_id(sum_d.get('rata_keseluruhan'))} / 5,00 dengan predikat {sum_d.get('predikat_keseluruhan', '—')}, di mana {_fmt_id(sum_d.get('rata_persen_4_5'), 1)}% responden memberikan penilaian pada rentang baik hingga sangat baik (skor 4–5).",
    ]
    if perk.get("available"):
        exec_lines.append(
            f"Dari sisi realisasi perkuliahan ({perk.get('semester') or sem_label}), tercatat {perk_sum.get('total_pertemuan', 0)} pertemuan tatap muka ({perk_sum.get('total_offline', 0)} Offline / {_fmt_id(perk_sum.get('persen_offline'), 1)}% dan {perk_sum.get('total_online', 0)} Online / {_fmt_id(perk_sum.get('persen_online'), 1)}%) pada {perk_sum.get('total_kelas', 0)} kelas ({perk_sum.get('total_mk', 0)} mata kuliah), dengan capaian UTS {_fmt_id(perk_sum.get('persen_uts'), 1)}% dan UAS {_fmt_id(perk_sum.get('persen_uas'), 1)}%."
        )

    sections = []

    # 1. Kuantitatif Aspek & Dimensi
    kuantitatif_bullets = []
    if top_dim:
        kuantitatif_bullets.append(
            f"Dimensi tertinggi: {top_dim.get('dimensi')} ({top_dim.get('butir')}) dengan skor {_fmt_id(top_dim.get('rata_rata'))} ({top_dim.get('predikat')})."
        )
    if low_dim:
        kuantitatif_bullets.append(
            f"Dimensi terendah (relatif): {low_dim.get('dimensi')} ({low_dim.get('butir')}) dengan skor {_fmt_id(low_dim.get('rata_rata'))} ({low_dim.get('predikat')})."
        )
    if top_aspek:
        kuantitatif_bullets.append(
            f"Aspek paling unggul: {top_aspek.get('pertanyaan')} ({top_aspek.get('teks_pertanyaan')}) — skor {_fmt_id(top_aspek.get('rata_rata'))}, {_fmt_id(top_aspek.get('persen_nilai_5'), 1)}% bernilai 5."
        )
    if low_aspek:
        kuantitatif_bullets.append(
            f"Aspek perlu penguatan utama: {low_aspek.get('pertanyaan')} ({low_aspek.get('teks_pertanyaan')}) — skor {_fmt_id(low_aspek.get('rata_rata'))} dengan porsi nilai 1–3 sebesar {_fmt_id(low_aspek.get('persen_nilai_1_3'), 1)}%."
        )
    sections.append({
        "id": "kuantitatif",
        "title": "1. Evaluasi Kuantitatif (Dimensi & Aspek Q1–Q15)",
        "badge": f"Skor {_fmt_id(sum_d.get('rata_keseluruhan'))} / 5",
        "bullets": kuantitatif_bullets,
    })

    # 2. Keaktifan & Kinerja Dosen
    dosen_bullets = [
        f"Total {sum_d.get('jumlah_dosen', 0)} baris dosen terevaluasi di EDOM: {sum_d.get('jumlah_dosen_memadai', 0)} berstatus Memadai (n≥5) dan {sum_d.get('jumlah_dosen', 0) - sum_d.get('jumlah_dosen_memadai', 0)} berstatus Indikatif (n<5)."
    ]
    if d_aktif:
        dosen_bullets.append(
            f"Dosen paling aktif di EDOM (cakupan MK): {d_aktif.get('dosen')} mengampu {d_aktif.get('jumlah_mk')} mata kuliah dengan {d_aktif.get('n_isian')} isian dari {d_aktif.get('n_mahasiswa')} mahasiswa (skor {_fmt_id(d_aktif.get('rata_rata'))})."
        )
    if perk_top_dosen:
        dosen_bullets.append(
            f"Dosen dengan rata-rata tatap muka per kelas tertinggi: {perk_top_dosen.get('dosen')} mencatat rata-rata {_fmt_id(perk_top_dosen.get('rata_pertemuan_per_kelas'), 1)} pertemuan/kelas ({perk_top_dosen.get('total_pertemuan')} pertemuan pada {perk_top_dosen.get('jumlah_kelas')} kelas)."
        )
    if d_skor:
        dosen_bullets.append(
            f"Skor EDOM tertinggi (kategori Memadai n≥5): {d_skor.get('dosen')} dengan rata-rata {_fmt_id(d_skor.get('rata_rata'))} dari {d_skor.get('n_isian')} isian ({d_skor.get('jumlah_mk')} MK)."
        )
    if mk_best and mk_low:
        dosen_bullets.append(
            f"Mata kuliah Memadai tertinggi: {mk_best.get('mata_kuliah')} ({_fmt_id(mk_best.get('rata_rata'))}, n={mk_best.get('n_isian')}); terendah relatif: {mk_low.get('mata_kuliah')} ({_fmt_id(mk_low.get('rata_rata'))}, n={mk_low.get('n_isian')})."
        )
    sections.append({
        "id": "dosen",
        "title": "2. Keaktifan Mengajar, Dosen & Mata Kuliah",
        "badge": f"{sum_d.get('jumlah_dosen', 0)} Dosen · {sum_d.get('jumlah_mata_kuliah', 0)} MK",
        "bullets": dosen_bullets,
    })

    # 3. Perkuliahan & Ujian
    if perk.get("available"):
        metode_str = ", ".join(
            f"{m.get('metode')} ({m.get('jumlah')} kelas)"
            for m in (perk.get("metode") or [])
            if m.get("metode") != "Belum Diisi"
        )
        perk_bullets = [
            f"Tercatat {perk_sum.get('total_pertemuan', 0)} pertemuan pada {perk_sum.get('total_kelas', 0)} kelas dari {perk_sum.get('total_mk', 0)} mata kuliah: {perk_sum.get('total_offline', 0)} Offline ({_fmt_id(perk_sum.get('persen_offline'), 1)}%) dan {perk_sum.get('total_online', 0)} Online ({_fmt_id(perk_sum.get('persen_online'), 1)}%).",
            f"Status ujian: {perk_sum.get('sudah_uts', 0)}/{perk_sum.get('total_kelas', 0)} kelas sudah UTS ({_fmt_id(perk_sum.get('persen_uts'), 1)}%) dan {perk_sum.get('sudah_uas', 0)}/{perk_sum.get('total_kelas', 0)} kelas sudah UAS ({_fmt_id(perk_sum.get('persen_uas'), 1)}%).",
            f"Metode ujian terisi: {metode_str or '—'}.",
            f"Temuan kelengkapan data: {perk_sum.get('kelas_tanpa_pertemuan', 0)} kelas belum memiliki catatan pertemuan (>0) dan {perk_sum.get('kelas_tanpa_metode', 0)} kelas belum terisi metode ujiannya.",
        ]
        sections.append({
            "id": "perkuliahan",
            "title": "3. Pelaksanaan Perkuliahan, UTS & UAS",
            "badge": f"{perk_sum.get('total_pertemuan', 0)} Pertemuan",
            "bullets": perk_bullets,
        })

    # 4. Topik Komentar & Saran/Keluhan
    kualitatif_bullets = []
    if top_topik:
        kualitatif_bullets.append(
            f"Klaster komentar terbesar: '{top_topik.get('nama_topik')}' ({top_topik.get('jumlah_komentar')} komentar / {_fmt_id(top_topik.get('persen'), 1)}%, rata skor isian {_fmt_id(top_topik.get('rata_skor_isian'))})."
        )
    if low_score_topik:
        kualitatif_bullets.append(
            f"Klaster dengan porsi skor di bawah Sangat Baik terbesar: '{low_score_topik.get('nama_topik')}' ({_fmt_id(low_score_topik.get('persen_skor_di_bawah_sangat_baik'), 1)}% di bawah Sangat Baik, rata skor {_fmt_id(low_score_topik.get('rata_skor_isian'))})."
        )
    kualitatif_bullets.append(
        f"Dari {sum_d.get('jumlah_tema_keluhan', 0)} tema saran & keluhan ({sum_d.get('total_tema_komentar', 0)} komentar terklasifikasi), terdapat {sum_d.get('total_keluhan', 0)} muatan keluhan, {sum_d.get('total_saran', 0)} muatan saran, dan {sum_d.get('total_prioritas_tinggi', 0)} komentar berprioritas tinggi."
    )
    if high_themes:
        kualitatif_bullets.append(
            "Tema dengan prioritas tinggi: " + "; ".join(
                f"{t.get('tema')} ({t.get('prioritas_tinggi')} prioritas tinggi, rata skor {_fmt_id(t.get('rata_skor_isian'))})"
                for t in high_themes
            ) + "."
        )
    sections.append({
        "id": "kualitatif",
        "title": "4. Topik Komentar & Tema Saran/Keluhan",
        "badge": f"{sum_d.get('jumlah_komentar', 0)} Komentar · {sum_d.get('total_prioritas_tinggi', 0)} Prioritas Tinggi",
        "bullets": kualitatif_bullets,
    })

    # Rekomendasi Tindak Lanjut
    recommendations = []
    if low_aspek:
        recommendations.append({
            "prioritas": "Tinggi",
            "bidang": "Sumber Belajar & Referensi (Q6)",
            "aksi": f"Dorong penyampaian buku teks, jurnal, dan tautan referensi pada awal perkuliahan dan RPS, karena {low_aspek.get('pertanyaan')} memiliki nilai 1–3 tertinggi ({_fmt_id(low_aspek.get('persen_nilai_1_3'), 1)}%).",
        })
    if high_themes:
        recommendations.append({
            "prioritas": "Tinggi",
            "bidang": "Ketepatan Jadwal & Metode Penyampaian",
            "aksi": "Evaluasi keteraturan jadwal, kehadiran, dan kejelasan penyampaian pada kelas yang muncul di tema keluhan prioritas tinggi ('Jadwal, kehadiran, dan mode kuliah' & 'Metode dan penyampaian materi').",
        })
    if perk.get("available") and (perk_sum.get("kelas_tanpa_pertemuan", 0) > 0 or perk_sum.get("kelas_tanpa_metode", 0) > 0):
        recommendations.append({
            "prioritas": "Sedang",
            "bidang": "Kelengkapan Administrasi Perkuliahan",
            "aksi": f"Lengkapi pencatatan pertemuan pada {perk_sum.get('kelas_tanpa_pertemuan', 0)} kelas yang masih kosong serta pengisian metode ujian pada {perk_sum.get('kelas_tanpa_metode', 0)} kelas menjelang akhir semester.",
        })
    recommendations.append({
        "prioritas": "Sedang",
        "bidang": "Partisipasi Responden EDOM",
        "aksi": f"Tingkatkan jumlah pengisian pada {sum_d.get('jumlah_dosen', 0) - sum_d.get('jumlah_dosen_memadai', 0)} dosen berstatus Indikatif (n<5) agar hasil evaluasi seluruh pengampu representatif secara statistik.",
    })

    # Build clean Markdown text for copy / export
    md_lines = [
        f"# Laporan Rekapitulasi Evaluasi Dosen oleh Mahasiswa (EDOM) — {sem_label}",
        "",
        "## Ringkasan Eksekutif",
        *exec_lines,
        "",
    ]
    for sec in sections:
        md_lines.append(f"## {sec['title']} ({sec['badge']})")
        for b in sec["bullets"]:
            md_lines.append(f"- {b}")
        md_lines.append("")
    md_lines.append("## Rekomendasi Tindak Lanjut")
    for rec in recommendations:
        md_lines.append(f"- **[{rec['prioritas']}] {rec['bidang']}:** {rec['aksi']}")

    return {
        "executive_summary": exec_lines,
        "sections": sections,
        "recommendations": recommendations,
        "markdown": "\n".join(md_lines),
    }
