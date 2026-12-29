import React from 'react';
import { InviteBox, SearchSuggest } from './MinatPortalView';

const CAPAIAN_OPTS=['Juara 1','Juara 2','Juara 3','Juara Harapan','Juara Favorit','Finalis'];

function AdminPrestasiFields({Select,row,jenjang,onJenjangChange,role,nim,nama,angkatan,onNimChange,onNamaChange,onAngkatanChange,stuGroups}){
 const isSma=jenjang==='Saat SMA';
 const isMgr=['admin','kajur'].includes(role);
 const statusOpts=isMgr?['Terverifikasi Kajur','Menunggu Verifikasi Kajur','Terverifikasi Admin Prodi','Ditolak']:['Terverifikasi Admin Prodi','Menunggu Verifikasi Kajur','Ditolak'];
 return <div className="v71-form-grid">
  <div className="v71-form-sec span-2">1. Identitas Mahasiswa</div>
  <div className="v71-search-field">
   <label htmlFor="prs-modal-nim">NIM{!row&&' (ketik NIM/nama untuk isi otomatis)'}</label>
   <SearchSuggest id="prs-modal-nim" name="nim" required maxLength={32} value={nim} onChange={onNimChange} placeholder="Contoh: E1E127001" groups={stuGroups} onSelectItem={it=>{onNimChange(it.nim);onNamaChange(it.nama);onAngkatanChange(it.angkatan);}}/>
  </div>
  <label>Nama Mahasiswa<input name="nama_mahasiswa" required maxLength={160} value={nama} onChange={e=>onNamaChange(e.target.value)} placeholder="Nama lengkap"/></label>
  <label>Angkatan<input name="angkatan" type="number" min={2018} max={2035} required value={angkatan} onChange={e=>onAngkatanChange(e.target.value)}/></label>
  <label>No. HP / WhatsApp (opsional)<input name="no_hp" maxLength={30} defaultValue={row?.no_hp||''} placeholder="08xxxxxxxxxx"/></label>
  <div className="v71-form-sec span-2">2. Detail Prestasi &amp; Verifikasi</div>
  <label>Jenjang Prestasi<select name="jenjang_prestasi" value={jenjang} onChange={e=>onJenjangChange(e.target.value)}><option value="Saat Kuliah">Saat Kuliah</option><option value="Saat SMA">Saat SMA</option></select></label>
  <label>Semester saat kejadian{isSma?<input type="number" name="semester" value="0" readOnly/>:<input name="semester" type="number" min="1" max="20" defaultValue={row?.semester&&Number(row.semester)>0?row.semester:1} required/>}</label>
  <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value={row?.jenis_prestasi||'Akademik'}/></label>
  <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value={row?.tingkat||'Nasional'}/></label>
  <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required defaultValue={row?.nama_kegiatan||''} placeholder="Nama lomba atau kejuaraan"/></label>
  <label>Tempat / Penyelenggara<input name="tempat_pelaksanaan" required defaultValue={row?.tempat_pelaksanaan||''} placeholder="Lokasi atau penyelenggara"/></label>
  <label>Waktu Kegiatan<input name="waktu_kegiatan" required defaultValue={row?.waktu_kegiatan||'2026'} placeholder="YYYY-MM-DD atau 2026"/></label>
  <label>Capaian Prestasi<Select name="prestasi_diraih" options={CAPAIAN_OPTS} value={CAPAIAN_OPTS.includes(row?.prestasi_diraih)?row.prestasi_diraih:'Juara 1'}/></label>
  <label>Nama Pembimbing<input name="nama_pembimbing" defaultValue={row?.nama_pembimbing||''} placeholder="Nama dosen/guru pembimbing"/></label>
  <label>Status Verifikasi<Select name="status_verifikasi" options={statusOpts} value={row?.status_verifikasi||(isMgr?'Terverifikasi Kajur':'Terverifikasi Admin Prodi')}/></label>
  <label>Catatan Verifikasi<input name="catatan_verifikasi" defaultValue={row?.catatan_verifikasi||''} placeholder="Opsional"/></label>
  <div className="v71-form-sec span-2">3. Berkas Pendukung (Opsional / Tautan)</div>
  <label>Tautan Bukti Publikasi (URL)<input type="url" name="link_bukti_keikutsertaan" defaultValue={row?.bukti_keikutsertaan?.startsWith('http')?row.bukti_keikutsertaan:''} placeholder="https://..."/></label>
  <label>Unggah Bukti Kegiatan (PDF/Gambar)<input type="file" name="file_bukti_keikutsertaan" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
  <label>Surat Tugas Pembimbing (PDF/Gambar)<input type="file" name="file_surat_tugas" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
  <label>Sertifikat / Piagam (PDF/Gambar)<input type="file" name="file_sertifikat" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
 </div>;
}

