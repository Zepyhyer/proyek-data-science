"""V7.6 regression: role permissions, manual scenarios, illustrative data and QR approval."""
import os,sys,tempfile,re,io,json
from pathlib import Path
from datetime import timedelta
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
with tempfile.TemporaryDirectory(prefix='uho-v76-') as tmp:
    os.environ['MONITOR_DB']=str(Path(tmp)/'test.db')
    os.environ['MONITOR_TEST_FIXTURES']='1'
    os.environ.pop('DATABASE_URL',None)
    import app as portal
    from backend.app.core import database as db
    from fastapi.testclient import TestClient
    from backend.app.modules.bimbingan.control_card import verification_token,KAJUR_NIP
    count=0
    def check(ok,label):
        global count
        assert ok,label
        count+=1;print('PASS',label,flush=True)
    def get(c,path):
        r=c.get('/api'+path);assert r.status_code==200,(path,r.status_code,r.text[:300]);return r.json()
    def post(c,path,data):
        return c.post('/api'+path,data={'csrf':get(c,'/dashboard')['csrf'],**data},follow_redirects=False)
    with TestClient(portal.app,base_url='http://localhost') as root:
        clients=[]
        creds=re.findall(r'(admin|kajur|dosen|mahasiswa): ([^\n]+)\nSandi: ([^\n]+)',(db.DB.parent/'AKUN_DEMO.txt').read_text())
        for role,login,pw in creds:
            c=TestClient(portal.app,base_url='http://localhost')
            path='/kajur/login' if role=='kajur' else '/login'
            r=c.post('/api'+path,data={'csrf':get(c,path)['csrf'],'role':role,'identity':login,'password':pw},follow_redirects=False)
            assert r.status_code==303
            clients.append(c)
        admin,kajur,pa,student=clients[:4]
        d=get(student,'/prediksi');s=d['s'];nim=s['NIM'];baseline=s['prediction'];candidates=d['prediction_candidates']
        check(len(candidates)==1 and candidates[0]['NIM']==nim,'Student candidates restricted to own NIM')
        check(len(get(admin,'/prediksi')['prediction_candidates'])>len(get(pa,'/prediksi')['prediction_candidates'])>=1,'Admin and lecturer have scoped active candidates')
        check(len(get(kajur,'/prediksi')['prediction_candidates'])==len(get(admin,'/prediksi')['prediction_candidates']),'Kajur sees program candidates')
        body=dict(mode='student',nim=nim,angkatan=s['Angkatan'],ipk_sem4=3.84,sks_kumulatif_sem4=91,jml_mk_mengulang=0,n_cuti=0,jumlah_prestasi=7)
        r=post(student,'/predict/manual',body);check(r.status_code==200 and r.json()['student']['nim']==nim,'Named student scenario accepted')
        check(r.json()['extrapolated'] and r.json()['prediction']['lama_studi_perkiraan_bulan'] is not None and r.json()['prediction']['peringatan_domain'],'Achievements 7 supported with outside-domain warning')
        check(post(student,'/predict/manual',dict(body,jumlah_prestasi=100)).status_code==200,'Achievement count 100 accepted')
        check(post(student,'/predict/manual',dict(body,jumlah_prestasi=-1)).status_code==400,'Negative achievement count rejected')
        check(post(student,'/predict/manual',dict(body,jumlah_prestasi=2.5)).status_code==400,'Fractional achievement count rejected')
        check(post(student,'/predict/manual',dict(body,angkatan=2026 if s['Angkatan']!=2026 else 2025)).status_code==400,'Mismatched cohort rejected')
        other=next(x for x in get(admin,'/prediksi')['prediction_candidates'] if x['NIM']!=nim)
        check(post(student,'/predict/manual',dict(body,nim=other['NIM'],angkatan=other['Angkatan'])).status_code==404,'Student cannot simulate another student by NIM')
        check(get(student,'/prediksi')['s']['prediction']==baseline,'Manual scenario does not modify saved prediction')
        future=(db.now()+timedelta(days=4)).date().isoformat()
        def request(time,topic):
            assert post(student,'/bimbingan/request',{'date':future,'time':time,'topic':topic}).status_code==303
            return next(x for x in get(student,'/bimbingan')['appointments'] if x['topic']==topic)
        m=request('09:00','V76 cancel rights');path='/bimbingan/'+m['id']+'/action'
        check(post(student,path,{'action':'cancel'}).status_code==403,'Student cannot cancel own request')
        check(post(kajur,path,{'action':'cancel','response':'Uji'}).status_code in (403,409),'Kajur cannot cancel lecturer request')
        check(post(pa,path,{'action':'cancel'}).status_code==303,'Assigned lecturer may cancel')
        check(next(x for x in get(student,'/bimbingan')['appointments'] if x['id']==m['id'])['state']=='Dibatalkan','Cancellation visible to student')
        m=request('10:00','V76 confirm');path='/bimbingan/'+m['id']+'/action'
        check(post(pa,path,{'action':'approve','response':'Do not retain this'}).status_code==303,'Lecturer confirmation accepted')
        check(next(x for x in get(student,'/bimbingan')['appointments'] if x['id']==m['id'])['response'] is None,'No reasons displayed after confirmation')
        with db.connect() as conn:check(conn.execute('SELECT response FROM mentoring WHERE id=?',(m['id'],)).fetchone()['response'] is None,'Confirmation does not retain response')
        m=request('11:00','V76 rejection without reason');check(post(pa,'/bimbingan/'+m['id']+'/action',{'action':'reject'}).status_code==303,'Lecturer may reject without reason')
        m=request('12:00','V76 rejection with reason');check(post(pa,'/bimbingan/'+m['id']+'/action',{'action':'reject','response':'Jadwal rapat'}).status_code==303,'Lecturer may reject with reason')
        check(next(x for x in get(student,'/bimbingan')['appointments'] if x['id']==m['id'])['response']=='Jadwal rapat','Optional rejection reason visible')
        data=get(admin,'/prestasi')['achievements']
        check(any(a['illustrative_title'] and a['source']=='simulasi' for a in data),'Specific competition titles are explicitly research illustrations')
        with db.connect() as conn:
            sample=next(a for a in data if a['illustrative_title'])
            raw=conn.execute('SELECT title,result,state FROM achievements WHERE id=?',(sample['id'],)).fetchone()
            check(raw['title']==sample['title'] and raw['result']==sample['result'] and raw['state']==sample['state'],'Illustrative labels do not change source title, outcome or state')
            db.seed_demo_mentoring(conn)
        confirmations=get(kajur,'/konfirmasi')['confirm'];c=next(x for x in confirmations if x['state']=='Menunggu Kajur');cid=c['id']
        check(kajur.get('/konfirmasi/'+cid+'/pdf').status_code==409,'PDF unavailable before approval')
        check(post(kajur,'/konfirmasi/'+cid+'/decision',{'action':'confirm','note':'Not needed'}).status_code==303,'Kajur approves four sessions')
        pdf=kajur.get('/konfirmasi/'+cid+'/pdf')
        check(pdf.status_code==200 and pdf.content.startswith(b'%PDF') and pdf.headers['content-type']=='application/pdf','Control card PDF downloads')
        with db.connect() as conn:
            record=dict(portal.get_confirmation(conn,{'role':'kajur'},cid));meetings=portal.completed_meetings(conn,record)
            token=verification_token(portal.keyfile.read_text(),record,meetings)
            check(len(meetings)==4 and not record['note'],'Four sessions and no approval reason')
        r=root.get('/verifikasi-kartu/'+cid,params={'token':token},headers={'accept':'application/json'})
        check(r.status_code==200 and r.json()['valid'] and 'nim' not in r.json(),'QR verifies stored approval without publishing student identity')
        check(root.get('/verifikasi-kartu/'+cid,params={'token':'0'*40}).status_code==404,'Invalid QR rejected')
        altered=[dict(x) for x in meetings];altered[0]['topic']='altered'
        check(verification_token(portal.keyfile.read_text(),record,altered)!=token,'QR token binds content')
        check(all(' (contoh)' not in x['topic'] for x in get(kajur,'/bimbingan')['appointments']),'No repeated demo suffix')
        check(KAJUR_NIP=='199104062019031021','Configured Kajur NIP')
        print(f'SELURUH {count} PEMERIKSAAN REVISI V7.6 LULUS',flush=True)
