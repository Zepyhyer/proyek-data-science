"""Presentation labels and isolated what-if inference; no academic data mutation."""
from functools import lru_cache
import math, json
from datetime import date
import pandas as pd
from model.model_runtime_revisi import load_bundle,prediksi_dari_berkas,hasil_ke_json_records,FEATURES,estimasi_fitur,bulan_bulat,teks_durasi

def display_status(s):
    st=s.get('status_mahasiswa')
    p=s.get('prediction') or {}
    if st=='lulus':return 'Lulus'
    if st=='do':return 'DO'
    if p.get('melewati_batas_berjalan') or p.get('melewati_ambang'):return 'Telat Lulus'
    if p.get('lama_studi_perkiraan_bulan') is None:return 'Belum Diprediksi'
    return 'Tepat Waktu'

LABELS={'ipk_sem4':'IPK semester 4','sks_kumulatif_sem4':'SKS semester 4','jml_mk_mengulang':'Mata kuliah mengulang','n_cuti':'Semester cuti','jumlah_prestasi':'Prestasi terverifikasi'}
@lru_cache(maxsize=2)
def get_bundle(model,manifest):return load_bundle(model,manifest)

def delay_factors(features,p,model,manifest):
    if not p.get('melewati_ambang') or p.get('lama_studi_perkiraan_bulan') is None:return []
    try:
        b=get_bundle(str(model),str(manifest));pipe=b['model'];scaler=pipe.named_steps['scale'];ridge=pipe.named_steps['model']
        # Linear standardized contributions relative to the fitted training mean.
        vals=[float(features[k]) for k in FEATURES]
        if not all(math.isfinite(v) for v in vals):return []
        z=scaler.transform(pd.DataFrame([vals],columns=FEATURES))[0]
        out=[{'label':LABELS[k],'value':v,'months':round(float(coef*score),2)} for k,v,coef,score in zip(FEATURES,vals,ridge.coef_,z) if float(coef*score)>.15]
        return sorted(out,key=lambda r:-r['months'])[:3]
    except (KeyError,TypeError,ValueError):return []

def manual_prediction(form,model,manifest):
    def number(k,lo,hi,integer=False):
        try:v=float(str(form.get(k,'')).strip().replace(',','.'))
        except (ValueError,TypeError):raise ValueError(LABELS.get(k,k)+' harus berupa angka.')
        if not math.isfinite(v) or v<lo or (hi is not None and v>hi) or integer and (not v.is_integer() or v>9007199254740991):
            batas=f'{lo}–{hi}' if hi is not None else f'{lo} atau lebih'
            raise ValueError(LABELS.get(k,k)+f' harus {batas}'+(' (bilangan bulat).' if integer else '.'))
        return int(v) if integer else v
    cohort=number('angkatan',2018,2026,True)
    features={k:number(k,lo,hi,integer) for k,lo,hi,integer in [('ipk_sem4',0,4,False),('sks_kumulatif_sem4',0,91,True),('jml_mk_mengulang',0,33,True),('n_cuti',0,3,True),('jumlah_prestasi',0,None,True)]}
    # Hypothetical semester-four snapshot, not a real student or an academic record.
    r={'nim':f'E1E1{cohort%100:02d}000','angkatan':cohort,'status_mahasiswa':'aktif','prestasi_tercakup':True,**features}
    for i in range(1,5):r[f'status_sem{i}']='cuti' if i<=features['n_cuti'] else 'aktif'
    snapshot=f'{cohort+2}-08-31'
    p=hasil_ke_json_records(prediksi_dari_berkas(model,pd.DataFrame([r]),tanggal_data=snapshot,manifest=manifest))[0]
    p.pop('nim',None)
    extrapolated=False
    # Never relax operational eligibility. This is explicitly a private what-if point
    # computed from the same pipeline; no statistically calibrated range outside support.
    if p.get('alasan')=='Jumlah prestasi di luar rentang data latih; perlu validasi atau pelatihan ulang':
        bundle=get_bundle(str(model),str(manifest))
        point=int(bulan_bulat(estimasi_fitur(bundle,pd.DataFrame([features])),bundle['batas_bulan'])[0])
        end=pd.Timestamp(year=cohort,month=8,day=1)+pd.DateOffset(months=point)
        p.update(status_kelayakan='Skenario ekstrapolasi',alasan=None,lama_studi_perkiraan_bulan=point,
                 lama_studi_perkiraan_semester=math.ceil(point/6),lama_studi_perkiraan_teks=teks_durasi(point),
                 perkiraan_bulan_lulus=str(end.to_period('M')),sisa_studi_bulan=max(0,point-24),
                 melewati_ambang=point>48,rentang_teks=None,
                 peringatan_domain='Jumlah prestasi melebihi rentang data latih. Ini hanya ilustrasi ekstrapolasi Ridge, tanpa rentang estimasi tervalidasi; bukan prediksi akademik. Batas durasi model tetap berlaku.')
        extrapolated=True
    return {'prediction':p,'features':features,'status':display_status({'status_mahasiswa':'aktif','prediction':p}),'factors':delay_factors(features,p,model,manifest),'snapshot':snapshot,'angkatan':cohort,'extrapolated':extrapolated}