export class Topic3KajurPrestasi extends React.Component{
 constructor(props){
  super(props);
  this.state={creating:false,editing:null,createJenjang:'Saat Kuliah',editJenjang:'Saat Kuliah',qInput:props.d?.query?.q||'',selected:[],selectAllFiltered:false,formNim:'',formNama:'',formAngkatan:2026};
 }
 onKey=e=>{if(e.key==='Escape'&&(this.state.creating||this.state.editing))this.closeModal();}
 componentDidMount(){window.addEventListener('keydown',this.onKey);}
 componentWillUnmount(){window.removeEventListener('keydown',this.onKey);}
 closeModal=()=>{this.props.app?.setState?.({error:'',actionError:''});this.setState({creating:false,editing:null});}
 openModal=st=>{this.props.app?.setState?.({error:'',actionError:''});this.setState(st);}
 componentDidUpdate(prev){
  if(prev.d!==this.props.d){
   this.setState({creating:false,editing:null,selected:[],selectAllFiltered:false,qInput:this.props.d?.query?.q||''});
  }
 }
 buildSuggestGroups=()=>{
  const qRaw=String(this.state.qInput||'').trim().toLowerCase();
  if(!qRaw)return [];
  const tp=this.props.d?.topic3_prestasi||{};
  const mhs=(tp.suggest_students||[]).filter(s=>`${s.nim} ${s.nama}`.toLowerCase().includes(qRaw)&&Number(s.count||0)>0).slice(0,4).map(s=>({
   key:'pm-'+s.nim,kind:'q',val:s.nim,label:s.nama,sub:`${s.nim} · Angkatan ${s.angkatan}`,badge:`${s.count} laporan`,badgeTone:'neutral',
  }));
  const acts=(tp.suggest_activities||[]).filter(a=>`${a.nama_kegiatan} ${a.tingkat} ${a.tahun}`.toLowerCase().includes(qRaw)).slice(0,3).map(a=>({
   key:'pa-'+a.nama_kegiatan,kind:'q',val:a.nama_kegiatan,label:a.nama_kegiatan,sub:`${a.tingkat} · ${a.tahun} · ${a.count} peserta`,badge:'Kegiatan',badgeTone:'pending',
  }));
  const advs=(tp.suggest_advisors||[]).filter(a=>a.nama.toLowerCase().includes(qRaw)).slice(0,3).map(a=>({
   key:'padv-'+a.nama,kind:'q',val:a.nama,label:a.nama,sub:`${a.count} prestasi dibimbing`,badge:'Pembimbing',badgeTone:'neutral',
  }));
  return [{title:'Mahasiswa Pelapor',items:mhs},{title:'Kegiatan / Kompetisi',items:acts},{title:'Pembimbing',items:advs}];
 }
 buildModalStudentGroups=()=>{
  const qRaw=String(this.state.formNim||'').trim().toLowerCase();
  if(!qRaw||this.state.editing)return [];
  const tp=this.props.d?.topic3_prestasi||{};
  const mhs=(tp.suggest_students||[]).filter(s=>`${s.nim} ${s.nama}`.toLowerCase().includes(qRaw)).slice(0,5).map(s=>({
   key:'pmpick-'+s.nim,nim:s.nim,nama:s.nama,angkatan:s.angkatan,label:s.nama,sub:`${s.nim} · Angkatan ${s.angkatan}`,badge:s.count?`${s.count} prestasi`:undefined,badgeTone:'neutral',
  }));
  return mhs.length?[{title:'Pilih Mahasiswa Terdaftar',items:mhs}]:[];
 }
 render(){
  const {app,d,ui}=this.props;const {Card,Stat,Table,Select,Form,Paging,Icon,url}=ui;
  const tp=d.topic3_prestasi||{rows:[],table_rows:[],years:[]};const q=d.query||{};const ed=this.state.editing;
  const hasFilter=Boolean(q.q||q.tahun||q.jenjang||q.tingkat||q.status);
  const pageIds=(tp.table_rows||[]).map(r=>r.id);
  const allFilteredIds=(tp.rows||[]).map(r=>r.id);
  const selSet=new Set(this.state.selected);
  const allPageChecked=pageIds.length>0&&pageIds.every(id=>this.state.selectAllFiltered||selSet.has(id));
  const targetIds=this.state.selectAllFiltered?allFilteredIds:this.state.selected;
  const togglePage=()=>{
   if(allPageChecked){this.setState({selected:[],selectAllFiltered:false});return;}
   this.setState({selected:[...new Set([...this.state.selected,...pageIds])],selectAllFiltered:false});
  };
  const toggleOne=id=>{
   if(this.state.selectAllFiltered){this.setState({selected:allFilteredIds.filter(x=>x!==id),selectAllFiltered:false});return;}
   this.setState(st=>({selected:st.selected.includes(id)?st.selected.filter(x=>x!==id):[...st.selected,id]}));
  };
  const confirmBulkDelete=()=>{
   if(!targetIds.length)return;
   const goDel=()=>{const fd=new FormData();fd.append('csrf',d.csrf);fd.append('ids',targetIds.join(','));this.setState({selected:[],selectAllFiltered:false});app.submit('/prestasi-bukti/admin-bulk-delete',fd);};
   const msg=`Hapus ${targetIds.length} data prestasi yang dipilih? Data yang sudah tersinkron ke prediksi juga akan dibersihkan.`;
   if(app?.askConfirm)app.askConfirm(msg,goDel);else if(window.confirm(msg))goDel();
  };
  return <>
   <div className="stats">
    <Stat name="Total Laporan" v={tp.total} icon="cap"/>
    <Stat name="Menunggu Verifikasi" v={tp.menunggu} icon="clock" color="gold"/>
    <Stat name="Terverifikasi" v={tp.terverifikasi} icon="check" color="green"/>
    <Stat name="Ditolak" v={tp.ditolak} icon="alert" color="red"/>
   </div>
   <div className="two-col">
    <InviteBox app={app} d={d} invites={tp.invites||[]} mode="prestasi" ui={ui}/>
    <Card title="Ekspor &amp; Impor Data Prestasi" sub="Kolom wajib: nim, nama_kegiatan, prestasi_diraih. Kolom opsional lainnya ikut dibaca otomatis." action={<div className="inline-form"><a className="btn soft small" href="/api/prestasi-bukti/template-csv" download>Template</a><a className="btn primary small" href={url('/prestasi-bukti/export',q)} download><Icon name="download"/> CSV Prestasi</a></div>}>
     <Form app={app} d={d} action="/prestasi-bukti/import-csv" multipart={true} cls="form-stack">
      <label>File CSV data prestasi<input type="file" name="file" accept=".csv" required/></label>
      <div className="inline-form"><button className="btn primary"><Icon name="download"/> Import CSV</button></div>
     </Form>
    </Card>
   </div>
   <Card title={'Verifikasi Laporan Prestasi ('+(tp.rows?.length??0)+' dari '+tp.total+')'} sub="Periksa berkas bukti atau kelola laporan prestasi. Prestasi kuliah semester 1–4 yang terverifikasi otomatis masuk ke estimasi kelulusan." action={<div className="inline-form">{hasFilter&&<a className="btn soft small" href="/prestasi-detail">Reset Filter</a>}<button type="button" className="btn primary small" onClick={()=>this.openModal({creating:true,editing:null,createJenjang:'Saat Kuliah',formNim:'',formNama:'',formAngkatan:2026})}>+ Tambah Prestasi</button></div>}>
    <div className="v71-chip-list" style={{marginBottom:12}}>
     <a className={'v71-chip-btn '+(!q.status?'active':'')} href={url('/prestasi-detail',{...q,status:'',p:1})}>Semua ({tp.total})</a>
     <a className={'v71-chip-btn '+(q.status==='Menunggu Verifikasi Kajur'?'active':'')} href={url('/prestasi-detail',{...q,status:'Menunggu Verifikasi Kajur',p:1})}>Menunggu Verifikasi ({tp.menunggu})</a>
     <a className={'v71-chip-btn '+(q.status==='Terverifikasi'?'active':'')} href={url('/prestasi-detail',{...q,status:'Terverifikasi',p:1})}>Terverifikasi ({tp.terverifikasi})</a>
     <a className={'v71-chip-btn '+(q.status==='Ditolak'?'active':'')} href={url('/prestasi-detail',{...q,status:'Ditolak',p:1})}>Ditolak ({tp.ditolak})</a>
    </div>
    <Form app={app} d={d} action="/prestasi-detail" method="get" cls="v8-filter-toolbar">
     <div className="v71-filters" style={{margin:0}}>
      <div className="v71-search-field">
       <label htmlFor="prs-search-q">Cari prestasi / NIM / pembimbing</label>
       <SearchSuggest id="prs-search-q" name="q" value={this.state.qInput} onChange={v=>this.setState({qInput:v})} onClear={()=>{if(q.q)app.go(url('/prestasi-detail',{...q,q:'',p:1}));}} placeholder="Ketik nama kegiatan, mahasiswa, atau NIM..." groups={this.buildSuggestGroups()} Icon={Icon} onSelectItem={it=>app.go(url('/prestasi-detail',{...q,q:it.val,p:1}))}/>
      </div>
      <label className="v71-filter-field"><span>Tahun</span><Select name="tahun" options={tp.years||[]} value={q.tahun} all="Semua tahun" onChange={e=>e.currentTarget.form?.requestSubmit()}/></label>
      <label className="v71-filter-field"><span>Jenjang</span><Select name="jenjang" options={['Saat Kuliah','Saat SMA']} value={q.jenjang} all="Semua jenjang" onChange={e=>e.currentTarget.form?.requestSubmit()}/></label>
      <label className="v71-filter-field"><span>Tingkat</span><Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value={q.tingkat} all="Semua tingkat" onChange={e=>e.currentTarget.form?.requestSubmit()}/></label>
      <label className="v71-filter-field"><span>Status</span><Select name="status" options={['Menunggu Verifikasi Kajur','Terverifikasi Admin Prodi','Terverifikasi Kajur','Ditolak']} value={q.status} all="Semua status" onChange={e=>e.currentTarget.form?.requestSubmit()}/></label>
      <div className="v8-filter-actions"><button className="btn primary">Terapkan</button></div>
     </div>
    </Form>
    {targetIds.length>0&&<div className="v71-bulk-bar" role="region" aria-label="Aksi data prestasi terpilih">
     <div className="v71-bulk-info">
      <b>{targetIds.length} data prestasi terpilih</b>
      {!this.state.selectAllFiltered&&allPageChecked&&allFilteredIds.length>pageIds.length&&<button type="button" className="btn soft small" onClick={()=>this.setState({selectAllFiltered:true})}>Pilih semua {allFilteredIds.length} data sesuai filter</button>}
      {this.state.selectAllFiltered&&<small>Semua data prestasi yang cocok dengan filter aktif telah dipilih.</small>}
     </div>
     <div className="v71-bulk-actions">
      <button type="button" className="btn v71-btn-danger small" onClick={confirmBulkDelete}>Hapus Terpilih ({targetIds.length})</button>
      <button type="button" className="btn soft small" onClick={()=>this.setState({selected:[],selectAllFiltered:false})}>Batal</button>
     </div>
    </div>}
    <Table cls="v71-table-spacious" head={[<div className="v71-check-cell"><input type="checkbox" aria-label="Pilih semua di halaman ini" disabled={!pageIds.length} checked={allPageChecked} onChange={togglePage}/></div>,'Mahasiswa','Kegiatan & Berkas','Jenjang & Tingkat','Capaian & Pembimbing','Status','Tindakan']} rows={(tp.table_rows||[]).map(r=>{const isVer=String(r.status_verifikasi||'').startsWith('Terverifikasi');const checked=this.state.selectAllFiltered||selSet.has(r.id);const fileChip=(f,lbl)=>f?(String(f).startsWith('contoh_')?<span className="pill neutral" style={{fontSize:11}}>{lbl} (Sampel)</span>:<a className="v71-chip" href={String(f).startsWith('http')?f:'/topic3-uploads/'+f} target="_blank" rel="noreferrer">{lbl}</a>):null;return [
     <div className="v71-check-cell"><input type="checkbox" aria-label={'Pilih prestasi '+r.nama_kegiatan} checked={checked} onChange={()=>toggleOne(r.id)}/></div>,
     <div className="person"><span className="avatar">{String(r.nama_mahasiswa||'?')[0]}</span><div><b><a href={'/detail/'+r.nim}>{r.nama_mahasiswa}</a></b><small>{r.nim} · Angk. {r.angkatan}</small>{r.wa_url&&<a className="v71-wa-btn" href={r.wa_url} target="_blank" rel="noreferrer">WA: {r.no_hp}</a>}</div></div>,
     <div><b>{r.nama_kegiatan}</b><small>{r.tempat_pelaksanaan} · {r.waktu_kegiatan}</small><div className="v71-chip-list">{fileChip(r.surat_tugas,'Surat Tugas')}{fileChip(r.bukti_keikutsertaan,'Bukti Kegiatan')}{fileChip(r.sertifikat,'Sertifikat')}</div></div>,
     <div><span className="pill pending">{r.jenjang_prestasi}</span><small>{r.jenis_prestasi} · {r.tingkat}</small>{r.semester!=null&&<small><b>{Number(r.semester)===0?'SMA (Sem 0)':`Kuliah Sem ${r.semester}`}{Number(r.semester)>=1&&Number(r.semester)<=4?' · Masuk Estimasi':''}</b></small>}</div>,
     <div><b>{r.prestasi_diraih}</b><small>{r.nama_pembimbing||'Tanpa pembimbing'}</small>{r.catatan_verifikasi&&<small>Catatan: {r.catatan_verifikasi}</small>}</div>,
     <span className={'pill '+(isVer?'success':r.status_verifikasi==='Ditolak'?'danger':'pending')}>{r.status_verifikasi}</span>,
     <div className="form-stack">
      <Form app={app} d={d} action={'/prestasi-bukti/'+r.id+'/verify'} cls="form-stack">
       <Select name="status" options={['admin','kajur'].includes(d.u.role)?['Terverifikasi Kajur','Ditolak','Menunggu Verifikasi Kajur']:['Terverifikasi Admin Prodi','Ditolak','Menunggu Verifikasi Kajur']} value={r.status_verifikasi}/>
       <input name="catatan" defaultValue={r.catatan_verifikasi||''} placeholder="Catatan verifikasi (opsional)" style={{minHeight:32,padding:'4px 8px',fontSize:11}}/>
       <button className="btn primary small">Simpan</button>
      </Form>
      <div className="v71-aksi-row">
       <button type="button" className="btn soft small" onClick={()=>this.openModal({editing:r,creating:false,editJenjang:r.jenjang_prestasi||'Saat Kuliah',formNim:r.nim,formNama:r.nama_mahasiswa,formAngkatan:r.angkatan})}>Edit</button>
       <Form app={app} d={d} action={'/prestasi-bukti/'+r.id+'/admin-delete'} confirm={'Hapus data prestasi #'+r.id+' ('+r.nama_kegiatan+')?'} style={{margin:0}}><button className="btn v71-btn-danger-soft small">Hapus</button></Form>
       <a className="btn soft small" href={'/detail/'+r.nim}>Profil</a>
      </div>
     </div>
    ];})}/>
    <Paging d={{...d,pg:tp.pg,pages:tp.pages}}/>
   </Card>
   {(this.state.creating||ed)&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeModal()}}>
    <div className="v71-modal" key={ed?'ed-'+ed.id:'create-prestasi'}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>{ed?'Edit Data Prestasi #'+ed.id:'Tambah Laporan Prestasi'}</small><h3>{ed?ed.nama_kegiatan:'Input Data Prestasi Mahasiswa'}</h3></div><button type="button" className="btn soft small" onClick={this.closeModal}>Tutup ✕</button></div>
     {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
     <Form app={app} d={d} action={ed?'/prestasi-bukti/'+ed.id+'/admin-edit':'/prestasi-bukti/admin/create'} multipart={true} cls="form-stack">
      <AdminPrestasiFields Select={Select} row={ed} jenjang={ed?this.state.editJenjang:this.state.createJenjang} onJenjangChange={v=>this.setState(ed?{editJenjang:v}:{createJenjang:v})} role={d.u.role} nim={this.state.formNim} nama={this.state.formNama} angkatan={this.state.formAngkatan} onNimChange={v=>this.setState({formNim:v})} onNamaChange={v=>this.setState({formNama:v})} onAngkatanChange={v=>this.setState({formAngkatan:v})} stuGroups={this.buildModalStudentGroups()}/>
      <div className="inline-form"><button className="btn primary">{ed?'Simpan Perubahan':'Simpan Prestasi'}</button><button type="button" className="btn soft" onClick={this.closeModal}>Batal</button></div>
     </Form>
    </div>
   </div>}
  </>;
 }
}

