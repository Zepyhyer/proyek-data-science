"""Portal MCP (Model Context Protocol) tools & knowledge resources for TI Academic Assistant.

All tools are strictly read-only and scoped to the authenticated user's role & permissions.
The exact same tool schemas and handlers power:
  1. Groq LLM tool-calling inside TI Academic Assistant (/api/assistant/query)
  2. Standard MCP JSON-RPC 2.0 server (/api/mcp and stdio `python -m backend.app.modules.asisten.mcp_server`)
"""
from __future__ import annotations

from collections import Counter
from datetime import date
import json
import re
import unicodedata
from typing import Any
from urllib.parse import urlencode

from backend.app.core.database import now
from backend.app.core.navigation import NAV, ROLES
from backend.app.shared.alerts import TOPIC_LINKS, topic_link
from backend.app.shared.portal_contract import advisor_rank, notes_for, summary


PORTAL_ARCHITECTURE_DOC = """# Sistem Informasi Akademik Terpadu — Jurusan Teknik Informatika FT UHO

Aplikasi web terpadu (FastAPI + React/Vite + SQLite/PostgreSQL) untuk Jurusan Teknik Informatika Universitas Halu Oleo (TI UHO) dengan 4 peran pengguna:
- **Mahasiswa**: memantau IPK/IPS/SKS, estimasi masa studi, bimbingan & Kartu Bimbingan 4 Sesi, pengajuan & progres Tugas Akhir, pemetaan minat & laporan prestasi, cek kemiripan judul TA, dan pengisian EDOM.
- **Dosen PA / Dosen TI**: memantau mahasiswa bimbingan PA, menyetujui jadwal & Kartu Bimbingan 4 Sesi, memantau TA bimbingan/pengujian, melihat jadwal ujian & kuota beban dosen, memantau minat/prestasi bimbingan, cek riset, dan melihat hasil EDOM pribadi.
- **Administrator** & **Ketua Jurusan (Kajur / Super Admin)**: akses menyeluruh lintas prodi untuk seluruh 5 layanan, penetapan PA, pengesahan Kartu 4 Sesi, seleksi judul & penetapan pembimbing/penguji TA, penjadwalan ujian, pemantauan kelulusan, verifikasi prestasi, pengelolaan EDOM, pembuatan akun mahasiswa baru, dan audit sistem/model (khusus Kajur).

## 5 Modul Terpadu (Topik 1–5)
1. **Topik 1 — Tugas Akhir (TA)**:
   - Rekomendasi otomatis Pembimbing 1 (P1), Pembimbing 2 (P2), serta Tim Penguji (1 Ketua Penguji + 2 Anggota Penguji) berbasis model relevansi TF-IDF/BM25/profil KBK (75%) + pemerataan beban kuota (25%) untuk 18 dosen kandidat TI.
   - Penentuan Ketua Penguji memprioritaskan kombinasi skor rekomendasi tertinggi (60%) dan beban menguji aktif paling rendah (40%), dengan pengecualian dosen yang hanya berperan sebagai Anggota Penguji (Muhammad Irwan Syahib dan Ryan Rinaldi Hadistio). Kajur/Admin dapat mengubah urutan Ketua & Anggota Penguji langsung di pop-up (drag-and-drop atau tombol panah atas/bawah) sambil melihat skor rekomendasi (%) dari model.
   - Kuota seragam setiap dosen TI per semester: Pembimbing 1 maks. 8, Pembimbing 2 maks. 8, Ketua Penguji maks. 8, dan Anggota Penguji (gabungan Anggota Penguji 1 + Anggota Penguji 2) maks. 8 mahasiswa. Melebihi 8 ditandai OVER.
   - Alur 5 tahap TA: (1) Pengajuan Judul / Belum Proposal (setelah penetapan pembimbing namun belum proposal, batas durasi 90 hari dengan peringatan oranye) -> (2) Pengajuan Proposal (12 berkas SOP) -> (3) Sidang Komisi (6 berkas SOP, tanpa ajukan jadwal ujian) -> (4) Ujian Skripsi (14 berkas SOP; batas total Proposal menuju Skripsi 180 hari dengan peringatan merah jika lewat) -> (5) Yudisium / Wisuda (5 berkas Yudisium).
   - Aturan jadwal & transisi tahap: Jadwal ujian hari Jumat (Pagi 08:00–10:00, Siang 13:00–15:00, Sore 15:30–17:30) dioptimasi dengan MILP agar bebas bentrok jadwal mengajar dosen. Rentang minimal antar tahap 30 hari; tombol lanjut tahap baru terbuka setelah tanggal jadwal ujian tahap sebelumnya terlewati; tombol Tandai Lulus aktif setelah 5/5 berkas Yudisium lengkap.
   - Halaman Monitoring TA mendukung pencarian (hanya TA, tanpa mencampur Dosen PA), filter Dosen TA & Peran TA (Pembimbing/P1/P2/Penguji/Ketua/Anggota), sorting animasi per kolom, status durasi (`Dalam batas` / `Melewati Batas` / `Lulus`), dan rekap kelulusan per tahun & semester di Kuota & Beban Dosen.
2. **Topik 2 — Akademik, Bimbingan PA & Estimasi Kelulusan**:
   - Pemantauan IPK, IPS, SKS, grafik perkembangan per semester, dan estimasi lama studi berbasis model Ridge Regression (ambang tepat waktu 48 bulan; memerlukan data minimal semester 4).
   - Pengelolaan Penasihat Akademik (PA), pengajuan jadwal bimbingan, catatan bimbingan, dan Kartu Bimbingan 4 Sesi (konfirmasi PA lalu pengesahan Kajur).
   - Catatan metodologi: Estimasi adalah alat bantu pendampingan dini, bukan kepastian kelulusan atau keputusan DO.
3. **Topik 3 — Minat, Bakat & Prestasi**:
   - Pemetaan minat & bakat mahasiswa ke kategori KBK (KCV, RPL, Jaringan/KBJ, Data Science/AI, dll.), uji simulasi pemetaan minat, Rekomendasi Optimasi PA, serta pelaporan & verifikasi berkas prestasi mahasiswa.
4. **Topik 4 — Riset, Arsip & Kemiripan Judul TA**:
   - Pemeriksaan kemiripan judul TA terhadap arsip TA TI UHO, Tren Topik TA per tahun, Keselarasan Roadmap Penelitian, direktori Dosen & Penguji riset, dan Arsip Tugas Akhir.
   - Skor kemiripan adalah bahan peninjauan awal, bukan keputusan plagiarisme.
5. **Topik 5 — Evaluasi Dosen Oleh Mahasiswa (EDOM)**:
   - Pengisian kuesioner EDOM skala 1–5 oleh mahasiswa pada periode terbuka secara anonim.
   - Rekap hasil EDOM hanya menampilkan kelompok dengan minimal 5 respons pada periode tertutup dan tidak pernah menampilkan identitas responden.

## Prinsip Keamanan & Privasi Asisten
- Selalu mematuhi hak akses peran pengguna yang sedang login.
- Tidak pernah mengungkapkan kata sandi, token, kunci API, identitas responden EDOM, atau data mahasiswa di luar cakupan akun.
- Selalu bersifat read-only (tidak mengubah database secara otomatis); untuk menjalankan prediksi massal, sistem menampilkan tombol konfirmasi eksplisit di antarmuka.
"""

