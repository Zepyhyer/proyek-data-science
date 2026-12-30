"""Presentation labels, isolated what-if inference, and validated academic data management."""
from functools import lru_cache
import csv, io, math, json, re
from datetime import date
import pandas as pd
from backend.app.core.config import MODEL6
from backend.app.core.model6 import KEYS, features as model6_features, infer as model6_infer, complete as model6_complete
from model.akademik.model_runtime_revisi import load_bundle,prediksi_dari_berkas,hasil_ke_json_records,FEATURES,estimasi_fitur,bulan_bulat,teks_durasi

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
    if p.get('factors'):
        return sorted([f for f in p.get('factors',[]) if f.get('months',0)>0],key=lambda f:-f['months'])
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
    if MODEL6 is not None:
        cohort=int(form.get('angkatan') or date.today().year-2)
        if not 2015<=cohort<=2035:raise ValueError('Angkatan tidak valid.')
        try:values=model6_features(form)
        except (TypeError,ValueError):raise ValueError('Periksa IPS 1–4, IPK, dan SKS kumulatif.')
        x=dict(zip(KEYS,values))
        p=model6_infer(dict(x,angkatan=cohort),scenario=True)
        if p['alasan']:raise ValueError(p['alasan'])
        return dict(prediction=p,features=x,status=display_status({'status_mahasiswa':'aktif','prediction':p}),
                    factors=p['factors'],angkatan=cohort,extrapolated=False)
    def number(k,lo,hi,integer=False,default=None):
        raw=str(form.get(k,'')).strip().replace(',','.')
        if not raw and default is not None:return default
        try:v=float(raw)
        except (ValueError,TypeError):raise ValueError(LABELS.get(k,k)+' harus berupa angka.')
        if not math.isfinite(v) or v<lo or (hi is not None and v>hi) or integer and (not v.is_integer() or v>9007199254740991):
            batas=f'{lo}–{hi}' if hi is not None else f'{lo} atau lebih'
            raise ValueError(LABELS.get(k,k)+f' harus {batas}'+(' (bilangan bulat).' if integer else '.'))
        return int(v) if integer else v
    cohort=number('angkatan',2015,2035,True,default=date.today().year-2)
    is_six_var=all(str(form.get(f'ips_sem{i}','')).strip()!='' for i in range(1,5)) and str(form.get('jml_mk_mengulang','')).strip()==''
    if is_six_var:
        ips_vals=[number(f'ips_sem{i}',0,4,False) for i in range(1,5)]
        ipk4=number('ipk_sem4',0,4,False)
        sks4=number('sks_kumulatif_sem4',4,96,True)
        feats_model={'ipk_sem4':ipk4,'sks_kumulatif_sem4':min(sks4,91),'jml_mk_mengulang':0,'n_cuti':0,'jumlah_prestasi':0}
        feats_display={f'ips_sem{i}':ips_vals[i-1] for i in range(1,5)}|{'ipk_sem4':ipk4,'sks_kumulatif_sem4':sks4}
    else:
        feats_model={k:number(k,lo,hi,integer) for k,lo,hi,integer in [('ipk_sem4',0,4,False),('sks_kumulatif_sem4',0,91,True),('jml_mk_mengulang',0,33,True),('n_cuti',0,3,True),('jumlah_prestasi',0,None,True)]}
        feats_display=feats_model
    # Hypothetical semester-four snapshot, not a real student or an academic record.
    r={'nim':f'E1E1{cohort%100:02d}000','angkatan':cohort,'status_mahasiswa':'aktif','prestasi_tercakup':True,**feats_model}
    for i in range(1,5):r[f'status_sem{i}']='cuti' if i<=feats_model['n_cuti'] else 'aktif'
    snapshot=f'{cohort+2}-08-31'
    p=hasil_ke_json_records(prediksi_dari_berkas(model,pd.DataFrame([r]),tanggal_data=snapshot,manifest=manifest))[0]
    p.pop('nim',None)
    extrapolated=False
    # Never relax operational eligibility. This is explicitly a private what-if point
    # computed from the same pipeline; no statistically calibrated range outside support.
    if p.get('alasan')=='Jumlah prestasi di luar rentang data latih; perlu validasi atau pelatihan ulang':
        bundle=get_bundle(str(model),str(manifest))
        point=int(bulan_bulat(estimasi_fitur(bundle,pd.DataFrame([feats_model])),bundle['batas_bulan'])[0])
        end=pd.Timestamp(year=cohort,month=8,day=1)+pd.DateOffset(months=point)
        p.update(status_kelayakan='Skenario ekstrapolasi',alasan=None,lama_studi_perkiraan_bulan=point,
                 lama_studi_perkiraan_semester=math.ceil(point/6),lama_studi_perkiraan_teks=teks_durasi(point),
                 perkiraan_bulan_lulus=str(end.to_period('M')),sisa_studi_bulan=max(0,point-24),
                 melewati_ambang=point>48,rentang_teks=None,
                 peringatan_domain='Jumlah prestasi melebihi rentang data latih. Ini hanya ilustrasi ekstrapolasi Ridge, tanpa rentang estimasi tervalidasi; bukan prediksi akademik. Batas durasi model tetap berlaku.')
        extrapolated=True
    return {'prediction':p,'features':feats_display,'status':display_status({'status_mahasiswa':'aktif','prediction':p}),'factors':delay_factors(feats_model,p,model,manifest),'snapshot':snapshot,'angkatan':cohort,'extrapolated':extrapolated}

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
    from backend.app.shared.phone_utils import match_phone_query, student_phone_map
    q_raw=req.query_params.get('q','').strip();q=q_raw.casefold();year=req.query_params.get('year','');state=req.query_params.get('state','');status_filter=req.query_params.get('status','');student_status=req.query_params.get('student_status','').strip().lower();pa=req.query_params.get('pa',req.query_params.get('advisor',''))
    _,phone_map=student_phone_map() if q else ({},{})
    def matches_q(s):
        if not q:return True
        if q in (s['nim']+' '+s['nama_mahasiswa']).casefold():return True
        phones=phone_map.get(str(s['nim']).strip().upper(),())
        return any(q in hp.casefold() or match_phone_query(hp,q_raw) for hp in phones)
    shown=[s for s in rows if matches_q(s) and (not year or str(s['angkatan'])==year) and (not student_status or s['status_mahasiswa']==student_status) and (not status_filter or (legacy_status(s)==status_filter or display_status(s)==status_filter)) and (not pa or (pa=='missing' and not s['pembimbing_akademik']) or s['pembimbing_akademik']==pa)]
    if req.query_params.get('lengkap') in ('ya','tidak'):
        shown=[s for s in shown if completeness_info(s)['is_complete_sem4']==(req.query_params['lengkap']=='ya')]
    if state in ('Dalam ambang','Melebihi ambang','Lewat tenggat berjalan','Belum diprediksi','Lulus (data simulasi)','DO (data simulasi)','Lulus','DO','Tepat Waktu','Telat Lulus','Belum Diprediksi'):shown=[s for s in shown if status(s)==state or display_status(s)==state]
    sem=selected_sem(req.query_params.get('sem','4'));cond=req.query_params.get('condition','')
    def delta(s):
        v=s.get('ips_sem'+str(sem));old=s.get('ips_sem'+str(sem-1)) if sem>1 else None
        return None if v is None or old is None else round(v-old,2)
    if cond:
        shown=[s for s in shown if {'up':lambda v:v is not None and v>0,'down':lambda v:v is not None and v<0,'stable':lambda v:v==0,'missing':lambda v:v is None}.get(cond,lambda v:True)(delta(s))]
    risk_cat=req.query_params.get('risk_cat','').strip().lower()
    if risk_cat:
        def _matches_risk(s):
            p=s.get('prediction') or {}
            m=p.get('lama_studi_perkiraan_bulan')
            late=display_status(s)=='Telat Lulus'
            if risk_cat in ('berisiko','risky'):return late
            if risk_cat in ('tinggi','high'):return late and m is not None and m>60
            if risk_cat in ('sedang','moderate'):return late and m is not None and 54<m<=60
            if risk_cat=='rendah':return late and m is not None and 48<m<=54
            if risk_cat in ('aman','ontime'):return display_status(s)=='Tepat Waktu'
            if risk_cat in ('belum','pending'):return display_status(s)=='Belum Diprediksi'
            return True
        shown=[s for s in shown if _matches_risk(s)]
    sort=req.query_params.get('sort','')
    if sort in ('low','high'):
        shown.sort(key=lambda s:(s.get('ipk_terakhir_tersedia') is None,(s.get('ipk_terakhir_tersedia') or 0)*(1 if sort=='low' else -1),s['nim']))
    elif sort=='risk' or (pa and not sort):
        shown.sort(key=risk_sort_key)
    return shown


