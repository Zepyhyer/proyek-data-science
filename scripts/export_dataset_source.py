"""Export two logical datasets as JSON matrices for XLSX authoring.
Run against a newly initialized or explicitly authorized local DB.
Never export account secrets, feedback respondent identity or raw comment text.
"""
import sys,json,math,csv,datetime,os
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import pandas as pd
from backend.app.core.dataset_loader import ROOT,DATA,REGISTRY,ACA,RES
from backend.app.core.database import connect,student_rows
from backend.app.modules.tugas_akhir.service import store
from backend.app.modules.edom import load_edom_data, aggregates
from backend.app.modules.riset.text_utils import safe_read_table

def cell(v):
 if isinstance(v,(dict,list,tuple)):return json.dumps(v,ensure_ascii=False,default=str)
 if v is None or pd.isna(v):return None
 if isinstance(v,(datetime.datetime,datetime.date)):return v.isoformat()
 if hasattr(v,'item'):return v.item()
 return v
def matrix(rows):
 df=rows if isinstance(rows,pd.DataFrame) else pd.DataFrame(rows)
 return [list(map(str,df.columns))]+[[cell(v) for v in row] for row in df.itertuples(index=False,name=None)]
datasets={ACA:{},RES:{}}
manifest={ACA:[],RES:[]}
def add(book,name,data,source,kind):
 m=matrix(data)
 if not m[0]:return
 datasets[book][name]=m
 manifest[book].append({'Sheet':name,'Baris data':len(m)-1,'Sumber':source,'Jenis':kind})
for (source,sheet),(book,name) in REGISTRY.items():
 p=DATA/source
 if source.endswith('.xlsx'):df=pd.read_excel(p,sheet_name=sheet)
 elif source.endswith('.json'):df=pd.DataFrame(json.loads(p.read_text())[sheet])
 elif source.startswith('riset/'):df=safe_read_table(p)
 else:
  with p.open(encoding='utf-8-sig',newline='') as f:df=pd.DataFrame(list(csv.DictReader(f)))
 if df is not None:add(book,name,df,source+(' : '+sheet if sheet else ''),'Sumber model / penelitian; tidak ditimpa')
with connect() as c:
 raw=student_rows(c,operational=False);oper=student_rows(c)
 by={s['nim']:s for s in raw}
 students=[];pred=[]
 for s in oper:
  q={k:v for k,v in s.items() if k not in ('prediction','status_kelulusan_simulasi','status_mahasiswa_sumber')}
  q['status_mahasiswa_sumber']=by[s['nim']]['status_mahasiswa']
  q['sumber_status_operasional']=s.get('status_kelulusan_simulasi','Dataset akademik')
  students.append(q)
  pred.append({'nim':s['nim'],'angkatan':s['angkatan'],'status_operasional':s['status_mahasiswa'],**s['prediction']})
 add(ACA,'Mahasiswa_Operasional',students,'Database mahasiswa (874 NIM); status sumber disimpan terpisah','Snapshot data operasional simulasi')
 add(ACA,'Prediksi_Operasional',pred,'Runtime Ridge Regression, model V7.2 dan status operasional','Hasil inferensi; bukan label pelatihan')
 add(ACA,'Bimbingan_PA',[dict(r) for r in c.execute('SELECT nim,advisor,start_at,topic,state,completed_date FROM mentoring ORDER BY nim,start_at')],'Database mentoring','Simulasi awal')
 add(ACA,'Konfirmasi_PA',[dict(r) for r in c.execute('SELECT nim,advisor,cycle,state,created FROM confirmations ORDER BY nim,cycle')],'Database confirmations','Snapshot')
 add(ACA,'Prestasi_Operasional',[dict(r) for r in c.execute("SELECT a.nim,a.event_id,a.kind,a.category,a.level,a.result,a.semester,a.verified,a.state,a.source,COALESCE(d.title,a.title,m.title) AS nama_kegiatan,m.year AS tahun_kegiatan,m.source_note AS sumber_nama FROM achievements a LEFT JOIN achievement_details d ON d.id=a.id LEFT JOIN achievement_seed_metadata m ON m.id=a.id ORDER BY a.nim,a.semester")],'Database prestasi Topik 2 dan metadata nama kegiatan','Data simulasi; nama ilustratif bukan bukti prestasi')
 add(ACA,'T3_MinAT_Operasional',[dict(r) for r in c.execute('SELECT nim,angkatan,keyword_minat,pengalaman_kuliah,minat_sma,prestasi_sma,kategori_utama,skor_kecocokan,sumber_input FROM topic3_minat ORDER BY nim')],'Database Topik 3','Hasil TF-IDF; sumber asli/simulasi dibedakan')
 add(ACA,'T3_Prestasi_Operasional',[dict(r) for r in c.execute('SELECT nim,angkatan,tahun,jenis_prestasi,tingkat,nama_kegiatan,waktu_kegiatan,prestasi_diraih,jenjang_prestasi,status_verifikasi FROM topic3_prestasi ORDER BY nim,id')],'Database Topik 3','Snapshot')
 add(ACA,'Kelulusan_Tambahan',[dict(r) for r in c.execute('SELECT * FROM topik1_kelulusan ORDER BY nim')],'Database status TA','Simulasi revisi, bukan status kelulusan resmi')
 add(ACA,'TA_Monitor_Operasional',store().scoped_monitor('admin',''),'Topik 1 + direktori NIM dan status akademik','Snapshot operasional; tidak menimpa sumber penelitian')
 # No per-student assignments or responses in EDOM workbook; only aggregate counts.
 add(RES,'EDOM_Pengisian_Simulasi',[dict(r) for r in c.execute('SELECT p.code,p.label,p.demo,p.is_open,COUNT(a.id) AS total,COALESCE(SUM(a.submitted),0) AS submitted FROM edom_periods p LEFT JOIN edom_assignments a ON a.code=p.code GROUP BY p.code,p.label,p.demo,p.is_open')],'EDOM operasional, tidak mengandung NIM atau respons individual','Simulasi')
 agg=aggregates(c)
 if agg:add(RES,'EDOM_Hasil_Operasional',agg,'EDOM periode tertutup; minimum 5 respons','Agregat anonim')
