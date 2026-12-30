"""Translate validated V7 data to the original React portal contract.
No old-course values, legacy probabilities, rank scores or synthetic targets are fabricated.
"""
from urllib.parse import urlencode
from datetime import datetime
import json, math
from backend.app.core.advisor_names import canonical_advisor_name
from backend.app.modules.akademik.service import (display_status, delay_factors, audit_values, completeness_info, delay_months, is_risky_student, risk_sort_key, NEW_MODEL_SCHEMA)
from backend.app.core.database import MODEL, MANIFEST
LOW='Dalam ambang';RISK='Melebihi ambang';OVERDUE='Lewat tenggat berjalan';PENDING='Belum diprediksi'
def selected_sem(value):
    try:return max(1,min(4,int(value)))
    except (ValueError,TypeError):return 4
def legacy_status(s):
    p=s['prediction']
    st=s['status_mahasiswa']
    if st!='aktif':return 'Lulus (data simulasi)' if st=='lulus' else 'DO (data simulasi)'
    if p.get('melewati_batas_berjalan'):return OVERDUE
    if p.get('lama_studi_perkiraan_bulan') is None:return PENDING
    return RISK if p.get('melewati_ambang') else LOW
def ipk_at(s,i):
    if i==4:return s.get('ipk_sem4')
    return s.get('ipk_terakhir_tersedia') if s.get('semester_ipk_terakhir')==i else None
def student_view(s,sem=4):
    p=s['prediction'];ips=next((s.get('ips_sem'+str(i)) for i in range(4,0,-1) if s.get('ips_sem'+str(i)) is not None),None)
    selected=s.get('ips_sem'+str(sem));prev=s.get('ips_sem'+str(sem-1)) if sem>1 else None
    view=dict(nim=s['nim'],NIM=s['nim'],Nama_Mahasiswa=s['nama_mahasiswa'],Angkatan=s['angkatan'],Dosen_PA=s['pembimbing_akademik'],pa_source=s.get('pa_source'),pa_original=s.get('pa_original'),Jenis_Kelamin=s.get('jenis_kelamin'),Agama=s.get('agama'),Tempat_Lahir=s.get('tempat_lahir'),Tanggal_Lahir=s.get('tanggal_lahir'),Alamat_Domisili=s.get('alamat_domisili'),Asal_Daerah=s.get('asal_daerah'),Jalur_Masuk=s.get('jalur_masuk'),Golongan_UKT=s.get('golongan_ukt'),ipk=s.get('ipk_terakhir_tersedia'),ips=ips,sks=s.get('sks_kumulatif_sem4'),Jml_MK_Mengulang=s.get('jml_mk_mengulang'),jumlah_prestasi=s.get('jumlah_prestasi'),prestasi_tercakup=s.get('prestasi_tercakup'),status_mahasiswa=s['status_mahasiswa'],prediction=p,pred=legacy_status(s),priority=bool(p.get('perlu_tindak_lanjut_pa')),eligible_reason=p.get('alasan'),selected_ips=selected,selected_ipk=ipk_at(s,sem),selected_sks=s.get('sks_kumulatif_sem4') if sem==4 else None,delta=round(selected-prev,2) if selected is not None and prev is not None else None,ipk_sem4=s.get('ipk_sem4'),n_cuti=sum(str(s.get('status_sem'+str(i))).lower()=='cuti' for i in range(1,5)) if s.get('status_sem4') is not None else None)
    view['status_label']=display_status(s)
    view['delay_factors']=delay_factors({**s,'n_cuti':view['n_cuti']},p,MODEL,MANIFEST) if view['status_label']=='Telat Lulus' else []
    view['delay_reason']='Masa studi telah melewati 48 bulan.' if p.get('melewati_batas_berjalan') else 'Estimasi masa studi melebihi 48 bulan.' if p.get('melewati_ambang') else None
    for i in range(1,5):
        view['Status_Semester_'+str(i)]=s.get('status_sem'+str(i))
        view['IPS_Semester_'+str(i)]=s.get('ips_sem'+str(i))
        view['IPK_Semester_'+str(i)]=ipk_at(s,i)
        view['SKS_Semester_'+str(i)]=s.get('sks_sem'+str(i))
        view['SKS_Kumulatif_Semester_'+str(i)]=(sum(s['sks_sem'+str(j)] for j in range(1,i+1)) if all(s.get('sks_sem'+str(j)) for j in range(1,i+1)) else (s.get('sks_kumulatif_sem4') if i==4 else None))
    comp=completeness_info(s)
    view['Dosen_PA']=canonical_advisor_name(view.get('Dosen_PA'))
    view['completed_semesters']=comp['completed_semesters']
    view['sem_flags']=comp['sem_flags']
    view['is_complete_sem4']=comp['is_complete_sem4']
    view['completeness_label']=comp['completeness_label']
    view['delay_months']=delay_months(s)
    view['is_risky']=is_risky_student(s)
    view['mandiri_complete']=s.get('mandiri_complete')
    return view