def paginate(req,rows,size=18):
    from urllib.parse import urlencode
    try:p=int(req.query_params.get('p','1'))
    except ValueError:p=1
    total=max(1,math.ceil(len(rows)/size));p=min(max(1,p),total)
    return rows[(p-1)*size:p*size],p,total,lambda n:'?'+urlencode(dict(req.query_params)|{'p':n})


def achievements(c,u):
    from backend.app.modules.minat_prestasi.ui_context import active_student_map
    act_map = active_student_map(c)
    if u['role']=='dosen':
        w=' WHERE s.advisor=?';params=(u['ref'],)
    elif u['role']=='mahasiswa':w=' WHERE a.nim=?';params=(u['ref'],)
    else:w='';params=()
    return [dict(r)|{'name':json.loads(r['data'])['nama_mahasiswa'],'illustrative_title':(r['seed_title']+' '+str(r['seed_year'])) if r['seed_title'] and r['detail_state']!='Terverifikasi' else None} for r in c.execute('SELECT a.*,s.data,s.cohort,ad.title AS detail_title,COALESCE(ad.period,CAST(am.year AS TEXT)) AS period,am.title AS seed_title,am.year AS seed_year,am.source_note AS seed_source,ad.evidence AS detail_evidence,ad.state AS detail_state,ad.review_note AS detail_review_note FROM achievements a JOIN students s ON a.nim=s.nim LEFT JOIN achievement_details ad ON ad.id=a.id LEFT JOIN achievement_seed_metadata am ON am.id=a.id'+w+' ORDER BY a.created DESC,a.id',params) if r['nim'] in act_map]


