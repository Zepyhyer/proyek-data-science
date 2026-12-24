"""Model optimasi MILP (SciPy HiGHS) penjadwalan ujian khusus hari Jumat.

Mengikuti formulasi matematis MILP dari notebook revisi Topik 1 (Cell 30-31),
disesuaikan dengan aturan prodi terbaru:
- Khusus hari Jumat (tidak di hari lain)
- 3 sesi resmi: Pagi (08:00 - 10:00), Siang (13:00 - 15:00), Sore (15:30 - 17:30)
- 4 ruangan paralel (Ruang Jurusan, LAB CSAI, LAB KBJ, LAB RPL)
- Bebas bentrok jadwal mengajar Jumat (pengecekan irisan rentang waktu)
- Batas keras: setiap dosen (Pembimbing maupun Penguji) maks. 2 mahasiswa di jam yang sama
"""
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
import json
import sys
import time

SLOT_JUMAT = [
    {"label": "Pagi", "jam": "08:00 - 10:00"},
    {"label": "Siang", "jam": "13:00 - 15:00"},
    {"label": "Sore", "jam": "15:30 - 17:30"},
]


def _to_min(hm):
    h, m = str(hm).strip().split(":")
    return int(h) * 60 + int(m)


def ranges_overlap(jam_a, jam_b):
    try:
        a1, a2 = (_to_min(x) for x in str(jam_a).split("-"))
        b1, b2 = (_to_min(x) for x in str(jam_b).split("-"))
        return a1 < b2 and b1 < a2
    except Exception:
        return str(jam_a).strip() == str(jam_b).strip()


def friday_dates(start_iso="2027-01-08", count=15):
    d0 = date.fromisoformat(start_iso)
    # Geser ke Jumat terdekat bila bukan Jumat
    offset = (4 - d0.weekday()) % 7
    d0 = d0 + timedelta(days=offset)
    return [(d0 + timedelta(weeks=w)).isoformat() for w in range(count)]


def teach_conflict_jumat(teaching_busy, dk, jam):
    for tjam, mk in (teaching_busy.get(dk) or {}).get("Jumat", {}).items():
        if ranges_overlap(tjam, jam):
            return tjam, mk
    return None


def pretty_doc(doc_names, key):
    return doc_names.get(key) or " ".join(w.capitalize() for w in str(key).split())


def audit_schedule(rows, teaching_busy, rooms, maks_beban_slot=2):
    """Audit independen: validasi Jumat-only, 3 slot, ruangan, mengajar Jumat, dan maks/slot."""
    valid = True
    errors = []
    room_slot = Counter()
    doc_slot = defaultdict(list)
    doc_day = Counter()
    nims = set()
    valid_jams = {s["jam"] for s in SLOT_JUMAT}

    for r in rows:
        if r.get("Hari") != "Jumat":
            valid = False
            errors.append(f"Bukan Jumat: {r.get('Mahasiswa')} ({r.get('Hari')})")
        if r.get("Jam") not in valid_jams:
            valid = False
            errors.append(f"Jam tidak resmi: {r.get('Jam')}")
        if r.get("Ruang") not in rooms:
            valid = False
            errors.append(f"Ruang tidak valid: {r.get('Ruang')}")

        tgl, jam, rg = r["Tanggal"], r["Jam"], r["Ruang"]
        room_slot[(tgl, jam, rg)] += 1
        if room_slot[(tgl, jam, rg)] > 1:
            valid = False
            errors.append(f"Bentrok ruangan {rg} pada {tgl} {jam}")

        nim = r.get("NIM") or r.get("Mahasiswa")
        if nim in nims:
            valid = False
            errors.append(f"Mahasiswa terjadwal ganda: {nim}")
        nims.add(nim)

        docs = list(dict.fromkeys([*(r.get("Pembimbing_Keys") or []), *(r.get("Penguji_Keys") or [])]))
        for dk in docs:
            if teach_conflict_jumat(teaching_busy, dk, jam):
                valid = False
                errors.append(f"Bentrok mengajar Jumat: {dk} pada {jam}")
            doc_slot[(tgl, jam, dk)].append((r["Mahasiswa"], rg))
            doc_day[(tgl, dk)] += 1

    bentrok_slot = 0
    for (tgl, jam, dk), lst in doc_slot.items():
        if len(lst) > maks_beban_slot:
            valid = False
            errors.append(f"Dosen {dk} melebihi maks {maks_beban_slot}/slot ({len(lst)}) pada {tgl} {jam}")
        if len(lst) > 1:
            bentrok_slot += len(lst) - 1

    hari_unik = len({r["Tanggal"] for r in rows})
    maks_per_hari = max(doc_day.values(), default=0)
    return dict(
        valid=valid,
        errors=errors,
        total_terjadwal=len(rows),
        jumlah_hari_terpakai=hari_unik,
        bentrok_slot_paralel=bentrok_slot,
        maks_ujian_dosen_per_hari=maks_per_hari,
    )


