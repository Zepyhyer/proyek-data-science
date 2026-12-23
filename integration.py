"""Unified identity, cross-module links and scoped EDOM workflows."""
import json,os,re,math,uuid,secrets
from pathlib import Path
from collections import Counter,defaultdict
from fastapi import APIRouter,Request,HTTPException
from db import ROOT,connect,stamp,lock_student,student_rows,recalculate
from topics_ui import ensure_topic_tables,_seed_preview_topic3,build_topic3_student_context
from topic3_router import build_topic3_admin_extra
from topic5_runtime import load_edom_data,validate_semester_code,list_semesters
T1=[('ta-beranda','Dashboard Tugas Akhir','dashboard'),('ta-rekomendasi','Rekomendasi Pembimbing & Penguji','users'),('ta-monitoring','Monitoring Tugas Akhir','chart'),('ta-jadwal','Jadwal Ujian','file'),('ta-beban','Beban Dosen TA','users')]
T4=[('tren-topik','Tren Topik TA','chart'),('cek-kemiripan','Cek Kemiripan Judul','file'),('keselarasan-roadmap','Keselarasan Roadmap','book'),('dosen-penguji','Dosen & Penguji','users'),('arsip-ta','Arsip Tugas Akhir','book')]
STAFF=T1+[('minat-bakat','Pemetaan Minat Bakat','chart'),('minat-simulasi','Simulasi Minat','book'),('optimasi-pa','Rekomendasi PA','users'),('prestasi-detail','Verifikasi Bukti Prestasi','file')]+T4+[('edom','Analisis EDOM','chart'),('edom-kelola','Kelola Pengisian EDOM','settings')]
NAV={'admin':STAFF,'kajur':STAFF,'dosen':[('ta-tugas-akhir','Tugas Akhir Bimbingan','book'),T1[3],T1[4],('minat-bimbingan','Minat Mahasiswa Bimbingan','users')]+T4+[('edom-saya','Hasil EDOM Saya','chart')],'mahasiswa':[('ta-status','Status Tugas Akhir','book'),('ta-pengajuan','Pengajuan Judul TA','file'),T1[3],('minat-saya','Minat & Bakat Saya','chart'),('prestasi-saya','Laporan Bukti Prestasi','file')]+T4[:3]+[('edom-isi','Isi Evaluasi Dosen','file')]}
PAGES={p for nav in NAV.values() for p,_,_ in nav}
QUESTIONS=['Dosen menyampaikan tujuan/capaian pembelajaran mata kuliah', 'Dosen menyampaikan ruang lingkup materi pembelajaran', 'Dosen menyampaikan pentingnya mata kuliah terhadap kompetensi lulusan', 'Dosen menyampaikan kegiatan yang harus dilakukan mahasiswa dalam proses pembelajaran', 'Dosen menggunakan media pembelajaran selama perkuliahan', 'Dosen menyampaikan sumber acuan yang dirujuk dalam perkuliahan (buku teks, buku elektronik, jurnal, dll.)', 'Dosen menyampaikan tugas-tugas yang harus diselesaikan dalam perkuliahan', 'Dosen menjelaskan tentang cara penilaian hasil pembelajaran', 'Dosen menjelaskan aspek/komponen penilaian', 'Dosen menjelaskan tata tertib (aturan kehadiran, etika, sanksi) dalam proses perkuliahan', 'Dosen memberikan tanggapan terhadap pertanyaan dan pendapat mahasiswa dengan baik', 'Dosen melakukan umpan balik terhadap hasil tugas dan nilai ujian mahasiswa', 'Kesesuaian materi pembelajaran dan tugas dengan Rencana Pembelajaran Semester (RPS)', 'Kesesuaian soal ujian dengan materi yang disampaikan dosen', 'Kepedulian dosen terhadap kesulitan mahasiswa']
def init_integration():
 with connect() as c:
  c.executescript("""
  CREATE TABLE IF NOT EXISTS integrated_migrations(name TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS integrated_reports(id INTEGER PRIMARY KEY,semester INTEGER NOT NULL,achievement_id TEXT);
  CREATE TABLE IF NOT EXISTS edom_periods(code TEXT PRIMARY KEY,label TEXT NOT NULL,is_open INTEGER NOT NULL,demo INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS edom_assignments(id TEXT PRIMARY KEY,code TEXT NOT NULL REFERENCES edom_periods(code),nim TEXT NOT NULL REFERENCES students(nim),course TEXT NOT NULL,lecturer TEXT NOT NULL,submitted INTEGER NOT NULL DEFAULT 0,UNIQUE(code,nim,course,lecturer));
  CREATE TABLE IF NOT EXISTS edom_responses(id TEXT PRIMARY KEY,code TEXT NOT NULL REFERENCES edom_periods(code),course TEXT NOT NULL,lecturer TEXT NOT NULL,scores TEXT NOT NULL,comment TEXT);
  """)
  ensure_topic_tables(c)
  from topik1.service import ensure_pengajuan_table
  ensure_pengajuan_table(c)
  if not c.execute("SELECT 1 FROM integrated_migrations WHERE name='topik3-source'").fetchone():
   _seed_preview_topic3(c)
   for r in c.execute("SELECT nim,data,cohort FROM students").fetchall():
    name=json.loads(r["data"])["nama_mahasiswa"]
    c.execute("UPDATE topic3_minat SET nama_mahasiswa=?,angkatan=? WHERE nim=?",(name,r["cohort"],r["nim"]))
    c.execute("UPDATE topic3_prestasi SET nama_mahasiswa=?,angkatan=? WHERE nim=?",(name,r["cohort"],r["nim"]))
   c.execute("INSERT INTO integrated_migrations VALUES('topik3-source')")
  if os.getenv('MONITOR_TEST_FIXTURES')!='1':
   for r in json.loads((ROOT/'seed/akun_2024_hash.json').read_text()):
    if c.execute("SELECT 1 FROM students WHERE nim=? AND cohort=2024",(r['nim'],)).fetchone():
     c.execute("INSERT OR IGNORE INTO users(role,login,ref,password,local_initial) VALUES('mahasiswa',?,?,?,1)",(r['nim'],r['nim'],r['password']))
  if not c.execute("SELECT 1 FROM integrated_migrations WHERE name='edom-demo'").fetchone():
   c.execute("INSERT INTO edom_periods VALUES(?,?,1,1)",('uji-edom-2024','Simulasi EDOM angkatan 2024'))
   lecturers=[r['ref'] for r in c.execute("SELECT ref FROM users WHERE role='dosen' ORDER BY ref")] or [r['name'] for r in c.execute("SELECT name FROM advisor_catalog ORDER BY name")]
   for i,r in enumerate(c.execute("SELECT nim FROM students WHERE cohort=2024 ORDER BY nim").fetchall()):
    if lecturers:c.execute("INSERT INTO edom_assignments(id,code,nim,course,lecturer) VALUES(?,?,?,?,?)",(uuid.uuid4().hex,'uji-edom-2024',r['nim'],'Mata kuliah simulasi',lecturers[i%len(lecturers)]))
   c.execute("INSERT INTO integrated_migrations VALUES('edom-demo')")
  from portal_services import init_portal
  init_portal(c)
