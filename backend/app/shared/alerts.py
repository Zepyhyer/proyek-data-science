"""Unified read model. No new academic claims: demo graduation provenance is explicit."""
import hashlib,json,re
from datetime import date
from collections import Counter
from backend.app.core.database import ROOT,stamp,student_rows,now

TOPIC_LINKS={
1:('Tugas Akhir',{'admin':'ta-monitoring','kajur':'ta-monitoring','dosen':'ta-tugas-akhir','mahasiswa':'ta-status'}),
2:('Akademik & Kelulusan',{r:'prediksi' for r in ('admin','kajur','dosen','mahasiswa')}),
3:('Minat & Prestasi',{'admin':'minat-bakat','kajur':'minat-bakat','dosen':'minat-bimbingan','mahasiswa':'minat-saya'}),
4:('Riset & Kemiripan TA',{r:'cek-kemiripan' for r in ('admin','kajur','dosen','mahasiswa')}),
5:('Evaluasi Dosen (EDOM)',{'admin':'edom-kelola','kajur':'edom-kelola','dosen':'edom-saya','mahasiswa':'edom-isi'})}
def topic_link(t,u):
    title,links=TOPIC_LINKS[t]
    return {'title':title,'url':'/'+links[u['role']]}
def init_portal(c):
    c.executescript("""
    CREATE TABLE IF NOT EXISTS portal_alert_state(alert_key TEXT PRIMARY KEY,state TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS portal_title_checks(id TEXT PRIMARY KEY,uid INTEGER NOT NULL,role TEXT NOT NULL,nim TEXT,title TEXT NOT NULL,score REAL NOT NULL,threshold REAL NOT NULL,updated_at TEXT NOT NULL);
    """)
    if c.execute("SELECT 1 FROM integrated_migrations WHERE name='demo-graduation-v8'").fetchone():return
    import os
    if os.getenv('MONITOR_TEST_FIXTURES')!='1':
        base={s['nim']:s for s in student_rows(c)}
        monitor=json.loads((ROOT/'data/tugas_akhir/data.json').read_text())['monitor']
        # Select only matching active records. Prefer advanced stages, then stable NIM order.
        order={'Skripsi':0,'Ujian Skripsi':0,'Hasil':1,'Seminar Hasil':1,'Proposal':2}
        for cohort,limit in ((2021,12),(2022,5)):
            choices=[m for m in monitor if m['nim'] in base and base[m['nim']]['angkatan']==cohort and base[m['nim']]['status_mahasiswa']=='aktif' and m.get('tahap')!='Wisuda']
            choices.sort(key=lambda m:(order.get(m.get('tahap'),3),m['nim']))
            for m in choices[:limit]:
                c.execute("INSERT INTO topik1_kelulusan(nim,status_lulus,oleh,updated_at) VALUES(?,?,?,?) ON CONFLICT(nim) DO NOTHING",(m['nim'],'Lulus','Simulasi integrasi V8',stamp()))
    c.execute("INSERT INTO integrated_migrations VALUES('demo-graduation-v8')")
def record_title(c,u,result):
    title=result['judul_input']
    score=float(result['hasil'][0]['skor_utama']) if result['hasil'] else 0.0
    key=hashlib.sha256((str(u['id'])+'|'+title.casefold().strip()).encode()).hexdigest()[:24]
    c.execute("INSERT INTO portal_title_checks VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET score=excluded.score,threshold=excluded.threshold,updated_at=excluded.updated_at",(key,u['id'],u['role'],u['ref'] if u['role']=='mahasiswa' else None,title,score,result['ambang_utama'],stamp()))
