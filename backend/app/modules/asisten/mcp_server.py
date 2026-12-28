"""Model Context Protocol (MCP) JSON-RPC 2.0 server for Sistem Informasi Akademik Terpadu TI UHO.

Supports BOTH:
  - HTTP JSON-RPC via FastAPI (`POST /api/mcp`, authenticated & bound to logged-in user scope)
  - Stdio MCP server (`python -m backend.app.modules.asisten.mcp_server`) for external MCP clients
"""
from __future__ import annotations

import json
import os
import sys
from typing import Any

from backend.app.core.database import connect, reminders
from backend.app.core.navigation import NAV
from backend.app.core.security import scope
from backend.app.shared.portal_contract import alerts_for, student_view
from .mcp_tools import MCP_RESOURCES, MCP_TOOL_SPECS, PortalMCPContext

MCP_PROTOCOL_VERSION = "2024-11-05"
SERVER_INFO = {
    "name": "ti-uho-portal-mcp",
    "version": "1.0.0",
}


def _ok(req_id: Any, result: dict[str, Any]) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "result": result}


def _err(req_id: Any, code: int, message: str) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}


def handle_mcp_jsonrpc(payload: dict[str, Any], ctx: PortalMCPContext) -> dict[str, Any] | None:
    """Handle one MCP JSON-RPC 2.0 request using the provided role-scoped PortalMCPContext."""
    if not isinstance(payload, dict) or payload.get("jsonrpc") != "2.0":
        return _err(None, -32600, "Invalid Request: expected JSON-RPC 2.0 object.")

    req_id = payload.get("id")
    method = str(payload.get("method") or "").strip()
    params = payload.get("params") if isinstance(payload.get("params"), dict) else {}

    # Notifications have no id and expect no response.
    if method == "notifications/initialized":
        return None
    if method == "ping":
        return _ok(req_id, {})
    if method == "initialize":
        return _ok(
            req_id,
            {
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {
                    "tools": {"listChanged": False},
                    "resources": {"listChanged": False},
                },
                "serverInfo": SERVER_INFO,
                "instructions": (
                    "MCP Server read-only untuk Sistem Informasi Akademik Terpadu TI UHO. "
                    "Gunakan tools untuk mengambil data real-time Tugas Akhir, Akademik & Estimasi Kelulusan, "
                    "Minat & Prestasi, Riset & Kemiripan TA, EDOM, dan Peringatan sesuai hak akses."
                ),
            },
        )
    if method == "tools/list":
        return _ok(req_id, {"tools": MCP_TOOL_SPECS})
    if method == "tools/call":
        tool_name = str(params.get("name") or "").strip()
        arguments = params.get("arguments") if isinstance(params.get("arguments"), dict) else {}
        if not tool_name:
            return _err(req_id, -32602, "Missing required param: name")
        out = ctx.call_tool(tool_name, arguments)
        is_err = isinstance(out, dict) and "error" in out and len(out) == 1
        return _ok(
            req_id,
            {
                "content": [
                    {
                        "type": "text",
                        "text": json.dumps(out, ensure_ascii=False, indent=2),
                    }
                ],
                "isError": is_err,
            },
        )
    if method == "resources/list":
        return _ok(req_id, {"resources": MCP_RESOURCES})
    if method == "resources/read":
        uri = str(params.get("uri") or "").strip()
        if not uri:
            return _err(req_id, -32602, "Missing required param: uri")
        try:
            res = ctx.read_resource(uri)
            return _ok(req_id, {"contents": [res]})
        except KeyError as exc:
            return _err(req_id, -32002, str(exc))

    return _err(req_id, -32601, f"Method not found: {method}")


def _stdio_user() -> dict[str, Any]:
    role = os.getenv("MCP_ROLE", "kajur").strip().lower()
    if role not in ("admin", "kajur", "dosen", "mahasiswa"):
        role = "kajur"
    ref = os.getenv("MCP_USER_REF", "Ketua Jurusan" if role == "kajur" else "Administrator")
    return {"id": 0, "role": role, "login": role, "ref": ref}


def main() -> None:
    """Run standard line-delimited JSON-RPC 2.0 MCP server over stdin/stdout."""
    u = _stdio_user()
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            payload = json.loads(line)
        except json.JSONDecodeError:
            resp = _err(None, -32700, "Parse error")
            sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
            sys.stdout.flush()
            continue

        with connect() as c:
            scoped = scope(c, u)
            rows = [student_view(s) for s in scoped]
            all_alerts = alerts_for(c, u, scoped, reminders)
            ctx = PortalMCPContext(u=u, c=c, rows=rows, all_alerts=all_alerts, nav=NAV[u["role"]], page="mcp-stdio")
            resp = handle_mcp_jsonrpc(payload, ctx)
        if resp is not None:
            sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
