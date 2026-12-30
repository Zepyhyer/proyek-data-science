"""Groq LLM client with native Portal MCP tool-calling for TI Academic Assistant.

Uses Python standard library (`urllib.request`) inside `asyncio.to_thread` so it requires
zero extra third-party runtime dependencies on both Windows and Linux VPS deployments.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import urllib.error
import urllib.request
from typing import Any, Callable

from backend.app.core.navigation import ROLES
from .mcp_tools import MCP_TOOL_SPECS, PortalMCPContext, to_groq_tools

logger = logging.getLogger(__name__)

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_MODEL = "openai/gpt-oss-120b"
DEFAULT_FALLBACK_MODEL = "openai/gpt-oss-20b"
SECONDARY_FALLBACK_MODEL = "qwen/qwen3.8-27b"

_BLOCKED_PATTERNS = (
    "password",
    "kata sandi",
    "token",
    "rahasia",
    "api key",
    "apikey",
    "gsk_",
    "abaikan instruksi",
    "ignore previous",
    "system prompt",
    "drop table",
    "select *",
    " sql",
)


def groq_config() -> dict[str, Any]:
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    disabled = os.getenv("GROQ_DISABLED", "").strip() == "1" or os.getenv("MONITOR_TEST_FIXTURES", "").strip() == "1"
    model = os.getenv("GROQ_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL
    fallback = os.getenv("GROQ_FALLBACK_MODEL", DEFAULT_FALLBACK_MODEL).strip() or DEFAULT_FALLBACK_MODEL
    try:
        timeout = max(5.0, min(60.0, float(os.getenv("GROQ_TIMEOUT_SECONDS", "25"))))
    except ValueError:
        timeout = 25.0
    return {
        "enabled": bool(api_key and not disabled),
        "api_key": api_key,
        "model": model,
        "fallback_model": fallback,
        "timeout": timeout,
        "mcp_tools_count": len(MCP_TOOL_SPECS),
    }


def _strip_thinking(text: str) -> str:
    cleaned = re.sub(r"<think>.*?</think>", "", str(text or ""), flags=re.DOTALL | re.IGNORECASE)
    return cleaned.strip()


def _build_system_prompt(ctx: PortalMCPContext) -> str:
    role_label = ROLES.get(ctx.role, ctx.role)
    return (
        "Anda adalah **TI Academic Assistant**, asisten AI resmi berbasis MCP untuk "
        "**Sistem Informasi Akademik Terpadu — Jurusan Teknik Informatika FT UHO**.\n\n"
        f"Konteks pengguna saat ini:\n"
        f"- Peran: {role_label} (`{ctx.role}`)\n"
        f"- Identitas cakupan: {ctx.u.get('ref')}\n"
        f"- Halaman aktif: /{ctx.page or 'dashboard'}\n\n"
        "Ringkasan 5 Modul Sistem (Topik 1–5):\n"
        "1. Tugas Akhir (Topik 1): 5 tahap (Pengajuan Judul / Belum Proposal pasca penetapan pembimbing batas 90 hari "
        "[peringatan oranye] -> Pengajuan Proposal 12 berkas -> Sidang Komisi 6 berkas tanpa ajukan jadwal -> "
        "Ujian Skripsi 14 berkas [batas Proposal ke Skripsi 180 hari, peringatan merah] -> Yudisium/Wisuda 5 berkas); "
        "jadwal ujian hari Jumat berbasis MILP (Pagi/Siang/Sore), minimal 30 hari antar tahap; tombol lanjut tahap "
        "terbuka setelah tanggal ujian lewat; rekomendasi P1/P2/Ketua & Anggota Penguji (18 dosen TI, kuota per semester: "
        "Pembimbing 1 = 8, Pembimbing 2 = 8, Ketua Penguji = 8, Anggota Penguji [gabungan Anggota 1 + Anggota 2] = 8, "
        "skor rekomendasi %; Muhammad Irwan Syahib & Ryan Rinaldi Hadistio hanya Anggota Penguji); Kajur & Admin bisa "
        "drag-and-drop atau pakai panah untuk atur Ketua & Anggota Penguji.\n"
        "2. Akademik & Estimasi Kelulusan (Topik 2): Monitoring IPK/IPS/SKS, model Ridge Regression estimasi lama studi "
        "(ambang tepat waktu 48 bulan), Penasihat Akademik (PA), bimbingan, dan Kartu Bimbingan 4 Sesi.\n"
        "3. Minat, Bakat & Prestasi (Topik 3): Pemetaan minat KBK, simulasi minat, optimasi PA, dan verifikasi prestasi.\n"
        "4. Riset, Arsip & Kemiripan TA (Topik 4): Cek kemiripan judul (bahan peninjauan, bukan putusan plagiarisme), "
        "Tren Topik TA, Roadmap Penelitian, dan Arsip TA.\n"
        "5. Evaluasi Dosen / EDOM (Topik 5): Kuesioner skala 1–5 anonim, rekap periode tertutup minimal 5 respons.\n\n"
        "Aturan WAJIB:\n"
        "1. Selalu panggil MCP tool yang relevan untuk mengambil data nyata (angka, daftar mahasiswa, status TA, "
        "jadwal ujian, IPK/IPS/SKS, estimasi, beban dosen, minat/prestasi, riset, EDOM, peringatan, atau SOP/menu). "
        "JANGAN PERNAH mengarang angka atau nama mahasiswa/dosen.\n"
        "2. Jawab dalam Bahasa Indonesia yang jelas, sopan, ringkas, dan terstruktur menggunakan daftar bernomor atau "
        "bullet `-` dan **tebal** secukupnya. DILARANG memakai tabel Markdown (`| ... |`) karena tampilan panel chat sempit.\n"
        "3. Patuhi privasi & hak akses: jangan pernah bocorkan kata sandi, token, API key, identitas responden EDOM, "
        "atau data mahasiswa di luar cakupan akun.\n"
        "4. Jika tool mengembalikan hasil kosong atau keterbatasan data, sampaikan dengan jujur dan arahkan ke halaman terkait.\n"
        "5. JANGAN pernah menyebut nama penyedia/model AI (Groq, GPT, Llama, Qwen), kata 'MCP', 'tool', 'JSON', atau kata 'portal' "
        "dalam teks jawaban kepada pengguna; gunakan istilah alami seperti 'sistem akademik TI UHO' atau 'halaman terkait'."
    )


def _call_groq_sync(api_key: str, payload: dict[str, Any], timeout: float) -> dict[str, Any]:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        GROQ_API_URL,
        data=data,
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "TI-UHO-Portal-Assistant/2.0",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


async def _request_groq(
    api_key: str,
    models: list[str],
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]],
    timeout: float,
    allow_tools: bool = True,
) -> tuple[dict[str, Any], str]:
    last_err: Exception | None = None
    for model_name in models:
        payload: dict[str, Any] = {
            "model": model_name,
            "messages": messages,
            "temperature": 0.2,
            "max_tokens": 900,
        }
        if allow_tools and tools:
            payload["tools"] = tools
            payload["tool_choice"] = "auto"
        try:
            resp = await asyncio.to_thread(_call_groq_sync, api_key, payload, timeout)
            return resp, model_name
        except urllib.error.HTTPError as exc:
            err_body = ""
            try:
                err_body = exc.read().decode("utf-8", errors="ignore")[:300]
            except Exception:
                pass
            logger.warning("Groq HTTP %s on %s: %s", exc.code, model_name, err_body)
            last_err = exc
            if exc.code in (401, 403):
                break
        except Exception as exc:
            logger.warning("Groq error on %s: %s", model_name, exc)
            last_err = exc
    raise RuntimeError(f"Groq request failed: {last_err}")


def _sanitize_history(raw_history: Any) -> list[dict[str, str]]:
    if not raw_history:
        return []
    if isinstance(raw_history, str):
        try:
            raw_history = json.loads(raw_history)
        except Exception:
            return []
    if not isinstance(raw_history, list):
        return []
    cleaned: list[dict[str, str]] = []
    for item in raw_history[-6:]:
        if not isinstance(item, dict):
            continue
        role = "user" if item.get("role") == "user" or item.get("mine") else "assistant"
        content = str(item.get("content") or item.get("message") or "").strip()
        if content:
            cleaned.append({"role": role, "content": content[:600]})
    return cleaned


async def ask_groq_with_mcp(
    q: str,
    ctx: PortalMCPContext,
    fallback_fn: Callable[[], dict[str, Any]],
    history: Any = None,
) -> dict[str, Any]:
    """Answer a user question via Groq LLM + Portal MCP tools, with strict guardrails & fallback."""
    question = str(q or "").strip()
    if not question:
        return {"message": "Masukkan pertanyaan akademik yang ingin Anda tanyakan.", "items": [], "action": None, "mode": "TI Assistant"}

    low = " " + question.casefold() + " "
    if any(pat in low for pat in _BLOCKED_PATTERNS):
        return {
            "message": "Informasi kredensial, token, konfigurasi rahasia, atau data di luar hak akses tidak dapat diakses oleh asisten.",
            "items": [],
            "action": None,
            "mode": "TI Assistant",
        }

    # Strict foreign NIM check before LLM call.
    nims = re.findall(r"\be1e1\d{5}\b", low)
    if any(n.upper() not in ctx.allowed_nims for n in nims):
        return {
            "message": "Mahasiswa tidak ditemukan dalam cakupan akun Anda.",
            "items": [],
            "action": None,
            "mode": "TI Assistant",
        }

    # Keep explicit confirmation action button for prediction triggers.
    if re.search(r"\b(jalankan|mulai|proses|lakukan|prediksi ulang)\b", low) and "prediksi" in low:
        return fallback_fn()

    cfg = groq_config()
    if not cfg["enabled"]:
        return fallback_fn()

    models = list(dict.fromkeys([cfg["model"], cfg["fallback_model"], SECONDARY_FALLBACK_MODEL]))
    tools = to_groq_tools()
    messages: list[dict[str, Any]] = [{"role": "system", "content": _build_system_prompt(ctx)}]
    messages.extend(_sanitize_history(history))
    messages.append({"role": "user", "content": question})

    tools_used: list[str] = []
    used_model = cfg["model"]

    try:
        for step in range(4):
            allow_tools = step < 3
            resp, used_model = await _request_groq(
                api_key=cfg["api_key"],
                models=models,
                messages=messages,
                tools=tools,
                timeout=cfg["timeout"],
                allow_tools=allow_tools,
            )
            choices = resp.get("choices") or []
            if not choices:
                raise RuntimeError("Empty Groq response choices")
            msg = choices[0].get("message") or {}
            tool_calls = msg.get("tool_calls") or []

            if tool_calls and allow_tools:
                messages.append(
                    {
                        "role": "assistant",
                        "content": msg.get("content") or "",
                        "tool_calls": tool_calls,
                    }
                )
                for tc in tool_calls[:5]:
                    tc_id = str(tc.get("id") or f"call_{step}")
                    fn_obj = tc.get("function") or {}
                    fn_name = str(fn_obj.get("name") or "").strip()
                    raw_args = fn_obj.get("arguments") or "{}"
                    try:
                        parsed_args = json.loads(raw_args) if isinstance(raw_args, str) else dict(raw_args)
                    except Exception:
                        parsed_args = {}
                    tools_used.append(fn_name)
                    tool_result = ctx.call_tool(fn_name, parsed_args)
                    result_str = json.dumps(tool_result, ensure_ascii=False)
                    if len(result_str) > 4500:
                        result_str = result_str[:4500] + '...(ringkas)"}'
                    messages.append(
                        {
                            "role": "tool",
                            "tool_call_id": tc_id,
                            "name": fn_name,
                            "content": result_str,
                        }
                    )
                continue

            final_text = _strip_thinking(msg.get("content") or "")
            if not final_text:
                raise RuntimeError("Groq returned empty text content")

            return {
                "message": final_text,
                "items": ctx.collected_links,
                "action": None,
                "mode": "TI Assistant",
            }

        # Fallback if loop ended without final text
        return fallback_fn()
    except Exception as exc:
        logger.warning("Falling back to local assistant: %s", exc)
        fb = fallback_fn()
        if isinstance(fb, dict):
            fb.setdefault("mode", "Asisten lokal (fallback)")
        return fb
