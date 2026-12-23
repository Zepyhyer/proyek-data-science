import React from 'react';

const T3_PRESETS=[
 {label:'Web & Mobile',kw:'Rekayasa Perangkat Lunak, pengembangan web react, backend fastapi, dan mobile flutter',prs:'Juara 2 Lomba Web Pelajar'},
 {label:'UI/UX & Game',kw:'Design UI/UX Figma, Pengembangan Game, wireframe dan animasi produk digital',prs:'Juara 1 Poster / UI Design'},
 {label:'AI & Data Science',kw:'Kecerdasan Buatan, machine learning, python, analisis data dan computer vision',prs:'Finalis OSN Informatika Provinsi'},
 {label:'Jaringan & Siber',kw:'Jaringan Komputer, keamanan siber, linux, cloud server dan mikrotik',prs:''},
 {label:'Foto, Video & Medsos',kw:'Fotografi, Videografi, editing video, dan pengelolaan Sosial Media; Pramuka',prs:'Juara 1 Video Pendek Pelajar'},
 {label:'Organisasi & Bisnis',kw:'Kewirausahaan, berdagang, organisasi OSIS/HMJ, Rohis, dan karya ilmiah KIR',prs:'Juara 3 LKTI Tingkat Provinsi'},
];

class InviteBox extends React.Component{
 constructor(props){super(props);this.state={copied:''};}
 copy=(txt,tok)=>{navigator.clipboard?.writeText(txt).catch(()=>{});this.setState({copied:tok});setTimeout(()=>this.setState({copied:''}),2000);}
 render(){
  const {app,d,invites=[],ui}=this.props;const {Card,Select,Form}=ui;
  const active=invites[0];const activeCount=invites.filter(x=>Number(x.is_active)===1).length;
  const isOpen=Boolean(active&&Number(active.is_active)===1);
  const full=active?location.origin+'/maba-form?token='+active.token:'';
  return <Card title="Tautan Pengisian Minat" sub="Atur pembukaan dan penutupan formulir melalui akun mahasiswa. Link langsung mengarahkan mahasiswa ke login lalu ke form Minat &amp; Bakat.">
   <div className="v71-invite-box">
    <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8}}>
     <span className={'pill '+(isOpen?'success':'danger')}>{active?(isOpen?'Dibuka':'Ditutup'):'Belum Ada Tautan'}</span>
     <div style={{display:'flex',gap:8,alignItems:'center'}}>
      <small>{activeCount} dari {invites.length} aktif</small>
      {activeCount>0&&<Form app={app} d={d} action="/minat/invite/close-all" style={{margin:0}}><button className="btn soft small">Matikan Semua</button></Form>}
     </div>
    </div>
    {active&&<div className="v71-invite-row">
     <code style={isOpen?undefined:{opacity:.55,textDecoration:'line-through'}}>{full}</code>
     <button type="button" className="btn soft small" onClick={()=>this.copy(full,active.token)}>{this.state.copied===active.token?'Tersalin!':'Salin'}</button>
     <Form app={app} d={d} action="/minat/invite/toggle" style={{margin:0}}><input type="hidden" name="token" value={active.token}/><input type="hidden" name="is_active" value={isOpen?'0':'1'}/><button className={'btn small '+(isOpen?'soft':'primary')}>{isOpen?'Matikan Link':'Buka Link'}</button></Form>
     {isOpen?<a className="btn primary small" href={'/maba-form?token='+active.token}>Buka Form</a>:<span className="btn soft small" style={{opacity:.6,cursor:'not-allowed'}}>Ditutup</span>}
    </div>}
    <Form app={app} d={d} action="/minat/invite" cls="filterbar" style={{margin:0}}><Select name="target_scope" options={['Semua Mahasiswa TI','Mahasiswa Aktif 2023–2025','Mahasiswa Baru 2026']} value={active?.target_scope||'Semua Mahasiswa TI'}/><input name="label" defaultValue="Formulir Minat Mahasiswa TI UHO" placeholder="Label tautan" style={{flex:1,minWidth:150}}/><button className="btn soft small">Buat Baru</button></Form>
    {invites.length>0&&<div style={{display:'grid',gap:6,marginTop:2}}>
     <small><b>Daftar Tautan ({invites.length}):</b></small>
     {invites.map(inv=>{const on=Number(inv.is_active)===1;const link=location.origin+'/maba-form?token='+inv.token;return <div key={inv.token} className="v71-invite-row" style={{padding:'6px 10px'}}>
      <span className={'pill '+(on?'success':'danger')} style={{fontSize:11}}>{on?'Dibuka':'Ditutup'}</span>
      <div style={{flex:1,minWidth:160}}><b style={{fontSize:12,display:'block'}}>{inv.label}</b><small>{inv.target_scope} · <code>?token={inv.token}</code></small></div>
      {on&&<button type="button" className="btn soft small" onClick={()=>this.copy(link,inv.token)}>{this.state.copied===inv.token?'Tersalin!':'Salin'}</button>}
      <Form app={app} d={d} action="/minat/invite/toggle" style={{margin:0}}><input type="hidden" name="token" value={inv.token}/><input type="hidden" name="is_active" value={on?'0':'1'}/><button className={'btn small '+(on?'soft':'primary')}>{on?'Matikan':'Buka'}</button></Form>
     </div>})}
    </div>}
   </div>
  </Card>;
 }
}

