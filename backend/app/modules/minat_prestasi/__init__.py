"""Topik 3 (Minat & Prestasi) module: TF-IDF interest mapping, UI contexts, sync, and router."""

from .router import build_topic3_admin_extra, create_topic3_router
from .service import analyze_interest_tfidf, format_term_label
from .sync import (
    ensure_topic3_schema,
    init_topic3,
    minat_bimbingan_payload,
    report_semester,
    seed_topic3_sources,
    sync_report,
)
from .ui_context import (
    build_recommendations,
    build_topic3_kajur_context,
    build_topic3_prestasi_kajur,
    build_topic3_student_context,
    ensure_topic_tables,
    import_csv_minat_rows,
    preview_classify_text,
)

__all__ = [
    "analyze_interest_tfidf",
    "build_recommendations",
    "build_topic3_admin_extra",
    "build_topic3_kajur_context",
    "build_topic3_prestasi_kajur",
    "build_topic3_student_context",
    "create_topic3_router",
    "ensure_topic3_schema",
    "ensure_topic_tables",
    "format_term_label",
    "import_csv_minat_rows",
    "init_topic3",
    "minat_bimbingan_payload",
    "preview_classify_text",
    "report_semester",
    "seed_topic3_sources",
    "sync_report",
]