def report_semester(f,jenjang,cohort):
 if jenjang=='Saat SMA':return 0
 try:sem=int(f.get('semester',''))
 except ValueError:raise HTTPException(400,'Semester wajib diisi.')
 if not 1<=sem<=20:raise HTTPException(400,'Semester saat kuliah harus 1–20.')
 return sem
def sync_report(c,row):
 # Archived reports without an explicit semester never alter the original prediction dataset.
 meta=c.execute("SELECT * FROM integrated_reports WHERE id=?",(row['id'],)).fetchone()
 if not meta or not meta['semester']:return
 nim=row['nim'];lock_student(c,nim);sem=meta['semester'];title=row['nama_kegiatan']
 existing=c.execute("SELECT a.id FROM achievements a LEFT JOIN achievement_details d ON d.id=a.id LEFT JOIN achievement_seed_metadata m ON m.id=a.id WHERE a.nim=? AND a.semester=? AND a.state<>'Ditolak' AND (lower(a.title)=lower(?) OR lower(d.title)=lower(?) OR lower(m.title)=lower(?))",(nim,sem,title,title,title)).fetchone()
 if not existing:
  existing=c.execute("SELECT id FROM achievements WHERE nim=? AND semester=? AND verified=1 AND lower(replace(category,'-',' '))=lower(replace(?,'-',' ')) AND lower(level)=lower(?) AND lower(result)=lower(?)",(nim,sem,row['jenis_prestasi'],row['tingkat'],row['prestasi_diraih'])).fetchone()
 if existing:
  aid=existing['id']
  c.execute("UPDATE achievements SET verified=1,state='Terverifikasi' WHERE id=? AND state='Menunggu verifikasi' AND source='lokal'",(aid,))
  recalculate(c,[nim])
 else:
  aid='t3-'+str(row['id'])
  result=row['prestasi_diraih']
  kind='prestasi' if re.search(r'juara|finalis|lolos|lulus|medali|harapan|penghargaan|pendanaan|pemenang',result,re.I) else 'kegiatan'
  c.execute("INSERT INTO achievements(id,nim,event_id,kind,category,level,result,semester,verified,state,source,title,evidence,created) VALUES(?,?,?,?,?,?,?,?,1,?,?,?,?,?)",(aid,nim,aid,kind,row['jenis_prestasi'],row['tingkat'],result,sem,'Terverifikasi','lokal',title,'Laporan bukti Topik 3 #'+str(row['id']),stamp()))
  recalculate(c,[nim])
 c.execute("UPDATE integrated_reports SET achievement_id=? WHERE id=?",(aid,row['id']))