def _opt_float(raw, label, lo=0.0, hi=4.0):
    txt=str(raw if raw is not None else '').strip().replace(',','.')
    if not txt:return None
    try:v=float(txt)
    except ValueError:raise ValueError(f'{label} harus berupa angka.')
    if not math.isfinite(v) or v<lo or v>hi:raise ValueError(f'{label} harus berada pada rentang {lo}–{hi}.')
    return round(v,2)


def _opt_int(raw, label, lo=0, hi=91):
    txt=str(raw if raw is not None else '').strip()
    if not txt:return None
    try:
        vf=float(txt.replace(',','.'))
        if not math.isfinite(vf) or not vf.is_integer():raise ValueError()
        v=int(vf)
    except ValueError:raise ValueError(f'{label} harus berupa bilangan bulat.')
    if v<lo or v>hi:raise ValueError(f'{label} harus berada pada rentang {lo}–{hi}.')
    return v


def _opt_text(raw, limit=120):
    txt=str(raw if raw is not None else '').strip()
    return txt[:limit] if txt else None


def build_student_data(fields, existing=None, advisor=None, is_create=False):
    """Validate and normalize academic fields against the V7.2 inference schema."""
    base=dict(existing or {})
    nim=str(fields.get('nim', base.get('nim',''))).strip().upper()
    if not re.fullmatch(r'[A-Z0-9][A-Z0-9_-]{3,31}', nim):
        raise ValueError('NIM harus 4–32 karakter huruf/angka tanpa spasi.')
    nama=str(fields.get('nama_mahasiswa', base.get('nama_mahasiswa',''))).strip()
    if len(nama)<2 or len(nama)>160:
        raise ValueError('Nama mahasiswa wajib diisi (2–160 karakter).')
    ang_raw=str(fields.get('angkatan', base.get('angkatan',''))).strip()
    try:
        angkatan=int(ang_raw)
    except ValueError:
        raise ValueError('Angkatan harus berupa tahun yang valid.')
    if not 2015<=angkatan<=2035:
        raise ValueError('Angkatan harus berada antara 2015 dan 2035.')
    st_mhs=str(fields.get('status_mahasiswa', base.get('status_mahasiswa','aktif'))).strip().lower()
    if st_mhs not in ('aktif','lulus','do'):
        raise ValueError('Status mahasiswa harus aktif, lulus, atau do.')

    statuses=[]
    ips_vals=[]
    for i in range(1,5):
        sk=f'status_sem{i}';ik=f'ips_sem{i}'
        s_raw=str(fields.get(sk, '') if sk in fields else (base.get(sk) or '')).strip().lower()
        if s_raw and s_raw not in ('aktif','cuti'):
            raise ValueError(f'Status semester {i} harus aktif, cuti, atau kosong.')
        st_sem=s_raw or None
        ips=_opt_float(fields.get(ik, '') if ik in fields else base.get(ik), f'IPS semester {i}', 0.0, 4.0)
        if ips is not None and st_sem!='aktif':
            if st_sem is None:
                st_sem='aktif'
            else:
                raise ValueError(f'IPS semester {i} tidak dapat diisi ketika status semester {i} cuti.')
        statuses.append(st_sem)
        ips_vals.append(ips)

    ipk_sem4=_opt_float(fields.get('ipk_sem4','') if 'ipk_sem4' in fields else base.get('ipk_sem4'), 'IPK semester 4', 0.0, 4.0)
    has_per_sem_sks=any(f'sks_sem{i}' in fields for i in range(1,5))
    hours=[_opt_int(fields.get(f'sks_sem{i}',base.get(f'sks_sem{i}')),f'SKS semester {i}',1,24) for i in range(1,5)]
    if has_per_sem_sks and any(hours):
        sks=sum(h or 0 for h in hours)
        if fields.get('sks_kumulatif_sem4') and _opt_int(fields['sks_kumulatif_sem4'],'SKS',0,96)!=sks:
            raise ValueError('Total SKS harus sama dengan jumlah SKS semester 1–4.')
    else:
        sks=_opt_int(fields.get('sks_kumulatif_sem4','') if 'sks_kumulatif_sem4' in fields else base.get('sks_kumulatif_sem4'), 'SKS kumulatif semester 4', 0, 96)
    mengulang=_opt_int(fields.get('jml_mk_mengulang','') if 'jml_mk_mengulang' in fields else base.get('jml_mk_mengulang'), 'Jumlah MK mengulang', 0, 33)

    if statuses==['cuti']*4 and (ipk_sem4 is not None or (sks or 0)>0 or (mengulang or 0)>0):
        raise ValueError('Jika seluruh semester 1–4 berstatus cuti, IPK harus kosong serta SKS dan MK mengulang 0.')
    active_ips=[v for st,v in zip(statuses, ips_vals) if st=='aktif' and v is not None]
    n_aktif=statuses.count('aktif')
    if n_aktif>0 and len(active_ips)==n_aktif and ipk_sem4 is not None:
        if not (min(active_ips)-0.05<=ipk_sem4<=max(active_ips)+0.05):
            raise ValueError('IPK semester 4 harus berada di antara IPS semester aktif.')

    ipk_last=_opt_float(fields.get('ipk_terakhir_tersedia','') if 'ipk_terakhir_tersedia' in fields else base.get('ipk_terakhir_tersedia'), 'IPK terakhir', 0.0, 4.0)
    if ipk_sem4 is not None:
        ipk_last=ipk_sem4
        sem_last=4
    else:
        if ipk_last is None and active_ips:
            ipk_last=active_ips[-1]
        latest_sem=max((i for i,v in enumerate(ips_vals,1) if v is not None), default=None)
        sem_last=latest_sem if latest_sem is not None else (base.get('semester_ipk_terakhir') if ipk_last is not None else None)

    out=dict(base)
    out.update(
        nim=nim,
        nama_mahasiswa=nama,
        angkatan=angkatan,
        status_mahasiswa=st_mhs,
        pembimbing_akademik=advisor if is_create else base.get('pembimbing_akademik'),
        jenis_kelamin=_opt_text(fields.get('jenis_kelamin') if 'jenis_kelamin' in fields else base.get('jenis_kelamin'), 40),
        agama=_opt_text(fields.get('agama') if 'agama' in fields else base.get('agama'), 40),
        tempat_lahir=_opt_text(fields.get('tempat_lahir') if 'tempat_lahir' in fields else base.get('tempat_lahir'), 100),
        tanggal_lahir=_opt_text(fields.get('tanggal_lahir') if 'tanggal_lahir' in fields else base.get('tanggal_lahir'), 20),
        alamat_domisili=_opt_text(fields.get('alamat_domisili') if 'alamat_domisili' in fields else base.get('alamat_domisili'), 250),
        jalur_masuk=_opt_text(fields.get('jalur_masuk') if 'jalur_masuk' in fields else base.get('jalur_masuk'), 60),
        asal_daerah=_opt_text(fields.get('asal_daerah') if 'asal_daerah' in fields else base.get('asal_daerah'), 100),
        golongan_ukt=_opt_text(fields.get('golongan_ukt') if 'golongan_ukt' in fields else base.get('golongan_ukt'), 40),
        ipk_sem4=ipk_sem4,
        ipk_terakhir_tersedia=ipk_last,
        semester_ipk_terakhir=sem_last,
        sks_kumulatif_sem4=sks,
        jml_mk_mengulang=mengulang,
        prestasi_tercakup=bool(base.get('prestasi_tercakup', True)),
    )
    for i in range(1,5):
        out[f'status_sem{i}']=statuses[i-1]
        out[f'ips_sem{i}']=ips_vals[i-1]
        if hours[i-1] is not None or f'sks_sem{i}' in fields:
            out[f'sks_sem{i}']=hours[i-1]
    if has_per_sem_sks:
        out['mandiri_complete']=bool(all(hours) and None not in ips_vals and ipk_sem4 is not None)
    return nim, angkatan, out


