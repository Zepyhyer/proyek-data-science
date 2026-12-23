"""Separate login, least privilege and transactional PA placement. Uses isolated SQLite."""
import os,sys,tempfile,re,json,hashlib,sqlite3
from pathlib import Path
from datetime import datetime,timedelta
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
with tempfile.TemporaryDirectory(prefix='uho-v73-pa-test-') as tmp:
    os.environ['MONITOR_DB']=str(Path(tmp)/'test.db');os.environ.pop('DATABASE_URL',None)
    os.environ["MONITOR_TEST_FIXTURES"]="1"
    import app as portal
    from backend.app.core import database as db
    from fastapi.testclient import TestClient
    passed=[]
    def check(ok,label):
        assert ok,label
        passed.append(label);print('PASS',label,flush=True)
    def token(c,path=None):
        resp=c.get(path or ('/dashboard' if c.cookies else '/login'),follow_redirects=True)
        return re.search(r'name="csrf" value="([^"]+)',resp.text)[1]
    def post(c,url,data,login_page=None):
        return c.post(url,data={'csrf':token(c,login_page)}|data,follow_redirects=False)
    def s(nim):
        with db.connect() as c:return db.student_rows(c,'WHERE nim=?',(nim,))[0]
    def rows(sql,args=()):
        with db.connect() as c:return [dict(r) for r in c.execute(sql,args)]
    def request_id(nim):
        return rows("SELECT id FROM pa_requests WHERE nim=? AND state='Menunggu'",(nim,))[0]['id']
    with TestClient(portal.app,base_url='http://localhost',headers={'x-portal-classic':'1'}) as admin:
        creds=re.findall(r'(admin|kajur|dosen|mahasiswa): ([^\n]+)\nSandi: ([^\n]+)',(db.DB.parent/'AKUN_DEMO.txt').read_text())
        check(len(creds)==8,'Delapan akun demo tersedia, termasuk dua mahasiswa tanpa PA dan dua dosen')
        main=admin.get('/login');special=admin.get('/kajur/login')
        check('value="kajur"' not in main.text and '/kajur/login' in main.text,'Login utama hanya tiga pilihan peran, tautan portal Kajur')
        check(special.status_code==200 and 'name="role"' not in special.text and 'action="/kajur/login"' in special.text,'Login khusus Kajur tanpa dropdown')
        role,kl,kpw=creds[1]
        check(post(admin,'/login',{'role':'kajur','identity':kl,'password':kpw},'/login').status_code==403,'POST login biasa tidak menerima Kajur meski kredensial benar')
        al,apw=creds[0][1:]
        r=post(admin,'/kajur/login',{'role':'admin','identity':al,'password':apw},'/kajur/login')
        check(r.status_code==200 and 'Identitas atau kata sandi tidak sesuai' in r.text,'Akun Admin tidak dapat login di portal Kajur')
        clients=[]
        for idx,(role,login,pw) in enumerate(creds):
            c=admin if idx==0 else TestClient(portal.app,base_url='http://localhost',headers={'x-portal-classic':'1'})
            url='/kajur/login' if role=='kajur' else '/login'
            check(post(c,url,{'role':role,'identity':login,'password':pw},url).status_code==303,'Login '+role)
            clients.append(c)
        admin,kajur,dosen,assigned,outsider,dosen2,m1,m2=clients
        na,nb,n1,n2=creds[3][1],creds[4][1],creds[6][1],creds[7][1]
        pa,pb=s(na)['pembimbing_akademik'],s(nb)['pembimbing_akademik']
        check(pa != pb and s(n1)['pembimbing_akademik'] is None and s(n2)['pembimbing_akademik'] is None,'Dua PA berbeda dan dua PA awal kosong')
        check(sum(x['advisor'] is None for x in rows('SELECT advisor FROM students'))==338,'Dataset asli tetap 338 PA kosong')
        for page in ('dashboard','dosen','mahasiswa','monitoring','prediksi','peringatan','bimbingan','prestasi','konfirmasi','laporan','pengguna','pa','audit','pengaturan','panduan','detail/'+na):
            r=kajur.get('/'+page)
            check(r.status_code==200 and 'Super Admin' in r.text,'Kajur mengakses '+page)
        check(len(kajur.get('/model-results').json()['data'])==874,'Kajur membaca semua prediksi')
        check(kajur.get('/export').status_code==200,'Kajur mengunduh seluruh laporan')
        check(admin.get('/audit').status_code==403 and dosen.get('/audit').status_code==403 and m1.get('/audit').status_code==403,'Audit hanya Kajur')
        ku=rows("SELECT id FROM users WHERE role='kajur'")[0]['id']
        check(post(admin,'/pengguna/'+str(ku)+'/reset',{'confirm':'yes'}).status_code==403,'Admin tidak dapat reset akun Kajur')
        check(post(admin,'/pengguna/create',{'role':'kajur','login':'kajur-palsu','ref':''}).status_code==403,'Admin tidak dapat membuat account Kajur')
        check(m1.get('/pa').status_code==200 and 'Kirim pengajuan ke dosen' in m1.get('/pa').text,'Mahasiswa tanpa PA bisa memilih dosen terdaftar')
        check(dosen.get('/pa?q='+n2).status_code==200 and n2 in dosen.get('/pa?q='+n2).text,'Dosen dapat mencari mahasiswa aktif tanpa PA')
        check(assigned.get('/pa').status_code==200 and 'PA sudah ditetapkan' in assigned.get('/pa').text,'Mahasiswa dengan PA tidak diberi form pengajuan')
        check(post(assigned,'/pa/request',{'advisor':pb}).status_code==409,'Backend menolak pengajuan mahasiswa dengan PA SK')
        check(post(m1,'/pa/request',{'advisor':'PA tidak terdaftar'}).status_code==400,'PA rekaan ditolak')
        p_before=s(n1)['prediction']
        check(post(m1,'/pa/request',{'advisor':pa,'reason':'Memohon bimbingan'}).status_code==303,'Mahasiswa mengirim pengajuan kepada PA')
        r1=request_id(n1)
        check(s(n1)['pembimbing_akademik'] is None,'PA tetap NaN sebelum disetujui')
        check(post(m1,'/pa/request',{'advisor':pb}).status_code==409,'Pengajuan ganda lintas dosen ditolak')
        check(post(dosen2,'/pa/request',{'nim':n1}).status_code==409,'Undangan dosen kedua saat masih menunggu ditolak')
        check(post(m1,'/pa/'+r1+'/decision',{'action':'approve'}).status_code==403,'Pengirim mahasiswa tidak bisa menyetujui sendiri')
        check(post(dosen2,'/pa/'+r1+'/decision',{'action':'approve'}).status_code==404,'Dosen lain tidak dapat menyetujui')
        check(post(outsider,'/pa/'+r1+'/decision',{'action':'approve'}).status_code==404,'Mahasiswa lain tidak dapat menyetujui')
        check(r1 in dosen.get('/pa').text and r1 not in dosen2.get('/pa').text,'Pengajuan hanya muncul pada dosen tujuan')
        check(post(dosen,'/pa/'+r1+'/decision',{'action':'reject'}).status_code==400,'Penolakan memerlukan alasan')
        check(post(dosen,'/pa/'+r1+'/decision',{'action':'reject','note':'Belum tersedia jadwal'}).status_code==303,'Dosen dapat menolak')
        check(s(n1)['pembimbing_akademik'] is None,'PA tetap kosong setelah ditolak')
        check(post(m1,'/pa/request',{'advisor':pa}).status_code==303,'Pengajuan ulang setelah penolakan diizinkan')
        r1=request_id(n1)
        check(post(dosen,'/pa/'+r1+'/decision',{'action':'approve'}).status_code==303,'Dosen menyetujui pengajuan mahasiswa')
        actual=s(n1)
        check(actual['pembimbing_akademik']==pa and actual['pa_source']=='Pengajuan disetujui' and actual['pa_original'] is None,'Penetapan hasil pengajuan menjaga asal SK')
        check(actual['prediction']==p_before,'Perubahan PA tidak mengubah prediksi')
        check(dosen.get('/detail/'+n1).status_code==200 and dosen2.get('/detail/'+n1).status_code==404,'Scope bimbingan diperbarui setelah penetapan')
        check(post(dosen,'/pa/'+r1+'/decision',{'action':'approve'}).status_code==409,'Pengajuan tidak bisa disetujui dua kali')
        check(post(dosen,'/pa/request',{'nim':n2,'reason':'Undangan bimbingan'}).status_code==303,'Dosen mengirim undangan kepada mahasiswa tanpa PA')
        r2=request_id(n2)
        check(post(dosen,'/pa/'+r2+'/decision',{'action':'approve'}).status_code==403,'Dosen pengusul tidak bisa menyetujui sendiri')
        check(r2 in m2.get('/pa').text and r2 not in m1.get('/pa').text,'Undangan hanya muncul pada mahasiswa tujuan')
        check(post(m2,'/pa/'+r2+'/decision',{'action':'approve'}).status_code==303,'Mahasiswa menyetujui undangan dosen')
        check(s(n2)['pembimbing_akademik']==pa,'Undangan berhasil menambah daftar mahasiswa bimbingan')
        check(post(admin,'/pa/assign',{'nim':n1,'advisor':pb,'expected_pa':pa,'reason':'uji'}).status_code==403,'Admin biasa tidak bisa menetapkan PA')
        check(post(dosen,'/pa/assign',{'nim':n1,'advisor':pb,'expected_pa':pa,'reason':'uji'}).status_code==403,'Dosen tidak bisa memindahkan PA secara langsung')
        check(post(kajur,'/pa/assign',{'nim':n1,'advisor':pb,'expected_pa':pa,'reason':''}).status_code==400,'Kajur wajib memberi alasan')
        check(post(kajur,'/pa/assign',{'nim':n1,'advisor':pb,'expected_pa':pb,'reason':'stale'}).status_code==409,'Form penetapan basi ditolak')
        check(post(kajur,'/pa/assign',{'nim':n1,'advisor':'PA rekaan','expected_pa':pa,'reason':'uji'}).status_code==400,'Kajur hanya menetapkan dosen dari katalog SK')
        # Preserve history and cancel pending sessions on reassignment.
        t=datetime(2026,12,25,10,0,tzinfo=db.TZ)
        with patch('app.now',return_value=t),patch('backend.app.core.database.now',return_value=t):
            start=t+timedelta(days=1);end=start+timedelta(hours=1)
            d={'start':start.strftime('%Y-%m-%dT%H:%M'),'end':end.strftime('%Y-%m-%dT%H:%M'),'topic':'Sesi PA lama'}
            check(post(m1,'/bimbingan/request',d).status_code==303,'Mahasiswa yang baru mendapat PA bisa ajukan jadwal')
            mid=rows('SELECT id FROM mentoring WHERE nim=?',(n1,))[0]['id']
            check(post(kajur,'/bimbingan/'+mid+'/action',{'action':'approve','response':''}).status_code==400,'Kajur perlu alasan tindakan bimbingan')
            check(post(kajur,'/bimbingan/'+mid+'/action',{'action':'approve','response':'Uji persetujuan supervisi'}).status_code==303,'Kajur dapat mengelola persetujuan jadwal')
        with patch('app.now',return_value=end+timedelta(hours=1)),patch('backend.app.core.database.now',return_value=end+timedelta(hours=1)):
            check(post(dosen,'/bimbingan/'+mid+'/action',{'action':'complete'}).status_code==303,'Sesi PA lama diselesaikan')
            start2=end+timedelta(days=1);end2=start2+timedelta(hours=1)
            check(post(m1,'/bimbingan/request',{'start':start2.strftime('%Y-%m-%dT%H:%M'),'end':end2.strftime('%Y-%m-%dT%H:%M'),'topic':'Jadwal terbuka'}).status_code==303,'Jadwal terbuka sebelum perubahan PA')
        check(post(kajur,'/pa/assign',{'nim':n1,'advisor':pb,'expected_pa':pa,'reason':'Penataan ulang bimbingan'}).status_code==303,'Kajur mengganti PA dengan alasan')
        check(s(n1)['pembimbing_akademik']==pb and s(n1)['pa_source']=='Penetapan Kajur','PA baru dan provenance tercatat')
        check(rows('SELECT state,advisor FROM mentoring WHERE id=?',(mid,))[0]=={'state':'Selesai','advisor':pa},'Riwayat sesi selesai PA lama tidak diubah')
        check(rows("SELECT state FROM mentoring WHERE nim=? AND topic='Jadwal terbuka'",(n1,))[0]['state']=='Dibatalkan','Jadwal terbuka PA lama otomatis dibatalkan')
        check(dosen.get('/detail/'+n1).status_code==404 and dosen2.get('/detail/'+n1).status_code==200,'Akses akademik berpindah pada PA baru')
        check(post(kajur,'/pa/assign',{'nim':n1,'advisor':'','expected_pa':pb,'reason':'Koreksi penetapan'}).status_code==303,'Kajur dapat mengosongkan PA')
        check(s(n1)['pembimbing_akademik'] is None and s(n1)['pa_original'] is None,'Pengosongan kembali menjadi NaN')
        check(post(dosen2,'/pa/request',{'nim':n1}).status_code==303,'Undangan baru setelah PA dikosongkan')
        pending=request_id(n1)
        check(post(dosen2,'/pa/'+pending+'/decision',{'action':'cancel'}).status_code==303,'Pengirim dapat membatalkan pengajuan')
        check(s(n1)['pembimbing_akademik'] is None,'Pembatalan tidak menetapkan PA')
        check(post(m1,'/pa/request',{'advisor':pb}).status_code==303,'Mahasiswa dapat mengajukan kembali')
        pending=request_id(n1)
        check(post(kajur,'/pa/assign',{'nim':n1,'advisor':pa,'expected_pa':'','reason':'Penetapan langsung oleh Kajur'}).status_code==303,'Penetapan langsung tanpa persetujuan kedua pihak')
        check(rows('SELECT state FROM pa_requests WHERE id=?',(pending,))[0]['state']=='Dibatalkan','Penetapan langsung membatalkan pengajuan tertunda')
        # Test explicit Kajur decision on pending request and correction of SK-backed assignment.
        check(post(kajur,'/pa/assign',{'nim':n2,'advisor':'','expected_pa':pa,'reason':'Uji koreksi'}).status_code==303,'Kajur dapat koreksi PA sebelumnya')
        check(post(m2,'/pa/request',{'advisor':pb}).status_code==303,'Pengajuan ke PA kedua')
        rid=request_id(n2)
        check(post(kajur,'/pa/'+rid+'/decision',{'action':'approve','note':'Disetujui oleh Kajur'}).status_code==303,'Kajur bisa memutuskan pengajuan langsung')
        check(s(n2)['pembimbing_akademik']==pb and s(n2)['pa_source']=='Penetapan Kajur','Penetapan Kajur melalui keputusan tercatat')
        check(post(kajur,'/pa/assign',{'nim':na,'advisor':pb,'expected_pa':pa,'reason':'Koreksi SK oleh Kajur'}).status_code==303,'Kajur berwenang mengubah relasi berdasarkan SK')
        check(s(na)['pa_original']==pa and s(na)['pembimbing_akademik']==pb,'Nama PA pada SK awal tidak ditimpa')
        audits=rows("SELECT * FROM audit_log WHERE action='Perubahan PA'")
        check(len(audits)>=7 and all(a['before_value'] and a['after_value'] and a['created'] and a['actor'] for a in audits),'Audit PA menyimpan aktor, waktu, sebelum/sesudah')
        check('Perubahan PA' in kajur.get('/audit').text,'Riwayat perubahan dapat dilihat Kajur')
        check('Sumber PA' in kajur.get('/export').text,'Ekspor memuat sumber PA')
        check(post(kajur,'/logout',{}).headers['location']=='/kajur/login','Logout Kajur kembali ke halaman terpisah')
        check(kajur.get('/audit').status_code==403,'Logout menghapus akses audit')
        # Idempotent startup keeps history and original credentials.
        counters={t:len(rows('SELECT * FROM '+t)) for t in ['students','users','pa_requests','audit_log','mentoring','pa_state']}
        db.init()
        check(all(len(rows('SELECT * FROM '+t))==n for t,n in counters.items()),'Restart tidak mereset data, akun, permohonan, audit')
        # Simulate migration of a copy of a V7.2 database schema (new tables absent).
        original=db.DB;legacy=Path(tmp)/'legacy-copy.db'
        src=sqlite3.connect(original);dest=sqlite3.connect(legacy)
        try:
            with src,dest:src.backup(dest)
        finally:
            src.close();dest.close()
        c=sqlite3.connect(legacy)
        try:
            with c:
                for table in ('pa_requests','pa_state','advisor_catalog','audit_log'):c.execute('DROP TABLE '+table)
            users=c.execute('SELECT id,login,password FROM users ORDER BY id').fetchall()
            students=c.execute('SELECT nim,advisor,data,prediction FROM students ORDER BY nim').fetchall()
        finally:
            c.close()
        db.DB=legacy
        db.init()
        c=sqlite3.connect(legacy)
        try:
            check(c.execute('SELECT id,login,password FROM users ORDER BY id').fetchall()==users,'Migrasi skema V7.2 mempertahankan akun dan hash sandi')
            check(c.execute('SELECT nim,advisor,data,prediction FROM students ORDER BY nim').fetchall()==students,'Migrasi skema V7.2 tidak mengubah data, PA, prediksi')
            check(c.execute('SELECT COUNT(*) FROM advisor_catalog').fetchone()[0]>1,'Migrasi skema membangun katalog PA dari data awal')
        finally:
            c.close()
        db.DB=original
    print(f'SELURUH {len(passed)} PEMERIKSAAN PA/SUPER ADMIN LULUS')