def solve_greedy_jumat(candidates, dates, rooms, teaching_busy, doc_names, maks_beban_slot=1):
    t0 = time.perf_counter()
    room_used = set()
    doc_slot = defaultdict(list)
    rows = []

    for cand in candidates:
        p_keys = list(dict.fromkeys(cand.get("p_keys") or []))
        u_keys = list(dict.fromkeys(cand.get("u_keys") or []))
        docs = list(dict.fromkeys([*p_keys, *u_keys]))
        placed = None
        for tgl in dates:
            for slot in SLOT_JUMAT:
                jam = slot["jam"]
                if any(teach_conflict_jumat(teaching_busy, dk, jam) for dk in docs):
                    continue
                if any(len(doc_slot[(tgl, jam, dk)]) >= maks_beban_slot for dk in docs):
                    continue
                free_rooms = [rg for rg in rooms if (tgl, jam, rg) not in room_used]
                if not free_rooms:
                    continue
                placed = (tgl, slot["label"], jam, free_rooms[0])
                break
            if placed:
                break
        if not placed:
            continue
        tgl, lbl, jam, rg = placed
        room_used.add((tgl, jam, rg))
        for dk in docs:
            doc_slot[(tgl, jam, dk)].append((cand["nama"], rg))
        rows.append(
            dict(
                Tanggal=tgl,
                Hari="Jumat",
                Slot=lbl,
                Jam=jam,
                Ruang=rg,
                NIM=cand.get("nim") or "",
                Mahasiswa=cand["nama"],
                Angkatan=str(cand.get("angkatan") or ""),
                Jenis=cand.get("jenis") or "Proposal",
                Pembimbing=cand.get("pembimbing") or "",
                Penguji=cand.get("penguji") or "",
                Pembimbing_Keys=p_keys,
                Penguji_Keys=u_keys,
                Konflik="Aman",
            )
        )

    rows = _annotate_and_sort(rows, doc_names, maks_beban_slot)
    return rows, dict(status="Heuristik", gap_pct=None, runtime_s=round(time.perf_counter() - t0, 3))


