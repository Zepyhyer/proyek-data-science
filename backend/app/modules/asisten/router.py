"""FastAPI routes for Modul Asisten (TI Academic Assistant with Groq LLM + Portal MCP)."""
import secrets
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse

from backend.app.core.database import connect, reminders
from backend.app.core.navigation import NAV
from backend.app.core.security import csrf, form, need, scope, text_field
from backend.app.shared.alerts import assistant
from backend.app.shared.portal_contract import (
    advisor_rank,
    alerts_for,
    notes_for,
    student_view,
    summary,
)
from .groq_client import ask_groq_with_mcp, groq_config
from .mcp_server import handle_mcp_jsonrpc
from .mcp_tools import MCP_RESOURCES, MCP_TOOL_SPECS, PortalMCPContext
from .service import answer


def create_asisten_router() -> APIRouter:
    router = APIRouter()

    @router.get("/assistant/status")
    def assistant_status(req: Request):
        need(req)
        cfg = groq_config()
        return JSONResponse(
            {
                "provider": "groq" if cfg["enabled"] else "local",
                "groq_enabled": cfg["enabled"],
                "model": cfg["model"] if cfg["enabled"] else "local-rule-engine",
                "fallback_model": cfg["fallback_model"],
                "mcp_server": "ti-uho-portal-mcp",
                "mcp_tools": [t["name"] for t in MCP_TOOL_SPECS],
                "mcp_resources": [r["uri"] for r in MCP_RESOURCES],
            }
        )

    @router.post("/assistant/query")
    async def assistant_query(req: Request):
        u = need(req)
        f = await form(req)
        q = text_field(f, "q", 400)
        page = text_field(f, "page", 60)
        history = str(f.get("history") or "")[:4000]
        with connect() as c:
            scoped = scope(c, u)
            rows = [student_view(s) for s in scoped]
            all_alerts = alerts_for(c, u, scoped, reminders)
            nav = NAV[u["role"]]
            ctx = PortalMCPContext(u=u, c=c, rows=rows, all_alerts=all_alerts, nav=nav, page=page)

            def local_fallback():
                return assistant(
                    q,
                    u,
                    c,
                    rows,
                    all_alerts,
                    page,
                    lambda: answer(q, u, rows, c, advisor_rank, summary, notes_for),
                    nav,
                )

            if u["role"]=="mahasiswa" and scoped and not scoped[0]["khs"]["ready"] and any(
                term in q.lower() for term in ("prediksi","ipk","ips","kelulusan","lulus","estimasi","sks")):
                return JSONResponse({"message":"Hasil masih terkunci. Lengkapi IPS, SKS, dan IPK sesuai KHS semester 1–4.",
                    "items":[{"title":"Lengkapi data","url":"/prediksi"}],"mode":"Asisten lokal"})
            if any(s.get("asal_hasil")=="KHS" for s in scoped):
                return JSONResponse(local_fallback())
            result = await ask_groq_with_mcp(q, ctx, local_fallback, history=history)
            return JSONResponse(result)

    @router.post("/mcp")
    async def mcp_endpoint(req: Request):
        """Authenticated Model Context Protocol (JSON-RPC 2.0) endpoint scoped to the current user."""
        u = need(req)
        token = req.headers.get("x-csrf-token", "")
        if not token or not secrets.compare_digest(token, csrf(req)):
            raise HTTPException(403, "Token CSRF MCP tidak valid.")
        try:
            payload = await req.json()
        except Exception:
            raise HTTPException(400, "Payload JSON-RPC tidak valid.")
        with connect() as c:
            scoped = scope(c, u)
            rows = [student_view(s) for s in scoped]
            all_alerts = alerts_for(c, u, scoped, reminders)
            ctx = PortalMCPContext(u=u, c=c, rows=rows, all_alerts=all_alerts, nav=NAV[u["role"]], page="mcp")
            resp = handle_mcp_jsonrpc(payload, ctx)
            if resp is None:
                return JSONResponse({"ok": True}, status_code=202)
            return JSONResponse(resp)

    return router