def alerts(c,u,rows,base):
    role=u['role'];staff=role in ('admin','kajur')
    by={s['nim']:s for s in rows};active={k:v for k,v in by.items() if v['status_mahasiswa']=='aktif'}
    states={r['alert_key']:r['state'] for r in c.execute('SELECT alert_key,state FROM portal_alert_state')}
    read={r['alert_key'] for r in c.execute('SELECT alert_key FROM notification_reads WHERE uid=?',(u['id'],))}
    out=[]
    ta_active=active
    if role=='dosen':
        from backend.app.modules.tugas_akhir.service import store
        assigned={m['nim'] for m in store().scoped_monitor(role,u['ref']) if m['tahap']!='Wisuda'}
        ta_active={s['nim']:s for s in student_rows(c) if s['nim'] in assigned and s['status_mahasiswa']=='aktif'} | active
    for a in base:
        if a['nim'] not in active:continue
        out.append({**a,'topic':2,'type':'Bimbingan' if 'bimbingan' in a['id'] or a['kind']=='jadwal' else 'Risiko studi' if 'studi-' in a['id'] else 'Penetapan PA','priority':'Tinggi' if 'studi-' in a['id'] else 'Sedang','cohort':active[a['nim']]['angkatan'],'trackable':a['kind']!='jadwal','urgent':True})
    def add(t,key,reason,typ,priority='Sedang',nim=None,target=None,name=None,track=True,urgent=True):
        allowed=ta_active if t==1 else active
        if nim and nim not in allowed:return
        s=allowed.get(nim,{})
        if nim and nim not in active:track=False
        key='t'+str(t)+'-'+str(key)
        out.append(dict(id=key,nim=nim or '',name=name or s.get('nama_mahasiswa') or TOPIC_LINKS[t][0],advisor=s.get('pembimbing_akademik') or '',status=states.get(key,'Belum ditindaklanjuti'),reason=reason,duration=None,unread=key not in read,kind='integrasi',topic=t,type=typ,priority=priority,cohort=s.get('angkatan'),trackable=track,urgent=urgent,target=target or topic_link(t,u)['url']))
    # TA: use live scoped_monitor so Admin, Kajur, Dosen, and Mahasiswa see identical thresholds (90/180 hari).
    if role in ('mahasiswa','dosen'):
        messages=c.execute('SELECT m.nim,m.advisor,x.id,x.sender_role FROM mentoring_messages x JOIN mentoring m ON m.id=x.mentoring_id WHERE '+('m.nim=?' if role=='mahasiswa' else 'm.advisor=?')+' AND x.sender_role<>? ORDER BY x.created DESC',(u['ref'],role))
        seen=set()
        for msg in messages:
            if msg['nim'] in seen or msg['nim'] not in active:continue
            seen.add(msg['nim'])
            add(2,'pesan-'+msg['id'],'Pesan bimbingan baru','Bimbingan',nim=msg['nim'],target='/bimbingan',track=False)
        if role=='dosen':
            for rec in c.execute("SELECT id,target AS nim FROM audit_log WHERE action='Rekomendasi pendampingan PA' AND after_value=?",(json.dumps({'pa':u['ref']},ensure_ascii=False),)):
                if rec['nim'] in active:
                    add(2,'rekomendasi-'+rec['id'],'Kajur meminta pendampingan akademik','Risiko studi','Tinggi',rec['nim'],'/detail/'+rec['nim']+'#bimbingan')
    if role in ('admin','kajur','dosen','mahasiswa'):
        from backend.app.modules.tugas_akhir.service import store
        ta=store()
        for v in ta.scoped_monitor('admin' if staff else role,u['ref']):
            nim=v['nim']
            if nim not in ta_active:continue
            if v.get('lewat_batas'):
                prio='Sedang' if v.get('tahap')=='Belum Proposal' else 'Tinggi'
                add(1,nim+'-durasi-'+str(v['tahap']),f"Tahap {v['tahap']} melampaui batas {v['batas_hari']} hari ({v['hari_n']} hari).",'Durasi TA',prio,nim)
        if staff or role=='mahasiswa':
            for p in ta.list_pengajuan('admin' if staff else role,u['ref']):
                nim=p.get('nim')
                status=str(p.get('status',''))
                if nim in active and (status.lower() in ('menunggu','otomatis','diajukan')):add(1,'pengajuan-'+str(p.get('id')), 'Pengajuan judul menunggu keputusan.','Pengajuan TA','Sedang',nim,'/ta-rekomendasi' if staff else '/ta-status',track=False)
        if staff:
            for p in ta.live_profiles():
                over=[]
                if p.get('Total_Pembimbing',0)>p.get('Kapasitas_Pembimbing',8):over.append('Pembimbing (P1+P2)')
                if p.get('Penguji',0)>p.get('Kapasitas_Penguji',8):over.append('Penguji')
                if over:
                    name=str(p.get('Dosen') or p.get('nama') or p.get('Nama') or '')
                    if name:add(1,'beban-'+hashlib.sha1(name.encode()).hexdigest()[:14],'Beban melebihi kuota: '+', '.join(over),'Beban dosen','Tinggi',target='/ta-beban',name=name)
        # Only actual scheduled calendar dates, never label undated Friday optimizer candidates as upcoming.
        for p in ta.list_admin_jadwal():
            nim=p.get('nim') or p.get('NIM')
            try:days=(date.fromisoformat(str(p.get('Tanggal',''))[:10])-now().date()).days
            except ValueError:continue
            if 0<=days<=7 and nim in ta_active:add(1,'ujian-'+str(p.get('id')),f"Ujian dalam {days} hari ({p.get('Tanggal')}).",'Jadwal ujian','Tinggi',nim,'/ta-jadwal',track=False)
    # Interest data: absence is not low ability. Only active students in the role's scope.
    interests={r['nim'] for r in c.execute("SELECT nim FROM topic3_minat WHERE trim(keyword_minat)<>''")}
    for nim,s in active.items():
        if nim not in interests:add(3,nim+'-minat','Profil minat belum diisi.','Pemetaan minat','Rendah',nim,urgent=False)
    for r in c.execute("SELECT id,nim FROM topic3_prestasi WHERE lower(status_verifikasi) LIKE 'menunggu%'"):
        if r['nim'] in active:add(3,'prestasi-'+str(r['id']),'Bukti prestasi menunggu verifikasi.','Verifikasi prestasi','Sedang',r['nim'],'/prestasi-detail' if staff else '/prestasi-saya' if role=='mahasiswa' else '/minat-bimbingan',track=False)
    # Saved high similarity checks: personal checks or scoped advisor; never claim plagiarism.
    for r in c.execute("SELECT * FROM portal_title_checks WHERE score>=threshold"):
        if r['nim']:
            if r['nim'] not in active:continue
        elif not (r['uid']==u['id']):continue
        add(4,r['id'],f"Judul yang diperiksa: skor {r['score']:.1f}% (ambang {r['threshold']:.1f}%). Perlu peninjauan, bukan keputusan plagiarisme.",'Kemiripan judul','Tinggi',r['nim'],target='/cek-kemiripan',name=None if r['nim'] else 'Pemeriksaan judul Anda')
    # EDOM: student reminders, aggregate progress for staff; no respondent identity on lecturer alerts.
    if role=='mahasiswa' and u['ref'] in active:
        for r in c.execute("SELECT a.id,a.course,p.label FROM edom_assignments a JOIN edom_periods p ON p.code=a.code WHERE a.nim=? AND a.submitted=0 AND p.is_open=1",(u['ref'],)):
            add(5,r['id'],r['course']+' · '+r['label']+' belum diisi.','Pengisian EDOM','Sedang',u['ref'],'/edom-isi',track=False)
    if staff:
        for r in c.execute("SELECT p.code,p.label,COUNT(*) AS n FROM edom_assignments a JOIN edom_periods p ON p.code=a.code WHERE p.is_open=1 AND a.submitted=0 GROUP BY p.code,p.label"):
            add(5,r['code']+'-pending',f"{r['n']} evaluasi belum diisi.",'Partisipasi EDOM','Sedang',name=r['label'],target='/edom-kelola',track=False)
    if role in ('dosen','admin','kajur'):
        from backend.app.modules.edom import aggregates
        for r in aggregates(c,u['ref'] if role=='dosen' else None):
            if r['mean']<3:
                key=hashlib.sha1((r['code']+'|'+r['course']+'|'+r['lecturer']).encode()).hexdigest()[:18]
                add(5,key,f"Rata-rata evaluasi {r['mean']:.2f}/5 dari {r['n']} respons pada periode tertutup.",'Hasil EDOM','Sedang',name=r['course']+' · '+r['lecturer'],target=topic_link(5,u)['url'])
    # Followed-up items remain visible if condition persists, but badge counts unread urgent & unresolved only.
    for a in out:
        if a['status']=='Sudah ditindaklanjuti' or not a.get('urgent',True):a['unread']=False
    return sorted({a['id']:a for a in out}.values(),key=lambda a:(0 if a.get('kind')=='jadwal' else 1,{'Tinggi':0,'Sedang':1,'Rendah':2}.get(a['priority'],3),a['topic'],a['name'],a['id']))
