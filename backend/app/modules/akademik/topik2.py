"""Perubahan Topik 2, termasuk operasi yang perlu transaksi."""

import csv
import io
import json
import secrets
import zipfile
from xml.etree.ElementTree import ParseError

import openpyxl
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response

from backend.app.core.database import audit, connect, lock_student, now, stamp
from backend.app.core.security import (
    flash,
    form,
    need,
    owned,
    redirect,
    scope,
    text_field,
)
from backend.app.modules.bimbingan.service import completed_meetings, get_confirmation

from .khs import FIELDS, MONTHS, full_name, infer, local_sk, months, parse, totals
from .service import filtered

router = APIRouter()
STAFF = ("dosen", "kajur", "admin")


def event(c, nim, recipient, body, target):
    c.execute(
        "INSERT INTO t2_events VALUES(?,?,?,?,?,?)",
        (secrets.token_hex(12), nim, recipient, body, target, stamp()),
    )


def enrich(d, c, u, rows, selected):
    page = d["page"]
    if u["role"] == "kajur":
        from backend.app.core.config import ROOT

        profile = ROOT / "private/portal.json"
        if profile.is_file():
            d["display_name"] = (
                json.loads(profile.read_text(encoding="utf-8")).get("kajur") or d["display_name"]
            )
    if page in ("ringkasan-prediksi", "prediksi", "risiko"):
        d["t2"] = totals(selected)
        d["cohorts"] = [
            {"year": y, **totals([s for s in selected if s["angkatan"] == y])}
            for y in sorted({s["angkatan"] for s in selected}, reverse=True)
        ]
    if page == "pengguna":
        for entry in d.get("accounts", []):
            entry["advisor"] = full_name(entry.get("advisor"))
    for pair in d.get("advisors", []):
        if isinstance(pair, list):
            pair[1] = full_name(pair[1])
    for entry in d.get("table_rows", []) + ([d["s"]] if d.get("s") else []):
        entry["Dosen_PA"] = full_name(entry["Dosen_PA"])
    if u["role"] == "dosen":
        d["display_name"] = full_name(u["ref"])
    if page == "bimbingan" and u["role"] != "admin":
        allowed = {s["nim"] for s in rows}
        meetings = {
            m["id"]: m
            for m in d["appointments"]
            if m["nim"] in allowed and m["state"] in ("Disetujui", "Selesai")
        }
        for m in meetings.values():
            m["messages"] = []
        sql = "SELECT mid,author,body,created FROM t2_chat JOIN mentoring ON mentoring.id=mid"
        args = ()
        if u["role"] != "kajur":
            sql += " WHERE " + ("nim" if u["role"] == "mahasiswa" else "advisor") + "=?"
            args = (u["ref"],)
        for r in c.execute(sql + " ORDER BY created,t2_chat.id", args):
            if r["mid"] in meetings:
                meetings[r["mid"]]["messages"].append(dict(r))
    if d.get("s") and (page == "detail" or u["role"] == "mahasiswa"):
        target = next((s for s in rows if s["nim"] == d["s"]["NIM"]), None)
        if target and "khs" in target:
            d["khs"] = target["khs"]
    if page == "pa" and u["role"] == "kajur":
        d["conflicts"] = [
            {"nim": n, "name": s["nama_mahasiswa"], "options": names}
            for n, names in local_sk().get("conflicts", {}).items()
            for s in rows
            if s["nim"] == n and not s["pembimbing_akademik"]
        ]
    d["pa_names"] = {a["name"]: full_name(a["name"]) for a in c.execute("SELECT name FROM advisor_catalog")}


@router.post("/khs/{nim}")
async def save_khs(req: Request, nim: str):
    u = need(req, "mahasiswa", "kajur")
    f = await form(req)
    draft = f.get("mode") == "draft"
    if f.get("mode") not in ("draft", "submit"):
        raise HTTPException(400, "Pilih simpan atau hitung.")
    values = parse(f, draft)
    with connect() as c:
        lock_student(c, nim)
        s = owned(c, u, nim)
        if s["status_mahasiswa"] != "aktif":
            raise HTTPException(409, "KHS untuk mahasiswa aktif.")
        version = s["khs"]["version"]
        if str(version) != f.get("version"):
            raise HTTPException(409, "Data sudah berubah. Muat ulang halaman.")
        if draft and s["khs"]["ready"]:
            raise HTTPException(409, "Simpan koreksi lengkap agar hasil diperbarui.")
        if not draft and (now().year, now().month) < (s["angkatan"] + 2, 6):
            raise HTTPException(409, "Semester keempat belum selesai. Simpan draf terlebih dahulu.")
        result = None if draft else json.dumps(infer(values, s["angkatan"]))
        c.execute(
            """INSERT INTO t2_khs VALUES(?,?,?,?,?) ON CONFLICT(nim) DO UPDATE SET
            body=excluded.body,result=excluded.result,version=excluded.version,updated_at=excluded.updated_at""",
            (nim, json.dumps(values), result, version + 1, stamp()),
        )
        audit(c, u, "Simpan draf KHS" if draft else "Prediksi KHS", nim, None, {"versi": version + 1})
        if not draft:
            event(
                c,
                nim,
                "mahasiswa" if u["role"] == "kajur" else "dosen",
                "KHS empat semester diperbarui.",
                "/prediksi" if u["role"] == "kajur" else "/detail/" + nim,
            )
    flash(req, "Draf tersimpan." if draft else "Data tersimpan. Estimasi sementara diperbarui.")
    return redirect("/prediksi" if u["role"] == "mahasiswa" else "/detail/" + nim)


