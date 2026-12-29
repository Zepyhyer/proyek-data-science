"""Kontrak Ridge untuk estimasi setelah empat semester. JSON tidak menjalankan kode."""
import json, math, os
from pathlib import Path


KEYS = ['ips_sem1','ips_sem2','ips_sem3','ips_sem4','ipk_sem4','sks_kumulatif_sem4']
LABELS = ['IPS semester '+str(i) for i in range(1,5)] + ['IPK semester 4','SKS kumulatif']

def load(ROOT,DEMO):
    file = ROOT/'model/topik2/demo.json' if DEMO else os.getenv('TI_MODEL_FINAL')
    if not file:
        return None
    m = json.loads(Path(file).read_text('utf-8'))
    if (m['features'] != KEYS or m['kind'] != ('demo' if DEMO else 'final')
        or m['unit']!='months' or not m['version'] or not math.isfinite(m['intercept'])
        or any(len(m[k])!=6 or not all(map(math.isfinite,m[k])) for k in ('coefficients','means'))
        or (not DEMO and m['version'].lower().startswith('demo'))):
        raise ValueError('Kontrak model enam variabel tidak cocok.')
    return m


def features(s):
    vals = [float(str(s.get(k,'')).replace(',','.')) for k in KEYS]
    if not all(0<=x<=4 for x in vals[:5]) or not (4<=vals[5]<=96 and vals[5].is_integer()):
        raise ValueError('Periksa IPS, IPK, dan total SKS semester 1–4.')
    if not min(vals[:4])-.05 <= vals[4] <= max(vals[:4])+.05:
        raise ValueError('IPK di luar rentang IPS semester 1–4.')
    return vals

def complete(s):
    try:
        v=features(s)
        hours=[s.get('sks_sem'+str(i)) for i in range(1,5)]
        return (s.get('mandiri_complete') is True and all(type(x)==int and 1<=x<=24 for x in hours)
                and sum(hours)==v[5])
    except (TypeError,ValueError):
        return False

def infer(s, *, scenario=False):
    from .config import MODEL6 as m
    result=dict(nim=s.get('nim'),angkatan=s.get('angkatan'),lama_studi_perkiraan_bulan=None,
        lama_studi_perkiraan_semester=None,lama_studi_perkiraan_teks=None,perkiraan_bulan_lulus=None,
        melewati_ambang=False,melewati_batas_berjalan=False,perlu_tindak_lanjut_pa=False,
        rentang_teks=None,rentang_bulan_bawah=None,rentang_bulan_atas=None,sisa_studi_bulan=None,
        status_kelayakan='Belum tersedia',factors=[],alasan=None,model_version=m['version'] if m else None)
    if not scenario and s.get('status_mahasiswa')!='aktif':
        return dict(result,alasan='Status mahasiswa tidak aktif.')
    if not scenario and not complete(s):
        return dict(result,alasan='Lengkapi data akademik semester 1–4.')
    if not m:
        return dict(result,alasan='Menunggu model kelulusan.')
    vals=features(s)
    parts=[(v-a)*b for v,a,b in zip(vals,m['means'],m['coefficients'])]
    months=round(m['intercept']+sum(parts))
    if not 24<=months<=240:
        return dict(result,alasan='Estimasi di luar batas model.')
    late=months>48
    y,mo=divmod(months,12)
    year,month=divmod(int(s['angkatan'])*12+7+months,12)
    return dict(result,lama_studi_perkiraan_bulan=months,lama_studi_perkiraan_semester=math.ceil(months/6),
        lama_studi_perkiraan_teks=f'{y} tahun'+(f' {mo} bulan' if mo else ''),
        perkiraan_bulan_lulus=f'{year}-{month+1:02}',sisa_studi_bulan=months-24,
        melewati_ambang=late,perlu_tindak_lanjut_pa=late,status_kelayakan='Tersedia',
        prediksi_ketepatan_waktu='Terlambat' if late else 'Tepat Waktu',
        factors=[dict(label=k,value=v,months=round(d,2)) for k,v,d in zip(LABELS,vals,parts)])
