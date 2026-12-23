"""Unified identity, cross-module links and scoped EDOM workflows."""
import json,os,re,math,uuid,secrets
from pathlib import Path
from collections import Counter,defaultdict
from fastapi import APIRouter,Request,HTTPException
from backend.app.core.database import ROOT,connect,stamp,lock_student,student_rows,recalculate,now
from topics_ui import ensure_topic_tables,_seed_preview_topic3,build_topic3_student_context
from topic3_router import build_topic3_admin_extra
from backend.app.modules.edom import (
    QUESTIONS,
    EDOM_DIMENSIONS,
    lecturer_key,
    aggregates,
    load_edom_data,
    validate_semester_code,
    list_semesters,
    _predikat,
)
from backend.app.modules.edom.router import edom_payload, create_edom_portal_router
T1=[('ta-beranda','Ringkasan Tugas Akhir','dashboard'),('ta-rekomendasi','Seleksi Judul & Pembimbing','users'),('ta-monitoring','Monitoring Tugas Akhir','chart'),('ta-jadwal','Jadwal Ujian','file'),('ta-beban','Kuota & Beban Dosen','users')]
T4=[('tren-topik','Tren Topik TA','chart'),('cek-kemiripan','Cek Kemiripan Judul','file'),('keselarasan-roadmap','Roadmap Penelitian','book'),('dosen-penguji','Dosen & Penguji','users'),('arsip-ta','Arsip Tugas Akhir','book')]
STAFF=T1+[('minat-bakat','Pemetaan Minat Bakat','chart'),('minat-simulasi','Uji Pemetaan Minat','book'),('optimasi-pa','Rekomendasi PA','users'),('prestasi-detail','Verifikasi Berkas Prestasi','file')]+T4+[('edom','Rekap Mutu EDOM','chart'),('edom-kelola','Kelola & Rekap EDOM','settings')]
NAV={'admin':STAFF,'kajur':STAFF,'dosen':[('ta-tugas-akhir','Tugas Akhir Bimbingan','book'),T1[3],T1[4],('minat-bimbingan','Minat Mahasiswa Bimbingan','users')]+T4+[('edom-saya','Hasil EDOM Saya','chart')],'mahasiswa':[('ta-status','Status Tugas Akhir','book'),('ta-pengajuan','Pengajuan Judul TA','file'),T1[3],('minat-saya','Minat & Bakat Saya','chart'),('prestasi-saya','Laporan Bukti Prestasi','file')]+T4[:3]+[('edom-isi','Isi Kuesioner EDOM','file')]}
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
  from backend.app.shared.alerts import init_portal
  init_portal(c)
def report_semester(f,jenjang,cohort):
 if jenjang=='Saat SMA':return 0
 try:sem=int(f.get('semester',''))
 except ValueError:raise HTTPException(400,'Semester wajib diisi.')
 maxsem=min(24,max(0,(now().year-int(cohort or now().year))*12+now().month-8)//6+1)
 if not 1<=sem<=maxsem:raise HTTPException(400,f'Semester saat kuliah harus 1–{maxsem} sesuai semester berjalan mahasiswa.')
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
  c.execute("INSERT INTO achievements(id,nim,event_id,kind,category,level,result,semester,verified,state,source,title,evidence,created) VALUES(?,?,?,?,?,?,?,?,1,?,?,?,?,?)",(aid,nim,aid,kind,row['jenis_prestasi'],row['tingkat'],result,sem,'Terverifikasi','lokal',title,'Laporan bukti prestasi #'+str(row['id']),stamp()))
  recalculate(c,[nim])
 c.execute("UPDATE integrated_reports SET achievement_id=? WHERE id=?",(aid,row['id']))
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
 if p in ('edom-saya','edom-isi','edom-kelola'):
  return edom_payload(c,u,p,q)
 return {}
def router(need,form,flash,redirect):
 return create_edom_portal_router(need,form,flash,redirect)
