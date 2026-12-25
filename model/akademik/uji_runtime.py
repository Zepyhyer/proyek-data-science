"""Uji acceptance V7.2 dalam proses mandiri tanpa melatih ulang."""
from pathlib import Path
import argparse, contextlib, json, tempfile
import pandas as pd
import numpy as np
from model_runtime_revisi import (agregasi_prestasi, normalisasi_kolom, prediksi_dari_berkas,
    load_bundle, klasifikasi_bulan, bulan_bulat, hasil_ke_json_records, IPS_SEM, STATUS_SEM)
root=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('--data-dir',type=Path,default=root.parents[1]/'data'/'akademik')
parser.add_argument('--laporan',type=Path,default=None)
args=parser.parse_args()
data=normalisasi_kolom(pd.read_excel(args.data_dir/'data_ds_terisi_23-26_v7_7_prestasi.xlsx',sheet_name='data_contoh'))
p=pd.read_excel(args.data_dir/'data_ds_terisi_23-26_v7_7_prestasi.xlsx',sheet_name='prestasi')
jumlah,audit=agregasi_prestasi(p,data.nim,sumber_lengkap=True)
data['jumlah_prestasi']=data.nim.map(jumlah)
data['prestasi_tercakup']=data.jumlah_prestasi.notna()
model=root/'model_lama_studi_siap_integrasi.joblib'
bundle=load_bundle(model)
cases=[]
def check(name,func):
    try: func()
    except Exception as e:
        cases.append({'kasus':name,'status':'FAIL','detail':str(e)})
        print('FAIL',name,str(e));return
    cases.append({'kasus':name,'status':'PASS'});print('PASS',name)
def must_raise(f,fragment):
    try:f()
    except (ValueError,TypeError) as e:assert fragment.lower() in str(e).lower(),str(e)
    else:raise AssertionError('Harus ditolak')
def score(d,t='2026-08-31'):return prediksi_dari_berkas(model,d,tanggal_data=t)
x=data[data.ipk_sem4.notna()].head(1)
cohort=2000+int(x.nim.iloc[0][4:6])
date=f'{cohort}-08-31'
def rejected(d,fragment,status=None,t='2026-08-31'):
    r=score(d,t);assert r.lama_studi_perkiraan_bulan.isna().all()
    assert fragment.lower() in r.alasan.iloc[0].lower(),r.alasan.iloc[0]
    if status:assert r.status_kelayakan.iloc[0]==status,r.status_kelayakan.iloc[0]
    return r
def eq(a,b):assert a==b,(a,b)
def check_full():
    hasil=score(data)
    expected=pd.read_csv(root/'hasil_prediksi_2023_2026_revisi.csv',dtype={'nim':'string'})
    a,b=hasil.copy(),expected.copy()
    for c in a.columns:
        a[c]=a[c].astype('string')
        b[c]=b[c].astype('string')
    # nullable integer columns serialize to integer in CSV but pandas may read them as floats.
    for c in ['angkatan','lama_studi_perkiraan_bulan','lama_studi_perkiraan_semester','rentang_bulan_bawah','rentang_bulan_atas','sisa_studi_bulan','masa_studi_berjalan_bulan']:
        a[c]=pd.to_numeric(a[c]).astype('Int64');b[c]=pd.to_numeric(b[c]).astype('Int64')
    pd.testing.assert_frame_equal(a,b)
    eq(len(hasil),363);eq(hasil.lama_studi_perkiraan_bulan.notna().sum(),160)
    eq(hasil.lama_studi_perkiraan_bulan.isna().sum(),203)
    eq(hasil.prediksi_ketepatan_waktu.eq('Terlambat').sum(),28)
