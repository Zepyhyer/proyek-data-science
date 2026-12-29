"""Comprehensive automated verification for all 16 Topik 2 V10 revisions across all 4 roles."""
import io
import json
import os
import tempfile
from pathlib import Path

import sys, secrets, traceback
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
tmp=tempfile.TemporaryDirectory()
os.environ.update(TI_MODE='demo',MONITOR_DB=str(Path(tmp.name)/'test_v10.db'))
os.environ.pop('DATABASE_URL',None)
pw=secrets.token_urlsafe(24)
from fastapi.testclient import TestClient
import subprocess

from backend.app.core.advisor_names import KAJUR_OFFICIAL_NAME, KAJUR_OFFICIAL_NIP, canonical_advisor_name
from backend.app.core.database import connect as db, hash_password as hash_pw
from backend.app.core.navigation import NAV



def env_clients():

    db_path = Path(tmp.name) / "test_v10.db"
    os.environ["DATABASE_PATH"] = str(db_path)
    os.environ.pop("DATABASE_URL", None)

    import backend.app.core.config as cfg
    import backend.app.core.database as dbmod
    cfg.DB = db_path
    dbmod.DB = db_path
    dbmod.init()

    import backend.app.main as main_app

    # Prepare deterministic credentials for all 4 roles in isolated temp DB
    with db() as conn:
        kajur_u = conn.execute("SELECT login FROM users WHERE role='kajur' LIMIT 1").fetchone()["login"]
        admin_u = conn.execute("SELECT login FROM users WHERE role='admin' LIMIT 1").fetchone()["login"]
        conn.execute("UPDATE users SET password=? WHERE role='kajur' AND login=?", (hash_pw(pw), kajur_u))
        conn.execute("UPDATE users SET password=? WHERE role='admin' AND login=?", (hash_pw(pw), admin_u))

        # Pick an official PA with active advisees
        pa_row = conn.execute(
            "SELECT advisor, COUNT(*) AS cnt FROM students "
            "WHERE advisor IS NOT NULL AND TRIM(advisor) != '' "
            "GROUP BY advisor ORDER BY cnt DESC LIMIT 1"
        ).fetchone()
        pa_name = pa_row["advisor"]
        dosen_acc = conn.execute(
            "SELECT login, ref FROM users WHERE role='dosen' AND ref=? LIMIT 1",
            (pa_name,),
        ).fetchone()
        if not dosen_acc:
            dosen_acc = conn.execute("SELECT login, ref FROM users WHERE role='dosen' LIMIT 1").fetchone()
            pa_name = dosen_acc["ref"]
        dosen_user = dosen_acc["login"]
        conn.execute("UPDATE users SET password=? WHERE role='dosen' AND login=?", (hash_pw(pw), dosen_user))

        # Pick an active student under this PA
        stu_rows = conn.execute("SELECT nim, data FROM students WHERE advisor=?", (pa_name,)).fetchall()
        stu_nim = None
        for r in stu_rows:
            d = json.loads(r["data"])
            if d.get("status_mahasiswa", "aktif") == "aktif" and r["nim"][4:6]=="24":
                stu_nim = r["nim"]
                break
        assert stu_nim, f"No active student found under {pa_name}"

        existing_stu = conn.execute("SELECT login FROM users WHERE role='mahasiswa' AND ref=? LIMIT 1", (stu_nim,)).fetchone()
        if existing_stu:
            stu_user = existing_stu["login"]
            conn.execute("UPDATE users SET password=? WHERE role='mahasiswa' AND login=?", (hash_pw(pw), stu_user))
        else:
            stu_user = stu_nim.lower()
            conn.execute(
                "INSERT INTO users(role, login, ref, password, local_initial) VALUES ('mahasiswa', ?, ?, ?, 0)",
                (stu_user, stu_nim, hash_pw(pw)),
            )
        conn.commit()

    def login_client(role, username, password, path="/api/login"):
        c = TestClient(main_app.app, base_url="http://localhost",client=("127.0.0.1",50000))
        c.__enter__()
        login_page = "/api/kajur/login" if path == "/api/kajur/login" else "/api/"
        r0 = c.get(login_page)
        assert r0.status_code == 200
        csrf = r0.json()["csrf"]
        payload = {"csrf": csrf, "identity": username, "password": password}
        if path == "/api/login":
            payload["role"] = role
        r = c.post(path, data=payload)
        assert r.status_code == 200, f"Login failed for {username}: {r.status_code} {r.text[:200]}"
        j = r.json()
        assert j.get("u"), f"No user session for {username}: {j}"
        return c

    kajur = login_client("kajur", kajur_u, pw, "/api/kajur/login")
    admin = login_client("admin", admin_u, pw)
    dosen = login_client("dosen", dosen_user, pw)
    mhs = login_client("mahasiswa", stu_user, pw)

    yield {
        "kajur": kajur,
        "admin": admin,
        "dosen": dosen,
        "mhs": mhs,
        "pa_name": pa_name,
        "stu_nim": stu_nim,
    }

    for c in (kajur, admin, dosen, mhs):
        c.__exit__(None, None, None)
    tmp.cleanup()


