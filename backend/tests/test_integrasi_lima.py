"""Executable smoke/integration tests for the combined portal."""

import json
import os
import secrets
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sandbox = tempfile.TemporaryDirectory()
os.environ["MONITOR_DB"] = str(Path(sandbox.name) / "integrated.db")
os.environ.update(DATABASE_URL="", GROQ_DISABLED="1", MONITOR_PRODUCTION="0")
os.environ.pop("MONITOR_TEST_FIXTURES", None)
from fastapi.testclient import TestClient

import app
from backend.app.core.database import connect

ROOT = Path(__file__).resolve().parents[2]


def login(c, role, identity, password):
    path = "/kajur/login" if role == "kajur" else "/login"
    csrf = c.get("/api" + path).json()["csrf"]
    r = c.post(
        "/api" + path,
        data={"csrf": csrf, "role": role, "identity": identity, "password": password},
        follow_redirects=True,
    )
    assert r.status_code == 200 and r.json().get("u", {}).get("role") == role, (
        role,
        r.status_code,
        r.json().get("error"),
    )
    return r.json()["csrf"]


def test_combined_portal():
    creds = {}
    from backend.app.core.config import DB

    assert DB.parent == Path(sandbox.name), "Jalankan berkas ini melalui proses terpisah."
    with (
        TestClient(app.app, base_url="http://localhost") as admin,
        TestClient(app.app, base_url="http://localhost") as student,
        TestClient(app.app, base_url="http://localhost") as dosen,
        TestClient(app.app, base_url="http://localhost") as kajur,
    ):
        assert admin.get("/api/topik4/tren").status_code == 403
        assert admin.get("/api/edom/data").status_code == 403
        assert admin.get("/api/topik1/ringkasan").status_code in (401, 403)
        with connect() as c:
            assert c.execute("SELECT COUNT(*) FROM students WHERE cohort=2024").fetchone()[0] == 82
            assert (
                c.execute(
                    "SELECT COUNT(*) FROM students s JOIN users u ON u.ref=s.nim AND u.role='mahasiswa' WHERE s.cohort=2024"
                ).fetchone()[0]
                == 82
            )
            # Validate the supplied hash seed without relying on a separate plaintext list.
            from backend.app.core.database import hash_password, verify_password

            seed = json.loads((ROOT / "seed/akun_2024_hash.json").read_text())
            assert seed
            for item in seed:
                assert (
                    c.execute(
                        "SELECT password FROM users WHERE role='mahasiswa' AND ref=?", (item["nim"],)
                    ).fetchone()[0]
                    == item["password"]
                )
            # Ephemeral credentials in the disposable database only.
            token = secrets.token_urlsafe(20)
            hashed = hash_password(token)
            assert verify_password(token, hashed)
            c.execute("UPDATE users SET password=?", (hashed,))
            for r in c.execute("SELECT role,login FROM users ORDER BY login"):
                creds.setdefault(r["role"], []).append((r["login"], token))
            passwords = dict(creds["mahasiswa"])
            first = c.execute(
                "SELECT MIN(nim) FROM edom_assignments GROUP BY lecturer HAVING count(*)>=5 LIMIT 1"
            ).fetchone()[0]
        sc = login(student, "mahasiswa", first, token)
        login(dosen, "dosen", *creds["dosen"][0])
        ac = login(admin, "admin", *creds["admin"][0])
        login(kajur, "kajur", *creds["kajur"][0])
        for role, c in [("mahasiswa", student), ("dosen", dosen), ("admin", admin), ("kajur", kajur)]:
            nav = c.get("/api/dashboard").json()["nav"]
            for page, title, _ in nav:
                r = c.get("/api/" + page)
                assert r.status_code == 200, (role, page, r.status_code, r.text[:200])
            print("NAV", role, len(nav), flush=True)
        for path in (
            "/api/edom/data",
            "/api/edom/export/hasil_per_dosen",
            "/api/topik4/dosen",
            "/api/topik4/explore",
            "/api/topik1/monitoring",
            "/api/optimasi-pa",
            "/api/edom-kelola",
        ):
            assert student.get(path).status_code in (403, 404), (path, student.get(path).status_code)
        assert dosen.get("/api/edom/data").status_code == 403
        for path in (
            "/api/topik1/status",
            "/api/topik1/pengajuan",
            "/api/topik1/jadwal",
            "/api/topik4/tren",
            "/api/topik4/keselarasan",
        ):
            r = student.get(path)
            assert r.status_code == 200, (path, r.status_code, r.text[:200])
        for path in (
            "/api/topik1/ringkasan",
            "/api/topik1/monitoring",
            "/api/topik1/beban",
            "/api/topik1/jadwal",
            "/api/topik4/dosen",
            "/api/topik4/explore",
            "/api/edom/data",
        ):
            r = kajur.get(path)
            assert r.status_code == 200, (path, r.status_code, r.text[:200])
        r = dosen.get("/api/topik1/dosen-ta")
        assert r.status_code == 200
        r = student.post(
            "/api/topik4/kemiripan",
            json={
                "judul": "Sistem monitoring akademik mahasiswa berbasis machine learning",
                "abstrak": "",
                "top_k": 5,
            },
        )
        assert r.status_code == 200, (r.status_code, r.text[:200])
        r = student.post(
            "/api/minat/save",
            data={
                "csrf": sc,
                "minat": "machine learning python computer vision",
                "pengalaman_kuliah": "Analisis data",
            },
            follow_redirects=True,
        )
        assert r.status_code == 200, r.text[:200]
        assert "machine learning" in student.get("/api/minat-saya").json()["topic3"]["minat"]["minat"]
        a = student.get("/api/edom-isi").json()["edom_assignments"][0]
        data = {"csrf": sc, "assignment": a["id"], **{"q" + str(i): "4" for i in range(15)}}
        r = student.post("/api/edom/submit", data=data, follow_redirects=True)
        assert r.status_code == 200, r.text[:200]
        assert student.post("/api/edom/submit", data=data).status_code == 409
        assert admin.get("/api/edom-kelola").json()["edom_periods"][0]["submitted"] >= 1
        assert student.post("/api/edom/toggle", data={"csrf": sc, "code": "uji-edom-2024"}).status_code == 403
        assert (
            student.post("/api/topik1/rekomendasi", json={}, headers={"x-csrf-token": sc}).status_code == 403
        )
        # At least five separate accounts must evaluate the same test lecturer before aggregate is exposed.
        with connect() as conn:
            pairs = conn.execute(
                "SELECT nim,lecturer FROM edom_assignments WHERE id=?", (a["id"],)
            ).fetchone()
            lecturer = pairs["lecturer"]
            other = [
                r["nim"]
                for r in conn.execute(
                    "SELECT nim FROM edom_assignments WHERE lecturer=? AND submitted=0 LIMIT 4", (lecturer,)
                )
            ]
        assert len(other) == 4
        for nim in other:
            with TestClient(app.app, base_url="http://localhost") as peer:
                token = login(peer, "mahasiswa", nim, passwords[nim])
                a2 = peer.get("/api/edom-isi").json()["edom_assignments"][0]
                assert (
                    peer.post(
                        "/api/edom/submit",
                        data={
                            "csrf": token,
                            "assignment": a2["id"],
                            **{"q" + str(i): "4" for i in range(15)},
                        },
                        follow_redirects=True,
                    ).status_code
                    == 200
                )
        assert admin.get("/api/edom-kelola").json()["edom_aggregates"] == []
        assert (
            admin.post(
                "/api/edom/toggle", data={"csrf": ac, "code": "uji-edom-2024"}, follow_redirects=True
            ).status_code
            == 200
        )
        ag = admin.get("/api/edom-kelola").json()["edom_aggregates"]
        assert len(ag) == 1 and ag[0]["n"] == 5 and ag[0]["mean"] == 4
        with connect() as conn:
            username = conn.execute(
                "SELECT login FROM users WHERE role='dosen' AND ref=?", (lecturer,)
            ).fetchone()[0]
        with TestClient(app.app, base_url="http://localhost") as teacher:
            login(teacher, "dosen", username, dict(creds["dosen"])[username])
            assert teacher.get("/api/edom-saya").json()["edom_aggregates"][0]["lecturer"] == lecturer
        assert admin.post("/api/edom/toggle", data={"csrf": ac, "code": "uji-edom-2024"}).status_code == 409
        print(
            "PASS: 5 modules, 4 roles, 82 accounts, anonymous EDOM aggregate threshold and access checks",
            flush=True,
        )


if __name__ == "__main__":
    test_combined_portal()