check('363 hasil identik dengan ekspor notebook',check_full)
check('Batas 48 vs 49 bulan',lambda:eq(klasifikasi_bulan([48,49]).tolist(),['Tepat waktu','Terlambat']))
check('Pembulatan half-up',lambda:eq(bulan_bulat([48.49,48.5]).tolist(),[48,49]))
check('PA NaN tidak mengubah estimasi',lambda:eq(score(x).lama_studi_perkiraan_bulan.tolist(),score(x.assign(pembimbing_akademik=np.nan)).lama_studi_perkiraan_bulan.tolist()))
check('Format NIM tidak valid',lambda:rejected(x.assign(nim='NIM SALAH'),'Format NIM','Data tidak valid'))
check('Angkatan dan NIM bertentangan',lambda:rejected(x.assign(angkatan=cohort+1),'tidak sesuai NIM','Data tidak valid'))
check('Angkatan diturunkan dari NIM',lambda:eq(score(x).angkatan.iloc[0],cohort))
check('NIM ganda',lambda:rejected(pd.concat([x,x]),'NIM ganda','Data tidak valid'))
check('IPK kosong',lambda:rejected(x.assign(ipk_sem4=np.nan),'ipk_sem4'))
check('IPK di atas 4',lambda:rejected(x.assign(ipk_sem4=4.5),'di luar rentang','Data tidak valid'))
check('IPK di luar IPS',lambda:rejected(x.assign(ipk_sem4=.2),'di luar rentang IPS','Data tidak valid'))
check('SKS pecahan',lambda:rejected(x.assign(sks_kumulatif_sem4=90.5),'bilangan bulat','Data tidak valid'))
no_ips=x.drop(columns=IPS_SEM+['ipk_terakhir_tersedia','semester_ipk_terakhir'],errors='ignore')
check('Semua cuti dengan IPK/SKS penuh',lambda:rejected(no_ips.assign(**{s:'cuti' for s in STATUS_SEM},ipk_sem4=3.5,sks_kumulatif_sem4=91),'empat semester cuti','Data tidak valid'))
check('SKS di luar dukungan latih per cuti',lambda:rejected(no_ips.assign(status_sem1='cuti',sks_kumulatif_sem4=91),'melampaui rentang latih'))
check('IPS saat cuti',lambda:rejected(x.assign(status_sem1='cuti',ips_sem1=3.0),'cuti/belum tersedia','Data tidak valid'))
check('Status semester masa depan',lambda:rejected(data[data.nim.str[4:6]=='25'].head(1).assign(status_sem3='aktif'),'sebelum periode semester selesai','Data tidak valid'))
check('Tanggal masuk salah angkatan',lambda:rejected(x.assign(tanggal_masuk=f'{cohort+1}-08-01'),'Tahun tanggal masuk','Data tidak valid'))
check('Tanggal tanpa hari tidak valid',lambda:rejected(x.assign(tanggal_masuk=f'{cohort}-08'),'ISO YYYY-MM-DD','Data tidak valid'))
check('Tanggal data wajib eksplisit',lambda:must_raise(lambda:prediksi_dari_berkas(model,x),'tanggal_data'))
check('Tanggal data tidak valid',lambda:must_raise(lambda:score(x,'2026-08'),'ISO YYYY-MM-DD'))
def exact_deadline():
    r=score(x.assign(tanggal_masuk=date),f'{cohort+4}-08-31')
    assert not bool(r.melewati_batas_berjalan.iloc[0])
check('Tepat hari 48 bulan belum melewati',exact_deadline)
def late(missing=False):
    d=x.assign(tanggal_masuk=date)
    if missing:d=d.assign(ipk_sem4=np.nan)
    r=score(d,f'{cohort+4}-09-01')
    assert bool(r.melewati_batas_berjalan.iloc[0]) and bool(r.perlu_tindak_lanjut_pa.iloc[0])
    assert pd.isna(r.lama_studi_perkiraan_bulan.iloc[0]) and pd.isna(r.melewati_ambang.iloc[0])
check('Hari setelah 48 bulan: peringatan tanpa prediksi',late)
check('IPK hilang tetapi lewat tenggat: peringatan tetap ada',lambda:late(True))
def assumed():
    a=score(x,f'{cohort+4}-08-31');b=score(x,f'{cohort+4}-09-01')
    assert not bool(a.melewati_batas_berjalan.iloc[0]) and bool(b.melewati_batas_berjalan.iloc[0])
    assert 'asumsi' in b.status_tenggat_berjalan.iloc[0]
