"""API integration tests with the exact contract used by React; isolated DB."""
import os,sys,tempfile,re,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
with tempfile.TemporaryDirectory(prefix='uho-v74-react-') as tmp:
    os.environ['MONITOR_DB']=str(Path(tmp)/'test.db')
    os.environ.pop('DATABASE_URL',None)
    os.environ["MONITOR_TEST_FIXTURES"]="1"
    import app as portal
    from backend.app.core import database as db
    from fastapi.testclient import TestClient
    from PIL import Image
    from io import BytesIO
    count=0
    def check(x,label):
        global count
        assert x,label
        count+=1;print('PASS',label,flush=True)
    payloads=[]
    with TestClient(portal.app,base_url='http://localhost') as first:
        html=first.get('/')
        check('id="root"' in html.text and '/assets/' in html.text,'Root serves original React shell')
        built=re.search(r'src="(/assets/[^"]+)"',html.text)[1]
        check(first.get(built).status_code==200,'Compiled React asset serves')
        check(first.get('/static/motion-v61.css').status_code==200,'Original animation stylesheet serves')
        creds=re.findall(r'(admin|kajur|dosen|mahasiswa): ([^\n]+)\nSandi: ([^\n]+)',(db.DB.parent/'AKUN_DEMO.txt').read_text())
        clients={}
        def get(c,path):
            r=c.get('/api'+path)
            assert r.status_code==200,(path,r.status_code,r.text[:500])
            d=r.json();payloads.append({'path':path,'d':d})
            return d
        def post(c,path,data={},files=None,follow=True):
            csrf=get(c,'/kajur/login' if path=='/kajur/login' else '/dashboard')['csrf']
            return c.post('/api'+path,data={'csrf':csrf,**data},files=files,follow_redirects=follow)
        check(get(first,'/login')['page']=='login','Main login JSON')
        check(get(first,'/kajur/login')['kajur_login'],'Separate Kajur login JSON')
        for ix,(role,login,pw) in enumerate(creds):
            c=first if ix==0 else TestClient(portal.app,base_url='http://localhost')
            path='/kajur/login' if role=='kajur' else '/login'
            t=get(c,path)['csrf']
            r=c.post('/api'+path,data={'csrf':t,'role':role,'identity':login,'password':pw})
            check(r.status_code==200 and r.json()['u']['role']==role,'React sign-in '+role)
            d=r.json();payloads.append({'path':'/dashboard','d':d})
            clients[role+str(ix)]=(login,c)
            for page,_,_ in portal.NAV[role]:
                d=get(c,'/'+page)
                check(d['page']==page and d['u']['role']==role,'React page '+role+'/'+page)
            d=get(c,'/notifikasi');check('alerts' in d,'Notifications '+role)
            if role=='mahasiswa':nim=login
            else:
                with db.connect() as conn:nim=db.student_rows(conn)[0]['nim']
                if role=='dosen':
                    with db.connect() as conn:nim=db.student_rows(conn,'WHERE advisor=?',(d['u']['ref'],))[0]['nim']
            detail=get(c,'/detail/'+nim)
            check(detail['s']['NIM']==nim and isinstance(detail['s']['prediction'],dict),'Detail contract '+role)
            r=post(c,'/assistant/query',{'q':'Estimasi lama studi angkatan 2024' if role!='mahasiswa' else 'Prediksi saya'})
            check(r.status_code==200 and 'message' in r.json(),'Assistant '+role)
        _,admin=clients['admin0'];_,kajur=clients['kajur1'];_,pa=clients['dosen2'];nim,m=clients['mahasiswa3']
        d=get(admin,'/prediksi')
        check(d['overall']['predicted']==160 and d['overall']['mean_months']>0 and 'estimated_rate' not in d['overall'],'Duration aggregate without probability')
        check(get(admin,'/mahasiswa?advisor=missing')['total_filtered']==338,'PA filter NaN')
        check(get(admin,'/prediksi?status=Melebihi%20ambang')['total_filtered']==28,'Threshold filter')
        check(get(admin,'/monitoring?sem=2&condition=missing')['sem']==2,'Semester filter')
        d=get(m,'/prediksi');check(d['s']['prediction']['lama_studi_perkiraan_bulan'] is not None,'Student duration')
        photo=BytesIO();Image.new('RGB',(12,12),'blue').save(photo,'PNG')
        r=post(m,'/profil',{'phone':'0812345678','email':'uji@example.test','bio':'Uji React'},files={'photo':('avatar.png',photo.getvalue(),'image/png')})
        check(r.status_code==200 and r.json()['profile']['photo_type']=='image/jpeg','React multipart profile')
        payloads.append({'path':'/profil','d':r.json()})
        check(m.get('/profile-file/'+nim+'/photo').status_code==200,'Photo served with authorization')
        # Mutations run through the same JSON API and redirects used by React.
        _,m1=clients['mahasiswa6'];_,m2=clients['mahasiswa7']
        pa_name=get(pa,'/dashboard')['u']['ref']
        d=get(m1,'/pa');check(d['current']['pembimbing_akademik'] is None,'PA starts NaN')
        r=post(m1,'/pa/request',{'advisor':pa_name,'reason':'Uji pengajuan React'})
        check(r.status_code==200 and r.json()['pending_count']==1,'Student submits PA via React API')
        rq=r.json()['pa_requests'][0]['id'];payloads.append({'path':'/pa','d':r.json()})
        check(get(pa,'/pa')['pa_requests'][0]['id']==rq,'PA receives request')
        r=post(pa,'/pa/'+rq+'/decision',{'action':'approve'})
        check(r.status_code==200 and get(m1,'/pa')['current']['pembimbing_akademik']==pa_name,'Student PA assigned after approval')
        d=get(pa,'/pa?q='+clients['mahasiswa7'][0]);check(d['candidate_count']==1,'PA searches unassigned student')
        r=post(pa,'/pa/request',{'nim':clients['mahasiswa7'][0],'reason':'Undangan React'})
        check(r.status_code==200,'PA submits invitation')
        rq=get(m2,'/pa')['pa_requests'][0]['id'];r=post(m2,'/pa/'+rq+'/decision',{'action':'approve'})
        check(r.status_code==200 and r.json()['current']['pembimbing_akademik']==pa_name,'Student accepts PA invitation')
        from datetime import timedelta
        from unittest.mock import patch
        clock=portal.now()
        for i in range(4):
            start=clock+timedelta(days=1);end=start+timedelta(hours=1)
            with patch.object(portal,'now',return_value=clock):
                r=post(m,'/bimbingan/request',{'start':start.strftime('%Y-%m-%dT%H:%M'),'end':end.strftime('%Y-%m-%dT%H:%M'),'topic':'Uji sesi '+str(i+1)})
                check(r.status_code==200 and r.json()['appointments'][0]['state']=='Menunggu PA','React request appointment '+str(i+1))
                mid=r.json()['appointments'][0]['id'];payloads.append({'path':'/bimbingan','d':r.json()})
                r=post(pa,'/bimbingan/'+mid+'/action',{'action':'approve'})
                check(r.status_code==200,'React approves appointment '+str(i+1))
            clock=end+timedelta(minutes=5)
            with patch.object(portal,'now',return_value=clock):
                r=post(pa,'/bimbingan/'+mid+'/action',{'action':'complete'})
                check(r.status_code==200,'React completes appointment '+str(i+1))
        d=get(kajur,'/konfirmasi');conf=next(c for c in d['confirm'] if c['nim']==nim)
        check(conf['state']=='Menunggu Kajur' and len(conf['sessions'])==4,'Four completed sessions delivered to Kajur')
        r=post(kajur,'/konfirmasi/'+conf['id']+'/decision',{'action':'confirm'})
        check(r.status_code==200,'React confirms four sessions')
        check(m.get('/konfirmasi/'+conf['id']+'/pdf').content.startswith(b'%PDF-'),'Authorized student PDF')
        d=get(m,'/konfirmasi');check(d['confirm'][0]['state']=='Disetujui Kajur','Confirmation visible in React')
        payload={'kind':'prestasi','title':'Lomba uji React','category':'Akademik','level':'Universitas','result':'Juara uji React','semester':'2','evidence':'BUKTI-REACT-001'}
        before=get(m,'/prediksi')['s']['jumlah_prestasi']
        r=post(m,'/prestasi/add',payload);check(r.status_code==200,'React submits achievement')
        aid=next(a['id'] for a in r.json()['achievements'] if a['title']==payload['title'])
        payloads.append({'path':'/prestasi','d':r.json()})
        r=post(pa,'/prestasi/'+aid+'/verify',{'action':'approve'});check(r.status_code==200,'React verifies achievement')
        check(get(m,'/prediksi')['s']['jumlah_prestasi']==before+1,'Verified achievement changes model input')
        check(post(m,'/read-notifications').status_code==200,'Mark notifications through API')
        check(get(m,'/notifikasi')['unread']==0,'Read notifications persisted')
        check(post(admin,'/topik3/import',follow=False).status_code in (404,405),'Topic 3 import absent')
        check(m.get('/api/audit').status_code==403,'Student cannot access audit')
        check(post(kajur,'/logout').json()['kajur_login'],'Kajur logout returns separate page')
        check(post(m,'/logout').json()['page']=='login','Student logout')
    outfile=os.environ.get('REACT_TEST_PAYLOADS')
    if outfile:Path(outfile).write_text(json.dumps(payloads,ensure_ascii=False),encoding='utf-8')
    print(f'SELURUH {count} PEMERIKSAAN API REACT LULUS',flush=True)