def _csrf(client, path="/api/dashboard"):
    r = client.get(path)
    assert r.status_code == 200
    return r.json()["csrf"]


def test_rev01_02_03_navigation_and_admin_privacy(env_clients):
    # Revisi #1, #2, #3: Sidebar structure across roles
    for role in ("kajur", "admin", "dosen"):
        paths = [item[0] for item in NAV[role]]
        assert "ringkasan-prediksi" in paths
        assert "prediksi" in paths
        assert "mahasiswa-berisiko" in paths
        assert "mahasiswa" in paths
        assert "bimbingan" in paths
    assert "pa" in [item[0] for item in NAV["kajur"]]
    assert "pa" not in [item[0] for item in NAV["dosen"]]
    assert "pa" not in [item[0] for item in NAV["mahasiswa"]]

    # Topik 2 endpoints return rich payloads
    r_sum = env_clients["kajur"].get("/api/ringkasan-prediksi")
    assert r_sum.status_code == 200
    js = r_sum.json()
    assert "overall" in js and "cohort_summary" in js and "stats" in js

    r_risk = env_clients["kajur"].get("/api/mahasiswa-berisiko")
    assert r_risk.status_code == 200
    assert "table_rows" in r_risk.json()

    # Revisi #2: Admin has hide_private_grades=True on /mahasiswa
    r_adm = env_clients["admin"].get("/api/mahasiswa")
    assert r_adm.status_code == 200
    j_adm = r_adm.json()
    assert j_adm.get("hide_private_grades") is True
    assert j_adm["table_rows"][0]["ipk"] is None
    assert "completeness_label" in j_adm["table_rows"][0]

    # Kajur has full grade visibility
    r_kj = env_clients["kajur"].get("/api/mahasiswa")
    assert r_kj.status_code == 200
    assert not r_kj.json().get("hide_private_grades")


def test_rev04_pa_kajur_only(env_clients):
    stu_nim = env_clients["stu_nim"]
    pa_name = env_clients["pa_name"]

    # Student self-request and change-request blocked with 403
    m_csrf = _csrf(env_clients["mhs"])
    r1 = env_clients["mhs"].post("/api/pa/request", data={"csrf": m_csrf, "advisor": pa_name, "reason": "Test"})
    assert r1.status_code == 403
    r2 = env_clients["mhs"].post("/api/pa/change-request", data={"csrf": m_csrf, "advisor": pa_name, "reason": "Test"})
    assert r2.status_code == 403

    # Dosen self-request blocked with 403
    d_csrf = _csrf(env_clients["dosen"])
    r3 = env_clients["dosen"].post("/api/pa/request", data={"csrf": d_csrf, "nim": stu_nim, "reason": "Test"})
    assert r3.status_code == 403

    # Kajur can assign PA and audit is recorded
    k_csrf = _csrf(env_clients["kajur"], "/api/pa")
    with db() as conn:
        unassigned = conn.execute(
            "SELECT nim FROM students WHERE (advisor IS NULL OR TRIM(advisor)='') LIMIT 1"
        ).fetchone()["nim"]
    r_assign = env_clients["kajur"].post(
        "/api/pa/assign",
        data={"csrf": k_csrf, "nim": unassigned, "advisor": pa_name, "expected_pa": "", "reason": "Penetapan uji Revisi 4"},
    )
    assert r_assign.status_code == 200
    with db() as conn:
        got = conn.execute("SELECT advisor FROM students WHERE nim=?", (unassigned,)).fetchone()["advisor"]
        assert got == canonical_advisor_name(pa_name)
        # Restore unassigned so counts stay exact for rev15
        conn.execute("UPDATE students SET advisor=NULL WHERE nim=?", (unassigned,))
        conn.commit()