SOP_TUGAS_AKHIR_DOC = """# SOP & Alur Tugas Akhir TI UHO (5 Tahap)

1. **Pengajuan Judul / Belum Proposal**:
   - Mahasiswa mengajukan judul, abstrak, serta dokumen pendukung (Pengajuan Judul, Matriks TA, Kemiripan Judul).
   - Pembimbing rekomendasi muncul di akun Kajur/Admin untuk ditetapkan (belum tampil di mahasiswa sampai ditetapkan Kajur). Jika ditolak Kajur beserta catatan, mahasiswa dapat merevisi pengajuan melalui pop-up revisi.
   - Setelah pembimbing ditetapkan namun mahasiswa belum seminar Proposal, batas durasi pemantauan adalah **90 hari** (diberi peringatan warna **oranye** jika melewati 90 hari).
2. **Pengajuan Proposal**:
   - Setelah pembimbing ditetapkan, mahasiswa mengunggah 12 berkas pendaftaran ujian proposal (SOP Jurusan) lalu menekan **Ajukan Jadwal**.
   - Jadwal ujian otomatis dialokasikan pada hari Jumat (Pagi/Siang/Sore) minimal 30 hari ke depan tanpa bentrok jadwal mengajar dosen, dan dapat diedit/di-fix oleh Kajur/Admin.
   - Batas durasi penyelesaian dari **Proposal menuju Skripsi** adalah **180 hari** (selama <= 180 hari berstatus aman / `Dalam batas`; jika melewati 180 hari diberi peringatan warna **merah**).
3. **Sidang Komisi**:
   - Terbuka setelah jadwal Ujian Proposal terlewati.
   - Mahasiswa mengunggah 6 berkas pendaftaran Sidang Komisi (Formulir, KRS TA, Berita Acara Ujian Proposal, Kartu Bimbingan min. 4–8x, Naskah BAB I–VI, Bahan Presentasi). Tahap Sidang Komisi tidak memerlukan ajukan jadwal ujian tersendiri.
   - Mengikuti batas durasi Proposal menuju Skripsi sebesar **180 hari** (minimal 30 hari antar tahap).
4. **Ujian Skripsi**:
   - Mahasiswa mengunggah 14 berkas pendaftaran Ujian Skripsi (termasuk Transkrip IPK >= 2,76 tanpa nilai E, TOEFL, cek similarity <= 20%, bukti submisi jurnal, dll.) lalu menekan **Ajukan Jadwal**.
5. **Yudisium / Wisuda**:
   - Terbuka setelah jadwal Ujian Skripsi terlewati.
   - Mahasiswa mengunggah 5 berkas kelengkapan Yudisium; setelah lengkap 5/5, Kajur dapat mengesahkan status **Lulus / Wisuda** di Monitoring Tugas Akhir.
"""


