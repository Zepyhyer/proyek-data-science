from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class SimilarityRequest(BaseModel):
    judul: str = Field(..., min_length=5, description="Usulan judul Tugas Akhir")
    abstrak: Optional[str] = Field("", description="Abstrak / deskripsi singkat (opsional)")
    peminatan: Optional[str] = Field("AUTO", description="Peminatan / KK: AUTO, KBJ, KCV, atau RPL")
    top_k: int = Field(5, ge=1, le=20, description="Jumlah TA termirip yang ditampilkan")


class SimilarityMatch(BaseModel):
    id_ta: Optional[str] = None
    judul_ta: str
    nama_mahasiswa: Optional[str] = None
    nim: Optional[str] = None
    tahun_angkatan: Optional[int] = None
    tahun_lulus: Optional[int] = None
    pembimbing: Optional[str] = None
    penguji: Optional[str] = None
    skor_utama: float
    skor_objek: float
    skor_metode: Optional[float] = None
    status: str
    status_code: str
    alasan: str
    id_tema_roadmap: Optional[str] = None


class RoadmapMatchItem(BaseModel):
    nomor_urut: int
    id_tema: str
    kelompok_keahlian: str
    kode_kk: str
    tema_prioritas: str
    skor_keselarasan: float
    kata_kunci_cocok: List[str] = []
    jumlah_ta_terkait: int = 0
    dosen_selaras: List[Dict[str, Any]] = []


class SimilarityResponse(BaseModel):
    judul_input: str
    metode_aktif: str
    ambang_utama: float
    ambang_domain: float
    ambang_roadmap: float
    komponen: Dict[str, str]
    status_keseluruhan: str
    ringkasan: str
    roadmap_status: Dict[str, Any]
    top_roadmap_matches: List[RoadmapMatchItem]
    hasil: List[SimilarityMatch]
    disclaimer: str
