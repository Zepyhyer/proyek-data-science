"""Persistence and model integration for the private V7.2 simulation portal."""
from pathlib import Path
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo
from contextlib import contextmanager
import os,json,hashlib,secrets,calendar
import pandas as pd
from .config import (ROOT, DB, MODEL, MANIFEST, LEGACY_ACCOUNTS, DOSEN_ACCOUNTS, EXTRA_STUDENT_ACCOUNTS, SNAPSHOT, TZ, MODEL_VERSION)
from .dataset_loader import academic_excel
from .storage import connection
from .config import DEMO, MODE, MODEL6
from .model6 import infer
from .advisor_names import canonical_advisor_name
from model.akademik.model_runtime_revisi import (
    normalisasi_kolom, agregasi_prestasi
)
def now():
    return datetime.now(TZ)
def stamp():
    return now().isoformat(timespec='seconds')
def add_months(d,n):
    y,m=divmod(d.year*12+d.month-1+n,12)
    return d.replace(year=y,month=m+1,day=min(d.day,calendar.monthrange(y,m+1)[1]))
@contextmanager
def connect():
    with connection(DB) as c: yield c
def hash_password(p,salt=None):
    salt=salt or secrets.token_hex(16)
    return salt+'$'+hashlib.pbkdf2_hmac('sha256',p.encode(),bytes.fromhex(salt),310000).hex()
def verify_password(p,h):
    try:return secrets.compare_digest(hash_password(p,h.split('$')[0]),h)
    except (ValueError,AttributeError):return False
def cleanframe(df):
    return json.loads(df.to_json(orient='records',force_ascii=False,date_format='iso'))
def create_account(c,role,ref,login=None,password=None):
    if role=='mahasiswa':
        if not c.execute('SELECT 1 FROM students WHERE nim=?',(ref,)).fetchone():raise ValueError('NIM tidak terdaftar.')
        login=ref
    elif role=='dosen':
        if not c.execute('SELECT 1 FROM advisor_catalog WHERE name=?',(ref,)).fetchone():raise ValueError('PA tidak ditemukan.')
    elif role=='kajur':ref='Ketua Jurusan'
    elif role=='admin':ref='Administrator'
    else:raise ValueError('Peran tidak sah.')
    if not login or not 3<=len(login)<=80:raise ValueError('ID akun harus 3–80 karakter.')
    if c.execute('SELECT 1 FROM users WHERE role=? AND (lower(login)=lower(?) OR ref=?)',(role,login,ref)).fetchone():raise ValueError('Akun sudah terdaftar.')
    if c.execute('SELECT 1 FROM login_aliases WHERE role=? AND lower(alias)=lower(?)',(role,login)).fetchone():raise ValueError('ID akun bentrok dengan alias yang terdaftar.')
    password=password or secrets.token_urlsafe(15)
    c.execute('INSERT INTO users(role,login,ref,password,local_initial) VALUES(?,?,?,?,1)',(role,login,ref,hash_password(password)))
    return login,password
from functools import lru_cache
@lru_cache(maxsize=1)
def source_ta_stages():
    p=ROOT/'data/tugas_akhir/data.json'
    if not p.exists():return {}
    return {m['nim']:m.get('tahap','') for m in json.loads(p.read_text(encoding="utf-8"))['monitor']}