def _norm(s: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+(?:[.,][0-9]+)?", unicodedata.normalize("NFKC", str(s or "")).casefold()))


def _fmt_num(v: Any, digits: int = 2) -> str:
    if v is None:
        return "belum tersedia"
    try:
        return f"{float(v):.{digits}f}".replace(".", ",")
    except (TypeError, ValueError):
        return str(v)


def _nav_for_role(role: str) -> list[dict[str, str]]:
    seen = set()
    out = []
    for path, label, _ in NAV.get(role, []):
        if path in seen:
            continue
        seen.add(path)
        out.append({"title": label, "url": "/" + path, "slug": path})
    return out


MCP_RESOURCES: list[dict[str, str]] = [
    {
        "uri": "portal://architecture",
        "name": "Arsitektur & Modul Portal TI UHO",
        "description": "Gambaran menyeluruh 5 modul terpadu (Tugas Akhir, Akademik & Kelulusan, Minat & Prestasi, Riset & Kemiripan TA, EDOM), peran pengguna, dan aturan keamanan.",
        "mimeType": "text/markdown",
    },
    {
        "uri": "portal://sop-tugas-akhir",
        "name": "SOP 5 Tahap Tugas Akhir TI UHO",
        "description": "Alur lengkap Pengajuan Judul / Belum Proposal (90 hari oranye) -> Proposal ke Skripsi (180 hari merah, 12/6/14 berkas) -> Yudisium (5 berkas), jadwal Jumat, dan aturan durasi.",
        "mimeType": "text/markdown",
    },
    {
        "uri": "portal://navigation",
        "name": "Daftar Menu & Halaman Sesuai Role",
        "description": "Daftar rute dan label halaman portal yang boleh diakses oleh akun yang sedang aktif.",
        "mimeType": "application/json",
    },
]


MCP_TOOL_SPECS: list[dict[str, Any]] = [
    {
        "name": "get_portal_knowledge",
        "description": (
            "Ambil dokumentasi fitur, SOP alur Tugas Akhir (5 tahap, berkas 12/6/14/5, batas 90/180 hari, "
            "minimal 30 hari, jadwal Jumat, Ketua & Anggota Penguji, kuota 8), panduan EDOM/PA/Riset, "
            "serta daftar halaman menu yang dapat diakses akun pengguna."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "topic": {
                    "type": "string",
                    "description": "Topik panduan: 'all', 'tugas_akhir', 'akademik', 'minat', 'riset', 'edom', atau kata kunci menu.",
                }
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_tugas_akhir_summary",
        "description": (
            "Ambil ringkasan real-time Tugas Akhir (Topik 1) sesuai cakupan akun: total TA, jumlah aktif/lulus/"
            "melewati batas, sebaran per tahap, daftar mahasiswa melewati batas, pengajuan judul menunggu, "
            "dan ringkasan kuota/beban dosen TI serta lulusan per semester."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "focus": {
                    "type": "string",
                    "enum": ["ringkasan", "lewat_batas", "pengajuan", "beban_dosen", "lulusan"],
                    "description": "Fokus data yang diminta (default 'ringkasan').",
                },
                "dosen_nama": {
                    "type": "string",
                    "description": "Opsional: filter nama dosen untuk cek beban/mahasiswa TA dosen tersebut.",
                },
                "limit": {
                    "type": "integer",
                    "description": "Maksimal baris daftar yang dikembalikan (default 10, maks 20).",
                },
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_tugas_akhir_detail",
        "description": (
            "Ambil detail Tugas Akhir mahasiswa tertentu (tahap, pembimbing P1/P2, Ketua & Anggota Penguji, "
            "skor rekomendasi model penguji %, kelengkapan berkas, batas durasi) dan/atau jadwal ujian TA "
            "(jadwal resmi maupun rekomendasi hari Jumat) dalam cakupan akun."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Opsional: NIM (mis. E1E124003) atau nama mahasiswa dalam cakupan akun.",
                },
                "include_schedule": {
                    "type": "boolean",
                    "description": "Sertakan daftar jadwal ujian TA dalam cakupan akun (default true).",
                },
                "include_examiner_scores": {
                    "type": "boolean",
                    "description": "Hitung skor rekomendasi model (%) untuk tim penguji mahasiswa jika 1 mahasiswa cocok.",
                },
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_akademik_mahasiswa",
        "description": (
            "Ambil data akademik & estimasi kelulusan (Topik 2) sesuai cakupan akun: ringkasan IPK/IPS/SKS, "
            "estimasi lama studi (ambang 48 bulan), pencarian mahasiswa by NIM/nama, filter IPK/IPS/SKS, "
            "filter angkatan, daftar mahasiswa berisiko telat lulus, atau ranking kebutuhan pendampingan per dosen PA (Admin/Kajur)."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Opsional: NIM atau nama mahasiswa.",
                },
                "angkatan": {
                    "type": "string",
                    "description": "Opsional: tahun angkatan (mis. '2024', '2023').",
                },
                "only_risk": {
                    "type": "boolean",
                    "description": "Jika true, tampilkan mahasiswa berisiko / perlu tindak lanjut PA.",
                },
                "metric": {
                    "type": "string",
                    "enum": ["ipk", "ips", "sks"],
                    "description": "Opsional: filter metrik akademik.",
                },
                "operator": {
                    "type": "string",
                    "enum": ["lt", "lte", "gt", "gte"],
                    "description": "Operator pembanding untuk metric.",
                },
                "threshold": {
                    "type": "number",
                    "description": "Nilai ambang untuk metric (mis. 3.0 untuk IPK di bawah 3,0).",
                },
                "rank_advisors": {
                    "type": "boolean",
                    "description": "Jika true (Admin/Kajur), tampilkan perbandingan beban tindak lanjut lintas dosen PA.",
                },
                "limit": {
                    "type": "integer",
                    "description": "Maksimal daftar mahasiswa yang dikembalikan (default 10, maks 20).",
                },
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_minat_prestasi_summary",
        "description": (
            "Ambil data Minat, Bakat & Prestasi (Topik 3) dalam cakupan akun: jumlah mahasiswa yang sudah/belum "
            "mengisi profil minat, sebaran kategori minat utama, serta jumlah & ringkasan laporan prestasi "
            "(menunggu verifikasi maupun terverifikasi)."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "focus": {
                    "type": "string",
                    "enum": ["ringkasan", "belum_isi_minat", "prestasi_menunggu", "prestasi_terverifikasi"],
                    "description": "Fokus tampilan (default 'ringkasan').",
                },
                "limit": {
                    "type": "integer",
                    "description": "Maksimal item daftar (default 10, maks 20).",
                },
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_riset_kemiripan_summary",
        "description": (
            "Ambil data Riset, Arsip TA & Kemiripan Judul (Topik 4): total arsip TA, kelompok tren topik teratas, "
            "ambang kemiripan judul, dan riwayat pengecekan kemiripan milik akun saat ini."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "include_topics": {
                    "type": "boolean",
                    "description": "Sertakan daftar kelompok tren topik TA (default true).",
                }
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_edom_summary",
        "description": (
            "Ambil data Evaluasi Dosen Oleh Mahasiswa / EDOM (Topik 5) sesuai hak akses: daftar & status pengisian "
            "EDOM mahasiswa (periode terbuka), atau rekap hasil EDOM periode tertutup (min. 5 respons, anonim), "
            "periode terbuka, partisipasi belum diisi, dan peringatan skor rata-rata < 3,0 untuk Dosen/Admin/Kajur."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "include_low_scores": {
                    "type": "boolean",
                    "description": "Sertakan daftar mata kuliah dengan rata-rata < 3,0 jika berhak (default true).",
                }
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_peringatan_dan_bimbingan",
        "description": (
            "Ambil peringatan dini aktif lintas 5 layanan portal, status catatan/jadwal bimbingan PA, "
            "mahasiswa yang belum bimbingan, dan status Kartu Bimbingan 4 Sesi dalam cakupan akun."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "topic": {
                    "type": "integer",
                    "description": "Opsional: filter topik peringatan (1=TA, 2=Akademik, 3=Minat, 4=Riset, 5=EDOM).",
                },
                "include_bimbingan": {
                    "type": "boolean",
                    "description": "Sertakan ringkasan jadwal/catatan bimbingan & Kartu 4 Sesi (default true).",
                },
            },
            "additionalProperties": False,
        },
    },
]


def to_groq_tools() -> list[dict[str, Any]]:
    """Convert MCP tool specs into OpenAI/Groq Chat Completions tool definitions."""
    return [
        {
            "type": "function",
            "function": {
                "name": spec["name"],
                "description": spec["description"],
                "parameters": spec["inputSchema"],
            },
        }
        for spec in MCP_TOOL_SPECS
    ]


class PortalMCPContext:
    """Role-scoped read-only execution context for Portal MCP tools & resources."""

    def __init__(
        self,
        u: dict[str, Any],
        c: Any,
        rows: list[dict[str, Any]],
        all_alerts: list[dict[str, Any]],
        nav: list[tuple[str, str, str]] | None = None,
        page: str = "",
    ):
        self.u = u
        self.c = c
        self.rows = rows
        self.all_alerts = all_alerts
        self.nav = nav if nav is not None else NAV.get(u["role"], [])
        self.page = page or ""
        self.role = u["role"]
        self.staff = self.role in ("admin", "kajur")
        self.allowed_nims = {s["NIM"].upper() for s in rows}
        self.active_rows = [s for s in rows if str(s.get("status_mahasiswa", "")).lower() == "aktif"]
        self.active_nims = {s["NIM"].upper() for s in self.active_rows}
        self._collected_links: list[dict[str, str]] = []

    def add_link(self, title: str, url: str, subtitle: str = "") -> None:
        if not url or not title:
            return
        if any(x["url"] == url and x["title"] == title for x in self._collected_links):
            return
        self._collected_links.append({"title": title, "subtitle": subtitle, "url": url})

    @property
    def collected_links(self) -> list[dict[str, str]]:
        return self._collected_links[:10]

    def read_resource(self, uri: str) -> dict[str, Any]:
        if uri == "portal://architecture":
            return {"uri": uri, "mimeType": "text/markdown", "text": PORTAL_ARCHITECTURE_DOC}
        if uri == "portal://sop-tugas-akhir":
            return {"uri": uri, "mimeType": "text/markdown", "text": SOP_TUGAS_AKHIR_DOC}
        if uri == "portal://navigation":
            payload = {
                "role": self.role,
                "role_label": ROLES.get(self.role, self.role),
                "current_page": self.page,
                "menus": _nav_for_role(self.role),
            }
            return {"uri": uri, "mimeType": "application/json", "text": json.dumps(payload, ensure_ascii=False, indent=2)}
        raise KeyError(f"Resource tidak ditemukan: {uri}")

    def call_tool(self, name: str, arguments: dict[str, Any] | None = None) -> dict[str, Any]:
        args = arguments if isinstance(arguments, dict) else {}
        handlers = {
            "get_portal_knowledge": self._tool_portal_knowledge,
            "get_tugas_akhir_summary": self._tool_ta_summary,
            "get_tugas_akhir_detail": self._tool_ta_detail,
            "get_akademik_mahasiswa": self._tool_akademik,
            "get_minat_prestasi_summary": self._tool_minat_prestasi,
            "get_riset_kemiripan_summary": self._tool_riset,
            "get_edom_summary": self._tool_edom,
            "get_peringatan_dan_bimbingan": self._tool_peringatan_bimbingan,
        }
        fn = handlers.get(name)
        if not fn:
            return {"error": f"Tool tidak dikenal: {name}"}
        try:
            return fn(args)
        except Exception as exc:
            return {"error": f"Gagal menjalankan tool {name}: {exc}"}

    def _ta_role(self) -> str:
        return "admin" if self.role == "kajur" else self.role

    def _student_link(self, s: dict[str, Any]) -> None:
        self.add_link(
            s["Nama_Mahasiswa"],
            "/detail/" + s["NIM"],
            f"{s['NIM']} · Angkatan {s['Angkatan']} · IPK {_fmt_num(s.get('ipk'))} · {s.get('pred', '')}",
        )

    def _tool_portal_knowledge(self, args: dict[str, Any]) -> dict[str, Any]:
        topic = _norm(args.get("topic", "all"))
        menus = _nav_for_role(self.role)
        matched_menus = menus
        if topic and topic != "all":
            toks = [t for t in topic.split() if len(t) >= 2]
            filtered = [m for m in menus if any(t in _norm(m["title"] + " " + m["slug"]) for t in toks)]
            if filtered:
                matched_menus = filtered
        for m in matched_menus[:4]:
            self.add_link(m["title"], m["url"], "Halaman Layanan Akademik TI UHO")
        ta_only = any(k in topic for k in ("tugas akhir", "tugas_akhir", "ta", "skripsi", "proposal", "berkas", "penguji", "ketua"))
        return {
            "role": self.role,
            "role_label": ROLES.get(self.role, self.role),
            "current_page": self.page,
            "architecture": "" if ta_only else PORTAL_ARCHITECTURE_DOC,
            "sop_tugas_akhir": SOP_TUGAS_AKHIR_DOC if (ta_only or not topic or topic == "all") else "",
            "accessible_menus": [{"title": m["title"], "url": m["url"]} for m in matched_menus[:12]],
        }

    def _tool_ta_summary(self, args: dict[str, Any]) -> dict[str, Any]:
        from backend.app.modules.tugas_akhir.service import store

        ta = store()
        ta_role = self._ta_role()
        focus = str(args.get("focus") or "ringkasan").strip().lower()
        dosen_q = _norm(args.get("dosen_nama", ""))
        limit = max(1, min(15, int(args.get("limit") or 6)))

        mon = ta.scoped_monitor(ta_role, self.u["ref"])
        if dosen_q:
            mon = [
                m
                for m in mon
                if dosen_q in _norm(m.get("P1", ""))
                or dosen_q in _norm(m.get("P2", ""))
                or dosen_q in _norm(m.get("penguji", ""))
            ]

        tahap_counts = Counter(m.get("tahap") or "Lainnya" for m in mon)
        aktif = [m for m in mon if m.get("tahap") not in ("Wisuda", "DO")]
        lulus = [m for m in mon if m.get("tahap") == "Wisuda"]
        lewat = [m for m in aktif if m.get("lewat_batas")]
        this_year = now().year
        lulus_tahun_ini = [m for m in lulus if str(m.get("tahun_lulus") or "") == str(this_year)]
        lulus_per_sem = Counter(m.get("semester_lulus") for m in lulus if m.get("semester_lulus"))

        subs = ta.list_pengajuan(ta_role, self.u["ref"]) if (self.staff or self.role in ("mahasiswa", "dosen")) else []
        waiting_subs = [
            p
            for p in subs
            if str(p.get("status", "")).lower() in ("menunggu", "otomatis", "diajukan", "direvisi")
        ]

        tl = topic_link(1, self.u)
        self.add_link(tl["title"], tl["url"], "Monitoring & status Tugas Akhir")
        if self.staff:
            self.add_link("Seleksi Judul & Pembimbing", "/ta-rekomendasi", "Penetapan pembimbing & penguji TA")
            self.add_link("Kuota & Beban Dosen", "/ta-beban", "Beban bimbingan, penguji & lulusan per semester")
        elif self.role == "dosen":
            self.add_link("Kuota & Beban Dosen", "/ta-beban", "Sisa kuota P1, P2 & Penguji")

        res: dict[str, Any] = {
            "cakupan_role": self.role,
            "total_terdata": len(mon),
            "aktif_ta": len(aktif),
            "total_lulus": len(lulus),
            "lulus_tahun_ini": {"tahun": this_year, "jumlah": len(lulus_tahun_ini)},
            "lulus_per_semester": dict(lulus_per_sem.most_common(6)),
            "melewati_batas": len(lewat),
            "distribusi_tahap": dict(tahap_counts),
            "pengajuan_aktif_total": len(subs),
            "pengajuan_menunggu_keputusan": len(waiting_subs),
        }

        if focus in ("lewat_batas", "ringkasan"):
            lewat_sorted = sorted(lewat, key=lambda m: -(m.get("hari_n") or 0))
            res["daftar_melewati_batas"] = [
                {
                    "nim": m["nim"],
                    "nama": m["nama"],
                    "angkatan": m.get("angkatan"),
                    "tahap": m.get("tahap"),
                    "hari_berjalan": m.get("hari_n"),
                    "batas_hari": m.get("batas_hari"),
                    "warna_peringatan": "oranye" if m.get("lewat_batas_tone") == "warning" else "merah",
                }
                for m in lewat_sorted[:limit]
            ]

        if focus in ("pengajuan", "ringkasan") and subs:
            res["daftar_pengajuan"] = [
                {
                    "nim": p.get("nim"),
                    "nama": p.get("nama"),
                    "judul": str(p.get("judul") or "")[:120],
                    "status": p.get("status"),
                    "tahap_pengajuan": p.get("tahap_pengajuan"),
                    "p1": p.get("p1_nama"),
                    "p2": p.get("p2_nama"),
                }
                for p in subs[:limit]
            ]

        if focus in ("beban_dosen", "lulusan", "ringkasan") and self.role in ("admin", "kajur", "dosen"):
            profiles = ta.live_profiles()
            if self.role == "dosen" and not dosen_q:
                dk = ta.dosen_key(self.u["ref"])
                profiles = [p for p in profiles if p.get("key") == dk] or profiles
            elif dosen_q:
                profiles = [p for p in profiles if dosen_q in _norm(p.get("Dosen", ""))]
            over_list = [p for p in profiles if p.get("is_over")]
            res["dosen_over_kuota_count"] = len(over_list)
            if focus == "ringkasan" and self.staff:
                target_profiles = over_list[:limit]
            else:
                target_profiles = profiles[:limit]
            res["beban_dosen"] = [
                {
                    "dosen": p.get("Dosen"),
                    "kbk": p.get("KBK"),
                    "pembimbing_1": f"{p.get('P1', 0)}/{p.get('Kapasitas_P1', 8)}",
                    "pembimbing_2": f"{p.get('P2', 0)}/{p.get('Kapasitas_P2', 8)}",
                    "ketua_penguji": f"{p.get('Ketua_Penguji', 0)}/{p.get('Kapasitas_Ketua_Penguji', 8)}",
                    "anggota_penguji_1": p.get("Anggota_Penguji_1", 0),
                    "anggota_penguji_2": p.get("Anggota_Penguji_2", 0),
                    "anggota_penguji_total": f"{p.get('Anggota_Penguji', 0)}/{p.get('Kapasitas_Anggota_Penguji', 8)}",
                    "is_over": bool(p.get("is_over")),
                    "lulus_pembimbing_1": p.get("Lulus_P1", 0),
                    "lulus_pembimbing_2": p.get("Lulus_P2", 0),
                    "total_lulus": p.get("Lulus", 0),
                    **(
                        {
                            "lulus_p1_per_semester": p.get("lulus_p1_per_semester") or {},
                            "lulus_p2_per_semester": p.get("lulus_p2_per_semester") or {},
                            "lulus_per_semester": p.get("lulus_per_semester") or {},
                        }
                        if focus == "lulusan"
                        else {}
                    ),
                }
                for p in target_profiles
            ]

        return res

    def _tool_ta_detail(self, args: dict[str, Any]) -> dict[str, Any]:
        from backend.app.modules.tugas_akhir.service import store

        ta = store()
        ta_role = self._ta_role()
        q = str(args.get("query") or "").strip()
        include_schedule = args.get("include_schedule", True)
        include_scores = bool(args.get("include_examiner_scores", False))

        # Strict foreign NIM check
        explicit_nims = re.findall(r"\be1e1\d{5}\b", q.casefold())
        if any(n.upper() not in self.allowed_nims for n in explicit_nims):
            return {"error": "Mahasiswa tidak ditemukan dalam cakupan akun Anda."}

        mon = ta.scoped_monitor(ta_role, self.u["ref"])
        subs = ta.list_pengajuan(ta_role, self.u["ref"]) if (self.staff or self.role in ("mahasiswa", "dosen")) else []

        matched = mon
        if q:
            qn = _norm(q)
            if explicit_nims:
                target = {n.upper() for n in explicit_nims}
                matched = [m for m in mon if str(m.get("nim", "")).upper() in target]
            else:
                toks = [t for t in qn.split() if len(t) >= 2]
                matched = [
                    m
                    for m in mon
                    if toks and all(t in _norm(f"{m.get('nim', '')} {m.get('nama', '')} {m.get('judul', '')}") for t in toks)
                ]

        detail_rows = []
        for m in matched[:8]:
            penguji_raw = [x.strip() for x in str(m.get("penguji") or "").split("/") if x.strip()]
            item = {
                "nim": m.get("nim"),
                "nama": m.get("nama"),
                "angkatan": m.get("angkatan"),
                "judul": m.get("judul"),
                "tahap": m.get("tahap"),
                "p1": m.get("P1"),
                "p2": m.get("P2"),
                "ketua_penguji": m.get("ketua_penguji") or (penguji_raw[0] if penguji_raw else ""),
                "anggota_penguji": m.get("anggota_penguji") or penguji_raw[1:],
                "hari_berjalan": m.get("hari_n"),
                "batas_hari": m.get("batas_hari"),
                "sisa_hari": m.get("sisa_hari"),
                "lewat_batas": bool(m.get("lewat_batas")),
                "warna_peringatan": "oranye" if m.get("lewat_batas_tone") == "warning" else ("merah" if m.get("lewat_batas") else ""),
                "kategori": m.get("kategori"),
                "bisa_tandai_lulus": bool(m.get("bisa_tandai_lulus")),
                "alasan_belum_lulus": m.get("alasan_belum_lulus") or "",
                "semester_lulus": m.get("semester_lulus") or "",
            }
            if include_scores and len(matched) == 1 and penguji_raw:
                sc = ta.score_penguji_for_student(nim=m.get("nim", ""), judul=m.get("judul", ""), penguji_list=penguji_raw)
                item["skor_rekomendasi_penguji"] = sc.get("scores", {})
            detail_rows.append(item)

        matched_subs = subs
        if q:
            qn = _norm(q)
            matched_subs = [
                p
                for p in subs
                if qn in _norm(f"{p.get('nim', '')} {p.get('nama', '')} {p.get('judul', '')}")
            ]

        sub_summary = [
            {
                "id": p.get("id"),
                "nim": p.get("nim"),
                "nama": p.get("nama"),
                "judul": p.get("judul"),
                "status": p.get("status"),
                "tahap_pengajuan": p.get("tahap_pengajuan"),
                "p1": p.get("p1_nama"),
                "p2": p.get("p2_nama"),
                "penguji": p.get("penguji_nama"),
                "berkas_proposal": f"{p.get('berkas_proposal_count', 0)}/{p.get('berkas_proposal_total', 12)}",
                "berkas_komisi": f"{p.get('berkas_komisi_count', 0)}/{p.get('berkas_komisi_total', 6)}",
                "berkas_skripsi": f"{p.get('berkas_skripsi_count', 0)}/{p.get('berkas_skripsi_total', 14)}",
                "berkas_yudisium": f"{p.get('berkas_yudisium_count', 0)}/{p.get('berkas_yudisium_total', 5)}",
                "catatan_penolakan": p.get("catatan_penolakan") or "",
            }
            for p in matched_subs[:6]
        ]

        tl = topic_link(1, self.u)
        self.add_link(tl["title"], tl["url"], "Detail & status Tugas Akhir")

        out: dict[str, Any] = {
            "total_cocok": len(matched),
            "mahasiswa_ta": detail_rows,
            "pengajuan_portal": sub_summary,
        }

        if include_schedule:
            planned, official = ta.scoped_schedule(ta_role, self.u["ref"])
            self.add_link("Jadwal Ujian", "/ta-jadwal", "Jadwal ujian TA hari Jumat")
            if q:
                qn = _norm(q)
                planned = [x for x in planned if qn in _norm(f"{x.get('NIM', '')} {x.get('Mahasiswa', '')}")]
                official = [x for x in official if qn in _norm(f"{x.get('NIM', '')} {x.get('Mahasiswa', '')}")]
            out["jadwal_resmi_count"] = len(official)
            out["jadwal_optimasi_count"] = len(planned)
            out["jadwal_resmi"] = [
                {
                    "nim": x.get("NIM") or x.get("nim"),
                    "mahasiswa": x.get("Mahasiswa"),
                    "tahap": x.get("Jenis") or x.get("Tahap"),
                    "tanggal": x.get("Tanggal"),
                    "hari": x.get("Hari"),
                    "jam": x.get("Jam"),
                    "ruang": x.get("Ruang"),
                    "pembimbing": x.get("Pembimbing"),
                    "penguji": x.get("Penguji"),
                }
                for x in official[:10]
            ]
            out["jadwal_optimasi"] = [
                {
                    "nim": x.get("NIM"),
                    "mahasiswa": x.get("Mahasiswa"),
                    "tahap": x.get("Jenis") or x.get("Tahap"),
                    "tanggal": x.get("Tanggal"),
                    "jam": x.get("Jam"),
                    "ruang": x.get("Ruang"),
                    "penguji": x.get("Penguji"),
                }
                for x in planned[:8]
            ]

        return out

    def _tool_akademik(self, args: dict[str, Any]) -> dict[str, Any]:
        q = str(args.get("query") or "").strip()
        angkatan = str(args.get("angkatan") or "").strip()
        only_risk = bool(args.get("only_risk", False))
        metric = str(args.get("metric") or "").strip().lower()
        operator = str(args.get("operator") or "").strip().lower()
        threshold = args.get("threshold")
        rank_advisors = bool(args.get("rank_advisors", False))
        limit = max(1, min(20, int(args.get("limit") or 10)))

        explicit_nims = re.findall(r"\be1e1\d{5}\b", q.casefold())
        if any(n.upper() not in self.allowed_nims for n in explicit_nims):
            return {"error": "Mahasiswa tidak ditemukan dalam cakupan akun Anda."}

        subset = list(self.rows)
        if angkatan:
            subset = [s for s in subset if str(s.get("Angkatan", "")) == angkatan]

        if rank_advisors:
            if not self.staff:
                return {"error": "Perbandingan lintas dosen PA hanya tersedia untuk Administrator dan Ketua Jurusan."}
            ranked = advisor_rank(subset)
            for d in ranked[:6]:
                self.add_link(
                    d["name"],
                    "/mahasiswa?" + urlencode({"advisor": d["name"], **({"year": angkatan} if angkatan else {})}),
                    f"{d['risk']} perlu tindak lanjut / {d['total']} bimbingan",
                )
            return {
                "catatan": "Prioritas berdasarkan kebutuhan pendampingan terkait ambang 48 bulan, bukan penilaian kinerja dosen.",
                "ranking_dosen_pa": ranked[:limit],
            }

        if q:
            if explicit_nims:
                target = {n.upper() for n in explicit_nims}
                subset = [s for s in subset if s["NIM"].upper() in target]
            else:
                toks = [t for t in _norm(q).split() if len(t) >= 2]
                subset = [
                    s
                    for s in subset
                    if toks and all(any(p.startswith(t) for p in _norm(s["Nama_Mahasiswa"]).split()) for t in toks)
                ]

        if metric in ("ipk", "ips", "sks") and threshold is not None:
            lim = float(threshold)
            ops = {
                "lt": lambda x: x < lim,
                "lte": lambda x: x <= lim,
                "gt": lambda x: x > lim,
                "gte": lambda x: x >= lim,
            }
            cmp_fn = ops.get(operator or "lt", ops["lt"])
            subset = [s for s in subset if s.get(metric) is not None and cmp_fn(float(s[metric]))]

        if only_risk:
            subset = sorted(
                [s for s in subset if s.get("priority")],
                key=lambda s: -(
                    s.get("prediction", {}).get("lama_studi_perkiraan_bulan")
                    or s.get("prediction", {}).get("masa_studi_berjalan_bulan")
                    or 0
                ),
            )

        st = summary(subset)
        self.add_link(
            "Estimasi Kelulusan",
            "/prediksi" + (("?" + urlencode({"year": angkatan})) if angkatan else ""),
            "Model Ridge Regression · Ambang 48 bulan",
        )
        if not self.role == "mahasiswa":
            self.add_link("Laporan Monitoring", "/laporan", "Ringkasan perkembangan studi per angkatan")
        else:
            self.add_link("Perkembangan Akademik", "/monitoring", "Grafik IPK, IPS & SKS per semester")

        items_out = []
        for s in subset[:limit]:
            p = s.get("prediction") or {}
            items_out.append(
                {
                    "nim": s["NIM"],
                    "nama": s["Nama_Mahasiswa"],
                    "angkatan": s["Angkatan"],
                    "status_mahasiswa": s.get("status_mahasiswa"),
                    "pembimbing_akademik": s.get("pembimbing_akademik") or "Belum terdata",
                    "ipk": s.get("ipk"),
                    "ips": s.get("ips"),
                    "sks": s.get("sks"),
                    "sisa_sks_target_144": max(0, 144 - int(s["sks"])) if s.get("sks") is not None else None,
                    "status_prediksi": s.get("pred"),
                    "estimasi_lama_studi_bulan": p.get("lama_studi_perkiraan_bulan"),
                    "perkiraan_bulan_lulus": p.get("perkiraan_bulan_lulus"),
                    "perlu_tindak_lanjut_pa": bool(s.get("priority")),
                    "alasan": p.get("alasan") or p.get("alasan_tindak_lanjut_pa") or s.get("eligible_reason") or "",
                }
            )
            if len(subset) <= 6 or q or only_risk or metric:
                self._student_link(s)

        return {
            "ringkasan": {
                "total": st["total"],
                "diprediksi": st["predicted"],
                "dalam_ambang": st["safe"],
                "perlu_tindak_lanjut_pa": st["risk"],
                "belum_diprediksi": st["pending"],
                "rata_rata_estimasi_bulan": round(st["mean_months"], 2) if st.get("mean_months") is not None else None,
                "ambang_tepat_waktu_bulan": 48,
            },
            "jumlah_cocok": len(subset),
            "mahasiswa": items_out,
        }

    def _tool_minat_prestasi(self, args: dict[str, Any]) -> dict[str, Any]:
        focus = str(args.get("focus") or "ringkasan").strip().lower()
        limit = max(1, min(20, int(args.get("limit") or 10)))

        minat_rows = [
            dict(r)
            for r in self.c.execute("SELECT nim, kategori_utama, keyword_minat FROM topic3_minat")
            if str(r["nim"]).upper() in self.active_nims
        ]
        filled_nims = {str(r["nim"]).upper() for r in minat_rows if str(r.get("keyword_minat") or "").strip()}
        cat_counts = Counter(r["kategori_utama"] for r in minat_rows if r.get("kategori_utama"))

        prestasi_rows = [
            dict(r)
            for r in self.c.execute(
                "SELECT id, nim, nama_kegiatan, jenis_prestasi, tingkat, prestasi_diraih, status_verifikasi FROM topic3_prestasi ORDER BY id DESC"
            )
            if str(r["nim"]).upper() in self.allowed_nims
        ]
        pending = [p for p in prestasi_rows if str(p.get("status_verifikasi") or "").lower().startswith("menunggu")]
        verified = [p for p in prestasi_rows if "terverifikasi" in str(p.get("status_verifikasi") or "").lower() or "disetujui" in str(p.get("status_verifikasi") or "").lower()]

        tl = topic_link(3, self.u)
        self.add_link(tl["title"], tl["url"], "Pemetaan minat & bakat")
        if self.staff:
            self.add_link("Verifikasi Berkas Prestasi", "/prestasi-detail", "Tinjau laporan prestasi mahasiswa")
            self.add_link("Rekomendasi PA", "/optimasi-pa", "Optimasi penentuan Penasihat Akademik")
        elif self.role == "mahasiswa":
            self.add_link("Laporan Bukti Prestasi", "/prestasi-saya", "Unggah & pantau status verifikasi prestasi")

        out: dict[str, Any] = {
            "total_mahasiswa_aktif": len(self.active_nims),
            "sudah_isi_minat": len(filled_nims),
            "belum_isi_minat": max(0, len(self.active_nims) - len(filled_nims)),
            "distribusi_kategori_minat": dict(cat_counts.most_common(8)),
            "total_laporan_prestasi": len(prestasi_rows),
            "prestasi_menunggu_verifikasi": len(pending),
            "prestasi_terverifikasi": len(verified),
        }

        if self.role == "mahasiswa" and minat_rows:
            out["minat_saya"] = minat_rows[0]

        if focus == "belum_isi_minat":
            belum = [s for s in self.active_rows if s["NIM"].upper() not in filled_nims]
            out["daftar_belum_isi_minat"] = [
                {"nim": s["NIM"], "nama": s["Nama_Mahasiswa"], "angkatan": s["Angkatan"]}
                for s in belum[:limit]
            ]
        elif focus == "prestasi_menunggu":
            out["daftar_prestasi_menunggu"] = pending[:limit]
        elif focus == "prestasi_terverifikasi":
            out["daftar_prestasi_terverifikasi"] = verified[:limit]
        elif pending:
            out["contoh_prestasi_menunggu"] = pending[:5]

        return out

    def _tool_riset(self, args: dict[str, Any]) -> dict[str, Any]:
        from backend.app.modules.riset.router import _get_services

        repo, svc = _get_services()
        include_topics = args.get("include_topics", True)
        n_arsip = len(repo.ta_df)
        checks = [
            dict(r)
            for r in self.c.execute(
                "SELECT title, score, threshold, updated_at FROM portal_title_checks WHERE uid=? ORDER BY updated_at DESC",
                (self.u["id"],),
            )
        ]
        high = [r for r in checks if float(r["score"]) >= float(r["threshold"])]

        self.add_link("Cek Kemiripan Judul", "/cek-kemiripan", "Bandingkan judul TA dengan arsip TI UHO")
        for p, label, _ in self.nav:
            if p in ("tren-topik", "keselarasan-roadmap", "arsip-ta"):
                self.add_link(label, "/" + p, "Modul Riset & Arsip TA")

        out: dict[str, Any] = {
            "total_arsip_ta": n_arsip,
            "ambang_kemiripan_persen": round(float(svc.ambang_utama) * 100.0, 1),
            "jumlah_cek_akun_ini": len(checks),
            "cek_melewati_ambang": len(high),
            "riwayat_cek_terbaru": checks[:5],
            "catatan": "Skor kemiripan adalah bahan peninjauan awal, bukan keputusan plagiarisme.",
        }
        if include_topics:
            dash = repo.get_dashboard_summary() or {}
            topics = dash.get("topics") or []
            out["jumlah_kelompok_topik"] = len(topics)
            out["kelompok_topik"] = [
                {
                    "label": t.get("label") or t.get("name") or t.get("topik") or str(t.get("topic_id", "")),
                    "jumlah": t.get("count") or t.get("jumlah") or t.get("n"),
                    "kata_kunci": t.get("keywords") or t.get("top_terms") or [],
                }
                for t in topics[:8]
            ]
        return out

    def _tool_edom(self, args: dict[str, Any]) -> dict[str, Any]:
        from backend.app.modules.edom import aggregates, lecturer_key, load_edom_data

        include_low = args.get("include_low_scores", True)
        tl = topic_link(5, self.u)
        self.add_link(tl["title"], tl["url"], "Layanan EDOM sesuai peran akun")

        if self.role == "mahasiswa":
            items = [
                dict(r)
                for r in self.c.execute(
                    "SELECT a.course, a.lecturer, a.submitted, p.label, p.code FROM edom_assignments a "
                    "JOIN edom_periods p ON p.code=a.code WHERE a.nim=? AND p.is_open=1 ORDER BY a.submitted ASC, a.course ASC",
                    (self.u["ref"],),
                )
            ]
            done = sum(1 for x in items if x["submitted"])
            return {
                "role": "mahasiswa",
                "total_periode_terbuka": len(items),
                "sudah_diisi": done,
                "belum_diisi": len(items) - done,
                "daftar_evaluasi": [
                    {
                        "periode": x["label"],
                        "mata_kuliah": x["course"],
                        "dosen": x["lecturer"],
                        "status": "Sudah diisi" if x["submitted"] else "Belum diisi",
                    }
                    for x in items[:15]
                ],
                "catatan": "Pengisian EDOM bersifat anonim (skala 1–5) dan identitas responden tidak pernah ditampilkan ke dosen.",
            }

        agg = aggregates(self.c, self.u["ref"] if self.role == "dosen" else None)
        hist = load_edom_data().get("dosen", [])
        if self.role == "dosen":
            hist = [r for r in hist if lecturer_key(r["dosen"]) == lecturer_key(self.u["ref"]) and (r.get("n_mahasiswa") or 0) >= 5]
        open_periods = [
            dict(r)
            for r in self.c.execute(
                "SELECT p.code, p.label, COUNT(a.id) AS total, COALESCE(SUM(a.submitted),0) AS selesai "
                "FROM edom_periods p LEFT JOIN edom_assignments a ON a.code=p.code WHERE p.is_open=1 GROUP BY p.code, p.label"
            )
        ]
        if self.staff:
            self.add_link("Rekap Mutu EDOM", "/edom", "Rekap evaluasi dosen historis & periode tertutup")

        out: dict[str, Any] = {
            "role": self.role,
            "jumlah_kelompok_periode_tertutup_valid": len(agg),
            "jumlah_rekap_historis_dalam_cakupan": len(hist),
            "periode_terbuka": open_periods,
            "syarat_minimal_respons": 5,
            "catatan": "Identitas responden tidak pernah ditampilkan; hanya kelompok dengan >= 5 respons pada periode tertutup yang direkap.",
        }
        if include_low:
            low = [r for r in agg if float(r.get("mean", 5)) < 3.0]
            out["skor_di_bawah_3"] = [
                {
                    "periode": r.get("code"),
                    "mata_kuliah": r.get("course"),
                    "dosen": r.get("lecturer"),
                    "rata_rata": round(float(r.get("mean", 0)), 2),
                    "jumlah_respons": r.get("n"),
                }
                for r in low[:10]
            ]
        if agg:
            out["contoh_rekap_tertutup"] = [
                {
                    "periode": r.get("code"),
                    "mata_kuliah": r.get("course"),
                    "dosen": r.get("lecturer"),
                    "rata_rata": round(float(r.get("mean", 0)), 2),
                    "jumlah_respons": r.get("n"),
                }
                for r in sorted(agg, key=lambda x: -float(x.get("mean", 0)))[:8]
            ]
        return out

    def _tool_peringatan_bimbingan(self, args: dict[str, Any]) -> dict[str, Any]:
        topic_filter = args.get("topic")
        include_bimbingan = args.get("include_bimbingan", True)
        svc_names = {1: "Tugas Akhir", 2: "Akademik & Kelulusan", 3: "Minat & Prestasi", 4: "Riset & Kemiripan", 5: "Evaluasi Dosen (EDOM)"}

        urgent_open = [
            a
            for a in self.all_alerts
            if a.get("status") != "Sudah ditindaklanjuti"
            and a.get("urgent", True)
            and (not topic_filter or a.get("topic") == int(topic_filter))
        ]
        counts = Counter(a.get("topic") for a in urgent_open)

        self.add_link("Pusat Peringatan", "/peringatan", f"{len(urgent_open)} peringatan aktif butuh tindak lanjut")

        out: dict[str, Any] = {
            "total_peringatan_aktif": len(urgent_open),
            "per_layanan": {svc_names[t]: counts.get(t, 0) for t in range(1, 6)},
            "peringatan_prioritas": [
                {
                    "layanan": svc_names.get(a.get("topic"), "Umum"),
                    "jenis": a.get("type"),
                    "prioritas": a.get("priority"),
                    "nama": a.get("name"),
                    "nim": a.get("nim") or "",
                    "alasan": a.get("reason"),
                    "status": a.get("status"),
                }
                for a in urgent_open[:12]
            ],
        }

        if include_bimbingan:
            self.add_link("Bimbingan Akademik", "/bimbingan", "Jadwal & catatan bimbingan PA")
            self.add_link("Kartu Bimbingan 4 Sesi", "/konfirmasi", "Status konfirmasi PA & pengesahan Kajur")
            ns = notes_for(self.u, self.c)
            recorded_nims = {str(r["nim"]).upper() for r in ns}
            belum_bimbingan = [s for s in self.active_rows if s["NIM"].upper() not in recorded_nims]
            upcoming = [
                dict(r)
                for r in self.c.execute(
                    "SELECT nim, advisor, start_at, state, topic FROM mentoring WHERE state IN ('Menunggu PA','Disetujui') AND start_at>=? ORDER BY start_at ASC",
                    (now().date().isoformat(),),
                )
                if str(r["nim"]).upper() in self.allowed_nims
            ]
            cards_4 = [
                dict(r)
                for r in self.c.execute("SELECT nim, cycle, state, advisor, decided FROM confirmations ORDER BY id DESC")
                if str(r["nim"]).upper() in self.allowed_nims
            ]
            out["bimbingan"] = {
                "total_catatan_bimbingan": len(ns),
                "mahasiswa_aktif_belum_ada_catatan": len(belum_bimbingan),
                "jadwal_bimbingan_mendatang": upcoming[:8],
                "ringkasan_kartu_4_sesi": dict(Counter(x.get("state") or "Belum lengkap" for x in cards_4)),
            }
            if self.role == "mahasiswa" and cards_4:
                out["bimbingan"]["kartu_4_sesi_saya"] = cards_4[0]

        return out