def _academic_snapshot(d):
    return {
        'nama': d.get('nama_mahasiswa'),
        'angkatan': d.get('angkatan'),
        'status': d.get('status_mahasiswa'),
        'ipk_sem4': d.get('ipk_sem4'),
        'sks_sem4': d.get('sks_kumulatif_sem4'),
        'mk_mengulang': d.get('jml_mk_mengulang'),
        'ips': [d.get(f'ips_sem{i}') for i in range(1,5)],
        'status_sem': [d.get(f'status_sem{i}') for i in range(1,5)],
    }


def save_student_record(c, u, fields, *, is_create: bool, reason: str, audit_fn, lock_fn, recalculate_fn, stamp_fn):
    nim_raw=str(fields.get('nim','')).strip().upper()
    existing=c.execute('SELECT nim,advisor,cohort,data FROM students WHERE upper(nim)=?', (nim_raw,)).fetchone()
    if is_create:
        if existing:
            raise ValueError(f'NIM {nim_raw} sudah terdaftar pada data mahasiswa.')
        advisor=str(fields.get('advisor') or fields.get('dosen_pa') or '').strip() or None
        if advisor and not c.execute('SELECT 1 FROM advisor_catalog WHERE name=?', (advisor,)).fetchone():
            raise ValueError('Dosen PA tidak terdaftar pada katalog dosen.')
        nim, cohort, data=build_student_data(fields, existing=None, advisor=advisor, is_create=True)
        c.execute(
            'INSERT INTO students(nim,advisor,cohort,data,achievement_source,covered,achievement_count) VALUES(?,?,?,?,?,1,0)',
            (nim, advisor, cohort, json.dumps(data, ensure_ascii=False), 'topik3'),
        )
        if advisor:
            c.execute('INSERT INTO pa_state(nim,source,updated_at) VALUES(?,?,?) ON CONFLICT(nim) DO UPDATE SET source=excluded.source,updated_at=excluded.updated_at', (nim, 'Penetapan awal', stamp_fn()))
        recalculate_fn(c, [nim])
        audit_fn(c, u, 'Tambah mahasiswa', nim, None, _academic_snapshot(data) | {'pa': advisor}, reason)
        return nim
    if not existing:
        raise ValueError(f'Mahasiswa dengan NIM {nim_raw} tidak ditemukan.')
    lock_fn(c, existing['nim'])
    existing=c.execute('SELECT nim,advisor,cohort,data FROM students WHERE nim=?', (existing['nim'],)).fetchone()
    old_data=json.loads(existing['data'])
    fields_with_nim=dict(fields)
    fields_with_nim['nim']=existing['nim']
    nim, cohort, new_data=build_student_data(fields_with_nim, existing=old_data, advisor=existing['advisor'], is_create=False)
    c.execute('UPDATE students SET cohort=?,data=? WHERE nim=?', (cohort, json.dumps(new_data, ensure_ascii=False), nim))
    recalculate_fn(c, [nim])
    audit_fn(c, u, 'Perbarui data akademik', nim, _academic_snapshot(old_data), _academic_snapshot(new_data), reason)
    return nim


