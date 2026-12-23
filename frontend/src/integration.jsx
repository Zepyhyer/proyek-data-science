import React from 'react';
import {EdomDashboard} from './topic5.jsx';
export function IntegratedEdom({app,d,ui}){
 const [edom,setEdom]=React.useState(null),[error,setError]=React.useState(''),[tab,setTab]=React.useState('ringkasan');
 const load=async(sem)=>{setError('');try{const r=await fetch('/api/edom/data?semester='+encodeURIComponent(sem||'2025.2'));if(!r.ok)throw Error('Data EDOM tidak tersedia');setEdom(await r.json())}catch(e){setError(e.message)}};
 React.useEffect(()=>{load(d.query?.semester)},[]);
 return error?<ui.Card title="EDOM"><p role="alert">{error}</p><button className="btn primary" onClick={()=>load()}>Coba lagi</button></ui.Card>:edom?<EdomDashboard edom={edom} csrf={d.csrf} v6Ready={true} activeTab={tab} onTabChange={setTab} onSemesterChange={load} onEdomUpdate={setEdom}/>:<ui.Card title="Memuat EDOM…"/>;
}
export function IntegratedPages({app,d,ui}){
 const {Card,Form,Table,Select,Stat}=ui,p=d.page;
 const [mbQ,setMbQ]=React.useState('');
 const [mbYear,setMbYear]=React.useState('');
 const [paQ,setPaQ]=React.useState('');
 const groups=()=> <Card title="Hasil pengisian melalui portal"><p>Hasil tersedia setelah periode ditutup dan minimal lima respons pada kelompok yang sama.</p>{!d.edom_aggregates?.length?<p>Belum ada agregat yang memenuhi syarat.</p>:d.edom_aggregates.map((r,i)=><details key={i} className="integrated-detail"><summary>{r.course} · {r.lecturer} · {r.code} {r.demo?'(simulasi)':''} — {r.mean}/5 · {r.n} isian</summary><Table head={['Aspek','Rata-rata']} rows={d.questions.map((q,j)=>[q,r.aspects[j]])}/>{!!Object.keys(r.themes||{}).length&&<><b>Tema saran (pencocokan kata kunci)</b><Table head={["Tema","Jumlah"]} rows={Object.entries(r.themes)}/></>}</details>)}</Card>;
 if(p==='edom-isi'){
  const list=d.edom_assignments||[];
  const done=list.filter(a=>a.submitted).length;
  const pct=list.length?Math.round((done/list.length)*100):0;
  const labels=['Sangat kurang','Kurang','Cukup','Baik','Sangat baik'];
  return <>
   <Card title="Evaluasi Dosen (EDOM)" sub="Isi secara mandiri; jawaban bersifat anonim dan tidak disertakan bersama NIM. Penugasan simulasi bukan merupakan KRS resmi.">
    {list.length>0&&<div style={{display:'grid',gap:8}}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}><b>Progres pengisian Anda: {done} dari {list.length} evaluasi selesai</b><span className={'pill '+(done===list.length?'success':'pending')}>{pct}%</span></div>
     <div className="progress" style={{margin:0}}><i style={{width:pct+'%'}}/></div>
    </div>}
   </Card>
   <div className="integrated-grid">{list.map(a=><Card key={a.id} title={a.course} sub={a.label+' · '+a.lecturer}>{a.demo&&<span className="badge">Simulasi</span>}{a.submitted?<p><span className="pill success">Telah diisi</span></p>:!a.is_open?<p><span className="pill pending">Periode ditutup</span></p>:<details open={list.length<=2}><summary className="btn primary">Isi evaluasi</summary><Form app={app} d={d} action="/edom/submit" cls="form-stack"><input type="hidden" name="assignment" value={a.id}/>{d.questions.map((q,i)=><div key={i} className="v71-edom-q"><b>{i+1}. {q}</b><div className="v71-scale-row">{[1,2,3,4,5].map(n=><label key={n} className="v71-scale-opt" title={labels[n-1]}><input type="radio" name={'q'+i} value={n} required/><span><b>{n}</b><small>{labels[n-1]}</small></span></label>)}</div></div>)}<label>Saran (opsional; jangan tulis identitas pribadi)<textarea name="comment" maxLength={1500} placeholder="Tuliskan masukan yang membangun untuk perkuliahan..."/></label><button className="btn primary">Kirim evaluasi</button></Form></details>}</Card>)}</div>
   {!list.length&&<Card title="Belum ada evaluasi yang ditugaskan"/>}
  </>;
 }
 if(p==='edom-saya'){
  const own=d.edom_own||[];
  return <>
   <Card title="Hasil EDOM saya" sub="Hanya menampilkan hasil milik dosen yang sedang login; kelompok dengan kurang dari 5 responden disembunyikan demi privasi.">
    <Form app={app} d={d} action="/edom-saya" method="get"><Select name="semester" options={(d.edom_semesters||[]).map(x=>[x.code,x.label])} value={d.query?.semester||'2025.2'}/><button className="btn primary">Tampilkan</button></Form>
    {own.length?<>
     <div className="stats" style={{marginTop:14}}>{own.map((r,i)=><React.Fragment key={i}><Stat name="Responden" v={r.n_mahasiswa} icon="users"/><Stat name="Rata-rata Skor" v={r.rata_rata} icon="chart" color="green"/><Stat name="Predikat" v={r.predikat} icon="cap"/></React.Fragment>)}</div>
     <Table head={['Dosen','Mahasiswa','Rata-rata','Predikat']} rows={own.map(r=>[r.dosen,r.n_mahasiswa,r.rata_rata,r.predikat])}/>
    </>:<p className="muted" style={{marginTop:10}}>Belum ada hasil historis yang memenuhi ambang minimal 5 responden pada semester ini.</p>}
   </Card>
   {groups()}
  </>;
 }
 if(p==='edom-kelola'){
  const periods=d.edom_periods||[];
  const closedPeriods=periods.filter(r=>!r.is_open);
  return <>
   <div className="v71-guide-strip"><span><b>Alur EDOM Portal:</b> 1. Buat / tutup periode → 2. Tambah penugasan (per NIM atau langsung per angkatan) → 3. Klik <b>Buka</b> agar mahasiswa mengisi → 4. Klik <b>Tutup</b> untuk mempublikasikan hasil agregat (min. 5 respons).</span></div>
   <Card title="Periode EDOM"><Table head={['Periode','Jenis','Status','Terisi','Tindakan']} rows={periods.map(r=>[r.label,r.demo?'Simulasi':'Reguler',<span className={'pill '+(r.is_open?'success':'pending')}>{r.is_open?'Terbuka':'Ditutup'}</span>,r.submitted+' / '+r.total,<Form key={r.code} app={app} d={d} action="/edom/toggle"><input type="hidden" name="code" value={r.code}/><button className="btn soft">{r.is_open?'Tutup':'Buka'}</button></Form>])}/></Card>
   <div className="two-col">
    <Card title="Buat periode"><Form app={app} d={d} action="/edom/period" cls="form-stack"><label>Kode semester<input name="code" placeholder="2026.1" required/></label><label>Nama periode<input name="label" placeholder="EDOM Semester Ganjil 2026/2027" required/></label><button className="btn primary">Buat periode</button></Form></Card>
    <Card title="Tambah penugasan per angkatan (Massal)" sub={closedPeriods.length?'Tugaskan ke seluruh mahasiswa aktif pada satu angkatan sekaligus.':'Tutup salah satu periode terlebih dahulu sebelum menambah penugasan.'}>
     <Form app={app} d={d} action="/edom/assign-cohort" cls="form-stack"><label>Periode (harus ditutup)<Select name="code" options={closedPeriods.map(r=>[r.code,r.label])}/></label><label>Angkatan<Select name="cohort" options={d.edom_cohorts||[2024,2025,2023,2022]}/></label><label>Mata kuliah<input name="course" placeholder="Contoh: Data Science" required/></label><label>Dosen<Select name="lecturer" options={d.edom_lecturers||[]}/></label><button className="btn primary" disabled={!closedPeriods.length}>Tugaskan Angkatan</button></Form>
    </Card>
   </div>
   <Card title="Tambah penugasan satuan (Per NIM)" sub={closedPeriods.length?undefined:'Tutup periode terlebih dahulu sebelum menambah penugasan.'}>
    <Form app={app} d={d} action="/edom/assign" cls="filterbar"><Select name="code" options={closedPeriods.map(r=>[r.code,r.label])}/><input name="nim" placeholder="NIM (mis. E1E124001)" required/><input name="course" placeholder="Nama mata kuliah" required/><Select name="lecturer" options={d.edom_lecturers||[]}/><button className="btn primary" disabled={!closedPeriods.length}>Tambah</button></Form>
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
  return <Card title="Rekomendasi PA" sub="Urutan berdasarkan kecocokan kata minat (Topik 3) dengan profil dosen (Topik 1) dan beban mahasiswa aktif. Rekomendasi tidak mengubah PA otomatis.">
   <Form app={app} d={d} action="/optimasi-pa" method="get" cls="filterbar v71-filters">
    <label className="v71-search-field"><span>Cari cepat NIM / nama</span><input type="search" value={paQ} onChange={e=>setPaQ(e.target.value)} placeholder="Ketik NIM atau nama untuk menyaring daftar..."/></label>
    <label><span>Pilih mahasiswa aktif</span><Select name="nim" all="Pilih mahasiswa aktif" options={filtered.map(r=>[r.nim,r.nim+' · '+r.name+(r.pa?' (PA: '+r.pa+')':' (Belum ada PA)')])} value={d.query?.nim}/></label>
    <button className="btn primary">Cari rekomendasi</button>
   </Form>
   {d.query?.nim&&<div className="v71-guide-strip" style={{marginTop:12}}><span><b>PA saat ini:</b> {d.pa_selected||'Belum ditetapkan'} · <b>Fokus minat:</b> {pm?.kategori_utama||'Belum mengisi minat'} {pm?.top_keywords?.length?'('+pm.top_keywords.slice(0,4).map(k=>'#'+k).join(', ')+')':''}</span></div>}
   <Table head={['Dosen','Beban aktif','Kecocokan kata','Kata yang cocok']} rows={(d.pa_options||[]).map(r=>[<b>{r.name}</b>,r.load+' mhs',<span className={'pill '+(r.score>0?'success':'pending')}>{r.score} cocok</span>,r.match.join(', ')||'—'])}/>
   {d.query?.nim&&<div style={{marginTop:12}}><a className="btn primary" href={'/pa?q='+encodeURIComponent(d.query.nim)}>Buka penetapan PA →</a></div>}
  </Card>;
 }
 return null;
}