def student_rows(c,where='',params=(),operational=True):
    result=[]
    grades={r['nim']:dict(r) for r in c.execute('SELECT * FROM topik1_kelulusan')} if operational else {}
    stages=source_ta_stages() if operational and DEMO else {}
    for r in c.execute('SELECT students.*, (SELECT source FROM pa_state WHERE pa_state.nim=students.nim) AS pa_source FROM students '+where+' ORDER BY cohort DESC,nim',params):
        x=json.loads(r['data']);x.update(nim=r['nim'],angkatan=r['cohort'],pembimbing_akademik=r['advisor'],pa_source=r['pa_source'] or ('SK' if r['advisor'] else 'Belum terdata'),pa_original=x.get('pembimbing_akademik'),prediction=json.loads(r['prediction']) if r['prediction'] else {},prestasi_sumber=r['achievement_source'],prestasi_tercakup=bool(r['covered']),jumlah_prestasi=r['achievement_count'],reminder_anchor=r['reminder_anchor'])
        raw=x['status_mahasiswa'];stage=stages.get(x['nim'])
        # The TA snapshot is the operational status source for its students; model labels stay raw.
        # Do not reinterpret DO or overwrite an original outcome label used by research.
        effective=raw;origin='Dataset akademik'
        if operational and raw!='do':
            if x['nim'] in grades:effective='lulus';origin=grades[x['nim']]['oleh']
            elif stage=='Wisuda':effective='lulus';origin='Status Wisuda pada sumber TA'
            elif stage:effective='aktif';origin='Tahap aktif pada sumber TA'
        if operational:
            x['status_mahasiswa_sumber']=raw;x['status_mahasiswa']=effective;x['status_kelulusan_simulasi']=origin
            if x.get('mandiri_complete') is False and effective=='aktif':
                x['prediction']={**x['prediction'],'lama_studi_perkiraan_bulan':None,'lama_studi_perkiraan_semester':None,'lama_studi_perkiraan_teks':None,'rentang_bulan_bawah':None,'rentang_bulan_atas':None,'rentang_teks':None,'perkiraan_bulan_lulus':None,'sisa_studi_bulan':None,'prediksi_ketepatan_waktu':None,'melewati_ambang':False,'melewati_batas_berjalan':False,'perlu_tindak_lanjut_pa':False,'alasan':'Lengkapi IPS dan SKS semester 1–4 serta IPK kumulatif terlebih dahulu.'}
            elif effective=='lulus':
                x['prediction']={**x['prediction'],'perlu_tindak_lanjut_pa':False,'melewati_batas_berjalan':False,'melewati_ambang':False,'lama_studi_perkiraan_bulan':None,'alasan':'Status lulus dalam data operasional simulasi.'}
            elif raw=='lulus' and effective=='aktif':
                # Historical outcome cannot be reused as a model prediction for an active person.
                elapsed=(now().year-x['angkatan'])*12+now().month-8
                risk=False
                x['prediction']={**x['prediction'],'lama_studi_perkiraan_bulan':None,'rentang_bulan_bawah':None,'rentang_bulan_atas':None,'perkiraan_bulan_lulus':None,'melewati_batas_berjalan':risk,'melewati_ambang':False,'perlu_tindak_lanjut_pa':risk,'alasan_tindak_lanjut_pa':'Masa studi berjalan telah mencapai 48 bulan.' if risk else None,'alasan':'Status operasional TA aktif; estimasi model historis tidak tersedia.'}
        result.append(x)
    return result
def lock_student(c,nim):
    # Write lock for SQLite; row lock on PostgreSQL. All workflow mutations for a NIM serialize.
    c.execute('UPDATE students SET nim=nim WHERE nim=?',(nim,))