def import_students_csv_rows(c, u, raw_bytes: bytes, *, audit_fn, lock_fn, recalculate_fn, stamp_fn):
    text=raw_bytes.decode('utf-8-sig', errors='replace')
    reader=csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise ValueError('File CSV kosong atau header tidak ditemukan.')
    created=0;updated=0;errors=[];touched=[]
    aliases={
        'nim':'nim','nama':'nama_mahasiswa','nama_mahasiswa':'nama_mahasiswa','angkatan':'angkatan',
        'status':'status_mahasiswa','status_mahasiswa':'status_mahasiswa','dosen_pa':'advisor','pa':'advisor','advisor':'advisor',
        'jenis_kelamin':'jenis_kelamin','jalur_masuk':'jalur_masuk','asal_daerah':'asal_daerah','golongan_ukt':'golongan_ukt','ukt':'golongan_ukt',
        'status_sem1':'status_sem1','status_sem2':'status_sem2','status_sem3':'status_sem3','status_sem4':'status_sem4',
        'ips_sem1':'ips_sem1','ips_sem2':'ips_sem2','ips_sem3':'ips_sem3','ips_sem4':'ips_sem4',
        'ipk_sem4':'ipk_sem4','ipk':'ipk_sem4','sks_kumulatif_sem4':'sks_kumulatif_sem4',**{f'sks_sem{i}':f'sks_sem{i}' for i in range(1,5)},'sks':'sks_kumulatif_sem4',
        'jml_mk_mengulang':'jml_mk_mengulang','mk_mengulang':'jml_mk_mengulang',
    }
    for idx, raw_row in enumerate(reader, 2):
        fields={}
        for k, v in raw_row.items():
            norm_k=aliases.get(str(k or '').strip().lower())
            if norm_k and v is not None and str(v).strip()!='':
                fields[norm_k]=str(v).strip()
        if not fields.get('nim'):
            continue
        nim_upper=fields['nim'].upper()
        try:
            ex=c.execute('SELECT nim,advisor,cohort,data FROM students WHERE upper(nim)=?', (nim_upper,)).fetchone()
            if ex:
                lock_fn(c, ex['nim'])
                ex=c.execute('SELECT nim,advisor,cohort,data FROM students WHERE nim=?', (ex['nim'],)).fetchone()
                old_data=json.loads(ex['data'])
                fields['nim']=ex['nim']
                nim, cohort, new_data=build_student_data(fields, existing=old_data, advisor=ex['advisor'], is_create=False)
                c.execute('UPDATE students SET cohort=?,data=? WHERE nim=?', (cohort, json.dumps(new_data, ensure_ascii=False), nim))
                updated+=1
            else:
                advisor=fields.get('advisor')
                if advisor and not c.execute('SELECT 1 FROM advisor_catalog WHERE name=?', (advisor,)).fetchone():
                    raise ValueError(f'Dosen PA "{advisor}" tidak ditemukan.')
                nim, cohort, new_data=build_student_data(fields, existing=None, advisor=advisor, is_create=True)
                c.execute('INSERT INTO students(nim,advisor,cohort,data,achievement_source,covered,achievement_count) VALUES(?,?,?,?,?,1,0)', (nim, advisor, cohort, json.dumps(new_data, ensure_ascii=False), 'topik3'))
                if advisor:
                    c.execute('INSERT INTO pa_state(nim,source,updated_at) VALUES(?,?,?) ON CONFLICT(nim) DO UPDATE SET source=excluded.source,updated_at=excluded.updated_at', (nim, 'Impor CSV', stamp_fn()))
                created+=1
            touched.append(nim)
        except ValueError as e:
            errors.append(f'Baris {idx} ({nim_upper}): {e}')
    if touched:
        recalculate_fn(c, touched)
        audit_fn(c, u, 'Impor CSV data akademik', f'{len(touched)} mahasiswa', None, {'ditambah': created, 'diperbarui': updated, 'gagal': len(errors)}, 'Impor CSV SIAKAD/Prodi')
    return created, updated, errors