def solve_milp_jumat(
    candidates,
    dates,
    rooms,
    teaching_busy,
    doc_names,
    maks_beban_slot=2,
    time_limit=15.0,
    rel_gap=0.02,
):
    """Formulasi MILP (SciPy HiGHS) khusus hari Jumat dengan symmetry-breaking eksak.

    Variabel biner z[i, t, s] (mahasiswa i pada Jumat t, sesi s) + kapasitas 4 ruangan
    per (t, s) secara matematis ekuivalen dengan x[i, t, s, r], namun menghilangkan
    simetri permutasi ruangan dan hari Jumat sehingga HiGHS konvergen sangat cepat.
    """
    import numpy as np
    from scipy.optimize import Bounds, LinearConstraint, milp
    from scipy.sparse import csc_matrix

    t0 = time.perf_counter()
    M = len(candidates)
    T = len(dates)
    R = len(rooms)
    if M == 0:
        return [], dict(status="EMPTY", gap_pct=0.0, runtime_s=0.0, W_max=0, D_max=0)

    z_info = []
    vars_m = [[] for _ in range(M)]
    vars_ts = defaultdict(list)
    vars_t = defaultdict(list)
    vars_tsd = defaultdict(list)
    vars_td = defaultdict(list)

    cand_docs = []
    for i, cand in enumerate(candidates):
        p_keys = list(dict.fromkeys(cand.get("p_keys") or []))
        u_keys = list(dict.fromkeys(cand.get("u_keys") or []))
        docs = list(dict.fromkeys([*p_keys, *u_keys]))
        cand_docs.append((p_keys, u_keys, docs))
        for t in range(T):
            for s, sl in enumerate(SLOT_JUMAT):
                jam = sl["jam"]
                if any(teach_conflict_jumat(teaching_busy, dk, jam) for dk in docs):
                    continue
                vid = len(z_info)
                z_info.append((i, t, s))
                vars_m[i].append(vid)
                vars_ts[(t, s)].append(vid)
                vars_t[t].append(vid)
                for dk in docs:
                    vars_tsd[(t, s, dk)].append(vid)
                    vars_td[(t, dk)].append(vid)

    if any(len(v) == 0 for v in vars_m):
        return [], dict(status="INFEASIBLE_NO_VALID_SLOT", gap_pct=None, runtime_s=round(time.perf_counter() - t0, 3))

    overlap_keys = [k for k, vs in vars_tsd.items() if maks_beban_slot > 1 and len(vs) > 1]
    n_z = len(z_info)
    n_ov = len(overlap_keys)
    idx_y0 = n_z
    idx_D = idx_y0 + T
    idx_ov0 = idx_D + 1
    n_var = idx_ov0 + n_ov

    c = np.zeros(n_var, dtype=float)
    integrality = np.ones(n_var, dtype=int)
    lb_v = np.zeros(n_var, dtype=float)
    ub_v = np.ones(n_var, dtype=float)

    # Fungsi objektif (selaras Cell 30 ds revisi):
    # - Minimalkan total hari Jumat terpakai: 10.0 * sum(y_t)
    # - Minimalkan beban maks dosen per Jumat: 3.0 * D
    # - Minimalkan irisan paralel 2/2: 2.0 * sum(ov)
    # - Preferensi halus Jumat & sesi lebih awal
    for v, (_, t, s) in enumerate(z_info):
        c[v] = 0.05 * (t + 1) + 0.002 * s
    for t in range(T):
        c[idx_y0 + t] = 10.0
    for ov_i in range(n_ov):
        c[idx_ov0 + ov_i] = 2.0
    c[idx_D], lb_v[idx_D], ub_v[idx_D] = 3.0, 0.0, float(len(SLOT_JUMAT) * int(maks_beban_slot))

    rows_c, cols_c, vals_c, lb_c, ub_c = [], [], [], [], []
    r_idx = 0

    # 1. Setiap mahasiswa dijadwalkan tepat satu kali
    for i in range(M):
        for v in vars_m[i]:
            rows_c.append(r_idx)
            cols_c.append(v)
            vals_c.append(1.0)
        lb_c.append(1.0)
        ub_c.append(1.0)
        r_idx += 1

    # 2. Kapasitas ruangan: maks R=4 ujian per (Jumat, sesi) — eksak dengan 1 ujian per ruangan
    for (t, s), vs in vars_ts.items():
        if len(vs) > R:
            for v in vs:
                rows_c.append(r_idx)
                cols_c.append(v)
                vals_c.append(1.0)
            lb_c.append(-np.inf)
            ub_c.append(float(R))
            r_idx += 1

    # 3. Batas keras maks_beban_slot per (Jumat, sesi, dosen) + variabel penalti irisan 2/2
    ov_map = {k: idx_ov0 + oi for oi, k in enumerate(overlap_keys)}
    for k_sd, vs in vars_tsd.items():
        if len(vs) > int(maks_beban_slot):
            for v in vs:
                rows_c.append(r_idx)
                cols_c.append(v)
                vals_c.append(1.0)
            lb_c.append(-np.inf)
            ub_c.append(float(maks_beban_slot))
            r_idx += 1
        if k_sd in ov_map:
            for v in vs:
                rows_c.append(r_idx)
                cols_c.append(v)
                vals_c.append(1.0)
            rows_c.append(r_idx)
            cols_c.append(ov_map[k_sd])
            vals_c.append(-1.0)
            lb_c.append(-np.inf)
            ub_c.append(1.0)
            r_idx += 1

    # 4. Pemerataan beban harian dosen (sum per Jumat <= D)
    for vs in vars_td.values():
        for v in vs:
            rows_c.append(r_idx)
            cols_c.append(v)
            vals_c.append(1.0)
        rows_c.append(r_idx)
        cols_c.append(idx_D)
        vals_c.append(-1.0)
        lb_c.append(-np.inf)
        ub_c.append(0.0)
        r_idx += 1

    # 5. Aktivasi hari Jumat y_t + symmetry-breaking monoton (y_0 >= y_1 >= ... >= y_{T-1})
    max_per_day = R * len(SLOT_JUMAT)
    for t in range(T):
        vs_t = vars_t.get(t, [])
        if vs_t:
            for v in vs_t:
                rows_c.append(r_idx)
                cols_c.append(v)
                vals_c.append(1.0)
            rows_c.append(r_idx)
            cols_c.append(idx_y0 + t)
            vals_c.append(-float(min(len(vs_t), max_per_day)))
            lb_c.append(-np.inf)
            ub_c.append(0.0)
            r_idx += 1
        if t + 1 < T:
            # y_{t+1} - y_t <= 0  (Jumat dipakai berurutan tanpa lompat kosong)
            rows_c.append(r_idx)
            cols_c.append(idx_y0 + t + 1)
            vals_c.append(1.0)
            rows_c.append(r_idx)
            cols_c.append(idx_y0 + t)
            vals_c.append(-1.0)
            lb_c.append(-np.inf)
            ub_c.append(0.0)
            r_idx += 1

    A_mat = csc_matrix((vals_c, (rows_c, cols_c)), shape=(r_idx, n_var))
    res = milp(
        c=c,
        integrality=integrality,
        bounds=Bounds(lb_v, ub_v),
        constraints=LinearConstraint(A_mat, lb_c, ub_c),
        options={"time_limit": float(time_limit), "mip_rel_gap": float(rel_gap)},
    )
    rt = round(time.perf_counter() - t0, 3)
    if res.x is None or res.status not in (0, 1):
        return [], dict(status=f"FAIL_{res.status}", gap_pct=None, runtime_s=rt)

    # Tetapkan ruangan unik 0..R-1 pada setiap (Jumat t, sesi s)
    by_ts = defaultdict(list)
    for v in range(n_z):
        if res.x[v] > 0.5:
            i, t, s = z_info[v]
            by_ts[(t, s)].append(i)

    out_rows = []
    for (t, s), m_indices in sorted(by_ts.items()):
        slot = SLOT_JUMAT[s]
        for r_i, i in enumerate(sorted(m_indices)):
            cand = candidates[i]
            p_keys, u_keys, _ = cand_docs[i]
            out_rows.append(
                dict(
                    Tanggal=dates[t],
                    Hari="Jumat",
                    Slot=slot["label"],
                    Jam=slot["jam"],
                    Ruang=rooms[r_i],
                    NIM=cand.get("nim") or "",
                    Mahasiswa=cand["nama"],
                    Angkatan=str(cand.get("angkatan") or ""),
                    Jenis=cand.get("jenis") or "Proposal",
                    Pembimbing=cand.get("pembimbing") or "",
                    Penguji=cand.get("penguji") or "",
                    Pembimbing_Keys=p_keys,
                    Penguji_Keys=u_keys,
                    Konflik="Aman",
                )
            )

    out_rows = _annotate_and_sort(out_rows, doc_names, maks_beban_slot)
    gap_raw = getattr(res, "mip_gap", None)
    if gap_raw is not None and np.isfinite(gap_raw):
        gap_pct = round(max(0.0, float(gap_raw)) * 100.0, 2)
    else:
        gap_pct = 0.0 if res.status == 0 else None

    w_used = int(round(sum(float(res.x[idx_y0 + t]) for t in range(T))))
    return out_rows, dict(
        status="OPTIMAL" if res.status == 0 else "FEASIBLE_TL",
        gap_pct=gap_pct,
        runtime_s=rt,
        W_max=w_used,
        D_max=int(round(float(res.x[idx_D]))),
        n_vars=n_var,
        n_constraints=r_idx,
    )