def average(values):
    vals=[v for v in values if v is not None];return round(sum(vals)/len(vals),2) if vals else None
def chart(rows):
    return {k:[average([s.get(prefix+str(i)) for s in rows]) for i in range(1,5)] for k,prefix in [('ips','IPS_Semester_'),('ipk','IPK_Semester_'),('sks','SKS_Kumulatif_Semester_')]}
def summary(rows):
    durations=[s['prediction'].get('lama_studi_perkiraan_bulan') for s in rows if s['prediction'].get('lama_studi_perkiraan_bulan') is not None]
    ipks=[s.get('ipk') for s in rows if s.get('ipk') is not None]
    repeats=[s.get('Jml_MK_Mengulang') for s in rows if s.get('Jml_MK_Mengulang') is not None]
    total=len(rows);safe=sum(s['pred']==LOW for s in rows);late=sum(s['pred']==RISK for s in rows);overdue=sum(s['pred']==OVERDUE for s in rows)
    active=sum(s['status_mahasiswa']=='aktif' for s in rows);graduated=sum(s['status_mahasiswa']=='lulus' for s in rows);dropout=sum(s['status_mahasiswa']=='do' for s in rows)
    denom=len(durations)
    return dict(total=total,risk=late+overdue,late=late,overdue=overdue,safe=safe,pending=sum(s['pred']==PENDING for s in rows),active=active,graduated=graduated,dropout=dropout,unassigned=sum(not s['Dosen_PA'] for s in rows),predicted=len(durations),eligible=sum(s.get('is_complete_sem4',False) for s in rows),mean_months=average(durations),mean_ipk=average(ipks),mean_repeats=average(repeats),safe_pct=round(safe*100/denom,1) if denom else None,risk_pct=round((late+overdue)*100/denom,1) if denom else None,coverage=len(durations)/total if total else None)
def advisor_rank(rows):
    groups={}
    for s in rows:
        if s['Dosen_PA']:groups.setdefault(s['Dosen_PA'],[]).append(s)
    return sorted([{'name':pa,**summary(group)} for pa,group in groups.items()],key=lambda a:(-a['risk'],a['name']))
def notes_for(u,c,nim=None):
    wh=[];params=[]
    role=u['role']
    if role=='dosen':
        wh.append('n.advisor=? AND s.advisor=?');params.extend([u['ref'],u['ref']])
    elif role=='mahasiswa':
        wh.append('n.nim=? AND n.shared=1');params.append(u['ref'])
    if nim:wh.append('n.nim=?');params.append(nim)
    sql="SELECT n.*,s.data,ns.scheduled FROM notes n JOIN students s ON s.nim=n.nim LEFT JOIN note_schedule ns ON n.id=ns.id"
    if wh:sql+=' WHERE '+' AND '.join(wh)
    result=[]
    for r in c.execute(sql+' ORDER BY n.created DESC',params):
        x=dict(r);x['name']=json.loads(x.pop('data'))['nama_mahasiswa'];result.append(x)
    return result
