"""Runtime regresi lama studi V7.2. Prototipe sintetis; bukan keputusan akademik nyata."""
from pathlib import Path
import hashlib
import json
import math
import re
import joblib
import numpy as np
import pandas as pd
import sklearn

FEATURES = ['ipk_sem4', 'sks_kumulatif_sem4', 'jml_mk_mengulang', 'n_cuti', 'jumlah_prestasi']
STATUS_SEM = [f'status_sem{i}' for i in range(1, 5)]
IPS_SEM = [f'ips_sem{i}' for i in range(1, 5)]
BATAS_BULAN, MIN_BULAN, MAX_BULAN = 48, 37, 84
ANGKATAN_PREDIKSI_MIN = 2023
MODEL_SCHEMA = 'lama_studi_v7_revisi_2'
NIM_PATTERN = r'E1E1[0-9]{5}'
KOLOM_PRESTASI = ['nim','jenis_prestasi','tingkat_prestasi','prestasi_diraih','semester_ke','terverifikasi']
DISCLAIMER = 'PROTOTIPE DATA SINTETIS, bukan prediksi akademik aktual.'

def kosong(v):
    return bool(pd.isna(v)) or (isinstance(v,str) and v.strip().lower() in ('','nan','none','null','<na>','nat'))

def angka(v):
    if kosong(v) or isinstance(v,(bool,np.bool_)):
        return np.nan
    try:
        f=float(v)
        return f if math.isfinite(f) else np.nan
    except (TypeError,ValueError,OverflowError):
        return np.nan

def valid_bool(v):
    if kosong(v): return None
    s=str(v).strip().lower()
    if s in ('ya','true','1'): return True
    if s in ('tidak','false','0'): return False
    return None

def normalisasi_kolom(df):
    df=df.copy()
    df.columns=[re.sub(r'\s+','_',str(c).strip().lower()) for c in df.columns]
    if df.columns.duplicated().any(): raise ValueError('Nama kolom ganda setelah normalisasi')
    if 'nim' in df:
        df['nim']=df['nim'].astype('string').str.strip().str.upper()
    return df

def validasi_daftar_nim(items,nama):
    ids=pd.Index(pd.Series(list(items),dtype='string').str.strip().str.upper().unique(),name='nim')
    if ids.isna().any() or not pd.Series(ids,dtype='string').str.fullmatch(NIM_PATTERN).fillna(False).all():
        raise ValueError(f'NIM tidak valid pada {nama}')
    return ids