def test_rev05_15_official_advisor_names_and_874_counts(env_clients):
    with db() as conn:
        total = conn.execute("SELECT COUNT(*) FROM students").fetchone()[0]
        assigned = conn.execute("SELECT COUNT(*) FROM students WHERE advisor IS NOT NULL AND TRIM(advisor) != ''").fetchone()[0]
        unassigned = total - assigned
        assert total == 874, f"Expected 874 students, got {total}"
        assert assigned == 536, f"Expected 536 assigned PAs, got {assigned}"
        assert unassigned == 338, f"Expected 338 unassigned PAs, got {unassigned}"

        names = [r[0] for r in conn.execute("SELECT DISTINCT advisor FROM students WHERE advisor IS NOT NULL AND TRIM(advisor) != ''").fetchall()]
        assert canonical_advisor_name("  PA  Demo  01 ")=="PA Demo 01"
        assert all(n == canonical_advisor_name(n) for n in names)


def test_rev06_07_filters_and_risk_priority_sort(env_clients):
    # Ensure predictions are computed first
    k_csrf = _csrf(env_clients["kajur"], "/api/prediksi")
    env_clients["kajur"].post("/api/predict", data={"csrf": k_csrf})

    r = env_clients["kajur"].get("/api/mahasiswa?sort=risk&per_page=100")
    assert r.status_code == 200
    rows = r.json()["table_rows"]
    assert len(rows) > 0
    buckets = []
    for s in rows:
        st = s.get("status_label") or s.get("pred")
        if st == "Telat Lulus":
            buckets.append(0)
        elif st == "Tepat Waktu":
            buckets.append(1)
        elif st == "Belum Diprediksi":
            buckets.append(2)
        else:
            buckets.append(3)
    assert buckets == sorted(buckets), f"Rows not sorted by risk priority: {buckets[:20]}"

    r_ontime = env_clients["kajur"].get("/api/mahasiswa?risk_cat=ontime")
    assert r_ontime.status_code == 200
    for s in r_ontime.json()["table_rows"]:
        assert (s.get("status_label") or s.get("pred")) in ("Tepat Waktu", "Dalam ambang")


