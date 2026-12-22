from pathlib import Path
from contextlib import asynccontextmanager
from datetime import datetime, timezone, date
import csv,io,json,secrets,os,math,time,re
from collections import defaultdict,deque
from urllib.parse import urlencode
from fastapi import FastAPI,Request,HTTPException
from fastapi.responses import HTMLResponse,RedirectResponse,StreamingResponse,JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware
from jinja2 import Environment,FileSystemLoader,select_autoescape
from db import connect,init,decode,verify_password,hash_password,run_predictions,DB
from model_runtime import load_model,reason,REPEAT,factors
from topic5_router import create_topic5_router
ROOT=Path(__file__).resolve().parent
DB.parent.mkdir(parents=True,exist_ok=True)
keyfile=DB.parent/'session.key'
if not keyfile.exists():keyfile.write_text(secrets.token_hex(32));os.chmod(keyfile,0o600)
V6_STATE={'ready':True,'error':''}
@asynccontextmanager
async def lifespan(app):
    try:
        init()
        V6_STATE['ready']=True
        V6_STATE['error']=''
    except RuntimeError as exc:
        V6_STATE['ready']=False
        V6_STATE['error']=str(exc)
        print('[INFO] Mode Topik 5 (EDOM) aktif tanpa dataset mahasiswa V6:',exc)
    yield
app=FastAPI(title='Monitoring Mahasiswa TI UHO',lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)

app.mount('/static',StaticFiles(directory=ROOT/'static'),name='static')
if (ROOT/'frontend/dist/assets').is_dir():app.mount('/assets',StaticFiles(directory=ROOT/'frontend/dist/assets'),name='assets')
env=Environment(loader=FileSystemLoader(ROOT/'templates'),autoescape=select_autoescape(['html']))

def fmt(x,d=2):return '—' if x is None else f'{x:.{d}f}'.replace('.',',')
def latest(s,key):return next((s.get(f'{key}{i}') for i in range(4,0,-1) if s.get(f'{key}{i}') is not None),None)
def semlast(s):return next((i for i in range(4,0,-1) if s.get(f'IPS_Semester_{i}') is not None),0)
def pred(s):return 'Belum diprediksi' if s['prediction'] is None else ('Perlu tindak lanjut PA' if s['priority'] else 'Risiko lebih rendah')
def percent(p):return '—' if p is None else fmt(p*100,1)+'%'
def sanitize(s):
    m=load_model()
    if s['pred_model']!=m['id'] or reason(m,s):s['prediction']=None
    s['factors']=factors(m,s) if s['prediction'] is not None else [];s['ipk']=latest(s,'IPK_Semester_');s['ips']=latest(s,'IPS_Semester_');s['sks']=latest(s,'SKS_Kumulatif_Semester_');s['semester']=semlast(s);s['academic_status']=latest(s,'Status_Semester_');s['pred']=pred(s);s['eligible_reason']=reason(m,s);return s
env.filters.update(fmt=fmt,pct=percent)
NAV_D=[('dashboard','Dashboard','dashboard'),('mahasiswa','Mahasiswa Bimbingan','users'),('monitoring','Monitoring Akademik','chart'),('prediksi','Prediksi Kelulusan','cap'),('edom','Evaluasi EDOM','bars'),('peringatan','Peringatan Dini','bell'),('bimbingan','Bimbingan Akademik','message'),('laporan','Laporan','file'),('pengaturan','Pengaturan','settings')]
NAV_A=[('dashboard','Dashboard Admin','dashboard'),('dosen','Dosen PA','users'),('mahasiswa','Seluruh Mahasiswa','users'),('monitoring','Monitoring Akademik','chart'),('prediksi','Prediksi Kelulusan','cap'),('edom','Evaluasi EDOM','bars'),('peringatan','Peringatan Dini','bell'),('bimbingan','Pemantauan Bimbingan','message'),('laporan','Laporan','file'),('pengguna','Manajemen Pengguna','users'),('pengaturan','Pengaturan','settings')]
NAV_M=[('dashboard','Dashboard','dashboard'),('profil','Profil Saya','user'),('monitoring','Perkembangan Akademik','chart'),('nilai','Riwayat Nilai','book'),('prediksi','Prediksi Kelulusan','cap'),('bimbingan','Bimbingan Akademik','message'),('pengaturan','Pengaturan','settings')]
COURSES=[('Teknologi Informasi','Nilai_Teknologi_Informasi'),('Algoritma dan Pemrograman','Nilai_Algoritma_dan_Pemrograman'),('Pemrograman Dasar','Nilai_Pemrograman_Dasar'),('Sistem Basis Data','Nilai_Sistem_Basis_Data'),('Pemrograman Berorientasi Objek','Nilai_Pemrograman_Berorientasi_Objek'),('Kecerdasan Buatan','Nilai_Kecerdasan_Buatan'),('Pembelajaran Mesin','Nilai_Pembelajaran_Mesin'),('Struktur Data','Nilai_Struktur_Data')]
def user(req):
    uid = req.session.get('uid')
    if not uid:
        return None

    version = req.session.get('auth_version', 0)
    cache_key = (uid, version)

    if getattr(req.state, 'user_cache_key', None) == cache_key:
        return req.state.user_cache

    with connect() as c:
        r = c.execute(
            'SELECT id,role,login,ref,must_change,local_initial,auth_version '
            'FROM users WHERE id=?',
            (uid,)
        ).fetchone()

    result = dict(r) if r and version == r['auth_version'] else None

    req.state.user_cache = result
    req.state.user_cache_key = cache_key

    return result

