import React from 'react';
import { ActionIcon, HowToBox, SearchSuggest } from './MinatPortalView';

function formatRupiah(val){
 const n=Number(val||0);
 if(!Number.isFinite(n))return 'Rp 0';
 return 'Rp '+Math.round(n).toLocaleString('id-ID');
}

function BeasiswaFormFields({row,isStudent,nim,nama,onNimChange,onNamaChange,stuGroups}){
 return <div className="v71-form-grid">
  {isStudent?<>
   <label>Nama<input value={nama} readOnly/></label>
   <label>NIM<input value={nim} readOnly/></label>
  </>:<>
   <div className="v71-search-field">
    <label htmlFor="bsw-modal-nim">NIM{!row&&' (ketik NIM/nama untuk isi otomatis)'}</label>
    <SearchSuggest id="bsw-modal-nim" name="nim" required maxLength={32} value={nim} onChange={onNimChange} placeholder="Contoh: E1E126001" groups={stuGroups} onSelectItem={it=>{onNimChange(it.nim);onNamaChange(it.nama);}}/>
   </div>
   <label>Nama<input name="nama_mahasiswa" required maxLength={160} value={nama} onChange={e=>onNamaChange(e.target.value)} placeholder="Nama lengkap mahasiswa"/></label>
  </>}
  <label>Nama Beasiswa<input name="nama_beasiswa" required maxLength={160} defaultValue={row?.nama_beasiswa||''} placeholder="Contoh: KIP-Kuliah, Beasiswa BI, Djarum"/></label>
  <label>Penyelenggara<input name="penyelenggara" required maxLength={160} defaultValue={row?.penyelenggara||''} placeholder="Contoh: Kemendikbudristek / Bank Indonesia"/></label>
  <label>Tahun Menerima<input name="tahun_mulai" type="number" min={2015} max={2035} required defaultValue={row?.tahun_mulai||2026}/></label>
  <label>Tahun Selesai (opsional)<input name="tahun_selesai" type="number" min={2015} max={2040} defaultValue={row?.tahun_selesai??''} placeholder="Kosongkan jika belum ditentukan"/></label>
  <label className="span-2">Besaran Beasiswa/Tahun (Rp)<input name="besaran_per_tahun" type="number" min={0} step="1000" required defaultValue={row?.besaran_per_tahun??0} placeholder="Contoh: 4800000"/></label>
 </div>;
}