def agregasi_prestasi(prestasi,nim_terdaftar,*,nim_tercakup=None,sumber_lengkap=False,require_id=False):
    """Agregat prestasi terverifikasi s.d. semester 4.
    Cakupan eksplisit wajib untuk membedakan 0 (sumber lengkap tanpa prestasi) dari NaN (belum diketahui).
    Dataset V7: sumber_lengkap=True karena dua sheet simulasi dinyatakan mencakup dataset.
    Topik 3: kirim nim_tercakup yang sudah dikonfirmasi dan require_id=True (jenis_catatan prestasi/kegiatan).
    """
    if prestasi is None:
        raise ValueError('Sumber prestasi belum tersedia; jangan anggap jumlah prestasi 0')
    if not isinstance(sumber_lengkap,(bool,np.bool_)): raise ValueError('sumber_lengkap harus boolean')
    ids=validasi_daftar_nim(nim_terdaftar,'mahasiswa')
    if sumber_lengkap and nim_tercakup is not None: raise ValueError('Pilih salah satu deklarasi cakupan, bukan keduanya')
    if sumber_lengkap: covered=ids
    elif nim_tercakup is not None:
        covered=validasi_daftar_nim(nim_tercakup,'cakupan Topik 3')
        if not covered.isin(ids).all(): raise ValueError('NIM cakupan tidak terdaftar')
    else: covered=pd.Index([],dtype='string',name='nim')
    p=normalisasi_kolom(prestasi)
    missing=set(KOLOM_PRESTASI)-set(p.columns)
    if require_id: missing|={'id_prestasi','jenis_catatan'}-set(p.columns)
    if missing: raise ValueError(f'Kolom prestasi kurang: {sorted(missing)}')
    if p.nim.isna().any() or not p.nim.isin(ids).all(): raise ValueError('NIM prestasi tidak terdaftar')
    p['semester_ke']=pd.to_numeric(p['semester_ke'],errors='coerce')
    if p.semester_ke.isna().any() or not np.isfinite(p.semester_ke.to_numpy(float)).all() or p.semester_ke.lt(1).any() or p.semester_ke.mod(1).ne(0).any():
        raise ValueError('Semester prestasi harus bilangan bulat positif')
    p['terverifikasi']=p.terverifikasi.map(valid_bool)
    if p.terverifikasi.isna().any(): raise ValueError('Status verifikasi prestasi tidak dikenal')
    if 'jenis_catatan' in p:
        p['jenis_catatan']=p.jenis_catatan.astype('string').str.strip().str.lower()
        if not p.jenis_catatan.isin(['prestasi','kegiatan']).all():
            raise ValueError('jenis_catatan harus prestasi atau kegiatan; map dari Topik 3 secara eksplisit')
        is_prestasi=p.jenis_catatan.eq('prestasi')
    else: is_prestasi=pd.Series(True,index=p.index) # skema sheet prestasi sintetis V7 saja
    if 'id_prestasi' in p:
        p['id_prestasi']=p.id_prestasi.astype('string').str.strip()
        if p.id_prestasi.isna().any() or p.id_prestasi.eq('').any():
            raise ValueError('ID prestasi kosong/ganda ambigu; lengkapi ID dari sumber')
        key=['nim','id_prestasi']
        detail=[c for c in KOLOM_PRESTASI[1:]+['jenis_catatan'] if c in p]
        konflik=p.groupby(key,dropna=False)[detail].nunique(dropna=False)
        if konflik.gt(1).any().any(): raise ValueError('Konflik detail untuk ID prestasi sama')
    else: key=KOLOM_PRESTASI # sumber V7 belum punya id kejadian
    mask=p.terverifikasi.eq(True)&p.semester_ke.le(4)&is_prestasi
    q=p.loc[mask].copy()
    n_ganda=int(q.duplicated(key).sum())
    q=q.drop_duplicates(key)
    counts=q.groupby('nim').size().reindex(ids,fill_value=0).astype('Int64')
    counts=counts.where(counts.index.isin(covered))
    audit={'baris_sumber':int(len(p)), 'baris_terverifikasi_sem4_sebelum_deduplikasi':int(mask.sum()),
           'duplikat_dihitung_satu_kali':n_ganda,'baris_dihitung':int(len(q)),
           'semester_di_atas_4':int(p.semester_ke.gt(4).sum()),'kegiatan_tidak_dihitung':int((~is_prestasi).sum()),
           'nim_tercakup':int(len(covered)),'nim_belum_tercakup':int(len(ids)-len(covered)),
           'mahasiswa_dengan_catatan':int(counts.gt(0).sum())}
    return counts.rename('jumlah_prestasi'),audit

