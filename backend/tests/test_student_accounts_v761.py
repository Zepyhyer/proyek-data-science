"""Verify requested V7.6.1 accounts, upgrade, and password preservation."""
from pathlib import Path
import os,sys,tempfile,json
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
with tempfile.TemporaryDirectory(prefix='uho-v761-test-') as tmp:
    os.environ['MONITOR_DB']=str(Path(tmp)/'test.db')
    os.environ.pop('DATABASE_URL',None)
    os.environ.pop('MONITOR_TEST_FIXTURES',None)
    import app as portal
    from backend.app.core import database as db
    from fastapi.testclient import TestClient
    checks=0
    def check(condition,label):
        global checks
        assert condition,label
        checks+=1;print('PASS',label,flush=True)
    def login(client,nim,password):
        csrf=client.get('/api/login').json()['csrf']
        return client.post('/api/login',data={'csrf':csrf,'role':'mahasiswa','identity':nim,'password':password},follow_redirects=False)
    with TestClient(portal.app,base_url='http://localhost') as root:
        with db.connect() as c:
            check(c.execute('SELECT count(*) FROM users').fetchone()[0]==125,'Fresh database: 125 accounts (including 60 2024 students and 24 NIP lecturers)')
            seed=json.loads(db.LEGACY_ACCOUNTS.read_text())['users']
            before={r['login']:r['password'] for r in c.execute('SELECT login,password FROM users')}
            check(all(before[r['login']]==r['password'] for r in seed),'All 35 original password hashes unchanged')
            check(c.execute('SELECT count(*) FROM students').fetchone()[0]==874,'874 students unchanged')
        for nim,name in db.EXTRA_STUDENT_ACCOUNTS.items():
            client=TestClient(portal.app,base_url='http://localhost')
            r=login(client,nim,nim)
            check(r.status_code==303,'New local login: '+nim)
            d=client.get('/api/dashboard').json()
            check(d['u']['login']==nim and d['u']['role']=='mahasiswa' and d['s']['NIM']==nim and d['s']['Nama_Mahasiswa'].upper()==name,'Correct student dashboard: '+nim)
            client.close()
        os.environ['MONITOR_DEMO_ONLINE']='1'
        for url,headers in [('http://example.test',{}),('http://localhost',{'x-forwarded-for':'198.51.100.5'})]:
            r=login(TestClient(portal.app,base_url=url,headers=headers),next(iter(db.EXTRA_STUDENT_ACCOUNTS)),next(iter(db.EXTRA_STUDENT_ACCOUNTS)))
            check(r.status_code==200 and r.json().get('u') is None,'Default NIM password blocked outside local access even in online demo mode')
        os.environ.pop('MONITOR_DEMO_ONLINE',None)
        # Simulate an existing V7.6 database with four accounts still absent,
        # one of the five already created and personalized, and existing user data.
        target=next(iter(db.EXTRA_STUDENT_ACCOUNTS))
        custom=db.hash_password('Personal-test-only-2026!')
        with db.connect() as c:
            for nim in db.EXTRA_STUDENT_ACCOUNTS:
                if nim!=target:c.execute("DELETE FROM users WHERE role='mahasiswa' AND ref=?",(nim,))
            c.execute("UPDATE users SET password=?,local_initial=0 WHERE role='mahasiswa' AND ref=?",(custom,target))
            c.execute("INSERT INTO profiles(nim,phone) VALUES(?,?)",(target,'test-phone'))
            old_users={r['id']:dict(r) for r in c.execute('SELECT * FROM users')}
            old_students=[dict(r) for r in c.execute('SELECT * FROM students ORDER BY nim')]
        db.init()
        with db.connect() as c:
            check(c.execute('SELECT count(*) FROM users').fetchone()[0]==125,'Upgrade adds only the missing four accounts')
            new_users={r['id']:dict(r) for r in c.execute('SELECT * FROM users')}
            check(all(new_users[i]==row for i,row in old_users.items()),'Original user IDs, hashes, and personalized account preserved')
            check([dict(r) for r in c.execute('SELECT * FROM students ORDER BY nim')]==old_students,'Upgrade does not modify student records or prediction data')
            check(c.execute('SELECT phone FROM profiles WHERE nim=?',(target,)).fetchone()[0]=='test-phone','Saved profile retained')
        db.init()
        with db.connect() as c:
            check({r['id']:dict(r) for r in c.execute('SELECT * FROM users')}==new_users,'Restart is idempotent')
    print(f'SELURUH {checks} PEMERIKSAAN AKUN V7.6.1 LULUS',flush=True)
