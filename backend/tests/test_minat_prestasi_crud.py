"""End-to-end verification for Topik 3 Admin/Kajur CRUD, CSV import, and public invite forms."""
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

            # 1. Minat Admin/Kajur CRUD (new cohort 2027 NIM outside students)
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            r = c_kj.post(
                "/api/minat/admin/save",
                data={
                    "csrf": cs_k,
                    "mode": "create",
                    "nim": "E1E127001",
                    "nama_mahasiswa": "Maba Angkatan 27",
                    "angkatan": "2027",
                    "no_hp": "081234567890",
                    "minat": "Python, Machine Learning, Desain Poster",
                    "prestasi_sma": "Juara 1 Poster SMA",
                },
                follow_redirects=False,
            )
            assert r.status_code == 303, r.text

            mb = c_kj.get("/api/minat-bakat?q=E1E127001").json()["topic3"]
            assert len(mb["records"]) == 1 and mb["records"][0]["angkatan"] == 2027
            assert "Juara 1 Poster SMA" in mb["records"][0]["prestasi_sma"]

            # Update + stopword-only input keeps record stored
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            r = c_kj.post(
                "/api/minat/admin/save",
                data={
                    "csrf": cs_k,
                    "mode": "edit",
                    "orig_nim": "E1E127001",
                    "nim": "E1E127001",
                    "nama_mahasiswa": "Maba 27 Revisi",
                    "angkatan": "2027",
                    "no_hp": "081234567899",
                    "minat": "belajar",
                    "prestasi_sma": "",
                },
                follow_redirects=False,
            )
            assert r.status_code == 303
            mb = c_kj.get("/api/minat-bakat?q=E1E127001").json()["topic3"]
            assert mb["records"][0]["minat"] == "belajar"
            assert mb["records"][0]["recommendations"] == []

            # Delete Minat row
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            r = c_kj.post("/api/minat/admin/delete", data={"csrf": cs_k, "nim": "E1E127001"}, follow_redirects=False)
            assert r.status_code == 303
            assert c_kj.get("/api/minat-bakat?q=E1E127001").json()["topic3"]["records"] == []
            print("PASS Minat CRUD Kajur/Admin (create, edit, stopword preservation, delete)")

            # 2. Import CSV Minat supports out-of-students NIMs (e.g. MABA-2026-001, E1E127009)
            sample_minat_csv = (
                "nim,nama_mahasiswa,angkatan,no_hp,minat,prestasi_sma\n"
                "MABA-2026-001,Ahmad Contoh,2026,082277841609,\"Kecerdasan Buatan, Jaringan\",-\n"
                "E1E127009,Calon Maba 27,2027,081111111111,\"Web React, Python\",\n"
            ).encode("utf-8")
            cs_a = c_adm.get("/api/minat-bakat").json()["csrf"]
            r_imp = c_adm.post(
                "/api/minat/import-csv",
                data={"csrf": cs_a},
                files={"file": ("minat_test.csv", sample_minat_csv, "text/csv")},
                follow_redirects=False,
            )
            assert r_imp.status_code == 303
            assert len(c_adm.get("/api/minat-bakat?q=MABA-2026-001").json()["topic3"]["records"]) == 1
            assert len(c_adm.get("/api/minat-bakat?q=E1E127009").json()["topic3"]["records"]) == 1
            mb_sug = c_adm.get("/api/minat-bakat").json()["topic3"]["suggest_students"]
            assert any(s["nim"] == "E1E127009" and s["has_minat"] for s in mb_sug)

            # Bulk delete Minat by filtered/selected NIMs
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            r_bd_m = c_kj.post(
                "/api/minat/admin/bulk-delete",
                data={"csrf": cs_k, "nims": "MABA-2026-001, E1E127009"},
                follow_redirects=False,
            )
            assert r_bd_m.status_code == 303
            assert c_kj.get("/api/minat-bakat?q=MABA-2026-001").json()["topic3"]["records"] == []
            assert c_kj.get("/api/minat-bakat?q=E1E127009").json()["topic3"]["records"] == []
            print("PASS Import CSV Minat & Bulk Delete")

            # 3. Prestasi Admin/Kajur CRUD + sync + Import CSV + Delete cleanup
            with db.connect() as conn:
                stu = conn.execute("SELECT nim, cohort FROM students WHERE cohort=2024 LIMIT 1").fetchone()
            st_nim = stu["nim"]

            cs_k = c_kj.get("/api/prestasi-detail").json()["csrf"]
            r_pc = c_kj.post(
                "/api/prestasi-bukti/admin/create",
                data={
                    "csrf": cs_k,
                    "nim": st_nim,
                    "nama_mahasiswa": "Mahasiswa Uji",
                    "angkatan": str(stu["cohort"]),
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
                    "angkatan": str(stu["cohort"]),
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

            # Import CSV Prestasi (including outside-students NIM + template check)
            assert c_kj.get("/api/prestasi-bukti/template-csv").status_code == 200
            csv_p = (
                "nim,nama_mahasiswa,angkatan,semester,tahun,jenjang_prestasi,jenis_prestasi,tingkat,nama_kegiatan,tempat_pelaksanaan,waktu_kegiatan,prestasi_diraih,nama_pembimbing,bukti_keikutsertaan,status_verifikasi\n"
                f"{st_nim},Tester Dalam,2024,3,2026,Saat Kuliah,Akademik,Nasional,PKM Uji Impor,Belmawa,2026,Finalis,Rizal Adi Saputra,https://drive.google.com/test1,Terverifikasi Kajur\n"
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
            assert len(pkm_rows) == 1 and len(catur_rows) == 1

            # Suggestion pool + Bulk delete Prestasi (also cleans synced achievement)
            tp_meta = c_kj.get("/api/prestasi-detail").json()["topic3_prestasi"]
            assert any(s["nim"] == st_nim for s in tp_meta["suggest_students"])
            assert any(a["nama_kegiatan"] == "PKM Uji Impor" for a in tp_meta["suggest_activities"])
            del_ids = f"{pkm_rows[0]['id']},{catur_rows[0]['id']}"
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
            cs_k = c_kj.get("/api/minat-bakat").json()["csrf"]
            r_inv_m = c_kj.post(
                "/api/minat/invite",
                data={
                    "csrf": cs_k,
                    "target_scope": "Mahasiswa Baru 2027",
                    "form_mode": "minat",
                    "label": "Formulir Minat Maba 2027",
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
                    "nim": "E1E127055",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2027",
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
                    "nim": "E1E127055",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2027",
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "1",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Nasional",
                    "nama_kegiatan": "Seharusnya Ditolak",
                    "tempat_pelaksanaan": "Kendari",
                    "waktu_kegiatan": "2027-09-01",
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
                    "nim": "E1E127055",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2027",
                    "no_hp": "085212345678",
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "1",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Nasional",
                    "nama_kegiatan": "Lomba Maba 2027",
                    "tempat_pelaksanaan": "Kendari",
                    "waktu_kegiatan": "2027-09-01",
                    "prestasi_diraih": "Finalis",
                    "nama_pembimbing": "Dosen PA",
                    "link_bukti_keikutsertaan": "https://drive.google.com/maba27",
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
                    "nim": "E1E127055",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2027",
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
                    "nim": "E1E127055",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2027",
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
                    "nim": "E1E127055",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2027",
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "1",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Nasional",
                    "nama_kegiatan": "Lomba Tanpa Bukti",
                    "tempat_pelaksanaan": "Kendari",
                    "waktu_kegiatan": "2027-05-10",
                    "prestasi_diraih": "Juara 2",
                },
                follow_redirects=False,
            )
            assert r_pp_no_ev.status_code == 400
            # Both PDF upload + URL link stored together without overwriting each other
            r_pp_both = c_pub.post(
                "/api/lapor-prestasi/submit",
                data={
                    "csrf": c_pub.get(f"/api/lapor-prestasi?token={tok_p}").json()["csrf"],
                    "token": tok_p,
                    "nim": "E1E127055",
                    "nama_lengkap": "Calon Maba Tujuh",
                    "angkatan": "2027",
                    "jenjang_prestasi": "Saat Kuliah",
                    "semester": "1",
                    "jenis_prestasi": "Akademik",
                    "tingkat": "Nasional",
                    "nama_kegiatan": "Lomba PDF Plus Link",
                    "tempat_pelaksanaan": "Kendari",
                    "waktu_kegiatan": "2027-06-10",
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

            # Pencarian kata utuh: "ai" tidak mencocokkan "sains"
            r_ai = c_kj.post(
                "/api/minat/admin/save",
                data={"csrf": cs_k, "mode": "create", "nim": "E1E127088", "nama": "Sains Biasa", "angkatan": "2027", "minat": "Fotografi Sains"},
                follow_redirects=False,
            )
            assert r_ai.status_code == 303
            ai_hits = c_kj.get("/api/minat-bakat?q=ai").json()["topic3"]["records"]
            assert all(x["nim"] != "E1E127088" for x in ai_hits), ai_hits
            print("PASS Catalog divisions, whole-word rules, organizer stripping & HMJ separation")

            # 7. Student top3 Lomba & UKM (Stage D) + Kajur chart separation (Stage B)
            t3_b = c_kj.get("/api/minat-bakat").json()["topic3"]
            assert "popular_lomba_1" in t3_b and "popular_ukm_1" in t3_b
            _, m_id, m_pw = next(x for x in creds if x[0] == "mahasiswa")
            with TestClient(portal.app, base_url="http://localhost") as c_mhs:
                _login(c_mhs, "mahasiswa", m_id, m_pw)
                ms_ctx = c_mhs.get("/api/minat-saya").json()["topic3"]["minat"]
                assert ms_ctx is None or ("lomba_top3" in ms_ctx and "ukm_top3" in ms_ctx)
            print("PASS Stage B Kajur chart separation & Stage D student top3 payloads")
    finally:
        _TMP_DIR.cleanup()


if __name__ == "__main__":
    run()