def local_request(req):
    return (req.url.hostname in ('127.0.0.1','localhost','::1') and not any(req.headers.get(k) for k in ('cf-connecting-ip','cf-ray','x-forwarded-host','x-forwarded-for')))

def initial_login_allowed(req):
    # Explicit opt-in for temporary demonstrations with simulated data.
    return local_request(req) or os.environ.get('MONITOR_DEMO_ONLINE') == '1'

@app.middleware('http')
async def account_gate(req,call_next):
    if not req.url.path.startswith(('/static/','/assets/')):
        u=user(req)
        if u and u['local_initial'] and not initial_login_allowed(req):
            req.session.clear();return redirect('/')
    res=await call_next(req)
    if not req.url.path.startswith(('/static/','/assets/')):
        res.headers['Cache-Control']='no-store'
    return res

app.add_middleware(SessionMiddleware,secret_key=keyfile.read_text(),same_site='lax',https_only=os.environ.get('MONITOR_HTTPS')=='1',max_age=60*60*8)

def scope(u,c):
    if u['role']=='admin':return c.execute('SELECT * FROM students ORDER BY cohort DESC,nim').fetchall()
    key='advisor' if u['role']=='dosen' else 'nim';return c.execute(f'SELECT * FROM students WHERE {key}=? ORDER BY cohort DESC,nim',(u['ref'],)).fetchall()
def owned(u,c,nim):
    r=c.execute('SELECT * FROM students WHERE nim=?',(nim,)).fetchone()
    if u['role'] not in ('admin','dosen','mahasiswa') or not r or (u['role']=='dosen' and r['advisor']!=u['ref']) or (u['role']=='mahasiswa' and r['nim']!=u['ref']):raise HTTPException(404,'Data tidak ditemukan.')
    return r

def active_alerts(u,c):
    if u['role']=='admin':return [dict(r) for r in c.execute('SELECT a.*,s.data,s.prediction FROM alerts a JOIN students s ON a.nim=s.nim WHERE a.model=? AND s.pred_model=a.model AND s.priority=1 ORDER BY a.risk DESC',(load_model()['id'],))]
    return [dict(r) for r in c.execute('SELECT a.*,s.data,s.prediction FROM alerts a JOIN students s ON a.nim=s.nim WHERE a.advisor=? AND a.model=? AND s.pred_model=a.model AND s.priority=1 ORDER BY a.risk DESC',(u['ref'],load_model()['id']))]
def notes(u,c,nim=None):
    if u['role']=='admin':return [] # Admin memantau agregat, tidak membaca isi catatan privat.
    if u['role']=='dosen':sql='SELECT n.*,s.data FROM notes n JOIN students s ON n.nim=s.nim WHERE n.advisor=? AND s.advisor=?';params=[u['ref'],u['ref']]
    else:sql='SELECT n.*,s.data FROM notes n JOIN students s ON n.nim=s.nim WHERE n.nim=? AND n.shared=1';params=[u['ref']]
    if nim:sql+=' AND n.nim=?';params.append(nim)
    return [dict(r)|{'name':json.loads(r['data'])['Nama_Mahasiswa']} for r in c.execute(sql+' ORDER BY n.id DESC',params)]