ta=store()
for k,name in [('profiles','T1_Dosen'),('summary','T1_Rekap_Dosen'),('schedule_real','T1_Jadwal_Riil'),('schedule','T1_Jadwal_Optimasi'),('exam_candidates','T1_Kandidat_Ujian'),('evaluation','T1_Evaluasi')]:
 data=ta.d.get(k)
 if isinstance(data,list) and data and isinstance(data[0],dict):add(ACA,name,data,'data/tugas_akhir/data.json : '+k,'Sumber model / hasil optimasi')
add(ACA,'T1_Jadwal_MILP',ta.friday_schedule,'data/tugas_akhir/jadwal_jumat_milp.json','Hasil optimasi MILP')
# Historical EDOM: 2026.1 is classroom monitoring, not individual EDOM raw data.
hist=load_edom_data('2026.1')
for k,v in hist.items():
 if isinstance(v,dict) and 'kelas' in v and 'summary' in v:
  for field,title in [('kelas','T5_Perkuliahan_Kelas'),('dosen','T5_Perkuliahan_Dosen'),('metode','T5_Perkuliahan_Metode')]:
   if isinstance(v.get(field),list) and v[field] and isinstance(v[field][0],dict):add(RES,title,v[field],'Evaluasi_Perkuliahan_UTS_UAS_PerKelas_Ganjil_2026_2027.xlsx','Agregat monitoring kelas, bukan EDOM individual')
for book in datasets:
 intro=[
 {'Sheet':'PETUNJUK','Baris data':'','Sumber':'Proyek Sistem Cerdas Akademik TI UHO — lima topik','Jenis':'Data internal pengujian; jangan disebarkan publik'},
 {'Sheet':'Relasi','Baris data':'','Sumber':'NIM persis untuk mahasiswa; ID tema/TA untuk penelitian; periode + mata kuliah + dosen untuk agregat EDOM.','Jenis':'Tidak menyatukan nama samar secara paksa.'},
 {'Sheet':'Pemisahan','Baris data':'','Sumber':'Sheet sumber mempertahankan data penelitian; sheet operasional merupakan snapshot DB, bukan target pelatihan.','Jenis':'Nilai kosong = tidak tersedia.'},
 {'Sheet':'Privasi','Baris data':'','Sumber':'EDOM tidak menyertakan NIM responden, komentar mentah, atau sandi. Sumber model asli yang perlu direproduksi tersimpan privat pada paket kode.','Jenis':'Bukti simulasi bukan dokumen resmi.'}
 ]
 datasets[book]={'PETUNJUK':matrix(intro+manifest[book]),**datasets[book]}
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
for name,tables in datasets.items():
 (out/(name+'.json')).write_text(json.dumps(tables,ensure_ascii=False,allow_nan=False,default=str),encoding='utf-8')
 print(name, len(tables),'sheets',sum(len(v)-1 for v in tables.values()),'rows')