def siapkan_fitur(data):
    """Validasi model semester 4. IPS opsional hanya untuk audit konsistensi, bukan fitur."""
    d=normalisasi_kolom(data)
    required=set(STATUS_SEM+['ipk_sem4','sks_kumulatif_sem4','jml_mk_mengulang','jumlah_prestasi'])
    missing=required-set(d.columns)
    if missing: raise ValueError(f'Kolom untuk inferensi kurang: {sorted(missing)}')
    if 'prestasi_tercakup' not in d: d['prestasi_tercakup']=False
    invalid=[]; complete=[]
    numeric=['ipk_sem4','sks_kumulatif_sem4','jml_mk_mengulang','jumlah_prestasi']
    present_ips=[c for c in IPS_SEM if c in d]
    for _,r in d.iterrows():
        errors=[]; pending=[]
        statuses=[None if kosong(r[c]) else str(r[c]).strip().lower() for c in STATUS_SEM]
        if any(s is not None and s not in ('aktif','cuti') for s in statuses): errors.append('status semester bukan aktif/cuti')
        if any(s is None for s in statuses): pending.append('status empat semester belum lengkap')
        nums={c:angka(r[c]) for c in numeric}
        for c,f in nums.items():
            if np.isnan(f):
                if kosong(r[c]): pending.append(c+' belum tersedia')
                else: errors.append(c+' bukan angka hingga')
        for c,lo,hi in [('ipk_sem4',0,4),('sks_kumulatif_sem4',0,91),('jml_mk_mengulang',0,33),('jumlah_prestasi',0,float('inf'))]:
            f=nums[c]
            if np.isfinite(f):
                if not lo<=f<=hi: errors.append(c+' di luar rentang validasi prototipe')
                if c!='ipk_sem4' and f%1!=0: errors.append(c+' harus bilangan bulat')
        if valid_bool(r['prestasi_tercakup']) is not True: pending.append('cakupan sumber prestasi belum terkonfirmasi')
        if statuses==['cuti']*4:
            if not np.isnan(nums['ipk_sem4']) or nums['sks_kumulatif_sem4']>0 or nums['jml_mk_mengulang']>0:
                errors.append('empat semester cuti bertentangan dengan IPK/SKS/MK mengulang yang tercatat')
            pending.append('tidak ada semester aktif untuk model IPK semester 4')
        # Jika sumber IPS tersedia, gunakan hanya sebagai validasi silang.
        ips_aktif=[]
        for i,s in enumerate(statuses):
            c=IPS_SEM[i]
            if c not in present_ips or kosong(r[c]): continue
            v=angka(r[c])
            if not np.isfinite(v) or not 0<=v<=4: errors.append(c+' tidak valid')
            if s=='cuti' or s is None: errors.append(c+' terisi saat semester cuti/belum tersedia')
            if s=='aktif' and np.isfinite(v) and 0<=v<=4: ips_aktif.append(v)
        if statuses.count('aktif') and len(ips_aktif)==statuses.count('aktif') and np.isfinite(nums['ipk_sem4']):
            if not min(ips_aktif)-0.01<=nums['ipk_sem4']<=max(ips_aktif)+0.01:
                errors.append('IPK semester 4 di luar rentang IPS aktif (periksa bobot/nilai resmi)')
        if 'semester_ipk_terakhir' in d and 'ipk_terakhir_tersedia' in d:
            if angka(r['semester_ipk_terakhir'])==4 and np.isfinite(angka(r['ipk_terakhir_tersedia'])) and np.isfinite(nums['ipk_sem4']):
                if abs(angka(r['ipk_terakhir_tersedia'])-nums['ipk_sem4'])>0.01: errors.append('IPK terakhir semester 4 berbeda dari ipk_sem4')
        invalid.append('; '.join(dict.fromkeys(errors)))
        complete.append('; '.join(dict.fromkeys(pending)))
    for c in STATUS_SEM: d[c]=d[c].astype('string').str.strip().str.lower()
    for c in numeric: d[c]=d[c].map(angka)
    d['n_cuti']=d[STATUS_SEM].eq('cuti').sum(axis=1).astype(int)
    d['alasan_data_akademik']=invalid
    d['alasan_data_belum_lengkap']=complete
    d['lengkap_sem4']=d.alasan_data_akademik.eq('')&d.alasan_data_belum_lengkap.eq('')
    return d

def bulan_bulat(pred,batas=(MIN_BULAN,MAX_BULAN)):
    return np.floor(np.clip(np.asarray(pred,dtype=float),batas[0],batas[1])+0.5).astype(int)

def klasifikasi_bulan(bulan,ambang=BATAS_BULAN):
    return np.where(np.asarray(bulan)<=ambang,'Tepat waktu','Terlambat')

def teks_durasi(bulan):
    y,m=divmod(int(bulan),12)
    return ' '.join(([f'{y} tahun'] if y else [])+([f'{m} bulan'] if m else [])) or '0 bulan'