def lecturer_key(s):
 # exact normalized full names, disregarding punctuation and common trailing degrees.
 s=s.split(',')[0].casefold()
 s=re.sub(r'^(prof\.?|dr\.?|ir\.?)\s+','',s)
 return re.sub(r'[^a-z0-9]','',s)
def aggregates(c,lecturer=None):
 params=(lecturer,) if lecturer else ()
 where=' AND r.lecturer=?' if lecturer else ''
 rows=c.execute("SELECT r.code,r.course,r.lecturer,r.scores,r.comment,p.demo FROM edom_responses r JOIN edom_periods p ON p.code=r.code WHERE p.is_open=0"+where,params)
 groups=defaultdict(list); themes=defaultdict(Counter)
 keywords={'Metode dan penyampaian':['materi','metode','jelas','penjelasan'],'Jadwal dan kehadiran':['jadwal','waktu','hadir','terlambat'],'Penugasan dan penilaian':['tugas','nilai','ujian','penilaian'],'Media dan sarana':['media','proyektor','internet','fasilitas'],'Interaksi dan umpan balik':['tanya','respon','umpan balik','diskusi']}
 for r in rows:
  key=(r['code'],r['course'],r['lecturer'],r['demo']);groups[key].append(json.loads(r['scores']))
  comment=(r['comment'] or '').casefold()
  for theme,terms in keywords.items():
   if any(t in comment for t in terms):themes[key][theme]+=1
 return [{'code':key[0],'course':key[1],'lecturer':key[2],'demo':bool(key[3]),'n':len(v),'mean':round(sum(sum(x) for x in v)/(len(v)*len(QUESTIONS)),2),'aspects':[round(sum(x[i] for x in v)/len(v),2) for i in range(len(QUESTIONS))],'themes':{t:n for t,n in themes[key].items() if n>=5}} for key,v in groups.items() if len(v)>=5]
