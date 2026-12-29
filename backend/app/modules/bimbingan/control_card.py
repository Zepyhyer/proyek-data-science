"""Kartu Kontrol Bimbingan Akademik PDF generator (Revisi #16: format resmi TI UHO)."""
import io, json, hashlib, hmac
from datetime import date
from html import escape
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing

from backend.app.core.advisor_names import (
    KAJUR_OFFICIAL_NAME,
    KAJUR_OFFICIAL_NIP,
    canonical_advisor_name,
)

KAJUR_NAME = KAJUR_OFFICIAL_NAME
KAJUR_NIP = KAJUR_OFFICIAL_NIP
MONTHS = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]


def id_date(text):
    d = date.fromisoformat(str(text)[:10])
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}"


def period_label(meetings):
    dates = [date.fromisoformat(m["completed_date"]) for m in meetings]

    def term(d):
        if d.month >= 8:
            return ("GANJIL", d.year)
        if d.month == 1:
            return ("GANJIL", d.year - 1)
        return ("GENAP", d.year - 1)

    terms = {term(d) for d in dates}
    if len(terms) == 1:
        sem, y = next(iter(terms))
        return f"SEMESTER {sem} T.A. {y}/{y + 1}"
    return (
        f"PERIODE {MONTHS[min(dates).month - 1].upper()} {min(dates).year} – "
        f"{MONTHS[max(dates).month - 1].upper()} {max(dates).year} (LINTAS SEMESTER)"
    )


def verification_token(key, r, meetings):
    material = {
        "id": r["id"],
        "state": r["state"],
        "decided": r["decided"],
        "decision_by": r["decision_by"],
        "nim": r["nim"],
        "cycle": r["cycle"],
        "name": json.loads(r["data"])["nama_mahasiswa"],
        "sessions": [
            {k: m[k] for k in ("id", "start_at", "end_at", "topic", "advisor", "completed_date", "state")}
            for m in meetings
        ],
    }
    return hmac.new(
        key.encode(),
        json.dumps(material, sort_keys=True, ensure_ascii=False).encode(),
        hashlib.sha256,
    ).hexdigest()[:40]