export class Topic3KajurBeasiswa extends React.Component{
 constructor(props){
  super(props);
  this.state={creating:false,editing:null,qInput:props.d?.query?.q||'',selectMode:false,selected:[],formNim:'',formNama:''};
 }
 onKey=e=>{if(e.key==='Escape'&&(this.state.creating||this.state.editing))this.closeModal();}
 componentDidMount(){window.addEventListener('keydown',this.onKey);}
 componentWillUnmount(){window.removeEventListener('keydown',this.onKey);}
 closeModal=()=>{this.props.app?.setState?.({error:'',actionError:''});this.setState({creating:false,editing:null});}
 openModal=st=>{this.props.app?.setState?.({error:'',actionError:''});this.setState(st);}
 componentDidUpdate(prev){
  if(prev.d!==this.props.d){
   this.setState({creating:false,editing:null,selectMode:false,selected:[],qInput:this.props.d?.query?.q||''});
  }
 }
 buildModalStudentGroups=()=>{
  const qRaw=String(this.state.formNim||'').trim().toLowerCase();
  if(!qRaw||this.state.editing)return [];
  const stu=(this.props.d?.topic3_beasiswa?.suggest_students||[]).filter(s=>`${s.nim} ${s.nama}`.toLowerCase().includes(qRaw)).slice(0,5).map(s=>({
   key:'bswpick-'+s.nim,nim:s.nim,nama:s.nama,label:s.nama,sub:`${s.nim} · Angkatan ${s.angkatan}`,
  }));
  return stu.length?[{title:'Pilih Mahasiswa Aktif',items:stu}]:[];
 }
 render(){
  const {app,d,ui}=this.props;const {Card,Stat,Table,Select,Form,Paging,Icon,url}=ui;
  const tb=d.topic3_beasiswa||{rows:[],table_rows:[],years:[],penyelenggara_list:[],kpi:{penerima:0,total:0,berjalan:0,total_besaran:0}};
  const q=d.query||{};const ed=this.state.editing;const sortVal=q.sort||'terbaru_desc';
  const hasFilter=Boolean(q.q||q.tahun||q.penyelenggara||q.status);
  const exportQuery={...q,q:this.state.qInput};
  const pageIds=(tb.table_rows||[]).map(r=>r.id);
  const selSet=new Set(this.state.selected);
  const allPageChecked=pageIds.length>0&&pageIds.every(id=>selSet.has(id));
  const togglePage=()=>this.setState({selected:allPageChecked?[]:[...new Set([...this.state.selected,...pageIds])]});
  const toggleOne=id=>this.setState(st=>({selected:st.selected.includes(id)?st.selected.filter(x=>x!==id):[...st.selected,id]}));
  const deleteOne=r=>{
   const msg=`Hapus data beasiswa ${r.nama_beasiswa} milik ${r.nama_mahasiswa} (${r.nim})?`;
   const go=()=>{const fd=new FormData();fd.append('csrf',d.csrf);app.submit('/beasiswa/'+r.id+'/delete',fd);};
   if(app?.askConfirm)app.askConfirm(msg,go);else if(window.confirm(msg))go();
  };
  const confirmBulk=()=>{
   if(!this.state.selected.length)return;
   const msg=`Hapus ${this.state.selected.length} data beasiswa terpilih?`;
   const go=()=>{const fd=new FormData();fd.append('csrf',d.csrf);fd.append('ids',this.state.selected.join(','));this.setState({selected:[],selectMode:false});app.submit('/beasiswa/bulk-delete',fd);};
   if(app?.askConfirm)app.askConfirm(msg,go);else if(window.confirm(msg))go();
  };
  const kpi=tb.kpi||{penerima:0,total:0,berjalan:0,total_besaran:0};
  return <>
   <div className="stats">
    <Stat name="Penerima Beasiswa" v={kpi.penerima??0} icon="users" sub="Mahasiswa aktif penerima beasiswa"/>
    <Stat name="Total Catatan" v={kpi.total??0} icon="cap" color="green" sub="Total data beasiswa sesuai filter"/>
    <Stat name="Masih Berjalan" v={kpi.berjalan??0} icon="clock" sub="Beasiswa aktif hingga tahun ini"/>
    <Stat name="Total Besaran / Tahun" v={formatRupiah(kpi.total_besaran??0)} icon="chart" color="gold" sub="Akumulasi nominal per tahun sesuai filter"/>
   </div>
   <div className="v71-strips">
    <Card cls="v71-strip-card" title="Ekspor &amp; Impor Data Beasiswa" sub="Unggah atau unduh data beasiswa mahasiswa dalam format Excel/CSV." action={<div className="inline-form"><a className="btn primary small" href={url('/api/beasiswa/export',exportQuery)} download><Icon name="download"/> Unduh Data</a><a className="btn soft small" href="/api/beasiswa/template-csv" download>Contoh Format</a></div>}>
     <Form app={app} d={d} action="/beasiswa/import-csv" multipart={true} cls="form-stack">
      <div className="v71-upload-zone">
       <div className="v71-upload-meta">
        <b>Pilih Berkas Data Beasiswa</b>
        <small>Kolom CSV: Nama, NIM, Nama Beasiswa, Penyelenggara, Tahun Menerima, Tahun Selesai, Besaran Beasiswa/Tahun (Rp).</small>
       </div>
       <div className="v71-upload-ctrl">
        <input id="bsw-import-file" aria-label="Berkas CSV data beasiswa" type="file" name="file" accept=".csv" required/>
        <button className="btn primary"><Icon name="download"/> Proses &amp; Impor</button>
       </div>
      </div>
     </Form>
    </Card>
   </div>
   <Card title="Pendataan Beasiswa Mahasiswa" sub={hasFilter?'Menampilkan data beasiswa sesuai filter yang dipilih.':'Pendataan beasiswa yang diterima oleh mahasiswa aktif TI UHO.'} action={<div className="inline-form">{pageIds.length>0&&<button type="button" className={'btn small '+(this.state.selectMode?'primary':'soft')} onClick={()=>this.setState(st=>({selectMode:!st.selectMode,selected:[]}))}>{this.state.selectMode?'Batal Pilih':'Pilih Banyak'}</button>}<button type="button" className="btn primary small" onClick={()=>this.openModal({creating:true,editing:null,formNim:'',formNama:''})}>+ Tambah Beasiswa</button></div>}>
    <HowToBox title="Cara menggunakan halaman Pendataan Beasiswa" steps={[
     ['Tambah atau Impor','Klik + Tambah Beasiswa untuk mengisi per mahasiswa (ketik NIM/Nama untuk isi otomatis), atau unggah file .csv sekaligus.'],
     ['Cari & saring','Gunakan kotak pencarian untuk mencari Nama, NIM, Nama Beasiswa, atau Penyelenggara, lalu klik Unduh Data jika perlu ekspor CSV.'],
    ]}/>
    <Form app={app} d={d} action="/beasiswa" method="get" cls="v8-filter-toolbar v71-toolbar-compact">
     <input type="hidden" name="p" value="1"/>
     {q.tahun&&<input type="hidden" name="tahun" value={q.tahun}/>}
     {q.status&&<input type="hidden" name="status" value={q.status}/>}
     {q.penyelenggara&&<input type="hidden" name="penyelenggara" value={q.penyelenggara}/>}
     <div className="v71-searchbar-strip" style={{marginBottom:0}}>
      <div className="v71-search-box">
       <div className="v71-search-input">
        <Icon name="search"/>
        <input id="bsw-search-q" name="q" value={this.state.qInput} onChange={e=>this.setState({qInput:e.target.value})} placeholder="Cari nama, NIM, nama beasiswa, atau penyelenggara..." autoComplete="off"/>
        {Boolean(this.state.qInput)&&<button type="button" className="v71-search-clear" aria-label="Bersihkan" onClick={()=>{this.setState({qInput:''});if(q.q)app.go(url('/beasiswa',{...q,q:'',p:1}));}}>✕</button>}
       </div>
      </div>
      <div className="v71-sort-compact">
       <ActionIcon name="sort"/>
       <Select name="sort" options={[['terbaru_desc','Tahun Menerima Terbaru'],['terbaru_asc','Tahun Menerima Terlama'],['nama_asc','Nama (A–Z)'],['nama_desc','Nama (Z–A)'],['nim_asc','NIM (A–Z)'],['nim_desc','NIM (Z–A)'],['besaran_desc','Besaran Tertinggi'],['besaran_asc','Besaran Terendah']]} value={sortVal} onChange={e=>e.currentTarget.form?.requestSubmit()}/>
      </div>
      <button className="btn primary small">Cari</button>
      {hasFilter&&<a className="btn soft small" href="/beasiswa">Reset</a>}
      <span className="v71-count-pill">{tb.rows?.length??0} Data</span>
     </div>
     <div className="v71-chip-list" style={{marginTop:2,alignItems:'center'}}>
      <small style={{alignSelf:'center',marginRight:4}}>Status:</small>
      <a className={'v71-chip-btn '+(!q.status?'active':'')} href={url('/beasiswa',{...q,status:'',p:1})}>Semua</a>
      <a className={'v71-chip-btn '+(q.status==='berjalan'?'active':'')} href={url('/beasiswa',{...q,status:q.status==='berjalan'?'':'berjalan',p:1})}>Masih Menerima</a>
      <a className={'v71-chip-btn '+(q.status==='selesai'?'active':'')} href={url('/beasiswa',{...q,status:q.status==='selesai'?'':'selesai',p:1})}>Sudah Selesai</a>
      {tb.years?.length>0&&<>
       <small style={{alignSelf:'center',margin:'0 4px 0 8px'}}>Tahun:</small>
       {tb.years.slice(0,6).map(y=><a key={y} className={'v71-chip-btn '+(String(q.tahun||'')===String(y)?'active':'')} href={url('/beasiswa',{...q,tahun:String(q.tahun||'')===String(y)?'':String(y),p:1})}>{y}</a>)}
      </>}
     </div>
    </Form>
    {(this.state.selectMode||this.state.selected.length>0)&&<div className="v71-bulk-bar" role="region" aria-label="Aksi data beasiswa terpilih">
     <div className="v71-bulk-info"><b>{this.state.selected.length?`${this.state.selected.length} data terpilih`:'Mode pilih banyak aktif'}</b></div>
     <div className="v71-bulk-actions">
      {this.state.selected.length>0&&<button type="button" className="btn v71-btn-danger small" onClick={confirmBulk}>Hapus Terpilih ({this.state.selected.length})</button>}
      <button type="button" className="btn soft small" onClick={()=>this.setState({selectMode:false,selected:[]})}>Batal</button>
     </div>
    </div>}
    <Table cls="v71-table-spacious v71-table-compact" head={[
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label="Pilih semua di halaman ini" disabled={!pageIds.length} checked={allPageChecked} onChange={togglePage}/></div>]:[]),
     'Nama','NIM','Nama Beasiswa','Penyelenggara','Tahun Menerima','Tahun Selesai','Besaran Beasiswa/Tahun (Rp)','Tindakan'
    ]} rows={(tb.table_rows||[]).map(r=>[
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label={'Pilih '+r.nama_beasiswa} checked={selSet.has(r.id)} onChange={()=>toggleOne(r.id)}/></div>]:[]),
     <div className="person"><span className="avatar">{String(r.nama_mahasiswa||'?')[0]}</span><b><a href={'/detail/'+r.nim}>{r.nama_mahasiswa}</a></b></div>,
     <span className="v71-nim-cell">{r.nim}</span>,
     <b>{r.nama_beasiswa}</b>,
     r.penyelenggara,
     <span className="v71-angk-tag">{r.tahun_mulai}</span>,
     r.tahun_selesai?<span className="v71-angk-tag">{r.tahun_selesai}</span>:<span className="muted">—</span>,
     <b>{formatRupiah(r.besaran_per_tahun)}</b>,
     <div className="v71-icon-aksi">
      <button type="button" className="btn soft small v71-icon-btn" title="Edit Data Beasiswa" aria-label={'Edit '+r.nama_beasiswa} onClick={()=>this.openModal({editing:r,creating:false,formNim:r.nim,formNama:r.nama_mahasiswa})}><ActionIcon name="edit"/></button>
      <button type="button" className="btn v71-btn-danger-soft small v71-icon-btn" title="Hapus Data Beasiswa" aria-label={'Hapus '+r.nama_beasiswa} onClick={()=>deleteOne(r)}><ActionIcon name="trash"/></button>
     </div>
    ])}/>
    <Paging d={{...d,pg:tb.pg||1,pages:tb.pages||1}}/>
   </Card>
   {(this.state.creating||ed)&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeModal()}}>
    <div className="v71-modal" key={ed?`edit-bsw-${ed.id}`:'create-bsw'}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>{ed?'Edit Data Beasiswa':'Tambah Data Beasiswa'}</small><h3>{ed?`${ed.nama_mahasiswa} (${ed.nim})`:'Input Penerima Beasiswa'}</h3></div><button type="button" className="btn soft small" onClick={this.closeModal}>Tutup ✕</button></div>
     {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
     <Form app={app} d={d} action="/beasiswa/save" cls="form-stack">
      <input type="hidden" name="mode" value={ed?'edit':'create'}/>
      {ed&&<input type="hidden" name="id" value={ed.id}/>}
      <BeasiswaFormFields row={ed} isStudent={false} nim={this.state.formNim} nama={this.state.formNama} onNimChange={v=>this.setState({formNim:v})} onNamaChange={v=>this.setState({formNama:v})} stuGroups={this.buildModalStudentGroups()}/>
      <div className="inline-form" style={{justifyContent:'flex-end'}}><button type="button" className="btn soft small" onClick={this.closeModal}>Batal</button><button className="btn primary">{ed?'Simpan Perubahan':'Simpan Beasiswa'}</button></div>
     </Form>
    </div>
   </div>}
  </>;
 }
}