def test_rev08_09_16_mentoring_chat_bulk_accept_and_pdf(env_clients):
    mhs = env_clients["mhs"]
    dosen = env_clients["dosen"]
    kajur = env_clients["kajur"]
    stu_nim = env_clients["stu_nim"]

    # Create 4 mentoring sessions and test two-way chat on session 1
    for idx in range(4):
        m_csrf = _csrf(mhs, "/api/bimbingan")
        from datetime import timedelta
        from backend.app.core.database import now
        day=(now().date()+timedelta(days=14+idx)).isoformat()
        r_req = mhs.post(
            "/api/bimbingan/request",
            data={"csrf": m_csrf, "date": day, "time": "10:00", "topic": f"Konsultasi KRS & Progres Sesi {idx + 1}"},
        )
        assert r_req.status_code == 200

    apps = mhs.get("/api/bimbingan").json()["appointments"]
    session_ids = [a["id"] for a in reversed(apps[:4])]
    assert len(session_ids) == 4

    # While still Menunggu PA, posting a message must be rejected (400)
    m_csrf = _csrf(mhs, "/api/bimbingan")
    r_early = mhs.post(f"/api/bimbingan/{session_ids[0]}/messages", data={"csrf": m_csrf, "body": "Halo Pak"})
    assert r_early.status_code in (400, 409)

    # Approve and complete all 4 sessions; exchange two-way messages on session 1
    for i, sid in enumerate(session_ids):
        d_csrf = _csrf(dosen, "/api/bimbingan")
        r_app = dosen.post(f"/api/bimbingan/{sid}/action", data={"csrf": d_csrf, "action": "approve"})
        assert r_app.status_code == 200

        if i == 0:
            # Revisi #8: Student sends message, Dosen replies
            m_csrf = _csrf(mhs, "/api/bimbingan")
            r_m1 = mhs.post(f"/api/bimbingan/{sid}/messages", data={"csrf": m_csrf, "body": "Mohon arahan KRS semester depan."})
            assert r_m1.status_code == 200
            d_csrf = _csrf(dosen, "/api/bimbingan")
            r_m2 = dosen.post(f"/api/bimbingan/{sid}/messages", data={"csrf": d_csrf, "body": "Silakan ambil 22 SKS dan fokus MK wajib."})
            assert r_m2.status_code == 200
            b_mhs = mhs.get("/api/bimbingan").json()["appointments"]
            target_m = [x for x in b_mhs if x["id"] == sid][0]
            assert len(target_m["messages"]) >= 2
            b_adm = env_clients["admin"].get("/api/bimbingan").json()["appointments"]
            target_a = [x for x in b_adm if x["id"] == sid][0]
            assert not target_a.get("messages")

        d_csrf = _csrf(dosen, "/api/bimbingan")
        r_comp = dosen.post(f"/api/bimbingan/{sid}/action", data={"csrf": d_csrf, "action": "complete"})
        assert r_comp.status_code == 200

    # Verify a 4-session confirmation card is pending Kajur
    k_cf = kajur.get("/api/konfirmasi").json()["confirm"]
    pending = [c for c in k_cf if c["nim"] == stu_nim and c["state"] == "Menunggu Kajur"]
    assert len(pending) >= 1
    cid = pending[0]["id"]

    # Non-Kajur cannot bulk approve (403)
    d_csrf = _csrf(dosen, "/api/konfirmasi")
    assert dosen.post("/api/konfirmasi/bulk-decision", data={"csrf": d_csrf, "mode": "all"}).status_code == 403

    # Revisi #9: Kajur Accept All / selected bulk approval
    k_csrf = _csrf(kajur, "/api/konfirmasi")
    r_bulk = kajur.post("/api/konfirmasi/bulk-decision", data={"csrf": k_csrf, "mode": "selected", "ids": str(cid), "note": "Disahkan massal V10"})
    assert r_bulk.status_code == 200

    # Verify audit log recorded per student
    with db() as conn:
        aud = conn.execute("SELECT * FROM audit_log WHERE target=? ORDER BY id DESC LIMIT 1", (str(cid),)).fetchone()
        assert aud is not None

    # Revisi #16: Download PDF Control Card and verify official text/structure
    r_pdf = kajur.get(f"/konfirmasi/{cid}/pdf")
    assert r_pdf.status_code == 200
    assert r_pdf.headers["content-type"].startswith("application/pdf")
    if os.getenv("QA_DIR"):
        (Path(os.environ["QA_DIR"])/"kartu.pdf").write_bytes(r_pdf.content)
    try:
        from pypdf import PdfReader
        pdf_text = PdfReader(io.BytesIO(r_pdf.content)).pages[0].extract_text()
    except ImportError:
        pdf_text=subprocess.check_output([os.environ.get("PDFTEXT","pdftotext"),"-","-"],input=r_pdf.content).decode()
    assert "KARTU KONTROL BIMBINGAN AKADEMIK" in pdf_text
    assert KAJUR_OFFICIAL_NAME in pdf_text
    assert KAJUR_OFFICIAL_NIP in pdf_text
    assert "DEMO" in pdf_text.upper()