function RecBox({rec,recs,fmt}){
 const list=Array.isArray(recs)&&recs.length?recs:(rec?.items||[]);
 if(list.length){
  return <div className="v71-bar-list" style={{marginTop:10}}>{list.map((it,i)=><div key={it.name+i} className="v71-bar-btn"><div className="v71-bar-head"><span><span className="pill pending" style={{marginRight:6,fontSize:10}}>{it.kind||'Saran'}</span>{it.name}</span><b>{fmt(it.score,1)}%</b></div><div className="progress" style={{margin:0}}><i style={{width:Math.min(100,it.score||0)+'%'}}/></div>{it.matched_terms?.length>0&&<small>Kata cocok: {it.matched_terms.map(t=>'#'+t).join(', ')}</small>}</div>)}</div>;
 }
 if(!rec)return null;
 return <div style={{marginTop:12,display:'grid',gap:8}}><div><b>Saran Kompetisi / Lomba:</b><div className="v71-chip-list">{(rec.lomba||[]).map(x=><span className="v71-chip" key={x}>{x}</span>)}</div></div><div><b>Saran UKM &amp; Komunitas:</b><div className="v71-chip-list">{(rec.ukm||[]).map(x=><span className="v71-chip" key={x}>{x}</span>)}</div></div><div><b>Saran Organisasi &amp; Divisi HMJ:</b><div className="v71-chip-list">{(rec.hmj||[]).map(x=><span className="v71-chip" key={x}>{x}</span>)}</div></div></div>;
}