def base_alerts(c,u,rows,reminder_fn):
    rmap=reminder_fn(c,rows);known={r['alert_key']:r['state'] for r in c.execute('SELECT alert_key,state FROM alert_tracking')};read={r['alert_key'] for r in c.execute('SELECT alert_key FROM notification_reads WHERE uid=?',(u['id'],))}
    out=[]
    for s in rows:
        if s['status_mahasiswa']!='aktif':continue
        p=s['prediction'];r=rmap[s['nim']]
        candidates=[]
        if p.get('perlu_tindak_lanjut_pa'):
            candidates.append(('studi-'+str(p.get('lama_studi_perkiraan_bulan') or 'tenggat'),p.get('alasan_tindak_lanjut_pa') or 'Perlu tindak lanjut studi',p.get('lama_studi_perkiraan_bulan')))
        if not s['pembimbing_akademik']:candidates.append(('pa-kosong','PA belum terdata; ajukan PA',None))
        if r['overdue']:candidates.append(('bimbingan-'+str(r['deadline']),'Pengingat bimbingan 4 bulan: '+str(r['deadline']),None))
        elif not r.get('completed') and not r.get('has_upcoming') and s['pembimbing_akademik']:candidates.append(('bimbingan-awal','Jadwalkan bimbingan pertama',None))
        for key,reason,duration in candidates:
            aid=s['nim']+'-'+key
            out.append(dict(id=aid,nim=s['nim'],name=s['nama_mahasiswa'],advisor=s['pembimbing_akademik'],status=known.get(aid,'Belum ditindaklanjuti'),reason=reason,duration=duration,unread=aid not in read,kind='akademik'))
    notices=[]
    role=u['role'];by={s['nim']:s for s in rows}
    if role in ('mahasiswa','dosen'):
        for m in c.execute("SELECT * FROM mentoring WHERE "+("nim=?" if role=='mahasiswa' else "advisor=? AND state='Menunggu PA'"),(u['ref'],)):
            if m['nim'] not in by or m['state']=='Selesai':continue
            st={'Menunggu PA':'Telah Diajukan','Disetujui':'Dikonfirmasi'}.get(m['state'],m['state'])
            aid='jadwal-'+m['id']+'-'+m['state'];stu=by[m['nim']]
            notices.append(dict(id=aid,nim=m['nim'],name=stu['nama_mahasiswa'],advisor=m['advisor'],status=st,reason='Jadwal bimbingan · '+m['start_at'][:16].replace('T',' ')+' WITA',duration=None,unread=aid not in read,kind='jadwal',target='/bimbingan'))
    return notices+out
def alerts_for(c,u,rows,reminder_fn):
    from .alerts import alerts
    return alerts(c,u,rows,base_alerts(c,u,rows,reminder_fn))
def strip_records(items,admin=False,kind=''):
    clean=[]
    for row in items or []:
        r=dict(row);r.pop('data',None)
        if admin and kind=='appointments':
            r.pop('topic',None);r.pop('response',None)
        clean.append(r)
    return clean