def csrf(req):
    if 'csrf' not in req.session:req.session['csrf']=secrets.token_urlsafe(32)
    return req.session['csrf']
async def form(req):
    f=await req.form()
    if not secrets.compare_digest(str(f.get('csrf','')),csrf(req)):raise HTTPException(403,'Token formulir tidak valid. Muat ulang halaman.')
    return f

def flash(req,msg):req.session['flash']=msg

def render(req,name,**kw):
    built=ROOT/'frontend/dist/index.html'
    if req.method=='GET' and built.is_file() and req.headers.get('accept')!='application/json' and req.query_params.get('classic')!='1':
        return HTMLResponse(built.read_text(encoding='utf-8'))
    u=kw.pop('u',None);context=dict(request=req,u=u,csrf=csrf(req),flash=req.session.pop('flash',None),model=load_model(),demo_online=os.environ.get('MONITOR_DEMO_ONLINE')=='1',nav=(NAV_A if u['role']=='admin' else NAV_D if u['role']=='dosen' else NAV_M) if u else NAV_M,**kw)
    if u:
        if u['role']=='dosen':
            if 'unread' not in context:
                with connect() as c:
                    context['unread']=sum(a['read_at'] is None for a in active_alerts(u,c))
            context['display_name']=u['ref']
        elif u['role']=='admin':
            context['unread']=0;context['display_name']='Administrator'
        else:
            with connect() as c:
                context['unread']=sum(n['read_at'] is None for n in notes(u,c));context['display_name']=json.loads(owned(u,c,u['ref'])['data'])['Nama_Mahasiswa']
    if req.headers.get('accept')=='application/json':
        from fastapi.encoders import jsonable_encoder
        allowed={k:v for k,v in context.items() if k not in ('request','model','paginator','rows','allrows')}
        if 'query' in allowed:allowed['query']=dict(allowed['query'])
        if context.get('page')=='bimbingan' and u and u['role']=='dosen':allowed['allrows']=[{k:r[k] for k in ('NIM','Nama_Mahasiswa')} for r in context.get('allrows',[])]
        # The admin does not receive private notes; rows were scoped before render.
        allowed['model_version']=load_model()['version'];allowed['page']=allowed.get('page','login');allowed['template']=name
        allowed['v6_ready']=V6_STATE['ready'];allowed['v6_error']=V6_STATE['error'];allowed['edom_available']=True
        return JSONResponse(jsonable_encoder(allowed))
    return HTMLResponse(env.get_template(name).render(**context))
def redirect(url):return RedirectResponse(url,status_code=303)
def stats(rows):return dict(total=len(rows),safe=sum(s['pred']=='Risiko lebih rendah' for s in rows),risk=sum(s['pred']=='Perlu tindak lanjut PA' for s in rows),pending=sum(s['pred']=='Belum diprediksi' for s in rows),active=sum(s['academic_status']=='Aktif' for s in rows))
def average(values):
    vals=[v for v in values if v is not None];return round(sum(vals)/len(vals),2) if vals else None

def chart(rows):return {k:[average([s.get(f'{prefix}{i}') for s in rows]) for i in range(1,5)] for k,prefix in [('ips','IPS_Semester_'),('ipk','IPK_Semester_'),('sks','SKS_Kumulatif_Semester_')]}
def filters(req,rows):
    p=req.query_params;q=p.get('q','').strip().lower();year=p.get('year','');kelas=p.get('kelas','');status=p.get('status','');rows=[s for s in rows if (not q or q in (s['NIM']+' '+s['Nama_Mahasiswa']).lower()) and (not year or str(s['Angkatan'])==year) and (not kelas or s['Kelas']==kelas) and (not status or s['pred']==status)]
    advisor=p.get('advisor','')
    if advisor:rows=[s for s in rows if (s.get('Dosen_PA') is None if advisor=='__unassigned__' else s.get('Dosen_PA')==advisor)]
    if p.get('sort')=='low':rows.sort(key=lambda s:(s['ipk'] is None,s['ipk'] or 0))
    if p.get('sort')=='high':rows.sort(key=lambda s:(s['ipk'] is None,-(s['ipk'] or 0)))
    return rows
