import csv,json,sqlite3,hashlib,secrets,os
from pathlib import Path
from collections import Counter
from contextlib import contextmanager
from model_runtime import load_model,reason,probability
ROOT=Path(__file__).resolve().parent
DB=Path(os.environ.get('MONITOR_DB',str(ROOT/'instance/monitor_v6.db')))
from storage import connection
@contextmanager
def connect():
    with connection(DB) as c:yield c

def hash_password(p,salt=None):
    salt=salt or secrets.token_hex(16);return salt+'$'+hashlib.pbkdf2_hmac('sha256',p.encode(),bytes.fromhex(salt),310000).hex()
def verify_password(p,h):return secrets.compare_digest(hash_password(p,h.split('$')[0]),h)
def decode(r):
    x=json.loads(r['data']);x['prediction']=r['prediction'];x['pred_model']=r['pred_model'];x['pred_at']=r['pred_at'];x['priority']=r['priority'];x['risk_rank']=r['risk_rank'];return x

def import_rows():
    """Map the final CSV schema to portal fields; never invent IPK/SKS or class."""
    from model_runtime import MK
    mapping={'NIM':'NIM','Nama':'Nama_Mahasiswa','pembimbing_akademik':'Dosen_PA','angkatan':'Angkatan','jenis_kelamin':'Jenis_Kelamin','asal_daerah':'Asal_Daerah','jalur_masuk':'Jalur_Masuk','golongan_ukt':'Golongan_UKT','status_akhir':'Status_Akhir','ipk_sem4':'IPK_Semester_4','sks_kumulatif_sem4':'SKS_Kumulatif_Semester_4','jml_mk_mengulang':'Jml_MK_Mengulang','nilai_algoritma_pemrograman':'Nilai_Algoritma_dan_Pemrograman','nilai_teknologi_informasi':'Nilai_Teknologi_Informasi','nilai_basis_data':'Nilai_Sistem_Basis_Data','nilai_pemrograman_dasar':'Nilai_Pemrograman_Dasar','nilai_kecerdasan_buatan':'Nilai_Kecerdasan_Buatan','nilai_pemrograman_berorientasi_objek':'Nilai_Pemrograman_Berorientasi_Objek','nilai_pembelajaran_mesin':'Nilai_Pembelajaran_Mesin','nilai_struktur_data':'Nilai_Struktur_Data'}
    for i in range(1,5):mapping[f'ips_sem{i}']=f'IPS_Semester_{i}';mapping[f'status_sem{i}']=f'Status_Semester_{i}'
    rows=[]
    for name in ('data_ds_terisi_18-22_v3.csv','data_ds_terisi_23-26_v3.csv'):
        path=ROOT/'data'/name
        if not path.exists():raise RuntimeError('Salin dataset V6 ke data/: '+name)
        with path.open(encoding='utf-8-sig',newline='') as f:
            for r in csv.DictReader(f):
                x={dst:(r[src].strip() or None) for src,dst in mapping.items()};x['Angkatan']=int(x['Angkatan']);x['Kelas']=None
                for k,v in list(x.items()):
                    if k.startswith(('IPS_','IPK_','SKS_','Nilai_')) or k=='Jml_MK_Mengulang':
                        try:
                            v=float(v.replace(',','.')) if v is not None else None
                            lim=4 if k.startswith(('IPS_','IPK_')) else 91 if k.startswith('SKS_') else 33 if k=='Jml_MK_Mengulang' else 100
                            if k.startswith('SKS_') and v is not None:v=min(v,91)
                            x[k]=v if v is not None and 0<=v<=lim else None
                        except ValueError:x[k]=None
                    if k.startswith('Status_Semester_') and v:x[k]=v.capitalize()
                for i in range(1,4):x[f'IPK_Semester_{i}']=None;x[f'SKS_Kumulatif_Semester_{i}']=None
                for i in range(1,5):
                    if x[f'Status_Semester_{i}']=='Cuti':
                        x[f'IPS_Semester_{i}']=None
                        for k,sem in MK.items():
                            if sem==i:x[k]=None
                if not x['Dosen_PA']:raise ValueError('PA kosong dalam dataset final')
                rows.append(x)
    if len({x['NIM'] for x in rows})!=len(rows):raise ValueError('NIM duplikat')
    return rows

