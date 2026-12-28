"""Cross-topic consistency and authorization checks, run in fresh SQLite."""
import json, tempfile, os, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
os.environ['MONITOR_DB']=str(Path(tempfile.mkdtemp())/'portal-v8.db')
os.environ.pop('DATABASE_URL',None)
os.environ.pop('MONITOR_TEST_FIXTURES',None)
from fastapi.testclient import TestClient
import app
from backend.app.core.database import connect,student_rows
from backend.app.modules.tugas_akhir.service import store
from backend.app.modules.riset.router import _get_services
from backend.app.shared.alerts import TOPIC_LINKS
ROOT=Path(__file__).resolve().parents[2]
credentials={}
for line in (ROOT/'AKUN_UJI_LOKAL.txt').read_text().splitlines():
 parts=[x.strip() for x in line.split('|')]
 if len(parts)>=4 and parts[0].lower() in ('mahasiswa','admin','kajur','dosen'):credentials.setdefault(parts[0].lower(),[]).append((parts[1],parts[2]))
def login(client,role,identity):
 path='/kajur/login' if role=='kajur' else '/login'
 t=client.get('/api'+path).json()['csrf']
 r=client.post('/api'+path,data={'role':role,'identity':identity[0],'password':identity[1],'csrf':t})
 assert r.status_code==200 and r.json()['u']['role']==role
 return r.json()['csrf']
with TestClient(app.app,base_url='http://localhost') as st:
 admin=TestClient(app.app,base_url='http://localhost');lect=TestClient(app.app,base_url='http://localhost');other=TestClient(app.app,base_url='http://localhost')
 target=next(x for x in credentials['mahasiswa'] if x[0]=='E1E124001')
 t=login(st,'mahasiswa',target);t2=login(other,'mahasiswa',next(x for x in credentials['mahasiswa'] if x[0]=='E1E124002'))
 a=login(admin,'admin',credentials['admin'][0]);l=login(lect,'dosen',credentials['dosen'][0])
 with connect() as c:
  src={x['nim']:x for x in student_rows(c,operational=False)}
  op={x['nim']:x for x in student_rows(c)}
  marked=[dict(x) for x in c.execute("SELECT * FROM topik1_kelulusan WHERE oleh='Simulasi integrasi V8'")]
  assert marked and all(op[r['nim']]['status_mahasiswa']=='lulus' and src[r['nim']]['status_mahasiswa'] in ('aktif','lulus') for r in marked)
  ta={r['nim']:r for r in store().scoped_monitor('admin','')}
  assert all(ta[r['nim']]['tahap']=='Wisuda' for r in marked)
  assert all(op[k]['status_mahasiswa']!='aktif' for k,v in ta.items() if v['tahap']=='Wisuda' and k in op and op[k]['status_mahasiswa']!='do')
  assert c.execute("SELECT COUNT(*) AS n FROM users").fetchone()['n']==125
 print('PASS source/operational graduation isolation, 125 accounts')
 # Role access, dashboard summaries and assistant for all topics.
 for client,csrf in ((st,t),(admin,a),(lect,l)):
  dashboard=client.get('/api/dashboard').json()
  assert len(dashboard['topic_cards'])==5
  for i in range(1,6):
   r=client.post('/api/assistant/query',data={'csrf':csrf,'q':'Topik '+str(i),'page':'dashboard'})
   assert r.status_code==200,(i,r.text)
   assert r.json()['items'],(i,r.json())
  assert client.get('/api/peringatan?topic=5').status_code==200
 print('PASS dashboard and assistant in five topics for three roles; topic filters')
 assert st.post('/api/assistant/query',data={'csrf':t,'q':'Topik 3 E1E124002'}).json()['items']==[]
 # Saved high similarity is account-specific and not plagiarism judgment.
 repo,_=_get_services()
 title=next(str(v) for v in repo.ta_df['judul_asli'] if isinstance(v,str) and len(v)>10)
 r=st.post('/api/topik4/kemiripan',headers={'x-csrf-token':t},json={'judul':title,'abstrak':'','top_k':5})
 assert r.status_code==200
 with connect() as c:
  assert c.execute("SELECT COUNT(*) AS n FROM portal_title_checks WHERE nim=?",(target[0],)).fetchone()['n']==1
  check=c.execute("SELECT * FROM portal_title_checks WHERE nim=?",(target[0],)).fetchone()
  assert check['score']>=check['threshold'],dict(check)
 r=st.get('/api/peringatan?topic=4').json();assert any(x['topic']==4 for x in r['alerts'])
 assert not other.get('/api/peringatan?topic=4').json()['alerts']
 assert st.post('/api/alert/'+r['alerts'][0]['id'],data={'csrf':t,'status':'Sudah ditindaklanjuti'}).status_code==403
 print('PASS persisted similarity and role isolation')
 r=st.get('/api/peringatan?topic=5').json();assert r['alerts'] and all(x['topic']==5 for x in r['alerts'])
 assignment=st.get('/api/edom-isi').json()['edom_assignments'][0]
 data={'csrf':t,'assignment':assignment['id'],**{'q'+str(i):'4' for i in range(15)}}
 assert st.post('/api/edom/submit',data=data).status_code==200
 assert not st.get('/api/peringatan?topic=5').json()['alerts']
 with connect() as c:
  cols=[r['name'] for r in c.execute('PRAGMA table_info(edom_responses)')];assert 'nim' not in cols and 'assignment' not in cols
 print('PASS EDOM warning auto-resolution and response anonymity')
 assert st.post('/api/read-notifications',data={'csrf':t}).status_code==200
 assert st.get('/api/notifikasi').json()['unread']==0
 print('PASS unified notification badge')