@app.get('/',response_class=HTMLResponse)
def home(req:Request):return redirect('/dashboard') if user(req) else render(req,'login.html',error=None)
@app.get('/login',response_class=HTMLResponse)
def login_page(req:Request):return redirect('/dashboard') if user(req) else render(req,'login.html',error=None)
_failures={}
@app.post('/login')
async def login(req:Request):
    f=await form(req);role=str(f.get('role'));ident=str(f.get('identity','')).strip();pw=str(f.get('password',''))
    if not V6_STATE['ready']:return render(req,'login.html',error='Dataset mahasiswa V6 belum tersedia di folder data/. Buka Evaluasi EDOM (Topik 5) atau salin dataset V6 terlebih dahulu.',selected=role)
    now=time.monotonic();key=(role,ident.casefold())
    for k,v in list(_failures.items()):
        if now-v[0]>300:_failures.pop(k,None)
    if _failures.get(key,(0,0))[1]>=8:return render(req,'login.html',error='Terlalu banyak percobaan. Coba lagi dalam 5 menit.',selected=role)
    with connect() as c:
        r=c.execute('SELECT * FROM users WHERE role=? AND login=? COLLATE NOCASE',(role,ident)).fetchone()
        if not r:r=c.execute('SELECT u.* FROM login_aliases a JOIN users u ON a.user_id=u.id WHERE a.role=? AND a.alias=? COLLATE NOCASE',(role,ident)).fetchone()
    if not r or len(pw)>128 or not verify_password(pw,r['password']):
        if len(_failures)<5000 or key in _failures:_failures[key]=(now,_failures.get(key,(now,0))[1]+1)
        return render(req,'login.html',error='Identitas atau kata sandi tidak sesuai.',selected=role)
    _failures.pop(key,None)
    if r['local_initial'] and not initial_login_allowed(req):return render(req,'login.html',error='Kata sandi demo awal hanya dapat digunakan di localhost. Untuk akses online, ubah kata sandi di Pengaturan terlebih dahulu.',selected=role)
    req.session.clear();req.session['uid']=r['id'];req.session['auth_version']=r['auth_version'];return redirect('/dashboard')
@app.post('/logout')
async def logout(req:Request):await form(req);req.session.clear();return redirect('/')
@app.get('/detail/{nim}')
def detail(req:Request,nim:str):
    u=user(req)
    if not u:return redirect('/')
    with connect() as c:
        s=sanitize(decode(owned(u,c,nim)));ns=notes(u,c,nim)
        all_alerts=active_alerts(u,c) if u['role']=='dosen' else []
    unread=sum(a['read_at'] is None for a in all_alerts)
    alerts=[a for a in all_alerts if a['nim']==nim]
    return render(req,'page.html',u=u,page='detail',title='Detail Akademik Mahasiswa',s=s,history=ns,alerts=alerts,course=COURSES,chart=chart([s]),unread=unread)
@app.get('/export')
def export(req:Request):
    u=user(req)
    if not u or u['role'] not in ('admin','dosen'):raise HTTPException(403)
    with connect() as c:rows=filters(req,[sanitize(decode(r)) for r in scope(u,c)])
    o=io.StringIO();w=csv.writer(o);w.writerow(['NIM','Nama','Angkatan','Kelas','Dosen PA','IPK','SKS','Status akademik','Label historis simulasi','Prioritas','Probabilitas risiko','Peringkat angkatan','Faktor risiko','Basis model','Tanggal prediksi'])
    safe=lambda x: "'"+x if isinstance(x,str) and x.startswith(('=','+','-','@','\t','\r')) else x
    for s in rows:w.writerow([safe(x) for x in [s['NIM'],s['Nama_Mahasiswa'],s['Angkatan'],s['Kelas'],s['Dosen_PA'],s['ipk'],s['sks'],s['academic_status'],s['Status_Akhir'],s['pred'],s['prediction'],s['risk_rank'] if s['prediction'] is not None else '', '; '.join(s['factors']),load_model()['version'] if s['prediction'] is not None else '',s['pred_at'] if s['prediction'] is not None else '']])
    return StreamingResponse(iter(['\ufeff'+o.getvalue()]),media_type='text/csv; charset=utf-8',headers={'Content-Disposition':'attachment; filename=laporan-monitoring.csv'})
