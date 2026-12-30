from fastapi import APIRouter, HTTPException, Query
from .config import ML_BASE_PATH, MODEL_PATH
from .schemas import SimilarityRequest
from .services.data_service import DataRepository
from .services.ml_service import SimilarityService

router = APIRouter(prefix="/api/topik4", tags=["Topik 4 - Tren & Kemiripan TA"])

_repo = None
_sim_service = None


def _get_services():
    global _repo, _sim_service
    if _repo is None:
        _repo = DataRepository()
        _sim_service = SimilarityService(_repo)
    return _repo, _sim_service


@router.get("/health")
def health():
    repo, sim_service = _get_services()
    return {
        "status": "ok",
        "module": "topik4",
        "db_mode": repo.db_mode,
        "ml_mode": sim_service.mode_label,
        "data_folder": str(ML_BASE_PATH),
        "model_folder": str(MODEL_PATH),
        "counts": {
            "ta": len(repo.ta_df),
            "publikasi": len(repo.pub_df),
            "roadmap": len(repo.roadmap_df),
            "dosen_dan_penguji": len(repo.dosen_df),
            "penguji_unik": int(repo.dosen_df["is_penguji"].sum()) if not repo.dosen_df.empty else 0,
            "riwayat_pengajaran": len(repo.teach_df),
        },
        "ambang": {
            "utama": round(sim_service.ambang_utama * 100, 1),
            "domain": round(sim_service.ambang_domain * 100, 1),
            "roadmap": round(sim_service.ambang_roadmap * 100, 1),
        },
    }


@router.get("/tren")
def get_tren(kk: str = Query("ALL", description="Kode Kelompok Keahlian atau ALL")):
    repo, _ = _get_services()
    return repo.get_dashboard_summary(kk=kk)


@router.get("/topik")
def get_topik(kk: str = Query("ALL")):
    repo, _ = _get_services()
    data = repo.get_dashboard_summary(kk=kk)
    return {"topics": data["topics"], "scatter_points": data["scatter_points"]}


@router.post("/kemiripan")
def check_kemiripan(payload: SimilarityRequest):
    _, sim_service = _get_services()
    return sim_service.check_similarity(
        judul=payload.judul.strip(),
        abstrak=(payload.abstrak or "").strip(),
        top_k=payload.top_k,
        peminatan=(payload.peminatan or "AUTO").strip().upper(),
    )


@router.get("/keselarasan")
def get_keselarasan():
    repo, _ = _get_services()
    return repo.get_roadmap_alignment()


@router.get("/peluang")
def get_peluang():
    repo, _ = _get_services()
    data = repo.get_roadmap_alignment()
    return {
        "total": len(data["themes"]),
        "belum_terambil": data["unclaimed_themes"],
        "semua_tema": data["themes"],
    }


@router.get("/dosen")
def get_dosen(
    search: str = Query(""),
    filter_mode: str = Query("all", description="all|internal|penguji|eksternal|no_pub|no_nip"),
    sort_by: str = Query("menguji", description="menguji|publikasi|sinta_3yr"),
):
    repo, _ = _get_services()
    return repo.get_lecturers(search=search, filter_mode=filter_mode, sort_by=sort_by)


@router.get("/dosen/{identifier}")
def get_dosen_detail(identifier: str):
    repo, _ = _get_services()
    detail = repo.get_lecturer_detail(identifier)
    if not detail:
        raise HTTPException(status_code=404, detail="Dosen atau penguji tidak ditemukan")
    return detail


@router.get("/explore")
def explore_data(
    dataset: str = Query("ta", description="ta|publikasi|roadmap"),
    q: str = Query(""),
    kk: str = Query("ALL"),
    tahun: str = Query("ALL"),
    angkatan: str = Query("ALL"),
    sort_by: str = Query("default", description="default|tahun_ujian_desc|tahun_ujian_asc|roadmap_asc|roadmap_desc|angkatan_desc|angkatan_asc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=5, le=100),
):
    repo, _ = _get_services()
    return repo.explore(dataset=dataset, q=q, kk=kk, tahun=tahun, angkatan=angkatan, sort_by=sort_by, page=page, page_size=page_size)