class Topic3KajurMinat extends React.Component{
 constructor(props){super(props);this.state={detail:null};}
 render(){
  const {app,d,ui}=this.props;const {Card,Stat,Table,Select,Form,Paging,Icon,fmt,url}=ui;
  const t3=d.topic3||{popular_interests:[],popular_recs:[],categories:[],sources:[],table_rows:[],invites:[],talents:[],years:[]};
  const q=d.query||{};const popTerms=t3.popular_interests||[];const popRecs=t3.popular_recs||[];
  const maxPop=Math.max(1,...popTerms.map(x=>x.count));const maxRec=Math.max(1,...popRecs.map(x=>x.count));
  const sel=this.state.detail;const hasFilter=Boolean(q.q||q.tag||q.rec||q.status||q.year||q.kategori||q.sumber);
  return <>
   <div className="stats">
    <Stat name="Total Mahasiswa" v={t3.total_mhs} icon="users"/>
    <Stat name="Sudah Mengisi" v={t3.filled_count} icon="target" color="green"/>
    <Stat name="Belum Mengisi" v={t3.unfilled_count} icon="clock" color="gold"/>
    <Stat name="Laporan Prestasi" v={t3.prestasi_total} icon="cap" sub={t3.prestasi_pending+' menunggu verifikasi'}/>
   </div>
   <div className="two-col">
    <InviteBox app={app} d={d} invites={t3.invites} ui={ui}/>
    <Card title="Ekspor &amp; Impor Data Minat" sub="Format CSV: nim, nama_mahasiswa, angkatan, minat, prestasi_sma." action={<div className="inline-form"><a className="btn soft small" href="/api/minat/template-csv" download>Template</a><a className="btn primary small" href={url('/minat/export',q)} download><Icon name="download"/> CSV Data</a></div>}>
     <Form app={app} d={d} action="/minat/import-csv" multipart={true} cls="form-stack">
      <label>File CSV data minat<input type="file" name="file" accept=".csv" required/></label>
      <div className="inline-form"><button className="btn primary"><Icon name="download"/> Import CSV</button><a className="btn soft" href="/minat-simulasi">Uji Kata Minat →</a></div>
     </Form>
    </Card>
   </div>
   <Card title="Cari &amp; Filter Minat" sub="Saring berdasarkan kata kunci minat, rekomendasi, status, atau angkatan.">
    <Form app={app} d={d} action="/minat-bakat" method="get" cls="filterbar v71-filters">
     <label className="v71-search-field"><span>Cari nama, NIM, atau minat</span><div className="v71-search-input"><Icon name="search"/><input name="q" defaultValue={q.q||''} placeholder="Cari nama, NIM, atau minat..."/></div></label>
     <Select name="status" options={[['sudah','Sudah Mengisi'],['belum','Belum Mengisi']]} value={q.status} all="Semua status" onChange={e=>{const fm=e.currentTarget.form;if(!fm)return;if(e.target.value==='belum'){if(fm.rec)fm.rec.value='';if(fm.sumber)fm.sumber.value=''}fm.requestSubmit()}}/>
     <Select name="year" options={t3.years||[]} value={q.year} all="Semua angkatan" onChange={e=>e.currentTarget.form?.requestSubmit()}/>
     <Select name="rec" options={t3.categories||[]} value={q.rec||q.kategori} all="Semua rekomendasi" onChange={e=>{const fm=e.currentTarget.form;if(!fm)return;if(e.target.value&&fm.status?.value==='belum')fm.status.value='';fm.requestSubmit()}}/>
     <Select name="sumber" options={t3.sources||[]} value={q.sumber} all="Semua sumber" onChange={e=>{const fm=e.currentTarget.form;if(!fm)return;if(e.target.value&&fm.status?.value==='belum')fm.status.value='';fm.requestSubmit()}}/>
     <Select name="sort" options={[['angkatan_desc','Angkatan terbaru'],['skor_desc','Skor tertinggi'],['nama_asc','Nama A–Z']]} value={q.sort||'angkatan_desc'} onChange={e=>e.currentTarget.form?.requestSubmit()}/>
     <button className="btn primary">Terapkan</button>
     <a className="btn soft" href="/minat-bakat">Reset</a>
    </Form>
    <div className="v71-chip-list" style={{marginTop:10}}>
     <small style={{alignSelf:'center',marginRight:4}}>Minat populer:</small>
     <a className="v71-chip" href="/minat-bakat">Semua ({t3.total_mhs})</a>
     {popTerms.slice(0,8).map(item=><a key={item.term} className="v71-chip" style={q.tag===item.term?{background:'#2158cf',color:'#fff',borderColor:'#2158cf'}:undefined} href={url('/minat-bakat',{...q,tag:q.tag===item.term?'':item.term,p:1})}>#{item.label} ({item.count})</a>)}
    </div>
   </Card>
   <Card title={'Daftar Minat Mahasiswa ('+(t3.records?.length??0)+' dari '+t3.total_mhs+')'} sub={hasFilter?'Menampilkan data sesuai filter.':undefined} action={hasFilter?<a className="btn soft small" href="/minat-bakat">Hapus Filter</a>:null}>
    <Table cls="v71-table-spacious" head={['Mahasiswa','Minat & Kata Kunci','Rekomendasi & Skor','Prestasi SMA','Aksi']} rows={(t3.table_rows||[]).map(r=>[
     <div className="person"><span className="avatar">{String(r.nama||'?')[0]}</span><div style={{minWidth:0}}><b>{r.nama}</b><small style={{whiteSpace:'nowrap'}}>{r.nim} · {r.angkatan}</small><small>{r.sumber_input}</small>{r.wa_url&&<a className="v71-wa-btn" href={r.wa_url} target="_blank" rel="noreferrer">WA: {r.no_hp}</a>}</div></div>,
     <div style={{maxWidth:290}}><span>{r.minat||r.keyword_minat||'—'}</span>{r.top_keywords?.length>0&&<div className="v71-chip-list">{r.top_keywords.slice(0,4).map(t=><span key={t} className="v71-chip">#{t}</span>)}</div>}</div>,
     r.recommendations?.length?<div style={{maxWidth:260,display:'grid',gap:4}}>{r.recommendations.slice(0,2).map((x,idx)=><div key={x.name+idx}><span className={'pill '+(idx===0?'success':'pending')} style={{fontSize:11}}>{fmt(x.score,0)}% · {x.kind}</span><small style={{marginTop:2}}>{x.name}</small></div>)}</div>:<span className="pill pending">Belum Mengisi</span>,
     <div style={{maxWidth:170}}><span>{r.prestasi_sma||'—'}</span></div>,
     <div className="v71-aksi-col"><button type="button" className="btn primary small" onClick={()=>this.setState({detail:r})}>Detail</button><a className="btn soft small" href={'/detail/'+r.nim}>Akademik</a></div>
    ])}/>
    <Paging d={{...d,pg:t3.pg,pages:t3.pages}}/>
   </Card>
   <div className="two-col wide">
    <Card title="Minat yang Populer" sub="Klik salah satu minat untuk menyaring daftar mahasiswa.">
     <div className="v71-bar-list">{popTerms.map(item=><a key={item.term} href={url('/minat-bakat',{...q,tag:q.tag===item.term?'':item.term,p:1})} className={'v71-bar-btn '+(q.tag===item.term?'active':'')}><div className="v71-bar-head"><span>{item.label}</span><b>{item.count} mhs</b></div><div className="progress" style={{margin:0}}><i style={{width:Math.round((item.count/maxPop)*100)+'%'}}/></div></a>)}</div>
    </Card>
    <Card title="Rekomendasi Terpopuler" sub="Klik rekomendasi untuk melihat mahasiswa yang cocok.">
     <div className="v71-bar-list">{popRecs.map(c=><a key={c.name} href={url('/minat-bakat',{...q,rec:q.rec===c.name?'':c.name,p:1})} className={'v71-bar-btn '+(q.rec===c.name?'active':'')}><div className="v71-bar-head"><span><span className="pill pending" style={{marginRight:6,fontSize:10}}>{c.kind}</span>{c.name}</span><b>{c.count} mhs</b></div><div className="progress" style={{margin:0}}><i style={{width:Math.round((c.count/maxRec)*100)+'%'}}/></div></a>)}</div>
    </Card>
   </div>
   {sel&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.setState({detail:null})}}>
    <div className="v71-modal">
     <div className="card-heading" style={{marginBottom:0}}><div><small>{sel.nim} · Angkatan {sel.angkatan}</small><h3>{sel.nama}</h3></div><button type="button" className="btn soft small" onClick={()=>this.setState({detail:null})}>Tutup ✕</button></div>
     <div className="v71-form-grid">
      <div><small>Dosen PA</small><b>{sel.advisor}</b></div>
      <div><small>Sumber Data</small><b>{sel.sumber_input}</b></div>
      <div className="span-2"><small>Minat yang Diisi</small><p>{sel.minat||sel.keyword_minat||'Belum mengisi minat'}</p></div>
      <div className="span-2"><small>Prestasi Saat SMA</small><p>{sel.prestasi_sma||'—'}</p></div>
      {sel.top_keywords?.length>0&&<div className="span-2"><small>Kata Kunci Minat</small><div className="v71-chip-list">{sel.top_keywords.map(k=><span className="v71-chip" key={k}>#{k}</span>)}</div></div>}
     </div>
     <RecBox rec={sel.rekomendasi} recs={sel.recommendations} fmt={fmt}/>
     <div className="inline-form"><a className="btn primary small" href={'/detail/'+sel.nim}>Buka Profil Akademik Lengkap →</a><button type="button" className="btn soft small" onClick={()=>this.setState({detail:null})}>Tutup</button></div>
    </div>
   </div>}
  </>;
 }
}

function Topic3KajurPrestasi({app,d,ui}){
 const {Card,Stat,Table,Select,Form,Paging,Icon,url}=ui;
 const tp=d.topic3_prestasi||{rows:[],table_rows:[],years:[]};const q=d.query||{};
 return <>
  <div className="stats">
   <Stat name="Total Laporan" v={tp.total} icon="cap"/>
   <Stat name="Menunggu Verifikasi" v={tp.menunggu} icon="clock" color="gold"/>
   <Stat name="Terverifikasi" v={tp.terverifikasi} icon="check" color="green"/>
   <Stat name="Ditolak" v={tp.ditolak} icon="alert" color="red"/>
  </div>
  <Card title="Filter &amp; Ekspor Prestasi" action={<a className="btn soft small" href={url('/prestasi-bukti/export',q)} download><Icon name="download"/> CSV Prestasi</a>}>
   <Form app={app} d={d} action="/prestasi-detail" method="get" cls="filterbar v71-filters">
    <label className="v71-search-field"><span>Cari prestasi / NIM / nama / pembimbing</span><div className="v71-search-input"><Icon name="search"/><input name="q" defaultValue={q.q||''} placeholder="Nama kegiatan, mahasiswa, atau NIM"/></div></label>
    <Select name="tahun" options={tp.years||[]} value={q.tahun} all="Semua tahun" onChange={e=>e.currentTarget.form?.requestSubmit()}/>
    <Select name="jenjang" options={['Saat Kuliah','Saat SMA']} value={q.jenjang} all="Semua jenjang" onChange={e=>e.currentTarget.form?.requestSubmit()}/>
    <Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value={q.tingkat} all="Semua tingkat" onChange={e=>e.currentTarget.form?.requestSubmit()}/>
    <Select name="status" options={['Menunggu Verifikasi Kajur','Terverifikasi Admin Prodi','Terverifikasi Kajur','Ditolak']} value={q.status} all="Semua status" onChange={e=>e.currentTarget.form?.requestSubmit()}/>
    <button className="btn primary">Terapkan</button><a className="btn soft" href="/prestasi-detail">Reset</a>
   </Form>
  </Card>
  <Card title="Verifikasi Laporan Prestasi" sub="Periksa berkas bukti dan tentukan status verifikasi. Prestasi kuliah semester 1–4 yang disetujui otomatis memperbarui estimasi lama studi.">
   <div className="v71-chip-list" style={{marginBottom:12}}>
    <a className="v71-chip" style={!q.status?{background:'#2158cf',color:'#fff',borderColor:'#2158cf'}:undefined} href={url('/prestasi-detail',{...q,status:'',p:1})}>Semua ({tp.total})</a>
    <a className="v71-chip" style={q.status==='Menunggu Verifikasi Kajur'?{background:'#d97706',color:'#fff',borderColor:'#d97706'}:undefined} href={url('/prestasi-detail',{...q,status:'Menunggu Verifikasi Kajur',p:1})}>Menunggu Verifikasi ({tp.menunggu})</a>
    <a className="v71-chip" style={q.status==='Terverifikasi'?{background:'#0c947c',color:'#fff',borderColor:'#0c947c'}:undefined} href={url('/prestasi-detail',{...q,status:'Terverifikasi',p:1})}>Terverifikasi ({tp.terverifikasi})</a>
    <a className="v71-chip" style={q.status==='Ditolak'?{background:'#dc2626',color:'#fff',borderColor:'#dc2626'}:undefined} href={url('/prestasi-detail',{...q,status:'Ditolak',p:1})}>Ditolak ({tp.ditolak})</a>
   </div>
   <Table cls="v71-table-spacious" head={['Mahasiswa','Kegiatan & Berkas','Jenjang & Tingkat','Capaian & Pembimbing','Status','Tindakan']} rows={(tp.table_rows||[]).map(r=>{const isVer=String(r.status_verifikasi||'').startsWith('Terverifikasi');const fileChip=(f,lbl)=>f?(String(f).startsWith('contoh_')?<span className="pill neutral" style={{fontSize:11}}>{lbl} (Sampel)</span>:<a className="v71-chip" href={String(f).startsWith('http')?f:'/topic3-uploads/'+f} target="_blank" rel="noreferrer">{lbl}</a>):null;return [
    <div className="person"><span className="avatar">{String(r.nama_mahasiswa||'?')[0]}</span><div><b><a href={'/detail/'+r.nim}>{r.nama_mahasiswa}</a></b><small>{r.nim} · Angk. {r.angkatan}</small>{r.wa_url&&<a className="v71-wa-btn" href={r.wa_url} target="_blank" rel="noreferrer">WA: {r.no_hp}</a>}</div></div>,
    <div><b>{r.nama_kegiatan}</b><small>{r.tempat_pelaksanaan} · {r.waktu_kegiatan}</small><div className="v71-chip-list">{fileChip(r.surat_tugas,'Surat Tugas')}{fileChip(r.bukti_keikutsertaan,'Bukti Kegiatan')}{fileChip(r.sertifikat,'Sertifikat')}</div></div>,
    <div><span className="pill pending">{r.jenjang_prestasi}</span><small>{r.jenis_prestasi} · {r.tingkat}</small>{r.semester!=null&&<small><b>{Number(r.semester)===0?'SMA (Sem 0)':`Kuliah Sem ${r.semester}`}{Number(r.semester)>=1&&Number(r.semester)<=4?' · Masuk Estimasi':''}</b></small>}</div>,
    <div><b>{r.prestasi_diraih}</b><small>{r.nama_pembimbing||'Tanpa pembimbing'}</small>{r.catatan_verifikasi&&<small>Catatan: {r.catatan_verifikasi}</small>}</div>,
    <span className={'pill '+(isVer?'success':r.status_verifikasi==='Ditolak'?'danger':'pending')}>{r.status_verifikasi}</span>,
    <div className="form-stack">
     <Form app={app} d={d} action={'/prestasi-bukti/'+r.id+'/verify'} cls="form-stack">
      <Select name="status" options={d.u.role==='kajur'?['Terverifikasi Kajur','Ditolak','Menunggu Verifikasi Kajur']:['Terverifikasi Admin Prodi','Ditolak','Menunggu Verifikasi Kajur']} value={r.status_verifikasi}/>
      <input name="catatan" defaultValue={r.catatan_verifikasi||''} placeholder="Catatan verifikasi (opsional)" style={{minHeight:32,padding:'4px 8px',fontSize:11}}/>
      <button className="btn primary small">Simpan</button>
     </Form>
     <a className="btn soft small" href={'/detail/'+r.nim}>Profil 360° →</a>
    </div>
   ]})}/>
   <Paging d={{...d,pg:tp.pg,pages:tp.pages}}/>
  </Card>
 </>;
}

function Topic3Simulasi({app,d,ui}){
 const {Card,Form,Icon,fmt}=ui;
 const sim=d.topic3?.sim_result;const kwScores=sim?.keyword_scores||{};
 return <>
  <Card title="Uji Minat &amp; Rekomendasi" sub="Masukkan teks minat mahasiswa untuk melihat kata kunci minat dan daftar rekomendasi beserta skornya.">
   <Form app={app} d={d} action="/minat/simulate" cls="form-stack">
    <label>Minat mahasiswa<textarea name="teks" rows="3" required defaultValue={sim?.teks||''} placeholder="Contoh: Design UI/UX, Pengembangan Game; Rohis"/></label>
    <label>Prestasi saat SMA (opsional)<input name="prestasi_sma" defaultValue={sim?.prestasi_sma||''} placeholder="Kosongkan jika tidak ada"/></label>
    <button className="btn primary"><Icon name="search"/> Uji Minat</button>
   </Form>
  </Card>
  {sim&&<div className="two-col">
   <Card title="Kata Kunci Minat">
    <div className="v71-chip-list" style={{marginBottom:12}}>{(sim.top_keywords||[]).map(k=><span className="v71-chip" key={k}>#{k}</span>)}</div>
    <div className="v71-bar-list">{Object.entries(kwScores).map(([k,v])=><div key={k} className="v71-bar-btn"><div className="v71-bar-head"><span>#{k}</span><b>{fmt(v,1)}%</b></div><div className="progress" style={{margin:0}}><i style={{width:Math.min(100,v)+'%'}}/></div></div>)}</div>
   </Card>
   <Card title="Daftar Rekomendasi &amp; Skor">
    <RecBox rec={sim.rekomendasi} recs={sim.recommendations} fmt={fmt}/>
   </Card>
  </div>}
 </>;
}

class Topic3StudentMinat extends React.Component{
 applyPreset=(p)=>{const f=document.getElementById('t3-student-minat-form');if(!f)return;f.querySelector('[name="minat"]').value=p.kw;f.querySelector('[name="prestasi_sma"]').value=p.prs||'';}
 render(){
  const {app,d,ui}=this.props;const {Card,Icon,fmt}=ui;
  const t3=d.topic3||{};const m=t3.minat;const prsList=t3.prestasi||[];
  return <>
   <div className="v71-guide-strip"><span><b>Panduan Singkat:</b> 1. Isi minat atau pilih kategori cepat → 2. Lihat rekomendasi Lomba/UKM/Organisasi → 3. Data minat membantu Rekomendasi PA, dan bukti prestasi kuliah yang disetujui Kajur ikut dihitung di Prediksi Kelulusan.</span></div>
   <div className="two-col wide">
    <Card title="Profil Minat Saya" sub="Tuliskan minat, keahlian, hobi, atau organisasi yang Anda minati.">
     <div style={{marginBottom:12}}><small>Pilihan minat:</small><div className="v71-chip-list">{T3_PRESETS.map(p=><button key={p.label} type="button" className="btn soft small" onClick={()=>this.applyPreset(p)}>{p.label}</button>)}</div></div>
     <form id="t3-student-minat-form" className="form-stack" onSubmit={e=>{e.preventDefault();app.submit('/minat/save',new FormData(e.currentTarget))}}><input type="hidden" name="csrf" value={d.csrf}/>
      <label>Minat<textarea name="minat" required rows="3" defaultValue={m?.minat||m?.keyword_minat||''} placeholder="Tuliskan minat atau keahlian Anda"/></label>
      <label>Prestasi saat SMA (opsional)<input name="prestasi_sma" defaultValue={m?.prestasi_sma||''} placeholder="Kosongkan jika tidak ada"/></label>
      <label>No. HP / WhatsApp (opsional)<input name="no_hp" defaultValue={m?.no_hp||''} placeholder="Nomor WhatsApp"/></label>
      <div className="inline-form"><button className="btn primary"><Icon name="target"/> Simpan Minat</button><a className="btn soft" href="/prestasi-saya">Lapor Prestasi ({prsList.length}) →</a></div>
     </form>
    </Card>
    <Card title="Kata Kunci &amp; Rekomendasi" sub={m?'Sumber: '+m.sumber_input:undefined}>
     {m?<>
      <div className="v71-chip-list" style={{marginBottom:10}}>{(m.top_keywords||[]).map(k=><span className="v71-chip" key={k}>#{k}</span>)}</div>
      <RecBox rec={m.rekomendasi} recs={m.recommendations} fmt={fmt}/>
     </>:<p className="muted">Isi kolom minat Anda untuk melihat kata kunci minat dan rekomendasi yang sesuai.</p>}
    </Card>
   </div>
  </>;
 }
}

class Topic3StudentPrestasi extends React.Component{
 constructor(props){super(props);this.state={editing:null,jenjang:'Saat Kuliah',editJenjang:'Saat Kuliah'};}
 componentDidUpdate(prev){if(prev.d!==this.props.d&&this.state.editing)this.setState({editing:null});}
 render(){
  const {app,d,ui}=this.props;const {Card,Table,Select,Form,Icon}=ui;
  const t3=d.topic3||{};const rows=t3.prestasi||[];const ed=this.state.editing;const isSma=this.state.jenjang==='Saat SMA';const edIsSma=this.state.editJenjang==='Saat SMA';
  return <>
   <div className="v71-guide-strip"><span><b>Alur Pelaporan Prestasi:</b> Laporkan prestasi resmi Anda beserta berkas pendukung (PDF/foto) di formulir ini. Setelah diverifikasi Admin/Ketua Jurusan, prestasi saat kuliah semester 1–4 otomatis dihitung pada estimasi kelulusan.</span></div>
   <Card title="Lapor Prestasi" sub="Lengkapi data prestasi beserta berkas pendukung. Prestasi saat kuliah semester 1–4 yang terverifikasi Kajur ikut memperbarui prediksi kelulusan.">
    <Form app={app} d={d} action="/prestasi-bukti/lapor" multipart={true} cls="form-stack">
     <div className="v71-form-grid">
      <label>Nama Mahasiswa<input readOnly value={t3.nama||''}/></label>
      <label>NIM<input readOnly value={t3.nim||''}/></label>
      <label>No. HP / WhatsApp<input name="no_hp" required defaultValue={t3.minat?.no_hp||''} placeholder="Nomor WhatsApp"/></label>
      <label>Jenjang Prestasi<select name="jenjang_prestasi" value={this.state.jenjang} onChange={e=>this.setState({jenjang:e.target.value})}><option value="Saat Kuliah">Saat Kuliah</option><option value="Saat SMA">Saat SMA</option></select></label>
      <label>Semester saat kejadian{isSma?<><input type="number" name="semester" value="0" readOnly/><small>Prestasi SMA otomatis tercatat sebagai semester 0.</small></>:<input name="semester" type="number" min="1" max="20" defaultValue="1" required/>}</label>
      <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value="Akademik"/></label>
      <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value="Nasional"/></label>
      <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required placeholder="Nama kompetisi"/></label>
      <label>Tempat Pelaksanaan<input name="tempat_pelaksanaan" required placeholder="Lokasi atau daring"/></label>
      <label>Waktu Kegiatan<input type="date" name="waktu_kegiatan" required/></label>
      <label>Capaian Prestasi<Select name="prestasi_diraih" options={['Juara 1','Juara 2','Juara 3','Juara Harapan','Finalis']} value="Juara 1"/></label>
      <label>Nama Pembimbing<input name="nama_pembimbing" required placeholder="Nama dosen/guru pembimbing"/></label>
      <label>Surat Tugas Pembimbing (PDF/Gambar)<input type="file" name="file_surat_tugas" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
      <label>Sertifikat / Piagam (PDF/Gambar)<input type="file" name="file_sertifikat" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
      <label>Tautan Bukti Publikasi (URL)<input type="url" name="link_bukti_keikutsertaan" placeholder="https://..."/></label>
      <label>Unggah Bukti Kegiatan (PDF/Gambar)<input type="file" name="file_bukti_keikutsertaan" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
     </div>
     <button className="btn primary"><Icon name="cap"/> Kirim Laporan</button>
    </Form>
   </Card>
   <Card title="Riwayat Prestasi Saya" sub="Laporan sebelum verifikasi dapat diperbaiki. Laporan baru pada semester kuliah 1–4 yang telah terverifikasi otomatis diperhitungkan dalam estimasi kelulusan.">
    <Table head={['Kegiatan','Jenjang & Tingkat','Capaian','Berkas Bukti','Status','Aksi']} rows={rows.map(r=>{const locked=String(r.status_verifikasi||'').startsWith('Terverifikasi');const fileChip=(f,lbl)=>f?(String(f).startsWith('contoh_')?<span className="pill neutral" style={{fontSize:11}}>{lbl} (Sampel)</span>:<a className="v71-chip" href={String(f).startsWith('http')?f:'/topic3-uploads/'+f} target="_blank" rel="noreferrer">{lbl}</a>):null;return [
     <div><b>{r.nama_kegiatan}</b><small>{r.tempat_pelaksanaan} · {r.waktu_kegiatan}</small><small>Pembimbing: {r.nama_pembimbing||'—'}</small></div>,
     <div><span className="pill pending">{r.jenjang_prestasi}</span><small>{r.jenis_prestasi} · {r.tingkat}{r.semester!=null?(Number(r.semester)===0?' · SMA (Sem 0)':` · Sem ${r.semester}`):''}</small></div>,
     <b>{r.prestasi_diraih}</b>,
     <div className="v71-chip-list">{fileChip(r.surat_tugas,'Surat Tugas')}{fileChip(r.bukti_keikutsertaan,'Bukti')}{fileChip(r.sertifikat,'Sertifikat')}</div>,
     <div><span className={'pill '+(locked?'success':r.status_verifikasi==='Ditolak'?'danger':'pending')}>{r.status_verifikasi}</span>{r.catatan_verifikasi&&<small>{r.catatan_verifikasi}</small>}</div>,
     locked?<small>Terkunci (Terverifikasi)</small>:<div className="v71-aksi-col"><button type="button" className="btn soft small" onClick={()=>this.setState({editing:r,editJenjang:r.jenjang_prestasi||'Saat Kuliah'})}>Edit</button><Form app={app} d={d} action={'/prestasi-bukti/'+r.id+'/delete'} confirm="Hapus laporan prestasi ini?"><button className="btn soft small">Hapus</button></Form></div>
    ]})}/>
   </Card>
   {ed&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.setState({editing:null})}}>
    <div className="v71-modal" key={ed.id}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>Edit Laporan #{ed.id}</small><h3>{ed.nama_kegiatan}</h3></div><button type="button" className="btn soft small" onClick={()=>this.setState({editing:null})}>Tutup ✕</button></div>
     <Form app={app} d={d} action={'/prestasi-bukti/'+ed.id+'/edit'} multipart={true} cls="form-stack">
      <div className="v71-form-grid">
       <label>No. HP / WhatsApp<input name="no_hp" required defaultValue={ed.no_hp||t3.minat?.no_hp||''}/></label>
       <label>Jenjang Prestasi<select name="jenjang_prestasi" value={this.state.editJenjang} onChange={e=>this.setState({editJenjang:e.target.value})}><option value="Saat Kuliah">Saat Kuliah</option><option value="Saat SMA">Saat SMA</option></select></label>
       <label>Semester saat kejadian{edIsSma?<input type="number" name="semester" value="0" readOnly/>:<input name="semester" type="number" min="1" max="20" defaultValue={ed.semester&&Number(ed.semester)>0?ed.semester:1} required/>}</label>
       <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value={ed.jenis_prestasi}/></label>
       <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value={ed.tingkat}/></label>
       <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required defaultValue={ed.nama_kegiatan||''}/></label>
       <label>Tempat Pelaksanaan<input name="tempat_pelaksanaan" required defaultValue={ed.tempat_pelaksanaan||''}/></label>
       <label>Waktu Kegiatan<input type="date" name="waktu_kegiatan" required defaultValue={ed.waktu_kegiatan||''}/></label>
       <label>Capaian Prestasi<Select name="prestasi_diraih" options={['Juara 1','Juara 2','Juara 3','Juara Harapan','Finalis']} value={ed.prestasi_diraih}/></label>
       <label>Nama Pembimbing<input name="nama_pembimbing" required defaultValue={ed.nama_pembimbing||''}/></label>
       <label>Ganti Surat Tugas (opsional)<input type="file" name="file_surat_tugas" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
       <label>Ganti Sertifikat (opsional)<input type="file" name="file_sertifikat" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
       <label>Tautan Bukti Publikasi (URL)<input type="url" name="link_bukti_keikutsertaan" defaultValue={ed.bukti_keikutsertaan?.startsWith('http')?ed.bukti_keikutsertaan:''} placeholder="https://..."/></label>
       <label>Ganti Bukti Kegiatan (opsional)<input type="file" name="file_bukti_keikutsertaan" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
      </div>
      <small>Kosongkan unggahan berkas jika tidak ingin mengganti berkas yang sudah ada.</small>
      <div className="inline-form"><button className="btn primary">Simpan Perubahan</button><button type="button" className="btn soft" onClick={()=>this.setState({editing:null})}>Batal</button></div>
     </Form>
    </div>
   </div>}
  </>;
 }
}

export class MabaFormPage extends React.Component{
 constructor(props){super(props);this.state={copied:false};}
 render(){
  const {d,ui}=this.props;const {Card,Icon,Brand}=ui;
  const inv=d.invite;
  if(d.invite_invalid||!inv){
   const inner=<div className="v71-maba-body">
    <div className="error" role="alert">{d.invite_closed?'Tautan undangan ini sedang ditutup oleh Admin TI UHO.':'Tautan formulir ini tidak valid atau sudah tidak aktif.'}</div>
    <p className="muted">Mahasiswa aktif tetap dapat masuk menggunakan NIM pada halaman Login lalu mengisi minat di menu Minat &amp; Bakat Saya.</p>
    <div className="inline-form"><a href={d.u?(d.u.role==='mahasiswa'?'/minat-saya':'/minat-bakat'):'/'} className="btn primary">{d.u?'Buka Menu Minat':'Masuk ke Portal'} <Icon name="arrow"/></a></div>
   </div>;
   return d.u?<Card title="Tautan Undangan Minat">{inner}</Card>:<main className="login-shell"><section className="v71-maba-card"><div className="v71-maba-head"><div><Brand/><p>Formulir Undangan Minat · TI UHO</p></div><a href="/" className="btn soft small">Kembali ke Login →</a></div>{inner}</section></main>;
  }
  const link=location.origin+'/maba-form?token='+inv.token;
  return <Card title={inv.label||'Pratinjau Tautan Undangan Minat'} sub={'Target: '+inv.target_scope}>
   <div className="flash" role="status">{d.invite_notice||'Tautan undangan aktif dan siap dibagikan ke mahasiswa.'}</div>
   <div className="v71-invite-box" style={{marginBottom:14}}>
    <div><span className="pill success">Tautan Aktif</span> <small style={{marginLeft:8}}>Saat mahasiswa membuka link ini, mereka diminta login akun mahasiswa lalu otomatis diarahkan ke form <b>Minat &amp; Bakat Saya</b>.</small></div>
    <div className="v71-invite-row">
     <code>{link}</code>
     <button type="button" className="btn soft small" onClick={()=>{navigator.clipboard?.writeText(link).catch(()=>{});this.setState({copied:true});setTimeout(()=>this.setState({copied:false}),2000)}}>{this.state.copied?'Tersalin!':'Salin Link'}</button>
    </div>
   </div>
   <div className="inline-form">
    {['admin','kajur'].includes(d.u?.role)&&<a href="/minat-simulasi" className="btn primary">Buka Simulasi Minat <Icon name="arrow"/></a>}
    <a href={d.u?.role==='dosen'?'/minat-bimbingan':'/minat-bakat'} className="btn soft">Kembali ke Pemetaan Minat</a>
   </div>
  </Card>;
 }
}

export function Topic3Pages({app,d,ui}){
 const p=d.page,admin=['admin','kajur'].includes(d.u.role),student=d.u.role==='mahasiswa';
 if(admin&&p==='minat-bakat')return <><div className="v6-tabs v8-subtabs"><a className="btn primary" href="/minat-bakat">Data &amp; Tautan Minat</a><a className="btn soft" href="/minat-simulasi">Uji Pemetaan Minat</a></div><Topic3KajurMinat app={app} d={d} ui={ui}/></>;
 if(admin&&p==='prestasi-detail')return <Topic3KajurPrestasi app={app} d={d} ui={ui}/>;
 if(admin&&p==='minat-simulasi')return <><div className="v6-tabs v8-subtabs"><a className="btn soft" href="/minat-bakat">Data &amp; Tautan Minat</a><a className="btn primary" href="/minat-simulasi">Uji Pemetaan Minat</a></div><Topic3Simulasi app={app} d={d} ui={ui}/></>;
 if(student&&p==='minat-saya')return <Topic3StudentMinat app={app} d={d} ui={ui}/>;
 if(student&&p==='prestasi-saya')return <Topic3StudentPrestasi app={app} d={d} ui={ui}/>;
 return null;
}