def payload(c,u,p,q):
 if p in ('minat-bakat','minat-simulasi','prestasi-detail'):
  try:pg=max(1,int(q.get('p',q.get('page',1))))
  except ValueError:pg=1
  return build_topic3_admin_extra(c,p,q,pg,math)
 if p in ('minat-saya','prestasi-saya'):return {'topic3':build_topic3_student_context(c,u['ref'])}
 if p=='minat-bimbingan':
  rows=[]
  for r in c.execute("SELECT s.nim,s.data,s.cohort,m.keyword_minat,m.prestasi_sma,m.kategori_utama,m.skor_kecocokan,m.top_keywords_json,m.distribusi_json,m.sumber_input FROM students s LEFT JOIN topic3_minat m ON s.nim=m.nim WHERE s.advisor=? ORDER BY s.cohort DESC,s.nim",(u['ref'],)):
   d=dict(r);sd=json.loads(d.pop('data'))
   kw=json.loads(d.pop('top_keywords_json') or '[]') if d.get('keyword_minat') else []
   recs=json.loads(d.pop('distribusi_json') or '[]') if d.get('keyword_minat') else []
   rows.append({**d,'name':sd['nama_mahasiswa'],'status_mahasiswa':sd.get('status_mahasiswa','aktif'),'top_keywords':kw,'recommendations':recs if isinstance(recs,list) else []})
  return {'interest_rows':rows,'interest_years':sorted({r['cohort'] for r in rows},reverse=True)}
 if p=='optimasi-pa':
  rows=student_rows(c);nim=q.get('nim','');chosen=next((r for r in rows if r['nim']==nim and r['status_mahasiswa']=='aktif'),None)
  result=[];chosen_minat=None
  if chosen:
   m=c.execute("SELECT keyword_minat,kategori_utama,top_keywords_json FROM topic3_minat WHERE nim=?",(nim,)).fetchone()
   if m:chosen_minat={'keyword_minat':m['keyword_minat'],'kategori_utama':m['kategori_utama'],'top_keywords':json.loads(m['top_keywords_json'] or '[]')}
   from topik1.service import store
   profiles=store().live_profiles()
   loads=Counter(r['pembimbing_akademik'] for r in rows if r['status_mahasiswa']=='aktif')
   words=set(re.findall(r'\w{3,}',(m['keyword_minat']+' '+m['kategori_utama']).lower())) if m else set()
   for r in c.execute("SELECT name FROM advisor_catalog"):
    name=r['name'];prof=next((v for v in profiles if lecturer_key(str(v.get('Dosen') or v.get('nama') or v.get('name') or ''))==lecturer_key(name)),{})
    descriptors=str(prof.get('Kata',''))+' '+str(prof.get('KBK',''))
    match=words & set(re.findall(r'\w{3,}',descriptors.lower()))
    result.append({'name':name,'load':loads[name],'match':sorted(match),'score':len(match)})
   result.sort(key=lambda x:(-x['score'],x['load'],x['name']))
  return {'pa_options':result,'pa_students':[{'nim':r['nim'],'name':r['nama_mahasiswa'],'cohort':r['angkatan'],'pa':r['pembimbing_akademik']} for r in rows if r['status_mahasiswa']=='aktif'],'pa_selected':chosen['pembimbing_akademik'] if chosen else None,'pa_minat':chosen_minat}
 if p=='edom-saya':
  try:sem=validate_semester_code(q.get('semester'))
  except ValueError:raise HTTPException(400,'Semester tidak valid.')
  hist=[r for r in load_edom_data(sem).get('dosen',[]) if lecturer_key(r['dosen'])==lecturer_key(u['ref'])]
  return {'edom_own':hist if len(hist)==1 and (hist[0].get('n_mahasiswa') or 0)>=5 else [],'edom_semesters':list_semesters(),'edom_aggregates':aggregates(c,u['ref']),'questions':QUESTIONS}
 if p=='edom-isi':
  return {'edom_assignments':[dict(r) for r in c.execute("SELECT a.id,a.course,a.lecturer,a.submitted,p.label,p.is_open,p.demo FROM edom_assignments a JOIN edom_periods p ON p.code=a.code WHERE a.nim=? ORDER BY a.code DESC,a.course",(u['ref'],))],'questions':QUESTIONS}
 if p=='edom-kelola':
  periods=[dict(r) for r in c.execute("SELECT p.*, (SELECT COUNT(*) FROM edom_assignments a WHERE a.code=p.code) AS total,(SELECT COUNT(*) FROM edom_assignments a WHERE a.code=p.code AND a.submitted=1) AS submitted FROM edom_periods p ORDER BY p.code DESC")]
  cohorts=[r['cohort'] for r in c.execute("SELECT DISTINCT cohort FROM students ORDER BY cohort DESC")]
  return {'edom_periods':periods,'edom_aggregates':aggregates(c),'questions':QUESTIONS,'edom_lecturers':[r['name'] for r in c.execute("SELECT name FROM advisor_catalog ORDER BY name")],'edom_cohorts':cohorts}
 return {}
