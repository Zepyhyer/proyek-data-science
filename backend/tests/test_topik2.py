"""Uji terpisah dengan akun acak, tanpa mengubah database portal."""

import io
import json
import os
import secrets
import sys
import tempfile
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlencode

import openpyxl
from fastapi.testclient import TestClient
from PIL import Image


def test_topik2():
    with tempfile.TemporaryDirectory() as folder:
        os.environ.update(
            MONITOR_DB=str(Path(folder) / "uji.db"),
            DATABASE_URL="",
            MONITOR_TEST_FIXTURES="0",
            MONITOR_LOCAL_ONLY="1",
            MONITOR_PRODUCTION="0",
            MONITOR_ALLOW_EARLY_DEMO="1",
            GROQ_DISABLED="1",
        )
        sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
        from backend.app.core.config import DB
        from backend.app.core.database import hash_password
        from backend.app.main import app, connect, now
        from backend.app.modules.akademik.khs import FIELDS, MONTHS

        assert DB.parent == Path(folder), "Jalankan tes ini sebagai proses tersendiri."
        with TestClient(app, base_url="http://localhost") as _root:
            creds = {}
            with connect() as c:
                who = c.execute("""SELECT s.nim,s.advisor FROM students s JOIN users m ON m.ref=s.nim
                  JOIN users a ON a.ref=s.advisor WHERE s.cohort=2024 AND m.role='mahasiswa' AND a.role='dosen'
                  ORDER BY s.nim LIMIT 1""").fetchone()
                nim, pa = who
                for role, ref in [("admin", None), ("kajur", None), ("mahasiswa", nim), ("dosen", pa)]:
                    account = c.execute(
                        "SELECT * FROM users WHERE role=? AND (? IS NULL OR ref=?)", (role, ref, ref)
                    ).fetchone()
                    pw = secrets.token_urlsafe(16)
                    c.execute("UPDATE users SET password=? WHERE id=?", (hash_password(pw), account["id"]))
                    creds[role] = (account["login"], pw)
                assert c.execute("SELECT count(*) FROM students").fetchone()[0] == 874
                assert (
                    c.execute("SELECT count(*) FROM students WHERE advisor IS NOT NULL").fetchone()[0] == 536
                )
                other = c.execute(
                    "SELECT nim FROM students WHERE advisor<>? AND cohort=2024", (pa,)
                ).fetchone()[0]
            clients = {}
            tokens = {}
            for role, (login, password) in creds.items():
                cl = clients[role] = TestClient(app, base_url="http://localhost")
                path = "/api/kajur/login" if role == "kajur" else "/api/login"
                data = cl.get(path).json()
                res = cl.post(
                    path, data={"role": role, "identity": login, "password": password, "csrf": data["csrf"]}
                )
                d = res.json()
                assert d["u"]["role"] == role
                tokens[role] = d["csrf"]
                keys = {a[0] for a in d["nav"]}
                assert ("pa" in keys) == (role == "kajur")
                assert ("risiko" in keys) == (role != "mahasiswa")
                assert {"monitoring", "prediksi", "peringatan", "bimbingan", "konfirmasi"} <= keys
                if role == "mahasiswa":
                    assert d["s"]["prediction"][MONTHS] is None and d["s"]["ipk"] is None
            print("PASS roles, nav, identities", flush=True)
            student, lecturer, chair, admin = "mahasiswa", "dosen", "kajur", "admin"

            def get(role, path, code=200):
                r = clients[role].get("/api/" + path)
                assert r.status_code == code, (role, path.split("/")[0], r.status_code)
                return r.json() if "application/json" in r.headers.get("content-type", "") else r.content

            def post(role, path, data, code=303, files=None):
                res = clients[role].post(
                    "/api/" + path, data={"csrf": tokens[role], **data}, files=files, follow_redirects=False
                )
                assert res.status_code == code, (
                    path.split("/")[0],
                    role,
                    code,
                    res.status_code,
                    res.text[:90] if res.status_code != 200 else "",
                )
                return res

            for role in (student, lecturer, admin):
                get(role, "pa", 403)
                post(role, "pa/assign", {}, 403)
                post(role, "pa/request", {}, 404)
                post(role, "konfirmasi/batch", {}, 403)
            get(student, "detail/" + other, 404)
            get(lecturer, "detail/" + other, 404)
            get(student, "t2/unduh", 403)
            get(student, "risiko", 404)
            assert get(student, "model-results")["data"][0][MONTHS] is None
            assert (
                "terkunci"
                in post(student, "assistant/query", {"q": "prediksi saya", "page": "dashboard"}, 200).json()[
                    "message"
                ]
            )
            assert get(chair, "pa?q=" + nim)["candidates"]
            rows = get(chair, "mahasiswa?" + urlencode({"advisor": pa}))["table_rows"]
            vs = [s["prediction"][MONTHS] or 0 for s in rows]
            assert vs == sorted(vs, reverse=True)
            assert all(
                s["status_label"] == "Tepat Waktu"
                for s in get(admin, "mahasiswa?status=Tepat+Waktu")["table_rows"]
            )
            print("PASS PA scope, locked prediction, filters and order", flush=True)
            path = "khs/" + nim
            data = {
                **{k: "3.60" if k.startswith("ip") else "23" for k in FIELDS},
                "version": "0",
                "mode": "submit",
            }
            post(student, path, {"ips1": "3.10", "sks1": "22", "mode": "draft", "version": "0"})
            assert get(student, "prediksi")["khs"]["data"]["sks1"] == 22
            assert get(student, "monitoring")["s"]["prediction"][MONTHS] is None
            post(student, path, data, 409)
            data["version"] = "1"
            post(student, "khs/" + other, data, 404)
            post(admin, path, data, 403)
            post(lecturer, path, data, 403)
            for key, bad in [("ips1", ""), ("ips3", "NaN"), ("sks4", "1.2"), ("ipk_sem4", "4.8")]:
                post(student, path, {**data, key: bad}, 422)
            post(student, path, data)
            s = get(student, "prediksi")["s"]
            assert s["prediction"][MONTHS] and s["sks"] == 92
            post(chair, path, {**data, "version": "2", "ips1": "3.95"})
            assert get(student, "dashboard")["s"]["IPS_Semester_1"] == 3.95
            assert get(admin, "detail/" + nim)["s"]["ipk"] is None
            assert get(lecturer, "detail/" + nim)["s"]["ipk"] == 3.6
            post(student, "predict/manual", data, 403)
            a = post(lecturer, "t2/hitung", {**data, "mode": "simulasi"}, 200).json()
            b = post(
                lecturer,
                "t2/hitung",
                {**data, "mode": "simulasi", "n_cuti": "3", "jumlah_prestasi": "15"},
                200,
            ).json()
            assert a == b
            print("PASS KHS, version, validation, model adapter and Kajur correction", flush=True)

            def excel(raw):
                return list(openpyxl.load_workbook(io.BytesIO(raw)).active.values)

            risk = get(chair, "risiko")
            rows = excel(get(chair, "t2/unduh?risk=1"))[1:]
            assert len(rows) == risk["t2"]["total"] > 0 and all(r[4] > 48 for r in rows)
            assert [r[4] for r in rows] == sorted([r[4] for r in rows], reverse=True)
            assert get(chair, "export") and get(admin, "t2/unduh")
            book = openpyxl.load_workbook(io.BytesIO(get(lecturer, "t2/template")))
            book.active.append([nim, 2, 2, 2, 2, 12, 12, 12, 12, 2])
            stream = io.BytesIO()
            book.save(stream)
            file = {"file": ("uji.xlsx", stream.getvalue())}
            r = post(lecturer, "t2/hitung", {}, 200, file).json()["rows"]
            assert len(r) == 1 and r[0]["bulan"] > 48
            assert excel(post(lecturer, "t2/hitung", {"download": "1"}, 200, file).content)[1][0] == nim
            assert (
                post(lecturer, "t2/hitung", {}, 200, {"file": ("uji.csv", "nim\n" + nim)}).json()["rows"][0][
                    "bulan"
                ]
                == s["prediction"][MONTHS]
            )
            for value in [other, nim + "\n" + nim]:
                post(lecturer, "t2/hitung", {}, 422, {"file": ("uji.csv", "nim\n" + value)})
            post(lecturer, "t2/hitung", {"nim": other}, 422)
            assert post(chair, "t2/hitung", {}, 200).json()["rows"]
            print("PASS Excel, CSV, upload, mass and risk exports", flush=True)
            photo = io.BytesIO()
            Image.new("RGB", (92, 110), "blue").save(photo, "PNG")
            post(student, "profil", {}, 303, {"photo": ("uji.png", photo.getvalue(), "image/png")})
            assert get(student, "profile-file/" + nim + "/photo")[:4] == b"RIFF"
            for i in range(4):
                start = (now() + timedelta(days=100 + i)).strftime("%Y-%m-%dT12:20")
                post(student, "bimbingan/request", {"start": start, "topic": "Konsultasi KHS"})
                m = next(
                    x
                    for x in get(student, "bimbingan")["appointments"]
                    if x["state"] == "Menunggu PA" and x["start_at"].startswith(start)
                )
                url = "bimbingan/" + m["id"]
                post(student, url + "/catatan", {"body": "Test"}, 409)
                post(lecturer, url + "/action", {"action": "approve"})
                if not i:
                    post(lecturer, url + "/catatan", {"body": "Siapkan KHS"})
                    post(student, url + "/catatan", {"body": "Siap"})
                    post(admin, url + "/catatan", {"body": "Test"}, 403)
                    ms = next(x for x in get(lecturer, "bimbingan")["appointments"] if x["id"] == m["id"])
                    assert [msg["body"] for msg in ms["messages"]] == ["Siapkan KHS", "Siap"]
                    assert any(
                        a["target"].endswith(m["id"])
                        for a in get(student, "notifikasi")["alerts"]
                        if a.get("target")
                    )
                    post(student, "read-notifications", {"next": "/notifikasi"})
                    assert get(student, "dashboard")["unread"] == 0
                post(lecturer, url + "/action", {"action": "complete"})
            print("PASS profile upload, 4 sessions, notes, alerts", flush=True)
            ids = [x["id"] for x in get(chair, "konfirmasi")["confirm"] if x["state"] == "Menunggu Kajur"]
            assert len(ids) > 1
            url = "konfirmasi/batch"
            post(chair, url, {"ids": json.dumps([ids[0], ids[0]])}, 422)
            post(chair, url, {"ids": json.dumps(ids[:1])})
            post(chair, url, {"ids": json.dumps([ids[1], ids[0]])}, 409)
            post(chair, url, {"ids": json.dumps(ids[1:])})
            cid = get(student, "konfirmasi")["confirm"][0]["id"]
            pdf = get(student, "konfirmasi/" + cid + "/pdf")
            assert pdf.startswith(b"%PDF")
            if os.environ.get("TEST_PDF"):
                Path(os.environ["TEST_PDF"]).write_bytes(pdf)
            print("PASS atomic batch approval, PDF, cards", len(ids), flush=True)
            post(chair, "pa/assign", {"nim": nim, "expected_pa": pa, "advisor": "", "reason": "Uji lepas"})
            get(lecturer, "detail/" + nim, 404)
            post(chair, "pa/assign", {"nim": nim, "expected_pa": "", "advisor": pa, "reason": "Uji kembali"})
            assert get(lecturer, "detail/" + nim)["s"]["NIM"] == nim
            assert post(chair, "assistant/query", {"page": "prediksi", "q": "ringkasan prediksi"}, 200).json()
            print("PASS PA change, role refresh and local assistant", flush=True)
            for cl in clients.values():
                cl.close()


if __name__ == "__main__":
    test_topik2()
