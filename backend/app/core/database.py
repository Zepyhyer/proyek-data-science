"""Persistence and model integration for the private V7.2 simulation portal."""
from pathlib import Path
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo
from contextlib import contextmanager
from concurrent.futures import ThreadPoolExecutor
import os,json,hashlib,secrets,calendar,re
import pandas as pd
from .config import (ROOT, DB, MODEL, MANIFEST, LEGACY_ACCOUNTS, DOSEN_ACCOUNTS, EXTRA_STUDENT_ACCOUNTS, SNAPSHOT, TZ, MODEL_VERSION, DEMO, MODE, MODEL6)
from .dataset_loader import academic_excel
from .storage import connection
from .model6 import infer as model6_infer
from .advisor_names import canonical_advisor_name
from model.akademik.model_runtime_revisi import (
    normalisasi_kolom, agregasi_prestasi, prediksi_dari_berkas, hasil_ke_json_records, load_bundle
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
    return {m['nim']:m.get('tahap','') for m in json.loads(p.read_text(encoding='utf-8'))['monitor']}
def student_rows(c,where='',params=(),operational=True):
    result=[]
    grades={r['nim']:dict(r) for r in c.execute('SELECT * FROM topik1_kelulusan')} if operational else {}
    stages=source_ta_stages() if operational else {}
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
                risk=elapsed>=48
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
    if MODEL6 is not None:
        result=[model6_infer(s) for s in rows]
    else:
        result=hasil_ke_json_records(prediksi_dari_berkas(MODEL,pd.DataFrame(rows),tanggal_data=SNAPSHOT,manifest=MANIFEST))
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
        elif not s['pembimbing_akademik']:label='PA belum terdata — ajukan PA'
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
    load_bundle(MODEL,MANIFEST)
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
        CREATE TABLE IF NOT EXISTS student_onboarding(nim TEXT PRIMARY KEY REFERENCES students(nim),completed INTEGER NOT NULL DEFAULT 0,required INTEGER NOT NULL DEFAULT 1,completed_at TEXT,updated_at TEXT);
        CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created);
        CREATE INDEX IF NOT EXISTS idx_v72_advisor ON students(advisor);
        CREATE INDEX IF NOT EXISTS idx_v72_mentoring ON mentoring(nim,state);
        CREATE INDEX IF NOT EXISTS idx_v72_achievements ON achievements(nim);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_v72_login_case ON users(role,lower(login));
        """)
        if c.execute('SELECT COUNT(*) FROM students').fetchone()[0]:
            init_pa_catalog(c);migrate_official_advisor_names(c);migrate_local_kajur(c);migrate_extra_student_accounts(c);bootstrap_production_accounts(c)
            if not c.execute("SELECT 1 FROM app_migrations WHERE name='v77'").fetchone():
                migrate_achievement_names(c)
                if os.environ.get('MONITOR_TEST_FIXTURES')!='1':seed_demo_mentoring(c,(2022,2023,2024))
                c.execute("INSERT INTO app_migrations(name) VALUES('v77')")
            sync_ukt_20261_accounts(c)
            sync_dosen_nip_uniform(c)
            return
        for source in json.loads(MANIFEST.read_text(encoding='utf-8'))['sumber_dataset']:
            name=source['nama'];file=ROOT/'data/akademik'/name
            if not file.is_file() or hashlib.sha256(file.read_bytes()).hexdigest()!=source['sha256']:
                raise RuntimeError('Dataset V7 tidak sesuai manifest model: '+name)
            df=normalisasi_kolom(academic_excel(file,'data_contoh'))
            # Exclude synthetic target columns from the portal and inference input entirely.
            df=df.drop(columns=['lama_studi_bulan','lama_studi_bulan_simulasi'],errors='ignore')
            for s in cleanframe(df):
                nim=s['nim'];pa=s['pembimbing_akademik'];cohort=2000+int(nim[4:6]);s['status_mahasiswa']=s['status_mahasiswa'].lower()
                c.execute('INSERT INTO students(nim,advisor,cohort,data,achievement_source,covered) VALUES(?,?,?,?,?,1)',(nim,pa,cohort,json.dumps(s,ensure_ascii=False),'simulasi'))
            for p,token,meta in achievement_seed_rows(file):
                c.execute('INSERT INTO achievements(id,nim,event_id,kind,category,level,result,semester,verified,state,source,title,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',(token,p['nim'],'v7-'+token,'prestasi',p['jenis_prestasi'],p['tingkat_prestasi'],p['prestasi_diraih'],int(p['semester_ke']),int(p['terverifikasi']=='ya'),'Terverifikasi' if p['terverifikasi']=='ya' else 'Belum diverifikasi','simulasi',meta['nama_kegiatan'],SNAPSHOT))
                put_achievement_metadata(c,token,meta)
        init_pa_catalog(c)
        recalculate(c)
        c.execute("INSERT INTO app_migrations(name) VALUES('v77')")
        if os.environ.get('MONITOR_TEST_FIXTURES')!='1':
            seed_legacy_accounts(c)
            migrate_extra_student_accounts(c)
            bootstrap_production_accounts(c)
            seed_demo_mentoring(c)
            sync_ukt_20261_accounts(c)
            sync_dosen_nip_uniform(c)
            return
        # Choose a currently predictable student with a known PA so the entire demo is usable.
        eligible=[s for s in student_rows(c) if s['pembimbing_akademik'] and s['prediction']['lama_studi_perkiraan_bulan'] is not None and (s['jumlah_prestasi'] or 0)<3]
        demo=eligible[0];pa=demo['pembimbing_akademik']
        other=next(s for s in eligible if s['pembimbing_akademik']!=pa)
        missing=[s for s in student_rows(c) if not s['pembimbing_akademik'] and s['status_mahasiswa']=='aktif']
        creds=[]
        for role,ref,login in [('admin','Administrator','ADMIN-DEMO'),('kajur','Ketua Jurusan','KAJUR-DEMO'),('dosen',pa,'DOSEN-DEMO'),('mahasiswa',demo['nim'],None),('mahasiswa',other['nim'],None),('dosen',other['pembimbing_akademik'],'DOSEN-DEMO-2'),('mahasiswa',missing[0]['nim'],None),('mahasiswa',missing[1]['nim'],None)]:
            login,pw=create_account(c,role,ref,login);creds.append(f'{role}: {login}\nSandi: {pw}\nReferensi: {ref}')
        DB.parent.mkdir(parents=True,exist_ok=True)
        path=DB.parent/'AKUN_DEMO.txt';path.write_text('AKUN LOKAL — SIMULASI, JANGAN BAGIKAN PUBLIK\n\n'+'\n\n'.join(creds)+'\n',encoding='utf-8')
        os.chmod(path,0o600);print('Akun demo dibuat di',path)

# The six original columns define identity and model inputs, not descriptive titles.
SEED_PRESTASI_COLUMNS=('nim','jenis_prestasi','tingkat_prestasi','prestasi_diraih','semester_ke','terverifikasi')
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
            preferred=next((i for i,s in enumerate(candidates) if s['nim']=='E1E124058'),None)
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

def seed_legacy_accounts(c):
    """Import only validated account records; seed on a fresh V7 database.
    Existing V7 instances are intentionally not reset on restart.
    """
    legacy=json.loads(LEGACY_ACCOUNTS.read_text(encoding='utf-8'))
    users=legacy['users'];aliases=legacy['aliases']
    if len(users)!=35 or len(aliases)!=7:
        raise RuntimeError('Paket akun V6 tidak lengkap.')
    for r in users:
        role,ref,login=r['role'],r['ref'],r['login']
        if role=='mahasiswa':
            if login!=ref or not c.execute('SELECT 1 FROM students WHERE nim=?',(ref,)).fetchone():
                raise RuntimeError('Identitas mahasiswa V6 tidak cocok dengan data V7.')
        elif role=='dosen':
            if not c.execute('SELECT 1 FROM advisor_catalog WHERE name=?',(ref,)).fetchone():
                raise RuntimeError('Identitas dosen V6 tidak cocok dengan SK PA.')
        elif role!='admin':
            raise RuntimeError('Peran akun V6 tidak valid.')
        # Same PBKDF2 format and rounds, verified against the supplied V6 login list.
        c.execute('INSERT INTO users(role,login,ref,password,local_initial) VALUES(?,?,?,?,1)',(role,login,ref,r['password']))
    for a in aliases:
        user=c.execute('SELECT id FROM users WHERE role=? AND login=?',(a['role'],a['login'])).fetchone()
        if not user or a['role']!='dosen' or c.execute('SELECT 1 FROM users WHERE role=? AND lower(login)=lower(?)',(a['role'],a['alias'])).fetchone():
            raise RuntimeError('Alias login V6 tidak cocok.')
        c.execute('INSERT INTO login_aliases(role,alias,user_id) VALUES(?,?,?)',(a['role'],a['alias'],user['id']))
    login,password=create_account(c,'kajur','Ketua Jurusan','kajur','kajur')
    DB.parent.mkdir(parents=True,exist_ok=True)
    path=DB.parent/'AKUN_DEMO.txt'
    path.write_text('AKUN LOKAL — SIMULASI, JANGAN BAGIKAN PUBLIK\n'
                    '35 akun lama (Admin, 7 Dosen, 27 Mahasiswa) tetap memakai username dan sandi pada AKUN_LOGIN_V6.txt yang Anda miliki.\n'
                    'NIP dosen juga tetap dapat digunakan.\n\n'
                    f'kajur: {login}\nSandi: {password}\nPortal: http://127.0.0.1:8000/kajur/login\n',encoding='utf-8')
    os.chmod(path,0o600)
    print('Akun V6 dipertahankan; akun Kajur lokal tersedia di',path)

def migrate_extra_student_accounts(c):
    """Add only the five requested local accounts; keep every existing account."""
    if os.environ.get('MONITOR_TEST_FIXTURES')=='1':return
    for nim,name in EXTRA_STUDENT_ACCOUNTS.items():
        row=c.execute('SELECT data,cohort,advisor FROM students WHERE nim=?',(nim,)).fetchone()
        if not row or row['cohort']!=2024 or json.loads(row['data'])['nama_mahasiswa'].strip().upper()!=name:
            raise RuntimeError('Identitas akun tambahan tidak cocok dengan dataset: '+nim)
        lock_student(c,nim)
        if c.execute("SELECT 1 FROM users WHERE role='mahasiswa' AND ref=?",(nim,)).fetchone():
            continue
        create_account(c,'mahasiswa',nim,password=nim)
        audit(c,{'login':'sistem','role':'sistem'},'Tambah akun mahasiswa lokal',nim,None,{'login':nim,'role':'mahasiswa'},'Penambahan akun angkatan 2024 V7.6.1')


def cohort_from_nim(nim, fallback=None):
    """Turunkan angkatan dari format NIM E1E1{2 digit angkatan}... (mis. E1E124003 -> 2024)."""
    m = re.match(r'^E1E1(\d{2})', str(nim or '').strip().upper())
    if m:
        yr = 2000 + int(m.group(1))
        if 2015 <= yr <= 2035:
            return yr
    try:
        return int(fallback) if fallback else now().year
    except (TypeError, ValueError):
        return now().year


def ensure_onboarding_table(c):
    c.execute(
        "CREATE TABLE IF NOT EXISTS student_onboarding("
        "nim TEXT PRIMARY KEY REFERENCES students(nim),"
        "completed INTEGER NOT NULL DEFAULT 0,"
        "required INTEGER NOT NULL DEFAULT 1,"
        "completed_at TEXT,updated_at TEXT)"
    )


def student_onboarding_status(c, nim):
    ensure_onboarding_table(c)
    nim_clean = str(nim or '').strip()
    rows = c.execute(
        "SELECT nim, required, completed, completed_at FROM student_onboarding WHERE upper(nim)=upper(?)",
        (nim_clean,),
    ).fetchall()
    if not rows:
        return {"required": False, "completed": True, "needs_onboarding": False, "completed_at": None}
    req = any(bool(r["required"]) for r in rows)
    done_row = next((r for r in rows if bool(r["completed"])), None)
    if done_row:
        return {"required": req, "completed": True, "needs_onboarding": False, "completed_at": done_row["completed_at"]}
    # Self-heal jika biodata + profil kontak atau log onboarding sebenarnya sudah pernah tersimpan.
    has_audit = c.execute(
        "SELECT created FROM audit_log WHERE upper(target)=upper(?) AND action='Lengkapi data diri mahasiswa' ORDER BY created DESC LIMIT 1",
        (nim_clean,),
    ).fetchone()
    prof = c.execute(
        "SELECT phone, email FROM profiles WHERE upper(nim)=upper(?)",
        (nim_clean,),
    ).fetchone()
    stu = c.execute("SELECT data FROM students WHERE upper(nim)=upper(?)", (nim_clean,)).fetchone()
    stu_data = json.loads(stu["data"]) if stu and stu["data"] else {}
    has_full_biodata = bool(
        prof
        and str(prof["phone"] or "").strip()
        and str(prof["email"] or "").strip()
        and str(stu_data.get("agama") or "").strip()
        and str(stu_data.get("asal_daerah") or "").strip()
        and str(stu_data.get("jalur_masuk") or "").strip()
    )
    if has_audit or has_full_biodata:
        ts_done = (has_audit["created"] if has_audit else None) or stamp()
        c.execute(
            "UPDATE student_onboarding SET completed=1, completed_at=COALESCE(completed_at,?), updated_at=? WHERE upper(nim)=upper(?)",
            (ts_done, stamp(), nim_clean),
        )
        return {"required": req, "completed": True, "needs_onboarding": False, "completed_at": ts_done}
    return {"required": req, "completed": False, "needs_onboarding": bool(req), "completed_at": None}


def sync_ukt_20261_accounts(c):
    """Provision akun mahasiswa dari data/akademik/Sudah_Bayar_UKT_20261.xlsx (username=NIM, sandi=NIM).

    Idempoten via app_migrations ('ukt_20261_accounts_v1'): berjalan sekali per database sehingga
    tidak menimpa kata sandi yang sudah diubah mahasiswa maupun status onboarding yang sudah selesai.
    """
    if os.environ.get('MONITOR_TEST_FIXTURES') == '1':
        return
    ensure_onboarding_table(c)
    if c.execute("SELECT 1 FROM app_migrations WHERE name='ukt_20261_accounts_v1'").fetchone():
        return
    xlsx_path = ROOT / 'data' / 'akademik' / 'Sudah_Bayar_UKT_20261.xlsx'
    if not xlsx_path.is_file():
        return
    import openpyxl

    wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)
    ws = wb.active
    entries = []
    seen = set()
    for row in ws.iter_rows(min_row=2, values_only=True):
        if not row or len(row) < 3 or not row[1]:
            continue
        nim = str(row[1]).strip().upper()
        if not re.fullmatch(r'E1E1\d{5,10}', nim) or nim in seen:
            continue
        seen.add(nim)
        nama = ' '.join(str(row[2] or '').split()) or nim
        entries.append((nim, nama, cohort_from_nim(nim)))
    wb.close()
    if not entries:
        return

    with ThreadPoolExecutor(max_workers=min(8, os.cpu_count() or 4)) as pool:
        hashes = dict(zip((e[0] for e in entries), pool.map(hash_password, (e[0] for e in entries))))

    ts = stamp()
    created_users = 0
    updated_users = 0
    created_students = 0
    for nim, nama, cohort in entries:
        stu = c.execute("SELECT nim FROM students WHERE upper(nim)=upper(?)", (nim,)).fetchone()
        if not stu:
            payload = {
                'nim': nim,
                'nama_mahasiswa': nama,
                'angkatan': cohort,
                'status_mahasiswa': 'aktif',
                'pembimbing_akademik': None,
                'prestasi_tercakup': True,
            }
            c.execute(
                "INSERT INTO students(nim,advisor,cohort,data,achievement_source,covered,achievement_count) VALUES(?,?,?,?,?,1,0)",
                (nim, None, cohort, json.dumps(payload, ensure_ascii=False), 'topik3'),
            )
            created_students += 1
            real_nim = nim
        else:
            real_nim = stu['nim']

        pw_hash = hashes[nim]
        u_row = c.execute("SELECT id FROM users WHERE role='mahasiswa' AND (upper(ref)=upper(?) OR lower(login)=lower(?))", (real_nim, real_nim)).fetchone()
        if u_row:
            c.execute(
                "UPDATE users SET login=?,ref=?,password=?,local_initial=0,auth_version=auth_version+1 WHERE id=?",
                (real_nim, real_nim, pw_hash, u_row['id']),
            )
            updated_users += 1
        else:
            c.execute(
                "INSERT INTO users(role,login,ref,password,local_initial) VALUES('mahasiswa',?,?,?,0)",
                (real_nim, real_nim, pw_hash),
            )
            created_users += 1

        c.execute(
            "INSERT INTO student_onboarding(nim,completed,required,completed_at,updated_at) VALUES(?,0,1,NULL,?) "
            "ON CONFLICT(nim) DO UPDATE SET required=1, updated_at=excluded.updated_at",
            (real_nim, ts),
        )

    c.execute("INSERT INTO app_migrations(name) VALUES('ukt_20261_accounts_v1')")
    audit(
        c,
        {'login': 'sistem', 'role': 'sistem'},
        'Provision akun mahasiswa UKT 20261',
        f'{len(entries)} mahasiswa',
        None,
        {'total': len(entries), 'akun_baru': created_users, 'akun_diperbarui': updated_users, 'mahasiswa_baru': created_students},
        'Impor daftar Sudah Bayar UKT 20261 (username & sandi = NIM, wajib lengkapi data diri saat login)',
    )


def sync_dosen_nip_uniform(c):
    """Seragamkan 7 akun Dosen PA bawaan V6 agar Username = NIP dan Password = NIP (lokal & deploy).

    Idempoten via app_migrations ('dosen_nip_uniform_v1'): berjalan sekali per database sehingga
    perubahan sandi mandiri oleh dosen setelahnya tidak akan ditimpa ulang saat restart.
    Kode singkat lama (ADHA, ASA, FID, IHSAN, ISNA, RIZAL, STATIS) tetap disimpan di login_aliases.
    """
    if os.environ.get('MONITOR_TEST_FIXTURES') == '1':
        return
    if c.execute("SELECT 1 FROM app_migrations WHERE name='dosen_nip_uniform_v1'").fetchone():
        return
    legacy_dosen_nips = (
        ('ADHA', '199106232018031001'),
        ('ASA', '199408172022031014'),
        ('IHSAN', '196502091989021001'),
        ('ISNA', '197611172008122001'),
        ('FID', '198407222015041002'),
        ('RIZAL', '199104062019031021'),
        ('STATIS', '198111072008122003'),
    )
    updated = []
    for old_code, nip in legacy_dosen_nips:
        row = c.execute(
            "SELECT id, login, ref FROM users WHERE role='dosen' AND (lower(login)=lower(?) OR lower(login)=lower(?))",
            (old_code, nip),
        ).fetchone()
        if not row:
            alias_row = c.execute(
                "SELECT u.id, u.login, u.ref FROM login_aliases a JOIN users u ON u.id=a.user_id "
                "WHERE a.role='dosen' AND u.role='dosen' AND lower(a.alias)=lower(?)",
                (nip,),
            ).fetchone()
            row = alias_row
        if not row:
            continue
        uid = row['id']
        # Remove NIP alias before promoting NIP to primary login, and keep old short code as alias
        c.execute("DELETE FROM login_aliases WHERE role='dosen' AND lower(alias)=lower(?)", (nip,))
        c.execute(
            "UPDATE users SET login=?, password=?, local_initial=0, auth_version=auth_version+1 WHERE id=?",
            (nip, hash_password(nip), uid),
        )
        if old_code.lower() != nip.lower():
            c.execute("DELETE FROM login_aliases WHERE role='dosen' AND lower(alias)=lower(?)", (old_code,))
            c.execute(
                "INSERT INTO login_aliases(role, alias, user_id) VALUES('dosen', ?, ?)",
                (old_code, uid),
            )
        updated.append({'old_login': row['login'], 'nip': nip, 'ref': row['ref']})

    # Ensure all numeric NIP lecturer accounts are also enabled for production/deploy login
    for r in c.execute("SELECT id, login FROM users WHERE role='dosen' AND local_initial=1").fetchall():
        if str(r['login'] or '').strip().isdigit():
            c.execute("UPDATE users SET local_initial=0 WHERE id=?", (r['id'],))
    c.execute("INSERT INTO app_migrations(name) VALUES('dosen_nip_uniform_v1')")
    if updated:
        audit(
            c,
            {'login': 'sistem', 'role': 'sistem'},
            'Seragamkan akun dosen ke NIP',
            f'{len(updated)} dosen PA',
            None,
            {'akun_diseragamkan': updated},
            'Penyeragaman username & kata sandi awal akun dosen bawaan V6 ke NIP agar dapat login di lokal dan deploy',
        )


def migrate_dosen_csv_accounts(c):
    """Seed missing lecturer accounts from seed/akun_dosen_hash.json cleanly and idempotently.

    Preserves the 7 legacy V6 accounts, upgrades any temporary local dummy 'dosen' account
    to NIP/NIP, and skips any account already present by login or canonical ref.
    """
    if os.environ.get('MONITOR_TEST_FIXTURES') == '1' or not DOSEN_ACCOUNTS.is_file():
        return
    for row in json.loads(DOSEN_ACCOUNTS.read_text(encoding='utf-8')):
        login, ref, pw_hash = row['login'], row['ref'], row['password']
        dummy = c.execute(
            "SELECT id FROM users WHERE role='dosen' AND lower(login)='dosen' AND ref=?",
            (ref,),
        ).fetchone()
        if dummy:
            if not c.execute("SELECT 1 FROM users WHERE role='dosen' AND lower(login)=lower(?)", (login,)).fetchone():
                c.execute(
                    "UPDATE users SET login=?,password=?,local_initial=1,auth_version=auth_version+1 WHERE id=?",
                    (login, pw_hash, dummy['id']),
                )
            continue
        if c.execute("SELECT 1 FROM users WHERE role='dosen' AND (lower(login)=lower(?) OR ref=?)", (login, ref)).fetchone():
            continue
        c.execute(
            "INSERT INTO users(role,login,ref,password,local_initial) VALUES('dosen',?,?,?,1)",
            (login, ref, pw_hash),
        )


def migrate_local_kajur(c):
    # Only the untouched V7.5 demo default; never reset a changed password.
    if os.environ.get('MONITOR_TEST_FIXTURES')=='1':return
    old=c.execute("SELECT id,local_initial FROM users WHERE role='kajur' AND lower(login)='kajur-demo'").fetchone()
    if old and old['local_initial'] and not c.execute("SELECT 1 FROM users WHERE role='kajur' AND lower(login)='kajur'").fetchone():
        # Do not overwrite a customized account or a previously generated password.
        c.execute("UPDATE users SET login=?,password=?,auth_version=auth_version+1 WHERE id=?",('kajur',hash_password('kajur'),old['id']))
        audit(c,{'login':'sistem','role':'sistem'},'Migrasi akun Kajur lokal',str(old['id']),{'login':'KAJUR-DEMO'},{'login':'kajur'},'Revisi V7.6; akun demo lokal')
        path=DB.parent/'AKUN_DEMO.txt'
        path.write_text('AKUN LOKAL — SIMULASI, JANGAN BAGIKAN PUBLIK\nkajur: kajur\nSandi: kajur\nPortal: http://127.0.0.1:8000/kajur/login\n',encoding='utf-8')
        os.chmod(path,0o600)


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
        if row and row['local_initial']:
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
    """Normalize existing PA names across operational tables to official names with degrees."""
    if c.execute("SELECT 1 FROM app_migrations WHERE name='v10_advisor_names'").fetchone():
        return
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