def remove_unused_student(c, u, nim: str, confirm_nim: str, reason: str, *, audit_fn, lock_fn):
    target=c.execute('SELECT nim,cohort,data FROM students WHERE upper(nim)=?', (nim.strip().upper(),)).fetchone()
    if not target:
        raise ValueError('Mahasiswa tidak ditemukan.')
    real_nim=target['nim']
    if confirm_nim.strip().upper()!=real_nim:
        raise ValueError('Konfirmasi NIM tidak cocok.')
    lock_fn(c, real_nim)
    deps=[
        ("SELECT 1 FROM users WHERE role='mahasiswa' AND upper(ref)=?", (real_nim,)),
        ('SELECT 1 FROM mentoring WHERE nim=?', (real_nim,)),
        ('SELECT 1 FROM confirmations WHERE nim=?', (real_nim,)),
        ('SELECT 1 FROM notes WHERE nim=?', (real_nim,)),
        ('SELECT 1 FROM pa_requests WHERE nim=?', (real_nim,)),
        ('SELECT 1 FROM achievements WHERE nim=?', (real_nim,)),
        ('SELECT 1 FROM alert_tracking WHERE nim=?', (real_nim,)),
    ]
    for sql, params in deps:
        if c.execute(sql, params).fetchone():
            raise ValueError('Mahasiswa sudah memiliki akun atau riwayat aktivitas; ubah status menjadi Lulus/DO saja.')
    has_table=lambda tbl: bool(c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (tbl,)).fetchone())
    if has_table('topic3_prestasi') and c.execute('SELECT 1 FROM topic3_prestasi WHERE nim=?', (real_nim,)).fetchone():
        raise ValueError('Mahasiswa sudah memiliki laporan prestasi; ubah status menjadi Lulus/DO saja.')
    if has_table('edom_assignments') and c.execute('SELECT 1 FROM edom_assignments WHERE nim=?', (real_nim,)).fetchone():
        raise ValueError('Mahasiswa sudah memiliki penugasan EDOM; ubah status menjadi Lulus/DO saja.')
    from backend.app.modules.tugas_akhir.service import store
    ta_st=store()
    if ta_st.list_pengajuan('mahasiswa', real_nim) or [r for r in ta_st.scoped_monitor('admin','') if r['nim']==real_nim]:
        raise ValueError('Mahasiswa sudah memiliki data Tugas Akhir; ubah status menjadi Lulus/DO saja.')
    old_data=json.loads(target['data'])
    c.execute('DELETE FROM profiles WHERE nim=?', (real_nim,))
    c.execute('DELETE FROM pa_state WHERE nim=?', (real_nim,))
    if has_table('topic3_minat'):
        c.execute('DELETE FROM topic3_minat WHERE nim=?', (real_nim,))
    c.execute('DELETE FROM students WHERE nim=?', (real_nim,))
    audit_fn(c, u, 'Hapus data mahasiswa salah input', real_nim, _academic_snapshot(old_data), None, reason)