export class Topic3StudentPrestasi extends React.Component{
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
      <div className="v71-form-sec span-2">1. Identitas Mahasiswa</div>
      <label>Nama Mahasiswa<input name="student_name" readOnly value={t3.nama||''}/></label>
      <label>NIM<input name="student_nim" readOnly value={t3.nim||''}/></label>
      <label className="span-2">No. HP / WhatsApp<input name="no_hp" required defaultValue={t3.minat?.no_hp||''} placeholder="Nomor WhatsApp aktif"/></label>
      <div className="v71-form-sec span-2">2. Detail Kegiatan &amp; Capaian</div>
      <label>Jenjang Prestasi<select name="jenjang_prestasi" value={this.state.jenjang} onChange={e=>this.setState({jenjang:e.target.value})}><option value="Saat Kuliah">Saat Kuliah</option><option value="Saat SMA">Saat SMA</option></select></label>
      <label>Semester saat kejadian{isSma?<><input type="number" name="semester" value="0" readOnly/><small>Prestasi SMA otomatis tercatat sebagai semester 0.</small></>:<input name="semester" type="number" min="1" max="20" defaultValue="1" required/>}</label>
      <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value="Akademik"/></label>
      <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value="Nasional"/></label>
      <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required placeholder="Nama kompetisi"/></label>
      <label>Tempat Pelaksanaan<input name="tempat_pelaksanaan" required placeholder="Lokasi atau daring"/></label>
      <label>Waktu Kegiatan<input type="date" name="waktu_kegiatan" required/></label>
      <label>Capaian Prestasi<Select name="prestasi_diraih" options={CAPAIAN_OPTS} value="Juara 1"/></label>
      <label>Nama Pembimbing<input name="nama_pembimbing" required placeholder="Nama dosen/guru pembimbing"/></label>
      <div className="v71-form-sec span-2">3. Berkas Bukti (Opsional / Tautan)</div>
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
     locked?<small>Terkunci (Terverifikasi)</small>:<div className="v71-aksi-row"><button type="button" className="btn soft small" onClick={()=>this.setState({editing:r,editJenjang:r.jenjang_prestasi||'Saat Kuliah'})}>Edit</button><Form app={app} d={d} action={'/prestasi-bukti/'+r.id+'/delete'} confirm="Hapus laporan prestasi ini?"><button className="btn v71-btn-danger-soft small">Hapus</button></Form></div>
    ]})}/>
   </Card>
   {ed&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget){app?.setState?.({error:'',actionError:''});this.setState({editing:null})}}}>
    <div className="v71-modal" key={ed.id}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>Edit Laporan #{ed.id}</small><h3>{ed.nama_kegiatan}</h3></div><button type="button" className="btn soft small" onClick={()=>{app?.setState?.({error:'',actionError:''});this.setState({editing:null})}}>Tutup ✕</button></div>
     {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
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
       <label>Capaian Prestasi<Select name="prestasi_diraih" options={CAPAIAN_OPTS} value={CAPAIAN_OPTS.includes(ed.prestasi_diraih)?ed.prestasi_diraih:'Juara 1'}/></label>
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
