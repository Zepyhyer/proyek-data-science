"""Executable five-topic model entrypoint. Uses original models, not one fictitious combined estimator.
Run from the application root: python model_integration.py
"""
from pathlib import Path
from collections import Counter
import json
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
import pandas as pd
from backend.app.core.database import ROOT,MODEL,MANIFEST,SNAPSHOT,connect,student_rows,init
from backend.app.core.dataset_loader import source_frame
from model.akademik.model_runtime_revisi import prediksi_dari_berkas,hasil_ke_json_records
from backend.app.modules.tugas_akhir.service import store
from backend.app.modules.minat_prestasi import analyze_interest_tfidf
from backend.app.modules.riset.data_service import DataRepository
from backend.app.modules.riset.ml_service import SimilarityService
from backend.app.modules.edom import load_edom_data

def topik1_rekomendasi(judul,abstrak=''):
    return store().recommend({'title':judul,'abstract':abstrak,'top_k':5},'admin')
def topik1_jadwal():
    s=store()
    return {'jadwal':s.friday_schedule,'metadata':s.friday_meta,'benchmark':s.friday_benchmark}
def topik2_prediksi(nim=None):
    # Model inputs are the preserved source data, not substituted TA status.
    with connect() as c:rows=student_rows(c,operational=False)
    if nim:rows=[r for r in rows if r['nim']==nim]
    if not rows:return []
    return hasil_ke_json_records(prediksi_dari_berkas(MODEL,pd.DataFrame(rows),tanggal_data=SNAPSHOT,manifest=MANIFEST))
def topik3_minat(teks,prestasi_sma=''):
    return analyze_interest_tfidf(teks,prestasi_sma)
def topik4_kemiripan(judul,abstrak='',top_k=5):
    repo=DataRepository()
    return SimilarityService(repo).check_similarity(judul,abstrak,top_k)
def topik5_edom(semester='2025.2'):
    # Historical outputs and workflow aggregation stay separate.
    return load_edom_data(semester)
def topik5_cluster_embeddings():
    # Reuse the supplied fitted KMeans and supplied numerical embeddings; no raw individual feedback exported.
    import joblib
    model=joblib.load(ROOT/'model/edom/kmeans_topik.joblib')
    embeddings=np.load(ROOT/'model/edom/embeddings_komentar.npy',allow_pickle=False)
    y=model.predict(embeddings)
    return {'jumlah_embedding':len(y),'jumlah_cluster':len(set(y)),'jumlah_per_cluster':{int(k):int(v) for k,v in Counter(y).items()}}
def demo():
    from backend.app.core.integration_bridge import init_integration
    init();init_integration()
    title='Klasifikasi mutu citra tanaman menggunakan convolutional neural network'
    a=topik1_rekomendasi(title)
    b=topik2_prediksi()
    c=topik3_minat('Python pengolahan citra machine learning dan analisis data')
    d=topik4_kemiripan(title)
    e=topik5_edom()
    cl=topik5_cluster_embeddings()
    info={'topik_1':{'metode':a.get('method'),'kunci_hasil':sorted(a),'jadwal_tersedia':len(topik1_jadwal()['jadwal'])},
          'topik_2':{'jumlah_baris':len(b),'estimasi_tersedia':sum(x.get('lama_studi_perkiraan_bulan') is not None for x in b)},
          'topik_3':{'fokus_utama':c['fokus_utama'],'skor_kecocokan':c['skor_kecocokan']},
          'topik_4':{'metode':d['metode_aktif'],'status':d['status_keseluruhan'],'pembanding':len(d['hasil'])},
          'topik_5':{'kunci_hasil_EDOM':sorted(e),'clustering':cl}}
    print(json.dumps(info,ensure_ascii=False,indent=2));return info
if __name__=='__main__':demo()