def router(need,form,flash,redirect):
 r=APIRouter()
 @r.post('/edom/submit')
 async def submit(req:Request):
  u=need(req,'mahasiswa');f=await form(req);ident=str(f.get('assignment',''))
  try:scores=[int(f.get('q'+str(i),0)) for i in range(len(QUESTIONS))]
  except ValueError:raise HTTPException(400,'Skor tidak valid.')
  if any(not 1<=x<=5 for x in scores):raise HTTPException(400,'Lengkapi nilai 1–5.')
  comment=str(f.get('comment','')).strip()
  if len(comment)>1500:raise HTTPException(400,'Komentar maksimal 1500 karakter.')
  with connect() as c:
   lock_student(c,u['ref'])
   a=c.execute("SELECT a.*,p.is_open FROM edom_assignments a JOIN edom_periods p ON p.code=a.code WHERE a.id=? AND a.nim=?",(ident,u['ref'])).fetchone()
   if not a:raise HTTPException(404)
   c.execute("UPDATE edom_periods SET is_open=is_open WHERE code=?",(a['code'],))
   active=c.execute("SELECT is_open FROM edom_periods WHERE code=?",(a['code'],)).fetchone()
   if a['submitted'] or not active['is_open']:raise HTTPException(409,'Sudah diisi atau periode ditutup.')
   c.execute("UPDATE edom_assignments SET submitted=1 WHERE id=?",(ident,))
   c.execute("INSERT INTO edom_responses VALUES(?,?,?,?,?,?)",(uuid.uuid4().hex,a['code'],a['course'],a['lecturer'],json.dumps(scores),comment))
  flash(req,'Evaluasi berhasil dikirim.');return redirect('/edom-isi')
 @r.post('/edom/period')
 async def period(req:Request):
  need(req,'admin','kajur');f=await form(req)
  code=str(f.get('code','')).strip();label=str(f.get('label','')).strip()
  if not re.fullmatch(r'\d{4}\.[12]',code) or not 1<=len(label)<=150:raise HTTPException(400,'Kode semester atau nama periode tidak valid.')
  with connect() as c:
   if c.execute("SELECT 1 FROM edom_periods WHERE code=?",(code,)).fetchone():raise HTTPException(409,'Periode telah ada.')
   c.execute("INSERT INTO edom_periods VALUES(?,?,0,0)",(code,label))
  flash(req,'Periode dibuat.');return redirect('/edom-kelola')
 @r.post('/edom/toggle')
 async def toggle(req:Request):
  need(req,'admin','kajur');f=await form(req)
  with connect() as c:
   code=str(f.get('code',''));row=c.execute("SELECT is_open FROM edom_periods WHERE code=?",(code,)).fetchone()
   if not row:raise HTTPException(404)
   if not row['is_open'] and c.execute("SELECT 1 FROM edom_responses WHERE code=?",(code,)).fetchone():raise HTTPException(409,'Periode dengan hasil telah ditutup. Buat periode baru untuk menjaga kerahasiaan hasil.')
   c.execute("UPDATE edom_periods SET is_open=? WHERE code=?",(0 if row['is_open'] else 1,code))
  flash(req,'Periode diperbarui.');return redirect('/edom-kelola')
 @r.post('/edom/assign')
 async def assign(req:Request):
  need(req,'admin','kajur');f=await form(req)
  nim=str(f.get('nim','')).strip().upper();course=str(f.get('course','')).strip();lecturer=str(f.get('lecturer',''));code=str(f.get('code',''))
  if not 1<=len(course)<=200:raise HTTPException(400,'Mata kuliah tidak valid.')
  with connect() as c:
   period=c.execute("SELECT * FROM edom_periods WHERE code=?",(code,)).fetchone()
   if not period or period['is_open']:raise HTTPException(400,'Tutup periode sebelum menambah penugasan.')
   if not c.execute("SELECT 1 FROM students WHERE nim=?",(nim,)).fetchone() or not c.execute("SELECT 1 FROM advisor_catalog WHERE name=?",(lecturer,)).fetchone():raise HTTPException(400,'Mahasiswa atau dosen tidak terdaftar.')
   c.execute("INSERT OR IGNORE INTO edom_assignments(id,code,nim,course,lecturer) VALUES(?,?,?,?,?)",(uuid.uuid4().hex,code,nim,course,lecturer))
  flash(req,'Penugasan disimpan.');return redirect('/edom-kelola')
 @r.post('/edom/assign-cohort')
 async def assign_cohort(req:Request):
  need(req,'admin','kajur');f=await form(req)
  course=str(f.get('course','')).strip();lecturer=str(f.get('lecturer',''));code=str(f.get('code',''))
  try:cohort=int(f.get('cohort',''))
  except ValueError:raise HTTPException(400,'Angkatan tidak valid.')
  if not 1<=len(course)<=200:raise HTTPException(400,'Mata kuliah tidak valid.')
  with connect() as c:
   period=c.execute("SELECT * FROM edom_periods WHERE code=?",(code,)).fetchone()
   if not period or period['is_open']:raise HTTPException(400,'Tutup periode sebelum menambah penugasan.')
   if not c.execute("SELECT 1 FROM advisor_catalog WHERE name=?",(lecturer,)).fetchone():raise HTTPException(400,'Dosen tidak terdaftar.')
   rows=[s for s in student_rows(c,'WHERE cohort=?',(cohort,)) if s['status_mahasiswa']=='aktif']
   if not rows:raise HTTPException(404,'Tidak ada mahasiswa aktif pada angkatan tersebut.')
   added=0
   for s in rows:
    cur=c.execute("INSERT OR IGNORE INTO edom_assignments(id,code,nim,course,lecturer) VALUES(?,?,?,?,?)",(uuid.uuid4().hex,code,s['nim'],course,lecturer))
    added+=cur.rowcount
  flash(req,f'Penugasan ditambahkan untuk {added} mahasiswa aktif angkatan {cohort}.');return redirect('/edom-kelola')
 return r
