"""Alur lengkapi data diri mahasiswa saat login pertama (selaras Topik 1, 2, dan 3)."""
from __future__ import annotations

from datetime import datetime, timezone
import json
import re

from fastapi import APIRouter, HTTPException, Request

from backend.app.core.config import ROOT
from backend.app.core.database import (
    audit,
    cohort_from_nim,
    connect,
    ensure_onboarding_table,
    lock_student,
    now,
    recalculate,
    stamp,
    student_onboarding_status,
)
from backend.app.core.security import flash, form, need, owned, redirect, text_field
from backend.app.modules.akademik.service import build_student_data
from backend.app.modules.minat_prestasi.ui_context import (
    _normalize_hp,
    ensure_topic_tables,
    preview_classify_text,
)
from backend.app.shared.phone_utils import student_phone_map

AGAMA_OPTIONS = (
    "Islam",
    "Kristen Protestan",
    "Katolik",
    "Hindu",
    "Buddha",
    "Konghucu",
    "Lainnya",
)
JALUR_OPTIONS = ("SNBP", "SNBT", "Mandiri")
UKT_OPTIONS = ("UKT-1", "UKT-2", "UKT-3", "UKT-4", "UKT-5", "UKT-6", "UKT-7", "UKT-8", "KIP-Kuliah")
ASAL_DAERAH_SUGGESTIONS = (
    "Kota Kendari",
    "Kota Baubau",
    "Kab. Konawe",
    "Kab. Konawe Selatan",
    "Kab. Konawe Utara",
    "Kab. Konawe Kepulauan",
    "Kab. Kolaka",
    "Kab. Kolaka Timur",
    "Kab. Kolaka Utara",
    "Kab. Bombana",
    "Kab. Muna",
    "Kab. Muna Barat",
    "Kab. Buton",
    "Kab. Buton Selatan",
    "Kab. Buton Tengah",
    "Kab. Buton Utara",
    "Kab. Wakatobi",
)

_WILAYAH_CACHE: list[dict[str, str]] | None = None


def indonesia_regions() -> list[dict[str, str]]:
    """Muat daftar 514 Kabupaten/Kota (38 Provinsi) seluruh Indonesia dari data/akademik/wilayah_indonesia.json."""
    global _WILAYAH_CACHE
    if _WILAYAH_CACHE is not None:
        return _WILAYAH_CACHE
    path = ROOT / "data" / "akademik" / "wilayah_indonesia.json"
    if path.is_file():
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            items = [
                {"nama": str(x["nama"]).strip(), "provinsi": str(x.get("provinsi") or "").strip()}
                for x in raw
                if isinstance(x, dict) and str(x.get("nama") or "").strip()
            ]
            if items:
                _WILAYAH_CACHE = items
                return _WILAYAH_CACHE
        except Exception:
            pass
    _WILAYAH_CACHE = [{"nama": a, "provinsi": "Sulawesi Tenggara"} for a in ASAL_DAERAH_SUGGESTIONS]
    return _WILAYAH_CACHE


def cohort_policy(nim: str, fallback_cohort=None) -> dict:
    """Hitung angkatan dari NIM (E1E1XX...) dan kebutuhan riwayat IPS/IPK sesuai kalender akademik UHO.

    Kalender akademik UHO:
    - Semester Ganjil (YYYY1): Agustus (8) s.d. Januari (1) tahun berikutnya
    - Semester Genap  (YYYY2): Februari (2) s.d. Juli (7) tahun berikutnya
    Selaras dengan perhitungan elapsed semester di database.py, akademik/router.py, dan sync.py.
    """
    angkatan = cohort_from_nim(nim, fallback_cohort)
    cur = now()
    if cur.month >= 8:
        acad_year, term_code = cur.year, 1
    elif cur.month == 1:
        acad_year, term_code = cur.year - 1, 1
    else:
        acad_year, term_code = cur.year - 1, 2
    if acad_year < 2026:
        acad_year, term_code = 2026, 1

    sem_berjalan = max(1, (acad_year - angkatan) * 2 + term_code)
    is_maba = angkatan >= acad_year and sem_berjalan <= 1
    if is_maba:
        required_semesters = 0
        need_sem4_summary = False
        semester_label = "Mahasiswa Baru · Semester 1"
    elif sem_berjalan <= 4:
        required_semesters = min(4, sem_berjalan - 1)
        need_sem4_summary = False
        semester_label = f"Semester {sem_berjalan}"
    else:
        required_semesters = 4
        need_sem4_summary = True
        semester_label = f"Semester {sem_berjalan}"
    return {
        "angkatan": angkatan,
        "semester_berjalan": sem_berjalan,
        "semester_aktif": f"{acad_year}{term_code}",
        "is_maba": is_maba,
        "required_semesters": required_semesters,
        "need_sem4_summary": need_sem4_summary,
        "semester_label": semester_label,
    }