@router.post("/bimbingan/{mid}/catatan")
async def message(req: Request, mid: str):
    u = need(req, "dosen", "mahasiswa", "kajur")
    body = text_field(await form(req), "body", 1200)
    with connect() as c:
        m = c.execute("SELECT nim FROM mentoring WHERE id=?", (mid,)).fetchone()
        if not m:
            raise HTTPException(404)
        lock_student(c, m["nim"])
        s = owned(c, u, m["nim"])
        m = c.execute("SELECT * FROM mentoring WHERE id=?", (mid,)).fetchone()
        if m["state"] not in ("Disetujui", "Selesai") or (u["role"] == "dosen" and u["ref"] != m["advisor"]):
            raise HTTPException(409, "Pilih sesi yang telah dikonfirmasi oleh PA terkait.")
        c.execute(
            "INSERT INTO t2_chat VALUES(?,?,?,?,?)",
            (secrets.token_hex(12), mid, u["role"], body, now().isoformat()),
        )
        for role in ("mahasiswa", "dosen"):
            if role != u["role"] and (role != "dosen" or m["advisor"] == s["pembimbing_akademik"]):
                event(
                    c,
                    m["nim"],
                    role,
                    "Catatan baru pada bimbingan " + m["start_at"][:10],
                    "/bimbingan?sesi=" + mid,
                )
    flash(req, "Catatan terkirim.")
    return redirect("/bimbingan?sesi=" + mid)


@router.post("/konfirmasi/batch")
async def batch(req: Request):
    u = need(req, "kajur")
    f = await form(req)
    try:
        ids = json.loads(f.get("ids", ""))
        if (
            not isinstance(ids, list)
            or not 0 < len(ids) <= 5000
            or not all(isinstance(x, str) for x in ids)
            or len(ids) != len(set(ids))
        ):
            raise ValueError
    except (TypeError, ValueError):
        raise HTTPException(422, "Pilihan kartu tidak valid.")
    with connect() as c:
        for nim in sorted({get_confirmation(c, u, i)["nim"] for i in ids}):
            lock_student(c, nim)
        for cid in ids:
            r = get_confirmation(c, u, cid)
            if r["state"] != "Menunggu Kajur":
                raise HTTPException(409, "Status kartu berubah. Tidak ada kartu yang disahkan.")
            completed_meetings(c, r)
            c.execute(
                "UPDATE confirmations SET state='Disetujui Kajur',decided=?,decision_by=?,note='' WHERE id=?",
                (stamp(), u["login"], cid),
            )
            audit(c, u, "Pengesahan kartu massal", cid, r["state"], "Disetujui Kajur")
            event(c, r["nim"], "mahasiswa", "Kartu empat sesi disahkan Kajur.", "/konfirmasi")
    flash(req, f"{len(ids)} kartu disahkan.")
    return redirect("/konfirmasi")


def sheet(name, headers, rows):
    book = openpyxl.Workbook()
    ws = book.active
    ws.title = "Topik 2"
    ws.append(headers)
    for row in rows:
        ws.append(row)
        for cell in ws[ws.max_row]:
            if isinstance(cell.value, str):
                cell.data_type = "s"
    for col in ws.columns:
        ws.column_dimensions[col[0].column_letter].width = min(
            54, max(len(str(c.value or "")) for c in col) + 5
        )
        col[0].fill = openpyxl.styles.PatternFill("solid", fgColor="174992")
        col[0].font = openpyxl.styles.Font(bold=True, color="FFFFFF")
    ws.auto_filter.ref = ws.dimensions
    ws.freeze_panes = "B2"
    buf = io.BytesIO()
    book.save(buf)
    return Response(
        buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{name}.xlsx"', "Cache-Control": "no-store"},
    )