def make_payload(ctx,c,scope,reminder_fn,confirmations,appointments,achievements,pa_request_rows,filtered,req):
    # Only explicit page metadata and already role-scoped objects.
    keys=('csrf','flash','snapshot','model_version','role_label','nav','u','page','title','query','display_name','avatar_url','has_photo','session_idle_seconds','selected','error','kajur_login','generated','profile','current','available','catalog','candidates','candidate_count','request_total','pending_count','pg','pages','audit_rows','total_filtered','accounts','reminder','pa_pending','next_url','invite','invite_invalid','invite_closed','invite_preview','invite_notice','maba_result','maba_prestasi_result','onboarding','onboarding_required')
    d={k:ctx[k] for k in keys if k in ctx};u=ctx.get('u')
    if 'audit_rows' in d:d['audit_rows']=[{**a,'before_display':audit_values(a.get('before_value')),'after_display':audit_values(a.get('after_value'))} for a in d['audit_rows']]
    from backend.app.core.config import DEMO, MODEL6
    d.update(demo=DEMO,model_ready=bool(MODEL6 or MODEL.is_file()))
    if not u:d['page']='maba-form' if d.get('page')=='maba-form' else 'login';return d
    d['u']={k:u[k] for k in ('id','role','login','ref')};p=d['page'];sem=selected_sem(req.query_params.get('sem','4'));d['sem']=sem
    # Do not copy hidden model input or private notes to admin responses.
    raw=scope(c,u);all_views=[student_view(s,sem) for s in raw];by_nim={s['NIM']:s for s in all_views};d['stats']=summary(all_views)
    d['years']=sorted({s['Angkatan'] for s in all_views},reverse=True)
    catalog=[r['name'] for r in c.execute('SELECT name FROM advisor_catalog ORDER BY name')]
    if u['role'] in ('admin','kajur'):
        d['advisors']=catalog if p in ('pengguna','dosen') else [['missing','Belum ditetapkan']]+[[pa,pa] for pa in catalog]
        if p in ('mahasiswa','detail','pa'):d['catalog']=catalog
    selected=filtered(req,raw);views=[student_view(s,sem) for s in selected]
    if p in ('dashboard','mahasiswa','monitoring','prediksi','ringkasan-prediksi','mahasiswa-berisiko','laporan'):
        try:pg=max(1,int(req.query_params.get('p',1)))
        except ValueError:pg=1
        pages=max(1,math.ceil(len(views)/18));pg=min(pg,pages)
        d.update(table_rows=views[(pg-1)*18:pg*18],pg=pg,pages=pages,total_filtered=len(views),chart=chart(views))
    if u['role']=='dosen' and p=='mahasiswa' and not req.query_params.get('sort'):
        views.sort(key=risk_sort_key)
        d['table_rows']=views[(pg-1)*18:pg*18]
    if p=='mahasiswa-berisiko':
        risky_raw=[s for s in selected if is_risky_student(s)]
        if req.query_params.get('sort') not in ('low','high'):risky_raw.sort(key=risk_sort_key)
        d['mean_delay']=average([delay_months(x) for x in risky_raw])
        risky_views=[student_view(s,sem) for s in risky_raw]
        try:pg=max(1,int(req.query_params.get('p',1)))
        except ValueError:pg=1
        pages=max(1,math.ceil(len(risky_views)/18));pg=min(pg,pages)
        d.update(
            table_rows=risky_views[(pg-1)*18:pg*18],
            pg=pg,pages=pages,total_filtered=len(risky_views),
            unpredicted_count=sum(s['pred']==PENDING for s in all_views),
            risky_total=sum(is_risky_student(s) for s in raw),
        )
    if p=='prediksi':
        d['new_model_schema']=NEW_MODEL_SCHEMA
        d['prediction_candidates']=[
            {
                k:x.get(k)
                for k in (
                    'NIM','Nama_Mahasiswa','Angkatan','Dosen_PA',
                    'IPS_Semester_1','IPS_Semester_2','IPS_Semester_3','IPS_Semester_4',
                    'SKS_Semester_1','SKS_Semester_2','SKS_Semester_3','SKS_Semester_4',
                    'ipk_sem4','sks','Jml_MK_Mengulang','n_cuti','jumlah_prestasi',
                    'is_complete_sem4','completeness_label','status_label'
                )
            } | {
                'factors':x['prediction'].get('factors',[]),
                'lama_studi_bulan':x['prediction'].get('lama_studi_perkiraan_bulan'),
                'lama_studi_teks':x['prediction'].get('lama_studi_perkiraan_teks'),
                'perkiraan_lulus':x['prediction'].get('perkiraan_bulan_lulus'),
                'melewati_ambang':x['prediction'].get('melewati_ambang'),
            }
            for x in all_views if x['status_mahasiswa']=='aktif'
        ]
    if p=='ringkasan-prediksi':
        d['new_model_schema']=NEW_MODEL_SCHEMA
        d['risky_total']=sum(is_risky_student(s) for s in selected)
    if p in ('detail','profil') and (p=='detail' or raw):
        nim_d=ctx['s']['nim'] if p=='detail' else raw[0]['nim']
        if p=='detail':d['s']=student_view(ctx['s'],sem);d['chart']=chart([d['s']])
        from backend.app.modules.minat_prestasi.ui_context import active_student_map, ensure_topic_tables
        ensure_topic_tables(c)
        act_map=active_student_map(c)
        is_act=nim_d in act_map
        m3=c.execute("SELECT keyword_minat,prestasi_sma,kategori_utama,skor_kecocokan,top_keywords_json,sumber_input FROM topic3_minat WHERE nim=?",(nim_d,)).fetchone() if is_act else None
        p3=[dict(r) for r in c.execute("SELECT p.id,p.jenjang_prestasi,p.jenis_prestasi,p.tingkat,p.nama_kegiatan,p.waktu_kegiatan,p.prestasi_diraih,p.status_verifikasi,ir.semester FROM topic3_prestasi p LEFT JOIN integrated_reports ir ON ir.id=p.id WHERE p.nim=? AND p.jenjang_prestasi='Saat Kuliah' ORDER BY p.id DESC",(nim_d,))] if is_act else []
        p3_pra=[dict(r) for r in c.execute("SELECT p.id,p.jenjang_prestasi,p.jenis_prestasi,p.tingkat,p.nama_kegiatan,p.waktu_kegiatan,p.prestasi_diraih,p.status_verifikasi,ir.semester FROM topic3_prestasi p LEFT JOIN integrated_reports ir ON ir.id=p.id WHERE p.nim=? AND p.jenjang_prestasi!='Saat Kuliah' ORDER BY p.id DESC",(nim_d,))] if is_act else []
        from backend.app.modules.tugas_akhir.service import store
        ta_st=store();ta_mon=[r for r in ta_st.scoped_monitor('admin','') if r['nim']==nim_d];ta_sub=ta_st.list_pengajuan('mahasiswa',nim_d)
        d['detail_360']={
            'minat':({**dict(m3),'top_keywords':json.loads(m3['top_keywords_json'] or '[]')} if m3 else None),
            'prestasi_berkas':p3,
            'prestasi_pra_berkas':p3_pra,
            'ta_monitor':ta_mon[0] if ta_mon else None,
            'ta_pengajuan':ta_sub[0] if ta_sub else None,
        }
    if u['role']=='mahasiswa' and raw:
        d['s']=all_views[0];d['chart']=chart(all_views);d['reminder']=reminder_fn(c,raw)[raw[0]['nim']]
    if p in ('detail','profil','prediksi') and d.get('s'):
        target_cohort=d['s']['Angkatan']
        cohort_rows=[json.loads(r['data']) for r in c.execute('SELECT data FROM students WHERE cohort=?',(target_cohort,))]
        c_ipks=[x.get('ipk_terakhir_tersedia') for x in cohort_rows if x.get('ipk_terakhir_tersedia') is not None]
        c_sks=[x.get('sks_kumulatif_sem4') for x in cohort_rows if x.get('sks_kumulatif_sem4') is not None]
        d['cohort_benchmark']={'angkatan':target_cohort,'count':len(cohort_rows),'mean_ipk':average(c_ipks),'mean_sks':average(c_sks)}
    if p in ('prediksi','ringkasan-prediksi','laporan') and u['role']!='mahasiswa':
        factor_counts={}
        for s in all_views:
            if s.get('status_label')!='Telat Lulus':continue
            if (s.get('prediction') or {}).get('melewati_batas_berjalan'):
                factor_counts['Masa studi berjalan > 48 bulan']=factor_counts.get('Masa studi berjalan > 48 bulan',0)+1
            for f in s.get('delay_factors') or []:
                factor_counts[f['label']]=factor_counts.get(f['label'],0)+1
        d['risk_breakdown']=sorted([{'label':k,'count':v} for k,v in factor_counts.items()],key=lambda x:-x['count'])
    if u['role'] in ('admin','kajur','dosen') and p in ('dashboard','prediksi','ringkasan-prediksi','mahasiswa-berisiko','dosen','bimbingan','laporan'):
        ranks=advisor_rank(all_views);q=req.query_params.get('advisor_q','').casefold()
        d['ranking']=[r for r in ranks if q in r['name'].casefold()]
        d['overall']=summary(all_views);d['cohort_summary']=[{'year':y,**summary([s for s in all_views if s['Angkatan']==y])} for y in sorted({s['Angkatan'] for s in all_views},reverse=True)]
        if u['role'] in ('admin','kajur') and p in ('dosen','bimbingan','laporan'):
            d['directory']=[]
            all_alerts=base_alerts(c,u,raw,reminder_fn)
            accounts={r['ref'] for r in c.execute("SELECT ref FROM users WHERE role='dosen'")}
            note_counts={r['advisor']:r['n'] for r in c.execute('SELECT advisor,COUNT(*) AS n FROM notes GROUP BY advisor')}
            for pa in catalog:
                if q not in pa.casefold():continue
                g=[s for s in all_views if s['Dosen_PA']==pa];a=[a for a in all_alerts if a['advisor']==pa and a.get('kind')=='akademik']
                d['directory'].append({'name':pa,**summary(g),'open':sum(a1['status']!='Sudah ditindaklanjuti' for a1 in a),'done':sum(a1['status']=='Sudah ditindaklanjuti' for a1 in a),'notes':note_counts.get(pa,0),'accounts':int(pa in accounts)})
    alerts=alerts_for(c,u,raw,reminder_fn)
    d['unread']=sum(a['unread'] and a.get('urgent',True) for a in alerts)
    d['urgent_total']=sum(a.get('urgent',True) for a in alerts)
    d['info_total']=sum(not a.get('urgent',True) for a in alerts)
    d['urgent_unread']=sum(a['unread'] and a.get('urgent',True) for a in alerts)
    from .alerts import cards
    if p in ('dashboard','profil','detail','peringatan','notifikasi'):d['topic_cards']=cards(u,alerts,c,raw)
    if p=='dashboard':
        from backend.app.modules.minat_prestasi.ui_context import ensure_topic_tables
        ensure_topic_tables(c)
        from backend.app.modules.tugas_akhir.service import store
        ta_store=store()
        if u['role']=='mahasiswa':
            has_minat=bool(c.execute("SELECT 1 FROM topic3_minat WHERE nim=? AND trim(keyword_minat)<>''",(u['ref'],)).fetchone())
            edom_todo=c.execute("SELECT COUNT(*) FROM edom_assignments a JOIN edom_periods p ON p.code=a.code WHERE a.nim=? AND p.is_open=1 AND a.submitted=0",(u['ref'],)).fetchone()[0]
            ta_rows=ta_store.scoped_monitor('mahasiswa',u['ref'])
            ta_subs=ta_store.list_pengajuan('mahasiswa',u['ref'])
            d['action_summary']={'minat_filled':has_minat,'edom_pending':edom_todo,'ta_stage':ta_rows[0]['tahap'] if ta_rows else None,'ta_submitted':bool(ta_subs)}
        else:
            from backend.app.modules.minat_prestasi.ui_context import active_student_map
            act_map=active_student_map(c)
            if u['role'] in ('admin','kajur'):
                t3_pending=sum(1 for r in c.execute("SELECT nim FROM topic3_prestasi WHERE jenjang_prestasi='Saat Kuliah' AND status_verifikasi LIKE 'Menunggu%'") if r['nim'] in act_map)
                t2_pending=sum(1 for r in c.execute("SELECT nim FROM achievements WHERE state='Menunggu verifikasi'") if r['nim'] in act_map)
            else:
                t3_pending=sum(1 for r in c.execute("SELECT p.nim FROM topic3_prestasi p JOIN students s ON s.nim=p.nim WHERE s.advisor=? AND p.jenjang_prestasi='Saat Kuliah' AND p.status_verifikasi LIKE 'Menunggu%'",(u['ref'],)) if r['nim'] in act_map)
                t2_pending=sum(1 for r in c.execute("SELECT a.nim FROM achievements a JOIN students s ON s.nim=a.nim WHERE s.advisor=? AND a.state='Menunggu verifikasi'",(u['ref'],)) if r['nim'] in act_map)
            ta_pending=sum(1 for x in ta_store.list_pengajuan('admin' if u['role'] in ('admin','kajur') else u['role'],u['ref']) if str(x.get('status','')).lower() in ('menunggu','otomatis','diajukan'))
            edom_open=c.execute("SELECT COUNT(*) FROM edom_periods WHERE is_open=1").fetchone()[0]
            d['action_summary']={'prestasi_t3_pending':t3_pending,'prestasi_t2_pending':t2_pending,'ta_pending':ta_pending,'edom_open':edom_open}
    if p in ('dashboard','peringatan','notifikasi'):
        q=req.query_params.get('q','').casefold();state=req.query_params.get('state','');topic=req.query_params.get('topic','');cohort=req.query_params.get('cohort','');priority=req.query_params.get('priority','');typ=req.query_params.get('type','');scope_kind=req.query_params.get('scope','');only_unread=req.query_params.get('unread','')=='1'
        d['alert_types']=sorted({a['type'] for a in alerts})
        a=[a for a in alerts if (not q or q in (a['nim']+' '+a['name']).casefold()) and (not state or a['status']==state) and (not topic or str(a['topic'])==topic) and (not cohort or str(a.get('cohort'))==cohort) and (not priority or a['priority']==priority) and (not typ or a['type']==typ) and (not scope_kind or (scope_kind=='info' and not a.get('urgent',True)) or (scope_kind=='action' and a.get('urgent',True))) and (not only_unread or a['unread'])]
        try:pg=max(1,int(req.query_params.get('p',1)))
        except ValueError:pg=1
        pages=max(1,math.ceil(len(a)/18));pg=min(pg,pages);d['alerts']=a[:5] if p=='dashboard' else a[(pg-1)*18:pg*18];d['alert_pages']=1 if p=='dashboard' else pages;d['ap']=pg
    if p in ('dashboard','bimbingan','konfirmasi','notifikasi') or p=='detail':
        ap=appointments(c,u);confirm=confirmations(c,u)
        if p=='detail':ap=[a for a in ap if a['nim']==ctx['s']['nim']];confirm=[f for f in confirm if f['nim']==ctx['s']['nim']]
        d['appointments']=strip_records(ap,False,'appointments');d['confirm']=strip_records(confirm)
    if p in ('dashboard','bimbingan','notifikasi','detail','profil','monitoring'):
        d['history']=notes_for(u,c,ctx['s']['nim'] if p=='detail' else None)
    if p=='bimbingan' and u['role']=='dosen':d['allrows']=[{'NIM':s['NIM'],'Nama_Mahasiswa':s['Nama_Mahasiswa']} for s in all_views]
    if p=='profil' and u['role']=='mahasiswa':d['profile_achievements']=[{k:a.get(k) for k in ('id','kind','category','level','title','detail_title','detail_state','illustrative_title','result','semester','period','state')} for a in ctx.get('profile_achievements',[])]
    if p=='prestasi':
        d['achievements']=strip_records(ctx.get('achievements',[]))
        from backend.app.modules.minat_prestasi.ui_context import active_student_map, ensure_topic_tables
        ensure_topic_tables(c)
        act_map=active_student_map(c)
        if u['role']=='mahasiswa':
            from backend.app.modules.minat_prestasi.ui_context import build_topic3_student_context
            d['topic3']=build_topic3_student_context(c,u['ref'])
            d['topic3_prestasi_items']=[dict(r) for r in c.execute("SELECT p.id,p.nim,p.nama_mahasiswa,p.jenjang_prestasi,p.jenis_prestasi,p.tingkat,p.nama_kegiatan,p.waktu_kegiatan,p.prestasi_diraih,p.status_verifikasi,p.catatan_verifikasi,ir.semester FROM topic3_prestasi p LEFT JOIN integrated_reports ir ON ir.id=p.id WHERE p.nim=? AND p.jenjang_prestasi='Saat Kuliah' ORDER BY p.id DESC",(u['ref'],)) if r['nim'] in act_map]
        elif u['role']=='dosen':
            d['topic3_prestasi_items']=[dict(r) for r in c.execute("SELECT p.id,p.nim,p.nama_mahasiswa,p.jenjang_prestasi,p.jenis_prestasi,p.tingkat,p.nama_kegiatan,p.waktu_kegiatan,p.prestasi_diraih,p.status_verifikasi,p.catatan_verifikasi,ir.semester FROM topic3_prestasi p JOIN students s ON s.nim=p.nim LEFT JOIN integrated_reports ir ON ir.id=p.id WHERE s.advisor=? AND p.jenjang_prestasi='Saat Kuliah' ORDER BY p.id DESC",(u['ref'],)) if r['nim'] in act_map]
        else:
            d['topic3_prestasi_pending']=sum(1 for r in c.execute("SELECT nim FROM topic3_prestasi WHERE jenjang_prestasi='Saat Kuliah' AND status_verifikasi LIKE 'Menunggu%'") if r['nim'] in act_map)
    if p=='pa':d['pa_requests']=strip_records(ctx.get('pa_requests',[]))
    if p=='pengguna' and ctx.get('accounts'):
        from backend.app.shared.phone_utils import student_phone_map
        primary_phones,_=student_phone_map(c)
        d['accounts']=[
            {
                **a,
                'name':by_nim[a['ref']]['Nama_Mahasiswa'] if a['ref'] in by_nim else a['ref'],
                'angkatan':by_nim[a['ref']]['Angkatan'] if a['ref'] in by_nim else None,
                'advisor':by_nim[a['ref']]['Dosen_PA'] if a['ref'] in by_nim else None,
                'phone':primary_phones.get(str(a['ref']).strip().upper(),'') if a['role']=='mahasiswa' else '',
            }
            for a in ctx['accounts']
        ]
    if p=='ringkasan-prediksi':
        import collections
        active=[x for x in views if x['status_mahasiswa']=='aktif']
        d['overall']=summary(active)
        d['cohort_summary']=[dict(year=y,**summary([x for x in active if x['Angkatan']==y])) for y in sorted({x['Angkatan'] for x in active},reverse=True)]
        d['updated_at']=c.execute("SELECT MAX(created) FROM audit_log WHERE action IN ('Hitung ulang prediksi','Prediksi berdasarkan NIM','Prediksi massal unggah NIM','Simpan data akademik mandiri','Perbarui data akademik')").fetchone()[0]
        d['durations']=sorted(collections.Counter(x['prediction']['lama_studi_perkiraan_bulan'] for x in active if x['prediction'].get('lama_studi_perkiraan_bulan')).items())
    return d