NEW_MODEL_SCHEMA = dict(
    version='ridge-6',
    required_features=KEYS,
    active_runtime=MODEL6['version'] if MODEL6 else 'V7.2 · Ridge Regression',
)


def completeness_info(s):
    if MODEL6 is not None:
        flags=[s.get(f'ips_sem{i}') is not None and s.get(f'sks_sem{i}') is not None for i in range(1,5)]
        ok=model6_complete(s)
        return dict(completed_semesters=sum(flags),sem_flags=flags,is_complete_sem4=ok,
                    completeness_label='Lengkap' if ok else f'{sum(flags)} dari 4 semester')
    has_per_sem=any(s.get(f'sks_sem{i}') is not None for i in range(1,5))
    if has_per_sem:
        flags=[s.get(f'ips_sem{i}') is not None and s.get(f'sks_sem{i}') is not None for i in range(1,5)]
        ok=model6_complete(s)
    else:
        flags=[s.get(f'ips_sem{i}') is not None for i in range(1,5)]
        ok=(
            s.get('mandiri_complete') is not False
            and s.get('ipk_sem4') is not None
            and s.get('sks_kumulatif_sem4') is not None
            and sum(flags) >= 4
        )
    return dict(
        completed_semesters=sum(flags),
        sem_flags=flags,
        is_complete_sem4=bool(ok),
        completeness_label='Lengkap' if ok else f'{sum(flags)} dari 4 semester',
    )


def delay_months(s):
    p = s.get("prediction") or {}
    m = p.get("lama_studi_perkiraan_bulan")
    if m is not None and m > 48:
        return round(float(m) - 48.0, 1)
    if p.get("melewati_batas_berjalan"):
        elapsed = p.get("masa_studi_berjalan_bulan")
        if elapsed is not None and elapsed > 48:
            return round(float(elapsed) - 48.0, 1)
        return 1.0
    return 0.0


def is_risky_student(s):
    if s.get("status_mahasiswa") != "aktif":
        return False
    p = s.get("prediction") or {}
    m = p.get("lama_studi_perkiraan_bulan")
    if m is None:
        return False
    return m > 48


def risk_sort_key(s):
    st = display_status(s)
    if st == "Telat Lulus":
        return (0, -delay_months(s), s.get("nim", ""))
    if st == "Tepat Waktu":
        p = s.get("prediction") or {}
        return (1, -(p.get("lama_studi_perkiraan_bulan") or 0), s.get("nim", ""))
    if st == "Belum Diprediksi":
        return (2, 0, s.get("nim", ""))
    return (3, 0, s.get("nim", ""))


