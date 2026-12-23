"""Monitoring TI UHO — FastAPI + original classic portal, integrated V7.2."""
from pathlib import Path
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
import csv, io, json, secrets, os, re, time, math
from urllib.parse import urlencode
from html import escape
import pandas as pd
from PIL import Image, ImageOps, UnidentifiedImageError
from fastapi import FastAPI, Request, HTTPException
from fastapi.encoders import jsonable_encoder
from fastapi.responses import HTMLResponse, RedirectResponse, Response, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware
from starlette.datastructures import UploadFile
from jinja2 import Environment, FileSystemLoader, select_autoescape
from db import (ROOT, DB, MODEL_VERSION, SNAPSHOT, TZ, init, connect, now, stamp,
                student_rows, lock_student, reminders, recalculate, sync_confirmation,
                create_account, hash_password, verify_password, audit, change_pa, MODEL, MANIFEST, EXTRA_STUDENT_ACCOUNTS)
from revision_helpers import display_status, manual_prediction, audit_values
from control_card import draw_control_card, verification_token

DB.parent.mkdir(parents=True,exist_ok=True)
keyfile=DB.parent/'session.key'
if not keyfile.exists():
    try:
        fd=os.open(keyfile,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
        with os.fdopen(fd,'w') as f:f.write(secrets.token_hex(32))
    except FileExistsError:pass

@asynccontextmanager
async def lifespan(app):
    init()
    from integration import init_integration
    init_integration()
    yield
app=FastAPI(title='Sistem Informasi Akademik Terpadu TI UHO',lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
app.mount('/static',StaticFiles(directory=ROOT/'static'),name='static')
app.mount('/assets',StaticFiles(directory=ROOT/'frontend/dist/assets'),name='frontend-assets')
env=Environment(loader=FileSystemLoader(ROOT/'templates'),autoescape=select_autoescape(['html']))
ROLES={'admin':'Administrator','dosen':'Dosen PA','mahasiswa':'Mahasiswa','kajur':'Ketua Jurusan · Super Admin'}
COMMON=[('pengaturan','Pengaturan','settings'),('panduan','Panduan','info')]
NAV={
'admin':[('dashboard','Beranda Admin','dashboard'),('dosen','Rekap Dosen PA','users'),('mahasiswa','Data Mahasiswa','users'),('monitoring','Perkembangan Studi','chart'),('prediksi','Estimasi Kelulusan','cap'),('peringatan','Pusat Peringatan','bell'),('bimbingan','Pemantauan Bimbingan','message'),('prestasi','Kegiatan & Prestasi','book'),('konfirmasi','Pantau Kartu Bimbingan','file'),('laporan','Laporan Prodi','file'),('pengguna','Manajemen Pengguna','users')]+COMMON,
'dosen':[('dashboard','Beranda','dashboard'),('mahasiswa','Mahasiswa Bimbingan','users'),('monitoring','Perkembangan Studi','chart'),('prediksi','Estimasi Kelulusan','cap'),('peringatan','Peringatan Mahasiswa','bell'),('bimbingan','Bimbingan Akademik','message'),('prestasi','Prestasi Mahasiswa PA','book'),('konfirmasi','Status Kartu 4 Sesi','file'),('laporan','Laporan','file')]+COMMON,
'mahasiswa':[('dashboard','Beranda','dashboard'),('profil','Profil Saya','user'),('monitoring','Perkembangan Studi','chart'),('prediksi','Estimasi Studi Saya','cap'),('peringatan','Peringatan Saya','bell'),('bimbingan','Bimbingan Akademik','message'),('prestasi','Kegiatan & Prestasi','book'),('konfirmasi','Kartu Bimbingan','file')]+COMMON,
'kajur':[]}
NAV['admin'].insert(2,('pa','Pengajuan PA','users'))
NAV['dosen'].insert(2,('pa','Persetujuan PA','users'))
NAV['mahasiswa'].insert(2,('pa','Penasihat Akademik','users'))

NAV['kajur']=[('dashboard','Beranda Kajur','dashboard')]+[(p,'Penetapan & Pengajuan PA' if p=='pa' else label,ic) for p,label,ic in NAV['admin'] if p not in ('dashboard','pengaturan','panduan')]+[('audit','Riwayat Audit Sistem','file'),('audit-model','Audit Metodologi & Model','database')]+COMMON

from integration import NAV as INTEGRATED_NAV,PAGES as INTEGRATED_PAGES,payload as integrated_payload
for role,items in INTEGRATED_NAV.items():NAV[role]+=items

def redirect(url):return RedirectResponse(url,status_code=303)
def csrf(req):
    if 'csrf' not in req.session:req.session['csrf']=secrets.token_urlsafe(32)
    return req.session['csrf']
async def form(req):
    f=await req.form(max_files=3,max_fields=30,max_part_size=6*1024*1024)
    if not secrets.compare_digest(str(f.get('csrf','')),csrf(req)):raise HTTPException(403,'Token formulir tidak valid. Muat ulang halaman.')
    return f
def flash(req,msg):req.session['flash']=msg
def user(req):
    uid=req.session.get('uid')
    if not uid:return None
    if hasattr(req.state,'identity'):return req.state.identity
    with connect() as c:r=c.execute('SELECT id,role,login,ref,local_initial,auth_version FROM users WHERE id=?',(uid,)).fetchone()
    u=dict(r) if r and r['auth_version']==req.session.get('auth_version') else None
    req.state.identity=u
    return u
def need(req,*roles):
    u=user(req)
    if not u or (roles and u['role'] not in roles):raise HTTPException(403,'Akses tidak diizinkan.')
    return u
def local_allowed(req,strict=False):
    loopback=req.url.hostname in ('localhost','127.0.0.1','::1') and not any(req.headers.get(k) for k in ('x-forwarded-host','x-forwarded-for','cf-connecting-ip','cf-ray'))
    if strict:
        return loopback and req.client is not None and req.client.host in ('127.0.0.1','::1','localhost','testclient')
    return os.environ.get('MONITOR_DEMO_ONLINE')=='1' or loopback
def strict_initial_account(account):
    return ((account['role']=='kajur' and str(account['login']).lower()=='kajur') or
            (account['role']=='mahasiswa' and (account['ref'] in EXTRA_STUDENT_ACCOUNTS or account['ref'].startswith('E1E124'))))
@app.middleware('http')
async def account_gate(req,call_next):
    # Reject oversized uploads before parsing. Streaming bodies are also limited by file validation.
    try:length=int(req.headers.get('content-length','0'))
    except ValueError:return Response('Ukuran permintaan tidak valid.',400)
    if length>12*1024*1024:return Response('Ukuran permintaan melebihi 12 MB.',413)
    if req.method in ('POST','PUT','PATCH') and req.headers.get('transfer-encoding'):return Response('Gunakan Content-Length.',411)
    u=user(req)
    if u and u['local_initial'] and not local_allowed(req,strict=strict_initial_account(u)):
        req.session.clear();return redirect('/')
    res=await call_next(req)
    if not req.url.path.startswith('/static/'):res.headers['Cache-Control']='no-store'
    res.headers['X-Content-Type-Options']='nosniff'
    res.headers['X-Frame-Options']='DENY'
    res.headers['Referrer-Policy']='same-origin'
    res.headers['Content-Security-Policy']="default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    return res
app.add_middleware(SessionMiddleware,secret_key=keyfile.read_text(),same_site='lax',https_only=os.getenv('MONITOR_HTTPS')=='1',max_age=8*3600)
def scope(c,u):
    if u['role'] in ('admin','kajur'):return student_rows(c)
    if u['role']=='dosen':return student_rows(c,'WHERE advisor=?',(u['ref'],))
    if u['role']=='mahasiswa':return student_rows(c,'WHERE nim=?',(u['ref'],))
    return []
def owned(c,u,nim):
    s=student_rows(c,'WHERE nim=?',(nim,))
    if not s or (u['role']=='dosen' and s[0]['pembimbing_akademik']!=u['ref']) or (u['role']=='mahasiswa' and u['ref']!=nim):raise HTTPException(404,'Mahasiswa tidak ditemukan.')
    return s[0]
def query_scope(u,alias=''):
    pre=alias+'.' if alias else ''
    if u['role']=='dosen':return ' WHERE '+pre+'advisor=?',(u['ref'],)
    if u['role']=='mahasiswa':return ' WHERE '+pre+'nim=?',(u['ref'],)
    return '',()
def render(req,template='page.html',**ctx):
    u=ctx.pop('u',None)
    base={'csrf':csrf(req),'flash':req.session.pop('flash',None),'snapshot':SNAPSHOT,'model_version':MODEL_VERSION,'role_label':ROLES.get(u['role']) if u else None,'nav':NAV[u['role']] if u else [],'u':u,'page':None,'title':'Masuk','query':{},'display_name':u['ref'] if u else '', 'selected':'dosen','error':None}
    if u and u['role']=='mahasiswa':
        with connect() as c:
            own=owned(c,u,u['ref']);base['display_name']=own['nama_mahasiswa'];base['nav']=[n for n in NAV[u['role']] if n[0]!='pa' or (own['status_mahasiswa']=='aktif' and not own['pembimbing_akademik'])]
    if u and u['role']=='kajur':base['display_name']='Rizal Adi Saputra, S.T., M.Kom.'
    context=base|ctx
    if req.headers.get('accept')=='application/json' or req.scope.get('portal_api'):
        from react_contract import make_payload
        with connect() as c:
            payload=make_payload(context,c,scope,reminders,confirmations,appointments,achievements,pa_request_rows,filtered,req)
            if u and context.get("page") in INTEGRATED_PAGES:payload.update(integrated_payload(c,u,context["page"],req.query_params))
        return JSONResponse(jsonable_encoder(payload))
    if req.query_params.get('classic')=='1' or req.headers.get('x-portal-classic')=='1':
        return HTMLResponse(env.get_template(template).render(**context))
    return HTMLResponse((ROOT/'frontend/dist/index.html').read_text(encoding='utf-8'))
@app.exception_handler(HTTPException)
async def error_page(req,exc):
    if req.scope.get('portal_api') or req.headers.get('accept')=='application/json':return JSONResponse({'detail':exc.detail},status_code=exc.status_code)
    return HTMLResponse(env.get_template('error.html').render(message=str(exc.detail),code=exc.status_code),status_code=exc.status_code)
def text_field(f,key,maximum=300,required=True):
    s=str(f.get(key,'')).strip()
    if (required and not s) or len(s)>maximum:raise HTTPException(400,f'Isian {key} tidak valid (maksimal {maximum} karakter).')
    return s
def status(s):
    p=s['prediction']
    if s['status_mahasiswa'].lower()!='aktif':return 'Lulus (data simulasi)' if s['status_mahasiswa'].lower()=='lulus' else 'DO (data simulasi)'
    if p.get('melewati_batas_berjalan'):return 'Lewat tenggat berjalan'
    if p.get('lama_studi_perkiraan_bulan') is None:return 'Belum diprediksi'
    return 'Melebihi ambang' if p.get('melewati_ambang') else 'Dalam ambang'
env.filters['status']=status
env.filters['fmt']=lambda x: '—' if x is None else str(round(x,2)).replace('.',',') if isinstance(x,float) else str(x)
def stats(rows):
    return dict(total=len(rows),active=sum(s['status_mahasiswa']=='aktif' for s in rows),ontime=sum(status(s)=='Dalam ambang' for s in rows),late=sum(status(s)=='Melebihi ambang' for s in rows),overdue=sum(status(s)=='Lewat tenggat berjalan' for s in rows),pending=sum(status(s)=='Belum diprediksi' for s in rows),unassigned=sum(not s['pembimbing_akademik'] for s in rows),graduated=sum(s['status_mahasiswa']=='lulus' for s in rows))
def filtered(req,rows):
    from react_contract import selected_sem, legacy_status
    q=req.query_params.get('q','').casefold().strip();year=req.query_params.get('year','');state=req.query_params.get('state','');status_filter=req.query_params.get('status','');pa=req.query_params.get('pa',req.query_params.get('advisor',''))
    shown=[s for s in rows if (not q or q in (s['nim']+' '+s['nama_mahasiswa']).casefold()) and (not year or str(s['angkatan'])==year) and (not status_filter or (legacy_status(s)==status_filter or display_status(s)==status_filter)) and (not pa or (pa=='missing' and not s['pembimbing_akademik']) or s['pembimbing_akademik']==pa)]
    if state in ('Dalam ambang','Melebihi ambang','Lewat tenggat berjalan','Belum diprediksi','Lulus (data simulasi)','DO (data simulasi)','Lulus','DO','Tepat Waktu','Telat Lulus','Belum Diprediksi'):shown=[s for s in shown if status(s)==state or display_status(s)==state]
    sem=selected_sem(req.query_params.get('sem','4'));cond=req.query_params.get('condition','')
    def delta(s):
        v=s.get('ips_sem'+str(sem));old=s.get('ips_sem'+str(sem-1)) if sem>1 else None
        return None if v is None or old is None else round(v-old,2)
    if cond:
        shown=[s for s in shown if {'up':lambda v:v is not None and v>0,'down':lambda v:v is not None and v<0,'stable':lambda v:v==0,'missing':lambda v:v is None}.get(cond,lambda v:True)(delta(s))]
    sort=req.query_params.get('sort','')
    if sort in ('low','high'):
        shown.sort(key=lambda s:(s.get('ipk_terakhir_tersedia') is None,(s.get('ipk_terakhir_tersedia') or 0)*(1 if sort=='low' else -1),s['nim']))
    return shown
def paginate(req,rows,size=18):
    try:p=int(req.query_params.get('p','1'))
    except ValueError:p=1
    total=max(1,math.ceil(len(rows)/size));p=min(max(1,p),total)
    return rows[(p-1)*size:p*size],p,total,lambda n:'?'+urlencode(dict(req.query_params)|{'p':n})
def confirmations(c,u):
    w,params=query_scope(u,'f')
    result=[]
    for r in c.execute('SELECT f.*,s.data FROM confirmations f JOIN students s ON f.nim=s.nim'+w+' ORDER BY f.created DESC',params):
        sessions=[]
        for mid in json.loads(r['session_ids']):
            meeting=c.execute("SELECT start_at,end_at,completed_date,state,advisor,CASE WHEN EXISTS(SELECT 1 FROM mentoring_demo md WHERE md.id=mentoring.id) THEN 1 ELSE 0 END AS demo FROM mentoring WHERE id=? AND nim=?",(mid,r['nim'])).fetchone()
            if meeting:sessions.append(dict(meeting))
        result.append(dict(r)|{'name':json.loads(r['data'])['nama_mahasiswa'],'sessions':sessions})
    return result
def appointments(c,u):
    w,params=query_scope(u,'m')
    return [dict(r)|{'name':json.loads(r['data'])['nama_mahasiswa'],'topic':r['topic'].replace(' (contoh)','') if r['demo'] else r['topic'],'response':r['response'] if r['state']=='Ditolak' else None} for r in c.execute('SELECT m.*,s.data,CASE WHEN EXISTS(SELECT 1 FROM mentoring_demo md WHERE md.id=m.id) THEN 1 ELSE 0 END AS demo FROM mentoring m JOIN students s ON m.nim=s.nim'+w+' ORDER BY m.start_at DESC',params)]
def achievements(c,u):
    if u['role']=='dosen':
        w=' WHERE s.advisor=?';params=(u['ref'],)
    elif u['role']=='mahasiswa':w=' WHERE a.nim=?';params=(u['ref'],)
    else:w='';params=()
    return [dict(r)|{'name':json.loads(r['data'])['nama_mahasiswa'],'illustrative_title':(r['seed_title']+' '+str(r['seed_year'])) if r['seed_title'] and r['detail_state']!='Terverifikasi' else None} for r in c.execute('SELECT a.*,s.data,s.cohort,ad.title AS detail_title,COALESCE(ad.period,CAST(am.year AS TEXT)) AS period,am.title AS seed_title,am.year AS seed_year,am.source_note AS seed_source,ad.evidence AS detail_evidence,ad.state AS detail_state,ad.review_note AS detail_review_note FROM achievements a JOIN students s ON a.nim=s.nim LEFT JOIN achievement_details ad ON ad.id=a.id LEFT JOIN achievement_seed_metadata am ON am.id=a.id'+w+' ORDER BY a.created DESC,a.id',params)]
def safe_next(raw):
    s=str(raw or '').strip()
    if s.startswith('/') and not s.startswith('//') and '\n' not in s and '\r' not in s:
        return s
    return ''

@app.get('/')
@app.get('/login')
def home(req:Request):
    nxt=safe_next(req.query_params.get('next'))
    u=user(req)
    if u:return redirect(nxt or '/dashboard')
    extra={'next_url':nxt}
    if nxt.startswith('/maba-form'):
        extra.update(selected='mahasiswa',invite_notice='Masuk dengan akun mahasiswa (NIM) untuk langsung mengisi Formulir Minat & Bakat.')
    return render(req,'login.html',**extra)
@app.get('/kajur/login')
def kajur_home(req:Request):
    u=user(req)
    if u and u['role']=='kajur':return redirect('/dashboard')
    return render(req,'login.html',kajur_login=True,selected='kajur',title='Portal Ketua Jurusan')

_failures={}
@app.post('/login')
@app.post('/kajur/login')
async def login(req:Request):
    f=await form(req);is_kajur=req.url.path=='/kajur/login'
    role='kajur' if is_kajur else str(f.get('role',''))
    nxt=safe_next(f.get('next') or req.query_params.get('next'))
    def login_error(message):
        return render(req,'login.html',error=message,selected=role,kajur_login=is_kajur,next_url=nxt,title='Portal Ketua Jurusan' if is_kajur else 'Masuk')
    if not is_kajur and role not in ('admin','dosen','mahasiswa'):raise HTTPException(403,'Gunakan halaman login sesuai peran.')
    ident=str(f.get('identity','')).strip();pw=str(f.get('password',''))
    with connect() as c:
        r=c.execute('SELECT * FROM users WHERE role=? AND lower(login)=lower(?)',(role,ident)).fetchone()
        if not r:
            r=c.execute('SELECT u.* FROM login_aliases a JOIN users u ON u.id=a.user_id WHERE a.role=? AND u.role=? AND lower(a.alias)=lower(?)',(role,role,ident)).fetchone()
    # NIP and username share the same retry budget.
    t=time.monotonic();key=(role,(r['login'] if r else ident).casefold())
    for k,v in list(_failures.items()):
        if t-v[0]>300:_failures.pop(k,None)
    if _failures.get(key,(0,0))[1]>=8:return login_error('Terlalu banyak percobaan. Coba kembali dalam 5 menit.')
    if not r or len(pw)>128 or not verify_password(pw,r['password']):
        if len(_failures)<5000 or key in _failures:_failures[key]=(t,_failures.get(key,(t,0))[1]+1)
        return login_error('Identitas atau kata sandi tidak sesuai.')
    if r['local_initial'] and not local_allowed(req,strict=strict_initial_account(r)):return login_error('Akun awal hanya dapat digunakan secara lokal. Hubungi admin.')
    _failures.pop(key,None)
    req.session.clear();req.session.update(uid=r['id'],auth_version=r['auth_version'])
    if role=='mahasiswa':
        with connect() as c:
            s=owned(c,dict(r),r['ref'])
            if s['status_mahasiswa']=='aktif':c.execute('UPDATE students SET reminder_anchor=COALESCE(reminder_anchor,?) WHERE nim=?',(now().date().isoformat(),r['ref']))
        if nxt:return redirect(nxt)
    return redirect('/dashboard')
@app.post('/logout')
async def logout(req:Request):
    await form(req);u=user(req);req.session.clear();return redirect('/kajur/login' if u and u['role']=='kajur' else '/')
@app.get('/model-results')
def prediction_api(req:Request):
    u=need(req,'admin','dosen','mahasiswa','kajur')
    with connect() as c:rows=filtered(req,scope(c,u))
    return {'model':MODEL_VERSION,'tanggal_data':SNAPSHOT,'ambang_bulan':48,'data':[s['prediction']|{'jumlah_prestasi':s['jumlah_prestasi'],'prestasi_tercakup':s['prestasi_tercakup']} for s in rows]}
@app.post('/predict/manual')
async def predict_manual(req:Request):
    u=need(req);f=await form(req)
    mode=str(f.get('mode','cohort'));selected=None
    if mode not in ('cohort','student'):raise HTTPException(400,'Mode simulasi tidak valid.')
    if u['role']=='mahasiswa' and mode!='student':raise HTTPException(403,'Mahasiswa hanya dapat menyimulasikan prediksi dirinya sendiri.')
    if mode=='student':
        nim=text_field(f,'nim',30)
        with connect() as c:selected=owned(c,u,nim)
        if selected['status_mahasiswa']!='aktif':raise HTTPException(400,'Pilih mahasiswa aktif.')
        if str(f.get('angkatan',''))!=str(selected['angkatan']):raise HTTPException(400,'Angkatan harus sesuai mahasiswa yang dipilih.')
    try:
        result=manual_prediction(f,MODEL,MANIFEST)
        if selected:result['student']={'nim':selected['nim'],'name':selected['nama_mahasiswa']}
        return JSONResponse(jsonable_encoder(result))
    except ValueError as e:raise HTTPException(400,str(e))
@app.post('/predict')
async def predict(req:Request):
    u=need(req,'admin','dosen','kajur');f=await form(req);nim=str(f.get('nim',''))
    with connect() as c:
        rows=[owned(c,u,nim)] if nim else scope(c,u)
        if not nim and f.get('year'):rows=[s for s in rows if str(s['angkatan'])==f.get('year')]
        for s in sorted(rows,key=lambda a:a['nim']):lock_student(c,s['nim'])
        result=recalculate(c,[s['nim'] for s in rows])
        audit(c,u,'Hitung ulang prediksi',nim or 'cakupan pengguna',None,{'jumlah':len(result),'model':MODEL_VERSION})
    flash(req,f'Estimasi berhasil diperbarui: {sum(p["lama_studi_perkiraan_bulan"] is not None for p in result)} dari {len(result)} mahasiswa.')
    return redirect('/detail/'+nim if nim else '/prediksi')
@app.get('/detail/{nim}')
def detail(req:Request,nim:str):
    u=need(req,'admin','dosen','mahasiswa','kajur')
    with connect() as c:
        s=owned(c,u,nim);r=reminders(c,[s])[nim];pr=c.execute('SELECT phone,email,bio,photo_type,CASE WHEN document IS NULL THEN 0 ELSE 1 END AS has_document FROM profiles WHERE nim=?',(nim,)).fetchone()
        history=[dict(n) for n in c.execute('SELECT * FROM notes WHERE nim=? ORDER BY created DESC',(nim,))] if u['role']=='kajur' else [] if u['role']=='admin' else [dict(n) for n in c.execute('SELECT * FROM notes WHERE nim=? AND '+('advisor=?' if u['role']=='dosen' else 'shared=1')+' ORDER BY created DESC',(nim,u['ref']) if u['role']=='dosen' else (nim,))]
    return render(req,u=u,page='detail',title='Detail Mahasiswa',s=s,reminder=r,profile=dict(pr) if pr else {},history=history)
@app.post('/note/{nim}')
async def add_note(req:Request,nim:str):
    u=need(req,'dosen');f=await form(req);body=text_field(f,'body',3000)
    with connect() as c:
        lock_student(c,nim);owned(c,u,nim)
        note_id=secrets.token_hex(12)
        c.execute('INSERT INTO notes VALUES(?,?,?,?,?,?)',(note_id,nim,u['ref'],body,int(f.get('shared')=='yes'),stamp()))
        scheduled=text_field(f,'scheduled',10,False)
        if scheduled:
            try:datetime.strptime(scheduled,'%Y-%m-%d')
            except ValueError:raise HTTPException(400,'Tanggal catatan tidak valid.')
            c.execute('INSERT INTO note_schedule(id,scheduled) VALUES(?,?)',(note_id,scheduled))
        audit(c,u,'Tambah catatan pendampingan',nim,None,{'dibagikan':f.get('shared')=='yes'})
    flash(req,'Catatan pendampingan tersimpan.');return redirect('/detail/'+nim)
@app.get('/export')
def export(req:Request):
    u=need(req,'admin','dosen','kajur')
    with connect() as c:rows=filtered(req,scope(c,u))
    o=io.StringIO();w=csv.writer(o);w.writerow(['NIM','Nama','Angkatan','PA','Sumber PA','PA SK awal','Status simulasi','IPK semester 4','SKS semester 4','Prestasi terverifikasi s.d. semester 4','Durasi estimasi (bulan)','Estimasi bulan lulus','Rentang (bulan)','Status ambang 48 bulan','Alasan/tindak lanjut','Tanggal data','Model','Catatan'])
    safe=lambda v:"'"+v if isinstance(v,str) and v.startswith(('=','+','-','@','\t','\r')) else v
    for s in rows:
        p=s['prediction'];w.writerow([safe(v) for v in [s['nim'],s['nama_mahasiswa'],s['angkatan'],s['pembimbing_akademik'],s['pa_source'],s['pa_original'],s['status_mahasiswa'],s['ipk_sem4'],s['sks_kumulatif_sem4'],s['jumlah_prestasi'],p.get('lama_studi_perkiraan_bulan'),p.get('perkiraan_bulan_lulus'),p.get('rentang_teks'),display_status(s),p.get('alasan_tindak_lanjut_pa') or p.get('alasan'),SNAPSHOT,MODEL_VERSION,'Simulasi; bukan keputusan akademik']])
    return Response('\ufeff'+o.getvalue(),media_type='text/csv; charset=utf-8',headers={'Content-Disposition':'attachment; filename=laporan-lama-studi-v72.csv'})
# Profile self-service; photos are normalized and documents only downloadable by authorized roles.
async def upload_bytes(f,key,max_size):
    obj=f.get(key)
    if not isinstance(obj,UploadFile) or not obj.filename:return None
    data=await obj.read(max_size+1)
    if not data or len(data)>max_size:raise HTTPException(400,'Berkas kosong atau melebihi batas ukuran.')
    return data
@app.post('/profil')
async def upload_profile(req:Request):
    u=need(req,'mahasiswa');f=await form(req)
    phone=text_field(f,'phone',40,False);email=text_field(f,'email',160,False);bio=text_field(f,'bio',1000,False)
    if email and not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',email):raise HTTPException(400,'Format email tidak valid.')
    photo=await upload_bytes(f,'photo',3*1024*1024);doc=await upload_bytes(f,'document',5*1024*1024)
    if photo:
        try:
            with Image.open(io.BytesIO(photo)) as im:
                if im.format not in ('JPEG','PNG') or im.width*im.height>16_000_000:raise ValueError()
                im=ImageOps.exif_transpose(im).convert('RGB');im=ImageOps.fit(im,(450,600),method=Image.Resampling.LANCZOS,centering=(.5,.4));out=io.BytesIO();im.save(out,'JPEG',quality=88);photo=out.getvalue()
        except (UnidentifiedImageError,ValueError,OSError,Image.DecompressionBombError):raise HTTPException(400,'Foto harus JPEG/PNG yang valid (maks. 3 MB).')
    if doc and not (doc.startswith(b'%PDF-') and b'%%EOF' in doc[-2048:]):raise HTTPException(400,'Dokumen harus PDF yang valid (maks. 5 MB).')
    with connect() as c:
        lock_student(c,u['ref'])
        previous=c.execute('SELECT bio,phone,email FROM profiles WHERE nim=?',(u['ref'],)).fetchone()
        if 'bio' not in f and previous:bio=previous['bio'] or ''
        c.execute('INSERT INTO profiles(nim,phone,email,bio,photo,photo_type,document) VALUES(?,?,?,?,?,?,?) ON CONFLICT(nim) DO UPDATE SET phone=excluded.phone,email=excluded.email,bio=excluded.bio,photo=COALESCE(excluded.photo,profiles.photo),photo_type=COALESCE(excluded.photo_type,profiles.photo_type),document=COALESCE(excluded.document,profiles.document)',(u['ref'],phone,email,bio,photo,'image/jpeg' if photo else None,doc))
        audit(c,u,'Perbarui profil',u['ref'],None,{'foto_diperbarui':bool(photo),'dokumen_diperbarui':bool(doc)})
    flash(req,'Profil berhasil diperbarui. Data akademik resmi tidak diubah.');return redirect('/profil')
@app.get('/profile-file/{nim}/{kind}')
def profile_file(req:Request,nim:str,kind:str):
    u=need(req,'admin','dosen','mahasiswa','kajur')
    with connect() as c:
        owned(c,u,nim);r=c.execute('SELECT photo,document FROM profiles WHERE nim=?',(nim,)).fetchone()
    if not r or kind not in ('photo','document') or r[kind] is None:raise HTTPException(404)
    return Response(bytes(r[kind]),media_type='image/jpeg' if kind=='photo' else 'application/pdf',headers={'Content-Disposition':'inline' if kind=='photo' else 'attachment; filename=profil-'+nim+'.pdf'})
# Mentoring state machine.
def parse_time(raw):
    try:
        d=datetime.fromisoformat(raw)
        if d.tzinfo is not None or len(raw)!=16:raise ValueError()
        return d.replace(tzinfo=TZ)
    except ValueError:raise HTTPException(400,'Tanggal dan jam harus valid (WITA).')
@app.post('/bimbingan/request')
async def request_mentoring(req:Request):
    u=need(req,'mahasiswa');f=await form(req);raw=str(f.get('start','')) or (str(f.get('date',''))+'T'+str(f.get('time','')));start=parse_time(raw);end=parse_time(str(f.get('end',''))) if f.get('end') else start+timedelta(minutes=30);topic=text_field(f,'topic',500)
    if start<=now() or end<=start or (end-start).total_seconds()>8*3600:raise HTTPException(400,'Pilih tanggal dan waktu bimbingan di masa depan (WITA).')
    nim=u['ref']
    with connect() as c:
        lock_student(c,nim);s=owned(c,u,nim);pa=s['pembimbing_akademik']
        if s['status_mahasiswa']!='aktif' or not pa:raise HTTPException(400,'Bimbingan hanya untuk mahasiswa aktif dengan PA terdata.')
        a,b=start.isoformat(timespec='seconds'),end.isoformat(timespec='seconds')
        if c.execute("SELECT 1 FROM mentoring WHERE nim=? AND state IN ('Menunggu PA','Disetujui') AND start_at<? AND end_at>?",(nim,b,a)).fetchone():raise HTTPException(409,'Jadwal bertabrakan dengan permintaan atau jadwal Anda.')
        c.execute('INSERT INTO mentoring(id,nim,advisor,start_at,end_at,topic,state,request_at) VALUES(?,?,?,?,?,?,?,?)',(secrets.token_hex(12),nim,pa,a,b,topic,'Menunggu PA',stamp()))
        c.execute('UPDATE students SET reminder_anchor=COALESCE(reminder_anchor,?) WHERE nim=?',(now().date().isoformat(),nim))
        audit(c,u,'Ajukan jadwal bimbingan',nim,None,{'pa':pa,'jadwal':a})
    flash(req,'Permintaan bimbingan telah diajukan.');return redirect('/bimbingan')
@app.post('/bimbingan/{mid}/action')
async def mentoring_action(req:Request,mid:str):
    u=need(req,'dosen','mahasiswa','kajur');f=await form(req);action=str(f.get('action',''));note=text_field(f,'response',500,False)
    with connect() as c:
        r=c.execute('SELECT * FROM mentoring WHERE id=?',(mid,)).fetchone()
        if not r:raise HTTPException(404)
        if u['role']=='kajur' and not note:raise HTTPException(400,'Alasan tindakan Kajur wajib diisi.')
        # Serialize PA approvals across their students (all relevant student rows).
        if u['role'] in ('dosen','kajur'):
            if u['role']=='dosen' and r['advisor']!=u['ref']:raise HTTPException(404)
            for nim in sorted({x['nim'] for x in student_rows(c,'WHERE advisor=?',(r['advisor'],))}|{r['nim']}):lock_student(c,nim)
        else:lock_student(c,r['nim'])
        r=c.execute('SELECT * FROM mentoring WHERE id=?',(mid,)).fetchone();owned(c,u,r['nim'])
        old=r['state']
        if u['role']=='mahasiswa':raise HTTPException(403,'Pembatalan dan perubahan status hanya dilakukan oleh dosen PA.')
        if action=='cancel' and u['role']=='dosen' and old in ('Menunggu PA','Disetujui'):state='Dibatalkan'
        elif u['role'] in ('dosen','kajur') and action=='approve' and old=='Menunggu PA':
            if now()>=datetime.fromisoformat(r['start_at']):raise HTTPException(400,'Waktu permintaan telah lewat, minta jadwal baru.')
            if c.execute("SELECT 1 FROM mentoring WHERE advisor=? AND state='Disetujui' AND id<>? AND start_at<? AND end_at>?",(r['advisor'],mid,r['end_at'],r['start_at'])).fetchone():raise HTTPException(409,'Waktu bentrok dengan jadwal PA yang dikonfirmasi.')
            state='Disetujui'
        elif u['role'] in ('dosen','kajur') and action=='reject' and old=='Menunggu PA':state='Ditolak'
        elif u['role'] in ('dosen','kajur') and action=='complete' and old=='Disetujui':
            state='Selesai'
        else:raise HTTPException(409,'Perubahan status ini tidak diizinkan.')
        early_demo=state=='Selesai' and now()<datetime.fromisoformat(r['end_at'])
        c.execute('UPDATE mentoring SET state=?,response=?,completed_at=?,completed_date=? WHERE id=?',(state,note if state=='Ditolak' else None,stamp() if state=='Selesai' else None,now().date().isoformat() if state=='Selesai' else None,mid))
        if early_demo:c.execute('INSERT INTO mentoring_demo(id) VALUES(?) ON CONFLICT(id) DO NOTHING',(mid,))
        audit(c,u,'Status bimbingan',mid,old,state,note if state=='Ditolak' or u['role']=='kajur' else None)
        if state=='Selesai':sync_confirmation(c,r['nim'])
    flash(req,'Status bimbingan diperbarui. Empat sesi selesai akan otomatis diteruskan ke Kajur.');return redirect('/bimbingan')
# Kajur confirmation and authorized PDF.
def get_confirmation(c,u,cid):
    r=c.execute('SELECT f.*,s.data FROM confirmations f JOIN students s ON f.nim=s.nim WHERE f.id=?',(cid,)).fetchone()
    if not r or (u['role']=='mahasiswa' and r['nim']!=u['ref']) or (u['role']=='dosen' and r['advisor']!=u['ref']):raise HTTPException(404)
    return r
@app.post('/konfirmasi/{cid}/decision')
async def decision(req:Request,cid:str):
    u=need(req,'kajur');f=await form(req);action=str(f.get('action',''));note=text_field(f,'note',500,False)
    if action not in ('confirm','reject') or (action=='reject' and not note):raise HTTPException(400,'Alasan penolakan wajib diisi.')
    if action=='confirm':note=''
    with connect() as c:
        r=get_confirmation(c,u,cid);lock_student(c,r['nim']);r=get_confirmation(c,u,cid)
        if r['state']!='Menunggu Kajur':raise HTTPException(409,'Pengajuan sudah diputuskan.')
        c.execute('UPDATE confirmations SET state=?,decided=?,decision_by=?,note=? WHERE id=?',('Disetujui Kajur' if action=='confirm' else 'Perlu perbaikan',stamp(),u['login'],note,cid))
        audit(c,u,'Keputusan konfirmasi',cid,r['state'],'Disetujui Kajur' if action=='confirm' else 'Perlu perbaikan',note)
    flash(req,'Keputusan Kajur tersimpan.');return redirect('/konfirmasi')
@app.post('/konfirmasi/{cid}/resubmit')
async def resubmit(req:Request,cid:str):
    u=need(req,'dosen','kajur');f=await form(req);note=text_field(f,'note',500)
    with connect() as c:
        r=get_confirmation(c,u,cid);lock_student(c,r['nim']);r=get_confirmation(c,u,cid)
        if r['state']!='Perlu perbaikan':raise HTTPException(409,'Pengajuan tidak perlu dikirim ulang.')
        c.execute("UPDATE confirmations SET state='Menunggu Kajur',note=?,decided=NULL,decision_by=NULL WHERE id=?",('Tanggapan PA: '+note,cid))
        audit(c,u,'Kirim ulang konfirmasi',cid,r['state'],'Menunggu Kajur',note)
    flash(req,'Konfirmasi dikirim ulang ke Kajur.');return redirect('/konfirmasi')
def completed_meetings(c,r):
    meetings=[c.execute('SELECT * FROM mentoring WHERE id=? AND nim=? AND state=?',(i,r['nim'],'Selesai')).fetchone() for i in json.loads(r['session_ids'])]
    if len(meetings)!=4 or any(m is None for m in meetings):raise HTTPException(409,'Riwayat sesi tidak lengkap.')
    return [dict(m) for m in meetings]

@app.get('/konfirmasi/{cid}/pdf')
def confirmation_pdf(req:Request,cid:str):
    u=need(req,'admin','dosen','mahasiswa','kajur')
    with connect() as c:
        r=get_confirmation(c,u,cid)
        if r['state']!='Disetujui Kajur':raise HTTPException(409,'PDF tersedia setelah disetujui Kajur.')
        meetings=completed_meetings(c,r);r=dict(r)
        contains_demo=any(c.execute('SELECT 1 FROM mentoring_demo WHERE id=?',(m['id'],)).fetchone() for m in meetings)
    token=verification_token(keyfile.read_text(),r,meetings)
    base=str(req.base_url).rstrip('/')
    verify_url=base+'/verifikasi-kartu/'+r['id']+'?token='+token
    document=draw_control_card(ROOT,r,meetings,verify_url,contains_demo)
    return Response(document,media_type='application/pdf',headers={'Content-Disposition':f'attachment; filename=kartu-kontrol-{r["nim"]}-{r["cycle"]}.pdf'})

@app.get('/verifikasi-kartu/{cid}')
def verify_control_card(req:Request,cid:str,token:str=''):
    # QR shows a narrowly scoped proof of internal approval, no public personal student data.
    valid=False;decided=None
    if re.fullmatch(r'[a-f0-9]{40}',token) and re.fullmatch(r'[a-f0-9]{24}',cid):
        with connect() as c:
            r=c.execute('SELECT f.*,s.data FROM confirmations f JOIN students s ON f.nim=s.nim WHERE f.id=?',(cid,)).fetchone()
            if r and r['state']=='Disetujui Kajur':
                try:
                    meetings=completed_meetings(c,r)
                    valid=secrets.compare_digest(token,verification_token(keyfile.read_text(),r,meetings));decided=r['decided'] if valid else None
                except HTTPException:pass
    payload={'valid':valid,'status':'Disetujui Kajur (verifikasi internal simulasi)' if valid else 'Kode verifikasi tidak valid','reference':cid if valid else None,'decided':decided}
    if req.scope.get('portal_api') or req.headers.get('accept')=='application/json':return JSONResponse(payload,status_code=200 if valid else 404)
    html=f"""<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Verifikasi kartu kontrol</title><body style="margin:20px;font:16px system-ui;background:#f1f5fb;color:#173455"><main style="max-width:600px;margin:40px auto;padding:24px;background:white;border-radius:16px"><h1>Verifikasi kartu kontrol</h1><h2 style="color:{'#187451' if valid else '#b52d46'}">{escape(payload['status'])}</h2>{f'<p>Referensi: {escape(cid)}</p><p>Waktu persetujuan: {escape(str(decided))}</p>' if valid else ''}<p>Dokumen simulasi proyek, bukan surat resmi atau tanda tangan elektronik tersertifikasi.</p><p>QR memvalidasi persetujuan yang tersimpan pada aplikasi ini, bukan identitas penandatangan resmi.</p><a href="/login">Kembali ke portal</a></main></body></html>"""
    return HTMLResponse(html,status_code=200 if valid else 404)
# Student activities and achievement verification.
@app.post('/prestasi/add')
async def add_achievement(req:Request):
    u=need(req,'mahasiswa');f=await form(req);kind=str(f.get('kind',''));title=text_field(f,'title',180);category=text_field(f,'category',80);level=text_field(f,'level',80);result=text_field(f,'result',120);evidence=text_field(f,'evidence',500);period=text_field(f,'period',80,False)
    try:semester=int(str(f.get('semester','')))
    except ValueError:raise HTTPException(400,'Semester tidak valid.')
    if kind=='prestasi' and category.casefold()=='organisasi':raise HTTPException(400,'Jabatan organisasi dicatat sebagai kegiatan, bukan prestasi lomba.')
    if kind=='prestasi' and result.casefold() in ('peserta','partisipasi','keikutsertaan','tidak ada','-'):raise HTTPException(400,'Partisipasi tanpa capaian harus diajukan sebagai kegiatan.')
    if kind not in ('prestasi','kegiatan') or not 1<=semester<=24:raise HTTPException(400,'Jenis atau semester tidak valid.')
    with connect() as c:
        lock_student(c,u['ref']);s=owned(c,u,u['ref'])
        if s['status_mahasiswa']!='aktif':raise HTTPException(400,'Hanya mahasiswa aktif yang dapat mengajukan.')
        elapsed=max(0,(now().year-s['angkatan'])*12+now().month-8);maxsem=min(24,elapsed//6+1)
        if semester>maxsem:raise HTTPException(400,'Semester kegiatan belum berjalan.')
        if c.execute('SELECT 1 FROM achievements WHERE nim=? AND lower(title)=lower(?) AND semester=? AND source=? AND state<>?',(u['ref'],title,semester,'lokal','Ditolak')).fetchone():raise HTTPException(409,'Kegiatan dengan nama dan semester sama sudah diajukan.')
        id=secrets.token_hex(12);c.execute('INSERT INTO achievements(id,nim,event_id,kind,category,level,result,semester,verified,state,source,title,evidence,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',(id,u['ref'],'lokal-'+id,kind,category,level,result,semester,0,'Menunggu verifikasi','lokal',title,evidence,stamp()))
        if period:c.execute('INSERT INTO achievement_details(id,period) VALUES(?,?)',(id,period))
        audit(c,u,'Ajukan prestasi/kegiatan',id,None,{'jenis':kind,'status':'Menunggu verifikasi'})
    flash(req,'Catatan dikirim. Prestasi kuliah terverifikasi hingga semester 4 otomatis diperhitungkan dalam estimasi kelulusan.');return redirect('/prestasi')
@app.post('/prestasi/{aid}/detail')
async def achievement_detail(req:Request,aid:str):
    u=need(req,'mahasiswa');f=await form(req)
    title=text_field(f,'title',180);period=text_field(f,'period',80,False);evidence=text_field(f,'evidence',500)
    with connect() as c:
        r=c.execute('SELECT * FROM achievements WHERE id=?',(aid,)).fetchone()
        if not r or r['nim']!=u['ref'] or r['source']!='simulasi':raise HTTPException(404,'Catatan prestasi tidak ditemukan.')
        lock_student(c,r['nim']);old=c.execute('SELECT * FROM achievement_details WHERE id=?',(aid,)).fetchone()
        if old and old['state']=='Terverifikasi':raise HTTPException(409,'Detail sudah terverifikasi.')
        c.execute("INSERT INTO achievement_details(id,title,period,evidence,state) VALUES(?,?,?,?,'Menunggu verifikasi') ON CONFLICT(id) DO UPDATE SET title=excluded.title,period=excluded.period,evidence=excluded.evidence,state=excluded.state,review_note=NULL",(aid,title,period,evidence))
        audit(c,u,'Lengkapi nama prestasi',aid,None,{'nama':title,'periode':period})
    flash(req,'Detail prestasi diajukan untuk verifikasi.');return redirect('/prestasi')
@app.post('/prestasi/{aid}/detail/verify')
async def verify_achievement_detail(req:Request,aid:str):
    u=need(req,'admin','dosen','kajur');f=await form(req);action=str(f.get('action',''));note=text_field(f,'note',500,False)
    if action not in ('approve','reject') or action=='reject' and not note:raise HTTPException(400,'Tindakan atau alasan tidak valid.')
    with connect() as c:
        r=c.execute('SELECT a.nim,d.state FROM achievements a JOIN achievement_details d ON d.id=a.id WHERE a.id=?',(aid,)).fetchone()
        if not r:raise HTTPException(404)
        lock_student(c,r['nim']);owned(c,u,r['nim'])
        current=c.execute('SELECT state FROM achievement_details WHERE id=?',(aid,)).fetchone()
        if current['state']!='Menunggu verifikasi':raise HTTPException(409,'Detail sudah diputuskan.')
        state='Terverifikasi' if action=='approve' else 'Ditolak'
        c.execute('UPDATE achievement_details SET state=?,review_note=? WHERE id=?',(state,note,aid))
        audit(c,u,'Verifikasi detail prestasi',aid,'Menunggu verifikasi',state,note)
    flash(req,'Verifikasi detail tersimpan.');return redirect('/prestasi')
@app.post('/prestasi/{aid}/verify')
async def verify_achievement(req:Request,aid:str):
    u=need(req,'dosen','admin','kajur');f=await form(req);action=str(f.get('action',''));note=text_field(f,'note',500,False)
    if action not in ('approve','reject') or (action=='reject' and not note):raise HTTPException(400,'Alasan penolakan wajib diisi.')
    with connect() as c:
        p=c.execute('SELECT * FROM achievements WHERE id=?',(aid,)).fetchone()
        if not p:raise HTTPException(404)
        lock_student(c,p['nim']);s=owned(c,u,p['nim']);p=c.execute('SELECT * FROM achievements WHERE id=?',(aid,)).fetchone()
        if p['source']!='lokal' or p['state']!='Menunggu verifikasi':raise HTTPException(409,'Catatan ini tidak menunggu verifikasi lokal.')
        if action=='approve' and p['kind']=='prestasi' and s['prestasi_sumber']=='simulasi':
            # Conservative deduplication against the sparse historical source; never guess that an identical record is a new event.
            dup=c.execute("SELECT 1 FROM achievements WHERE nim=? AND id<>? AND kind='prestasi' AND verified=1 AND source<>'topik3' AND semester=? AND lower(category)=lower(?) AND lower(level)=lower(?) AND lower(result)=lower(?)",(p['nim'],aid,p['semester'],p['category'],p['level'],p['result'])).fetchone()
            if dup:raise HTTPException(409,'Detail sama dengan catatan terverifikasi. Rekonsiliasi sebelum menghitung event baru.')
        c.execute('UPDATE achievements SET verified=?,state=?,review_note=? WHERE id=?',(int(action=='approve'),'Terverifikasi' if action=='approve' else 'Ditolak',note,aid))
        recalculate(c,[p['nim']])
        audit(c,u,'Verifikasi prestasi',aid,p['state'],'Terverifikasi' if action=='approve' else 'Ditolak',note)
    flash(req,'Verifikasi tersimpan; fitur dan estimasi diperbarui sesuai cakupan sumber.');return redirect('/prestasi')
@app.post('/password')
async def password(req:Request):
    u=need(req);f=await form(req);old=str(f.get('old',''));new=str(f.get('new',''));confirm=str(f.get('confirm',''))
    with connect() as c:
        r=c.execute('SELECT password FROM users WHERE id=?',(u['id'],)).fetchone()
        if len(old)>128 or not verify_password(old,r['password']) or not 12<=len(new)<=128 or new!=confirm or new.casefold() in (u['login'].casefold(),old.casefold()) or new.isdigit():raise HTTPException(400,'Sandi lama salah atau sandi baru harus 12–128 karakter dan berbeda.')
        c.execute('UPDATE users SET password=?,local_initial=0,auth_version=auth_version+1 WHERE id=?',(hash_password(new),u['id']))
        audit(c,u,'Ubah kata sandi',u['login'],None,{'status':'diperbarui'})
    req.session['auth_version']=u['auth_version']+1;flash(req,'Kata sandi diperbarui.');return redirect('/pengaturan')
@app.post('/pengguna/create')
async def provision(req:Request):
    u=need(req,'admin','kajur');f=await form(req);role=str(f.get('role',''));ref=text_field(f,'ref',160,False);login=text_field(f,'login',80,False)
    allowed=('dosen','mahasiswa','admin','kajur') if u['role']=='kajur' else ('dosen','mahasiswa')
    if role not in allowed:raise HTTPException(403,'Peran tidak diizinkan.')
    try:
        with connect() as c:
            ident,pw=create_account(c,role,ref,login);audit(c,u,'Buat akun',ident,None,{'role':role})
    except ValueError as e:raise HTTPException(400,str(e))
    return render(req,u=u,page='pengguna',title='Akun Baru',generated={'login':ident,'password':pw,'kind':'create'},accounts=[],advisors=[])
@app.post('/pengguna/{uid}/reset')
async def reset_account(req:Request,uid:int):
    u=need(req,'admin','kajur');f=await form(req)
    if f.get('confirm')!='yes':raise HTTPException(400,'Konfirmasi reset diperlukan.')
    with connect() as c:
        r=c.execute('SELECT login,role FROM users WHERE id=?',(uid,)).fetchone()
        if not r:raise HTTPException(404)
        if r['role']=='kajur' or (u['role']=='admin' and r['role']=='admin'):raise HTTPException(403,'Reset akun berprivilege tidak diizinkan.')
        pw=secrets.token_urlsafe(15)
        c.execute('UPDATE users SET password=?,local_initial=1,auth_version=auth_version+1 WHERE id=?',(hash_password(pw),uid))
        audit(c,u,'Reset kata sandi',r['login'],None,{'role':r['role']})
    return render(req,u=u,page='pengguna',title='Reset Password',generated={'login':r['login'],'password':pw,'kind':'reset'},accounts=[],advisors=[])
# PA workflow. All updates lock the student row and check current state inside the same transaction.
def pa_request_rows(c,u):
    sql="SELECT p.*,s.data,s.advisor AS current_pa FROM pa_requests p JOIN students s ON s.nim=p.nim"
    where,args=('',())
    if u['role']=='mahasiswa':where,args=' WHERE p.nim=?',(u['ref'],)
    elif u['role']=='dosen':where,args=' WHERE p.advisor=?',(u['ref'],)
    return [dict(r)|{'name':json.loads(r['data'])['nama_mahasiswa']} for r in c.execute(sql+where+' ORDER BY p.created DESC,p.id',args)]

def pa_context(c,u,req):
    all_requests=pa_request_rows(c,u)
    current=None;available=[];candidates=[];q=req.query_params.get('q','').strip().casefold()
    registered={r['ref'] for r in c.execute("SELECT ref FROM users WHERE role='dosen'")}
    catalog=[{'name':r['name'],'login_ready':r['name'] in registered} for r in c.execute('SELECT name FROM advisor_catalog ORDER BY name')]
    if u['role']=='mahasiswa':
        current=owned(c,u,u['ref'])
        available=[a for a in catalog if a['login_ready']]
    elif u['role'] in ('dosen','kajur'):
        active_accounts={r['ref'] for r in c.execute("SELECT ref FROM users WHERE role='mahasiswa'")}
        if q:
            pending_nims={r['nim'] for r in c.execute("SELECT nim FROM pa_requests WHERE state='Menunggu'")}
            for s in student_rows(c):
                if q not in (s['nim']+' '+s['nama_mahasiswa']).casefold():continue
                if u['role']=='dosen' and (s['pembimbing_akademik'] or s['status_mahasiswa']!='aktif'):continue
                candidates.append({'nim':s['nim'],'name':s['nama_mahasiswa'],'cohort':s['angkatan'],'pa':s['pembimbing_akademik'],'original':s['pa_original'],'source':s['pa_source'],'status':s['status_mahasiswa'],'pending':s['nim'] in pending_nims,'account':s['nim'] in active_accounts})
    state=req.query_params.get('state','')
    displayed=[r for r in all_requests if not state or r['state']==state]
    page_rows,pg,pages,pagination=paginate(req,displayed,20)
    return {'current':current,'available':available,'catalog':catalog,'candidates':candidates[:30],'candidate_count':len(candidates),'pa_requests':page_rows,'request_total':len(displayed),'pending_count':sum(r['state']=='Menunggu' for r in all_requests),'pg':pg,'pages':pages,'pagination':pagination}

@app.get('/pa')
def pa_page(req:Request):
    u=need(req,'admin','kajur','dosen','mahasiswa')
    with connect() as c:context=pa_context(c,u,req)
    return render(req,u=u,page='pa',title='Penetapan & Pengajuan PA' if u['role']=='kajur' else 'Pengajuan PA',query=dict(req.query_params),**context)

@app.post('/pa/request')
async def submit_pa(req:Request):
    u=need(req,'mahasiswa','dosen');f=await form(req);reason=text_field(f,'reason',500,False)
    nim=u['ref'] if u['role']=='mahasiswa' else text_field(f,'nim',30)
    advisor=u['ref'] if u['role']=='dosen' else text_field(f,'advisor',160)
    with connect() as c:
        lock_student(c,nim)
        rows=student_rows(c,'WHERE nim=?',(nim,))
        if not rows:raise HTTPException(404,'Mahasiswa tidak ditemukan.')
        s=rows[0]
        if s['status_mahasiswa']!='aktif' or s['pembimbing_akademik']:raise HTTPException(409,'Pengajuan hanya untuk mahasiswa aktif tanpa PA. Hubungi Kajur untuk perubahan PA yang sudah ditetapkan.')
        if not c.execute("SELECT 1 FROM advisor_catalog WHERE name=?",(advisor,)).fetchone() or not c.execute("SELECT 1 FROM users WHERE role='dosen' AND ref=?",(advisor,)).fetchone():raise HTTPException(400,'Dosen tidak tersedia sebagai PA dengan akun aktif.')
        if not c.execute("SELECT 1 FROM users WHERE role='mahasiswa' AND ref=?",(nim,)).fetchone():raise HTTPException(400,'Mahasiswa belum memiliki akun; hubungi admin.')
        if c.execute("SELECT 1 FROM pa_requests WHERE nim=? AND state='Menunggu'",(nim,)).fetchone():raise HTTPException(409,'Sudah ada pengajuan PA yang menunggu.')
        rid=secrets.token_hex(12)
        c.execute("INSERT INTO pa_requests(id,nim,advisor,initiator,creator,state,reason,created) VALUES(?,?,?,?,?,'Menunggu',?,?)",(rid,nim,advisor,u['role'],u['login'],reason,stamp()))
        audit(c,u,'Ajukan PA',rid,None,{'nim':nim,'pa':advisor,'status':'Menunggu'},reason)
    flash(req,'Pengajuan PA dikirim. PA tetap kosong sampai pihak tujuan menyetujui.')
    return redirect('/pa')

@app.post('/pa/change-request')
async def submit_pa_change(req:Request):
    u=need(req,'mahasiswa');f=await form(req);advisor=text_field(f,'advisor',160);reason=text_field(f,'reason',450)
    nim=u['ref']
    with connect() as c:
        lock_student(c,nim)
        s=owned(c,u,nim)
        if s['status_mahasiswa']!='aktif' or not s['pembimbing_akademik']:raise HTTPException(409,'Permohonan pindah PA hanya untuk mahasiswa aktif yang sudah memiliki PA.')
        if s['pembimbing_akademik']==advisor:raise HTTPException(400,'Pilih dosen PA tujuan yang berbeda dari PA saat ini.')
        if not c.execute("SELECT 1 FROM advisor_catalog WHERE name=?",(advisor,)).fetchone() or not c.execute("SELECT 1 FROM users WHERE role='dosen' AND ref=?",(advisor,)).fetchone():raise HTTPException(400,'Dosen tujuan tidak tersedia dengan akun aktif.')
        if c.execute("SELECT 1 FROM pa_requests WHERE nim=? AND state='Menunggu'",(nim,)).fetchone():raise HTTPException(409,'Sudah ada permohonan PA yang menunggu keputusan.')
        rid=secrets.token_hex(12)
        c.execute("INSERT INTO pa_requests(id,nim,advisor,initiator,creator,state,reason,created) VALUES(?,?,?,?,?,'Menunggu',?,?)",(rid,nim,advisor,'mahasiswa',u['login'],'[Permohonan Pindah PA] '+reason,stamp()))
        audit(c,u,'Ajukan pindah PA',rid,s['pembimbing_akademik'],{'pa_tujuan':advisor,'status':'Menunggu'},reason)
    flash(req,'Permohonan pindah PA dikirim untuk ditinjau Ketua Jurusan.')
    return redirect('/pa')

@app.post('/pa/{rid}/decision')
async def decide_pa(req:Request,rid:str):
    u=need(req,'mahasiswa','dosen','kajur');f=await form(req);action=str(f.get('action',''));note=text_field(f,'note',500,False)
    if action not in ('approve','reject','cancel') or (action=='reject' and not note) or (u['role']=='kajur' and not note):raise HTTPException(400,'Tindakan tidak valid atau alasan belum diisi.')
    with connect() as c:
        r=c.execute('SELECT * FROM pa_requests WHERE id=?',(rid,)).fetchone()
        if not r:raise HTTPException(404)
        lock_student(c,r['nim']);r=c.execute('SELECT * FROM pa_requests WHERE id=?',(rid,)).fetchone()
        is_transfer=str(r['reason'] or '').startswith('[Permohonan Pindah PA]')
        participant=(u['role']=='mahasiswa' and u['ref']==r['nim']) or (u['role']=='dosen' and u['ref']==r['advisor'])
        if not participant and u['role']!='kajur':raise HTTPException(404)
        if is_transfer and u['role']!='kajur' and not (u['role']=='mahasiswa' and action=='cancel'):raise HTTPException(403,'Permohonan pindah PA hanya dapat disetujui atau ditolak oleh Ketua Jurusan.')
        if u['role']!='kajur':
            sender=u['role']==r['initiator']
            if (action=='cancel' and not sender) or (action!='cancel' and sender):raise HTTPException(403,'Hanya pihak penerima dapat menyetujui/menolak; pengirim dapat membatalkan.')
        if r['state']!='Menunggu':raise HTTPException(409,'Pengajuan sudah diputuskan.')
        s=student_rows(c,'WHERE nim=?',(r['nim'],))[0]
        if action=='approve':
            if s['status_mahasiswa']!='aktif' or (s['pembimbing_akademik'] and not is_transfer):raise HTTPException(409,'Mahasiswa bukan lagi aktif tanpa PA.')
            source='Penetapan Kajur' if u['role']=='kajur' else 'Pengajuan disetujui'
            change_pa(c,u,s,r['advisor'],source,note or 'Persetujuan pihak tujuan',rid)
        state={'approve':'Disetujui','reject':'Ditolak','cancel':'Dibatalkan'}[action]
        c.execute('UPDATE pa_requests SET state=?,decided=?,decision_by=?,decision_note=? WHERE id=?',(state,stamp(),u['login'],note,rid))
        audit(c,u,'Keputusan pengajuan PA',rid,'Menunggu',state,note)
    flash(req,'Keputusan pengajuan PA tersimpan.')
    return redirect('/pa')

@app.post('/pa/assign')
async def assign_pa(req:Request):
    u=need(req,'kajur');f=await form(req);nim=text_field(f,'nim',30);advisor=text_field(f,'advisor',160,False) or None;reason=text_field(f,'reason',500);expected=text_field(f,'expected_pa',160,False) or None
    with connect() as c:
        lock_student(c,nim);s=owned(c,u,nim)
        if s['pembimbing_akademik']!=expected:raise HTTPException(409,'PA sudah berubah. Muat ulang halaman sebelum menetapkan.')
        if advisor and not c.execute('SELECT 1 FROM advisor_catalog WHERE name=?',(advisor,)).fetchone():raise HTTPException(400,'PA harus dari daftar dosen terdaftar berdasarkan SK.')
        try:change_pa(c,u,s,advisor,'Penetapan Kajur' if advisor else 'Dibatalkan Kajur',reason)
        except ValueError as e:raise HTTPException(409,str(e))
    flash(req,'Penetapan PA diperbarui; pengajuan dan jadwal terbuka PA lama dibatalkan. Riwayat selesai dipertahankan.')
    return redirect('/pa?q='+nim)

@app.get('/audit')
def audit_page(req:Request):
    u=need(req,'kajur');q=req.query_params.get('q','').casefold().strip()
    with connect() as c:
        records=[dict(r) for r in c.execute('SELECT * FROM audit_log ORDER BY created DESC,id DESC')]
    if q:records=[r for r in records if q in ' '.join(str(r[k] or '') for k in ('actor','action','target','before_value','after_value','reason')).casefold()]
    rows,pg,pages,pagination=paginate(req,records,20)
    return render(req,u=u,page='audit',title='Riwayat Perubahan',query=dict(req.query_params),audit_rows=rows,pg=pg,pages=pages,pagination=pagination,total_filtered=len(records))

@app.post('/assistant/query')
async def assistant_query(req:Request):
    u=need(req);f=await form(req);q=text_field(f,'q',300)
    from academic_assistant import answer
    from react_contract import student_view, summary, advisor_rank, notes_for
    with connect() as c:
        rows=[student_view(s) for s in scope(c,u)]
        from portal_services import assistant
        from react_contract import alerts_for
        return JSONResponse(assistant(q,u,c,rows,alerts_for(c,u,scope(c,u),reminders),f.get('page',''),lambda:answer(q,u,rows,c,advisor_rank,summary,notes_for),NAV[u['role']]))

@app.post('/alert/{key}')
async def update_alert(req:Request,key:str):
    u=need(req,'dosen','kajur','admin');f=await form(req);state=text_field(f,'status',60)
    if state not in ('Belum ditindaklanjuti','Dalam pendampingan','Sudah ditindaklanjuti'):raise HTTPException(400,'Status tidak valid.')
    from react_contract import alerts_for
    with connect() as c:
        alerts=alerts_for(c,u,scope(c,u),reminders)
        a=next((r for r in alerts if r['id']==key),None)
        if not a:raise HTTPException(404)
        if not a.get('trackable'):raise HTTPException(400,'Buka halaman terkait untuk menindaklanjuti.')
        if a['nim']:lock_student(c,a['nim']);owned(c,u,a['nim'])
        if a['topic']==2:
            c.execute('INSERT INTO alert_tracking(alert_key,nim,state,updated_at) VALUES(?,?,?,?) ON CONFLICT(alert_key) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at',(key,a['nim'],state,stamp()))
        else:
            c.execute('INSERT INTO portal_alert_state VALUES(?,?,?) ON CONFLICT(alert_key) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at',(key,state,stamp()))
        audit(c,u,'Tindak lanjut peringatan',a['nim'],a['status'],state)
    flash(req,'Status pendampingan diperbarui.');return redirect('/peringatan')

@app.post('/read-notifications')
async def read_notifications(req:Request):
    u=need(req);f=await form(req)
    nxt=safe_next(f.get('next'))
    from react_contract import alerts_for
    with connect() as c:
        for a in alerts_for(c,u,scope(c,u),reminders):
            c.execute('INSERT INTO notification_reads(uid,alert_key,read_at) VALUES(?,?,?) ON CONFLICT(uid,alert_key) DO UPDATE SET read_at=excluded.read_at',(u['id'],a['id'],stamp()))
    flash(req,'Peringatan yang tersedia telah ditandai dibaca.');return redirect(nxt or '/notifikasi')

from topik1.router import create_topik1_router
from topik4.router import router as topik4_router
from topic3_router import create_topic3_router
from topic5_router import create_topic5_router
from integration import router as integrated_router
app.include_router(create_topik1_router(user,csrf))
app.include_router(topik4_router)
app.include_router(create_topic3_router(connect,user,owned,form,flash,redirect,render))
edom_router=create_topic5_router(user,csrf,lambda:(True,None),lambda req,u:{})
edom_router.routes[:]=[r for r in edom_router.routes if r.path!='/edom']
app.include_router(edom_router)
app.include_router(integrated_router(need,form,flash,redirect))

@app.get('/{page}')
def page(req:Request,page:str):
    u=user(req)
    if not u:return redirect('/')
    titles={p:t for p,t,_ in NAV[u['role']]};titles['notifikasi']='Notifikasi'
    if page=='nilai' and u['role']=='mahasiswa':return redirect('/monitoring')
    if page not in titles:raise HTTPException(404)
    common={'u':u,'page':page,'title':titles[page],'query':dict(req.query_params)}
    if page in INTEGRATED_PAGES:return render(req,**common)
    with connect() as c:
        rows=scope(c,u);s=rows[0] if u['role']=='mahasiswa' and rows else None
        rs=reminders(c,rows);stats_all=stats(rows);shown=filtered(req,rows)
        if page=='peringatan':shown=[x for x in shown if x['status_mahasiswa']=='aktif' and (x['prediction'].get('perlu_tindak_lanjut_pa') or rs[x['nim']]['overdue'] or not x['pembimbing_akademik'] or not rs[x['nim']]['anchor'])]
        table,p,pages,links=paginate(req,shown)
        common|={'s':s,'stats':stats_all,'rows':table,'total_filtered':len(shown),'pg':p,'pages':pages,'pagination':links,'reminders':rs,'years':sorted({x['angkatan'] for x in rows},reverse=True),'advisors':sorted({x['pembimbing_akademik'] for x in rows if x['pembimbing_akademik']}),'states':sorted({status(x) for x in rows}),'reminder':rs.get(s['nim']) if s else None}
        if page in ('dashboard','bimbingan'):common['appointments']=appointments(c,u)
        if page=='dashboard':common['pa_pending']=sum(r['state']=='Menunggu' for r in pa_request_rows(c,u))
        if page in ('dashboard','konfirmasi','bimbingan'):common['confirm']=confirmations(c,u)
        if page=='prestasi':
            a=achievements(c,u);q=req.query_params.get('q','').casefold();state=req.query_params.get('review','')
            a=[x for x in a if (not q or q in (x['nim']+' '+x['name']+' '+(x['title'] or '')+' '+(x.get('detail_title') or '')+' '+(x.get('illustrative_title') or '')+' '+(x.get('result') or '')+' '+(x.get('category') or '')+' '+(x.get('level') or '')+' '+(x.get('period') or '')).casefold()) and (not state or x['state']==state)]
            common['achievements'],common['pg'],common['pages'],common['pagination']=paginate(req,a,20)
        if page in ('dosen','pengguna') and u['role'] in ('admin','kajur'):common['advisors']=[r['name'] for r in c.execute('SELECT name FROM advisor_catalog ORDER BY name')]
        if page=='dosen':common['directory']=[{'name':pa,'stats':stats([x for x in rows if x['pembimbing_akademik']==pa])} for pa in common['advisors']]
        if page=='pengguna':common['accounts']=[dict(r) for r in c.execute('SELECT id,role,ref,login,local_initial FROM users ORDER BY role,login')]
        if page=='profil' and s:
            r=c.execute('SELECT phone,email,bio,photo_type,CASE WHEN document IS NULL THEN 0 ELSE 1 END AS has_document FROM profiles WHERE nim=?',(s['nim'],)).fetchone()
            common['profile']=dict(r) if r else {}
            common['profile_achievements']=[a for a in achievements(c,u) if a['state']=='Terverifikasi']
        if s and page in ('dashboard','monitoring'):
            common['history']=[dict(r) for r in c.execute('SELECT * FROM notes WHERE nim=? AND shared=1 ORDER BY created DESC',(s['nim'],))]
    return render(req,**common)
class ApiPrefix:
    """Same-origin API used by the original React navigation and forms."""
    def __init__(self,app):self.app=app
    async def __call__(self,scope,receive,send):
        if scope['type']=='http' and scope['path'].startswith('/api/'):
            scope=dict(scope);scope['path']=scope['path'][4:];scope['raw_path']=scope.get('raw_path',scope['path'].encode())[4:] if 'raw_path' in scope else scope['path'].encode();scope['portal_api']=True
            async def rewrite(message):
                if message['type']=='http.response.start':
                    message=dict(message);message['headers']=[(k,b'/api'+v if k==b'location' and v.startswith(b'/') and not v.startswith(b'//') else v) for k,v in message['headers']]
                await send(message)
            return await self.app(scope,receive,rewrite)
        await self.app(scope,receive,send)
app.add_middleware(ApiPrefix)

if __name__=='__main__':
    import uvicorn
    uvicorn.run(app,host='127.0.0.1',port=int(os.getenv('PORT','8000')))
