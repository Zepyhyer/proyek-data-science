"""Offline regression suite. Requires local V6 data and config from Full Version."""
import tempfile,os,sys,shutil,json,unittest,sqlite3,hashlib,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
TMP=tempfile.TemporaryDirectory();os.environ.pop('DATABASE_URL',None);os.environ['MONITOR_DB']=str(Path(TMP.name)/'v6.db')
shutil.copy(ROOT/'instance/demo_accounts.local.json',Path(TMP.name)/'demo_accounts.local.json')
from fastapi.testclient import TestClient
from app import app
from db import connect,import_rows,hash_password,verify_password,DB
from model_runtime import load_model,probability,factors,reason
from migrate_v5 import migrate
from storage import postgres_sql
from unittest.mock import patch
H={'accept':'application/json'}
def login(c,role,identity,password):
    r=c.get('/api/',headers=H);return c.post('/api/login',headers=H,data={'csrf':r.json()['csrf'],'role':role,'identity':identity,'password':password})
def get(c,p):return c.get('/api/'+p,headers=H)
def post(c,p,data={}):return c.post('/api/'+p,headers=H,data={'csrf':get(c,'dashboard').json()['csrf'],**data})
class V6(unittest.TestCase):
    def test_model_reproduction(self):
        m=load_model();rows=import_rows();self.assertEqual(len(rows),874);self.assertEqual(len({r['Dosen_PA'] for r in rows}),20);self.assertTrue(all(r['Dosen_PA'] for r in rows));self.assertEqual(len(m['folds']),3)
        self.assertEqual(hashlib.sha256((ROOT/'model/model_lulus_tepat_waktu.joblib').read_bytes()).hexdigest(),m['id'])
        for year,n,mean,top in [(2023,78,.21329757354376228,.9977363535355104),(2024,82,.20233475903976467,.9927207574041699)]:
            vals=sorted((probability(m,r) for r in rows if r['Angkatan']==year and not reason(m,r)),reverse=True);self.assertEqual(len(vals),n);self.assertAlmostEqual(sum(vals)/len(vals),mean,12);self.assertAlmostEqual(vals[0],top,12)
    def test_portals(self):
        with TestClient(app,base_url='http://127.0.0.1:8000') as c:
            with connect() as d:
                self.assertEqual(d.execute('SELECT count(*) FROM users').fetchone()[0],35)
                self.assertEqual(d.execute('SELECT count(*) FROM students WHERE prediction IS NOT NULL').fetchone()[0],160)
                self.assertEqual(d.execute('SELECT count(*) FROM alerts').fetchone()[0],33)
                self.assertEqual(d.execute('SELECT count(*) FROM students WHERE cohort NOT IN (2023,2024) AND prediction IS NOT NULL').fetchone()[0],0)
                cfg=json.loads((DB.parent/'demo_accounts.local.json').read_text());self.assertEqual({r[0] for r in d.execute("SELECT ref FROM users WHERE role='mahasiswa'")},{nim for a in cfg['student_accounts'].values() for nim in a});nim=cfg['priority_students']['RIZAL'];foreign=cfg['priority_students']['STATIS']
            r=login(c,'admin','admin','admin');self.assertEqual(r.json()['u']['role'],'admin');self.assertEqual(r.json()['overall']['risk'],33)
            self.assertAlmostEqual(r.json()['overall']['estimated_rate'],.7923208688895366,12)
            for p in ['dashboard','dosen','mahasiswa','monitoring','prediksi','peringatan','bimbingan','laporan','pengguna','pengaturan','panduan','detail/'+nim]:
                self.assertEqual(get(c,p).status_code,200,p);self.assertEqual(c.get('/'+p).status_code,200,p)
            self.assertEqual(post(c,'predict').status_code,200)
            self.assertEqual(post(c,'assistant/query',{'q':'Tingkat prediksi kelulusan angkatan 2024'}).status_code,200)
            self.assertEqual(post(c,'assistant/query',{'q':'Jalankan prediksi angkatan 2024'}).json()['action']['year'],'2024')
            self.assertEqual(c.get('/export').status_code,200);post(c,'logout')
            r=login(c,'dosen',cfg['nip']['RIZAL'],'12345');self.assertEqual(r.json()['u']['role'],'dosen')
            self.assertEqual(get(c,'detail/'+foreign).status_code,404);self.assertEqual(get(c,'pengguna').status_code,403)
            self.assertEqual(post(c,'note/'+foreign,{'body':'no'}).status_code,404)
            self.assertEqual(post(c,'note/'+nim,{'body':'catatan privat'}).status_code,200)
            self.assertEqual(post(c,'note/'+nim,{'body':'catatan dibagikan','shared':'yes'}).status_code,200)
            before=get(c,'detail/'+nim).json()['s']['risk_rank'];post(c,'predict',{'nim':nim});self.assertEqual(get(c,'detail/'+nim).json()['s']['risk_rank'],before)
            self.assertEqual(post(c,'assistant/query',{'q':foreign}).json()['items'],[])
            for p in ['dashboard','mahasiswa','monitoring','prediksi','peringatan','bimbingan','laporan','pengaturan','notifikasi','panduan','detail/'+nim]:self.assertEqual(get(c,p).status_code,200,p)
            post(c,'logout');r=login(c,'mahasiswa',nim,nim);self.assertEqual(r.json()['u']['role'],'mahasiswa')
            for p in ['dashboard','profil','monitoring','nilai','prediksi','bimbingan','pengaturan','notifikasi','panduan','detail/'+nim]:self.assertEqual(get(c,p).status_code,200,p)
            self.assertNotIn('catatan privat',get(c,'bimbingan').text);self.assertIn('catatan dibagikan',get(c,'bimbingan').text);self.assertEqual(get(c,'detail/'+foreign).status_code,404);self.assertEqual(post(c,'predict').status_code,403)
            self.assertEqual(c.post('/api/password',headers=H,data={'csrf':'bad'}).status_code,403)
            self.assertEqual(post(c,'password',{'old':nim,'new':'SandiUjiBaru#2026','confirm':'SandiUjiBaru#2026'}).status_code,200)
            post(c,'logout');self.assertEqual(login(c,'mahasiswa',nim,'SandiUjiBaru#2026').json()['u']['role'],'mahasiswa');post(c,'logout')
        with TestClient(app,base_url='https://demo.example') as c:
            self.assertIsNone(login(c,'admin','admin','admin').json()['u'])
            with patch.dict(os.environ,{'MONITOR_DEMO_ONLINE':'1'}):self.assertEqual(login(c,'admin','admin','admin').json()['u']['role'],'admin')
    def test_sql_translation(self):
        s,n=postgres_sql('SELECT * FROM users WHERE role=? AND login=? COLLATE NOCASE');self.assertIn('lower(login)=lower(:p1)',s);self.assertEqual(n,2)
        s,n=postgres_sql('INSERT OR IGNORE INTO alerts(nim,advisor) VALUES(?,?)');self.assertIn('ON CONFLICT DO NOTHING',s);self.assertEqual(n,2)
        self.assertIn('GENERATED BY DEFAULT AS IDENTITY',postgres_sql('CREATE TABLE users(id INTEGER PRIMARY KEY)')[0])
    def test_z_migration(self):
        # Build a V5-compatible fixture with one matched and one unmatched identity.
        from db import init
        init();src=Path(TMP.name)/'old.db';con=sqlite3.connect(src)
        con.executescript('CREATE TABLE students(nim TEXT,data TEXT);CREATE TABLE users(id INTEGER,role TEXT,login TEXT,ref TEXT,password TEXT,must_change INTEGER,local_initial INTEGER,auth_version INTEGER);CREATE TABLE login_aliases(role TEXT,alias TEXT,user_id INTEGER);CREATE TABLE notes(id INTEGER,nim TEXT,advisor TEXT,body TEXT,scheduled TEXT,shared INTEGER,created TEXT,read_at TEXT);')
        with connect() as d:
            r=d.execute("SELECT * FROM students WHERE nim IN (SELECT ref FROM users WHERE role='mahasiswa') ORDER BY nim LIMIT 1").fetchone();nim=r['nim'];advisor=r['advisor'];data=r['data']
        con.execute('INSERT INTO students VALUES(?,?)',(nim,data));con.execute('INSERT INTO students VALUES(?,?)',('MISSING',json.dumps({'Nama_Mahasiswa':'Fixture'})))
        pw=hash_password('migrated-test-password');con.execute('INSERT INTO users VALUES(?,?,?,?,?,?,?,?)',(1,'mahasiswa',nim,nim,pw,0,0,3));con.execute('INSERT INTO users VALUES(?,?,?,?,?,?,?,?)',(2,'mahasiswa','MISSING','MISSING',pw,0,0,0));con.execute('INSERT INTO notes VALUES(?,?,?,?,?,?,?,?)',(1,nim,advisor,'Migrated fixture note',None,1,'2026-12-15',None));con.commit();con.close();sha=hashlib.sha256(src.read_bytes()).hexdigest()
        report=migrate(src);self.assertEqual(report['akun_dipertahankan'],1);self.assertEqual(report['catatan_dipertahankan'],1);self.assertEqual(len(report['akun_perlu_rekonsiliasi']),1);self.assertEqual(hashlib.sha256(src.read_bytes()).hexdigest(),sha)
        with connect() as d:self.assertTrue(verify_password('migrated-test-password',d.execute('SELECT password FROM users WHERE login=?',(nim,)).fetchone()[0]));self.assertEqual(d.execute('SELECT count(*) FROM notes WHERE body=?',('Migrated fixture note',)).fetchone()[0],1)
if __name__=='__main__':unittest.main()