def create_account(c,role,ref,login=None,password=None):
    if role=='dosen':
        if not c.execute('SELECT 1 FROM students WHERE advisor=?',(ref,)).fetchone():raise ValueError('Dosen tidak ditemukan.')
    elif role=='mahasiswa':
        if not c.execute('SELECT 1 FROM students WHERE nim=?',(ref,)).fetchone():raise ValueError('NIM tidak ditemukan.')
        login=ref
    elif role=='admin':
        ref='Administrator';login=login or 'ADMIN-DEMO'
    else:raise ValueError('Role tidak valid')
    if not login:raise ValueError('ID akun dosen diperlukan.')
    password=password or secrets.token_urlsafe(12)
    if len(password)<10:raise ValueError('Minimal 10 karakter.')
    c.execute('INSERT INTO users(role,login,ref,password) VALUES(?,?,?,?) ON CONFLICT(role,login) DO UPDATE SET password=excluded.password,ref=excluded.ref,must_change=0,local_initial=0,auth_version=users.auth_version+1',(role,login,ref,hash_password(password)));return login,password

def run_predictions(c,rows,m):
    """Rank against the entire cohort, but persist only requested authorized rows.

    Scores are deterministic for this fixed snapshot; edits to model input are disabled.
    """
    from datetime import datetime,timezone
    from collections import defaultdict
    import math
    requested={r['nim'] for r in rows};groups=defaultdict(list)
    for r in c.execute('SELECT * FROM students ORDER BY nim'):
        x=decode(r)
        if not reason(m,x):groups[x['Angkatan']].append((r,probability(m,x)))
    count=0;at=datetime.now(timezone.utc).isoformat(timespec='seconds')
    for group in groups.values():
        group.sort(key=lambda rp:-rp[1]);k=max(1,math.ceil(m['capacity']*len(group)))
        for rank,(r,p) in enumerate(group,1):
            if r['nim'] not in requested:continue
            priority=int(rank<=k);nim=r['nim'];count+=1
            c.execute('UPDATE students SET prediction=?,pred_model=?,pred_at=?,priority=?,risk_rank=? WHERE nim=?',(p,m['id'],at,priority,rank,nim))
            if priority:
                c.execute('INSERT OR IGNORE INTO alerts(nim,advisor,model,risk,created) VALUES(?,?,?,?,?)',(nim,r['advisor'],m['id'],p,at))
                c.execute('UPDATE alerts SET risk=? WHERE nim=? AND model=?',(p,nim,m['id']))
    return count

def ensure_admin(c):
    # Tambahkan akun admin pada database baru maupun lama tanpa mereset akun/data.
    if c.execute("SELECT 1 FROM users WHERE role='admin'").fetchone():return
    login,password=create_account(c,'admin','Administrator','ADMIN-DEMO')
    path=DB.parent/'AKUN_ADMIN.txt'
    path.write_text(f'AKUN ADMIN LOKAL SIMULASI (rahasia; jangan unggah)\nAdmin: {login}\nSandi: {password}\n',encoding='utf-8');os.chmod(path,0o600)
    print('Akun admin dibuat di',path)