def tanggal_valid(v):
    if kosong(v) or isinstance(v,(int,float,np.number,bool)): raise ValueError('Tanggal wajib berupa tanggal/ISO YYYY-MM-DD')
    if isinstance(v,str) and not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}',v.strip()):
        raise ValueError('Tanggal wajib menggunakan ISO YYYY-MM-DD lengkap')
    try: t=pd.Timestamp(v)
    except (ValueError,TypeError,OverflowError) as e: raise ValueError('Tanggal tidak valid') from e
    if pd.isna(t): raise ValueError('Tanggal tidak valid')
    if t.tzinfo is not None: t=t.tz_localize(None)
    return t.normalize()

def masa_studi(asof,cohort,tanggal_masuk=None):
    diberikan=not kosong(tanggal_masuk)
    if diberikan:
        mulai=tanggal_valid(tanggal_masuk)
        if mulai.year!=cohort: raise ValueError('Tahun tanggal masuk tidak sesuai angkatan')
    else: mulai=pd.Timestamp(f'{cohort}-08-01')
    if asof<mulai: raise ValueError('Tanggal data sebelum masuk kuliah')
    elapsed=(asof.year-mulai.year)*12+asof.month-mulai.month
    if diberikan and asof<mulai+pd.DateOffset(months=elapsed): elapsed-=1
    batas=mulai+pd.DateOffset(months=BATAS_BULAN)
    lewat=(asof>batas) if diberikan else (elapsed>BATAS_BULAN)
    sumber='Tanggal masuk yang diberikan' if diberikan else 'Asumsi Agustus angkatan (presisi bulan)'
    return mulai,int(elapsed),bool(lewat),sumber

def load_bundle(path,manifest=None):
    """Manifest dan SHA256 wajib; muat hanya joblib tepercaya dari paket model ini."""
    p=Path(path); mf=Path(manifest) if manifest else p.with_name('manifest_model_revisi.json')
    if not mf.is_file(): raise ValueError('Manifest model wajib tersedia')
    m=json.loads(mf.read_text(encoding='utf-8'))
    if m.get('schema')!=MODEL_SCHEMA or m.get('fitur')!=FEATURES: raise ValueError('Manifest/skema runtime berbeda')
    if hashlib.sha256(p.read_bytes()).hexdigest()!=m.get('sha256'): raise ValueError('Integritas model gagal diverifikasi')
    if m.get('versi_sklearn')!=sklearn.__version__: raise ValueError(f"Versi sklearn tidak cocok: gunakan {m.get('versi_sklearn')}")
    b=joblib.load(p)
    if b.get('schema')!=MODEL_SCHEMA or b.get('fitur')!=FEATURES or b.get('batas_tepat_waktu_bulan')!=BATAS_BULAN:
        raise ValueError('Skema model tidak kompatibel')
    if list(b['model'].feature_names_in_)!=FEATURES or b['metadata']['domain_sks_per_cuti']!=m['domain_sks_per_cuti']:
        raise ValueError('Kontrak fitur/domain model tidak konsisten')
    return b

def estimasi_fitur(bundle,frame):
    X=frame[bundle['fitur']].apply(pd.to_numeric,errors='coerce')
    if not np.isfinite(X.to_numpy(dtype=float)).all(): raise ValueError('Fitur wajib kosong atau tidak valid')
    return np.clip(bundle['model'].predict(X),*bundle['batas_bulan'])

def _alasan_domain(b,r):
    meta=b['metadata']; support=meta['domain_sks_per_cuti']
    k=str(int(r.n_cuti))
    if k not in support:
        return 'Jumlah semester cuti tidak tercakup pada data historis; perlu penilaian ulang'
    if r.sks_kumulatif_sem4>support[k]['maks_sks']:
        return 'SKS melampaui rentang latih untuk jumlah cuti ini; verifikasi SKS atau latih ulang'
    if r.jumlah_prestasi>meta['sensitivitas_prestasi']['maks_jumlah_prestasi_teramati']:
        return 'Jumlah prestasi di luar rentang data latih; perlu validasi atau pelatihan ulang'
    return None

