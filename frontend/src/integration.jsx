import React from 'react';
import {EdomDashboard,validT5Tab} from './topic5.jsx';
export function IntegratedEdom({app,d,ui}){
 const [edom,setEdom]=React.useState(null),[error,setError]=React.useState(''),[tab,setTab]=React.useState(()=>validT5Tab(d.query?.tab));
 React.useEffect(()=>{if(d.query?.tab)setTab(validT5Tab(d.query.tab))},[d.query?.tab]);
 const load=async(sem)=>{setError('');try{const r=await fetch('/api/edom/data?semester='+encodeURIComponent(sem||'2025.2'));if(!r.ok)throw Error('Data EDOM tidak tersedia');setEdom(await r.json())}catch(e){setError(e.message)}};
 React.useEffect(()=>{load(d.query?.semester)},[]);
 return error?<ui.Card title="Evaluasi Dosen (EDOM)"><p role="alert">{error}</p><button className="btn primary" onClick={()=>load()}>Coba lagi</button></ui.Card>:edom?<><div className="v6-tabs v8-subtabs"><a className="btn soft" href="/edom-kelola">Kelola Pengisian Kuesioner</a><a className="btn primary" href="/edom">Rekap Mutu EDOM</a></div><div className="v71-guide-strip" style={{marginBottom:12}}><span><b>Rekap Mutu Evaluasi Dosen:</b> Pilih salah satu dari 8 tab evaluasi lengkap di bawah ini untuk memeriksa skor dosen, kelas, perkuliahan, aspek Q1–Q15, dan tema masukan mahasiswa.</span></div>{(edom.portal_aggregates?.length>0||edom.portal_periods?.length>0)&&<ui.Card title="Hasil Pengisian Kuesioner Portal Terkini" sub="Ringkasan periode EDOM yang diisi langsung melalui portal (periode tertutup dengan minimal 5 responden).">{edom.portal_aggregates?.length?<ui.Table head={['Periode','Mata Kuliah','Dosen','Responden','Rata-rata','Tanpa Seragam','Predikat','Tema Saran']} rows={edom.portal_aggregates.map(r=>[r.code,r.course,<b>{r.lecturer}</b>,r.n+' mhs',<b>{r.mean}/5</b>,r.mean_non_uniform!=null?r.mean_non_uniform+'/5':'—',<span className="pill success">{r.predikat||'—'}</span>,Object.entries(r.themes||{}).map(([k,v])=>`${k} (${v})`).join(', ')||'—'])}/>:<p className="muted">Belum ada periode portal tertutup yang mencapai minimal 5 responden ({(edom.portal_periods||[]).filter(p=>p.is_open).length} periode sedang terbuka).</p>}</ui.Card>}<EdomDashboard edom={edom} csrf={d.csrf} v6Ready={true} activeTab={tab} onTabChange={t=>{setTab(t);const u=new URL(location.href);u.pathname='/edom';u.searchParams.set('tab',t);history.replaceState(null,'',u.pathname+u.search)}} onSemesterChange={load} onEdomUpdate={setEdom}/></>:<ui.Card title="Memuat rekap EDOM…"/>;
}
export function IntegratedPages({app,d,ui}){
 const {Card,Form,Table,Select,Stat}=ui,p=d.page;
 const [mbQ,setMbQ]=React.useState('');
 const [mbYear,setMbYear]=React.useState('');
 const [paQ,setPaQ]=React.useState('');
 const groups=()=> <Card title="Hasil Pengisian Kuesioner Portal"><p>Hasil tersedia setelah periode ditutup dan minimal lima responden pada mata kuliah yang sama.</p>{!d.edom_aggregates?.length?<p>Belum ada kelompok evaluasi yang memenuhi minimal 5 responden.</p>:d.edom_aggregates.map((r,i)=><details key={i} className="integrated-detail"><summary>{r.course} · {r.lecturer} · {r.code} — <b>{r.mean}/5</b> ({r.predikat||'—'}) · {r.n} responden{r.mean_non_uniform!=null?` · Tanpa seragam: ${r.mean_non_uniform}/5`:''}</summary>{!!r.dimensions?.length&&<><b>Ringkasan 5 Dimensi Pembelajaran</b><Table head={['Dimensi','Butir','Rata-rata','Predikat']} rows={r.dimensions.map(dm=>[dm.dimensi,dm.butir,dm.rata_rata,dm.predikat])}/></>}<b>Rincian 15 Butir (Q1–Q15)</b><Table head={['No','Aspek','Rata-rata']} rows={d.questions.map((q,j)=>['Q'+(j+1),q,r.aspects[j]])}/>{!!Object.keys(r.themes||{}).length&&<><b>Tema Saran Mahasiswa</b><Table head={["Tema","Jumlah"]} rows={Object.entries(r.themes)}/></>}{!!r.comments?.length&&<><b>Saran Mahasiswa (Anonim)</b><ul>{r.comments.map((cm,k)=><li key={k}>{cm}</li>)}</ul></>}</details>)}</Card>;
 if(p==='edom-isi'){
  const list=d.edom_assignments||[];
  const done=list.filter(a=>a.submitted).length;
  const pct=list.length?Math.round((done/list.length)*100):0;
  const labels=['Sangat kurang','Kurang','Cukup','Baik','Sangat baik'];
  return <>
   <Card title="Evaluasi Dosen oleh Mahasiswa (EDOM)" sub="Isi secara objektif dan mandiri. Seluruh jawaban bersifat anonim dan tidak ditautkan dengan identitas NIM Anda.">
    {list.length>0&&<div style={{display:'grid',gap:8}}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}><b>Progres pengisian Anda: {done} dari {list.length} mata kuliah selesai</b><span className={'pill '+(done===list.length?'success':'pending')}>{pct}%</span></div>
     <div className="progress" style={{margin:0}}><i style={{width:pct+'%'}}/></div>
    </div>}
   </Card>
   <div className="integrated-grid">{list.map(a=><Card key={a.id} title={a.course} sub={a.label+' · '+a.lecturer}>{a.submitted?<p><span className="pill success">Telah diisi</span></p>:!a.is_open?<p><span className="pill pending">Periode ditutup</span></p>:<details open={list.length<=2}><summary className="btn primary">Isi evaluasi</summary><Form app={app} d={d} action="/edom/submit" cls="form-stack"><input type="hidden" name="assignment" value={a.id}/>{d.questions.map((q,i)=><div key={i} className="v71-edom-q"><b>{i+1}. {q}</b><div className="v71-scale-row">{[1,2,3,4,5].map(n=><label key={n} className="v71-scale-opt" title={labels[n-1]}><input type="radio" name={'q'+i} value={n} required/><span><b>{n}</b><small>{labels[n-1]}</small></span></label>)}</div></div>)}<label>Saran (opsional; jangan tulis identitas pribadi)<textarea name="comment" maxLength={1500} placeholder="Tuliskan masukan yang membangun untuk perkuliahan..."/></label><button className="btn primary">Kirim evaluasi</button></Form></details>}</Card>)}</div>
   {!list.length&&<Card title="Belum ada evaluasi yang ditugaskan"/>}
  </>;
 }
 if(p==='edom-saya'){
  const own=d.edom_own||[];
  const perkOwn=d.edom_perkuliahan_own||[];
  const mkRows=own.flatMap(r=>r.daftar_mk||[]);
  const kelasPerk=perkOwn.flatMap(r=>r.daftar_kelas||[]);
  return <>
   <Card title="Hasil EDOM saya" sub="Hanya menampilkan hasil milik dosen yang sedang login; kelompok dengan kurang dari 5 responden disembunyikan demi privasi.">
    <Form app={app} d={d} action="/edom-saya" method="get"><Select name="semester" options={(d.edom_semesters||[]).map(x=>[x.code,x.label])} value={d.query?.semester||'2025.2'} autoSubmit/><button className="btn primary">Tampilkan</button></Form>
    {own.length?<>
     <div className="stats" style={{marginTop:14}}>{own.map((r,i)=><React.Fragment key={i}><Stat name="Responden" v={`${r.n_mahasiswa} mhs (${r.n_isian} isian)`} icon="users"/><Stat name="Mata Kuliah" v={`${r.jumlah_mk} MK`} icon="book"/><Stat name="Rata-rata Skor" v={`${r.rata_rata} / 5`} icon="chart" color="green"/><Stat name="Tanpa Isian Seragam" v={r.rata_rata_tanpa_seragam??'—'} icon="check"/><Stat name="Predikat" v={r.predikat} icon="cap"/></React.Fragment>)}</div>
     {mkRows.length>0&&<>
      <h4 style={{marginTop:16,marginBottom:8}}>Rincian Evaluasi per Mata Kuliah yang Diampu</h4>
      <Table head={['Mata Kuliah','Isian','Mahasiswa','Rata-rata','Tanpa Seragam','Nilai 1–3','Aspek Terendah','Status Data','Predikat']} rows={mkRows.map(mk=>[<b>{mk.mata_kuliah}</b>,mk.n_isian,mk.n_mahasiswa,<b>{mk.rata_rata}</b>,mk.rata_rata_tanpa_seragam??'—',(mk.persen_nilai_1_3??0)+'%',mk.aspek_terendah||'—',mk.status_data,<span className="pill success">{mk.predikat}</span>])}/>
     </>}
    </>:<p className="muted" style={{marginTop:10}}>Belum ada hasil historis yang memenuhi ambang minimal 5 responden pada semester ini.</p>}
   </Card>
   {perkOwn.length>0&&<Card title="Progres Pertemuan & Ujian Kelas yang Diampu" sub={`Periode ${d.edom_perkuliahan_semester||d.query?.semester||'2026.1'} — Rekapitulasi tatap muka offline/online serta status UTS/UAS untuk kelas Anda.`}>
    <div className="stats">{perkOwn.map((r,i)=><React.Fragment key={i}><Stat name="Total Pertemuan" v={r.total_pertemuan} icon="clock"/><Stat name="Offline / Online" v={`${r.total_offline} / ${r.total_online}`} icon="users" color="green"/><Stat name="Sudah UTS" v={`${r.kelas_sudah_uts} / ${r.jumlah_kelas} kelas`} icon="check"/><Stat name="Sudah UAS" v={`${r.kelas_sudah_uas} / ${r.jumlah_kelas} kelas`} icon="file"/></React.Fragment>)}</div>
    {kelasPerk.length>0&&<Table head={['Mata Kuliah','Kelas','Offline','Online','Total Pertemuan','UTS','UAS','Metode Ujian']} rows={kelasPerk.map(k=>[<b>{k.nama_mk}</b>,k.kelas,k.offline,k.online,<b>{k.total_pertemuan}</b>,k.sudah_uts?<span className="pill success">Sudah</span>:<span className="pill pending">Belum</span>,k.sudah_uas?<span className="pill success">Sudah</span>:<span className="pill pending">Belum</span>,k.metode_ujian||'Belum Diisi'])}/>}
   </Card>}
   {groups()}
  </>;
 }
 if(p==='edom-kelola'){
  const periods=d.edom_periods||[];
  const assignablePeriods=periods.filter(r=>r.is_open||!r.submitted);
  return <>
   <div className="v6-tabs v8-subtabs"><a className="btn primary" href="/edom-kelola">Kelola Pengisian Kuesioner</a><a className="btn soft" href="/edom">Rekap Mutu EDOM</a></div>
   <div className="v71-guide-strip"><span><b>Alur Pengisian EDOM:</b> 1. Buat periode → 2. Tambah penugasan mahasiswa (satuan atau per angkatan, bisa sebelum maupun saat periode terbuka) → 3. Klik <b>Buka</b> agar mahasiswa mengisi → 4. Klik <b>Tutup</b> jika pengisian sudah selesai untuk mempublikasikan hasil (minimal 5 responden).</span></div>
   <Card title="Periode EDOM"><Table head={['Periode','Kategori','Status','Terisi','Tindakan']} rows={periods.map(r=>[r.label,r.demo?'Periode Uji':'Reguler',<span className={'pill '+(r.is_open?'success':'pending')}>{r.is_open?'Terbuka':'Ditutup'}</span>,r.submitted+' / '+r.total,<Form key={r.code} app={app} d={d} action="/edom/toggle" confirm={r.is_open?'Tutup periode EDOM ini? Periode yang sudah memiliki pengisian tidak dapat dibuka kembali demi menjaga kerahasiaan hasil.':undefined}><input type="hidden" name="code" value={r.code}/><button className="btn soft">{r.is_open?'Tutup':'Buka'}</button></Form>])}/></Card>
   <div className="two-col">
    <Card title="Buat periode"><Form app={app} d={d} action="/edom/period" cls="form-stack"><label>Kode semester<input name="code" placeholder="2026.1" required/></label><label>Nama periode<input name="label" placeholder="EDOM Semester Ganjil 2026/2027" required/></label><button className="btn primary">Buat periode</button></Form></Card>
    <Card title="Tambah penugasan per angkatan (Massal)" sub={assignablePeriods.length?'Tugaskan ke seluruh mahasiswa aktif pada satu angkatan sekaligus.':'Buat periode baru terlebih dahulu sebelum menambah penugasan.'}>
     <Form app={app} d={d} action="/edom/assign-cohort" cls="form-stack"><label>Periode<Select name="code" options={assignablePeriods.map(r=>[r.code,r.label+(r.is_open?' (Terbuka)':'')])}/></label><label>Angkatan<Select name="cohort" options={d.edom_cohorts||[2024,2025,2023,2022]}/></label><label>Mata kuliah<input name="course" placeholder="Contoh: Data Science" required/></label><label>Dosen<Select name="lecturer" options={d.edom_lecturers||[]}/></label><button className="btn primary" disabled={!assignablePeriods.length}>Tugaskan Angkatan</button></Form>
    </Card>
   </div>
   <Card title="Tambah penugasan satuan (Per NIM)" sub={assignablePeriods.length?undefined:'Buat periode baru terlebih dahulu sebelum menambah penugasan.'}>
    <Form app={app} d={d} action="/edom/assign" cls="filterbar"><Select name="code" options={assignablePeriods.map(r=>[r.code,r.label+(r.is_open?' (Terbuka)':'')])}/><input name="nim" placeholder="NIM (mis. E1E124001)" required/><input name="course" placeholder="Nama mata kuliah" required/><Select name="lecturer" options={d.edom_lecturers||[]}/><button className="btn primary" disabled={!assignablePeriods.length}>Tambah</button></Form>
   </Card>
   {groups()}
  </>;
 }
 if(p==='minat-bimbingan'){
  const all=d.interest_rows||[];
  const filled=all.filter(r=>Boolean(r.keyword_minat)).length;
  const qLower=mbQ.trim().toLowerCase();
  const shown=all.filter(r=>(!mbYear||String(r.cohort)===mbYear)&&(!qLower||`${r.nim} ${r.name} ${r.keyword_minat||''} ${r.kategori_utama||''}`.toLowerCase().includes(qLower)));
  return <>
   <div className="stats">
    <Stat name="Total Bimbingan" v={all.length} icon="users"/>
    <Stat name="Sudah Mengisi Minat" v={filled} icon="target" color="green"/>
    <Stat name="Belum Mengisi" v={all.length-filled} icon="clock" color="gold"/>
   </div>
   <Card title="Minat Mahasiswa Bimbingan" sub="Pantau arah minat dan rekomendasi lomba/UKM mahasiswa bimbingan Anda.">
    <div className="filterbar v71-filters" style={{marginBottom:12}}>
     <label className="v71-search-field"><span>Cari nama, NIM, atau minat</span><input value={mbQ} onChange={e=>setMbQ(e.target.value)} placeholder="Cari nama, NIM, atau kata kunci..."/></label>
     <select value={mbYear} onChange={e=>setMbYear(e.target.value)} aria-label="Filter angkatan"><option value="">Semua angkatan</option>{(d.interest_years||[]).map(y=><option key={y} value={y}>{y}</option>)}</select>
     {(mbQ||mbYear)&&<button type="button" className="btn soft" onClick={()=>{setMbQ('');setMbYear('')}}>Reset</button>}
    </div>
    <Table head={['Mahasiswa','Angkatan','Minat & Kata Kunci','Rekomendasi Teratas','Skor','Aksi']} rows={shown.map(r=>[
     <div className="person"><span className="avatar">{String(r.name||'?')[0]}</span><div><b>{r.name}</b><small>{r.nim}</small></div></div>,
     r.cohort,
     <div style={{maxWidth:280}}><span>{r.keyword_minat||'—'}</span>{r.top_keywords?.length>0&&<div className="v71-chip-list">{r.top_keywords.slice(0,4).map(k=><span key={k} className="v71-chip">#{k}</span>)}</div>}</div>,
     r.recommendations?.length?<><span className="pill success" style={{fontSize:11}}>{r.recommendations[0].kind}</span><small>{r.recommendations[0].name}</small></>:(r.kategori_utama||'—'),
     r.skor_kecocokan!=null?<b>{r.skor_kecocokan}%</b>:'—',
     <a className="btn soft small" href={'/detail/'+r.nim}>Profil →</a>
    ])}/>
   </Card>
  </>;
 }
 if(p==='optimasi-pa'){
  const allStudents=d.pa_students||[];
  const qLower=paQ.trim().toLowerCase();
  const filtered=allStudents.filter(r=>r.nim===d.query?.nim||!qLower||`${r.nim} ${r.name} ${r.cohort||''}`.toLowerCase().includes(qLower)).slice(0,80);
  const pm=d.pa_minat;
  return <>
    <div className="v6-tabs v8-subtabs"><a className="btn soft" href="/dosen">Rekap Dosen PA</a><a className="btn primary" href="/optimasi-pa">Rekomendasi PA Sesuai Minat</a>{d.u.role==='kajur'&&<a className="btn soft" href="/pa">Penetapan &amp; Pengajuan PA</a>}</div>
   <Card title="Rekomendasi PA" sub={d.u.role==='kajur'?'Urutan berdasarkan kecocokan minat mahasiswa dengan profil keahlian dosen dan jumlah bimbingan aktif.':'Bahan pertimbangan kecocokan minat mahasiswa dengan profil dosen. Penetapan resmi PA dilakukan oleh Ketua Jurusan.'}>
    <Form app={app} d={d} action="/optimasi-pa" method="get" cls="filterbar v71-filters">
     <label className="v71-search-field"><span>Cari cepat NIM / nama</span><input type="search" value={paQ} onChange={e=>setPaQ(e.target.value)} placeholder="Ketik NIM atau nama untuk menyaring daftar..."/></label>
     <label><span>Pilih mahasiswa aktif</span><Select name="nim" all="Pilih mahasiswa aktif" options={filtered.map(r=>[r.nim,r.nim+' · '+r.name+(r.pa?' (PA: '+r.pa+')':' (Belum ada PA)')])} value={d.query?.nim} autoSubmit/></label>
     <button className="btn primary">Cari rekomendasi</button>
    </Form>
    {d.query?.nim&&<div className="v71-guide-strip" style={{marginTop:12}}><span><b>PA saat ini:</b> {d.pa_selected||'Belum ditetapkan'} · <b>Fokus minat:</b> {pm?.kategori_utama||'Belum mengisi minat'} {pm?.top_keywords?.length?'('+pm.top_keywords.slice(0,4).map(k=>'#'+k).join(', ')+')':''}</span></div>}
    <Table head={['Dosen','Beban aktif','Kecocokan kata','Kata yang cocok',...(d.query?.nim&&d.u.role==='kajur'?['Aksi']:[])]} rows={(d.pa_options||[]).map(r=>[<b>{r.name}</b>,r.load+' mhs',<span className={'pill '+(r.score>0?'success':'pending')}>{r.score} cocok</span>,r.match.join(', ')||'—',...(d.query?.nim&&d.u.role==='kajur'?[<a className="btn soft small" href={'/pa?q='+encodeURIComponent(d.query.nim)+'&suggest='+encodeURIComponent(r.name)}>Pilih Dosen Ini →</a>]:[])])}/>
    {d.query?.nim&&<div style={{marginTop:12}}><a className="btn primary" href={'/pa?q='+encodeURIComponent(d.query.nim)}>{d.u.role==='kajur'?'Buka penetapan PA →':'Lihat riwayat PA →'}</a></div>}
   </Card>
  </>;
 }
 return null;
}