def init():
    with connect() as c:
        c.executescript('''CREATE TABLE IF NOT EXISTS students(nim TEXT PRIMARY KEY, advisor TEXT, cohort INTEGER, class TEXT, data TEXT NOT NULL, prediction REAL, pred_model TEXT,pred_at TEXT,priority INTEGER,risk_rank INTEGER);
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,role TEXT NOT NULL,login TEXT NOT NULL,ref TEXT NOT NULL,password TEXT NOT NULL, UNIQUE(role,login));
        CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY,nim TEXT REFERENCES students(nim),advisor TEXT,model TEXT,risk REAL,created TEXT,status TEXT DEFAULT 'Belum ditindaklanjuti',read_at TEXT,UNIQUE(nim,model));
        CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY,nim TEXT REFERENCES students(nim),advisor TEXT,body TEXT,scheduled TEXT,shared INTEGER,created TEXT,read_at TEXT);
        CREATE INDEX IF NOT EXISTS idx_advisor ON students(advisor); CREATE INDEX IF NOT EXISTS idx_notes ON notes(nim);''')
        cols={r['name'] for r in c.execute('PRAGMA table_info(users)')}
        for col in ('must_change','local_initial','auth_version'):
            if col not in cols:c.execute(f'ALTER TABLE users ADD COLUMN {col} INTEGER NOT NULL DEFAULT 0')
        c.execute('CREATE TABLE IF NOT EXISTS login_aliases(role TEXT,alias TEXT COLLATE NOCASE,user_id INTEGER REFERENCES users(id),PRIMARY KEY(role,alias))')
        c.execute('CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY)')
        c.execute('CREATE UNIQUE INDEX IF NOT EXISTS idx_login_case ON users(role,lower(login))')
        c.execute('CREATE UNIQUE INDEX IF NOT EXISTS idx_alias_case ON login_aliases(role,lower(alias))')
        from demo_accounts import provision, CONFIG
        if c.execute('SELECT COUNT(*) FROM students').fetchone()[0]:
            ensure_admin(c);provision(c);return
        expected=('data_ds_terisi_18-22_v3.csv','data_ds_terisi_23-26_v3.csv')
        missing=[name for name in expected if not (ROOT/'data'/name).is_file()]
        if missing:raise RuntimeError('Dataset lokal belum tersedia: '+', '.join(missing)+'. Salin CSV asli ke folder data/ (lihat data/README.md).')
        data=import_rows()
        if not data or not any(x.get('Dosen_PA') for x in data):raise RuntimeError('Dataset kosong atau tidak memiliki Dosen_PA untuk akun demo.')
        c.executemany('INSERT INTO students(nim,advisor,cohort,class,data) VALUES(?,?,?,?,?)',[(x['NIM'],x['Dosen_PA'],x['Angkatan'],x['Kelas'],json.dumps(x,ensure_ascii=False)) for x in data]);m=load_model();run_predictions(c,c.execute('SELECT * FROM students').fetchall(),m)
        # Instalasi V5 baru: tepat akun yang disepakati, tanpa akun legacy tambahan.
        if CONFIG.is_file():
            provision(c);return
        # Akun demo lokal, unik, tanpa NIP palsu yang diklaim resmi.
        advisor=c.execute('SELECT advisor,COUNT(*) n FROM alerts GROUP BY advisor ORDER BY n DESC,advisor LIMIT 1').fetchone()
        if not advisor:advisor=c.execute('SELECT advisor,COUNT(*) n FROM students WHERE advisor IS NOT NULL GROUP BY advisor ORDER BY n DESC LIMIT 1').fetchone()
        pa=advisor['advisor'];student=c.execute('SELECT nim FROM students WHERE advisor=? ORDER BY prediction DESC LIMIT 1',(pa,)).fetchone()['nim']
        l,p=create_account(c,'dosen',pa,'DOSEN-DEMO');l2,p2=create_account(c,'mahasiswa',student)
        path=DB.parent/'AKUN_DEMO.txt';path.write_text(f'AKUN LOKAL SIMULASI (rahasia; jangan unggah)\nDosen: {l}\nSandi: {p}\nDosen PA: {pa}\n\nMahasiswa: {l2}\nSandi: {p2}\n',encoding='utf-8');os.chmod(path,0o600)
        print('Akun demo dibuat di',path)
        ensure_admin(c);provision(c)