def save_mandiri_draft(c, u, nim, fields, *, audit_fn, lock_fn, recalculate_fn):
    """Mahasiswa mengisi IPS/SKS semester 1-4; IPK dihitung otomatis berbobot SKS."""
    lock_fn(c, nim)
    row = c.execute("SELECT nim,advisor,cohort,data FROM students WHERE nim=?", (nim,)).fetchone()
    if not row:
        raise ValueError("Data mahasiswa tidak ditemukan.")
    old_data = json.loads(row["data"])
    if old_data.get("status_mahasiswa", "aktif").lower() != "aktif":
        raise ValueError("Pengisian akademik mandiri hanya untuk mahasiswa berstatus aktif.")
    new_data = dict(old_data)

    ips_vals = []
    sks_vals = []
    for i in range(1, 5):
        ips = _opt_float(fields.get(f"ips_sem{i}", ""), f"IPS semester {i}", 0.0, 4.0)
        sks = _opt_int(fields.get(f"sks_sem{i}", ""), f"SKS semester {i}", 1, 24)
        new_data[f"ips_sem{i}"] = ips
        new_data[f"sks_sem{i}"] = sks
        if ips is not None:
            new_data[f"status_sem{i}"] = "aktif"
        ips_vals.append(ips)
        sks_vals.append(sks)

    from decimal import Decimal, ROUND_HALF_UP
    filled_sks = [v for v in sks_vals if v is not None]
    sks_total_temp = sum(filled_sks) if filled_sks else None
    complete_input = all(v is not None for v in ips_vals + sks_vals)
    ipk_sem4 = None
    if complete_input:
        points = sum(Decimal(str(ips))*credits for ips,credits in zip(ips_vals,sks_vals))
        ipk_sem4 = float((points / sks_total_temp).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))
    is_complete = complete_input and fields.get("khs") == "1"
    if is_complete:
        if sks_total_temp is not None and sks_total_temp > 96:
            raise ValueError("Total SKS semester 1–4 melebihi batas wajar (maks. 96 SKS).")
        min_ips, max_ips = min(ips_vals), max(ips_vals)
        if not (min_ips - 0.05 <= ipk_sem4 <= max_ips + 0.05):
            raise ValueError("IPK kumulatif semester 4 harus berada di antara rentang IPS semester 1–4.")
        new_data["ipk_sem4"] = ipk_sem4
        new_data["ipk_terakhir_tersedia"] = ipk_sem4
        new_data["semester_ipk_terakhir"] = 4
        new_data["sks_kumulatif_sem4"] = sks_total_temp
        if new_data.get("jml_mk_mengulang") is None:
            new_data["jml_mk_mengulang"] = 0
        new_data["mandiri_complete"] = True
    else:
        new_data["ipk_sem4"] = ipk_sem4
        new_data["sks_kumulatif_sem4"] = sks_total_temp
        new_data["ipk_terakhir_tersedia"] = ipk_sem4
        new_data["semester_ipk_terakhir"] = max((i for i, v in enumerate(ips_vals, 1) if v is not None), default=None)
        new_data["mandiri_complete"] = False

    c.execute("UPDATE students SET data=? WHERE nim=?", (json.dumps(new_data, ensure_ascii=False), nim))
    if is_complete:
        recalculate_fn(c, [nim])
    else:
        locked_pred = {
            "nim": nim,
            "angkatan": row["cohort"],
            "status_kelayakan": "Belum lengkap",
            "alasan": "Lengkapi IPS dan SKS, lalu konfirmasi KHS.",
            "lama_studi_perkiraan_bulan": None,
            "melewati_ambang": False,
            "melewati_batas_berjalan": False,
            "perlu_tindak_lanjut_pa": False,
        }
        c.execute("UPDATE students SET prediction=? WHERE nim=?", (json.dumps(locked_pred, ensure_ascii=False), nim))
    audit_fn(
        c,
        u,
        "Simpan data akademik mandiri" if is_complete else "Simpan draf akademik mandiri",
        nim,
        _academic_snapshot(old_data),
        _academic_snapshot(new_data) | {"lengkap_sem4": is_complete},
        "Pengisian mandiri oleh mahasiswa",
    )
    return is_complete, completeness_info(new_data)


def parse_nim_upload_bytes(raw_bytes, filename=""):
    """Parse Excel (.xlsx) or CSV containing a list of NIMs."""
    ext = (filename or "").lower().rsplit(".", 1)[-1] if "." in (filename or "") else ""
    nims = []
    if ext not in ('xlsx','csv'):raise ValueError('Gunakan CSV atau XLSX.')
    if ext=='xlsx':
        import zipfile
        try:
            with zipfile.ZipFile(io.BytesIO(raw_bytes)) as z:
                if sum(m.file_size for m in z.infolist())>25*1024*1024:raise ValueError("Isi Excel terlalu besar.")
        except zipfile.BadZipFile:
            raise ValueError('File XLSX tidak valid.')
        try:
            df = pd.read_excel(io.BytesIO(raw_bytes),nrows=1001)
        except Exception:
            raise ValueError("Berkas Excel tidak valid atau tidak dapat dibaca.")
        if df.empty:
            raise ValueError("Berkas Excel kosong.")
        nim_col = next((c for c in df.columns if "nim" in str(c).strip().lower()), df.columns[0])
        for val in df[nim_col].dropna().tolist():
            tok = str(val).strip().upper()
            if tok and tok != "NIM":
                nims.append(tok)
    else:
        try:
            text = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            try:
                text = raw_bytes.decode("latin-1")
            except Exception:
                raise ValueError("Berkas CSV harus berformat UTF-8.")
        sample = text[:2048]
        delim = ";" if sample.count(";") > sample.count(",") else ","
        reader = list(csv.reader(io.StringIO(text), delimiter=delim))
        if not reader:
            raise ValueError("Berkas CSV kosong.")
        header = [h.strip().lower() for h in reader[0]]
        nim_idx = next((i for i, h in enumerate(header) if "nim" in h), None)
        start_row = 1 if nim_idx is not None else 0
        col_idx = nim_idx if nim_idx is not None else 0
        for row in reader[start_row:]:
            if col_idx < len(row):
                tok = str(row[col_idx]).strip().upper()
                if tok and tok != "NIM":
                    nims.append(tok)
    seen = set()
    unique = []
    for x in nims:
        if x not in seen:
            seen.add(x)
            unique.append(x)
    if not unique:
        raise ValueError("Tidak ada NIM valid yang ditemukan pada berkas unggahan.")
    if len(unique) > 1000:
        raise ValueError("Maksimal 1000 NIM per unggahan.")
    return unique
