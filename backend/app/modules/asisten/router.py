"""FastAPI route for Modul Asisten (TI Assistant)."""
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from backend.app.core.database import connect, reminders
from backend.app.core.navigation import NAV
from backend.app.core.security import form, need, scope, text_field
from backend.app.shared.alerts import assistant
from backend.app.shared.portal_contract import (
    advisor_rank,
    alerts_for,
    notes_for,
    student_view,
    summary,
)
from .service import answer


def create_asisten_router() -> APIRouter:
    router = APIRouter()

    @router.post("/assistant/query")
    async def assistant_query(req: Request):
        u = need(req)
        f = await form(req)
        q = text_field(f, "q", 300)
        with connect() as c:
            rows = [student_view(s) for s in scope(c, u)]
            return JSONResponse(
                assistant(
                    q,
                    u,
                    c,
                    rows,
                    alerts_for(c, u, scope(c, u), reminders),
                    f.get("page", ""),
                    lambda: answer(q, u, rows, c, advisor_rank, summary, notes_for),
                    NAV[u["role"]],
                )
            )

    return router