def test_rev10_11_warning_export_and_dosen_upload(env_clients):
    kajur = env_clients["kajur"]
    dosen = env_clients["dosen"]

    # Revisi #10: Export warning list CSV & XLSX (> 48 bulan strictly)
    r_csv = kajur.get("/mahasiswa-berisiko/export?fmt=csv")
    assert r_csv.status_code == 200
    csv_text = r_csv.content.decode("utf-8-sig")
    assert "Estimasi Studi (Bulan)" in csv_text

    r_xlsx = kajur.get("/mahasiswa-berisiko/export?fmt=xlsx")
    assert r_xlsx.status_code == 200
    assert "spreadsheetml" in r_xlsx.headers["content-type"]

    # Revisi #11: Template NIM CSV & XLSX
    r_tpl = dosen.get("/prediksi/template-nim?fmt=csv")
    assert r_tpl.status_code == 200
    assert "NIM" in r_tpl.content.decode("utf-8-sig")

    r_tpl_x = dosen.get("/prediksi/template-nim?fmt=xlsx")
    assert r_tpl_x.status_code == 200

    # Upload NIM list as Dosen PA: include 1 own advisee + 1 out-of-scope NIM + 1 unknown NIM
    stu_nim = env_clients["stu_nim"]
    with db() as conn:
        other = conn.execute(
            "SELECT nim FROM students WHERE advisor IS NOT NULL AND advisor != ? LIMIT 1",
            (env_clients["pa_name"],),
        ).fetchone()["nim"]
    csv_bytes = f"NIM\n{stu_nim}\n{other}\nTIDAK-ADA-999\n".encode("utf-8")
    d_csrf = _csrf(dosen, "/api/prediksi")
    r_up = dosen.post(
        "/api/prediksi/upload-nim",
        data={"csrf": d_csrf, "mode": "preview"},
        files={"file": ("daftar_nim.csv", csv_bytes, "text/csv")},
    )
    assert r_up.status_code == 200
    ju = r_up.json()
    assert "counts" in ju
    assert ju["counts"]["out_of_scope"] >= 1
    assert sum(v for k, v in ju["counts"].items() if k != "ready") >= 2


