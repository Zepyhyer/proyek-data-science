"""Topik 1: pembimbing, penguji, monitoring TA, dan jadwal ujian.

Seluruh kode Topik 1 berada di paket ini agar tidak bentrok dengan topik lain.
Dataset operasional, model terlatih, dan CSV ternormalisasi dibaca dari folder ``data/topik1/``.
"""
from .nav import GROUP_LABEL, TOPIK1_NAV_A, TOPIK1_NAV_D, TOPIK1_NAV_M  # noqa: F401
from .router import create_topik1_router  # noqa: F401