@app.post('/predict')
async def predict(req:Request):
    u=user(req)
    if not u or u['role'] not in ('admin','dosen'):raise HTTPException(403)
    f=await form(req);nim=str(f.get('nim',''))
    with connect() as c:
        rows=[owned(u,c,nim)] if nim else scope(u,c)
        year=str(f.get('year',''))
        if year:
            if nim or not re.fullmatch(r'20[0-9]{2}',year):raise HTTPException(400,'Angkatan tidak valid.')
            rows=[r for r in rows if r['cohort']==int(year)]
        n=run_predictions(c,rows,load_model())
    flash(req,f'{n} dari {len(rows)} mahasiswa berhasil diprediksi; {len(rows)-n} dilewati karena belum memenuhi syarat. Hasil dan peringatan diperbarui.');return redirect('/detail/'+nim+'#prediksi' if nim else '/prediksi')
@app.post('/repeat/{nim}')
async def repeat(req:Request,nim:str):
    raise HTTPException(405,'Data model final bersumber dari dataset. Perbarui dataset melalui pengelola, bukan dari portal.')
@app.post('/note/{nim}')
async def add_note(req:Request,nim:str):
    u=user(req)
    if not u or u['role']!='dosen':raise HTTPException(403)
    f=await form(req);body=str(f.get('body','')).strip();scheduled=str(f.get('scheduled','')).strip()
    if not body or len(body)>3000:raise HTTPException(400,'Catatan wajib diisi, maksimal 3000 karakter.')
    if scheduled:
        try:date.fromisoformat(scheduled)
        except ValueError:raise HTTPException(400,'Tanggal tidak valid.')
    with connect() as c:
        owned(u,c,nim);c.execute('INSERT INTO notes(nim,advisor,body,scheduled,shared,created) VALUES(?,?,?,?,?,?)',(nim,u['ref'],body,scheduled or None,int(f.get('shared')=='yes'),datetime.now(timezone.utc).isoformat(timespec='seconds')))
    flash(req,'Catatan pendampingan tersimpan.');return redirect('/detail/'+nim+'#bimbingan')
@app.post('/alert/{aid}')
async def alert_status(req:Request,aid:int):
    u=user(req)
    if not u or u['role']!='dosen':raise HTTPException(403)
    f=await form(req);status=str(f.get('status',''));allowed=['Belum ditindaklanjuti','Dalam pendampingan','Sudah ditindaklanjuti']
    if status not in allowed:raise HTTPException(400)
    with connect() as c:
        a=next((a for a in active_alerts(u,c) if a['id']==aid),None)
        if not a:raise HTTPException(404)
        c.execute('UPDATE alerts SET status=?,read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id=?',(status,aid))
    flash(req,'Status tindak lanjut diperbarui. Risiko prediksi tidak diubah.');return redirect('/peringatan')
@app.post('/read-notifications')
async def read_notifications(req:Request):
    u=user(req)
    if not u or u['role']=='admin':raise HTTPException(403)
    await form(req)
    with connect() as c:
        if u['role']=='dosen':c.execute('UPDATE alerts SET read_at=CURRENT_TIMESTAMP WHERE advisor=? AND model=? AND read_at IS NULL',(u['ref'],load_model()['id']))
        else:c.execute('UPDATE notes SET read_at=CURRENT_TIMESTAMP WHERE nim=? AND shared=1 AND read_at IS NULL',(u['ref'],))
    return redirect('/notifikasi')
@app.post('/password')
async def password(req:Request):
    u=user(req)
    if not u:raise HTTPException(403)
    f=await form(req);old=str(f.get('old',''));new=str(f.get('new',''));confirm=str(f.get('confirm',''))
    with connect() as c:
        h=c.execute('SELECT password FROM users WHERE id=?',(u['id'],)).fetchone()[0]
        if not verify_password(old,h) or not 12<=len(new)<=128 or new!=confirm or new.casefold() in (u['login'].casefold(),u['ref'].casefold(),old.casefold()) or new.isdigit():flash(req,'Kata sandi lama salah atau sandi baru tidak memenuhi syarat.');return redirect('/pengaturan')
        c.execute('UPDATE users SET password=?,must_change=0,local_initial=0,auth_version=auth_version+1 WHERE id=?',(hash_password(new),u['id']))
    req.session['auth_version']=u['auth_version']+1
    flash(req,'Kata sandi berhasil diubah.');return redirect('/pengaturan')
