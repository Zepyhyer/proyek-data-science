"""Inference of all three fitted sigmoid-calibrated LR estimators from the supplied artifact."""
from pathlib import Path
from functools import lru_cache
import json,math,hashlib
ROOT=Path(__file__).resolve().parent
REPEAT='Jml_MK_Mengulang'
MK={'Nilai_Algoritma_dan_Pemrograman':1,'Nilai_Teknologi_Informasi':1,'Nilai_Sistem_Basis_Data':2,'Nilai_Pemrograman_Dasar':2,'Nilai_Kecerdasan_Buatan':3,'Nilai_Pemrograman_Berorientasi_Objek':3,'Nilai_Pembelajaran_Mesin':4,'Nilai_Struktur_Data':4}
@lru_cache(maxsize=1)
def load_model():
    m=json.loads((ROOT/'model/final_parameters.json').read_text())
    manifest=json.loads((ROOT/'model/manifest_model.json').read_text())
    if m['id']!=manifest['sha256'] or len(m['folds'])!=3 or m['capacity']!=.2:raise ValueError('Parameter model tidak sesuai manifest')
    p=ROOT/'model/model_lulus_tepat_waktu.joblib'
    if p.exists() and hashlib.sha256(p.read_bytes()).hexdigest()!=m['id']:raise ValueError('Artefak model tidak cocok dengan manifest')
    return m

def reason(m,row):
    if row['Angkatan']<=2022:return 'Data historis berlabel.'
    if row['Angkatan'] not in (2023,2024):return 'Belum masuk angkatan prediksi semester 4.'
    if any(not (row.get(f'Status_Semester_{i}')=='Cuti' or (row.get(f'Status_Semester_{i}')=='Aktif' and row.get(f'IPS_Semester_{i}') is not None)) for i in range(1,5)):return 'Data empat semester belum lengkap.'
    return None

def features(row):
    ips=[row.get(f'IPS_Semester_{i}') for i in range(1,5) if row.get(f'Status_Semester_{i}')!='Cuti'];ips=[v for v in ips if v is not None]
    grades=[row.get(k) for k,i in MK.items() if row.get(f'Status_Semester_{i}')!='Cuti'];grades=[v for v in grades if v is not None]
    cuti=sum(row.get(f'Status_Semester_{i}')=='Cuti' for i in range(1,5));sks=row.get('SKS_Kumulatif_Semester_4');repeat=row.get(REPEAT)
    return dict(ipk_sem4=row.get('IPK_Semester_4'),sks_kumulatif_sem4=sks,jml_mk_mengulang=repeat,n_cuti=cuti,ips_min=min(ips) if ips else None,ips_delta=ips[-1]-ips[0] if ips else None,rata_nilai_mk=sum(grades)/len(grades) if grades else None,min_nilai_mk=min(grades) if grades else None,n_mk_gagal=sum(v<55 for v in grades),sks_penuh=float(sks>=91) if sks is not None else None,pernah_mengulang=float(repeat>0) if repeat is not None else None,pernah_cuti=int(cuti>0))
def sigmoid(x):return 1/(1+math.exp(-max(-700,min(700,x))))
def infer(m,x):
    ps=[]
    for f in m['folds']:
        z=f['intercept']+sum(coef*((x.get(k) if x.get(k) is not None else fill)-mean)/scale for k,fill,mean,scale,coef in zip(f['features'],f['fill'],f['center'],f['scale'],f['coef']))
        ps.append(sigmoid(-(f['a']*z+f['b'])))
    return sum(ps)/len(ps)
def probability(m,row):return infer(m,features(row))
def logit(p):
    p=max(1e-6,min(1-1e-6,p));return math.log(p/(1-p))
def factors(m,row):
    x=features(row);base=logit(infer(m,x));effects=[]
    for g,cols in m['groups'].items():
        p=infer(m,x|{k:m['reference'][k] for k in cols});delta=base-logit(p)
        if delta>=.25:effects.append((m['names'][g],delta))
    return [name for name,_ in sorted(effects,key=lambda d:-d[1])[:3]]