def _annotate_and_sort(rows, doc_names, maks_beban_slot):
    slot_map = defaultdict(list)
    for r in rows:
        docs = list(dict.fromkeys([*(r.get("Pembimbing_Keys") or []), *(r.get("Penguji_Keys") or [])]))
        for dk in docs:
            slot_map[(r["Tanggal"], r["Jam"], dk)].append(r["Ruang"])

    for r in rows:
        docs = list(dict.fromkeys([*(r.get("Pembimbing_Keys") or []), *(r.get("Penguji_Keys") or [])]))
        notes = []
        for dk in docs:
            rgs = slot_map[(r["Tanggal"], r["Jam"], dk)]
            if len(rgs) > 1:
                lain = [g for g in rgs if g != r["Ruang"]]
                if lain:
                    notes.append(f"{pretty_doc(doc_names, dk)} ({len(rgs)}/{maks_beban_slot} · {', '.join(lain)})")
        r["Konflik"] = "; ".join(notes) if notes else "Aman"

    jam_ord = {s["jam"]: i for i, s in enumerate(SLOT_JUMAT)}
    rows.sort(key=lambda r: (r["Tanggal"], jam_ord.get(r["Jam"], 99), r["Ruang"], r["NIM"]))
    for i, r in enumerate(rows, 1):
        r["No"] = str(i)
    return rows