def recalculate(c,nims=None):
    rows=student_rows(c,operational=False)
    if nims is not None:
        wanted=set(nims);rows=[s for s in rows if s['nim'] in wanted]
    if not rows:return []
    ids=[s['nim'] for s in rows]
    all_records=[dict(r) for r in c.execute('SELECT * FROM achievements')]
    sources={s['nim']:s['prestasi_sumber'] for s in rows}
    records=[]
    for p in all_records:
        if p['nim'] not in sources:continue
        source=sources[p['nim']]
        if (source=='topik3' and p['source']!='topik3') or (source=='simulasi' and p['source']=='topik3') or source=='belum diketahui':continue
        records.append(dict(nim=p['nim'],id_prestasi=p['event_id'],jenis_catatan=p['kind'],jenis_prestasi=p['category'],tingkat_prestasi=p['level'],prestasi_diraih=p['result'],semester_ke=p['semester'],terverifikasi=bool(p['verified'])))
    cols=['nim','id_prestasi','jenis_catatan','jenis_prestasi','tingkat_prestasi','prestasi_diraih','semester_ke','terverifikasi']
    counts,_=agregasi_prestasi(pd.DataFrame(records,columns=cols),ids,nim_tercakup=[s['nim'] for s in rows if s['prestasi_tercakup']],require_id=True)
    for s in rows:s['jumlah_prestasi']=None if pd.isna(counts[s['nim']]) else int(counts[s['nim']])
    result=[infer(s) for s in rows]
    for s,p in zip(rows,result):
        c.execute('UPDATE students SET prediction=?,achievement_count=? WHERE nim=?',(json.dumps(p,ensure_ascii=False),s['jumlah_prestasi'],s['nim']))
    return result
def reminders(c,rows,today=None):
    today=today or now().date()
    done={r["nim"]:dict(r) for r in c.execute("SELECT nim,MAX(completed_date) AS last_done,COUNT(*) AS count FROM mentoring WHERE state='Selesai' GROUP BY nim")}
    upcoming={r["nim"] for r in c.execute("SELECT nim FROM mentoring WHERE state IN ('Menunggu PA','Disetujui') AND start_at>=?",(today.isoformat(),))}
    out={}
    for s in rows:
        nim=s['nim'];active=s['status_mahasiswa'].lower()=='aktif'
        n=int(done.get(nim,{}).get('count',0));last=done.get(nim,{}).get('last_done');anchor=last or s['reminder_anchor']
        deadline=add_months(date.fromisoformat(anchor),4) if active and anchor else None
        overdue=bool(deadline and today>=deadline)
        if not active: label='Tidak aktif'
        elif not s['pembimbing_akademik']:label='Menunggu penetapan PA oleh Kajur'
        elif overdue:label='Bimbingan jatuh tempo'
        elif not n:label='Belum Bimbingan' if nim not in upcoming else 'Jadwal Bimbingan Diajukan'
        elif deadline:label='Belum jatuh tempo'
        else:label='Belum ada riwayat — jadwalkan bimbingan pertama'
        out[nim]=dict(anchor=anchor,deadline=deadline.isoformat() if deadline else None,overdue=overdue,label=label,completed=n,has_upcoming=nim in upcoming)
    return out