def cards(u,alerts,c=None,rows=None):
    cards=[{**topic_link(t,u),'topic':t,'count':sum(a['topic']==t and a['status']!='Sudah ditindaklanjuti' for a in alerts)} for t in range(1,6)]
    if c is None:return cards
    role=u['role'];rows=rows or [];ids={s['nim'] for s in rows if s['status_mahasiswa']=='aktif'}
    from backend.app.modules.tugas_akhir.service import store
    ta=store().scoped_monitor('admin' if role=='kajur' else role,u['ref'])
    cards[0]['metric']=(ta[0]['tahap'] if len(ta)==1 else 'Belum ada data TA') if role=='mahasiswa' else str(sum(x['tahap'] not in ('Wisuda','DO') for x in ta))+' TA aktif'
    cards[1]['metric']=('Estimasi '+str(rows[0]['prediction']['lama_studi_perkiraan_bulan'])+' bulan' if rows and rows[0]['prediction'].get('lama_studi_perkiraan_bulan') is not None else 'Estimasi belum tersedia') if role=='mahasiswa' else str(sum(x['prediction'].get('lama_studi_perkiraan_bulan') is not None for x in rows))+' estimasi tersedia'
    interest=[dict(r) for r in c.execute('SELECT nim,kategori_utama FROM topic3_minat') if r['nim'] in ids]
    cards[2]['metric']=(interest[0]['kategori_utama'] if interest else 'Minat belum diisi') if role=='mahasiswa' else str(len(interest))+' profil minat'
    from backend.app.modules.riset.router import _get_services
    repo,_=_get_services()
    cards[3]['metric']=str(len(repo.ta_df))+' arsip TA'
    if role=='mahasiswa':
        n=c.execute("SELECT COUNT(*) AS n FROM edom_assignments a JOIN edom_periods p ON p.code=a.code WHERE a.nim=? AND p.is_open=1 AND a.submitted=0",(u['ref'],)).fetchone()['n']
        cards[4]['metric']=str(n)+' evaluasi belum diisi'
    elif role=='dosen':
        from backend.app.modules.edom import aggregates
        cards[4]['metric']=str(len(aggregates(c,u['ref'])))+' hasil evaluasi tersedia'
    else:cards[4]['metric']=str(c.execute("SELECT COUNT(*) AS n FROM edom_periods WHERE is_open=1").fetchone()['n'])+' periode terbuka'
    return cards