def test_rev12_13_14_mandiri_lock_kajur_edit_and_new_variables(env_clients):
    mhs = env_clients["mhs"]
    kajur = env_clients["kajur"]
    stu_nim = env_clients["stu_nim"]

    # Revisi #12: Partial draft keeps prediction locked and does NOT turn empty fields into 0
    m_csrf = _csrf(mhs, "/api/prediksi")
    r_draft = mhs.post(
        "/api/akademik/mandiri",
        data={"csrf": m_csrf, "ips_sem1": "3.45", "ips_sem2": "3.50", "ips_sem3": "", "ips_sem4": "", "ipk_sem4": "", "sks_kumulatif_sem4": ""},
    )
    assert r_draft.status_code == 200
    jd = r_draft.json()
    assert jd["s"]["mandiri_complete"] is False
    with db() as conn:
        data_json = json.loads(conn.execute("SELECT data FROM students WHERE nim=?", (stu_nim,)).fetchone()["data"])
        assert data_json.get("ips_sem3") is None
        assert data_json.get("ips_sem4") is None
        assert data_json.get("mandiri_complete") is False

    # Complete semester 1-4 unlocks prediction
    m_csrf = _csrf(mhs, "/api/prediksi")
    r_full = mhs.post(
        "/api/akademik/mandiri",
        data={"csrf": m_csrf, "ips_sem1": "3.45", "sks_sem1": "20", "ips_sem2": "3.50", "sks_sem2": "21", "ips_sem3": "3.60", "sks_sem3": "22", "ips_sem4": "3.55", "sks_sem4": "21", "ipk_sem4": "3.52","khs":"1"},
    )
    assert r_full.status_code == 200
    assert r_full.json()["s"]["mandiri_complete"] is True

    # Revisi #13: Kajur Super Admin edits academic grades with audit log
    k_csrf = _csrf(kajur, f"/api/detail/{stu_nim}")
    cur_name = kajur.get(f"/api/detail/{stu_nim}").json()["s"]["Nama_Mahasiswa"]
    r_edit = kajur.post(
        f"/api/detail/{stu_nim}/academic",
        data={
            "csrf": k_csrf,
            "nama_mahasiswa": cur_name,
            "angkatan": "2024",
            "status_mahasiswa": "aktif",
            "ips_sem1": "3.45",
            "ips_sem2": "3.50",
            "ips_sem3": "3.60",
            "ips_sem4": "3.65",
            "ipk_sem4": "3.55",
            "sks_kumulatif_sem4": "84",
            "reason": "Koreksi resmi KHS oleh Kajur",
        },
    )
    assert r_edit.status_code == 200

    # Revisi #14: Manual simulation works with sem 1-4 inputs ONLY (no cuti, MK mengulang, prestasi)
    k_csrf = _csrf(kajur, "/api/prediksi")
    r_sim = kajur.post(
        "/api/predict/manual",
        data={
            "csrf": k_csrf,
            "mode": "cohort",
            "angkatan": "2024",
            "ips_sem1": "3.20",
            "ips_sem2": "3.30",
            "ips_sem3": "3.25",
            "ips_sem4": "3.40",
            "ipk_sem4": "3.30",
            "sks_kumulatif_sem4": "84",
        },
    )
    assert r_sim.status_code == 200
    assert r_sim.json().get("prediction", {}).get("lama_studi_perkiraan_bulan") is not None


def test_other_topics_and_assistant_preserved(env_clients):
    kajur = env_clients["kajur"]
    # Verify Topik 1, 3, 4, 5 routes still return 200
    for path in ("/api/ta-rekomendasi", "/api/minat-bakat", "/api/tren-topik", "/api/edom"):
        r = kajur.get(path)
        assert r.status_code == 200, f"Topic route {path} failed with {r.status_code}"

    # Verify TI Assistant still responds
    k_csrf = _csrf(kajur, "/api/dashboard")
    r_ai = kajur.post("/api/assistant/query", data={"csrf": k_csrf, "q": "ringkasan prediksi kelulusan", "page": "dashboard"})
    assert r_ai.status_code == 200
    assert r_ai.json().get("message")

