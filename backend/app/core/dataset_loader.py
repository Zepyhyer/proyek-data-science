"""Consolidated dataset reader; original research files retained for manifest and source audit.
The workbook source sheets are immutable inputs. SQLite is the operational source after seeding.
"""
from pathlib import Path
from functools import lru_cache
import pandas as pd
from .config import ROOT, DATA_DIR as DATA
ACA='Dataset_Akademik_TI_UHO.xlsx'
RES='Dataset_Penelitian_EDOM_TI_UHO.xlsx'
REGISTRY={
 ('akademik/data_ds_terisi_18-22_v7_7_prestasi.xlsx','data_contoh'):(ACA,'T2_Data_2018_2022'),
 ('akademik/data_ds_terisi_23-26_v7_7_prestasi.xlsx','data_contoh'):(ACA,'T2_Data_2023_2026'),
 ('akademik/data_ds_terisi_18-22_v7_7_prestasi.xlsx','prestasi'):(ACA,'T2_Prestasi_2018_2022'),
 ('akademik/data_ds_terisi_23-26_v7_7_prestasi.xlsx','prestasi'):(ACA,'T2_Prestasi_2023_2026'),
 ('minat_prestasi/topik3_minat_2022_simulasi.csv',''):(ACA,'T3_MinAT_Sumber'),
 ('minat_prestasi/topik3_prestasi_2022_simulasi.csv',''):(ACA,'T3_Prestasi_Sumber'),
 ('tugas_akhir/data.json','monitor'):(ACA,'T1_Monitor_Sumber'),
 ('riset/Dataset/roadmap_penelitian.csv',''):(RES,'T4_Roadmap'),
 ('riset/Dataset/Dataset_TA_Gabungan FIX.csv',''):(RES,'T4_Arsip_TA'),
 ('riset/Dataset/Riwayat_publikasi.csv',''):(RES,'T4_Publikasi'),
 ('riset/Dataset/riwayat_pengajaran.csv',''):(RES,'T4_Pengajaran'),
 ('riset/Dataset/dosen.csv',''):(RES,'T4_Dosen'),
 ('riset/Dataset/label_pasangan_v2(8) (1).csv',''):(RES,'T4_Label_Pasangan'),
 ('riset/output/hasil_ta.csv',''):(RES,'T4_Hasil_TA'),
 ('riset/output/riwayat_ta_hasil_analisis.csv',''):(RES,'T4_Riwayat_Analisis'),
 ('riset/output/status_tren_topik.csv',''):(RES,'T4_Tren'),
}
EDOM_SHEETS={'evaluasi_model.csv':'T5_Evaluasi_Model','hasil_per_aspek.csv':'T5_Aspek','hasil_per_dimensi.csv':'T5_Dimensi','hasil_per_dosen.csv':'T5_Dosen','hasil_per_kelas.csv':'T5_Kelas','hasil_per_mata_kuliah.csv':'T5_Mata_Kuliah','pemetaan_nama.csv':'T5_Pemetaan','saran_keluhan_tema.csv':'T5_Tema','topik_profil.csv':'T5_Profil_Topik','topik_sensitivitas_k.csv':'T5_Sensitivitas','topik_stabilitas_seed.csv':'T5_Stabilitas'}
REGISTRY.update({('edom/semesters/2025.2/'+f,''):(RES,s) for f,s in EDOM_SHEETS.items()})
@lru_cache(maxsize=48)
def _load(path,sheet,mtime,as_text):
    return pd.read_excel(path,sheet_name=sheet,dtype=str if as_text else None)
def source_frame(path,sheet='',as_text=False):
    p=Path(path)
    try:rel=p.resolve().relative_to(DATA.resolve()).as_posix()
    except ValueError:return None
    loc=REGISTRY.get((rel,sheet))
    if not loc:return None
    wb=DATA/'terintegrasi'/loc[0]
    if not wb.exists():return None
    # A later authorized CSV/XLSX import supersedes the shipped baseline.
    if p.is_file() and p.stat().st_mtime_ns>wb.stat().st_mtime_ns and not p.name.startswith("data_ds_"):return None
    return _load(str(wb),loc[1],wb.stat().st_mtime_ns,as_text).copy()
def academic_excel(path,sheet):
    df=source_frame(path,sheet)
    original=pd.read_excel(path,sheet_name=sheet)
    if df is None:return original
    from pandas.testing import assert_frame_equal
    assert_frame_equal(original,df,check_dtype=False,check_exact=False,rtol=1e-10,atol=1e-10)
    return df
def source_csv_rows(path):
    df=source_frame(path,as_text=True)
    if df is not None:return df.fillna('').to_dict('records')
    import csv
    with Path(path).open(encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))
