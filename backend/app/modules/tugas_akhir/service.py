"""Logika data Topik 1: pembatasan data per role, pengajuan judul TA otomatis, dan mesin rekomendasi."""
import json
import time
from functools import lru_cache

from backend.app.core.config import ROOT  # noqa: F401
from backend.app.core.database import connect
from .engine import Engine, norm
from .jadwal_service import JadwalMixin
from .monitoring_service import MonitoringMixin
from .pengajuan_service import PengajuanMixin
from .store_helpers import (  # noqa: F401
    ALUR,
    BATAS_HARI,
    CATATAN,
    DATA_DIR,
    HARI_PY,
    JENIS_UJIAN,
    LIMITS,
    MAX_SESI_PER_JAM,
    SLOT_UJIAN,
    UNIFORM_CAPACITY,
    DataMissing,
    ensure_pengajuan_table,
    norm_nim,
    now_iso,
    ranges_overlap,
    tokens,
    upload_dir,
)


class Store(PengajuanMixin, MonitoringMixin, JadwalMixin):
    def __init__(self):
        data_file, index_file = DATA_DIR / "data.json", DATA_DIR / "index.bin"
        if not data_file.is_file() or not index_file.is_file():
            raise DataMissing(
                "Data Tugas Akhir belum tersedia. Salin data.json dan index.bin ke folder data/tugas_akhir/."
            )
        self.d = json.loads(data_file.read_text(encoding="utf-8"))
        for p in self.d.get("profiles", []):
            p["Status"] = "Homebase TI" if p.get("Homebase") else "Nonbase"
        for s in self.d.get("summary", []):
            if str(s.get("Status") or "").strip() != "Homebase TI":
                s["Status"] = "Nonbase"
        self.engine = Engine(index_file)
        for p in self.d.get("profiles", []):
            if p.get("key") and p.get("Dosen"):
                self.engine.m["names"][p["key"]] = p["Dosen"]
        self.keys = set(self.engine.keys)
        for row in self.d["schedule"]:
            self.keys.update(row.get("Pembimbing_Keys", []))
            self.keys.update(row.get("Penguji_Keys", []))
        for row in self.d["exam_candidates"]:
            self.keys.update(row.get("p_keys", []))
            self.keys.update(row.get("u_keys", []))
        self.profile_by_key = {p["key"]: p for p in self.d["profiles"]}
        self.summary_by_name = {norm(s["Dosen"]): s for s in self.d["summary"]}
        self.monitor_by_nim = {norm_nim(r["nim"]): r for r in self.d["monitor"]}
        self.friday_schedule = []
        self.friday_benchmark = []
        self.friday_meta = {}
        self._load_friday_milp()

    # ---------------------------------------------------------------- identitas
    def dosen_key(self, ref):
        """Cari kunci dosen (mis. 'isnawaty') dari nama akun, abaikan gelar."""
        t = tokens(ref)
        found = [k for k in self.keys if set(k.split()) <= t]
        return max(found, key=lambda k: len(k.split())) if found else None

    def extract_keys(self, text):
        """Ekstrak semua kunci dosen unik dari teks daftar dosen dipisah '/'."""
        out = []
        for part in (text or "").split("/"):
            k = self.dosen_key(part)
            if k and k not in out:
                out.append(k)
        return out

    def is_person(self, text, key, ref_tokens):
        """Apakah teks (mungkin berisi beberapa nama dipisah '/') memuat dosen tersebut."""
        for part in (text or "").split("/"):
            t = tokens(part)
            if not t:
                continue
            if key and set(key.split()) <= t:
                return True
            if not key and t <= ref_tokens:
                return True
        return False

    def monitor_roles(self, row, key, ref_tokens):
        roles = []
        if self.is_person(row.get("P1"), key, ref_tokens):
            roles.append("P1")
        if self.is_person(row.get("P2"), key, ref_tokens):
            roles.append("P2")
        u_parts = [x.strip() for x in str(row.get("penguji") or "").split("/") if x.strip()]
        if u_parts and self.is_person(u_parts[0], key, ref_tokens):
            roles.append("Ketua Penguji")
        elif any(self.is_person(nm, key, ref_tokens) for nm in u_parts[1:]):
            roles.append("Anggota Penguji")
        elif self.is_person(row.get("penguji"), key, ref_tokens):
            roles.append("Penguji")
        return roles

    def _student_meta(self, nim):
        with connect() as c:
            r = c.execute("SELECT nim, advisor, cohort, data FROM students WHERE nim=?", (nim,)).fetchone()
            if r:
                d = json.loads(r["data"])
                return r["nim"], d.get("nama_mahasiswa") or nim, str(r["cohort"] or ""), str(r["advisor"] or "")
        mon = self.monitor_by_nim.get(norm_nim(nim))
        if mon:
            return mon["nim"], mon["nama"], str(mon.get("angkatan") or ""), str(mon.get("pa") or "")
        return nim, nim, "", ""

    def _parse_json_list(self, raw):
        if isinstance(raw, list):
            return [str(x).strip() for x in raw if str(x).strip()]
        raw = str(raw or "").strip()
        if not raw:
            return []
        try:
            arr = json.loads(raw) if raw.startswith("[") else [x.strip() for x in raw.split("|") if x.strip()]
            return [str(x).strip() for x in arr if str(x).strip()]
        except Exception:
            return []

    def _pretty_doc(self, key):
        if key in self.profile_by_key:
            return self.profile_by_key[key]["Dosen"]
        return " ".join(w.capitalize() for w in str(key).split())

    # -------------------------------------------------------------- rekomendasi
    def options(self):
        e = self.engine
        live = self.live_profiles()
        return dict(
            kbk=sorted(set(e.groups)),
            dosen=[
                dict(
                    key=p["key"],
                    Dosen=p["Dosen"],
                    KBK=p["KBK"],
                    Status=p["Status"],
                    Homebase=p["Homebase"],
                    P1=p["P1"],
                    P2=p["P2"],
                    Total_Pembimbing=p["Total_Pembimbing"],
                    Ketua_Penguji=p["Ketua_Penguji"],
                    Anggota_Penguji_1=p["Anggota_Penguji_1"],
                    Anggota_Penguji_2=p["Anggota_Penguji_2"],
                    Anggota_Penguji=p["Anggota_Penguji"],
                    Penguji=p["Penguji"],
                    Lulus=p["Lulus"],
                    Lulus_P1=p["Lulus_P1"],
                    Lulus_P2=p["Lulus_P2"],
                    Kapasitas_Pembimbing=p["Kapasitas_Pembimbing"],
                    Kapasitas_P1=p["Kapasitas_P1"],
                    Kapasitas_P2=p["Kapasitas_P2"],
                    Kapasitas_Ketua_Penguji=p["Kapasitas_Ketua_Penguji"],
                    Kapasitas_Anggota_Penguji=p["Kapasitas_Anggota_Penguji"],
                    Kapasitas_Penguji=p["Kapasitas_Penguji"],
                    sisa_pembimbing=p["sisa_pembimbing"],
                    sisa_p1=p["sisa_p1"],
                    sisa_p2=p["sisa_p2"],
                    sisa_ketua_penguji=p["sisa_ketua_penguji"],
                    sisa_anggota_penguji=p["sisa_anggota_penguji"],
                    sisa_penguji=p["sisa_penguji"],
                    over_pembimbing=p["over_pembimbing"],
                    over_p1=p["over_p1"],
                    over_p2=p["over_p2"],
                    over_ketua_penguji=p["over_ketua_penguji"],
                    over_anggota_penguji=p["over_anggota_penguji"],
                    bisa_ketua_penguji=p["bisa_ketua_penguji"],
                    over_penguji=p["over_penguji"],
                    is_over=p["is_over"],
                )
                for p in live
            ],
            capacity=dict(UNIFORM_CAPACITY),
        )

    def recommend(self, params, role):
        if role != "admin":
            raise PermissionError("Rekomendasi dan penetapan dosen hanya dapat diakses oleh Admin.")
        if set(params) - set(LIMITS) - {"filter_quota", "top_k", "balance", "prioritize_homebase"}:
            raise ValueError("Parameter tidak dikenal.")
        for key, length in LIMITS.items():
            if key in params:
                if not isinstance(params[key], str) or len(params[key]) > length:
                    raise ValueError(f"Periksa {key}. Maksimum {length} karakter.")
                params[key] = params[key].strip()
        params.setdefault("title", "")
        start = time.perf_counter()
        result = self.engine.recommend(
            **params,
            loads_override=self.live_loads(),
            caps_override=UNIFORM_CAPACITY,
        )
        result["elapsed_ms"] = round((time.perf_counter() - start) * 1000, 2)
        result["method"] = "TF-IDF + BM25 + RRF"
        return result


@lru_cache(maxsize=1)
def store():
    return Store()