@app.get('/pengguna')
def accounts_page(req:Request):
    u=user(req)
    if not u or u['role']!='admin':raise HTTPException(403)
    with connect() as c:
        rows=[dict(r) for r in c.execute("SELECT id,role,login,ref,must_change FROM users WHERE role IN ('dosen','mahasiswa') ORDER BY role,login")]
        for r in rows:
            if r['role']=='mahasiswa':r['name']=json.loads(owned(u,c,r['ref'])['data'])['Nama_Mahasiswa']
            else:r['name']=r['ref']
    return render(req,'accounts.html',u=u,page='pengguna',title='Manajemen Pengguna',accounts=rows)

@app.post('/reset-user/{uid}')
async def reset_user(req:Request,uid:int):
    u=user(req)
    if not u or u['role']!='admin':raise HTTPException(403)
    f=await form(req)
    if f.get('confirmed')!='yes':raise HTTPException(400,'Konfirmasi diperlukan.')
    with connect() as c:
        target=c.execute("SELECT login FROM users WHERE id=? AND role IN ('dosen','mahasiswa')",(uid,)).fetchone()
        if not target:raise HTTPException(404)
        pw=secrets.token_urlsafe(18)
        c.execute('UPDATE users SET password=?,must_change=1,local_initial=0,auth_version=auth_version+1 WHERE id=?',(hash_password(pw),uid))
    return render(req,'accounts.html',u=u,page='pengguna',title='Reset Kata Sandi',reset={'login':target['login'],'password':pw},accounts=[])

@app.post('/assistant/query')
async def assistant_query(req:Request):
    u=user(req)
    if not u:raise HTTPException(403)
    f=await form(req);q=str(f.get('q','')).strip()
    if not q or len(q)>300:raise HTTPException(400,'Pertanyaan 1–300 karakter.')
    from academic_assistant import answer
    with connect() as c:
        rows=[sanitize(decode(r)) for r in scope(u,c)]
        return JSONResponse(answer(q,u,rows,c,advisor_rank,prediction_summary,notes))

def _edom_auth_context(req,u):
    nav=NAV_A if u['role']=='admin' else NAV_D if u['role']=='dosen' else NAV_M
    ctx={'nav':nav,'unread':0,'display_name':'Administrator'}
    if u['role']=='dosen':
        with connect() as c:ctx['unread']=sum(a['read_at'] is None for a in active_alerts(u,c))
        ctx['display_name']=u['ref']
    elif u['role']=='mahasiswa':
        with connect() as c:
            ctx['unread']=sum(n['read_at'] is None for n in notes(u,c))
            ctx['display_name']=json.loads(owned(u,c,u['ref'])['data'])['Nama_Mahasiswa']
    return ctx

app.include_router(create_topic5_router(user,csrf,lambda:(V6_STATE['ready'],V6_STATE['error']),_edom_auth_context,NAV_A))