check('Asumsi Agustus dilabeli secara eksplisit',assumed)
def historical():
    d=normalisasi_kolom(pd.read_excel(args.data_dir/'data_ds_terisi_18-22_v7_7_prestasi.xlsx',sheet_name='data_contoh'))
    p_hist=pd.read_excel(args.data_dir/'data_ds_terisi_18-22_v7_7_prestasi.xlsx',sheet_name='prestasi')
    count,_=agregasi_prestasi(p_hist,d.nim,sumber_lengkap=True);d['jumlah_prestasi']=d.nim.map(count);d['prestasi_tercakup']=True
    d=d[(d.nim.str[4:6]<'22')&d.status_mahasiswa.eq('aktif')]
    assert len(d)>0
    r=score(d);assert r.perlu_tindak_lanjut_pa.eq(True).all() and r.lama_studi_perkiraan_bulan.isna().all()
check('Mahasiswa aktif historis lewat tenggat tetap diberi peringatan',historical)
check('Prestasi di luar rentang latih',lambda:rejected(x.assign(jumlah_prestasi=4),'di luar rentang data latih'))
check('Sumber prestasi belum terkonfirmasi',lambda:rejected(x.assign(prestasi_tercakup=False,jumlah_prestasi=0),'cakupan'))
check('Sumber prestasi tidak tersedia ditolak',lambda:must_raise(lambda:agregasi_prestasi(None,data.nim),'belum tersedia'))
def coverage():
    single=data.nim.iloc[0];emp=p.iloc[:0]
    a,_=agregasi_prestasi(emp,data.nim)
    b,_=agregasi_prestasi(emp,data.nim,nim_tercakup=[single])
    assert a.isna().all() and b.loc[single]==0 and b.isna().sum()==len(data)-1
check('Prestasi: tanpa cakupan NaN, tercakup kosong 0',coverage)
single=data.nim.iloc[0]
demo=pd.DataFrame([{'nim':single,'jenis_prestasi':'Akademik','tingkat_prestasi':'Nasional','prestasi_diraih':'Juara 1','semester_ke':2,'terverifikasi':'ya','id_prestasi':'D1','jenis_catatan':'prestasi'},
 {'nim':single,'jenis_prestasi':'Non-akademik','tingkat_prestasi':'Regional','prestasi_diraih':'Peserta','semester_ke':2,'terverifikasi':'ya','id_prestasi':'D2','jenis_catatan':'kegiatan'},
 {'nim':single,'jenis_prestasi':'Akademik','tingkat_prestasi':'Nasional','prestasi_diraih':'Juara 2','semester_ke':5,'terverifikasi':'ya','id_prestasi':'D3','jenis_catatan':'prestasi'}])
demo=pd.concat([demo,demo.iloc[[0]]],ignore_index=True)
def scope_topik3():
    n,a=agregasi_prestasi(demo,data.nim,nim_tercakup=[single],require_id=True)
    assert n.loc[single]==1 and a['duplikat_dihitung_satu_kali']==1 and a['kegiatan_tidak_dihitung']==1 and a['semester_di_atas_4']==1
check('Topik 3: ID, kegiatan, semester, verifikasi',scope_topik3)
def conflict():
    bad=demo.copy();bad.loc[bad.index[-1],'prestasi_diraih']='Juara 3'
    must_raise(lambda:agregasi_prestasi(bad,data.nim,nim_tercakup=[single],require_id=True),'Konflik')
check('Topik 3: konflik ID ditolak',conflict)
def json_contract():
    out=hasil_ke_json_records(score(data))
    text=json.dumps(out,allow_nan=False)
    assert len(out)==363 and '"lama_studi_perkiraan_bulan": null' in text
    assert isinstance(next(v['melewati_ambang'] for v in out if v['melewati_ambang'] is not None),bool)
check('Output JSON null/boolean valid',json_contract)
def integrity():
    with tempfile.TemporaryDirectory() as t:
        m=json.loads((root/'manifest_model_revisi.json').read_text());m['sha256']='0'*64
        p=Path(t)/'rusak.json';p.write_text(json.dumps(m))
        must_raise(lambda:load_bundle(model,p),'Integritas')
check('Manifest hash rusak ditolak',integrity)
passed=sum(q['status']=='PASS' for q in cases)
report={'schema':bundle['schema'],'passed':passed,'total':len(cases),'cases':cases}
if args.laporan:args.laporan.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(f'ACCEPTANCE TEST: {passed}/{len(cases)} lulus')
if passed!=len(cases):raise SystemExit(1)
