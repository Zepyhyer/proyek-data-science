"""Regression tests for A–M; use an isolated DB, no changes to student source data."""
import os,sys,tempfile,re,io,json
from pathlib import Path
from datetime import timedelta
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
with tempfile.TemporaryDirectory(prefix='uho-v75-') as tmp:
    os.environ['MONITOR_DB']=str(Path(tmp)/'test.db')
    os.environ['MONITOR_TEST_FIXTURES']='1'
    os.environ.pop('DATABASE_URL',None)
    import app as portal
    from backend.app.core import database as db
    from fastapi.testclient import TestClient
    from PIL import Image
    from backend.app.modules.akademik.service import display_status
    count=0
    def check(ok,label):
        global count
        assert ok,label
        count+=1;print('PASS',label,flush=True)
    def get(c,path):
        r=c.get('/api'+path);assert r.status_code==200,(path,r.status_code,r.text[:400]);return r.json()
    def post(c,path,data=None,files=None):
        r=c.post('/api'+path,data={'csrf':get(c,'/dashboard')['csrf'],**(data or {})},files=files,follow_redirects=False);return r
    with TestClient(portal.app,base_url='http://localhost') as root:
        creds=re.findall(r'(admin|kajur|dosen|mahasiswa): ([^\n]+)\nSandi: ([^\n]+)',(db.DB.parent/'AKUN_DEMO.txt').read_text())
        roles=[]
        for role,login,pw in creds:
            c=TestClient(portal.app,base_url='http://localhost')
            path='/kajur/login' if role=='kajur' else '/login'
            res=c.post('/api'+path,data={'csrf':get(c,path)['csrf'],'role':role,'identity':login,'password':pw})
            assert res.status_code==200
            roles.append((login,c))
        admin,kajur,pa,student=roles[0][1],roles[1][1],roles[2][1],roles[3][1];nim=roles[3][0];missing=roles[6][1]
        check('pa' not in [n[0] for n in get(student,'/dashboard')['nav']],'A: assigned student does not show PA request menu')
        check('pa' in [n[0] for n in get(missing,'/dashboard')['nav']],'A: unassigned student does show PA request menu')
        check(get(student,'/nilai')['page']=='monitoring','B: removed grade history redirects to academic monitoring')
        check('nilai' not in [n[0] for n in get(student,'/dashboard')['nav']],'B: no grade history in sidebar')
        grads=get(admin,'/mahasiswa?status=Lulus');check(grads['total_filtered']>0 and all(x['status_label']=='Lulus' for x in grads['table_rows']),'C: actual graduation simplified and filter correct')
        with db.connect() as c:
            expected_late=sum(display_status(x)=='Telat Lulus' for x in db.student_rows(c))
            check(sum(display_status(x)=='Telat Lulus' for x in db.student_rows(c,operational=False))==35,'C: original 35 model indications remain preserved')
        late=get(admin,'/mahasiswa?status=Telat+Lulus');check(late['total_filtered']==expected_late and all(x['status_label']=='Telat Lulus' and x['delay_reason'] for x in late['table_rows']),'C: late estimate/overdue combined, with reason')
        check(any(x['delay_factors'] for x in get(admin,'/mahasiswa?status=Melebihi+ambang')['table_rows']),'C: late factors derive from fitted Ridge')
        baseline=get(student,'/prediksi')['s']['prediction']
        payload=dict(mode="student",nim=nim,angkatan=get(student,"/prediksi")["s"]["Angkatan"],ipk_sem4=3.84,sks_kumulatif_sem4=91,jml_mk_mengulang=0,n_cuti=0,jumlah_prestasi=0)
        r=post(student,'/predict/manual',payload);check(r.status_code==200 and r.json()['prediction']['lama_studi_perkiraan_bulan']==43 and r.json()['status']=='Tepat Waktu','D: exact real model inference from manual input')
        r=post(student,'/predict/manual',dict(payload,ipk_sem4=2.6,sks_kumulatif_sem4=75,jml_mk_mengulang=8));check(r.status_code==200 and r.json()['status']=='Telat Lulus' and len(r.json()['factors'])>0,'D: manual late scenario and model reasons')
        check(post(student,'/predict/manual',dict(payload,ipk_sem4=4.5)).status_code==400,'D: invalid IPK rejected')
        check(get(student,'/prediksi')['s']['prediction']==baseline,'D: manual prediction never writes academic results')
        image=io.BytesIO();Image.new('RGB',(800,400),'red').save(image,format='PNG')
        r=post(student,'/profil',{'phone':'','email':''},files={'photo':('photo.png',image.getvalue(),'image/png')})
        check(r.status_code==303,'E: photo upload')
        res=student.get('/profile-file/'+nim+'/photo');check(Image.open(io.BytesIO(res.content)).size==(450,600),'E: crop portrait exactly 3:4')
        audit=get(kajur,'/audit')['audit_rows'];check(any(x['action']=='Perbarui profil' and {'label':'Foto profil','value':'Diperbarui'} in x['after_display'] for x in audit),'F: human-readable audit change')
        with db.connect() as c:
            before=db.student_rows(c,'WHERE nim=?',(nim,))[0]['jumlah_prestasi']
        r=post(student,'/prestasi/add',dict(kind='kegiatan',title='BEM Teknik UHO',category='Organisasi',level='Fakultas',result='Ketua BEM',semester=2,period='2025–2026',evidence='Bukti uji'))
        check(r.status_code==303,'G: specific organization title, role and period')
        a=next(x for x in get(student,'/prestasi')['achievements'] if x['title']=='BEM Teknik UHO');check(a['result']=='Ketua BEM' and a['period']=='2025–2026','G: exact result and period persisted')
        check(post(pa,'/prestasi/'+a['id']+'/verify',{'action':'approve'}).status_code==303,'G: organization verified')
        check(get(student,'/prediksi')['s']['jumlah_prestasi']==before,'G: organization role is not fabricated as contest achievement')
        r=post(student,'/prestasi/add',dict(kind='prestasi',title='Lomba Catur',category='Organisasi',level='Provinsi',result='Juara 1',semester=2,evidence='Bukti uji'));check(r.status_code==400,'G: rejects organization masquerading as a contest')
        # Single date/time schedules. Confirmation is not a completed session.
        when=db.now()+timedelta(days=3);data={'date':when.date().isoformat(),'time':'13:15','topic':'KRS dan studi'}
        check(post(student,'/bimbingan/request',data).status_code==303,'H: submit single date and time')
        m=next(a for a in get(student,'/bimbingan')['appointments'] if a['topic']=='KRS dan studi')
        check(m['state']=='Menunggu PA','H: submitted request immediately appears in student table')
        check(any(a['id'].startswith('jadwal-'+m['id']) and a['status']=='Telah Diajukan' for a in get(student,'/notifikasi')['alerts']),'H: student sees submitted notification')
        check(any(a['id'].startswith('jadwal-'+m['id']) for a in get(pa,'/notifikasi')['alerts']),'I: PA receives request notification')
        check(post(pa,'/bimbingan/'+m['id']+'/action',{'action':'approve'}).status_code==303,'I: PA confirms request')
        check(next(a for a in get(student,'/bimbingan')['appointments'] if a['id']==m['id'])['state']=='Disetujui','I: student sees confirmed status')
        check(any(a['status']=='Dikonfirmasi' for a in get(student,'/notifikasi')['alerts']),'I: new confirmation notification')
        check(post(pa,'/bimbingan/request',data).status_code==403,'I: PA cannot initiate a student appointment')
        check(post(student,'/bimbingan/request',data).status_code==409,'I: duplicate/time collision rejected')
        check(not get(student,'/bimbingan')['reminder']['completed'],'I: confirmation does not count as completion')
        check(post(pa,'/bimbingan/'+m['id']+'/action',{'action':'complete'}).status_code==303,'I: complete immediately for simulation')
        # Deterministic demo data on a fresh seed, not real appointment approvals.
        with db.connect() as c:
            db.seed_demo_mentoring(c)
            for y in (2022,2023,2024,2025,2026):
                rows=c.execute("SELECT s.nim,COUNT(md.id) AS n FROM students s LEFT JOIN mentoring m ON m.nim=s.nim LEFT JOIN mentoring_demo md ON md.id=m.id WHERE s.cohort=? AND s.advisor IS NOT NULL GROUP BY s.nim",(y,)).fetchall()
                counts={r['n']:sum(x['n']==r['n'] for x in rows) for r in rows}
                check(set(counts)=={0,1,2,3,4},f'J: cohort {y} varied completed demo sessions: {counts}')
            check(c.execute("SELECT COUNT(*) AS n FROM confirmations WHERE state='Menunggu Kajur'").fetchone()['n']>0,'J: four sessions lead to Kajur pending')
            check(c.execute("SELECT COUNT(*) AS n FROM confirmations WHERE state='Disetujui Kajur'").fetchone()['n']==0,'J: no fake Kajur approval')
            rows=db.student_rows(c)
            reminders=db.reminders(c,rows)
            student0=next(s for s in rows if s['angkatan']==2026 and s['pembimbing_akademik'] and not reminders[s['nim']]['completed'])
            check(reminders[student0['nim']]['label']=='Belum Bimbingan','K: warning for student with zero sessions')
        check(any(a.get('demo') for a in get(kajur,'/bimbingan')['appointments']),'J: demo markers visible to Kajur')
        check('minat-bakat' in {x[0] for x in portal.NAV['kajur']} and 'minat-bakat' not in {x[0] for x in portal.NAV['mahasiswa']},'L: Topik 3 integrated with scoped access')
        check(all(display_status(s) in ('Lulus','DO','Tepat Waktu','Telat Lulus','Belum Diprediksi') for s in rows),'M: all display statuses controlled')
        print(f'SELURUH {count} PEMERIKSAAN REVISI V7.5 LULUS',flush=True)