HUMAN_KEYS={'foto_diperbarui':'Foto profil','dokumen_diperbarui':'Dokumen profil','pa':'Dosen PA','sumber':'Sumber penetapan','status':'Status','mulai':'Tanggal dan waktu','akhir':'Batas waktu lama','jadwal':'Tanggal dan waktu','dibagikan':'Dibagikan kepada mahasiswa','jumlah':'Jumlah mahasiswa','model':'Model','pengajuan':'Pengajuan','jadwal_dibatalkan':'Jadwal dibatalkan','nama':'Nama kegiatan','periode':'Periode','verifikasi':'Verifikasi'}
def audit_values(raw):
    if raw is None:return []
    try:value=json.loads(raw)
    except (TypeError,ValueError):value=raw
    def pretty(v):
        if v is None:return 'Belum ada'
        if isinstance(v,bool):return 'Ya' if v else 'Tidak'
        if isinstance(v,list):return str(len(v))+' item'
        if isinstance(v,dict):return '; '.join(HUMAN_KEYS.get(k,k.replace('_',' ').capitalize())+': '+pretty(x) for k,x in v.items())
        return str(v)
    if not isinstance(value,dict):return [{'label':'','value':pretty(value)}]
    return [{'label':HUMAN_KEYS.get(k,k.replace('_',' ').capitalize()),'value':('Diperbarui' if v else 'Tidak diubah') if k in ('foto_diperbarui','dokumen_diperbarui') else pretty(v)} for k,v in value.items()]

def illustrative_achievement(row):
    """Name examples only, never alter actual title, verification or training data.
    Preserve original level, category, result, semester and distinguish the research source.
    """
    import hashlib
    if row.get('source')!='simulasi' or row.get('detail_state')=='Terverifikasi':return None
    level=str(row.get('level','')).casefold();category=str(row.get('category','')).casefold()
    academic=category=='akademik';result=str(row.get('result','')).casefold()
    year=int(row.get('cohort') or 2000+int(row['nim'][4:6]))+int(row.get('semester',1))//2
    if level=='nasional' and academic:
        titles=['GEMASTIK – Penambangan Data','GEMASTIK – Pemrograman','GEMASTIK – Pengembangan Perangkat Lunak','Pekan Ilmiah Mahasiswa Nasional (PIMNAS)','ONMIPA-PT']
    elif level=='nasional':
        titles=['Kompetisi Debat Mahasiswa Indonesia (KDMI)','National University Debating Championship (NUDC)','Pemilihan Mahasiswa Berprestasi (PILMAPRES)']
    elif level=='regional' and academic:
        titles=['Kompetisi Pemrograman Regional','Kompetisi Inovasi Digital Regional','Lomba Karya Tulis Ilmiah Regional','Kompetisi Analisis Data Regional']
    elif level=='regional':
        titles=['Lomba Catur Tingkat Provinsi','Kompetisi Debat Regional','Kompetisi Desain Poster Regional','Lomba Fotografi Regional','Festival Seni Mahasiswa Regional']
    elif academic:
        titles=['Kompetisi Riset Mahasiswa Internasional','Kompetisi Inovasi Teknologi Internasional','Kompetisi Pemrograman Internasional']
    else:
        titles=['Kompetisi Debat Mahasiswa Internasional','Festival Seni Mahasiswa Internasional','Kompetisi Fotografi Internasional']
    index=int(hashlib.sha256(str(row['id']).encode()).hexdigest()[:8],16)%len(titles)
    return titles[index]+' '+str(year)