def test_extended(ctx):
    k=ctx['kajur'];d=ctx['dosen'];m=ctx['mhs'];a=ctx['admin']
    from backend.app.core.config import MODEL6
    from backend.app.core.model6 import KEYS,infer
    assert len(KEYS)==6 and MODEL6['kind']=='demo'
    nim=ctx['stu_nim']
    orig=m.get('/api/prediksi').json()['s']
    assert orig['prediction']['lama_studi_perkiraan_bulan']
    vals=dict(zip(KEYS,[3.2,3.3,3.4,3.1,3.25,96]))
    vals.update(mode='student',nim=nim,angkatan='2024',csrf=_csrf(m))
    r=m.post('/api/predict/manual',data=vals)
    assert r.status_code==200 and r.json()['features']['sks_kumulatif_sem4']==96
    assert m.get('/api/prediksi').json()['s']==orig
    assert m.post('/api/predict/manual',data={**vals,'ips_sem1':'5'}).status_code==400
    assert a.post('/api/predict',data={'csrf':_csrf(a)}).status_code==403
    assert a.post('/api/pa/assign',data={'csrf':_csrf(a)}).status_code==403
    assert k.post('/api/predict',data={'csrf':'bad'}).status_code==403
    assert d.post('/api/predict',data={'year':'2024','csrf':_csrf(d)}).status_code==200
    assert k.post('/api/predict',data={'nim':nim,'csrf':_csrf(k)}).status_code==200
    for c in [k,d]:
        risks=c.get('/api/mahasiswa-berisiko').json()['table_rows']
        assert risks and all(x['prediction']['lama_studi_perkiraan_bulan']>48 for x in risks)
        selected=risks[0]['NIM']
        assert len(c.get('/mahasiswa-berisiko/export?nims='+selected).content.decode('utf-8-sig').splitlines())==2
        for fmt,magic in [('pdf',b'%PDF'),('xlsx',b'PK')]:
            assert c.get('/mahasiswa-berisiko/export?format='+fmt).content.startswith(magic)
            assert c.get('/export?format='+fmt+'&year=2024').content.startswith(magic)
    assert k.post('/api/mahasiswa-berisiko/teruskan',data={'csrf':_csrf(k),'nims':selected}).status_code==200
    assert 'Kajur meminta pendampingan' in d.get('/api/notifikasi').text
    assert d.post('/api/read-notifications',data={'csrf':_csrf(d)}).status_code==200
    assert k.post('/api/konfirmasi/bulk-decision',data={'mode':'all','csrf':_csrf(k)}).status_code==200
    with db() as c:
        assert not c.execute("SELECT id FROM confirmations WHERE state='Menunggu Kajur'").fetchone()
    import openpyxl
    f=io.BytesIO(); wb=openpyxl.Workbook();wb.active.append(['NIM']);wb.active.append([nim]);wb.active.append([nim]);wb.save(f)
    resp=d.post('/api/prediksi/upload-nim',data={'csrf':_csrf(d),'action':'process'},files={'file':('n.xlsx',f.getvalue())})
    assert resp.status_code==200 and resp.json()['counts']['ready']==1
    from openpyxl import load_workbook
    for client in [k, ctx['admin'], ctx['dosen']]:
        res = client.get('/api/ringkasan-prediksi?year=2024').json()
        url = '/export?year=2024&student_status=aktif&rekap=angkatan&format='
        report = client.get(url+'xlsx')
        book = load_workbook(io.BytesIO(report.content))
        values = list(book.active.values)
        assert values[0] == ('Angkatan','Total','Tepat waktu','Terlambat','Belum diprediksi')
        def counts(row):
            return tuple(row[key] for key in ['total','safe','late','pending'])
        assert values[1:-1] == [(r['year'], *counts(r)) for r in res['cohort_summary']]
        assert values[-1] == ('Total', *counts(res['overall']))
        assert client.get(url+'pdf').content.startswith(b'%PDF')
    assert ctx['mhs'].get(url+'xlsx').status_code == 403
    assert k.get('/api/ringkasan-prediksi?year=2024').json()['cohort_summary'][0]['year']==2024

def test_render_payloads(ctx):
    if not os.getenv('QA_DIR'):return
    base=Path(os.environ['QA_DIR'])
    for role in ['admin','kajur','dosen','mhs']:
        c=ctx[role];out=[]
        nav=c.get('/api/dashboard').json()['nav']
        for name,*_ in nav+[['notifikasi'],['detail/'+ctx['stu_nim']]]:
            r=c.get('/api/'+name)
            if r.status_code!=200:print('ROUTE',role,name,r.status_code,flush=True);continue
            out.append(dict(path='/'+name,d=r.json()))
        assert len(out)==len(nav)+2
        (base/(role+'.json')).write_text(json.dumps(out),'utf-8')
        print('PAYLOAD',role,len(out),len(nav)+2,flush=True)

if __name__=='__main__':
    g=env_clients()
    ctx=next(g)
    bad=0
    for fn in list(globals().values()):
        if callable(fn) and getattr(fn,'__name__','').startswith('test_'):
            try:
                fn(ctx)
                print('PASS',fn.__name__,flush=True)
            except Exception:
                traceback.print_exc(limit=5)
                print('FAIL',fn.__name__,flush=True)
                bad+=1
    next(g,None)
    sys.exit(bad)