def run_friday_milp_benchmark(data_dict, start_friday="2027-01-08", n_fridays=15, time_limit=15.0):
    candidates = data_dict["exam_candidates"]
    rooms = data_dict["rooms"]
    teaching_busy = data_dict["teaching_busy"]
    doc_names = {p["key"]: p["Dosen"] for p in data_dict["profiles"]}
    dates = friday_dates(start_friday, n_fridays)

    g1, meta_g1 = solve_greedy_jumat(candidates, dates, rooms, teaching_busy, doc_names, maks_beban_slot=1)
    m1, meta_m1 = solve_milp_jumat(
        candidates, dates, rooms, teaching_busy, doc_names, maks_beban_slot=1, time_limit=time_limit, rel_gap=0.02
    )
    m2, meta_m2 = solve_milp_jumat(
        candidates, dates, rooms, teaching_busy, doc_names, maks_beban_slot=2, time_limit=time_limit, rel_gap=0.02
    )

    benchmark = []
    valid_solutions = []
    for metode, sched, meta, maks_s in [
        ("Greedy Jumat (Maks 1/slot)", g1, meta_g1, 1),
        ("MILP Jumat Ketat (Maks 1/slot)", m1, meta_m1, 1),
        ("MILP Jumat Toleransi (Maks 2/slot)", m2, meta_m2, 2),
    ]:
        au = audit_schedule(sched, teaching_busy, rooms, maks_beban_slot=maks_s)
        sah = bool(au["valid"] and au["total_terjadwal"] == len(candidates))
        gap_str = "" if meta.get("gap_pct") is None else f"{meta['gap_pct']:.2f}"
        benchmark.append(
            dict(
                Metode=metode,
                Status=meta["status"],
                Detik=str(meta["runtime_s"]),
                Gap_Pct=gap_str,
                Terjadwal=str(au["total_terjadwal"]),
                Hari=str(au["jumlah_hari_terpakai"]),
                Bentrok_Slot=str(au["bentrok_slot_paralel"]),
                Maks_Per_Hari=str(au["maks_ujian_dosen_per_hari"]),
                Valid="True" if sah else "False",
            )
        )
        if sah:
            max_tgl = max(r["Tanggal"] for r in sched)
            valid_solutions.append(
                (au["bentrok_slot_paralel"], au["jumlah_hari_terpakai"], max_tgl, metode, sched, meta, au)
            )

    if not valid_solutions:
        raise RuntimeError("Tidak ada metode yang menghasilkan jadwal Jumat valid untuk seluruh kandidat.")

    # Prioritaskan MILP valid (pilih MILP Toleransi atau MILP Ketat yang terbaik)
    milp_valid = [x for x in valid_solutions if x[3].startswith("MILP")]
    chosen = min(milp_valid or valid_solutions, key=lambda x: (x[1], x[0], x[2]))
    _, _, _, chosen_name, chosen_sched, chosen_meta, chosen_audit = chosen

    return dict(
        generated_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        solver="SciPy HiGHS MILP",
        metode_terpilih=chosen_name,
        aturan=dict(
            hari="Jumat",
            slots=SLOT_JUMAT,
            ruangan=rooms,
            maks_sesi_per_jam=2,
            n_jumat_horizon=n_fridays,
            mulai_jumat=dates[0],
        ),
        meta=chosen_meta,
        audit=chosen_audit,
        benchmark=benchmark,
        schedule=chosen_sched,
    )


def main():
    from backend.app.core.config import ROOT

    data_path = ROOT / "data" / "tugas_akhir" / "data.json"
    out_path = ROOT / "data" / "tugas_akhir" / "jadwal_jumat_milp.json"
    data_dict = json.loads(data_path.read_text(encoding="utf-8"))
    if "--operational" in sys.argv:
        from backend.app.core.database import DB, now
        from .service import store

        service = store()
        already = {r["NIM"] for r in service.list_admin_jadwal()}
        data_dict["exam_candidates"] = [r for r in service.all_exam_candidates() if r["nim"] not in already]
        out_path = DB.parent / "jadwal_jumat_live.json"
        if not data_dict["exam_candidates"]:
            result = dict(
                schedule=[],
                benchmark=[],
                meta={"status": "Tidak ada kandidat aktif"},
                audit={},
                solver="SciPy HiGHS MILP",
                metode_terpilih="Tidak ada kandidat aktif",
            )
        else:
            result = run_friday_milp_benchmark(
                data_dict, start_friday=now().date().isoformat(), n_fridays=15, time_limit=15.0
            )
    else:
        result = run_friday_milp_benchmark(data_dict, start_friday="2027-01-08", n_fridays=15, time_limit=15.0)
    out_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print("MILP_JUMAT_EXPORTED:", out_path)
    print("Metode terpilih:", result["metode_terpilih"], "| Status:", result["meta"])
    print("Audit:", result["audit"])
    for b in result["benchmark"]:
        print(" ", b)


if __name__ == "__main__":
    main()
