"""Presentation labels, isolated what-if inference, and validated academic data management."""
from functools import lru_cache
import csv, io, math, json, re
from datetime import date
import pandas as pd
from model.akademik.model_runtime_revisi import load_bundle,prediksi_dari_berkas,hasil_ke_json_records,FEATURES,estimasi_fitur,bulan_bulat,teks_durasi

def display_status(s):
    st=s.get('status_mahasiswa')
    p=s.get('prediction') or {}
    if st=='lulus':return 'Lulus'
    if st=='do':return 'DO'
    if p.get('lama_studi_perkiraan_bulan') is None:return 'Belum Diprediksi'
    if p['lama_studi_perkiraan_bulan']>48:return 'Telat Lulus'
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
    q=req.query_params.get('q','').casefold().strip();year=req.query_params.get('year','');state=req.query_params.get('state','');status_filter=req.query_params.get('status','');student_status=req.query_params.get('student_status','').strip().lower();pa=req.query_params.get('pa',req.query_params.get('advisor',''))
    shown=[s for s in rows if (not q or q in (s['nim']+' '+s['nama_mahasiswa']).casefold()) and (not year or str(s['angkatan'])==year) and (not student_status or s['status_mahasiswa']==student_status) and (not status_filter or (legacy_status(s)==status_filter or display_status(s)==status_filter)) and (not pa or (pa=='missing' and not s['pembimbing_akademik']) or s['pembimbing_akademik']==pa)]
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
    from .khs import months
    page=req.url.path.rsplit('/',1)[-1]
    if page in ('risiko','prediksi','ringkasan-prediksi','unduh','hitung'):
        shown=[s for s in shown if s['status_mahasiswa']=='aktif']
    if page=='risiko':
        shown=[s for s in shown if months(s)>48]
        shown.sort(key=months,reverse=sort!='asc')
    elif pa and not sort:
        shown.sort(key=lambda s:(0 if months(s)>48 else 1 if months(s) else 2,-months(s),s['nim']))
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
    sks=_opt_int(fields.get('sks_kumulatif_sem4','') if 'sks_kumulatif_sem4' in fields else base.get('sks_kumulatif_sem4'), 'SKS kumulatif semester 4', 0, 91)
    mengulang=_opt_int(fields.get('jml_mk_mengulang','') if 'jml_mk_mengulang' in fields else base.get('jml_mk_mengulang'), 'Jumlah MK mengulang', 0, 33)

    if statuses==['cuti']*4 and (ipk_sem4 is not None or (sks or 0)>0 or (mengulang or 0)>0):
        raise ValueError('Jika seluruh semester 1–4 berstatus cuti, IPK harus kosong serta SKS dan MK mengulang 0.')
    active_ips=[v for st,v in zip(statuses, ips_vals) if st=='aktif' and v is not None]
    n_aktif=statuses.count('aktif')
    if n_aktif>0 and len(active_ips)==n_aktif and ipk_sem4 is not None:
        if not (min(active_ips)-0.01<=ipk_sem4<=max(active_ips)+0.01):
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
        if advisor and u['role']!='kajur':
            raise ValueError('Hanya Kajur dapat menetapkan PA.')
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
        'ipk_sem4':'ipk_sem4','ipk':'ipk_sem4','sks_kumulatif_sem4':'sks_kumulatif_sem4','sks_sem4':'sks_kumulatif_sem4','sks':'sks_kumulatif_sem4',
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
                if advisor and u['role']!='kajur':raise ValueError('Hanya Kajur dapat menetapkan PA.')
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
