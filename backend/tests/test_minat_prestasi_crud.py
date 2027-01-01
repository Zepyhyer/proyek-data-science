"""End-to-end verification for Topik 3 Admin/Kajur CRUD, CSV import, and public invite forms."""
import csv
import io
import os
import re
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

_TMP_DIR = tempfile.TemporaryDirectory(prefix="uho-t3crud-")
os.environ["MONITOR_DB"] = str(Path(_TMP_DIR.name) / "t3crud.db")
os.environ["MONITOR_TEST_FIXTURES"] = "1"
os.environ.pop("DATABASE_URL", None)

import app as portal  # noqa: E402
from backend.app.core import database as db  # noqa: E402


def _creds():
    txt = (db.DB.parent / "AKUN_DEMO.txt").read_text(encoding="utf-8")
    return re.findall(r"(admin|kajur|dosen|mahasiswa): ([^\n]+)\nSandi: ([^\n]+)", txt)


def _login(client: TestClient, role: str, ident: str, pw: str):
    tk = client.get("/api/login").json()["csrf"]
    endpoint = "/api/kajur/login" if role == "kajur" else "/api/login"
    r = client.post(endpoint, data={"role": role, "identity": ident, "password": pw, "csrf": tk}, follow_redirects=False)
    assert r.status_code == 303, (role, r.status_code, r.text[:200])