export class Topic3StudentBeasiswa extends React.Component{
 constructor(props){
  super(props);
  this.state={editing:null};
 }
 componentDidUpdate(prev){
  if(prev.d!==this.props.d)this.setState({editing:null});
 }
 render(){
  const {app,d,ui}=this.props;const {Card,Table,Form}=ui;
  const tb=d.topic3_beasiswa||{nim:d.u?.ref||'',nama:d.display_name||'',rows:[]};
  const ed=this.state.editing;
  const delOne=r=>{
   const msg=`Hapus data beasiswa ${r.nama_beasiswa}?`;
   const go=()=>{const fd=new FormData();fd.append('csrf',d.csrf);app.submit('/beasiswa-saya/'+r.id+'/delete',fd);};
   if(app?.askConfirm)app.askConfirm(msg,go);else if(window.confirm(msg))go();
  };
  return <>
   <Card title="Catat Beasiswa yang Diterima" sub="Isi apabila Anda sedang atau pernah menerima beasiswa selama berkuliah di TI UHO.">
    {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
    <Form app={app} d={d} action="/beasiswa-saya/save" cls="form-stack">
     <input type="hidden" name="mode" value="create"/>
     <BeasiswaFormFields row={null} isStudent={true} nim={tb.nim} nama={tb.nama}/>
     <div><button className="btn primary">Simpan Data Beasiswa</button></div>
    </Form>
   </Card>
   <Card title={`Riwayat Beasiswa Saya (${tb.rows?.length??0})`}>
    {tb.rows?.length?<Table cls="v71-table-spacious v71-table-compact" head={['Nama Beasiswa','Penyelenggara','Tahun Menerima','Tahun Selesai','Besaran/Tahun (Rp)','Tindakan']} rows={tb.rows.map(r=>[
     <b>{r.nama_beasiswa}</b>,
     r.penyelenggara,
     <span className="v71-angk-tag">{r.tahun_mulai}</span>,
     r.tahun_selesai?<span className="v71-angk-tag">{r.tahun_selesai}</span>:<span className="muted">—</span>,
     <b>{formatRupiah(r.besaran_per_tahun)}</b>,
     <div className="v71-icon-aksi">
      <button type="button" className="btn soft small v71-icon-btn" title="Edit" aria-label={'Edit '+r.nama_beasiswa} onClick={()=>this.setState({editing:r})}><ActionIcon name="edit"/></button>
      <button type="button" className="btn v71-btn-danger-soft small v71-icon-btn" title="Hapus" aria-label={'Hapus '+r.nama_beasiswa} onClick={()=>delOne(r)}><ActionIcon name="trash"/></button>
     </div>
    ])}/>:<p className="muted">Belum ada data beasiswa yang tercatat.</p>}
   </Card>
   {ed&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.setState({editing:null})}}>
    <div className="v71-modal" key={`stu-edit-bsw-${ed.id}`}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>Edit Beasiswa Saya</small><h3>{ed.nama_beasiswa}</h3></div><button type="button" className="btn soft small" onClick={()=>this.setState({editing:null})}>Tutup ✕</button></div>
     <Form app={app} d={d} action="/beasiswa-saya/save" cls="form-stack">
      <input type="hidden" name="mode" value="edit"/>
      <input type="hidden" name="id" value={ed.id}/>
      <BeasiswaFormFields row={ed} isStudent={true} nim={tb.nim} nama={tb.nama}/>
      <div className="inline-form" style={{justifyContent:'flex-end'}}><button type="button" className="btn soft small" onClick={()=>this.setState({editing:null})}>Batal</button><button className="btn primary">Simpan Perubahan</button></div>
     </Form>
    </div>
   </div>}
  </>;
 }
}