def build_onboarding_context(c, u: dict) -> dict:
    """Siapkan seluruh nilai awal formulir lengkapi data dari students, profiles, dan topic3_minat."""
    ensure_onboarding_table(c)
    ensure_topic_tables(c)
    s = owned(c, u, u["ref"])
    nim = s["nim"]
    policy = cohort_policy(nim, s.get("angkatan"))
    st_onb = student_onboarding_status(c, nim)

    prof = c.execute("SELECT phone, email, bio FROM profiles WHERE nim=?", (nim,)).fetchone()
    minat = c.execute(
        "SELECT no_hp, keyword_minat, pengalaman_kuliah, minat_sma, prestasi_sma, kategori_utama "
        "FROM topic3_minat WHERE upper(nim)=upper(?)",
        (nim,),
    ).fetchone()
    primary_phones, _ = student_phone_map(c)

    phone_init = (
        (prof["phone"] if prof and prof["phone"] else "")
        or (minat["no_hp"] if minat and minat["no_hp"] else "")
        or primary_phones.get(nim.upper(), "")
    )
    email_init = (prof["email"] if prof and prof["email"] else "") or ""

    asal_list = list(indonesia_regions())
    known_asal = {x["nama"].lower() for x in asal_list}
    extra_asal = sorted(
        {
            str(json.loads(r["data"]).get("asal_daerah") or "").strip()
            for r in c.execute("SELECT data FROM students").fetchall()
            if json.loads(r["data"]).get("asal_daerah")
        }
    )
    for a in extra_asal:
        if a and a.lower() not in known_asal:
            asal_list.append({"nama": a, "provinsi": ""})
            known_asal.add(a.lower())

    semesters = []
    for i in range(1, 5):
        semesters.append(
            {
                "index": i,
                "status": s.get(f"status_sem{i}") or ("aktif" if i <= policy["required_semesters"] else ""),
                "ips": "" if s.get(f"ips_sem{i}") is None else str(s.get(f"ips_sem{i}")),
            }
        )

    def _fmt_int_str(v, default=""):
        if v is None or v == "":
            return default
        try:
            fv = float(v)
            return str(int(round(fv))) if fv.is_integer() else str(v)
        except (TypeError, ValueError):
            return str(v)

    return {
        "nim": nim,
        "nama": s.get("nama_mahasiswa") or nim,
        "advisor": s.get("pembimbing_akademik") or "",
        "status_mahasiswa": s.get("status_mahasiswa") or "aktif",
        "policy": policy,
        "status": st_onb,
        "options": {
            "agama": list(AGAMA_OPTIONS),
            "jalur_masuk": list(JALUR_OPTIONS),
            "golongan_ukt": list(UKT_OPTIONS),
            "asal_daerah": asal_list,
        },
        "initial": {
            "jenis_kelamin": s.get("jenis_kelamin") or "",
            "agama": s.get("agama") or "",
            "asal_daerah": s.get("asal_daerah") or "",
            "jalur_masuk": s.get("jalur_masuk") or "",
            "golongan_ukt": s.get("golongan_ukt") or "",
            "no_hp": phone_init,
            "email": email_init,
            "tempat_lahir": s.get("tempat_lahir") or "",
            "tanggal_lahir": s.get("tanggal_lahir") or "",
            "alamat_domisili": s.get("alamat_domisili") or "",
            "semesters": semesters,
            "ipk_sem4": "" if s.get("ipk_sem4") is None else str(s.get("ipk_sem4")),
            "ipk_terakhir_tersedia": "" if s.get("ipk_terakhir_tersedia") is None else str(s.get("ipk_terakhir_tersedia")),
            "sks_kumulatif_sem4": _fmt_int_str(s.get("sks_kumulatif_sem4"), ""),
            "jml_mk_mengulang": _fmt_int_str(s.get("jml_mk_mengulang"), "0"),
            "keyword_minat": (minat["keyword_minat"] if minat and minat["keyword_minat"] else "") or "",
            "minat_sma": (minat["minat_sma"] if minat and minat["minat_sma"] else "") or "",
            "pengalaman_kuliah": (minat["pengalaman_kuliah"] if minat and minat["pengalaman_kuliah"] else "") or "",
            "prestasi_sma": (minat["prestasi_sma"] if minat and minat["prestasi_sma"] else "") or "",
        },
    }