def sync_confirmation(c,nim):
    """Exactly one request per group of four unique completed appointments."""
    sessions=[r['id'] for r in c.execute("SELECT id FROM mentoring WHERE nim=? AND state='Selesai' ORDER BY completed_at,start_at,id",(nim,))]
    s=c.execute('SELECT advisor FROM students WHERE nim=?',(nim,)).fetchone()
    for cycle in range(1,len(sessions)//4+1):
        ids=sessions[(cycle-1)*4:cycle*4]
        c.execute("INSERT INTO confirmations(id,nim,cycle,session_ids,advisor,state,created) VALUES(?,?,?,?,?,'Menunggu Kajur',?) ON CONFLICT(nim,cycle) DO NOTHING",(secrets.token_hex(12),nim,cycle,json.dumps(ids),s['advisor'],stamp()))
def init():

    with connect() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS topik1_kelulusan(nim TEXT PRIMARY KEY,status_lulus TEXT NOT NULL,oleh TEXT NOT NULL,updated_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS students(nim TEXT PRIMARY KEY,advisor TEXT,cohort INTEGER,data TEXT NOT NULL,prediction TEXT,achievement_source TEXT NOT NULL,covered INTEGER NOT NULL,achievement_count INTEGER,reminder_anchor TEXT);
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,role TEXT NOT NULL,login TEXT NOT NULL,ref TEXT NOT NULL,password TEXT NOT NULL,local_initial INTEGER NOT NULL DEFAULT 1,auth_version INTEGER NOT NULL DEFAULT 0,UNIQUE(role,login),UNIQUE(role,ref));
        CREATE TABLE IF NOT EXISTS login_aliases(role TEXT NOT NULL,alias TEXT NOT NULL,user_id INTEGER NOT NULL REFERENCES users(id),PRIMARY KEY(role,alias));
        CREATE UNIQUE INDEX IF NOT EXISTS idx_login_alias_case ON login_aliases(role,lower(alias));
        CREATE TABLE IF NOT EXISTS profiles(nim TEXT PRIMARY KEY REFERENCES students(nim),phone TEXT,email TEXT,bio TEXT,photo BLOB,photo_type TEXT,document BLOB);
        CREATE TABLE IF NOT EXISTS user_photos(uid INTEGER PRIMARY KEY REFERENCES users(id),photo BLOB NOT NULL,photo_type TEXT NOT NULL,updated_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS mentoring(id TEXT PRIMARY KEY,nim TEXT NOT NULL REFERENCES students(nim),advisor TEXT NOT NULL,start_at TEXT NOT NULL,end_at TEXT NOT NULL,topic TEXT NOT NULL,state TEXT NOT NULL,request_at TEXT NOT NULL,response TEXT,completed_at TEXT,completed_date TEXT);
        CREATE TABLE IF NOT EXISTS mentoring_demo(id TEXT PRIMARY KEY REFERENCES mentoring(id));
        CREATE TABLE IF NOT EXISTS mentoring_messages(id TEXT PRIMARY KEY,mentoring_id TEXT NOT NULL REFERENCES mentoring(id),sender_role TEXT NOT NULL,sender_login TEXT NOT NULL,sender_name TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_mentoring_msg ON mentoring_messages(mentoring_id,created);
        CREATE TABLE IF NOT EXISTS confirmations(id TEXT PRIMARY KEY,nim TEXT NOT NULL REFERENCES students(nim),cycle INTEGER NOT NULL,session_ids TEXT NOT NULL,advisor TEXT,state TEXT NOT NULL,created TEXT NOT NULL,decided TEXT,decision_by TEXT,note TEXT,UNIQUE(nim,cycle));
        CREATE TABLE IF NOT EXISTS achievements(id TEXT PRIMARY KEY,nim TEXT NOT NULL REFERENCES students(nim),event_id TEXT NOT NULL,kind TEXT NOT NULL,category TEXT NOT NULL,level TEXT NOT NULL,result TEXT NOT NULL,semester INTEGER NOT NULL,verified INTEGER NOT NULL,state TEXT NOT NULL,source TEXT NOT NULL,title TEXT,evidence TEXT,created TEXT NOT NULL,review_note TEXT,UNIQUE(nim,event_id,source));
        CREATE TABLE IF NOT EXISTS achievement_details(id TEXT PRIMARY KEY REFERENCES achievements(id),title TEXT,period TEXT,evidence TEXT,state TEXT,review_note TEXT);
        CREATE TABLE IF NOT EXISTS achievement_seed_metadata(id TEXT PRIMARY KEY REFERENCES achievements(id),title TEXT NOT NULL,year INTEGER NOT NULL,source_note TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS app_migrations(name TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY,nim TEXT NOT NULL REFERENCES students(nim),advisor TEXT NOT NULL,body TEXT NOT NULL,shared INTEGER NOT NULL,created TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS advisor_catalog(name TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS pa_state(nim TEXT PRIMARY KEY REFERENCES students(nim),source TEXT NOT NULL,updated_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS pa_requests(id TEXT PRIMARY KEY,nim TEXT NOT NULL REFERENCES students(nim),advisor TEXT NOT NULL REFERENCES advisor_catalog(name),initiator TEXT NOT NULL,creator TEXT NOT NULL,state TEXT NOT NULL,reason TEXT NOT NULL,created TEXT NOT NULL,decided TEXT,decision_by TEXT,decision_note TEXT);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_pa_one_pending ON pa_requests(nim) WHERE state='Menunggu';
        CREATE INDEX IF NOT EXISTS idx_pa_advisor ON pa_requests(advisor,state);
        CREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY,actor TEXT NOT NULL,role TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,before_value TEXT,after_value TEXT,reason TEXT,created TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS alert_tracking(alert_key TEXT PRIMARY KEY,nim TEXT NOT NULL REFERENCES students(nim),state TEXT NOT NULL,updated_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS notification_reads(uid INTEGER NOT NULL REFERENCES users(id),alert_key TEXT NOT NULL,read_at TEXT NOT NULL,PRIMARY KEY(uid,alert_key));
        CREATE TABLE IF NOT EXISTS note_schedule(id TEXT PRIMARY KEY REFERENCES notes(id),scheduled TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created);
        CREATE INDEX IF NOT EXISTS idx_v72_advisor ON students(advisor);
        CREATE INDEX IF NOT EXISTS idx_v72_mentoring ON mentoring(nim,state);
        CREATE INDEX IF NOT EXISTS idx_v72_achievements ON achievements(nim);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_v72_login_case ON users(role,lower(login));
        """)
        marker="ti2-mode-"+MODE
        exists=c.execute("SELECT 1 FROM students LIMIT 1").fetchone()
        mode=c.execute("SELECT name FROM app_migrations WHERE name LIKE 'ti2-mode-%'").fetchone()
        if (mode and mode[0]!=marker) or (exists and not mode):
            raise RuntimeError('Basis data berbeda mode atau belum dimigrasikan. Gunakan database baru.')
        if not mode:
            c.execute('INSERT INTO app_migrations(name) VALUES(?)',(marker,))
            bootstrap_students(c)
            init_pa_catalog(c)
            bootstrap_local(c)
            if DEMO:
                seed_demo_mentoring(c)
        else:
            init_pa_catalog(c)
            migrate_official_advisor_names(c)
        signature='ridge6-'+hashlib.sha256(json.dumps(MODEL6,sort_keys=True).encode()).hexdigest()
        if not c.execute('SELECT 1 FROM app_migrations WHERE name=?',(signature,)).fetchone():
            recalculate(c)
            c.execute("DELETE FROM app_migrations WHERE name LIKE 'ridge6-%'")
            c.execute("INSERT INTO app_migrations(name) VALUES(?)",(signature,))

def bootstrap_students(c):
    import csv
    file=ROOT/'data/topik2'/('demo.csv' if DEMO else 'identitas.csv')
    if not file.exists():
        if DEMO:raise RuntimeError('CSV demonstrasi tidak ditemukan.')
        return
    with file.open(encoding='utf-8-sig',newline='') as f:
        for r in csv.DictReader(f):
            nim=r['nim'].strip().upper()
            pa=canonical_advisor_name(r['pa'])
            cohort=int(r['angkatan'])
            s=dict(nim=nim,nama_mahasiswa=r['nama'],status_mahasiswa=r['status'],
                   pembimbing_akademik=pa,angkatan=cohort,mandiri_complete=False,
                   ipk_sem4=None,ipk_terakhir_tersedia=None,sks_kumulatif_sem4=None)
            for i in range(1,5):
                s[f'ips_sem{i}']=s[f'sks_sem{i}']=s[f'status_sem{i}']=None
            if DEMO and r.get('ipk_sem4'):
                for i in range(1,5):
                    s[f'ips_sem{i}']=float(r[f'ips_sem{i}'])
                    s[f'sks_sem{i}']=int(r[f'sks_sem{i}'])
                    s[f'status_sem{i}']='aktif'
                s.update(ipk_sem4=float(r['ipk_sem4']),ipk_terakhir_tersedia=float(r['ipk_sem4']),
                         sks_kumulatif_sem4=sum(s[f'sks_sem{i}'] for i in range(1,5)),
                         mandiri_complete=True,semester_ipk_terakhir=4)
            c.execute('INSERT INTO students(nim,advisor,cohort,data,achievement_source,covered) VALUES(?,?,?,?,?,0)',
                      (nim,pa,cohort,json.dumps(s,ensure_ascii=False),'belum diketahui'))

def bootstrap_local(c):
    if os.getenv('DATABASE_URL'):
        bootstrap_production_accounts(c)
        return
    accounts=[('kajur','Ketua Jurusan','kajur'),('admin','Administrator','admin')]
    if DEMO:
        demo=next(s for s in student_rows(c) if s['angkatan']==2024 and s['pembimbing_akademik'] and s['mandiri_complete'])
        accounts.extend([('dosen',demo['pembimbing_akademik'],'dosen'),('mahasiswa',demo['nim'],None)])
        draft=next(s for s in student_rows(c) if s['pembimbing_akademik']==demo['pembimbing_akademik'] and not s['mandiri_complete'] and s['status_mahasiswa']=='aktif')
        accounts.append(('mahasiswa',draft['nim'],None))
    creds=[]
    for role,ref,login in accounts:
        login,password=create_account(c,role,ref,login)
        creds.append(f'{role} | {login} | {password}')
    path=DB.parent/'AKUN_LOKAL.txt'
    path.write_text('Peran | Login | Sandi awal (simpan pribadi)\n'+'\n'.join(creds),encoding='utf-8')
    os.chmod(path,0o600)

def achievement_seed_rows(file):
    df=normalisasi_kolom(academic_excel(file,'prestasi')).drop_duplicates(subset=list(SEED_PRESTASI_COLUMNS))
    for row in cleanframe(df):
        p={k:row[k] for k in SEED_PRESTASI_COLUMNS}
        token=hashlib.sha256(json.dumps(p,sort_keys=True,ensure_ascii=False).encode()).hexdigest()[:28]
        yield p,token,row

def put_achievement_metadata(c,token,row):
    c.execute('INSERT INTO achievement_seed_metadata(id,title,year,source_note) VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING',(token,row['nama_kegiatan'],int(row['tahun_kegiatan']),row['sumber_nama_kegiatan']))

def migrate_achievement_names(c):
    for source in json.loads(MANIFEST.read_text(encoding='utf-8'))['sumber_dataset']:
        file=ROOT/'data/akademik'/source['nama']
        if hashlib.sha256(file.read_bytes()).hexdigest()!=source['sha256']:raise RuntimeError('Integritas dataset gagal.')
        for _,token,row in achievement_seed_rows(file):
            a=c.execute("SELECT source,title FROM achievements WHERE id=?",(token,)).fetchone()
            if a and a['source']=='simulasi':
                put_achievement_metadata(c,token,row)
                c.execute("UPDATE achievements SET title=? WHERE id=? AND title='Catatan prestasi V7'",(row['nama_kegiatan'],token))

def seed_demo_mentoring(c,cohorts=(2022,2023,2024,2025,2026)):
    """Deterministic *example* sessions, only on first installation.
    Marker table keeps these distinguishable from genuinely recorded sessions.
    Never pre-approve Kajur; generate no fake authorization or PDF.
    """
    cutoff=min(now().date(),date(2026,12,22))
    occupied={(r['advisor'],r['start_at']) for r in c.execute('SELECT advisor,start_at FROM mentoring')}
    existing={r['nim'] for r in c.execute('SELECT DISTINCT nim FROM mentoring')}
    accounts={r['ref'] for r in c.execute("SELECT ref FROM users WHERE role='mahasiswa'")}
    rows=student_rows(c)
    planned=[]
    for cohort in cohorts:
        candidates=[s for s in rows if s['angkatan']==cohort and s['status_mahasiswa']=='aktif' and s['pembimbing_akademik']]
        # Place a login-enabled student in the four-session group without changing the 0–4 distribution.
        if len(candidates)>=5:
            preferred=None
            if preferred is None:preferred=next((i for i,s in enumerate(candidates) if s['nim'] in accounts and s['nim'] not in existing),None)
            if preferred is not None:candidates[4],candidates[preferred]=candidates[preferred],candidates[4]
        planned.extend((s,i%5) for i,s in enumerate(candidates) if s['nim'] not in existing)
    for s,n in planned:
        start_day=date(s['angkatan'],8,1)
        # For each cohort, use the actual elapsed calendar and up to four past slots.
        span=(cutoff-start_day).days
        if span<10:continue
        for j in range(n):
            day=start_day+timedelta(days=max(4,int(span*(j+1)/(n+1))))
            # Avoid conflicts among the same PA's demonstration appointments.
            slot=None
            for delta in range(0,12):
                d=day+timedelta(days=delta)
                if d>=cutoff:break
                if d.weekday()>=5:continue
                for hh in range(8,16):
                    for mm in (0,30):
                        dt=datetime(d.year,d.month,d.day,hh,mm,tzinfo=TZ)
                        key=(s['pembimbing_akademik'],dt.isoformat())
                        if key not in occupied:
                            occupied.add(key);slot=dt;break
                    if slot:break
                if slot:break
            if not slot:continue
            a=slot.isoformat(timespec='seconds');b=(slot+timedelta(minutes=30)).isoformat(timespec='seconds')
            mid='demo-'+hashlib.sha256((s['nim']+str(j)).encode()).hexdigest()[:24]
            request_at=(slot-timedelta(days=1)).isoformat(timespec='seconds')
            c.execute("INSERT INTO mentoring(id,nim,advisor,start_at,end_at,topic,state,request_at,response,completed_at,completed_date) VALUES(?,?,?,?,?,?,'Selesai',?,?,?,?)",(mid,s['nim'],s['pembimbing_akademik'],a,b,'Pendampingan akademik',request_at,'',b,slot.date().isoformat()))
            c.execute('INSERT INTO mentoring_demo(id) VALUES(?)',(mid,))
        sync_confirmation(c,s['nim'])

def bootstrap_production_accounts(c):
    """Apply env-provided initial passwords for admin/kajur once while local_initial=1."""
    if os.environ.get('MONITOR_TEST_FIXTURES')=='1':
        return
    mapping=(('admin','MONITOR_BOOTSTRAP_ADMIN_PASSWORD'),('kajur','MONITOR_BOOTSTRAP_KAJUR_PASSWORD'))
    for role,env_key in mapping:
        pw=os.environ.get(env_key,'').strip()
        if len(pw)<8:
            continue
        row=c.execute('SELECT id,login,local_initial FROM users WHERE role=? ORDER BY id LIMIT 1',(role,)).fetchone()
        if not row:
            create_account(c,role,role,role,pw)
            c.execute('UPDATE users SET local_initial=0 WHERE role=?',(role,))
        elif row['local_initial']:
            c.execute('UPDATE users SET password=?,local_initial=0,auth_version=auth_version+1 WHERE id=?',(hash_password(pw),row['id']))
            audit(c,{'login':'sistem','role':'sistem'},'Bootstrap kata sandi produksi',row['login'],{'local_initial':1},{'local_initial':0},f'Inisialisasi aman via {env_key}')

def init_pa_catalog(c):
    """Keep original SK directory even if the last advisee is reassigned. Idempotent migration."""
    names=set()
    for row in c.execute('SELECT data,advisor FROM students'):
        original=canonical_advisor_name(json.loads(row['data']).get('pembimbing_akademik'))
        if original:names.add(original)
        adv=canonical_advisor_name(row['advisor'])
        if adv:names.add(adv)
    for name in sorted(names):
        c.execute('INSERT INTO advisor_catalog(name) VALUES(?) ON CONFLICT(name) DO NOTHING',(name,))


def migrate_official_advisor_names(c):
    """Normalize existing PA names across operational tables to official names with degrees (Revisi #5)."""
    if c.execute("SELECT 1 FROM app_migrations WHERE name='v10_advisor_names'").fetchone():
        return
    # Ensure all canonical names exist in advisor_catalog first to satisfy FK references.
    existing_cat=[r['name'] for r in c.execute('SELECT name FROM advisor_catalog')]
    for old_name in existing_cat:
        canon=canonical_advisor_name(old_name)
        if canon and canon!=old_name:
            c.execute('INSERT INTO advisor_catalog(name) VALUES(?) ON CONFLICT(name) DO NOTHING',(canon,))
            c.execute('UPDATE students SET advisor=? WHERE advisor=?',(canon,old_name))
            c.execute("UPDATE users SET ref=? WHERE role='dosen' AND ref=?",(canon,old_name))
            c.execute('UPDATE mentoring SET advisor=? WHERE advisor=?',(canon,old_name))
            c.execute('UPDATE confirmations SET advisor=? WHERE advisor=?',(canon,old_name))
            c.execute('UPDATE notes SET advisor=? WHERE advisor=?',(canon,old_name))
            c.execute('UPDATE pa_requests SET advisor=? WHERE advisor=?',(canon,old_name))
            c.execute('DELETE FROM advisor_catalog WHERE name=?',(old_name,))
    c.execute("INSERT INTO app_migrations(name) VALUES('v10_advisor_names') ON CONFLICT(name) DO NOTHING")

def audit(c,u,action,target,before=None,after=None,reason=None):
    enc=lambda v:json.dumps(v,ensure_ascii=False) if v is not None else None
    c.execute('INSERT INTO audit_log(id,actor,role,action,target,before_value,after_value,reason,created) VALUES(?,?,?,?,?,?,?,?,?)',
        (secrets.token_hex(12),u['login'],u['role'],action,str(target),enc(before),enc(after),reason,stamp()))

def change_pa(c,u,s,new_pa,source,reason,request_id=None):
    """Caller holds student write lock; retain original XLSX and all completed records."""
    nim=s['nim'];old=s['pembimbing_akademik']
    if old==new_pa:raise ValueError('Tidak ada perubahan PA.')
    c.execute('UPDATE students SET advisor=? WHERE nim=?',(new_pa,nim))
    c.execute('INSERT INTO pa_state(nim,source,updated_at) VALUES(?,?,?) ON CONFLICT(nim) DO UPDATE SET source=excluded.source,updated_at=excluded.updated_at',(nim,source,stamp()))
    # Open appointments are not transferred to a different lecturer without consent.
    cancelled=[r['id'] for r in c.execute("SELECT id FROM mentoring WHERE nim=? AND state IN ('Menunggu PA','Disetujui')",(nim,))]
    c.execute("UPDATE mentoring SET state='Dibatalkan',response=? WHERE nim=? AND state IN ('Menunggu PA','Disetujui')",('PA berubah; ajukan jadwal baru.',nim))
    pending=[r['id'] for r in c.execute("SELECT id FROM pa_requests WHERE nim=? AND state='Menunggu'",(nim,)) if r['id']!=request_id]
    for rid in pending:
        c.execute("UPDATE pa_requests SET state='Dibatalkan',decided=?,decision_by=?,decision_note=? WHERE id=?",(stamp(),u['login'],'Penetapan PA berubah.',rid))
        audit(c,u,'Batalkan pengajuan PA',rid,'Menunggu','Dibatalkan','Penetapan PA berubah.')
    audit(c,u,'Perubahan PA',nim,{'pa':old,'sumber':s['pa_source']},{'pa':new_pa,'sumber':source,'jadwal_dibatalkan':cancelled,'pengajuan':request_id},reason)
