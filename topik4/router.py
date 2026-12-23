from fastapi import APIRouter, HTTPException, Query, Depends, Request
from .config import ML_BASE_PATH, MODEL_PATH
from .schemas import SimilarityRequest
from .services.data_service import DataRepository
from .services.ml_service import SimilarityService

def anonymize(value):
    if isinstance(value,list):return [anonymize(x) for x in value]
    if isinstance(value,dict):return {k:(None if k.casefold() in ("nim","nama_mahasiswa","nama_mhs") else anonymize(v)) for k,v in value.items()}
    return value

def guard(req: Request):
    from backend.app.core.security import need
    return need(req,"mahasiswa","dosen","admin","kajur")

def staff(req: Request):
    from backend.app.core.security import need
    return need(req,"dosen","admin","kajur")

router = APIRouter(prefix="/topik4", dependencies=[Depends(guard)], tags=["Topik 4 - Tren & Kemiripan TA"])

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
    return anonymize(repo.get_dashboard_summary(kk=kk))


@router.get("/topik")
def get_topik(kk: str = Query("ALL")):
    repo, _ = _get_services()
    data = repo.get_dashboard_summary(kk=kk)
    return anonymize({"topics": data["topics"], "scatter_points": data["scatter_points"]})


@router.post("/kemiripan")
def check_kemiripan(payload: SimilarityRequest, req: Request):
    _, sim_service = _get_services()
    result=sim_service.check_similarity(
        judul=payload.judul.strip(),
        abstrak=(payload.abstrak or "").strip(),
        top_k=payload.top_k,
    )
    # Without CSRF this endpoint remains a read-only calculation (legacy API).
    from backend.app.core.security import csrf,need
    import secrets
    if secrets.compare_digest(req.headers.get('x-csrf-token',''),csrf(req)):
        from backend.app.core.database import connect
        from backend.app.shared.alerts import record_title
        with connect() as c:record_title(c,need(req),result)
    return anonymize(result)


@router.get("/keselarasan")
def get_keselarasan():
    repo, _ = _get_services()
    return anonymize(repo.get_roadmap_alignment())


@router.get("/peluang")
def get_peluang():
    repo, _ = _get_services()
    data = repo.get_roadmap_alignment()
    return {
        "total": len(data["themes"]),
        "belum_terambil": data["unclaimed_themes"],
        "semua_tema": data["themes"],
    }


@router.get("/dosen",dependencies=[Depends(staff)])
def get_dosen(
    search: str = Query(""),
    filter_mode: str = Query("all", description="all|internal|penguji|eksternal|no_pub|no_nip"),
):
    repo, _ = _get_services()
    return repo.get_lecturers(search=search, filter_mode=filter_mode)


@router.get("/dosen/{identifier}",dependencies=[Depends(staff)])
def get_dosen_detail(identifier: str):
    repo, _ = _get_services()
    detail = repo.get_lecturer_detail(identifier)
    if not detail:
        raise HTTPException(status_code=404, detail="Dosen atau penguji tidak ditemukan")
    return detail


@router.get("/explore",dependencies=[Depends(staff)])
def explore_data(
    dataset: str = Query("ta", description="ta|publikasi|roadmap"),
    q: str = Query(""),
    kk: str = Query("ALL"),
    tahun: str = Query("ALL"),
    angkatan: str = Query("ALL"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=5, le=100),
):
    repo, _ = _get_services()
    return repo.explore(dataset=dataset, q=q, kk=kk, tahun=tahun, angkatan=angkatan, page=page, page_size=page_size)