def upload_rows(name, b):
    try:
        if name.endswith(".csv"):
            decoded = b.decode("utf-8-sig")
            rows = list(
                csv.reader(io.StringIO(decoded), delimiter=";" if ";" in decoded.splitlines()[0] else ",")
            )
        elif name.endswith(".xlsx"):
            with zipfile.ZipFile(io.BytesIO(b)) as z:
                if sum(i.file_size for i in z.infolist()) > 12000000 or len(z.infolist()) > 200:
                    raise ValueError
            wb = openpyxl.load_workbook(io.BytesIO(b), read_only=True, keep_links=False)
            rows = list(wb.active.iter_rows(max_row=2002, max_col=11, values_only=True))
            wb.close()
        else:
            raise ValueError
        headers = [str(x or "").lower().strip() for x in rows[0]]
        while headers and not headers[-1]:
            headers.pop()
        if headers not in (["nim"], ["nim", *FIELDS]):
            raise ValueError
        out = [dict(zip(headers, row)) for row in rows[1:] if any(x is not None and x != "" for x in row)]
        if not 1 <= len(out) <= 2000:
            raise ValueError
        return out
    except (
        KeyError,
        ValueError,
        TypeError,
        OverflowError,
        IndexError,
        csv.Error,
        zipfile.BadZipFile,
        ParseError,
        OSError,
        RuntimeError,
        openpyxl.utils.exceptions.InvalidFileException,
    ):
        raise HTTPException(422, "Pakai templat CSV/XLSX, 1–2.000 baris, maksimal 2 MB.")


@router.get("/t2/template")
def template(req: Request):
    need(req, *STAFF)
    return sheet("format-prediksi", ["NIM", *FIELDS], [])


def result_row(s, p=None):
    p = s["prediction"] if p is None else p
    return {
        "nim": s["nim"],
        "nama": s["nama_mahasiswa"],
        "pa": full_name(s["pembimbing_akademik"]),
        "tahun": s["angkatan"],
        "bulan": p.get(MONTHS),
        "tanggal": p.get("perkiraan_bulan_lulus"),
        "sumber": s["asal_hasil"] if p is s["prediction"] else "Simulasi berkas",
    }


def export(rows, name):
    return sheet(
        name,
        [
            "NIM",
            "Nama",
            "Angkatan",
            "Dosen PA",
            "Estimasi (bulan)",
            "Selisih di atas 48 bulan",
            "Sumber sementara",
        ],
        [
            [
                r["nim"],
                r["nama"],
                r["tahun"],
                r["pa"],
                r["bulan"],
                max(0, (r["bulan"] or 0) - 48) if r["bulan"] else None,
                r["sumber"],
            ]
            for r in rows
        ],
    )


@router.get("/t2/unduh")
def download(req: Request):
    u = need(req, *STAFF)
    risk = req.query_params.get("risk") == "1"
    with connect() as c:
        rows = filtered(req, scope(c, u))
        if risk:
            rows = sorted([s for s in rows if months(s) > 48], key=months, reverse=True)
        audit(c, u, "Ekspor peringatan" if risk else "Ekspor rekap", "Topik 2", None, {"jumlah": len(rows)})
        return export([result_row(s) for s in rows], "peringatan" if risk else "rekap-prediksi")


@router.post("/t2/hitung")
async def calculate(req: Request):
    u = need(req, *STAFF)
    f = await form(req)
    if f.get("mode") == "simulasi":
        prediction = infer(parse(f), now().year - 2)
        prediction.pop("perkiraan_bulan_lulus", None)
        return {"prediction": prediction}
    file = f.get("file")
    data = None
    if file:
        raw = await file.read(2000001)
        if len(raw) > 2000000:
            raise HTTPException(413, "Batas ukuran 2 MB.")
        data = upload_rows(file.filename.lower(), raw)
    with connect() as c:
        allowed = {s["nim"]: s for s in filtered(req, scope(c, u)) if s["status_mahasiswa"] == "aktif"}
        if data is None:
            data = [{"nim": f.get("nim")}] if f.get("nim") else [{"nim": n} for n in allowed]
        seen = set()
        results = []
        for i, row in enumerate(data, 2):
            nim = str(row.get("nim") or "").strip().upper()
            if nim not in allowed or nim in seen:
                raise HTTPException(422, f"Baris {i}: NIM ganda, tidak aktif, atau di luar akses.")
            seen.add(nim)
            s = allowed[nim]
            supplied = any(str(row.get(k) or "").strip() or row.get(k) == 0 for k in FIELDS)
            if supplied:
                try:
                    pred = infer(parse(row), s["angkatan"])
                except HTTPException as exc:
                    raise HTTPException(422, f"Baris {i}: {exc.detail}") from exc
            elif s["asal_hasil"] == "KHS":
                entry = c.execute("SELECT body FROM t2_khs WHERE nim=?", (nim,)).fetchone()
                pred = infer(json.loads(entry["body"]), s["angkatan"])
            else:
                pred = None
            result = result_row(s, pred)
            if not supplied:
                result["sumber"] = s["asal_hasil"]
            results.append(result)
        results.sort(key=lambda r: -(r["bulan"] or 0))
        if f.get("download") == "1":
            return export([r for r in results if (r["bulan"] or 0) > 48], "peringatan-hasil")
        return {"rows": results}
