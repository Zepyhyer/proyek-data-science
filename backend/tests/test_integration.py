"""Standalone acceptance tests. Creates isolated test database; never edits the app DB."""
import os, sys, tempfile, re, json, io
from pathlib import Path
from datetime import datetime, timedelta, date
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
with tempfile.TemporaryDirectory(prefix='uho-v72-check-') as tmp:
    os.environ['MONITOR_DB']=str(Path(tmp)/'test.db')
    os.environ.pop('DATABASE_URL',None)
    os.environ["MONITOR_TEST_FIXTURES"]="1"
    import app as portal
    from backend.app.core import database as db
    from fastapi.testclient import TestClient
    from PIL import Image
    checks=[]
    def check(condition,label):
        assert condition,label
        checks.append(label);print('PASS',label,flush=True)
    def token(client):
        response=client.get('/' if not client.cookies else '/dashboard')
        return re.search('name="csrf" value="([^"]+)',response.text)[1]
    def post(client,url,data=None,files=None):
        return client.post(url,data={'csrf':token(client)}| (data or {}),files=files,follow_redirects=False)
    clients=[]
    with TestClient(portal.app,base_url='http://localhost',headers={'x-portal-classic':'1'}) as admin:
        creds=re.findall(r'(admin|kajur|dosen|mahasiswa): ([^\n]+)\nSandi: ([^\n]+)',(db.DB.parent/'AKUN_DEMO.txt').read_text())
        for role,login,pw in creds:
            c=admin if role=='admin' else TestClient(portal.app,base_url='http://localhost',headers={'x-portal-classic':'1'})
            response=post(c,'/kajur/login' if role=='kajur' else '/login',{'role':role,'identity':login,'password':pw})
            check(response.status_code==303,'Login '+role)
            clients.append((role,login,c))
        _,_,kajur=clients[1];_,_,pa=clients[2];_,nim,m=clients[3];_,other,outsider=clients[4]
        with db.connect() as c:
            students=db.student_rows(c,operational=False)
            before=db.student_rows(c,'WHERE nim=?',(nim,))[0]
            advisor=before['pembimbing_akademik']
        check(len(students)==874,'874 mahasiswa seed V7')
        check(sum(s['pembimbing_akademik'] is None for s in students)==338,'PA kosong tetap 338')
        check(sum(s['prediction']['lama_studi_perkiraan_bulan'] is not None for s in students)==160,'160 durasi prediksi')
        check(sum(s['prediction']['melewati_ambang'] is True for s in students)==28,'28 estimasi melewati 48 bulan')
        import pandas as pd
        expected=pd.read_csv(db.ROOT/'model/akademik/hasil_prediksi_2023_2026_revisi.csv').set_index('nim')
        pmap={s['nim']:s['prediction'] for s in students}
        fields=['lama_studi_perkiraan_bulan','rentang_bulan_bawah','rentang_bulan_atas','perkiraan_bulan_lulus','status_kelayakan']
        check(all((pmap[n][f] is None if pd.isna(row[f]) else pmap[n][f]==row[f]) for n,row in expected.iterrows() for f in fields),'Seluruh 363 hasil awal aplikasi identik dengan artefak model untuk durasi, rentang, bulan lulus, status')
        check(sum(s['prediction']['melewati_batas_berjalan'] is True for s in students)==7,'7 indikasi lewat tenggat berjalan')
        check(all(s['prediction']['lama_studi_perkiraan_bulan'] is None for s in students if s['angkatan']>=2025),'2025–26 tidak diprediksi prematur')
        check(len(admin.get('/model-results').json()['data'])==874,'API admin cakupan penuh')
        check(len(m.get('/model-results').json()['data'])==1,'API mahasiswa hanya dirinya')
        check(m.get('/detail/'+other).status_code==404,'Mahasiswa tidak mengakses detail mahasiswa lain')
        check(outsider.get('/detail/'+nim).status_code==404,'Mahasiswa lain tidak membaca detail')
        check(pa.get('/detail/'+other).status_code==404,'PA tidak mengakses mahasiswa luar bimbingan')
        check(len(kajur.get('/model-results').json()['data'])==874,'Super Admin Kajur memiliki cakupan penuh')
        check(m.post('/predict',data={'csrf':'invalid'}).status_code==403,'Mahasiswa dilarang memprediksi ulang admin')
        check(admin.post('/predict',data={'csrf':'invalid'}).status_code==403,'CSRF tidak valid ditolak')
        check(admin.get('/export').status_code==200 and 'Durasi estimasi (bulan)' in admin.get('/export').text and 'Probabilitas' not in admin.get('/export').text,'CSV hasil durasi bukan probabilitas')
        # Profile uploads
        picture=io.BytesIO();Image.new('RGB',(32,32),'navy').save(picture,'PNG')
        check(post(m,'/profil',{'phone':'08123','email':'demo@example.invalid','bio':'Profil uji'},files={'photo':('foto.png',picture.getvalue(),'image/png')}).status_code==303,'Mahasiswa unggah foto dan perbarui biodata')
        check(m.get('/profile-file/'+nim+'/photo').headers['content-type']=='image/webp','Foto disanitasi menjadi WebP')
        from reportlab.pdfgen import canvas
        doc=io.BytesIO();can=canvas.Canvas(doc);can.drawString(80,700,'Profil uji');can.save()
        check(post(m,'/profil',{'phone':'08123','email':'demo@example.invalid','bio':'Profil uji'},files={'document':('profil.pdf',doc.getvalue(),'application/pdf')}).status_code==303,'Mahasiswa dapat mengunggah dokumen profil PDF')
        check(m.get('/profile-file/'+nim+'/document').content.startswith(b'%PDF-') and m.get('/profile-file/'+nim+'/document').headers.get('content-disposition','').startswith('attachment'),'Dokumen profil diunduh sebagai lampiran')
        check(outsider.get('/profile-file/'+nim+'/document').status_code==404,'Dokumen profil dibatasi pemilik dan PA/admin')
        check(outsider.get('/profile-file/'+nim+'/photo').status_code==404,'File profil privat')
        check(post(m,'/profil',files={'photo':('fake.png',b'<script>bad</script>','image/png')}).status_code==400,'Berkas foto palsu ditolak')
        # Mentoring controlled test clock; no fake meetings in delivered archive.
        t=datetime(2026,12,22,8,0,tzinfo=db.TZ)
        with patch('app.now',return_value=t),patch('backend.app.core.database.now',return_value=t):
            with db.connect() as c:
                db.lock_student(c,nim);c.execute('UPDATE students SET reminder_anchor=? WHERE nim=?',('2026-08-22',nim))
                check(db.reminders(c,db.student_rows(c,'WHERE nim=?',(nim,)),t.date())[nim]['overdue'],'Pengingat empat bulan tepat tanggal')
            check(post(m,'/bimbingan/request',{'start':'2026-12-23T09:00','end':'2026-12-23T08:00','topic':'Waktu salah'}).status_code==400,'Rentang waktu terbalik ditolak')
        meetings=[]
        for index in range(4):
            start=t+timedelta(days=index*2+1);end=start+timedelta(hours=1)
            begin=start-timedelta(hours=3)
            with patch('app.now',return_value=begin),patch('backend.app.core.database.now',return_value=begin):
                data={'start':start.strftime('%Y-%m-%dT%H:%M'),'end':end.strftime('%Y-%m-%dT%H:%M'),'topic':'Sesi uji '+str(index+1)}
                check(post(m,'/bimbingan/request',data).status_code==303,f'Ajukan sesi {index+1}')
                check(post(m,'/bimbingan/request',data).status_code==409,f'Bentrok permintaan sesi {index+1} ditolak')
                with db.connect() as c:mid=c.execute("SELECT id FROM mentoring WHERE nim=? AND topic=?",(nim,data['topic'])).fetchone()['id']
                meetings.append(mid)
                check(post(outsider,'/bimbingan/'+mid+'/action',{'action':'cancel'}).status_code==404,'Aksi bimbingan lintas mahasiswa ditolak')
                check(post(pa,'/bimbingan/'+mid+'/action',{'action':'approve'}).status_code==303,f'PA setujui sesi {index+1}')
            with patch('app.now',return_value=end+timedelta(minutes=1)),patch('backend.app.core.database.now',return_value=end+timedelta(minutes=1)):
                check(post(pa,'/bimbingan/'+mid+'/action',{'action':'complete'}).status_code==303,f'PA selesaikan sesi {index+1}')
                check(post(pa,'/bimbingan/'+mid+'/action',{'action':'complete'}).status_code==409,'Sesi tidak dihitung dua kali')
                with db.connect() as c:count=c.execute('SELECT COUNT(*) FROM confirmations WHERE nim=?',(nim,)).fetchone()[0]
                check(count==(1 if index==3 else 0),'Ambang empat sesi tepat')
        with db.connect() as c:
            cid=c.execute('SELECT id FROM confirmations WHERE nim=?',(nim,)).fetchone()['id']
            r=db.reminders(c,db.student_rows(c,'WHERE nim=?',(nim,)),t.date())[nim]
            check(r['deadline']==db.add_months((t+timedelta(days=7,hours=1)).date(),4).isoformat(),'Tenggat bergerak empat bulan dari sesi selesai terakhir')
        check(m.get('/konfirmasi/'+cid+'/pdf').status_code==409,'PDF belum dapat dicetak sebelum persetujuan')
        check(post(m,'/konfirmasi/'+cid+'/decision',{'action':'confirm'}).status_code==403,'Mahasiswa tidak dapat menyetujui sendiri')
        check('Menunggu Kajur' in kajur.get('/konfirmasi').text,'Pengajuan muncul di portal Kajur')
        check(post(kajur,'/konfirmasi/'+cid+'/decision',{'action':'reject','note':'Cek catatan'}).status_code==303,'Kajur dapat meminta perbaikan')
        check(post(pa,'/konfirmasi/'+cid+'/resubmit',{'note':'Riwayat diperiksa'}).status_code==303,'PA dapat mengirim ulang')
        check(post(kajur,'/konfirmasi/'+cid+'/decision',{'action':'confirm','note':'Dikonfirmasi untuk uji'}).status_code==303,'Kajur memberi konfirmasi')
        pdf=m.get('/konfirmasi/'+cid+'/pdf')
        check(pdf.status_code==200 and pdf.content.startswith(b'%PDF-'),'PDF bimbingan valid tersedia')
        check(outsider.get('/konfirmasi/'+cid+'/pdf').status_code==404,'PDF tidak bocor lintas mahasiswa')
        check(post(kajur,'/konfirmasi/'+cid+'/decision',{'action':'confirm'}).status_code==409,'Konfirmasi tidak dapat diulang')
        # Achievement effects on real feature input, not invented score.
        payload={'kind':'prestasi','title':'Lomba uji terpisah','category':'Akademik','level':'Universitas','result':'Juara uji unik','semester':'2','evidence':'BUKTI-UJI-001'}
        check(post(m,'/prestasi/add',payload).status_code==303,'Mahasiswa mengajukan prestasi')
        with db.connect() as c:
            p=c.execute("SELECT id FROM achievements WHERE nim=? AND title=?",(nim,payload['title'])).fetchone()['id']
            current=db.student_rows(c,'WHERE nim=?',(nim,))[0]
        check(current['jumlah_prestasi']==before['jumlah_prestasi'],'Pengajuan belum terverifikasi tidak memengaruhi fitur')
        check(post(pa,'/prestasi/'+p+'/verify',{'action':'approve'}).status_code==303,'PA memverifikasi prestasi')
        with db.connect() as c:after=db.student_rows(c,'WHERE nim=?',(nim,))[0]
        check(after['jumlah_prestasi']==before['jumlah_prestasi']+1,'Fitur prestasi bertambah dan inferensi diperbarui')
        check(after['prediction']['lama_studi_perkiraan_bulan'] is not None,'Prediksi setelah verifikasi tetap valid')
        activity=payload|{'kind':'kegiatan','title':'Kegiatan partisipasi uji','result':'Peserta'}
        check(post(m,'/prestasi/add',activity).status_code==303,'Kegiatan umum dicatat')
        with db.connect() as c:pid=c.execute("SELECT id FROM achievements WHERE nim=? AND title=?",(nim,activity['title'])).fetchone()['id']
        check(post(pa,'/prestasi/'+pid+'/verify',{'action':'approve'}).status_code==303,'Kegiatan umum dapat diverifikasi')
        with db.connect() as c:check(db.student_rows(c,'WHERE nim=?',(nim,))[0]['jumlah_prestasi']==after['jumlah_prestasi'],'Kegiatan partisipasi tidak jadi fitur rekaan')
        print(f'SELURUH {len(checks)} PEMERIKSAAN LULUS',flush=True)