def prediksi_dari_berkas(path_model,data_baru,*,tanggal_data,manifest=None):
    """Inferensi batch. tanggal_data wajib eksplisit agar snapshot tidak digunakan diam-diam.
    Peringatan tenggat berjalan dihitung terpisah, tidak bergantung pada kelayakan regresi.
    """
    b=load_bundle(path_model,manifest)
    d=siapkan_fitur(data_baru).reset_index(drop=True)
    if d.empty: raise ValueError('Batch mahasiswa kosong')
    if 'nim' not in d or 'status_mahasiswa' not in d: raise ValueError('NIM dan status mahasiswa wajib tersedia')
    if 'angkatan' not in d: d['angkatan']=pd.NA
    asof=tanggal_valid(tanggal_data)
    dups=d.nim.duplicated(keep=False)&d.nim.notna()
    rows=[]
    for i,r in d.iterrows():
        result={'nim':None if kosong(r.nim) else str(r.nim),'angkatan':None,
                'status_kelayakan':'Belum layak diprediksi','alasan':None,
                'lama_studi_perkiraan_bulan':None,'lama_studi_perkiraan_semester':None,
                'lama_studi_perkiraan_teks':None,'rentang_bulan_bawah':None,'rentang_bulan_atas':None,'rentang_teks':None,
                'perkiraan_bulan_lulus':None,'sisa_studi_bulan':None,
                'prediksi_ketepatan_waktu':None,'melewati_ambang':None,
                'masa_studi_berjalan_bulan':None,'sumber_tanggal_masuk':None,'status_tenggat_berjalan':None,
                'melewati_batas_berjalan':None,'perlu_tindak_lanjut_pa':None,'alasan_tindak_lanjut_pa':None,
                'peringatan_domain':None,'catatan_data':DISCLAIMER}
        if kosong(r.nim) or not re.fullmatch(NIM_PATTERN,str(r.nim)):
            result.update(status_kelayakan='Data tidak valid',alasan='Format NIM tidak sesuai pola proyek')
            rows.append(result);continue
        if bool(dups.iloc[i]):
            result.update(status_kelayakan='Data tidak valid',alasan='NIM ganda dalam batch; cocokkan identitas dahulu')
            rows.append(result);continue
        cohort=2000+int(str(r.nim)[4:6])
        result['angkatan']=cohort
        if not kosong(r.angkatan):
            v=angka(r.angkatan)
            if not np.isfinite(v) or v%1 or int(v)!=cohort:
                result.update(status_kelayakan='Data tidak valid',alasan='Angkatan input tidak sesuai NIM')
                rows.append(result);continue
        if not 2018<=cohort<=asof.year:
            result.update(status_kelayakan='Data tidak valid',alasan='Angkatan di luar periode data')
            rows.append(result);continue
        status=None if kosong(r.status_mahasiswa) else str(r.status_mahasiswa).strip().lower()
        if status not in ('aktif','lulus','do'):
            result.update(status_kelayakan='Data tidak valid',alasan='Status mahasiswa tidak valid')
            rows.append(result);continue
        if status!='aktif':
            result['alasan']='Bukan mahasiswa aktif'
            rows.append(result);continue
        try: mulai,elapsed,lewat,sumber=masa_studi(asof,cohort,r.get('tanggal_masuk'))
        except ValueError as e:
            result.update(status_kelayakan='Data tidak valid',alasan=str(e))
            rows.append(result);continue
        result.update(masa_studi_berjalan_bulan=elapsed,sumber_tanggal_masuk=sumber,melewati_batas_berjalan=lewat,
                      status_tenggat_berjalan=('Melewati 48 bulan (tanggal masuk diberikan)' if sumber.startswith('Tanggal') else 'Indikasi melewati 48 bulan (asumsi angkatan)') if lewat else 'Belum melewati 48 bulan berdasarkan acuan waktu')
        if lewat:
            result.update(perlu_tindak_lanjut_pa=True,alasan_tindak_lanjut_pa=result['status_tenggat_berjalan'])
        # Gate kalender independen dari data akademik: kolom semester 1-4 wajib merupakan semester yang sudah selesai.
        selesai=min(4,max(0,elapsed//6))
        prematur=any(not kosong(r[c]) for c in STATUS_SEM[selesai:]) or any(c in d and not kosong(r[c]) for c in IPS_SEM[selesai:])
        if selesai<4 and not kosong(r.ipk_sem4):prematur=True
        if prematur:
            result.update(status_kelayakan='Data tidak valid',alasan='Status/IPS/IPK semester terisi sebelum periode semester selesai')
        elif r.alasan_data_akademik:
            result.update(status_kelayakan='Data tidak valid',alasan=r.alasan_data_akademik)
        elif cohort<ANGKATAN_PREDIKSI_MIN:
            result['alasan']='Kohort historis; tidak diberi prediksi operasional baru'
        elif elapsed<24 or not bool(r.lengkap_sem4):
            result['alasan']='Belum memiliki data semester 4 lengkap'+('; '+r.alasan_data_belum_lengkap if r.alasan_data_belum_lengkap else '')
        elif _alasan_domain(b,r):
            result['alasan']=_alasan_domain(b,r)
        else:
            rentang=b['metadata']['rentang_fitur_latih']
            di_luar=[c for c in FEATURES if not rentang[c]['min']<=float(r[c])<=rentang[c]['max']]
            if di_luar:
                result['peringatan_domain']='Fitur di luar rentang historis simulasi: '+', '.join(di_luar)+'; estimasi bersifat ekstrapolasi'
            raw=float(estimasi_fitur(b,pd.DataFrame([r]))[0])
            point=int(bulan_bulat([raw],b['batas_bulan'])[0])
            terlambat=point>b['batas_tepat_waktu_bulan']
            perkiraan=mulai+pd.DateOffset(months=point)
            sudah_terlampaui=asof>=perkiraan if sumber.startswith('Tanggal') else elapsed>=point
            if lewat or sudah_terlampaui:
                result['alasan']='Durasi perkiraan sudah terlampaui atau tenggat berjalan terlampaui; perlu penilaian ulang dengan data terbaru'
                if not lewat:
                    result.update(perlu_tindak_lanjut_pa=True,alasan_tindak_lanjut_pa='Perkiraan waktu sebelumnya telah tercapai; perlu penilaian ulang')
            else:
                lo=int(max(b['batas_bulan'][0],math.floor(raw+min(0,b['residual_q10']))))
                hi=int(min(b['batas_bulan'][1],math.ceil(raw+max(0,b['residual_q90']))))
                lo,hi=min(lo,point),max(hi,point)
                result.update(status_kelayakan='Layak diprediksi',alasan=None,
                              lama_studi_perkiraan_bulan=point,lama_studi_perkiraan_semester=math.ceil(point/6),
                              lama_studi_perkiraan_teks=teks_durasi(point),rentang_bulan_bawah=lo,rentang_bulan_atas=hi,
                              rentang_teks=f'{teks_durasi(lo)} – {teks_durasi(hi)}',
                              perkiraan_bulan_lulus=str(perkiraan.to_period('M')),sisa_studi_bulan=point-elapsed,
                              prediksi_ketepatan_waktu=str(klasifikasi_bulan([point])[0]),melewati_ambang=terlambat,
                              perlu_tindak_lanjut_pa=terlambat,alasan_tindak_lanjut_pa='Estimasi melewati ambang 48 bulan' if terlambat else None)
        rows.append(result)
    out=pd.DataFrame(rows)
    if not out.empty:
        for c in ['angkatan','lama_studi_perkiraan_bulan','lama_studi_perkiraan_semester','rentang_bulan_bawah','rentang_bulan_atas','sisa_studi_bulan','masa_studi_berjalan_bulan']:
            out[c]=out[c].astype('Int64')
    return out

def hasil_ke_json_records(hasil):
    """Kontrak API: NA/NaN menjadi JSON null, boolean tetap boolean, bukan string."""
    return json.loads(hasil.to_json(orient='records',date_format='iso',force_ascii=False))