def draw_control_card(root, r, meetings, verify_url, contains_demo=False):
    """One-page A4 official TI UHO Kartu Kontrol Bimbingan Akademik layout (Revisi #16)."""
    from reportlab.pdfgen.canvas import Canvas
    from reportlab.graphics import renderPDF
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    font_dir = Path(root) / "static/pdf-fonts"
    pdfmetrics.registerFont(TTFont("CardSerif", str(font_dir / "LiberationSerif-Regular.ttf")))
    pdfmetrics.registerFont(TTFont("CardSerifBold", str(font_dir / "LiberationSerif-Bold.ttf")))

    out = io.BytesIO()
    W, H = 595.32, 841.92
    cv = Canvas(out, pagesize=(W, H), pageCompression=1)
    cv.setTitle("Kartu Kontrol Bimbingan Akademik - TI UHO")

    def line(x, y, x2, y2):
        cv.line(x, H - y, x2, H - y2)

    def text(x, y, value, size=12, bold=True, center=False):
        cv.setFont("CardSerifBold" if bold else "CardSerif", size)
        (cv.drawCentredString if center else cv.drawString)(x, H - y, str(value))

    def fitted(x, y, value, width, size=12, bold=True, center=False):
        font = "CardSerifBold" if bold else "CardSerif"
        while size > 7.5 and cv.stringWidth(str(value), font, size) > width:
            size -= 0.25
        text(x, y, value, size, bold, center)

    def paragraph(x, top, w, h, value, size=10, bold=False, align=0):
        raw = escape(str(value)).replace("\n", "<br/>")
        style = ParagraphStyle(
            "cell",
            fontName="CardSerifBold" if bold else "CardSerif",
            fontSize=size,
            leading=size + 1.4,
            alignment=align,
        )
        for fs in (size, 9, 8, 7.5):
            style = ParagraphStyle(
                "cell",
                fontName="CardSerifBold" if bold else "CardSerif",
                fontSize=fs,
                leading=fs + 1.4,
                alignment=align,
            )
            para = Paragraph(raw, style)
            _, ph = para.wrap(w, h)
            if ph <= h:
                para.drawOn(cv, x, H - top - ph)
                return
        short = str(value)
        while short:
            short = short[:-10]
            para = Paragraph(escape(short) + "…", style)
            _, ph = para.wrap(w, h)
            if ph <= h:
                para.drawOn(cv, x, H - top - ph)
                return

    # Kop Surat Resmi Prodi Teknik Informatika UHO
    logo = Path(root) / "static/uho-control-card-logo.png"
    if logo.exists():
        cv.drawImage(str(logo), 45.0, H - 150.0, 62.0, 62.0, mask="auto")

    for y, txt, fs, x in [
        (98.0, "KEMENTERIAN PENDIDIKAN, KEBUDAYAAN, RISET DAN TEKNOLOGI", 12, 334),
        (112.5, "UNIVERSITAS HALU OLEO", 12, 334),
        (127.0, "FAKULTAS TEKNIK", 12, 334),
        (141.5, "PROGRAM STUDI TEKNIK INFORMATIKA", 12, 334),
        (155.0, "Jln. H.E.A Mokodompit No. 8 Kampus Baru UHO Bumi Tridharma Anduonohu", 10.8, 334),
        (168.0, "Kendari,93232,Telp: +62 401 3196237, Fax: +62 401 3195287", 10.8, 298),
    ]:
        fitted(x, y, txt, 430 if x == 334 else 510, fs, center=True)

    cv.setFillColor(colors.HexColor("#1C4F82"))
    text(298, 181.0, "www.ti.eng.uho.ac.id", 10.8, False, True)
    cv.setStrokeColor(colors.HexColor("#1C4F82"))
    cv.setLineWidth(0.7)
    line(250.5, 182.5, 345.5, 182.5)

    # Garis hitam tebal kop surat sesuai contoh resmi
    cv.setFillColor(colors.black)
    cv.setStrokeColor(colors.black)
    cv.setLineWidth(2.2)
    line(41.16, 190.0, 554.38, 190.0)

    # Judul Dokumen
    text(298, 217.5, "KARTU KONTROL BIMBINGAN AKADEMIK", 12, True, True)
    fitted(298, 233.5, period_label(meetings), 462, 12, center=True)

    # Identitas Mahasiswa
    student = json.loads(r["data"])
    nama_upper = str(student.get("nama_mahasiswa") or student.get("Nama_Mahasiswa") or r.get("name") or "").strip().upper()
    text(63.98, 265.0, "Nama Mahasiswa", 11.5, True)
    fitted(156.02, 265.0, ": " + nama_upper, 372, 11.5, True)
    text(63.98, 281.0, "NIM", 11.5, True)
    text(156.02, 281.0, ": " + str(r["nim"]).upper(), 11.5, True)

    # Tabel 4 Sesi Bimbingan (proporsi sesuai contoh resmi)
    xs = (66.62, 94.58, 207.17, 401.59, 528.94)
    ys = (288.0, 317.0, 385.0, 453.0, 521.0, 589.0)
    cv.setLineWidth(0.6)
    for x in xs:
        line(x, ys[0], x, ys[-1])
    for y in ys:
        line(xs[0], y, xs[-1], y)

    for i, txt in enumerate(("No", "Tanggal Bimbingan", "Materi Bimbingan")):
        fitted((xs[i] + xs[i + 1]) / 2, 306.0, txt, xs[i + 1] - xs[i] - 4, 11.5, center=True)
    text((xs[3] + xs[4]) / 2, 300.0, "Nama dan Paraf", 11.5, True, True)
    text((xs[3] + xs[4]) / 2, 313.0, "Dosen PA", 11.5, True, True)

    for i, m in enumerate(meetings[:4]):
        top, bot = ys[i + 1], ys[i + 2]
        text((xs[0] + xs[1]) / 2, (top + bot) / 2 + 4, str(i + 1), 11.5, True, True)
        paragraph(xs[1] + 5, top + 7, xs[2] - xs[1] - 10, bot - top - 14, id_date(m["completed_date"]), 10)
        paragraph(
            xs[2] + 5,
            top + 7,
            xs[3] - xs[2] - 10,
            bot - top - 14,
            str(m["topic"]).replace(" (contoh)", ""),
            10,
        )
        advisor_official = canonical_advisor_name(m.get("advisor")) or str(m.get("advisor") or "")
        # Ruang paraf basah di atas, nama lengkap + gelar dosen PA dalam kurung di bagian bawah sel
        paragraph(
            xs[3] + 3,
            bot - 26,
            xs[4] - xs[3] - 6,
            24,
            "(" + advisor_official.upper() + ")",
            8.5,
            True,
            1,
        )

    # Blok Pengesahan Ketua Program Studi (kanan bawah, sesuai contoh resmi)
    decided_txt = id_date(r["decided"]) if r.get("decided") else "2026"
    text(340.39, 625.0, "Kendari, " + decided_txt, 11.5, True)
    text(340.39, 639.0, "Ketua Program Studi,", 11.5, True)
    fitted(340.39, 696.0, KAJUR_NAME, 188, 11.5, True)
    cv.setLineWidth(0.75)
    name_w = min(188.0, cv.stringWidth(KAJUR_NAME, "CardSerifBold", 11.5))
    line(340.39, 698.2, 340.39 + name_w, 698.2)
    text(340.39, 710.5, "NIP : " + KAJUR_NIP, 11.5, True)

    # QR verifikasi internal ringkas di pojok kiri bawah agar fitur verifikasi tetap bekerja rapi
    if verify_url:
        q = QrCodeWidget(verify_url)
        x0, y0, x1, y1 = q.getBounds()
        side = 56
        dr = Drawing(
            side,
            side,
            transform=[
                side / (x1 - x0), 0, 0, side / (y1 - y0),
                -x0 * side / (x1 - x0), -y0 * side / (y1 - y0),
            ],
        )
        dr.add(q)
        renderPDF.draw(dr, cv, 66.62, H - 702)
        cv.setFillColor(colors.HexColor("#5b6b82"))
        text(66.62, 712.0, "Verifikasi internal sistem", 7.5, False)
        cv.setFillColor(colors.black)

    from backend.app.core.config import DEMO
    if contains_demo or DEMO:text(480,750,'DEMO',9,True)
    cv.showPage()
    cv.save()
    return out.getvalue()