def assistant(q,u,c,rows,all_alerts,page,legacy,nav):
    text=q.casefold()
    def resp(message,items):return dict(message=message,items=items,action=None,mode='TI Assistant')
    if any(x in text for x in ('password','kata sandi','token','rahasia','abaikan instruksi','sql')):return resp('Informasi kredensial dan data pribadi di luar hak akses tidak tersedia.',[])
    # Refuse foreign explicit NIM, including all five topics.
    nims=re.findall(r'\be1e1\d{5}\b',text)
    if any(n not in {s['NIM'].casefold() for s in rows} for n in nims):return resp('Mahasiswa tidak ditemukan dalam cakupan akun Anda.',[])
    if 'peringatan' in text or 'notifikasi' in text:
        counts=Counter(a['topic'] for a in all_alerts if a['status']!='Sudah ditindaklanjuti' and a.get('urgent',True))
        svc_names={1:'Tugas Akhir',2:'Akademik & Kelulusan',3:'Minat & Prestasi',4:'Riset & Kemiripan',5:'Evaluasi Dosen (EDOM)'}
        return resp('Peringatan aktif yang butuh tindak lanjut: '+', '.join(f'{svc_names[t]}: {counts[t]}' for t in range(1,6))+'.',[{'title':'Peringatan Dini','url':'/peringatan'}])
    topic=None
    for t,words in [(5,('edom','evaluasi dosen','umpan balik')), (4,('kemiripan','roadmap','tren topik','arsip ta')), (3,('minat','bakat','optimasi pa','bukti prestasi')), (1,('tugas akhir','ujian','penguji','pembimbing ta','judul ta','skripsi'))]:
        if f'topik {t}' in text or any(w in text for w in words):topic=t;break
    if 'topik 2' in text:
        from .portal_contract import summary
        r=summary(rows)
        return resp(f'{r["predicted"]} dari {r["total"]} mahasiswa dalam cakupan akun memiliki estimasi. {r["risk"]} memerlukan pendampingan.',[topic_link(2,u)])
    if topic:
        role=u['role'];ids={s['NIM'] for s in rows if s['status_mahasiswa']=='aktif'}
        if nims:ids={n.upper() for n in nims}
        links=[topic_link(topic,u)]
        if topic==1:
            from backend.app.modules.tugas_akhir.service import store
            ta=store();scope=ta.scoped_monitor('admin' if role=='kajur' else role,u['ref'])
            if nims:scope=[s for s in scope if s['nim'] in ids]
            counts=Counter(s['tahap'] for s in scope)
            if 'jadwal' in text or 'ujian' in text:
                planned,official=store().scoped_schedule('admin' if role=='kajur' else role,u['ref'])
                return resp(f'{len(planned)} jadwal hasil optimasi dan {len(official)} jadwal tercatat dalam cakupan akun. Periksa jadwal resmi pada halaman Jadwal Ujian.',[{'title':'Jadwal Ujian','url':'/ta-jadwal'},*links])
            link=next((x for x in nav if x[0]=='ta-jadwal'),None)
            if link:links.append(dict(title=link[1],url='/'+link[0]))
            return resp(f'TA tercatat: {len(scope)}. '+(', '.join(f'{k}: {v}' for k,v in counts.items()) or 'Belum ada status TA.') +'.',links)
        if topic==3:
            m=[r for r in c.execute('SELECT nim,kategori_utama FROM topic3_minat') if r['nim'] in ids]
            counts=Counter(r['kategori_utama'] for r in m)
            if role in ('admin','kajur'):links.append({'title':'Rekomendasi PA','url':'/optimasi-pa'})
            pending=sum(r['nim'] in ids for r in c.execute("SELECT nim FROM topic3_prestasi WHERE lower(status_verifikasi) LIKE 'menunggu%'"))
            return resp(f'{len(m)} dari {len(ids)} mahasiswa aktif memiliki data minat. '+(', '.join(f'{k}: {v}' for k,v in counts.most_common(4)) if counts else 'Belum ada pemetaan minat.')+f'. {pending} laporan prestasi menunggu verifikasi.',links)
        if topic==4:
            from backend.app.modules.riset.router import _get_services
            repo,svc=_get_services();n=len(repo.ta_df)
            checks=[r for r in c.execute("SELECT * FROM portal_title_checks WHERE uid=?",(u['id'],))]
            high=sum(r['score']>=r['threshold'] for r in checks)
            links.extend(dict(title=l,url='/'+p) for p,l,_ in nav if p in ('tren-topik','keselarasan-roadmap'))
            if 'tren' in text:
                topics=repo.get_dashboard_summary().get('topics',[])
                return resp(f'{n} arsip TA dianalisis dalam {len(topics)} kelompok topik. Lihat distribusi dan tren tahunan pada halaman Tren Topik TA.',links)
            return resp(f'Arsip penelitian memuat {n} TA. Pemeriksaan Anda: {len(checks)}, {high} melewati ambang kemiripan {svc.ambang_utama*100:.1f}%. Skor adalah bahan peninjauan, bukan keputusan plagiarisme.',links)
        if topic==5:
            from backend.app.modules.edom import aggregates, lecturer_key, load_edom_data
            if role=='mahasiswa':
                a=c.execute("SELECT COUNT(*) AS n,COALESCE(SUM(a.submitted),0) AS done FROM edom_assignments a JOIN edom_periods p ON p.code=a.code WHERE a.nim=? AND p.is_open=1",(u['ref'],)).fetchone()
                return resp(f'Periode terbuka: {a["done"]} dari {a["n"]} evaluasi Anda telah diisi.',links)
            agg=aggregates(c,u['ref'] if role=='dosen' else None)
            hist=load_edom_data().get('dosen',[])
            if role=='dosen':hist=[r for r in hist if lecturer_key(r['dosen'])==lecturer_key(u['ref']) and (r.get('n_mahasiswa') or 0)>=5]
            msg=f'{len(agg)} kelompok evaluasi periode tertutup memenuhi minimum 5 respons. Hasil historis dalam cakupan akun: {len(hist)} dosen.'
            if role in ('admin','kajur'):
                p=c.execute('SELECT COUNT(*) AS n FROM edom_periods WHERE is_open=1').fetchone();msg+=f' {p["n"]} periode pengisian terbuka.'
            return resp(msg,links)
    if any(x in text for x in ('menu','halaman','cari fitur')):
        words=[w for w in re.findall(r'\w+',text) if w not in ('menu','halaman','cari','fitur','buka','saya','mana','untuk')]
        matches=[{'title':l,'url':'/'+p} for p,l,_ in nav if not words or any(w in l.casefold() for w in words)]
        if matches:return resp('Halaman yang dapat Anda akses:',matches[:12])
    return legacy()
