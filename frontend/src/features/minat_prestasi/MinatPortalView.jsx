import React from 'react';

const MODE_LABELS={minat:'Khusus Minat',prestasi:'Khusus Prestasi'};
const invitePath=(m)=>m==='prestasi'?'/lapor-prestasi':'/isi-minat';

export class InviteBox extends React.Component{
 constructor(props){super(props);this.state={copied:''};this._timer=null;}
 componentWillUnmount(){if(this._timer)clearTimeout(this._timer);}
 copy=(txt,tok)=>{
  const done=()=>{if(this._timer)clearTimeout(this._timer);this.setState({copied:tok});this._timer=setTimeout(()=>this.setState({copied:''}),2500);};
  const fallback=()=>{const ta=document.createElement('textarea');ta.value=txt;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;opacity:0;pointer-events:none';document.body.appendChild(ta);ta.select();try{document.execCommand('copy');}catch{}document.body.removeChild(ta);done();};
  if(navigator.clipboard?.writeText){navigator.clipboard.writeText(txt).then(done,fallback);}else{fallback();}
 }
 render(){
  const {app,d,invites=[],mode='minat',ui}=this.props;const {Card,Select,Form}=ui;
  const isPres=mode==='prestasi';const path=invitePath(mode);
  const active=invites[0];const activeCount=invites.filter(x=>Number(x.is_active)===1).length;
  const isOpen=Boolean(active&&Number(active.is_active)===1);
  const full=active?location.origin+path+'?token='+active.token:'';
  const cardTitle=isPres?'Tautan Pelaporan Prestasi':'Tautan Pengisian Minat & Bakat';
  const cardSub=isPres?'Atur pembukaan dan penutupan formulir laporan prestasi. Mahasiswa tanpa login dapat langsung lapor (otomatis Menunggu Verifikasi Kajur).':'Atur pembukaan dan penutupan formulir minat. Mahasiswa dapat langsung membuka link dan mengisi tanpa login.';
  const defLabel=isPres?'Formulir Lapor Prestasi TI UHO':'Formulir Minat & Bakat TI UHO';
  return <Card title={cardTitle} sub={cardSub}>
   <div className="v71-invite-box">
    <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8}}>
     <div className="inline-form" style={{gap:6}}>
      <span className={'pill '+(isOpen?'success':'danger')}>{active?(isOpen?'Dibuka':'Ditutup'):'Belum Ada Tautan'}</span>
      <span className="pill neutral">{MODE_LABELS[mode]}</span>
     </div>
     <small>{activeCount} dari {invites.length} tautan aktif</small>
    </div>
    {active&&<div className="v71-invite-row">
     <code style={isOpen?undefined:{opacity:.55,textDecoration:'line-through'}}>{full}</code>
     <div className="v71-invite-actions">
      <button type="button" className={'btn small '+(this.state.copied===active.token?'primary':'soft')} onClick={()=>this.copy(full,active.token)}>{this.state.copied===active.token?'Tersalin ✓':'Salin Link'}</button>
      <Form app={app} d={d} action="/minat/invite/toggle" style={{margin:0}}><input type="hidden" name="token" value={active.token}/><input type="hidden" name="is_active" value={isOpen?'0':'1'}/><button className={'btn small '+(isOpen?'soft':'primary')}>{isOpen?'Matikan':'Buka'}</button></Form>
      {isOpen&&<a className="btn soft small" href={path+'?token='+active.token}>Buka Form</a>}
     </div>
    </div>}
    <details className="v75-details">
     <summary className="btn soft small">Kelola Tautan &amp; Buat Baru ({invites.length})</summary>
     <div style={{display:'grid',gap:10,marginTop:10}}>
      <Form app={app} d={d} action="/minat/invite" cls="filterbar" style={{margin:0}}>
       <input type="hidden" name="form_mode" value={mode}/>
       <Select name="target_scope" options={['Semua Mahasiswa TI UHO','Mahasiswa Aktif 2023–2025','Angkatan 2026','Angkatan 2027']} value={active?.target_scope||'Semua Mahasiswa TI UHO'}/>
       <input name="label" defaultValue={defLabel} placeholder="Label tautan" style={{flex:1,minWidth:150}}/>
       <button className="btn primary small">Buat Baru</button>
      </Form>
      {activeCount>0&&<Form app={app} d={d} action="/minat/invite/close-all" style={{margin:0}}><input type="hidden" name="form_mode" value={mode}/><button className="btn soft small">Matikan Semua Tautan</button></Form>}
      {invites.length>0&&invites.map(inv=>{const on=Number(inv.is_active)===1;const link=location.origin+path+'?token='+inv.token;return <div key={inv.token} className="v71-invite-row" style={{padding:'6px 10px'}}>
       <span className={'pill '+(on?'success':'danger')} style={{fontSize:11}}>{on?'Dibuka':'Ditutup'}</span>
       <div style={{flex:1,minWidth:160}}><b style={{fontSize:12,display:'block'}}>{inv.label}</b><small>{inv.target_scope} · <code>?token={inv.token}</code></small></div>
       <div className="v71-invite-actions">
        {on&&<button type="button" className={'btn small '+(this.state.copied===inv.token?'primary':'soft')} onClick={()=>this.copy(link,inv.token)}>{this.state.copied===inv.token?'Tersalin ✓':'Salin'}</button>}
        <Form app={app} d={d} action="/minat/invite/toggle" style={{margin:0}}><input type="hidden" name="token" value={inv.token}/><input type="hidden" name="is_active" value={on?'0':'1'}/><button className={'btn small '+(on?'soft':'primary')}>{on?'Matikan':'Buka'}</button></Form>
       </div>
      </div>})}
     </div>
    </details>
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

export class SearchSuggest extends React.Component{
 constructor(props){super(props);this.state={open:false,activeIdx:-1};this.wrapRef=React.createRef();}
 componentDidMount(){document.addEventListener('mousedown',this.onDocDown);}
 componentWillUnmount(){document.removeEventListener('mousedown',this.onDocDown);}
 onDocDown=e=>{if(this.wrapRef.current&&!this.wrapRef.current.contains(e.target))this.setState({open:false,activeIdx:-1});}
 getFlat=()=>{const gs=this.props.groups||[];const out=[];for(const g of gs){for(const it of (g.items||[]))out.push(it);}return out;}
 pick=item=>{this.setState({open:false,activeIdx:-1});this.props.onSelectItem?.(item);}
 onKeyDown=e=>{
  const flat=this.getFlat();
  if(e.key==='Escape'){if(this.state.open){e.preventDefault();this.setState({open:false,activeIdx:-1});}return;}
  if(!flat.length)return;
  if(e.key==='ArrowDown'){e.preventDefault();this.setState(st=>({open:true,activeIdx:(st.activeIdx+1)%flat.length}));}
  else if(e.key==='ArrowUp'){e.preventDefault();this.setState(st=>({open:true,activeIdx:st.activeIdx<=0?flat.length-1:st.activeIdx-1}));}
  else if(e.key==='Enter'&&this.state.open&&this.state.activeIdx>=0&&flat[this.state.activeIdx]){e.preventDefault();this.pick(flat[this.state.activeIdx]);}
 }
 render(){
  const {id,name,value='',onChange,placeholder='Ketik untuk mencari...',groups=[],required,maxLength,onClear,Icon}=this.props;
  const flat=this.getFlat();
  const show=this.state.open&&String(value).trim().length>0&&flat.length>0;
  let cursor=-1;
  return <div className="v71-search-box" ref={this.wrapRef}>
   <div className="v71-search-input">
    {Icon&&<Icon name="search"/>}
    <input id={id} name={name} value={value} required={required} maxLength={maxLength} autoComplete="off" placeholder={placeholder} aria-autocomplete="list" aria-expanded={show} onFocus={()=>this.setState({open:true})} onChange={e=>{onChange(e.target.value);this.setState({open:true,activeIdx:-1});}} onKeyDown={this.onKeyDown}/>
    {Boolean(value)&&<button type="button" className="v71-search-clear" aria-label="Bersihkan" onMouseDown={e=>{e.preventDefault();onChange('');this.setState({open:false,activeIdx:-1});onClear?.();}}>✕</button>}
   </div>
   {show&&<div className="v71-search-menu" role="listbox">
    {groups.filter(g=>g.items?.length>0).map(g=><div key={g.title} className="v71-suggest-group">
     <div className="v71-suggest-title">{g.title}</div>
     {g.items.map(it=>{cursor+=1;const idx=cursor;return <button key={it.key} type="button" role="option" aria-selected={idx===this.state.activeIdx} className={'v71-suggest-item'+(idx===this.state.activeIdx?' active':'')} onMouseDown={e=>{e.preventDefault();this.pick(it);}}>
      <div className="v71-suggest-main"><b>{it.label}</b>{it.sub&&<small>{it.sub}</small>}</div>
      {it.badge&&<span className={'pill '+(it.badgeTone||'neutral')} style={{fontSize:10.5}}>{it.badge}</span>}
     </button>;})}
    </div>)}
   </div>}
  </div>;
 }
}

export class Topic3KajurMinat extends React.Component{
 constructor(props){
  super(props);
  this.state={detail:null,editing:null,creating:false,qInput:props.d?.query?.q||'',selected:[],selectAllFiltered:false,formNim:'',formNama:'',formAngkatan:2027};
 }
 onKey=e=>{if(e.key==='Escape'&&(this.state.detail||this.state.creating||this.state.editing))this.closeModals();}
 componentDidMount(){window.addEventListener('keydown',this.onKey);}
 componentWillUnmount(){window.removeEventListener('keydown',this.onKey);}
 closeModals=()=>{this.props.app?.setState?.({error:'',actionError:''});this.setState({detail:null,creating:false,editing:null});}
 openForm=st=>{this.props.app?.setState?.({error:'',actionError:''});this.setState(st);}
 componentDidUpdate(prev){
  if(prev.d!==this.props.d){
   const nextQ=this.props.d?.query?.q||'';
   this.setState({editing:null,creating:false,selected:[],selectAllFiltered:false,qInput:nextQ});
  }
 }
 buildSuggestGroups=()=>{
  const qRaw=String(this.state.qInput||'').trim().toLowerCase();
  if(!qRaw)return [];
  const t3=this.props.d?.topic3||{};
  const stuPool=t3.suggest_students||t3.records||[];
  const mhs=stuPool.filter(s=>`${s.nim} ${s.nama} ${s.minat||''}`.toLowerCase().includes(qRaw)).slice(0,4).map(s=>({
   key:'mhs-'+s.nim,kind:'student',nim:s.nim,label:s.nama,
   sub:`${s.nim} · Angkatan ${s.angkatan}`+(s.minat?` · ${s.minat}`:''),
   badge:s.has_minat?'Sudah Isi':'Belum',badgeTone:s.has_minat?'success':'pending',
  }));
  const tags=(t3.popular_interests||[]).filter(t=>`${t.term} ${t.label}`.toLowerCase().includes(qRaw)).slice(0,3).map(t=>({
   key:'tag-'+t.term,kind:'tag',term:t.term,label:`#${t.label}`,sub:`${t.count} mahasiswa cocok`,badge:'Kata Kunci',badgeTone:'neutral',
  }));
  const recs=(t3.popular_recs||[]).filter(r=>`${r.name} ${r.kind}`.toLowerCase().includes(qRaw)).slice(0,3).map(r=>({
   key:'rec-'+r.name,kind:'rec',recName:r.name,label:r.name,sub:`${r.kind} · ${r.count} mahasiswa`,badge:r.kind,badgeTone:'pending',
  }));
  return [{title:'Mahasiswa',items:mhs},{title:'Kata Kunci Minat',items:tags},{title:'Rekomendasi Lomba & UKM',items:recs}];
 }
 buildModalStudentGroups=()=>{
  const qRaw=String(this.state.formNim||'').trim().toLowerCase();
  if(!qRaw||this.state.editing)return [];
  const t3=this.props.d?.topic3||{};
  const stuPool=t3.suggest_students||t3.records||[];
  const mhs=stuPool.filter(s=>`${s.nim} ${s.nama}`.toLowerCase().includes(qRaw)).slice(0,5).map(s=>({
   key:'pick-'+s.nim,nim:s.nim,nama:s.nama,angkatan:s.angkatan,
   label:s.nama,sub:`${s.nim} · Angkatan ${s.angkatan}`,badge:s.has_minat?'Sudah Ada':'Belum Isi',badgeTone:s.has_minat?'pending':'neutral',
  }));
  return mhs.length?[{title:'Pilih Mahasiswa Terdaftar',items:mhs}]:[];
 }
 render(){
  const {app,d,ui}=this.props;const {Card,Stat,Table,Select,Form,Paging,Icon,fmt,url}=ui;
  const t3=d.topic3||{popular_interests:[],popular_recs:[],categories:[],sources:[],table_rows:[],records:[],invites:[],talents:[],years:[]};
  const q=d.query||{};const popTerms=t3.popular_interests||[];const popRecs=t3.popular_recs||[];
  const maxPop=Math.max(1,...popTerms.map(x=>x.count));const maxRec=Math.max(1,...popRecs.map(x=>x.count));
  const sel=this.state.detail;const ed=this.state.editing;const hasFilter=Boolean(q.q||q.tag||q.rec||q.status||q.year||q.kategori||q.sumber);
  const pageEligible=(t3.table_rows||[]).filter(r=>Boolean(r.minat||r.keyword_minat)).map(r=>r.nim);
  const allEligible=(t3.records||[]).filter(r=>Boolean(r.minat||r.keyword_minat)).map(r=>r.nim);
  const selSet=new Set(this.state.selected);
  const allPageChecked=pageEligible.length>0&&pageEligible.every(nim=>this.state.selectAllFiltered||selSet.has(nim));
  const targetNims=this.state.selectAllFiltered?allEligible:this.state.selected;
  const togglePage=()=>{
   if(allPageChecked){this.setState({selected:[],selectAllFiltered:false});return;}
   const merged=[...new Set([...this.state.selected,...pageEligible])];
   this.setState({selected:merged,selectAllFiltered:false});
  };
  const toggleOne=nim=>{
   if(this.state.selectAllFiltered){this.setState({selected:allEligible.filter(x=>x!==nim),selectAllFiltered:false});return;}
   this.setState(st=>({selected:st.selected.includes(nim)?st.selected.filter(x=>x!==nim):[...st.selected,nim]}));
  };
  const confirmBulk=()=>{
   if(!targetNims.length)return;
   const goDel=()=>{const fd=new FormData();fd.append('csrf',d.csrf);fd.append('nims',targetNims.join(','));this.setState({selected:[],selectAllFiltered:false});app.submit('/minat/admin/bulk-delete',fd);};
   const msg=`Hapus ${targetNims.length} data minat mahasiswa yang dipilih? Data profil akademik utama mahasiswa tetap aman.`;
   if(app?.askConfirm)app.askConfirm(msg,goDel);else if(window.confirm(msg))goDel();
  };
  return <>
   <div className="stats">
    <Stat name="Total Mahasiswa" v={t3.total_mhs} icon="users"/>
    <Stat name="Sudah Mengisi" v={t3.filled_count} icon="target" color="green"/>
    <Stat name="Belum Mengisi" v={t3.unfilled_count} icon="clock" color="gold"/>
    <Stat name="Laporan Prestasi" v={t3.prestasi_total} icon="cap" sub={t3.prestasi_pending+' menunggu verifikasi'}/>
   </div>
   <div className="two-col">
    <InviteBox app={app} d={d} invites={t3.invites} ui={ui}/>
    <Card title="Ekspor &amp; Impor Data Minat" sub="Format CSV: nim, nama_mahasiswa, angkatan, no_hp, minat, prestasi_sma." action={<div className="inline-form"><a className="btn soft small" href="/api/minat/template-csv" download>Template</a><a className="btn primary small" href={url('/minat/export',q)} download><Icon name="download"/> CSV Data</a></div>}>
     <Form app={app} d={d} action="/minat/import-csv" multipart={true} cls="form-stack">
      <label>File CSV data minat<input type="file" name="file" accept=".csv" required/></label>
      <div className="inline-form"><button className="btn primary"><Icon name="download"/> Import CSV</button></div>
     </Form>
    </Card>
   </div>
   <Card title={'Daftar Minat Mahasiswa ('+(t3.records?.length??0)+' dari '+t3.total_mhs+')'} sub={hasFilter?'Menampilkan data sesuai filter.':undefined} action={<div className="inline-form">{hasFilter&&<a className="btn soft small" href="/minat-bakat">Reset Filter</a>}<button type="button" className="btn primary small" onClick={()=>this.openForm({creating:true,editing:null,formNim:'',formNama:'',formAngkatan:2027})}>+ Tambah Data</button></div>}>
    <Form app={app} d={d} action="/minat-bakat" method="get" cls="v8-filter-toolbar">
     <div className="v71-filters" style={{margin:0}}>
      <div className="v71-search-field">
       <label htmlFor="minat-search-q">Cari nama, NIM, atau minat</label>
       <SearchSuggest id="minat-search-q" name="q" value={this.state.qInput} onChange={v=>this.setState({qInput:v})} onClear={()=>{if(q.q)app.go(url('/minat-bakat',{...q,q:'',p:1}));}} placeholder="Ketik nama, NIM, atau minat..." groups={this.buildSuggestGroups()} Icon={Icon} onSelectItem={it=>{
        if(it.kind==='student')app.go(url('/minat-bakat',{...q,q:it.nim,status:'',p:1}));
        else if(it.kind==='tag')app.go(url('/minat-bakat',{...q,q:'',tag:it.term,p:1}));
        else if(it.kind==='rec')app.go(url('/minat-bakat',{...q,q:'',rec:it.recName,status:'',p:1}));
       }}/>
      </div>
      <label className="v71-filter-field"><span>Status pengisian</span><Select name="status" options={[['sudah','Sudah Mengisi'],['belum','Belum Mengisi']]} value={q.status} all="Semua status" onChange={e=>{const fm=e.currentTarget.form;if(!fm)return;if(e.target.value==='belum'){if(fm.rec)fm.rec.value='';if(fm.sumber)fm.sumber.value=''}fm.requestSubmit()}}/></label>
      <label className="v71-filter-field"><span>Angkatan</span><Select name="year" options={t3.years||[]} value={q.year} all="Semua angkatan" onChange={e=>e.currentTarget.form?.requestSubmit()}/></label>
      <label className="v71-filter-field"><span>Rekomendasi</span><Select name="rec" options={t3.categories||[]} value={q.rec||q.kategori} all="Semua rekomendasi" onChange={e=>{const fm=e.currentTarget.form;if(!fm)return;if(e.target.value&&fm.status?.value==='belum')fm.status.value='';fm.requestSubmit()}}/></label>
      <label className="v71-filter-field"><span>Sumber</span><Select name="sumber" options={t3.sources||[]} value={q.sumber} all="Semua sumber" onChange={e=>{const fm=e.currentTarget.form;if(!fm)return;if(e.target.value&&fm.status?.value==='belum')fm.status.value='';fm.requestSubmit()}}/></label>
      <label className="v71-filter-field"><span>Urutan</span><Select name="sort" options={[['angkatan_desc','Angkatan terbaru'],['skor_desc','Skor tertinggi'],['nama_asc','Nama A–Z']]} value={q.sort||'angkatan_desc'} onChange={e=>e.currentTarget.form?.requestSubmit()}/></label>
      <div className="v8-filter-actions"><button className="btn primary">Terapkan</button></div>
     </div>
     <div className="v71-chip-list">
      <small style={{alignSelf:'center',marginRight:4}}>Minat populer:</small>
      <a className={'v71-chip-btn '+(!q.tag?'active':'')} href="/minat-bakat">Semua ({t3.total_mhs})</a>
      {popTerms.slice(0,8).map(item=><a key={item.term} className={'v71-chip-btn '+(q.tag===item.term?'active':'')} href={url('/minat-bakat',{...q,tag:q.tag===item.term?'':item.term,p:1})}>#{item.label} ({item.count})</a>)}
     </div>
    </Form>
    {targetNims.length>0&&<div className="v71-bulk-bar" role="region" aria-label="Aksi data minat terpilih">
     <div className="v71-bulk-info">
      <b>{targetNims.length} data minat terpilih</b>
      {!this.state.selectAllFiltered&&allPageChecked&&allEligible.length>pageEligible.length&&<button type="button" className="btn soft small" onClick={()=>this.setState({selectAllFiltered:true})}>Pilih semua {allEligible.length} data sesuai filter</button>}
      {this.state.selectAllFiltered&&<small>Semua data terisi yang cocok dengan filter aktif telah dipilih.</small>}
     </div>
     <div className="v71-bulk-actions">
      <button type="button" className="btn v71-btn-danger small" onClick={confirmBulk}>Hapus Terpilih ({targetNims.length})</button>
      <button type="button" className="btn soft small" onClick={()=>this.setState({selected:[],selectAllFiltered:false})}>Batal</button>
     </div>
    </div>}
    <Table cls="v71-table-spacious" head={[<div className="v71-check-cell"><input type="checkbox" aria-label="Pilih semua di halaman ini" disabled={!pageEligible.length} checked={allPageChecked} onChange={togglePage}/></div>,'Mahasiswa','Minat & Kata Kunci','Rekomendasi & Skor','Prestasi SMA','Aksi']} rows={(t3.table_rows||[]).map(r=>{const hasData=Boolean(r.minat||r.keyword_minat);const checked=hasData&&(this.state.selectAllFiltered||selSet.has(r.nim));return [
     <div className="v71-check-cell"><input type="checkbox" aria-label={'Pilih '+r.nama} disabled={!hasData} title={hasData?'Pilih untuk hapus massal':'Belum mengisi minat'} checked={checked} onChange={()=>toggleOne(r.nim)}/></div>,
     <div className="person"><span className="avatar">{String(r.nama||'?')[0]}</span><div style={{minWidth:0}}><b>{r.nama}</b><small style={{whiteSpace:'nowrap'}}>{r.nim} · {r.angkatan}</small><small>{r.sumber_input}</small>{r.wa_url&&<a className="v71-wa-btn" href={r.wa_url} target="_blank" rel="noreferrer">WA: {r.no_hp}</a>}</div></div>,
     <div style={{maxWidth:290}}><span>{r.minat||r.keyword_minat||'—'}</span>{r.top_keywords?.length>0&&<div className="v71-chip-list">{r.top_keywords.slice(0,4).map(t=><span key={t} className="v71-chip">#{t}</span>)}</div>}</div>,
     r.recommendations?.length?<div style={{maxWidth:260,display:'grid',gap:4}}>{r.recommendations.slice(0,2).map((x,idx)=><div key={x.name+idx}><span className={'pill '+(idx===0?'success':'pending')} style={{fontSize:11}}>{fmt(x.score,0)}% · {x.kind}</span><small style={{marginTop:2}}>{x.name}</small></div>)}</div>:(hasData?<span className="pill neutral">Kata kunci belum spesifik</span>:<span className="pill pending">Belum Mengisi</span>),
     <div style={{maxWidth:170}}><span>{r.prestasi_sma||'—'}</span></div>,
     <div className="v71-aksi-grid">
      <button type="button" className="btn primary small" onClick={()=>this.openForm({detail:r})}>Detail</button>
      <button type="button" className="btn soft small" onClick={()=>this.openForm({editing:r,creating:false,formNim:r.nim,formNama:r.nama,formAngkatan:r.angkatan})}>Edit</button>
      <a className="btn soft small" href={'/detail/'+r.nim}>Akademik</a>
      {hasData?<Form app={app} d={d} action="/minat/admin/delete" confirm={'Hapus data minat untuk '+r.nama+' ('+r.nim+')?'} style={{margin:0}}><input type="hidden" name="nim" value={r.nim}/><button className="btn v71-btn-danger-soft small">Hapus</button></Form>:<span/>}
     </div>
    ];})}/>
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
   {sel&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeModals()}}>
    <div className="v71-modal">
     <div className="card-heading" style={{marginBottom:0}}><div><small>{sel.nim} · Angkatan {sel.angkatan}</small><h3>{sel.nama}</h3></div><button type="button" className="btn soft small" onClick={this.closeModals}>Tutup ✕</button></div>
     <div className="v71-form-grid">
      <div><small>Dosen PA</small><b>{sel.advisor}</b></div>
      <div><small>Sumber Data</small><b>{sel.sumber_input}</b></div>
      <div className="span-2"><small>Minat yang Diisi</small><p>{sel.minat||sel.keyword_minat||'Belum mengisi minat'}</p></div>
      <div className="span-2"><small>Prestasi Saat SMA</small><p>{sel.prestasi_sma||'—'}</p></div>
      {sel.top_keywords?.length>0&&<div className="span-2"><small>Kata Kunci Minat</small><div className="v71-chip-list">{sel.top_keywords.map(k=><span className="v71-chip" key={k}>#{k}</span>)}</div></div>}
     </div>
     <RecBox rec={sel.rekomendasi} recs={sel.recommendations} fmt={fmt}/>
     <div className="inline-form"><a className="btn primary small" href={'/detail/'+sel.nim}>Buka Profil Akademik Lengkap →</a><button type="button" className="btn soft small" onClick={this.closeModals}>Tutup</button></div>
    </div>
   </div>}
   {(this.state.creating||ed)&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeModals()}}>
    <div className="v71-modal" key={ed?ed.nim:'create-minat'}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>{ed?'Edit Minat Mahasiswa':'Tambah Data Minat Mahasiswa'}</small><h3>{ed?ed.nama+' ('+ed.nim+')':'Input Minat & Bakat Baru'}</h3></div><button type="button" className="btn soft small" onClick={this.closeModals}>Tutup ✕</button></div>
     {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
     <Form app={app} d={d} action="/minat/admin/save" cls="form-stack">
      <input type="hidden" name="mode" value={ed?'edit':'create'}/>
      {ed&&<input type="hidden" name="orig_nim" value={ed.nim}/>}
      <div className="v71-form-grid">
       <div className="v71-search-field">
        <label htmlFor="minat-modal-nim">NIM{!ed&&' (ketik NIM/nama untuk isi otomatis)'}</label>
        <SearchSuggest id="minat-modal-nim" name="nim" required maxLength={32} value={this.state.formNim} onChange={v=>this.setState({formNim:v})} placeholder="Contoh: E1E127001" groups={this.buildModalStudentGroups()} onSelectItem={it=>this.setState({formNim:it.nim,formNama:it.nama,formAngkatan:it.angkatan})}/>
       </div>
       <label>Nama Mahasiswa<input name="nama_mahasiswa" required maxLength={160} value={this.state.formNama} onChange={e=>this.setState({formNama:e.target.value})} placeholder="Nama lengkap mahasiswa"/></label>
       <label>Angkatan<input name="angkatan" type="number" min={2018} max={2035} required value={this.state.formAngkatan} onChange={e=>this.setState({formAngkatan:e.target.value})}/></label>
       <label>No. HP / WhatsApp (opsional)<input name="no_hp" maxLength={30} defaultValue={ed?.no_hp||''} placeholder="08xxxxxxxxxx"/></label>
      </div>
      <label>Minat, Bakat &amp; Hobi<textarea name="minat" required rows="3" maxLength={3000} defaultValue={ed?.minat||ed?.keyword_minat||''} placeholder="Tuliskan minat, bidang keahlian, hobi, atau organisasi..."/></label>
      <label>Prestasi Saat SMA (opsional)<input name="prestasi_sma" maxLength={2000} defaultValue={ed?.prestasi_sma||''} placeholder="Kosongkan jika tidak ada"/></label>
      <div className="inline-form"><button className="btn primary">{ed?'Simpan Perubahan':'Simpan Data Minat'}</button><button type="button" className="btn soft" onClick={this.closeModals}>Batal</button></div>
     </Form>
    </div>
   </div>}
  </>;
 }
}

export function Topic3Simulasi({app,d,ui}){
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

export class Topic3StudentMinat extends React.Component{
 render(){
  const {app,d,ui}=this.props;const {Card,Icon,fmt}=ui;
  const t3=d.topic3||{};const m=t3.minat;const prsList=t3.prestasi||[];
  return <>
   <div className="v71-guide-strip"><span><b>Panduan Singkat:</b> 1. Tuliskan minat, keahlian, hobi, atau organisasi → 2. Lihat rekomendasi Lomba/UKM/Organisasi → 3. Data minat membantu Rekomendasi PA, dan bukti prestasi kuliah yang disetujui Kajur ikut dihitung di Prediksi Kelulusan.</span></div>
   <div className="two-col wide">
    <Card title="Profil Minat Saya" sub="Tuliskan minat, keahlian, hobi, atau organisasi yang Anda minati.">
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

export class MabaFormPage extends React.Component{
 constructor(props){
  super(props);
  this.state={copied:false,jenjang:'Saat Kuliah'};
 }
 render(){
  const {app,d,ui}=this.props;const {Card,Form,Select,Icon,Brand,fmt}=ui;
  const inv=d.invite;
  if(d.invite_invalid||!inv){
   const inner=<div className="v71-maba-body">
    <div className="error" role="alert">{d.invite_closed?'Tautan undangan ini sedang ditutup oleh Admin TI UHO.':'Tautan formulir ini tidak valid atau sudah tidak aktif.'}</div>
    <p className="muted">Mahasiswa aktif tetap dapat masuk menggunakan NIM pada halaman Login lalu mengisi minat atau prestasi di dalam portal.</p>
    <div className="inline-form"><a href={d.u?(d.u.role==='mahasiswa'?'/minat-saya':'/minat-bakat'):'/'} className="btn primary">{d.u?'Buka Menu Minat':'Masuk ke Portal'} <Icon name="arrow"/></a></div>
   </div>;
   return d.u?<Card title="Tautan Undangan">{inner}</Card>:<main className="login-shell"><section className="v71-maba-card"><div className="v71-maba-head"><div><Brand/><p>Formulir Undangan · TI UHO</p></div><a href="/" className="btn soft small">Kembali ke Login →</a></div>{inner}</section></main>;
  }
  const mode=inv.form_mode==='prestasi'?'prestasi':'minat';
  const link=location.origin+invitePath(mode)+'?token='+inv.token;
  const res=d.maba_result;const pres=d.maba_prestasi_result;
  const isStaff=Boolean(d.u&&['admin','kajur','dosen'].includes(d.u.role));
  const defCohort=String(inv.target_scope||'').includes('2027')?2027:2026;
  const isSma=this.state.jenjang==='Saat SMA';
  const formContent=<div className={isStaff?'':'v71-maba-body'}>
   {d.flash&&<div className="flash" role="status">{d.flash}</div>}
   {d.invite_notice&&<div className="v71-guide-strip"><span>{d.invite_notice}</span></div>}
   {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
   {isStaff&&<div className="v71-invite-box" style={{marginBottom:14}}>
    <div><span className="pill success">Tautan Aktif (Tanpa Login · {MODE_LABELS[mode]})</span> <small style={{marginLeft:8}}>Bagikan link di bawah ke mahasiswa; formulir ini terbuka langsung tanpa login.</small></div>
    <div className="v71-invite-row">
     <code>{link}</code>
     <button type="button" className="btn soft small" onClick={()=>{navigator.clipboard?.writeText(link).catch(()=>{});this.setState({copied:true});setTimeout(()=>this.setState({copied:false}),2000)}}>{this.state.copied?'Tersalin!':'Salin Link'}</button>
    </div>
   </div>}
   {mode==='minat'&&<>
    {res&&<Card title={'Hasil Pemetaan Minat · '+res.nama_mahasiswa} sub={res.nim+' · Angkatan '+res.angkatan+' · Fokus utama: '+res.kategori_utama}>
     <div className="v71-chip-list" style={{marginBottom:10}}>{(res.top_keywords||[]).map(k=><span className="v71-chip" key={k}>#{k}</span>)}</div>
     <RecBox recs={res.recommendations} fmt={fmt}/>
    </Card>}
    <form id="t3-maba-minat-form" className="form-stack" onSubmit={e=>{e.preventDefault();if(!isStaff)app.submit('/isi-minat/submit',new FormData(e.currentTarget));}}>
     <input type="hidden" name="csrf" value={d.csrf}/>
     <input type="hidden" name="token" value={inv.token}/>
     <div className="v75-form-grid">
      <label>NIM / No. Registrasi<input name="nim" required maxLength={32} placeholder="Contoh: E1E127001" defaultValue={res?.nim||''}/></label>
      <label>Nama Lengkap<input name="nama_lengkap" required maxLength={160} placeholder="Sesuai data pendaftaran" defaultValue={res?.nama_mahasiswa||''}/></label>
      <label>Angkatan<input name="angkatan" type="number" min={2018} max={2035} defaultValue={res?.angkatan||defCohort}/></label>
      <label>No. HP / WhatsApp (opsional)<input name="no_hp" maxLength={30} placeholder="08xxxxxxxxxx"/></label>
     </div>
     <label>Minat, Bakat &amp; Hobi<textarea name="minat" required rows="3" maxLength={3000} defaultValue={res?.keyword_minat||''} placeholder="Tuliskan minat, keahlian, hobi, atau organisasi yang diminati (mis. Python, desain grafis, fotografi, kewirausahaan)..."/></label>
     <label>Prestasi Saat SMA / Sebelumnya (opsional)<input name="prestasi_sma" maxLength={2000} defaultValue={res?.prestasi_sma||''} placeholder="Kosongkan jika belum ada"/></label>
     <div className="inline-form">
      {isStaff
       ?<><a href={d.u.role==='dosen'?'/minat-bimbingan':'/minat-bakat'} className="btn primary">Kembali ke Pemetaan Minat</a>{['admin','kajur'].includes(d.u.role)&&<a href="/minat-simulasi" className="btn soft">Uji Pemetaan Minat →</a>}</>
       :<button className="btn primary" disabled={Boolean(app?.state?.busy)}><Icon name="target"/>{app?.state?.busy?'Menyimpan…':'Kirim Minat & Lihat Rekomendasi'}</button>}
     </div>
    </form>
   </>}
   {mode==='prestasi'&&<>
    {pres&&<Card title={'Laporan Prestasi Terkirim · '+pres.nama_mahasiswa} sub={pres.nim+' · Angkatan '+pres.angkatan}>
     <p><b>{pres.nama_kegiatan}</b> — {pres.prestasi_diraih} ({pres.tingkat})</p>
     <span className="pill pending">{pres.status_verifikasi}</span>
    </Card>}
    <div className="v71-guide-strip" style={{marginBottom:12}}><span>Laporan prestasi yang dikirim lewat tautan ini otomatis berstatus <b>Menunggu Verifikasi Kajur</b> dan dapat diperiksa di dashboard Kajur/Admin.</span></div>
    <form id="t3-maba-prestasi-form" className="form-stack" onSubmit={e=>{e.preventDefault();if(!isStaff)app.submit('/lapor-prestasi/submit',new FormData(e.currentTarget));}}>
     <input type="hidden" name="csrf" value={d.csrf}/>
     <input type="hidden" name="token" value={inv.token}/>
     <div className="v71-form-grid">
      <div className="v71-form-sec span-2">1. Identitas Mahasiswa</div>
      <label>NIM / No. Registrasi<input name="nim" required maxLength={32} placeholder="Contoh: E1E127001"/></label>
      <label>Nama Lengkap<input name="nama_lengkap" required maxLength={160} placeholder="Sesuai data pendaftaran"/></label>
      <label>Angkatan<input name="angkatan" type="number" min={2018} max={2035} defaultValue={defCohort} required/></label>
      <label>No. HP / WhatsApp<input name="no_hp" maxLength={30} placeholder="08xxxxxxxxxx"/></label>
      <div className="v71-form-sec span-2">2. Detail Kegiatan &amp; Capaian</div>
      <label>Jenjang Prestasi<select name="jenjang_prestasi" value={this.state.jenjang} onChange={e=>this.setState({jenjang:e.target.value})}><option value="Saat Kuliah">Saat Kuliah</option><option value="Saat SMA">Saat SMA</option></select></label>
      <label>Semester saat kejadian{isSma?<input type="number" name="semester" value="0" readOnly/>:<input name="semester" type="number" min="1" max="20" defaultValue="1" required/>}</label>
      <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value="Akademik"/></label>
      <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value="Nasional"/></label>
      <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required placeholder="Nama kompetisi"/></label>
      <label>Tempat Pelaksanaan<input name="tempat_pelaksanaan" required placeholder="Lokasi atau penyelenggara"/></label>
      <label>Waktu Kegiatan<input type="date" name="waktu_kegiatan" required/></label>
      <label>Capaian Prestasi<Select name="prestasi_diraih" options={['Juara 1','Juara 2','Juara 3','Juara Harapan','Juara Favorit','Finalis']} value="Juara 1"/></label>
      <label>Nama Pembimbing<input name="nama_pembimbing" required placeholder="Nama dosen/guru pembimbing"/></label>
      <div className="v71-form-sec span-2">3. Berkas Bukti (Opsional / Tautan)</div>
      <label>Surat Tugas Pembimbing (PDF/Gambar)<input type="file" name="file_surat_tugas" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
      <label>Sertifikat / Piagam (PDF/Gambar)<input type="file" name="file_sertifikat" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
      <label>Tautan Bukti Publikasi (URL)<input type="url" name="link_bukti_keikutsertaan" placeholder="https://..."/></label>
      <label>Unggah Bukti Kegiatan (PDF/Gambar)<input type="file" name="file_bukti_keikutsertaan" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
     </div>
     <div className="inline-form">
      {isStaff
       ?<a href="/prestasi-detail" className="btn primary">Buka Verifikasi Prestasi</a>
       :<button className="btn primary" disabled={Boolean(app?.state?.busy)}><Icon name="cap"/>{app?.state?.busy?'Mengirim…':'Kirim Laporan Prestasi'}</button>}
     </div>
    </form>
   </>}
  </div>;
  if(isStaff){
   return <Card title={inv.label||'Pratinjau Formulir Undangan'} sub={'Target: '+inv.target_scope+' · '+MODE_LABELS[mode]}>{formContent}</Card>;
  }
  return <main className="login-shell"><section className="v71-maba-card"><div className="v71-maba-head"><div><Brand/><p>{inv.label||(mode==='prestasi'?'Formulir Lapor Prestasi TI UHO':'Formulir Minat & Bakat TI UHO')} · {inv.target_scope}</p></div><a href="/" className="btn soft small">Login Portal →</a></div>{formContent}</section></main>;
 }
}