def create_onboarding_router(render) -> APIRouter:
    router = APIRouter()

    @router.get("/lengkapi-data")
    def onboarding_page(req: Request):
        u = need(req, "mahasiswa")
        with connect() as c:
            ctx = build_onboarding_context(c, u)
        return render(
            req,
            u=u,
            page="lengkapi-data",
            title="Lengkapi Data Diri Mahasiswa",
            onboarding=ctx,
            onboarding_required=bool(ctx["status"]["needs_onboarding"]),
        )

    @router.post("/lengkapi-data")
    async def submit_onboarding(req: Request):
        u = need(req, "mahasiswa")
        f = await form(req)

        jenis_kelamin = str(f.get("jenis_kelamin", "")).strip().upper()
        if jenis_kelamin not in ("L", "P"):
            raise HTTPException(400, "Pilih jenis kelamin (Laki-laki atau Perempuan).")

        agama = text_field(f, "agama", 40)
        if agama not in AGAMA_OPTIONS:
            raise HTTPException(400, "Pilih agama dari daftar yang tersedia.")

        asal_daerah = text_field(f, "asal_daerah", 100)
        if len(asal_daerah) < 2:
            raise HTTPException(400, "Asal daerah wajib diisi minimal 2 karakter.")

        jalur_masuk = text_field(f, "jalur_masuk", 60)
        if jalur_masuk not in JALUR_OPTIONS:
            raise HTTPException(400, "Pilih jalur masuk (SNBP, SNBT, atau Mandiri).")

        golongan_ukt = text_field(f, "golongan_ukt", 40)
        if golongan_ukt not in UKT_OPTIONS:
            raise HTTPException(400, "Pilih golongan UKT dari daftar yang tersedia.")

        raw_hp = text_field(f, "no_hp", 30)
        if not re.fullmatch(r"[0-9+\-\s()]{8,25}", raw_hp):
            raise HTTPException(400, "Masukkan No. HP / WhatsApp yang valid (8–25 angka).")
        no_hp = _normalize_hp(raw_hp)

        email = text_field(f, "email", 160)
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise HTTPException(400, "Masukkan alamat email aktif yang valid.")

        tempat_lahir = text_field(f, "tempat_lahir", 100, False)
        tanggal_lahir = text_field(f, "tanggal_lahir", 20, False)
        if tanggal_lahir:
            try:
                datetime.strptime(tanggal_lahir, "%Y-%m-%d")
            except ValueError:
                raise HTTPException(400, "Format tanggal lahir tidak valid (YYYY-MM-DD).")
        alamat_domisili = text_field(f, "alamat_domisili", 250, False)

        keyword_minat = text_field(f, "keyword_minat", 3000)
        if len(keyword_minat) < 3:
            raise HTTPException(400, "Minat & bakat wajib diisi minimal 3 karakter.")
        minat_sma = text_field(f, "minat_sma", 1000, False)
        pengalaman_kuliah = text_field(f, "pengalaman_kuliah", 2000, False)
        prestasi_sma = text_field(f, "prestasi_sma", 2000, False)

        with connect() as c:
            ensure_onboarding_table(c)
            ensure_topic_tables(c)
            lock_student(c, u["ref"])
            stu_row = c.execute(
                "SELECT nim, advisor, cohort, data FROM students WHERE nim=?",
                (u["ref"],),
            ).fetchone()
            if not stu_row:
                raise HTTPException(404, "Data mahasiswa tidak ditemukan.")
            old_data = json.loads(stu_row["data"])
            nim = stu_row["nim"]
            policy = cohort_policy(nim, stu_row["cohort"])
            req_sems = policy["required_semesters"]

            fields = {
                "nim": nim,
                "nama_mahasiswa": old_data.get("nama_mahasiswa") or nim,
                "angkatan": str(policy["angkatan"]),
                "status_mahasiswa": old_data.get("status_mahasiswa") or "aktif",
                "jenis_kelamin": jenis_kelamin,
                "agama": agama,
                "tempat_lahir": tempat_lahir,
                "tanggal_lahir": tanggal_lahir,
                "alamat_domisili": alamat_domisili,
                "asal_daerah": asal_daerah,
                "jalur_masuk": jalur_masuk,
                "golongan_ukt": golongan_ukt,
            }

            if req_sems > 0:
                active_ips_vals = []
                all_cuti = True
                for i in range(1, 5):
                    if i <= req_sems:
                        st_sem = str(f.get(f"status_sem{i}", "aktif")).strip().lower()
                        if st_sem not in ("aktif", "cuti"):
                            raise HTTPException(400, f"Status semester {i} harus Aktif atau Cuti.")
                        ips_raw = str(f.get(f"ips_sem{i}", "")).strip().replace(",", ".")
                        if st_sem == "aktif":
                            all_cuti = False
                            if not ips_raw:
                                raise HTTPException(400, f"IPS semester {i} wajib diisi untuk semester berstatus Aktif.")
                            try:
                                ips_val = float(ips_raw)
                            except ValueError:
                                raise HTTPException(400, f"IPS semester {i} harus berupa angka.")
                            if not (0.0 <= ips_val <= 4.0):
                                raise HTTPException(400, f"IPS semester {i} harus antara 0,00 dan 4,00.")
                            active_ips_vals.append(ips_val)
                            fields[f"status_sem{i}"] = "aktif"
                            fields[f"ips_sem{i}"] = f"{ips_val:.2f}"
                        else:
                            fields[f"status_sem{i}"] = "cuti"
                            fields[f"ips_sem{i}"] = ""
                    else:
                        fields[f"status_sem{i}"] = ""
                        fields[f"ips_sem{i}"] = ""

                if policy["need_sem4_summary"]:
                    if all_cuti:
                        fields["ipk_sem4"] = ""
                        fields["sks_kumulatif_sem4"] = "0"
                        fields["jml_mk_mengulang"] = "0"
                    else:
                        ipk4_raw = str(f.get("ipk_sem4", "")).strip().replace(",", ".")
                        if not ipk4_raw and active_ips_vals:
                            ipk4_raw = f"{sum(active_ips_vals) / len(active_ips_vals):.2f}"
                        if not ipk4_raw:
                            raise HTTPException(400, "IPK semester 4 wajib diisi.")
                        sks_raw = str(f.get("sks_kumulatif_sem4", "")).strip()
                        if not sks_raw:
                            raise HTTPException(400, "SKS kumulatif semester 4 wajib diisi.")
                        mk_raw = str(f.get("jml_mk_mengulang", "0")).strip() or "0"
                        fields["ipk_sem4"] = ipk4_raw
                        fields["sks_kumulatif_sem4"] = sks_raw
                        fields["jml_mk_mengulang"] = mk_raw
                else:
                    # Angkatan 2025 (2 semester selesai): simpan IPS Sem 1-2 + IPK terakhir
                    ipk_last_raw = str(f.get("ipk_terakhir_tersedia", "")).strip().replace(",", ".")
                    if not ipk_last_raw and active_ips_vals:
                        ipk_last_raw = f"{sum(active_ips_vals) / len(active_ips_vals):.2f}"
                    fields["ipk_sem4"] = ""
                    fields["ipk_terakhir_tersedia"] = ipk_last_raw
                    fields["sks_kumulatif_sem4"] = ""
                    mk_raw = str(f.get("jml_mk_mengulang", "0")).strip()
                    fields["jml_mk_mengulang"] = mk_raw if mk_raw else "0"

            try:
                _, new_cohort, new_data = build_student_data(
                    fields,
                    existing=old_data,
                    advisor=stu_row["advisor"],
                    is_create=False,
                )
            except ValueError as e:
                raise HTTPException(400, str(e))

            c.execute(
                "UPDATE students SET cohort=?, data=? WHERE nim=?",
                (new_cohort, json.dumps(new_data, ensure_ascii=False), nim),
            )
            recalculate(c, [nim])

            c.execute(
                "INSERT INTO profiles(nim,phone,email,bio,photo,photo_type,document) VALUES(?,?,?,'',NULL,NULL,NULL) "
                "ON CONFLICT(nim) DO UPDATE SET phone=excluded.phone, email=excluded.email",
                (nim, no_hp, email),
            )

            kat, skor, recs, top_kw = preview_classify_text(keyword_minat, prestasi_sma)
            now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
            c.execute(
                """INSERT INTO topic3_minat(
                    nim, nama_mahasiswa, angkatan, no_hp, keyword_minat, pengalaman_kuliah,
                    minat_sma, prestasi_sma, kategori_utama, skor_kecocokan,
                    distribusi_json, top_keywords_json, sumber_input, updated_at
                ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                ON CONFLICT(nim) DO UPDATE SET
                    nama_mahasiswa=COALESCE(NULLIF(excluded.nama_mahasiswa,''), topic3_minat.nama_mahasiswa),
                    angkatan=excluded.angkatan,
                    no_hp=excluded.no_hp,
                    keyword_minat=excluded.keyword_minat,
                    pengalaman_kuliah=excluded.pengalaman_kuliah,
                    minat_sma=excluded.minat_sma,
                    prestasi_sma=excluded.prestasi_sma,
                    kategori_utama=excluded.kategori_utama,
                    skor_kecocokan=excluded.skor_kecocokan,
                    distribusi_json=excluded.distribusi_json,
                    top_keywords_json=excluded.top_keywords_json,
                    sumber_input='Portal Mahasiswa',
                    updated_at=excluded.updated_at""",
                (
                    nim,
                    new_data.get("nama_mahasiswa") or nim,
                    new_cohort,
                    no_hp,
                    keyword_minat,
                    pengalaman_kuliah,
                    minat_sma,
                    prestasi_sma,
                    kat,
                    skor,
                    json.dumps(recs, ensure_ascii=False),
                    json.dumps(top_kw, ensure_ascii=False),
                    "Portal Mahasiswa",
                    now_iso,
                ),
            )

            ts = stamp()
            updated = c.execute(
                "UPDATE student_onboarding SET completed=1, required=1, completed_at=?, updated_at=? WHERE upper(nim)=upper(?)",
                (ts, ts, nim),
            )
            if not getattr(updated, "rowcount", 0):
                c.execute(
                    "INSERT INTO student_onboarding(nim,completed,required,completed_at,updated_at) VALUES(?,1,1,?,?) "
                    "ON CONFLICT(nim) DO UPDATE SET completed=1, required=1, completed_at=excluded.completed_at, updated_at=excluded.updated_at",
                    (nim, ts, ts),
                )
            audit(
                c,
                u,
                "Lengkapi data diri mahasiswa",
                nim,
                None,
                {
                    "angkatan": new_cohort,
                    "agama": agama,
                    "asal_daerah": asal_daerah,
                    "jalur_masuk": jalur_masuk,
                    "golongan_ukt": golongan_ukt,
                    "kategori_minat": kat,
                    "ipk_terakhir": new_data.get("ipk_terakhir_tersedia"),
                },
                "Kelengkapan data diri, riwayat IPK sesuai angkatan, dan minat & bakat saat login",
            )

        flash(req, "Data diri, riwayat akademik, dan profil minat & bakat Anda berhasil disimpan. Selamat datang di portal!")
        return redirect("/dashboard")

    return router