@app.get('/{page}')
def page(req:Request,page:str):
    u=user(req)
    if not u:return redirect('/')
    if u['role']=='admin' and page not in ('pengaturan','panduan'):return admin_page(req,u,page)
    allowed=dict((p,t) for p,t,_ in (NAV_D if u['role']=='dosen' else NAV_M));allowed['notifikasi']='Notifikasi';allowed['panduan']='Panduan Penggunaan'
    if page not in allowed:raise HTTPException(404)
    with connect() as c:
        allrows=[sanitize(decode(r)) for r in scope(u,c)];rows=filters(req,allrows);alerts=active_alerts(u,c) if u['role']=='dosen' else [];history=notes(u,c)
    unread=sum(a['read_at'] is None for a in alerts)
    for a in alerts:a['name']=json.loads(a['data'])['Nama_Mahasiswa']
    try:sem=max(1,min(4,int(req.query_params.get('sem','4'))))
    except ValueError:sem=4
    for s in rows:
        s['selected_ips']=s.get(f'IPS_Semester_{sem}');s['selected_ipk']=s.get(f'IPK_Semester_{sem}');s['selected_sks']=s.get(f'SKS_Kumulatif_Semester_{sem}');prev=s.get(f'IPS_Semester_{sem-1}');s['delta']=round(s['selected_ips']-prev,2) if prev is not None and s['selected_ips'] is not None else None
    condition=req.query_params.get('condition','');rows=[s for s in rows if not condition or (condition=='down' and s['delta'] is not None and s['delta']<0) or (condition=='up' and s['delta'] is not None and s['delta']>0) or (condition=='stable' and s['delta']==0) or (condition=='missing' and s['delta'] is None)]
    try:pg=max(1,int(req.query_params.get('p','1')))
    except ValueError:pg=1
    page_size=(len(rows) or 1) if page=='laporan' and req.query_params.get('print')=='1' else 12
    pages=max(1,math.ceil(len(rows)/page_size));pg=min(pg,pages);paginator=lambda i:'?'+urlencode(dict(req.query_params)|{'p':i})
    if page=='dashboard':
        visible={s['NIM'] for s in rows};alerts=[a for a in alerts if a['nim'] in visible]
    if page=='peringatan':
        state=req.query_params.get('state','');alerts=[a for a in alerts if (not state or a['status']==state) and (not req.query_params.get('q') or req.query_params['q'].lower() in (a['name']+' '+a['nim']).lower())]
    return render(req,'page.html',u=u,page=page,title=allowed[page],unread=unread,rows=rows,table_rows=rows[(pg-1)*page_size:pg*page_size],pg=pg,pages=pages,paginator=paginator,allrows=allrows,stats=stats(rows),chart=chart(rows),s=allrows[0] if u['role']=='mahasiswa' and allrows else None,alerts=alerts,history=history,years=sorted({s['Angkatan'] for s in allrows}),classes=sorted({s['Kelas'] for s in allrows if s['Kelas']}),sem=sem,avg_ips=average([s['selected_ips'] for s in rows]),avg_ipk=average([s['selected_ipk'] for s in rows]),avg_sks=average([s['selected_sks'] for s in rows]),declines=sum(s['delta'] is not None and s['delta']<0 for s in rows),course=COURSES,course_avg=[(n,average([s.get(k) for s in rows])) for n,k in COURSES],query=req.query_params)
def prediction_summary(rows):
    st=stats(rows);n=st['safe']+st['risk']
    return dict(st,predicted=n,estimated_rate=sum(1-s['prediction'] for s in rows if s['prediction'] is not None)/n if n else None,eligible=sum(not s['eligible_reason'] for s in rows),safe_rate=st['safe']/n if n else None,risk_rate=st['risk']/n if n else None,coverage=n/st['total'] if st['total'] else None,risk_total_rate=st['risk']/st['total'] if st['total'] else None)

def advisor_rank(rows):
    groups={}
    for student in rows:
        if student.get('Dosen_PA'):groups.setdefault(student['Dosen_PA'],[]).append(student)
    ranked=[dict(name=name,**prediction_summary(group)) for name,group in groups.items()]
    ranked.sort(key=lambda d:(-d['risk'],d['name'].casefold()))
    previous=None;rank=0
    for i,d in enumerate(ranked,1):
        if d['risk']!=previous:rank=i;previous=d['risk']
        d['rank']=rank if d['risk']>0 else None
    return ranked

