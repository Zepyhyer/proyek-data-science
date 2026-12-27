"""Perbarui teaching_busy di data/tugas_akhir/data.json dari PDF Jadwal Mata Kuliah TI T.A. 2026/2027 Ganjil.

Hanya memuat dosen yang terdaftar pada Profil & Beban Dosen (18 dosen kandidat TI/Nonbase),
agar jadwal mengajar dan dropdown pada halaman Kuota & Beban Dosen konsisten dan bebas dosen luar.
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.modules.tugas_akhir.milp_jumat import run_friday_milp_benchmark

DATA_JSON = ROOT / "data" / "tugas_akhir" / "data.json"
MILP_JSON = ROOT / "data" / "tugas_akhir" / "jadwal_jumat_milp.json"

HARI_ORDER = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"]

# Seluruh kelas pada PDF "JADWAL MATA KULIAH JURUSAN TEKNIK INFORMATIKA T.A. 2026/2027 GANJIL"
# yang diampu oleh 18 dosen pada Profil & Beban Dosen.
# Format: (no_baris_pdf, hari, slot_jam_standar, mata_kuliah_kelas, [kunci_dosen_profile])
JADWAL_TI_2026_2027_GANJIL = [
    # --- SENIN ---
    (2, "Senin", "07:30 - 10:00", "Algoritma dan Pemrograman (Kls B)", ["bambang pramono", "sutardi"]),
    (3, "Senin", "07:30 - 10:00", "Pemrograman Berorientasi Objek (Kls B)", ["bambang pramono", "jumadil nangi"]),
    (4, "Senin", "07:30 - 10:00", "Pemrograman Web (Kls A)", ["bambang pramono", "adha mashur sajiah"]),
    (5, "Senin", "07:30 - 10:00", "Big Data (Kls GJ)", ["adha mashur sajiah", "subardin"]),
    (7, "Senin", "10:00 - 12:30", "Teknologi Informasi (Kls B)", ["l m fid aksara", "rizal adi saputra"]),
    (9, "Senin", "10:00 - 12:30", "Multimedia (Kls GJ)", ["muh yamin", "la ode muhammad bahtiar aksara"]),
    (10, "Senin", "10:00 - 11:40", "Fisika (Kls A)", ["isnawaty"]),
    (11, "Senin", "10:00 - 12:30", "Interaksi Manusia dan Komputer (Kls D)", ["isnawaty"]),
    (12, "Senin", "10:00 - 12:30", "Analisis dan Desain Perangkat Lunak (Kls A)", ["statiswaty", "jumadil nangi"]),
    (13, "Senin", "13:00 - 15:30", "Sistem Pakar - Peminatan KCV (Kls GJ/GP)", ["adha mashur sajiah"]),
    (14, "Senin", "13:00 - 15:30", "Pemrograman Jaringan - Peminatan KBJ (Kls GJ/GP)", ["muh yamin", "asa hari wibowo"]),
    (15, "Senin", "13:00 - 15:30", "Sistem Penunjang Keputusan - Peminatan RPL (Kls GJ/GP)", ["statiswaty"]),
    (16, "Senin", "13:00 - 15:30", "Jaringan Komputer (Kls B)", ["l m fid aksara", "la ode muhammad bahtiar aksara"]),
    (17, "Senin", "13:00 - 15:30", "Matematika Diskrit (Kls A)", ["la surimi"]),
    (18, "Senin", "13:00 - 15:30", "Kecerdasan Buatan (Kls D)", ["rizal adi saputra", "ilham julian efendi"]),
    (19, "Senin", "15:30 - 17:30", "Visualisasi Data - Pilihan 3 (Kls GJ/GP)", ["la ode muhammad golok jaya"]),
    (20, "Senin", "15:30 - 18:00", "Kriptografi - Pilihan 3 (Kls 24)", ["sutardi", "muhammad irwan syahib"]),
    (65, "Senin", "15:30 - 18:00", "Manajemen Proyek Teknologi Informasi (Kls GP)", ["isnawaty", "ryan rinaldi hadistio", "muh yamin"]),

    # --- SELASA ---
    (21, "Selasa", "07:30 - 10:00", "Analisis dan Desain Perangkat Lunak (Kls B)", ["statiswaty", "jumadil nangi"]),
    (22, "Selasa", "07:30 - 10:00", "Kecerdasan Buatan (Kls A)", ["rizal adi saputra", "muh yamin"]),
    (23, "Selasa", "07:30 - 09:10", "Kewirausahaan (Kls GP)", ["isnawaty", "muhammad irwan syahib"]),
    (25, "Selasa", "07:30 - 09:10", "Fisika (Kls C)", ["isnawaty"]),
    (28, "Selasa", "10:00 - 12:30", "Teknologi Informasi (Kls A)", ["l m fid aksara", "rizal adi saputra"]),
    (29, "Selasa", "10:00 - 12:30", "Interaksi Manusia dan Komputer (Kls B)", ["isnawaty", "asa hari wibowo"]),
    (30, "Selasa", "10:00 - 12:30", "Multimedia (Kls GP)", ["muh yamin", "la ode muhammad bahtiar aksara"]),
    (32, "Selasa", "10:00 - 12:30", "Algoritma dan Pemrograman (Kls C)", ["la ode muhammad golok jaya", "bambang pramono"]),
    (33, "Selasa", "13:00 - 15:30", "Matematika Diskrit (Kls B)", ["la surimi"]),
    (34, "Selasa", "13:00 - 15:30", "Pemrograman Web (Kls C)", ["bambang pramono", "adha mashur sajiah"]),
    (35, "Selasa", "13:00 - 15:30", "Interaksi Manusia dan Komputer (Kls A)", ["isnawaty"]),
    (37, "Selasa", "13:00 - 15:30", "Pengolahan Citra Digital - Peminatan KCV (Kls GJ/GP)", ["la ode muhammad golok jaya", "rizal adi saputra"]),
    (38, "Selasa", "13:00 - 15:30", "Jaringan Nirkabel - Peminatan KBJ (Kls GJ/GP)", ["l m fid aksara", "ryan rinaldi hadistio"]),
    (39, "Selasa", "15:30 - 18:00", "Tugas Akhir (Kls GJ/GP)", ["rizal adi saputra", "isnawaty"]),

    # --- RABU ---
    (41, "Rabu", "07:30 - 09:10", "Kewirausahaan (Kls GJ)", ["isnawaty", "muhammad irwan syahib"]),
    (43, "Rabu", "07:30 - 10:00", "Kecerdasan Buatan (Kls B)", ["rizal adi saputra", "ilham julian efendi"]),
    (45, "Rabu", "07:30 - 10:00", "Pemrograman Berorientasi Objek (Kls A)", ["bambang pramono", "jumadil nangi"]),
    (47, "Rabu", "07:30 - 10:00", "Kriptografi - Pilihan 3 (Kls GJ/GP)", ["sutardi", "muhammad irwan syahib"]),
    (48, "Rabu", "10:00 - 12:30", "Komputer Visi - Peminatan KCV (Kls GJ/GP)", ["rizal adi saputra", "adha mashur sajiah"]),
    (49, "Rabu", "10:00 - 12:30", "Jaringan Komputer (Kls C)", ["l m fid aksara", "la ode muhammad bahtiar aksara"]),
    (50, "Rabu", "10:00 - 11:40", "Fisika (Kls B)", ["isnawaty"]),
    (52, "Rabu", "10:00 - 12:30", "Pemrograman Perangkat Mobile - Peminatan RPL (Kls GJ/GP)", ["jumadil nangi", "muhammad irwan syahib"]),
    (54, "Rabu", "13:00 - 15:30", "Jaringan Komputer (Kls D)", ["l m fid aksara", "la ode muhammad bahtiar aksara"]),
    (55, "Rabu", "13:00 - 15:30", "Kecerdasan Buatan (Kls C)", ["rizal adi saputra", "ilham julian efendi"]),
    (56, "Rabu", "13:00 - 15:30", "Data Science - Peminatan KCV (Kls GJ/GP)", ["rizal adi saputra", "ilham julian efendi"]),
    (57, "Rabu", "13:00 - 15:30", "Desain dan Manajemen Jaringan - Peminatan KBJ (Kls GJ/GP)", ["l m fid aksara", "muhammad irwan syahib"]),
    (58, "Rabu", "13:00 - 15:30", "Pemrograman Web (Kls B)", ["bambang pramono", "adha mashur sajiah"]),
    (59, "Rabu", "13:00 - 15:30", "Rekayasa Perangkat Lunak Berbasis Objek - Pilihan 3 (Kls GJ/GP)", ["jumadil nangi", "muh yamin"]),
    (61, "Rabu", "15:30 - 18:00", "Pemrograman Berorientasi Objek (Kls C)", ["bambang pramono", "asa hari wibowo"]),
    (62, "Rabu", "15:30 - 18:00", "Teknologi AR/VR - Pilihan 2 (Kls GJ/GP)", ["asa hari wibowo", "ryan rinaldi hadistio"]),
    (63, "Rabu", "15:30 - 18:00", "Pengembangan Game - Pilihan 2 (Kls GJ/GP)", ["jumadil nangi", "asa hari wibowo"]),
    (64, "Rabu", "15:30 - 18:00", "Logika Fuzzy - Pilihan 2 (Kls GJ/GP)", ["adha mashur sajiah"]),

    # --- KAMIS ---
    (66, "Kamis", "07:30 - 10:00", "Teknologi Informasi (Kls C)", ["rizal adi saputra", "muh yamin"]),
    (67, "Kamis", "07:30 - 10:00", "Algoritma dan Pemrograman (Kls A)", ["bambang pramono", "sutardi"]),
    (69, "Kamis", "07:30 - 10:00", "Analisis dan Desain Perangkat Lunak (Kls C)", ["statiswaty", "sutardi"]),
    (70, "Kamis", "07:30 - 10:00", "Matematika Diskrit (Kls D)", ["la surimi"]),
    (71, "Kamis", "07:30 - 10:00", "Manajemen Proyek Teknologi Informasi (Kls GJ)", ["isnawaty", "statiswaty"]),
    (73, "Kamis", "10:00 - 12:30", "Interaksi Manusia dan Komputer (Kls Pancas)", ["isnawaty", "asa hari wibowo"]),
    (74, "Kamis", "10:00 - 12:30", "Pemrograman Web (Kls D)", ["bambang pramono", "adha mashur sajiah"]),
    (75, "Kamis", "10:00 - 12:30", "Statistika (Kls GJ)", ["natalis ransi"]),
    (77, "Kamis", "10:00 - 12:30", "Big Data (Kls GP)", ["adha mashur sajiah", "subardin"]),
    (79, "Kamis", "13:00 - 15:30", "Matematika Diskrit (Kls C)", ["la surimi"]),
    (80, "Kamis", "13:00 - 15:30", "Pemrograman Berorientasi Objek (Kls D)", ["asa hari wibowo", "jumadil nangi"]),
    (81, "Kamis", "13:00 - 15:30", "Jaringan Komputer (Kls A)", ["l m fid aksara", "la ode muhammad bahtiar aksara"]),
    (82, "Kamis", "13:00 - 15:30", "Arsitektur Perangkat Lunak - Peminatan RPL (Kls GJ/GP)", ["statiswaty", "la ode muhammad bahtiar aksara"]),
    (83, "Kamis", "13:00 - 15:30", "Internet of Things - Peminatan KBJ (Kls GJ/GP)", ["isnawaty"]),
    (84, "Kamis", "15:30 - 17:00", "Wawasan Kemaritiman (Kls GJ)", ["la ode muhammad golok jaya", "sutardi"]),
    (85, "Kamis", "15:30 - 18:00", "Analisis dan Desain Perangkat Lunak (Kls D)", ["statiswaty", "sutardi"]),
]


def main():
    data = json.loads(DATA_JSON.read_text(encoding="utf-8"))
    profile_keys = [p["key"] for p in sorted(data["profiles"], key=lambda x: x["Dosen"].casefold())]
    profile_set = set(profile_keys)
    name_by_key = {p["key"]: p["Dosen"] for p in data["profiles"]}

    raw_busy = {k: defaultdict(lambda: defaultdict(list)) for k in profile_keys}
    for row_no, hari, jam, mk, lecturers in JADWAL_TI_2026_2027_GANJIL:
        if hari not in HARI_ORDER:
            raise ValueError(f"Hari tidak valid pada baris {row_no}: {hari}")
        for dk in lecturers:
            if dk not in profile_set:
                raise ValueError(f"Dosen bukan bagian dari Profil & Beban Dosen pada baris {row_no}: {dk}")
            if mk not in raw_busy[dk][hari][jam]:
                raw_busy[dk][hari][jam].append(mk)

    teaching_busy = {}
    total_slots = 0
    for dk in profile_keys:
        days_out = {}
        for hari in HARI_ORDER:
            if hari in raw_busy[dk]:
                slots_out = {}
                for jam in sorted(raw_busy[dk][hari].keys()):
                    slots_out[jam] = " · ".join(raw_busy[dk][hari][jam])
                    total_slots += 1
                if slots_out:
                    days_out[hari] = slots_out
        teaching_busy[dk] = days_out

    data["teaching_busy"] = teaching_busy

    # Sinkronkan jumlah MK unik per dosen di profiles agar selaras dengan jadwal mengajar terbaru
    for p in data["profiles"]:
        dmap = teaching_busy.get(p["key"]) or {}
        uniq_mk = {
            part.split(" (Kls ")[0].strip().casefold()
            for slots in dmap.values()
            for raw_mk in slots.values()
            for part in raw_mk.split(" · ")
            if part.strip()
        }
        if uniq_mk:
            p["MK"] = str(len(uniq_mk))

    # Sinkronkan ulang benchmark MILP Jumat dengan teaching_busy terbaru
    milp_result = run_friday_milp_benchmark(data, start_friday="2027-01-08", n_fridays=15, time_limit=15.0)
    data["schedule"] = milp_result["schedule"]
    data["benchmark"] = milp_result["benchmark"]

    DATA_JSON.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    MILP_JSON.write_text(json.dumps(milp_result, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"UPDATED teaching_busy: {len(teaching_busy)} dosen (100% sesuai Profil & Beban Dosen), {total_slots} slot hari-jam")
    for dk in profile_keys:
        dmap = teaching_busy[dk]
        cnt = sum(len(v) for v in dmap.values())
        days_str = ", ".join(f"{h}:{len(v)}" for h, v in dmap.items())
        print(f"  {name_by_key[dk]:32s} | {cnt:2d} slot ({days_str})")
    print("MILP Jumat:", milp_result["metode_terpilih"], "| valid:", milp_result["audit"]["valid"], "| hari:", milp_result["audit"]["jumlah_hari_terpakai"])


if __name__ == "__main__":
    main()