def run():
    try:
        with TestClient(portal.app, base_url="http://localhost") as c_kj, \
             TestClient(portal.app, base_url="http://localhost") as c_adm, \
             TestClient(portal.app, base_url="http://localhost") as c_pub:

            creds = _creds()
            _, k_id, k_pw = next(x for x in creds if x[0] == "kajur")
            _, a_id, a_pw = next(x for x in creds if x[0] == "admin")
            _login(c_kj, "kajur", k_id, k_pw)
            _login(c_adm, "admin", a_id, a_pw)

            # Pick active students from students table (via operational student_rows) for CRUD tests
            with db.connect() as conn:
                act_list = [x for x in db.student_rows(conn, operational=True) if str(x.get("status_mahasiswa") or "").strip().lower() == "aktif"]
                act_2025 = next((x for x in act_list if int(x["angkatan"]) == 2025), act_list[0])
                act_m_nim = act_2025["nim"]
                act_m_name = act_2025["nama_mahasiswa"]
                act_m_coh = str(act_2025["angkatan"])
                inact_stu = next((x for x in db.student_rows(conn, operational=True) if str(x.get("status_mahasiswa") or "").strip().lower() != "aktif"), None)
                orig_minat_row = conn.execute("SELECT * FROM topic3_minat WHERE nim=?", (act_m_nim,)).fetchone()

            # 1. Minat Admin/Kajur CRUD on active student + hide outside-students NIM (kept in DB, not deleted)
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            r = c_kj.post(
                "/api/minat/admin/save",
                data={
                    "csrf": cs_k,
                    "mode": "create",
                    "nim": act_m_nim,
                    "nama_mahasiswa": act_m_name,
                    "angkatan": act_m_coh,
                    "no_hp": "081234567890",
                    "minat": "Python, Machine Learning, Desain Poster",
                    "prestasi_sma": "Juara 1 Poster SMA",
                },
                follow_redirects=False,
            )
            assert r.status_code == 303, r.text

            mb = c_kj.get(f"/api/minat-bakat?q={act_m_nim}").json()["topic3"]
            assert len(mb["records"]) == 1 and mb["records"][0]["angkatan"] == int(act_m_coh)
            assert "Juara 1 Poster SMA" in mb["records"][0]["prestasi_sma"]

            # Update + stopword-only input keeps record stored
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            r = c_kj.post(
                "/api/minat/admin/save",
                data={
                    "csrf": cs_k,
                    "mode": "edit",
                    "orig_nim": act_m_nim,
                    "nim": act_m_nim,
                    "nama_mahasiswa": act_m_name,
                    "angkatan": act_m_coh,
                    "no_hp": "081234567899",
                    "minat": "belajar",
                    "prestasi_sma": "",
                },
                follow_redirects=False,
            )
            assert r.status_code == 303
            mb = c_kj.get(f"/api/minat-bakat?q={act_m_nim}").json()["topic3"]
            assert mb["records"][0]["minat"] == "belajar"
            assert mb["records"][0]["recommendations"] == []

            # Outside-students NIM saved in DB but hidden from recap, suggest, and CSV
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            assert c_kj.post(
                "/api/minat/admin/save",
                data={
                    "csrf": cs_k,
                    "mode": "create",
                    "nim": "E1E127001",
                    "nama_mahasiswa": "Maba Angkatan 27",
                    "angkatan": "2027",
                    "no_hp": "081234567890",
                    "minat": "Python, Machine Learning",
                    "prestasi_sma": "",
                },
                follow_redirects=False,
            ).status_code == 303
            assert c_kj.get("/api/minat-bakat?q=E1E127001").json()["topic3"]["records"] == []
            with db.connect() as conn:
                assert conn.execute("SELECT 1 FROM topic3_minat WHERE nim='E1E127001'").fetchone() is not None

            # Delete Minat row (still exists in students table as unfilled)
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            r = c_kj.post("/api/minat/admin/delete", data={"csrf": cs_k, "nim": act_m_nim}, follow_redirects=False)
            assert r.status_code == 303
            assert c_kj.get(f"/api/minat-bakat?q={act_m_nim}").json()["topic3"]["records"][0]["minat"] == ""
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            assert c_kj.post("/api/minat/admin/delete", data={"csrf": cs_k, "nim": "E1E127001"}, follow_redirects=False).status_code == 303
            print("PASS Minat CRUD Kajur/Admin (create, edit, stopword preservation, delete, hide outside-students)")

            # 2. Import CSV Minat: active students shown, outside-students hidden (kept in DB, not deleted)
            act_imp_2 = next((x for x in act_list if x["nim"] != act_m_nim), act_list[0])
            sample_minat_csv = (
                "nim,nama_mahasiswa,angkatan,no_hp,minat,prestasi_sma\n"
                f"{act_m_nim},{act_m_name},{act_m_coh},082277841609,\"Kecerdasan Buatan, Jaringan\",-\n"
                f"{act_imp_2['nim']},{act_imp_2['nama_mahasiswa']},{act_imp_2['angkatan']},081111111111,\"Web React, Python\",\n"
                "E1E127009,Calon Maba 27,2027,081111111112,\"Web React, Python\",\n"
            ).encode("utf-8")
            cs_a = c_adm.get("/api/minat-bakat").json()["csrf"]
            r_imp = c_adm.post(
                "/api/minat/import-csv",
                data={"csrf": cs_a},
                files={"file": ("minat_test.csv", sample_minat_csv, "text/csv")},
                follow_redirects=False,
            )
            assert r_imp.status_code == 303
            assert c_adm.get(f"/api/minat-bakat?q={act_m_nim}").json()["topic3"]["records"][0]["minat"] == "Kecerdasan Buatan, Jaringan"
            assert len(c_adm.get("/api/minat-bakat?q=E1E127009").json()["topic3"]["records"]) == 0
            with db.connect() as conn:
                assert conn.execute("SELECT 1 FROM topic3_minat WHERE nim='E1E127009'").fetchone() is not None
            mb_sug = c_adm.get("/api/minat-bakat").json()["topic3"]["suggest_students"]
            assert any(s["nim"] == act_imp_2["nim"] and s["has_minat"] for s in mb_sug)
            assert not any(s["nim"] == "E1E127009" for s in mb_sug)

            # Bulk delete Minat by filtered/selected NIMs
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            r_bd_m = c_kj.post(
                "/api/minat/admin/bulk-delete",
                data={"csrf": cs_k, "nims": f"{act_m_nim}, E1E127009"},
                follow_redirects=False,
            )
            assert r_bd_m.status_code == 303
            assert c_kj.get(f"/api/minat-bakat?q={act_m_nim}").json()["topic3"]["records"][0]["minat"] == ""
            with db.connect() as conn:
                assert conn.execute("SELECT 1 FROM topic3_minat WHERE nim='E1E127009'").fetchone() is None
            print("PASS Import CSV Minat & Bulk Delete")

            # 3. Prestasi Admin/Kajur CRUD + sync + Import CSV + Delete cleanup
            stu = next((x for x in act_list if int(x["angkatan"]) == 2024), act_list[0])
            st_nim = stu["nim"]
            st_name = stu["nama_mahasiswa"]
            st_cohort = stu["angkatan"]

            cs_k = c_kj.get("/api/prestasi-detail").json()["csrf"]
            r_pc = c_kj.post(
                "/api/prestasi-bukti/admin/create",
                data={
                    "csrf": cs_k,
                    "nim": st_nim,
                    "nama_mahasiswa": "Mahasiswa Uji",
                    "angkatan": str(st_cohort),
                    "no_hp": "081200000001",
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "2",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Nasional",
                    "nama_kegiatan": "Lomba Uji CRUD 2026",
                    "tempat_pelaksanaan": "Kendari",
                    "waktu_kegiatan": "2026-10-01",
                    "prestasi_diraih": "Juara 1",
                    "nama_pembimbing": "Dosen Uji",
                    "status_verifikasi": "Terverifikasi Kajur",
                    "catatan_verifikasi": "Sah",
                    "link_bukti_keikutsertaan": "https://drive.google.com/example",
                },
                follow_redirects=False,
            )
            assert r_pc.status_code == 303, r_pc.text
            tp = c_kj.get("/api/prestasi-detail?q=Lomba+Uji+CRUD+2026").json()["topic3_prestasi"]
            assert len(tp["rows"]) == 1
            pid = tp["rows"][0]["id"]
            with db.connect() as conn:
                assert conn.execute("SELECT 1 FROM achievements WHERE id=?", (f"t3-{pid}",)).fetchone()

            # Admin Edit + change status back -> unsyncs achievement
            cs_k = c_kj.get("/api/prestasi-detail").json()["csrf"]
            r_pe = c_kj.post(
                f"/api/prestasi-bukti/{pid}/admin-edit",
                data={
                    "csrf": cs_k,
                    "nim": st_nim,
                    "nama_mahasiswa": "Mahasiswa Uji",
                    "angkatan": str(st_cohort),
                    "no_hp": "081200000001",
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "2",
                    "jenis_prestasi": "Non Akademik",
                    "tingkat": "Provinsi",
                    "nama_kegiatan": "Lomba Uji CRUD Revisi",
                    "tempat_pelaksanaan": "UHO",
                    "waktu_kegiatan": "2026-10-02",
                    "prestasi_diraih": "Juara 2",
                    "nama_pembimbing": "Dosen Uji",
                    "status_verifikasi": "Menunggu Verifikasi Kajur",
                    "catatan_verifikasi": "Cek ulang",
                    "link_bukti_keikutsertaan": "https://drive.google.com/example",
                },
                follow_redirects=False,
            )
            assert r_pe.status_code == 303
            with db.connect() as conn:
                assert conn.execute("SELECT 1 FROM achievements WHERE id=?", (f"t3-{pid}",)).fetchone() is None

            # Admin Delete
            cs_k = c_kj.get("/api/prestasi-detail").json()["csrf"]
            r_pd = c_kj.post(f"/api/prestasi-bukti/{pid}/admin-delete", data={"csrf": cs_k}, follow_redirects=False)
            assert r_pd.status_code == 303
            assert c_kj.get("/api/prestasi-detail?q=Lomba+Uji+CRUD+Revisi").json()["topic3_prestasi"]["rows"] == []

            # Import CSV Prestasi (rejects NIM-name mismatch + keeps valid row)
            assert c_kj.get("/api/prestasi-bukti/template-csv").status_code == 200
            csv_p = (
                "nim,nama_mahasiswa,angkatan,semester,tahun,jenjang_prestasi,jenis_prestasi,tingkat,nama_kegiatan,tempat_pelaksanaan,waktu_kegiatan,prestasi_diraih,nama_pembimbing,bukti_keikutsertaan,status_verifikasi\n"
                f"{st_nim},{st_name},2024,3,2026,Saat Kuliah,Akademik,Nasional,PKM Uji Impor,Belmawa,2026,Finalis,Rizal Adi Saputra,https://drive.google.com/test1,Terverifikasi Kajur\n"
                f"{st_nim},Nama Orang Lain Salah,2024,3,2026,Saat Kuliah,Akademik,Nasional,Lomba Salah NIM,Belmawa,2026,Juara 1,Rizal Adi Saputra,https://drive.google.com/badnim,Terverifikasi Kajur\n"
                "E1E127888,Tester Maba 27,2027,1,2027,Saat Kuliah,Non Akademik,Provinsi,Catur Uji 27,Kendari,2027,Juara 1,Dosen PA,https://drive.google.com/test2,Terverifikasi Kajur\n"
            ).encode("utf-8")
            cs_k = c_kj.get("/api/prestasi-detail").json()["csrf"]
            r_pi = c_kj.post(
                "/api/prestasi-bukti/import-csv",
                data={"csrf": cs_k},
                files={"file": ("prestasi_test.csv", csv_p, "text/csv")},
                follow_redirects=False,
            )
            assert r_pi.status_code == 303
            pkm_rows = c_kj.get("/api/prestasi-detail?q=PKM+Uji+Impor").json()["topic3_prestasi"]["rows"]
            catur_rows = c_kj.get("/api/prestasi-detail?q=Catur+Uji+27").json()["topic3_prestasi"]["rows"]
            assert len(pkm_rows) == 1 and len(catur_rows) == 0
            assert (pkm_rows[0].get("catatan_verifikasi") or "") == ""
            assert c_kj.get("/api/prestasi-detail?q=Lomba+Salah+NIM").json()["topic3_prestasi"]["rows"] == []
            with db.connect() as conn:
                e888 = conn.execute("SELECT id FROM topic3_prestasi WHERE nim='E1E127888'").fetchone()
                assert e888 is not None
                catur_id = e888["id"]

            # Suggestion pool + Bulk delete Prestasi (also cleans synced achievement)
            tp_meta = c_kj.get("/api/prestasi-detail").json()["topic3_prestasi"]
            assert any(s["nim"] == st_nim for s in tp_meta["suggest_students"])
            assert not any(s["nim"] == "E1E127888" for s in tp_meta["suggest_students"])
            assert any(a["nama_kegiatan"] == "PKM Uji Impor" for a in tp_meta["suggest_activities"])
            assert "Catur Uji 27" not in c_kj.get("/api/prestasi-bukti/export?q=Catur+Uji+27").text
            del_ids = f"{pkm_rows[0]['id']},{catur_id}"
            cs_k = c_kj.get("/api/prestasi-detail").json()["csrf"]
            r_bd_p = c_kj.post(
                "/api/prestasi-bukti/admin-bulk-delete",
                data={"csrf": cs_k, "ids": del_ids},
                follow_redirects=False,
            )
            assert r_bd_p.status_code == 303
            assert c_kj.get("/api/prestasi-detail?q=PKM+Uji+Impor").json()["topic3_prestasi"]["rows"] == []
            assert c_kj.get("/api/prestasi-detail?q=Catur+Uji+27").json()["topic3_prestasi"]["rows"] == []
            with db.connect() as conn:
                assert conn.execute("SELECT 1 FROM achievements WHERE id=?", (f"t3-{pkm_rows[0]['id']}",)).fetchone() is None

            # Verify full real processed CSVs if present on machine
            real_minat = Path(r"C:\Users\LENOVO\Downloads\hasil_olah_minba_2022_2026\minat_bakat_2022_2026_siap_import.csv")
            real_prestasi = Path(r"C:\Users\LENOVO\Downloads\hasil_olah_minba_2022_2026\prestasi_iku3_2026_siap_import.csv")
            if real_minat.is_file() and real_prestasi.is_file():
                cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
                r_rm = c_kj.post(
                    "/api/minat/import-csv",
                    data={"csrf": cs_k},
                    files={"file": (real_minat.name, real_minat.read_bytes(), "text/csv")},
                    follow_redirects=False,
                )
                assert r_rm.status_code == 303
                cs_k = c_kj.get("/api/prestasi-detail").json()["csrf"]
                r_rp = c_kj.post(
                    "/api/prestasi-bukti/import-csv",
                    data={"csrf": cs_k},
                    files={"file": (real_prestasi.name, real_prestasi.read_bytes(), "text/csv")},
                    follow_redirects=False,
                )
                assert r_rp.status_code == 303
                print("PASS Import CSV riil (498 minat + 90 prestasi IKU 3)")
            print("PASS Prestasi CRUD Kajur/Admin & CSV import")

            # 4. Public invites separated into two independent links (minat-only vs prestasi-only, no combined tabs)
            # Use valid 2026 dates (not future 2027)
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            r_inv_m = c_kj.post(
                "/api/minat/invite",
                data={
                    "csrf": cs_k,
                    "target_scope": "Semua Mahasiswa TI",
                    "form_mode": "minat",
                    "label": "Formulir Minat Maba 2026",
                },
                follow_redirects=False,
            )
            assert r_inv_m.status_code == 303
            invites_m = c_kj.get("/api/minat-bakat").json()["topic3"]["invites"]
            tok_m = invites_m[0]["token"]
            assert invites_m[0]["form_mode"] == "minat"

            pub_m = c_pub.get(f"/api/isi-minat?token={tok_m}").json()
            assert pub_m["invite"]["form_mode"] == "minat"
            r_pm = c_pub.post(
                "/api/isi-minat/submit",
                data={
                    "csrf": pub_m["csrf"],
                    "token": tok_m,
                    "nim": "E1E126099",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2026",
                    "no_hp": "085212345678",
                    "minat": "Computer Vision, Python, Desain Grafis",
                    "prestasi_sma": "Juara 1 Poster SMA",
                },
                follow_redirects=False,
            )
            assert r_pm.status_code == 303
            assert c_pub.post(
                "/api/maba-form/prestasi/submit",
                data={
                    "csrf": c_pub.get(f"/api/maba-form?token={tok_m}").json()["csrf"],
                    "token": tok_m,
                    "nim": "E1E126099",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2026",
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "1",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Nasional",
                    "nama_kegiatan": "Seharusnya Ditolak",
                    "tempat_pelaksanaan": "Kendari",
                    "waktu_kegiatan": "2026-09-01",
                    "prestasi_diraih": "Finalis",
                    "nama_pembimbing": "Dosen PA",
                },
            ).status_code == 400

            cs_k = c_kj.get("/api/prestasi-detail").json()["csrf"]
            r_inv_p = c_kj.post(
                "/api/minat/invite",
                data={
                    "csrf": cs_k,
                    "target_scope": "Semua Mahasiswa TI",
                    "form_mode": "prestasi",
                    "label": "Formulir Lapor Prestasi TI UHO",
                },
                follow_redirects=False,
            )
            assert r_inv_p.status_code == 303
            assert r_inv_p.headers["location"].endswith("/prestasi-detail")
            invites_p = c_kj.get("/api/prestasi-detail").json()["topic3_prestasi"]["invites"]
            tok_p = invites_p[0]["token"]
            assert invites_p[0]["form_mode"] == "prestasi"

            pub_p = c_pub.get(f"/api/lapor-prestasi?token={tok_p}").json()
            assert pub_p["invite"]["form_mode"] == "prestasi"
            r_pp = c_pub.post(
                "/api/lapor-prestasi/submit",
                data={
                    "csrf": pub_p["csrf"],
                    "token": tok_p,
                    "nim": "E1E126099",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2026",
                    "no_hp": "085212345678",
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "1",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Nasional",
                    "nama_kegiatan": "Lomba Maba 2026",
                    "tempat_pelaksanaan": "Kendari",
                    "waktu_kegiatan": "2026-09-01",
                    "prestasi_diraih": "Finalis",
                    "nama_pembimbing": "Dosen PA",
                    "link_bukti_keikutsertaan": "https://drive.google.com/maba26",
                },
                follow_redirects=False,
            )
            assert r_pp.status_code == 303, r_pp.text
            res_p = c_pub.get(f"/api/maba-form?token={tok_p}").json()["maba_prestasi_result"]
            assert res_p["status_verifikasi"] == "Menunggu Verifikasi Kajur"
            # Pra-Kuliah rejected on /lapor-prestasi under Pilihan A, and year < angkatan rejected
            r_pp_pra = c_pub.post(
                "/api/lapor-prestasi/submit",
                data={
                    "csrf": c_pub.get(f"/api/lapor-prestasi?token={tok_p}").json()["csrf"],
                    "token": tok_p,
                    "nim": "E1E126099",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2026",
                    "jenjang_prestasi": "Saat SMA",
                    "semester": "0",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Provinsi",
                    "nama_kegiatan": "OSN SMA Informatika",
                    "tempat_pelaksanaan": "Kendari",
                    "waktu_kegiatan": "2025-04-10",
                    "prestasi_diraih": "Juara 2",
                },
                follow_redirects=False,
            )
            assert r_pp_pra.status_code == 400
            r_pp_bad_year = c_pub.post(
                "/api/lapor-prestasi/submit",
                data={
                    "csrf": c_pub.get(f"/api/lapor-prestasi?token={tok_p}").json()["csrf"],
                    "token": tok_p,
                    "nim": "E1E126099",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2026",
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "1",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Nasional",
                    "nama_kegiatan": "Lomba Tahun Sebelum Angkatan",
                    "tempat_pelaksanaan": "Kendari",
                    "waktu_kegiatan": "2025-04-10",
                    "prestasi_diraih": "Juara 2",
                },
                follow_redirects=False,
            )
            assert r_pp_bad_year.status_code == 400
            # No evidence submitted -> 400
            r_pp_no_ev = c_pub.post(
                "/api/lapor-prestasi/submit",
                data={
                    "csrf": c_pub.get(f"/api/lapor-prestasi?token={tok_p}").json()["csrf"],
                    "token": tok_p,
                    "nim": "E1E126099",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2026",
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "1",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Nasional",
                    "nama_kegiatan": "Lomba Tanpa Bukti",
                    "tempat_pelaksanaan": "Kendari",
                    "waktu_kegiatan": "2026-05-10",
                    "prestasi_diraih": "Juara 2",
                },
                follow_redirects=False,
            )
            assert r_pp_no_ev.status_code == 400
            # Both PDF upload + URL link stored together without overwriting each other (test on active student via Semua Mahasiswa TI invite)
            r_pp_both = c_pub.post(
                "/api/lapor-prestasi/submit",
                data={
                    "csrf": c_pub.get(f"/api/lapor-prestasi?token={tok_p}").json()["csrf"],
                    "token": tok_p,
                    "nim": st_nim,
                    "nama_lengkap": st_name,
                    "angkatan": str(st_cohort),
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "4",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Nasional",
                    "nama_kegiatan": "Lomba PDF Plus Link",
                    "tempat_pelaksanaan": "Kendari",
                    "waktu_kegiatan": "2026-06-10",
                    "prestasi_diraih": "Juara 1",
                    "link_bukti_keikutsertaan": "https://drive.google.com/pdfpluslink",
                },
                files={"file_bukti_keikutsertaan": ("bukti.pdf", b"%PDF-1.4\n%%EOF\n", "application/pdf")},
                follow_redirects=False,
            )
            assert r_pp_both.status_code == 303, r_pp_both.text
            both_rows = c_kj.get("/api/prestasi-detail?q=Lomba+PDF+Plus+Link").json()["topic3_prestasi"]["rows"]
            assert len(both_rows) == 1
            assert both_rows[0]["tautan_bukti"] == "https://drive.google.com/pdfpluslink"
            assert str(both_rows[0]["bukti_keikutsertaan"]).startswith("BK_") and str(both_rows[0]["bukti_keikutsertaan"]).endswith(".pdf")
            assert c_kj.get(f"/topic3-uploads/{both_rows[0]['bukti_keikutsertaan']}").status_code == 200
            assert c_pub.post(
                "/api/maba-form/submit",
                data={
                    "csrf": c_pub.get(f"/api/maba-form?token={tok_p}").json()["csrf"],
                    "token": tok_p,
                    "nim": "E1E127055",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2027",
                    "minat": "Python",
                },
            ).status_code == 400

            # Close tokens -> public forms blocked
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            assert c_kj.post("/api/minat/invite/toggle", data={"csrf": cs_k, "token": tok_m, "is_active": "0"}, follow_redirects=False).status_code == 303
            assert c_pub.get(f"/api/maba-form?token={tok_m}").json()["invite_closed"] is True
            r_close_p = c_kj.post("/api/minat/invite/close-all", data={"csrf": cs_k, "form_mode": "prestasi"}, follow_redirects=False)
            assert r_close_p.status_code == 303 and r_close_p.headers["location"].endswith("/prestasi-detail")
            assert c_pub.get(f"/api/maba-form?token={tok_p}").json()["invite_closed"] is True
            print("PASS Public invites split cleanly (minat-only & prestasi-only without tabs)")

            # 6. Catalog & TF-IDF model rules (Stage 1 + Stage 2)
            from backend.app.modules.minat_prestasi.service import analyze_interest_tfidf, tokenize

            # Kata umum sendirian tidak boleh memicu rekomendasi
            for gw in ["ai", "informatika", "jaringan", "matematika", "sains", "visual", "komunikasi", "masyarakat", "aplikasi"]:
                assert analyze_interest_tfidf(gw, "")["recommendations"] == [], gw

            # Kata utuh sinonim ("webinar" tidak pecah jadi "website", "mendesain" tidak pecah jadi "design")
            assert "website" not in tokenize("webinar nasional")[0]
            assert "design" not in tokenize("mendesain poster")[0]

            # Klausa penyelenggara ("HMJ Kimia") tidak memicu HMJ, sedangkan "Olimpiade Kimia" tetap masuk sains/riset
            res_org = analyze_interest_tfidf(
                "Fotografi",
                "Juara 1 Lomba Fotografi Sains yang Diselenggarakan oleh COMIC SAINS HMJ KIMIA UHO 2020",
            )
            assert all(x["kind"] != "Organisasi" for x in res_org["recommendations"])
            assert any("Foto" in x["name"] or "PDP" in x["name"] for x in res_org["recommendations"]), res_org
            assert "kimia" in tokenize("Juara 1 Olimpiade Kimia Nasional")[0]

            # OSNK Informatika mengarah ke Pemrograman Kompetitif; peringkat kelas & cerdas cermat hanya sinyal lemah
            res_osnk = analyze_interest_tfidf("OSIS organisasi", "Lolos OSNK Informatika 2025")
            assert res_osnk["recommendations"][0]["kind"] in ("Lomba", "UKM")
            assert any("Pemrograman" in x["name"] or "ICPC" in x["name"] for x in res_osnk["recommendations"]), res_osnk
            res_weak = analyze_interest_tfidf("", "Masuk peringkat 5 besar di kelas; Juara cerdas cermat")
            assert all(x["score"] <= 28.0 for x in res_weak["recommendations"]), res_weak

            # Pencarian kata utuh: "ai" tidak mencocokkan "sains" (active student)
            r_ai = c_kj.post(
                "/api/minat/admin/save",
                data={"csrf": cs_k, "mode": "create", "nim": act_m_nim, "nama": act_m_name, "angkatan": act_m_coh, "minat": "Fotografi Sains"},
                follow_redirects=False,
            )
            assert r_ai.status_code == 303
            ai_hits = c_kj.get("/api/minat-bakat?q=ai").json()["topic3"]["records"]
            assert all(x["nim"] != act_m_nim for x in ai_hits), ai_hits
            sains_hits = c_kj.get("/api/minat-bakat?q=sains").json()["topic3"]["records"]
            assert any(x["nim"] == act_m_nim for x in sains_hits), sains_hits
            print("PASS Catalog divisions, whole-word rules, organizer stripping & HMJ separation")

            # Stage 1 check: inactive students hidden everywhere while DB rows preserved
            if inact_stu:
                in_nim = inact_stu["nim"]
                in_adv = inact_stu.get("pembimbing_akademik") or ""
                cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
                c_kj.post(
                    "/api/minat/admin/save",
                    data={"csrf": cs_k, "mode": "create", "nim": in_nim, "nama_mahasiswa": inact_stu["nama_mahasiswa"], "angkatan": str(inact_stu["angkatan"]), "minat": "Robotics InactiveTest"},
                    follow_redirects=False,
                )
                cs_k = c_kj.get("/api/prestasi-detail").json()["csrf"]
                c_kj.post(
                    "/api/prestasi-bukti/admin/create",
                    data={
                        "csrf": cs_k,
                        "nim": in_nim,
                        "nama_mahasiswa": inact_stu["nama_mahasiswa"],
                        "angkatan": str(inact_stu["angkatan"]),
                        "jenjang_prestasi": "Saat Kuliah",
                        "semester": "2",
                        "jenis_prestasi": "Akademik",
                        "tingkat": "Nasional",
                        "nama_kegiatan": "Lomba Nonaktif Tersembunyi",
                        "tempat_pelaksanaan": "Kendari",
                        "waktu_kegiatan": "2025-05-01",
                        "prestasi_diraih": "Juara 1",
                        "status_verifikasi": "Menunggu Verifikasi Kajur",
                        "link_bukti_keikutsertaan": "https://drive.google.com/inact",
                    },
                    follow_redirects=False,
                )
                with db.connect() as conn:
                    assert conn.execute("SELECT 1 FROM topic3_minat WHERE nim=?", (in_nim,)).fetchone() is not None
                    assert conn.execute("SELECT 1 FROM topic3_prestasi WHERE nim=? AND nama_kegiatan='Lomba Nonaktif Tersembunyi'", (in_nim,)).fetchone() is not None
                assert c_kj.get(f"/api/minat-bakat?q={in_nim}").json()["topic3"]["records"] == []
                assert in_nim not in c_kj.get(f"/api/minat/export?q={in_nim}").text
                assert c_kj.get("/api/prestasi-detail?q=Lomba+Nonaktif+Tersembunyi").json()["topic3_prestasi"]["rows"] == []
                assert "Lomba Nonaktif Tersembunyi" not in c_kj.get("/api/prestasi-bukti/export?q=Lomba+Nonaktif+Tersembunyi").text
                det_in = c_kj.get(f"/api/detail/{in_nim}").json().get("detail_360") or {}
                assert det_in.get("minat") is None and det_in.get("prestasi_berkas") == []
                if in_adv:
                    d_hit = next((x for x in creds if x[0] == "dosen" and x[1].casefold() == in_adv.casefold()), None)
                    if d_hit:
                        with TestClient(portal.app, base_url="http://localhost") as c_dsn:
                            _login(c_dsn, "dosen", d_hit[1], d_hit[2])
                            mb_rows = c_dsn.get("/api/minat-bimbingan").json().get("interest_rows") or []
                            assert all(x["nim"] != in_nim for x in mb_rows)
                            pr_d = c_dsn.get("/api/prestasi").json()
                            assert all(x["nim"] != in_nim for x in (pr_d.get("achievements") or []))
                            assert all(x["nim"] != in_nim for x in (pr_d.get("topic3_prestasi_items") or []))
                print("PASS Stage 1 active student filter across recap, detail, CSV, PA & bimbingan")

            # Stage 2 check: SMA vs Kuliah never mixed on /minat-bakat, /prestasi-detail, /prestasi-saya, /detail/{nim}
            with db.connect() as conn:
                conn.execute(
                    """INSERT OR REPLACE INTO topic3_minat(nim, nama_mahasiswa, angkatan, keyword_minat, prestasi_sma, kategori_utama, skor_kecocokan, sumber_input, updated_at)
                       VALUES(?, ?, ?, 'Web React', 'Juara 1 OSN Informatika SMA; Juara 2 LKS Web', 'RPL', 60.0, 'Uji Stage 2', '2026-01-01')""",
                    (st_nim, st_name, st_cohort),
                )
                conn.execute(
                    """INSERT INTO topic3_prestasi(nim, nama_mahasiswa, angkatan, tahun, jenjang_prestasi, jenis_prestasi, tingkat, nama_kegiatan, tempat_pelaksanaan, waktu_kegiatan, prestasi_diraih, status_verifikasi, created_at)
                       VALUES(?, ?, ?, 2023, 'Saat SMA', 'Akademik', 'Provinsi', 'Lomba Lama Saat SMA', 'Kendari', '2023-05-01', 'Juara 1', 'Tercatat (Pra-Kuliah)', '2023-05-01T00:00:00Z')""",
                    (st_nim, st_name, st_cohort),
                )
                conn.execute(
                    """INSERT INTO topic3_prestasi(nim, nama_mahasiswa, angkatan, tahun, jenjang_prestasi, jenis_prestasi, tingkat, nama_kegiatan, tempat_pelaksanaan, waktu_kegiatan, prestasi_diraih, status_verifikasi, tautan_bukti, created_at)
                       VALUES(?, ?, ?, 2026, 'Saat Kuliah', 'Akademik', 'Nasional', 'GEMASTIK Kuliah Uji', 'UI Depok', '2026-08-10', 'Finalis', 'Terverifikasi Kajur', 'https://drive.google.com/gemastik-s2', '2026-08-10T00:00:00Z')""",
                    (st_nim, st_name, st_cohort),
                )
                conn.commit()
            mb_s2 = c_kj.get(f"/api/minat-bakat?q={st_nim}").json()["topic3"]["records"][0]
            assert len(mb_s2["prestasi_kuliah"]) >= 1 and all(x["jenjang_prestasi"] == "Saat Kuliah" for x in mb_s2["prestasi_kuliah"])
            assert all(x["jenjang_prestasi"] != "Saat Kuliah" for x in mb_s2["prestasi_pra_kuliah"])
            assert len(mb_s2["prestasi_sma_items"]) == 2
            pd_s2 = c_kj.get(f"/api/prestasi-detail?q={st_nim}").json()["topic3_prestasi"]["rows"]
            assert all(x["jenjang_prestasi"] == "Saat Kuliah" for x in pd_s2)
            assert all(x["nama_kegiatan"] != "Lomba Lama Saat SMA" for x in pd_s2)
            det_s2 = c_kj.get(f"/api/detail/{st_nim}").json()["detail_360"]
            assert all(x["jenjang_prestasi"] == "Saat Kuliah" for x in det_s2["prestasi_berkas"])
            assert any(x["nama_kegiatan"] == "Lomba Lama Saat SMA" for x in det_s2["prestasi_pra_berkas"])
            print("PASS Stage 2 SMA vs Kuliah separation")

            # Stage 3 check: KPI verified-only + filter-synced + CSV parity (columns, order, view modes)
            import csv as csv_mod
            import io as io_mod

            cs_k = c_kj.get("/api/prestasi-detail").json()["csrf"]
            c_kj.post(
                "/api/prestasi-bukti/admin/create",
                data={
                    "csrf": cs_k,
                    "nim": st_nim,
                    "nama_mahasiswa": st_name,
                    "angkatan": str(st_cohort),
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "4",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Internasional",
                    "nama_kegiatan": "ICPC Menunggu KPI Uji",
                    "tempat_pelaksanaan": "Jakarta",
                    "waktu_kegiatan": "2026-09-01",
                    "prestasi_diraih": "Juara 1",
                    "status_verifikasi": "Menunggu Verifikasi Kajur",
                    "link_bukti_keikutsertaan": "https://drive.google.com/icpc-wait",
                },
                follow_redirects=False,
            )
            kpi_wait = c_kj.get("/api/prestasi-detail?q=ICPC+Menunggu+KPI+Uji").json()["topic3_prestasi"]["kpi"]
            assert kpi_wait["menunggu"] == 1 and kpi_wait["juara_utama"] == 0 and kpi_wait["intl"] == 0 and kpi_wait["mhs_berprestasi"] == 0

            csv_mhs_txt = c_kj.get("/api/prestasi-bukti/export?view=mahasiswa&sort=nama_asc&status=Terverifikasi").text.lstrip("\ufeff")
            rows_csv_mhs = list(csv_mod.reader(io_mod.StringIO(csv_mhs_txt)))
            pd_ver_mhs = c_kj.get("/api/prestasi-detail?view=mahasiswa&sort=nama_asc&status=Terverifikasi").json()["topic3_prestasi"]["student_rows"]
            assert rows_csv_mhs[0] == ["Nama", "NIM", "Angkatan", "Prestasi", "Tingkat", "Berkas Bukti", "Status"]
            assert [r[1] for r in rows_csv_mhs[1:]] == [x["nim"] for x in pd_ver_mhs]

            csv_lap_txt = c_kj.get("/api/prestasi-bukti/export?view=laporan&sort=nama_desc").text.lstrip("\ufeff")
            rows_csv_lap = list(csv_mod.reader(io_mod.StringIO(csv_lap_txt)))
            pd_lap = c_kj.get("/api/prestasi-detail?view=laporan&sort=nama_desc").json()["topic3_prestasi"]["rows"]
            assert rows_csv_lap[0] == ["Nama", "NIM", "Angkatan", "Kegiatan", "Tingkat", "Berkas Bukti", "Status"]
            assert len(rows_csv_lap) - 1 == len(pd_lap)

            mb_filt = c_kj.get(f"/api/minat-bakat?year={st_cohort}&sort=nama_asc").json()["topic3"]
            assert mb_filt["kpi"]["mhs_count"] == len(mb_filt["records"])
            csv_minat_txt = c_kj.get(f"/api/minat/export?year={st_cohort}&sort=nama_asc").text.lstrip("\ufeff")
            rows_csv_minat = list(csv_mod.reader(io_mod.StringIO(csv_minat_txt)))
            assert rows_csv_minat[0][:5] == ["Nama", "NIM", "Angkatan", "No. WA", "Minat"]
            assert [r[1] for r in rows_csv_minat[1:]] == [x["nim"] for x in mb_filt["records"]]
            print("PASS Stage 3 KPI verified-only + filter sync + CSV exact parity")

            # Stage 5 check: duplicate reject, future/invalid date reject, verified evidence+tempat required, '-' rejected, strict name match, tempat search
            cs_k = c_kj.get("/api/prestasi-detail").json()["csrf"]
            # Duplicate report rejected
            dup_r = c_kj.post(
                "/api/prestasi-bukti/admin/create",
                data={
                    "csrf": cs_k, "nim": st_nim, "nama_mahasiswa": st_name, "angkatan": str(st_cohort),
                    "jenjang_prestasi": "Saat Kuliah", "semester": "4", "jenis_prestasi": "Akademik", "tingkat": "Internasional",
                    "nama_kegiatan": "ICPC Menunggu KPI Uji", "tempat_pelaksanaan": "Jakarta", "waktu_kegiatan": "2026-09-01",
                    "prestasi_diraih": "Juara 1", "status_verifikasi": "Menunggu Verifikasi Kajur",
                    "link_bukti_keikutsertaan": "https://drive.google.com/icpc-dup",
                },
                follow_redirects=False,
            )
            assert dup_r.status_code == 400
            # Future & invalid date rejected
            for bad_dt in ("2029-05-01", "2026-02-30", "2099"):
                bad_r = c_kj.post(
                    "/api/prestasi-bukti/admin/create",
                    data={
                        "csrf": cs_k, "nim": st_nim, "nama_mahasiswa": st_name, "angkatan": str(st_cohort),
                        "jenjang_prestasi": "Saat Kuliah", "semester": "4", "jenis_prestasi": "Akademik", "tingkat": "Nasional",
                        "nama_kegiatan": f"Lomba BadDate {bad_dt}", "tempat_pelaksanaan": "Kendari", "waktu_kegiatan": bad_dt,
                        "prestasi_diraih": "Medali Emas", "status_verifikasi": "Menunggu Verifikasi Kajur",
                        "link_bukti_keikutsertaan": "https://drive.google.com/baddate",
                    },
                    follow_redirects=False,
                )
                assert bad_r.status_code == 400, bad_dt
            # Terverifikasi without evidence or with placeholder tempat rejected
            assert c_kj.post(
                "/api/prestasi-bukti/admin/create",
                data={
                    "csrf": cs_k, "nim": st_nim, "nama_mahasiswa": st_name, "angkatan": str(st_cohort),
                    "jenjang_prestasi": "Saat Kuliah", "semester": "4", "jenis_prestasi": "Akademik", "tingkat": "Nasional",
                    "nama_kegiatan": "Terverifikasi Tanpa Bukti", "tempat_pelaksanaan": "Kendari", "waktu_kegiatan": "2026-04-01",
                    "prestasi_diraih": "Medali Emas", "status_verifikasi": "Terverifikasi Kajur",
                },
                follow_redirects=False,
            ).status_code == 400
            assert c_kj.post(
                "/api/prestasi-bukti/admin/create",
                data={
                    "csrf": cs_k, "nim": st_nim, "nama_mahasiswa": st_name, "angkatan": str(st_cohort),
                    "jenjang_prestasi": "Saat Kuliah", "semester": "4", "jenis_prestasi": "Akademik", "tingkat": "Nasional",
                    "nama_kegiatan": "Terverifikasi Tempat Dash", "tempat_pelaksanaan": "-", "waktu_kegiatan": "2026-04-01",
                    "prestasi_diraih": "Medali Emas", "status_verifikasi": "Terverifikasi Kajur",
                    "link_bukti_keikutsertaan": "https://drive.google.com/ok",
                },
                follow_redirects=False,
            ).status_code == 400
            # Search includes tempat_pelaksanaan ('UI Depok' on GEMASTIK Kuliah Uji)
            assert any(r["nama_kegiatan"] == "GEMASTIK Kuliah Uji" for r in c_kj.get("/api/prestasi-detail?q=Depok").json()["topic3_prestasi"]["rows"])
            # Reject '-' on Minat & tighten single-token name mismatch on public invite
            assert c_kj.post("/api/minat/admin/save", data={"csrf": cs_k, "mode": "create", "nim": act_m_nim, "minat": "-"}, follow_redirects=False).status_code == 400
            cs_inv2 = c_kj.get("/api/minat-bakat").json()["csrf"]
            c_kj.post("/api/minat/invite", data={"csrf": cs_inv2, "target_scope": "Semua Mahasiswa TI", "form_mode": "minat", "label": "StrictName"}, follow_redirects=False)
            tok_strict = c_kj.get("/api/minat-bakat").json()["topic3"]["invites"][0]["token"]
            first_word = st_name.split()[0]
            r_strict = c_pub.post(
                "/api/isi-minat/submit",
                data={"csrf": c_pub.get(f"/api/isi-minat?token={tok_strict}").json()["csrf"], "token": tok_strict, "nim": st_nim, "nama_lengkap": f"{first_word} PalsuXYZ", "angkatan": str(st_cohort), "minat": "Web React"},
                follow_redirects=False,
            )
            assert r_strict.status_code == 400
            print("PASS Stage 5 validations, duplicate guard, future/invalid date reject & strict name match")

            # Stage 6 check: minat_bimbingan provides human-readable top_keyword_labels without raw '#'
            _, d_id, d_pw = next(x for x in creds if x[0] == "dosen")
            with TestClient(portal.app, base_url="http://localhost") as c_d6:
                _login(c_d6, "dosen", d_id, d_pw)
                mb_rows_6 = c_d6.get("/api/minat-bimbingan").json().get("interest_rows") or []
                assert all("top_keyword_labels" in x and "status_mahasiswa" in x for x in mb_rows_6)
            mb_nim_asc = [x["nim"] for x in c_kj.get("/api/minat-bakat?sort=nim_asc").json()["topic3"]["records"]]
            assert mb_nim_asc == sorted(mb_nim_asc, key=str.casefold)
            mb_nim_desc = [x["nim"] for x in c_kj.get("/api/minat-bakat?sort=nim_desc").json()["topic3"]["records"]]
            assert mb_nim_desc == sorted(mb_nim_desc, key=str.casefold, reverse=True)
            pd_nim_asc = [x["nim"] for x in c_kj.get("/api/prestasi-detail?view=laporan&sort=nim_asc").json()["topic3_prestasi"]["rows"]]
            assert pd_nim_asc == sorted(pd_nim_asc, key=str.casefold)
            assert c_kj.get("/api/prestasi-detail").json()["topic3_prestasi"]["view_mode"] == "laporan"
            print("PASS Stage 6 advisor keyword labels & payload consistency")

            # 7. Student top3 Lomba & UKM (Stage D) + Kajur chart separation (Stage B)
            t3_b = c_kj.get("/api/minat-bakat").json()["topic3"]
            assert "popular_lomba_1" in t3_b and "popular_ukm_1" in t3_b
            assert all(2023 <= int(x["angkatan"]) <= 2026 for x in t3_b["records"])
            assert all(2023 <= int(y) <= 2026 for y in t3_b["years"])
            assert all(x["term"] not in {"osis", "pramuka", "pmr", "mpk", "organisasi"} for x in (t3_b.get("popular_interests") or []))
            _, m_id, m_pw = next(x for x in creds if x[0] == "mahasiswa")
            with TestClient(portal.app, base_url="http://localhost") as c_mhs:
                _login(c_mhs, "mahasiswa", m_id, m_pw)
                ms_ctx = c_mhs.get("/api/minat-saya").json()["topic3"]["minat"]
                assert ms_ctx is None or ("lomba_top3" in ms_ctx and "ukm_top3" in ms_ctx)
            print("PASS Stage B Kajur chart separation & Stage D student top3 payloads")

            # 8. Separate Alumni Archive views & CSV exports (Prestasi 2017-2021 + Minat 2022)
            pr_ar = c_kj.get("/api/prestasi-detail?view=alumni").json()["topic3_prestasi"]
            assert pr_ar["view_mode"] == "alumni" and pr_ar["alumni_total"] == 52 and len(pr_ar["alumni_rows"]) == 52
            ar_by_nim = {r["nim"]: r["nama_mahasiswa"] for r in pr_ar["alumni_rows"]}
            assert ar_by_nim.get("E1E119039") == "Abdullah Al Hayad Arafah"
            assert "E1E115049" in ar_by_nim and "E1E15049" not in ar_by_nim
            assert pr_ar["kpi"]["all_count"] == len(pr_ar["rows"])
            exp_pr_ar = c_kj.get("/prestasi-bukti/export?view=alumni")
            assert exp_pr_ar.status_code == 200 and "arsip-prestasi-alumni-2017-2021.csv" in (exp_pr_ar.headers.get("content-disposition") or "")
            assert len(list(csv.reader(io.StringIO(exp_pr_ar.text.lstrip("\ufeff"))))) == 53

            mb_ar = c_kj.get("/api/minat-bakat?view=alumni").json()["topic3"]
            assert mb_ar["view_mode"] == "alumni" and mb_ar["alumni_total"] == 147 and len(mb_ar["alumni_records"]) == 147
            assert all(2023 <= int(x["angkatan"]) <= 2026 for x in mb_ar["records"])
            exp_mb_ar = c_kj.get("/minat/export?view=alumni")
            assert exp_mb_ar.status_code == 200 and "arsip-minat-2022-ti-uho.csv" in (exp_mb_ar.headers.get("content-disposition") or "")
            assert len(list(csv.reader(io.StringIO(exp_mb_ar.text.lstrip("\ufeff"))))) == 148
            print("PASS Alumni archive separation & CSV exports (Prestasi 2017-2021 + Minat 2022)")

            # 9. Pendataan Beasiswa submenu (/beasiswa + /beasiswa-saya + CSV import/export)
            cs_b = c_kj.get("/api/beasiswa").json()["csrf"]
            r_bsw = c_kj.post(
                "/api/beasiswa/save",
                data={"csrf": cs_b, "mode": "create", "nim": st_nim, "nama_mahasiswa": st_name, "nama_beasiswa": "KIP-Kuliah", "penyelenggara": "Kemendikbudristek", "tahun_mulai": "2024", "tahun_selesai": "2028", "besaran_per_tahun": "4800000"},
                follow_redirects=False,
            )
            assert r_bsw.status_code in (200, 303)
            b_ctx = c_kj.get("/api/beasiswa").json()["topic3_beasiswa"]
            assert b_ctx["kpi"]["total"] == 1 and b_ctx["kpi"]["total_besaran"] == 4800000
            bid = b_ctx["rows"][0]["id"]
            c_kj.post(
                "/api/beasiswa/save",
                data={"csrf": cs_b, "mode": "edit", "id": str(bid), "nim": st_nim, "nama_mahasiswa": st_name, "nama_beasiswa": "Beasiswa Bank Indonesia", "penyelenggara": "Bank Indonesia", "tahun_mulai": "2025", "tahun_selesai": "2027", "besaran_per_tahun": "12000000"},
                follow_redirects=False,
            )
            b_ed = c_kj.get("/api/beasiswa").json()["topic3_beasiswa"]["rows"][0]
            assert b_ed["nama_beasiswa"] == "Beasiswa Bank Indonesia" and b_ed["besaran_per_tahun"] == 12000000
            exp_b = c_kj.get("/api/beasiswa/export")
            assert exp_b.status_code == 200 and "Nama Beasiswa" in exp_b.text and "Beasiswa Bank Indonesia" in exp_b.text
            # Inactive student must be hidden from Kajur /beasiswa recap
            if inact_stu:
                c_kj.post(
                    "/api/beasiswa/save",
                    data={"csrf": cs_b, "mode": "create", "nim": in_nim, "nama_mahasiswa": inact_stu.get("nama_mahasiswa", in_nim), "nama_beasiswa": "Beasiswa Lama", "penyelenggara": "UHO", "tahun_mulai": "2020", "tahun_selesai": "2022", "besaran_per_tahun": "3000000"},
                    follow_redirects=False,
                )
                assert all(x["nim"] != in_nim for x in c_kj.get("/api/beasiswa").json()["topic3_beasiswa"]["rows"])
            with TestClient(portal.app, base_url="http://localhost") as c_mhs_b:
                _login(c_mhs_b, "mahasiswa", m_id, m_pw)
                cs_mb = c_mhs_b.get("/api/beasiswa-saya").json()["csrf"]
                c_mhs_b.post(
                    "/api/beasiswa-saya/save",
                    data={"csrf": cs_mb, "mode": "create", "nama_beasiswa": "Beasiswa PPA", "penyelenggara": "Kemendikbud", "tahun_mulai": "2025", "tahun_selesai": "", "besaran_per_tahun": "2400000"},
                    follow_redirects=False,
                )
                ms_b_rows = c_mhs_b.get("/api/beasiswa-saya").json()["topic3_beasiswa"]["rows"]
                assert any(x["nama_beasiswa"] == "Beasiswa PPA" for x in ms_b_rows)
            print("PASS Pendataan Beasiswa CRUD, active filter, student submit & CSV export")

            # 10. CRUD + CSV Import on Arsip Alumni (Minat & Prestasi) + isolation from active clear-all
            cs_ar = c_kj.get("/api/minat-bakat?view=alumni").json()["csrf"]
            c_kj.post(
                "/api/minat/arsip/save",
                data={"csrf": cs_ar, "mode": "create", "nim": "E1E121099", "nama_mahasiswa": "Alumni Uji Arsip", "angkatan": "2021", "status_mahasiswa": "Lulus", "no_hp": "085200001234", "minat": "Web Development", "prestasi_sma": "Juara 1 Web"},
                follow_redirects=False,
            )
            ar_m = c_kj.get("/api/minat-bakat?view=alumni").json()["topic3"]["alumni_records"]
            assert any(x["nim"] == "E1E121099" and x["nama"] == "Alumni Uji Arsip" for x in ar_m)
            c_kj.post("/api/minat/arsip/delete", data={"csrf": cs_ar, "nim": "E1E121099"}, follow_redirects=False)
            assert all(x["nim"] != "E1E121099" for x in c_kj.get("/api/minat-bakat?view=alumni").json()["topic3"]["alumni_records"])

            c_kj.post(
                "/api/prestasi-alumni/save",
                data={"csrf": cs_ar, "mode": "create", "nim": "E1E118099", "nama_mahasiswa": "Alumni Prestasi Uji", "angkatan": "2018", "tahun": "2020", "jenis_prestasi": "Akademik", "tingkat": "Nasional", "nama_kegiatan": "Lomba Uji Arsip", "prestasi_diraih": "Juara 2", "bukti_keikutsertaan": "https://drive.google.com/"},
                follow_redirects=False,
            )
            ar_p = c_kj.get("/api/prestasi-detail?view=alumni").json()["topic3_prestasi"]["alumni_rows"]
            hit_p = next(x for x in ar_p if x["nim"] == "E1E118099")
            c_kj.post(
                "/api/prestasi-alumni/save",
                data={"csrf": cs_ar, "mode": "edit", "id": str(hit_p["id"]), "nim": "E1E118099", "nama_mahasiswa": "Alumni Prestasi Edited", "angkatan": "2018", "tahun": "2020", "jenis_prestasi": "Akademik", "tingkat": "Internasional", "nama_kegiatan": "Lomba Uji Arsip", "prestasi_diraih": "Juara 1", "bukti_keikutsertaan": "https://drive.google.com/"},
                follow_redirects=False,
            )
            hit_p2 = next(x for x in c_kj.get("/api/prestasi-detail?view=alumni").json()["topic3_prestasi"]["alumni_rows"] if x["id"] == hit_p["id"])
            assert hit_p2["nama_mahasiswa"] == "Alumni Prestasi Edited" and hit_p2["tingkat"] == "Internasional"
            c_kj.post(f"/api/prestasi-alumni/{hit_p['id']}/delete", data={"csrf": cs_ar}, follow_redirects=False)
            # Clear active prestasi must NOT wipe Arsip Alumni
            c_kj.post("/api/prestasi-bukti/admin-clear-all", data={"csrf": cs_ar, "confirm_text": "HAPUS"}, follow_redirects=False)
            assert c_kj.get("/api/prestasi-detail?view=alumni").json()["topic3_prestasi"]["alumni_total"] == 52
            print("PASS Arsip Alumni CRUD, CSV import routes & isolation from active clear-all")
    finally:
        _TMP_DIR.cleanup()


if __name__ == "__main__":
    run()
