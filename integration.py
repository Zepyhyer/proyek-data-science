"""Unified identity, cross-module links and scoped EDOM workflows."""
import json,os,re,math,uuid,secrets
from pathlib import Path
from collections import Counter,defaultdict
from fastapi import APIRouter,Request,HTTPException
from backend.app.core.database import ROOT,connect,stamp,lock_student,student_rows,recalculate,now
from backend.app.modules.minat_prestasi.ui_context import ensure_topic_tables,_seed_preview_topic3,build_topic3_student_context
from backend.app.modules.minat_prestasi.router import build_topic3_admin_extra
from backend.app.modules.minat_prestasi.sync import report_semester,sync_report,seed_topic3_sources,minat_bimbingan_payload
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
  from backend.app.modules.tugas_akhir.service import ensure_pengajuan_table
  ensure_pengajuan_table(c)
  seed_topic3_sources(c)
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
def payload(c,u,p,q):
 if p in ('minat-bakat','minat-simulasi','prestasi-detail'):
  try:pg=max(1,int(q.get('p',q.get('page',1))))
  except ValueError:pg=1
  return build_topic3_admin_extra(c,p,q,pg,math)
 if p in ('minat-saya','prestasi-saya'):return {'topic3':build_topic3_student_context(c,u['ref'])}
 if p=='minat-bimbingan':
  return minat_bimbingan_payload(c,u)
 if p=='optimasi-pa':
  rows=student_rows(c);nim=q.get('nim','');chosen=next((r for r in rows if r['nim']==nim and r['status_mahasiswa']=='aktif'),None)
  result=[];chosen_minat=None
  if chosen:
   m=c.execute("SELECT keyword_minat,kategori_utama,top_keywords_json FROM topic3_minat WHERE nim=?",(nim,)).fetchone()
   if m:chosen_minat={'keyword_minat':m['keyword_minat'],'kategori_utama':m['kategori_utama'],'top_keywords':json.loads(m['top_keywords_json'] or '[]')}
   from backend.app.modules.tugas_akhir.service import store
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
