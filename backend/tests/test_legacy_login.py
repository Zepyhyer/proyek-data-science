"""Verify the old local accounts from the supplied AKUN_LOGIN_V6.txt.
Usage: python tests/test_legacy_login.py path/to/AKUN_LOGIN_V6.txt
The input is not bundled and passwords are never printed.
"""
from pathlib import Path
import os,sys,re,json,tempfile
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
source=Path(sys.argv[1])
rows=[line.split(' | ') for line in source.read_text(encoding='utf-8-sig').splitlines() if line.startswith(('admin |','dosen |','mahasiswa |'))]
if source.name=="AKUN_UJI_LOKAL.txt":rows=rows[:35]
assert len(rows)==35
with tempfile.TemporaryDirectory(prefix='uho-v741-legacy-') as tmp:
    os.environ['MONITOR_DB']=str(Path(tmp)/'test.db')
    os.environ.pop('DATABASE_URL',None)
    os.environ.pop('MONITOR_TEST_FIXTURES',None)
    import app as portal
    from backend.app.core import database as db
    from fastapi.testclient import TestClient
    count=0
    def check(ok,label):
        global count
        assert ok,label
        count+=1;print('PASS',label,flush=True)
    def login(client,role,identity,pw,path='/login'):
        d=client.get('/api'+path).json()
        return client.post('/api'+path,data={'csrf':d['csrf'],'role':role,'identity':identity,'password':pw},follow_redirects=False)
    with TestClient(portal.app,base_url='http://localhost') as c:
        with db.connect() as conn:
            users=[dict(r) for r in conn.execute('SELECT * FROM users')]
            check(len(users)==125,'35 legacy accounts, one Kajur, five additional students, 60 2024 students, and 24 NIP lecturers')
            check(len(conn.execute('SELECT * FROM login_aliases').fetchall())==7,'All seven NIP aliases')
            check(len(db.student_rows(conn))==874,'Revised dataset still 874 students')
            check(sum(s['pembimbing_akademik'] is None for s in db.student_rows(conn))==338,'338 missing PA retained')
            seed=json.loads(db.LEGACY_ACCOUNTS.read_text())
            truth={(r['role'],r['login']):r for r in users}
            check(all(truth[(r['role'],r['login'])]['password']==r['password'] and truth[(r['role'],r['login'])]['local_initial']==1 for r in seed['users']),'Legacy password hashes unchanged; initial accounts local-only')
        for i,row in enumerate(rows,1):
            role,name,pw=row[:3]
            with TestClient(portal.app,base_url='http://localhost') as client:
                # No lifespan here: database is initialized by outer client.
                r=login(client,role,name,pw)
                check(r.status_code==303 and r.headers['location']=='/api/dashboard',f'Legacy login #{i} ({role})')
                d=client.get('/api/dashboard').json()
                check(d['u']['login']==name and d['u']['role']==role,f'Correct identity and role #{i}')
                if role=='dosen':
                    nip=row[-1].removeprefix('NIP ').strip()
                    with TestClient(portal.app,base_url='http://localhost') as alternate:
                        r=login(alternate,role,nip,pw)
                        check(r.status_code==303 and alternate.get('/api/dashboard').json()['u']['login']==name,'NIP aliases same lecturer account')
        cred=(db.DB.parent/'AKUN_DEMO.txt').read_text()
        kajur=re.search(r'kajur: (.*?)\nSandi: (.*?)\n',cred)
        check(kajur is not None and kajur[1]=='kajur' and kajur[2]=='kajur','Kajur uses requested local credentials')
        with TestClient(portal.app,base_url='http://localhost') as k:
            r=login(k,'kajur',kajur[1],kajur[2],'/kajur/login')
            check(r.status_code==303 and k.get('/api/dashboard').json()['u']['role']=='kajur','New Kajur via separate portal')
        with TestClient(portal.app,base_url='http://localhost') as bad:
            check(login(bad,'admin',rows[0][1],'wrong password').status_code==200,'Wrong password rejected')
            check(login(bad,'kajur',kajur[1],kajur[2],'/login').status_code==403,'Kajur not accepted on standard login')
        with TestClient(portal.app,base_url='http://external.test') as remote:
            r=login(remote,'admin',rows[0][1],rows[0][2])
            check(r.status_code==200 and 'u' in r.json() and r.json()['u'] is None,'Weak legacy credentials refused outside localhost')
        db.init()
        with db.connect() as conn:
            check(conn.execute('SELECT count(*) FROM users').fetchone()[0]==125,'Restart does not duplicate or reset accounts')
        check((db.DB.parent/'AKUN_DEMO.txt').read_text()==cred,'Kajur password remains stable after restart')
        print(f'SELURUH {count} PEMERIKSAAN AKUN V6 LULUS',flush=True)