def admin_page(req,u,page):
    from collections import Counter
    allowed=dict((p,t) for p,t,_ in NAV_A);allowed['notifikasi']='Ringkasan Peringatan'
    if page not in allowed:raise HTTPException(404)
    with connect() as c:
        allrows=[sanitize(decode(r)) for r in scope(u,c)]
        advisors=sorted({s['Dosen_PA'] for s in allrows if s.get('Dosen_PA')})
        rows=allrows if page in ('dashboard','dosen','bimbingan') else filters(req,allrows)
        alerts=active_alerts(u,c)
        accounts=Counter(r['ref'] for r in c.execute("SELECT ref FROM users WHERE role='dosen'"))
        note_counts={r['advisor']:r['n'] for r in c.execute('SELECT advisor,COUNT(*) n FROM notes GROUP BY advisor')}
        student_accounts=c.execute("SELECT COUNT(DISTINCT ref) FROM users WHERE role='mahasiswa'").fetchone()[0]
    visible={s['NIM'] for s in rows};alerts=[a for a in alerts if a['nim'] in visible]
    for a in alerts:a['name']=json.loads(a['data'])['Nama_Mahasiswa']
    ranking=advisor_rank(allrows)
    directory=[]
    for pa in advisors:
        group=[s for s in rows if s['Dosen_PA']==pa];ar=[a for a in alerts if a['advisor']==pa]
        directory.append(dict(name=pa,total=len(group),risk=stats(group)['risk'],pending=stats(group)['pending'],alerts=len(ar),open=sum(a['status']!='Sudah ditindaklanjuti' for a in ar),done=sum(a['status']=='Sudah ditindaklanjuti' for a in ar),notes=note_counts.get(pa,0),accounts=accounts[pa]))
    if page=='dosen':
        q=req.query_params.get('advisor_q','').lower();directory=[d for d in directory if q in d['name'].lower()];ranking=[d for d in ranking if q in d['name'].lower()]
    state=req.query_params.get('state','')
    if page in ('peringatan','notifikasi'):
        if state:alerts=[a for a in alerts if a['status']==state]
        q=req.query_params.get('q','').casefold()
        if q:alerts=[a for a in alerts if q in (a['name']+' '+a['nim']).casefold()]
    try:sem=max(1,min(4,int(req.query_params.get('sem','4'))))
    except ValueError:sem=4
    for s in rows:
        s['selected_ips']=s.get(f'IPS_Semester_{sem}');s['selected_ipk']=s.get(f'IPK_Semester_{sem}');s['selected_sks']=s.get(f'SKS_Kumulatif_Semester_{sem}')
        prev=s.get(f'IPS_Semester_{sem-1}');s['delta']=round(s['selected_ips']-prev,2) if prev is not None and s['selected_ips'] is not None else None
    try:pg=max(1,int(req.query_params.get('p','1')))
    except ValueError:pg=1
    pages=max(1,math.ceil(len(rows)/15));pg=min(pg,pages)
    alert_pages=max(1,math.ceil(len(alerts)/15));ap=min(pg,alert_pages) if page not in ('peringatan','notifikasi') else min(max(1,int(req.query_params.get('p','1'))) if req.query_params.get('p','1').isdigit() else 1,alert_pages)
    paginator=lambda i:'?'+urlencode(dict(req.query_params)|{'p':i})
    return render(req,'admin.html',u=u,page=page,title=allowed[page],rows=rows,table_rows=rows[(pg-1)*15:pg*15],stats=stats(rows),chart=chart(rows),directory=directory,ranking=ranking,overall=prediction_summary(allrows),cohort_summary=[dict(year=y,**prediction_summary([s for s in allrows if s['Angkatan']==y])) for y in sorted({s['Angkatan'] for s in allrows})],advisors=advisors,alerts=alerts,alert_rows=alerts[(ap-1)*15:ap*15],ap=ap,alert_pages=alert_pages,pg=pg,pages=pages,paginator=paginator,unassigned=sum(not s['Dosen_PA'] for s in rows),unassigned_risk=sum(not s['Dosen_PA'] and s['pred']=='Perlu tindak lanjut PA' for s in rows),student_accounts=student_accounts,advisor_accounts=sum(bool(accounts[pa]) for pa in advisors),years=sorted({s['Angkatan'] for s in allrows}),classes=sorted({s['Kelas'] for s in allrows if s['Kelas']}),sem=sem,avg_ips=average([s['selected_ips'] for s in rows]),avg_ipk=average([s['selected_ipk'] for s in rows]),avg_sks=average([s['selected_sks'] for s in rows]),declines=sum(s['delta'] is not None and s['delta']<0 for s in rows),query=req.query_params)

class ApiPrefix:
    """Expose the existing role-checked endpoints as same-origin REST-style JSON routes."""
    def __init__(self,app):self.app=app
    async def __call__(self,scope,receive,send):
        if scope['type']=='http' and scope['path'].startswith('/api/'):
            scope=dict(scope);scope['path']=scope['path'][4:];scope['raw_path']=scope.get('raw_path',scope['path'].encode())[4:] if 'raw_path' in scope else scope['path'].encode()
            async def rewrite(message):
                if message['type']=='http.response.start':
                    message=dict(message);message['headers']=[(k,b'/api'+v if k==b'location' and v.startswith(b'/') and not v.startswith(b'//') else v) for k,v in message['headers']]
                await send(message)
            return await self.app(scope,receive,rewrite)
        await self.app(scope,receive,send)
app.add_middleware(ApiPrefix)

if __name__=='__main__':
    import uvicorn
    uvicorn.run(app,host='127.0.0.1',port=8000)