def status(s):
    p=s['prediction']
    if s['status_mahasiswa'].lower()!='aktif':return 'Lulus (data simulasi)' if s['status_mahasiswa'].lower()=='lulus' else 'DO (data simulasi)'
    if p.get('melewati_batas_berjalan'):return 'Lewat tenggat berjalan'
    if p.get('lama_studi_perkiraan_bulan') is None:return 'Belum diprediksi'
    return 'Melebihi ambang' if p.get('melewati_ambang') else 'Dalam ambang'


def stats(rows):
    return dict(total=len(rows),active=sum(s['status_mahasiswa']=='aktif' for s in rows),ontime=sum(status(s)=='Dalam ambang' for s in rows),late=sum(status(s)=='Melebihi ambang' for s in rows),overdue=sum(status(s)=='Lewat tenggat berjalan' for s in rows),pending=sum(status(s)=='Belum diprediksi' for s in rows),unassigned=sum(not s['pembimbing_akademik'] for s in rows),graduated=sum(s['status_mahasiswa']=='lulus' for s in rows))


def filtered(req,rows):
    from backend.app.shared.portal_contract import selected_sem, legacy_status
    q=req.query_params.get('q','').casefold().strip();year=req.query_params.get('year','');state=req.query_params.get('state','');status_filter=req.query_params.get('status','');pa=req.query_params.get('pa',req.query_params.get('advisor',''))
    shown=[s for s in rows if (not q or q in (s['nim']+' '+s['nama_mahasiswa']).casefold()) and (not year or str(s['angkatan'])==year) and (not status_filter or (legacy_status(s)==status_filter or display_status(s)==status_filter)) and (not pa or (pa=='missing' and not s['pembimbing_akademik']) or s['pembimbing_akademik']==pa)]
    if state in ('Dalam ambang','Melebihi ambang','Lewat tenggat berjalan','Belum diprediksi','Lulus (data simulasi)','DO (data simulasi)','Lulus','DO','Tepat Waktu','Telat Lulus','Belum Diprediksi'):shown=[s for s in shown if status(s)==state or display_status(s)==state]
    sem=selected_sem(req.query_params.get('sem','4'));cond=req.query_params.get('condition','')
    def delta(s):
        v=s.get('ips_sem'+str(sem));old=s.get('ips_sem'+str(sem-1)) if sem>1 else None
        return None if v is None or old is None else round(v-old,2)
    if cond:
        shown=[s for s in shown if {'up':lambda v:v is not None and v>0,'down':lambda v:v is not None and v<0,'stable':lambda v:v==0,'missing':lambda v:v is None}.get(cond,lambda v:True)(delta(s))]
    sort=req.query_params.get('sort','')
    if sort in ('low','high'):
        shown.sort(key=lambda s:(s.get('ipk_terakhir_tersedia') is None,(s.get('ipk_terakhir_tersedia') or 0)*(1 if sort=='low' else -1),s['nim']))
    return shown


def paginate(req,rows,size=18):
    from urllib.parse import urlencode
    try:p=int(req.query_params.get('p','1'))
    except ValueError:p=1
    total=max(1,math.ceil(len(rows)/size));p=min(max(1,p),total)
    return rows[(p-1)*size:p*size],p,total,lambda n:'?'+urlencode(dict(req.query_params)|{'p':n})


def achievements(c,u):
    if u['role']=='dosen':
        w=' WHERE s.advisor=?';params=(u['ref'],)
    elif u['role']=='mahasiswa':w=' WHERE a.nim=?';params=(u['ref'],)
    else:w='';params=()
    return [dict(r)|{'name':json.loads(r['data'])['nama_mahasiswa'],'illustrative_title':(r['seed_title']+' '+str(r['seed_year'])) if r['seed_title'] and r['detail_state']!='Terverifikasi' else None} for r in c.execute('SELECT a.*,s.data,s.cohort,ad.title AS detail_title,COALESCE(ad.period,CAST(am.year AS TEXT)) AS period,am.title AS seed_title,am.year AS seed_year,am.source_note AS seed_source,ad.evidence AS detail_evidence,ad.state AS detail_state,ad.review_note AS detail_review_note FROM achievements a JOIN students s ON a.nim=s.nim LEFT JOIN achievement_details ad ON ad.id=a.id LEFT JOIN achievement_seed_metadata am ON am.id=a.id'+w+' ORDER BY a.created DESC,a.id',params)]
