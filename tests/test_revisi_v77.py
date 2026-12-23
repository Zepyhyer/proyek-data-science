"""V7.7 acceptance: private self-prediction, persisted names, profile, immediate completion, reset."""
import os,sys,tempfile,re,json
from pathlib import Path
from datetime import timedelta
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
with tempfile.TemporaryDirectory(prefix='uho-v77-') as tmp:
    os.environ['MONITOR_DB']=str(Path(tmp)/'test.db')
    os.environ['MONITOR_TEST_FIXTURES']='1'
    os.environ.pop('DATABASE_URL',None)
    import app as portal
    from backend.app.core import database as db
    from fastapi.testclient import TestClient
    count=0
    def check(ok,label):
        global count
        assert ok,label
        count+=1;print('PASS',label,flush=True)
    def get(c,p):
        r=c.get('/api'+p);assert r.status_code==200,(p,r.status_code,r.text[:200]);return r.json()
    def post(c,p,body,csrf_page='/dashboard'):
        return c.post('/api'+p,data={'csrf':get(c,csrf_page)['csrf'],**body},follow_redirects=False)
    def login(c,role,id,pw):
        p='/kajur/login' if role=='kajur' else '/login'
        return post(c,p,{'role':role,'identity':id,'password':pw},p)
    with TestClient(portal.app,base_url='http://localhost') as root:
        creds=re.findall(r'(admin|kajur|dosen|mahasiswa): ([^\n]+)\nSandi: ([^\n]+)',(db.DB.parent/'AKUN_DEMO.txt').read_text())
        clients=[]
        for role,id,pw in creds:
            c=TestClient(portal.app,base_url='http://localhost')
            assert login(c,role,id,pw).status_code==303;clients.append(c)
        admin,kajur,pa,student,outsider=clients[:5]
        s=get(student,'/prediksi')['s'];nim=s['NIM'];uid=get(student,'/dashboard')['u']['id']
        scenario=dict(mode='student',nim=nim,angkatan=s['Angkatan'],ipk_sem4=3.84,sks_kumulatif_sem4=91,jml_mk_mengulang=0,n_cuti=0,jumlah_prestasi=0)
        check(post(student,'/predict/manual',scenario).status_code==200,'Simulasi sendiri berhasil')
        check(post(student,'/predict/manual',dict(scenario,mode='cohort')).status_code==403,'Akses simulasi angkatan oleh mahasiswa ditolak di API')
        check(post(admin,'/predict/manual',dict(scenario,mode='cohort')).status_code==200,'Admin dapat menyimulasikan angkatan')
        check(post(pa,'/predict/manual',dict(scenario,mode='cohort')).status_code==200,'Dosen dapat menyimulasikan angkatan')
        check(post(kajur,'/predict/manual',dict(scenario,mode='cohort')).status_code==200,'Kajur dapat menyimulasikan angkatan')
        form=dict(kind='prestasi',title='Lomba uji verifikasi',category='Akademik',level='Provinsi',result='Juara 1',semester=5,period='2026',evidence='Bukti pengujian lokal')
        assert post(student,'/prestasi/add',form).status_code==303
        aid=next(x['id'] for x in get(student,'/prestasi')['achievements'] if x['title']==form['title'])
        check(not any(x['id']==aid for x in get(student,'/profil')['profile_achievements']),'Prestasi belum terverifikasi tidak muncul di profil')
        check(post(pa,'/prestasi/'+aid+'/verify',{'action':'approve'}).status_code==303,'Dosen verifikasi prestasi')
        check(any(x['id']==aid and x['result']=='Juara 1' for x in get(student,'/profil')['profile_achievements']),'Capaian terverifikasi muncul di profil sendiri')
        check(not any(x['id']==aid for x in get(outsider,'/profil')['profile_achievements']),'Profil mahasiswa lain tidak bocor')
        with db.connect() as c:
            n=c.execute('SELECT COUNT(*) FROM achievement_seed_metadata').fetchone()[0]
            check(n==214,'214 ID prestasi unik memiliki metadata persisten (215 baris sumber termasuk duplikat)')
            check(c.execute("SELECT COUNT(*) FROM achievement_seed_metadata WHERE source_note LIKE 'Ilustrasi penelitian%'").fetchone()[0]==n,'Asal nama simulasi dicatat')
        future=(db.now()+timedelta(days=5)).date().isoformat()
        for i in range(4):
            topic='Uji kartu '+str(i+1)
            assert post(student,'/bimbingan/request',{'date':future,'time':f'{9+i:02d}:00','topic':topic}).status_code==303
            m=next(x for x in get(student,'/bimbingan')['appointments'] if x['topic']==topic)
            path='/bimbingan/'+m['id']+'/action'
            assert post(pa,path,{'action':'approve'}).status_code==303
            check(post(pa,path,{'action':'complete'}).status_code==303,f'Dosen selesaikan sesi {i+1} tanpa menunggu')
            check(next(x for x in get(student,'/bimbingan')['appointments'] if x['id']==m['id'])['demo']==1,'Sesi sebelum waktu selesai ditandai simulasi')
        conf=next(x for x in get(student,'/konfirmasi')['confirm'] if x['state']=='Menunggu Kajur')
        cid=conf['id']
        check(student.get('/konfirmasi/'+cid+'/pdf').status_code==409,'PDF terkunci sebelum keputusan Kajur')
        check(post(kajur,'/konfirmasi/'+cid+'/decision',{'action':'confirm'}).status_code==303,'Kajur menyetujui empat sesi')
        pdf=student.get('/konfirmasi/'+cid+'/pdf')
        check(pdf.status_code==200 and pdf.content.startswith(b'%PDF'),'Mahasiswa unduh kartu A4')
        if os.environ.get('UHO77_TEST_PDF'):Path(os.environ['UHO77_TEST_PDF']).write_bytes(pdf.content)
        oldpw=creds[3][2]
        r=post(admin,f'/pengguna/{uid}/reset',{'confirm':'yes'})
        check(r.status_code==200 and r.json()['generated']['kind']=='reset','Reset menghasilkan kredensial baru dengan status reset')
        result=r.json()['generated'];check(result['login']==nim and result['password']!=oldpw,'Username tetap, password baru berbeda')
        check(student.get('/api/dashboard',follow_redirects=False).status_code==303,'Sesi lama dinonaktifkan')
        fresh=TestClient(portal.app,base_url='http://localhost')
        check(login(fresh,'mahasiswa',nim,oldpw).status_code==200,'Password lama ditolak')
        check(login(fresh,'mahasiswa',nim,result['password']).status_code==303,'Password baru diterima')
        check(len(get(fresh,'/bimbingan')['appointments'])==4,'Reset mempertahankan riwayat bimbingan')
        check(any(x['id']==aid for x in get(fresh,'/profil')['profile_achievements']),'Reset mempertahankan prestasi profil')
        print(f'SELURUH {count} PEMERIKSAAN REVISI V7.7 LULUS',flush=True)
