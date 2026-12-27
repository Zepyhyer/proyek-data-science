import React from 'react';
import { InviteBox } from './MinatPortalView';

const CAPAIAN_OPTS=['Juara 1','Juara 2','Juara 3','Juara Harapan','Juara Favorit','Finalis'];

function AdminPrestasiFields({Select,row,jenjang,onJenjangChange,role}){
 const isSma=jenjang==='Saat SMA';
 const statusOpts=role==='kajur'?['Terverifikasi Kajur','Menunggu Verifikasi Kajur','Terverifikasi Admin Prodi','Ditolak']:['Terverifikasi Admin Prodi','Menunggu Verifikasi Kajur','Ditolak'];
 return <div className="v71-form-grid">
  <label>NIM<input name="nim" required maxLength={32} defaultValue={row?.nim||''} placeholder="Contoh: E1E127001"/></label>
  <label>Nama Mahasiswa<input name="nama_mahasiswa" required maxLength={160} defaultValue={row?.nama_mahasiswa||''} placeholder="Nama lengkap"/></label>
  <label>Angkatan<input name="angkatan" type="number" min={2018} max={2035} required defaultValue={row?.angkatan||2026}/></label>
  <label>No. HP / WhatsApp (opsional)<input name="no_hp" maxLength={30} defaultValue={row?.no_hp||''} placeholder="08xxxxxxxxxx"/></label>
  <label>Jenjang Prestasi<select name="jenjang_prestasi" value={jenjang} onChange={e=>onJenjangChange(e.target.value)}><option value="Saat Kuliah">Saat Kuliah</option><option value="Saat SMA">Saat SMA</option></select></label>
  <label>Semester saat kejadian{isSma?<input type="number" name="semester" value="0" readOnly/>:<input name="semester" type="number" min="1" max="20" defaultValue={row?.semester&&Number(row.semester)>0?row.semester:1} required/>}</label>
  <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value={row?.jenis_prestasi||'Akademik'}/></label>
  <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value={row?.tingkat||'Nasional'}/></label>
  <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required defaultValue={row?.nama_kegiatan||''} placeholder="Nama lomba atau kejuaraan"/></label>
  <label>Tempat / Penyelenggara<input name="tempat_pelaksanaan" required defaultValue={row?.tempat_pelaksanaan||''} placeholder="Lokasi atau penyelenggara"/></label>
  <label>Waktu Kegiatan<input name="waktu_kegiatan" required defaultValue={row?.waktu_kegiatan||'2026'} placeholder="YYYY-MM-DD atau 2026"/></label>
  <label>Capaian Prestasi<Select name="prestasi_diraih" options={CAPAIAN_OPTS} value={CAPAIAN_OPTS.includes(row?.prestasi_diraih)?row.prestasi_diraih:'Juara 1'}/></label>
  <label>Nama Pembimbing<input name="nama_pembimbing" defaultValue={row?.nama_pembimbing||''} placeholder="Nama dosen/guru pembimbing"/></label>
  <label>Status Verifikasi<Select name="status_verifikasi" options={statusOpts} value={row?.status_verifikasi||(role==='kajur'?'Terverifikasi Kajur':'Terverifikasi Admin Prodi')}/></label>
  <label>Catatan Verifikasi<input name="catatan_verifikasi" defaultValue={row?.catatan_verifikasi||''} placeholder="Opsional"/></label>
  <label>Tautan Bukti Publikasi (URL)<input type="url" name="link_bukti_keikutsertaan" defaultValue={row?.bukti_keikutsertaan?.startsWith('http')?row.bukti_keikutsertaan:''} placeholder="https://..."/></label>
  <label>Unggah Bukti Kegiatan (PDF/Gambar)<input type="file" name="file_bukti_keikutsertaan" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
  <label>Surat Tugas Pembimbing (PDF/Gambar)<input type="file" name="file_surat_tugas" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
  <label>Sertifikat / Piagam (PDF/Gambar)<input type="file" name="file_sertifikat" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
 </div>;
}

export class Topic3KajurPrestasi extends React.Component{
 constructor(props){super(props);this.state={creating:false,editing:null,createJenjang:'Saat Kuliah',editJenjang:'Saat Kuliah'};}
 onKey=e=>{if(e.key==='Escape'&&(this.state.creating||this.state.editing))this.closeModal();}
 componentDidMount(){window.addEventListener('keydown',this.onKey);}
 componentWillUnmount(){window.removeEventListener('keydown',this.onKey);}
 closeModal=()=>{this.props.app?.setState?.({error:'',actionError:''});this.setState({creating:false,editing:null});}
 openModal=st=>{this.props.app?.setState?.({error:'',actionError:''});this.setState(st);}
 componentDidUpdate(prev){if(prev.d!==this.props.d&&(this.state.creating||this.state.editing))this.setState({creating:false,editing:null});}
 render(){
  const {app,d,ui}=this.props;const {Card,Stat,Table,Select,Form,Paging,Icon,url}=ui;
  const tp=d.topic3_prestasi||{rows:[],table_rows:[],years:[]};const q=d.query||{};const ed=this.state.editing;
  return <>
   <div className="stats">
    <Stat name="Total Laporan" v={tp.total} icon="cap"/>
    <Stat name="Menunggu Verifikasi" v={tp.menunggu} icon="clock" color="gold"/>
    <Stat name="Terverifikasi" v={tp.terverifikasi} icon="check" color="green"/>
    <Stat name="Ditolak" v={tp.ditolak} icon="alert" color="red"/>
   </div>
   <InviteBox app={app} d={d} invites={tp.invites||[]} mode="prestasi" ui={ui}/>
   <Card title="Verifikasi Laporan Prestasi" sub="Periksa berkas bukti, kelola data, atau impor CSV prestasi. Prestasi kuliah semester 1–4 yang terverifikasi otomatis memperbarui estimasi lama studi." action={<div className="inline-form"><a className="btn soft small" href="/api/prestasi-bukti/template-csv" download>Template</a><a className="btn soft small" href={url('/prestasi-bukti/export',q)} download><Icon name="download"/> CSV Prestasi</a><button type="button" className="btn primary small" onClick={()=>this.openModal({creating:true,editing:null,createJenjang:'Saat Kuliah'})}>+ Tambah Prestasi</button></div>}>
    <details className="v75-details" style={{marginBottom:12}}>
     <summary className="btn soft small"><Icon name="download"/> Import CSV</summary>
     <div style={{marginTop:10}}>
      <Form app={app} d={d} action="/prestasi-bukti/import-csv" multipart={true} cls="filterbar">
       <input type="file" name="file" accept=".csv" required style={{flex:1}}/>
       <button className="btn primary small"><Icon name="download"/> Upload CSV</button>
      </Form>
      <small>Kolom wajib: <code>nim, nama_kegiatan, prestasi_diraih</code>. Kolom opsional: <code>nama_mahasiswa, angkatan, semester, jenjang_prestasi, jenis_prestasi, tingkat, tempat_pelaksanaan, waktu_kegiatan, nama_pembimbing, bukti_keikutsertaan, status_verifikasi</code>.</small>
     </div>
    </details>
    <div className="v71-chip-list" style={{marginBottom:12}}>
     <a className={'v71-chip-btn '+(!q.status?'active':'')} href={url('/prestasi-detail',{...q,status:'',p:1})}>Semua ({tp.total})</a>
     <a className={'v71-chip-btn '+(q.status==='Menunggu Verifikasi Kajur'?'active':'')} href={url('/prestasi-detail',{...q,status:'Menunggu Verifikasi Kajur',p:1})}>Menunggu Verifikasi ({tp.menunggu})</a>
     <a className={'v71-chip-btn '+(q.status==='Terverifikasi'?'active':'')} href={url('/prestasi-detail',{...q,status:'Terverifikasi',p:1})}>Terverifikasi ({tp.terverifikasi})</a>
     <a className={'v71-chip-btn '+(q.status==='Ditolak'?'active':'')} href={url('/prestasi-detail',{...q,status:'Ditolak',p:1})}>Ditolak ({tp.ditolak})</a>
    </div>
    <Form app={app} d={d} action="/prestasi-detail" method="get" cls="v8-filter-toolbar">
     <div className="v71-filters" style={{margin:0}}>
      <label className="v71-search-field"><span>Cari prestasi / NIM / pembimbing</span><div className="v71-search-input"><Icon name="search"/><input name="q" defaultValue={q.q||''} placeholder="Nama kegiatan, mahasiswa, atau NIM"/></div></label>
      <label className="v71-filter-field"><span>Tahun</span><Select name="tahun" options={tp.years||[]} value={q.tahun} all="Semua tahun" onChange={e=>e.currentTarget.form?.requestSubmit()}/></label>
      <label className="v71-filter-field"><span>Jenjang</span><Select name="jenjang" options={['Saat Kuliah','Saat SMA']} value={q.jenjang} all="Semua jenjang" onChange={e=>e.currentTarget.form?.requestSubmit()}/></label>
      <label className="v71-filter-field"><span>Tingkat</span><Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value={q.tingkat} all="Semua tingkat" onChange={e=>e.currentTarget.form?.requestSubmit()}/></label>
      <label className="v71-filter-field"><span>Status</span><Select name="status" options={['Menunggu Verifikasi Kajur','Terverifikasi Admin Prodi','Terverifikasi Kajur','Ditolak']} value={q.status} all="Semua status" onChange={e=>e.currentTarget.form?.requestSubmit()}/></label>
      <div className="v8-filter-actions"><button className="btn primary">Terapkan</button>{Boolean(q.q||q.tahun||q.jenjang||q.tingkat||q.status)&&<a className="btn soft" href="/prestasi-detail">Reset</a>}</div>
     </div>
    </Form>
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
      <div className="inline-form" style={{gap:6}}>
       <button type="button" className="btn soft small" onClick={()=>this.openModal({editing:r,creating:false,editJenjang:r.jenjang_prestasi||'Saat Kuliah'})}>Edit</button>
       <Form app={app} d={d} action={'/prestasi-bukti/'+r.id+'/admin-delete'} confirm={'Hapus data prestasi #'+r.id+' ('+r.nama_kegiatan+')?'} style={{margin:0}}><button className="btn soft small">Hapus</button></Form>
       <a className="btn soft small" href={'/detail/'+r.nim}>Profil</a>
      </div>
     </div>
    ]})}/>
    <Paging d={{...d,pg:tp.pg,pages:tp.pages}}/>
   </Card>
   {(this.state.creating||ed)&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeModal()}}>
    <div className="v71-modal" key={ed?'ed-'+ed.id:'create-prestasi'}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>{ed?'Edit Data Prestasi #'+ed.id:'Tambah Laporan Prestasi'}</small><h3>{ed?ed.nama_kegiatan:'Input Data Prestasi Mahasiswa'}</h3></div><button type="button" className="btn soft small" onClick={this.closeModal}>Tutup ✕</button></div>
     {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
     <Form app={app} d={d} action={ed?'/prestasi-bukti/'+ed.id+'/admin-edit':'/prestasi-bukti/admin/create'} multipart={true} cls="form-stack">
      <AdminPrestasiFields Select={Select} row={ed} jenjang={ed?this.state.editJenjang:this.state.createJenjang} onJenjangChange={v=>this.setState(ed?{editJenjang:v}:{createJenjang:v})} role={d.u.role}/>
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
      <label>Nama Mahasiswa<input name="student_name" readOnly value={t3.nama||''}/></label>
      <label>NIM<input name="student_nim" readOnly value={t3.nim||''}/></label>
      <label>No. HP / WhatsApp<input name="no_hp" required defaultValue={t3.minat?.no_hp||''} placeholder="Nomor WhatsApp"/></label>
      <label>Jenjang Prestasi<select name="jenjang_prestasi" value={this.state.jenjang} onChange={e=>this.setState({jenjang:e.target.value})}><option value="Saat Kuliah">Saat Kuliah</option><option value="Saat SMA">Saat SMA</option></select></label>
      <label>Semester saat kejadian{isSma?<><input type="number" name="semester" value="0" readOnly/><small>Prestasi SMA otomatis tercatat sebagai semester 0.</small></>:<input name="semester" type="number" min="1" max="20" defaultValue="1" required/>}</label>
      <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value="Akademik"/></label>
      <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value="Nasional"/></label>
      <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required placeholder="Nama kompetisi"/></label>
      <label>Tempat Pelaksanaan<input name="tempat_pelaksanaan" required placeholder="Lokasi atau daring"/></label>
      <label>Waktu Kegiatan<input type="date" name="waktu_kegiatan" required/></label>
      <label>Capaian Prestasi<Select name="prestasi_diraih" options={CAPAIAN_OPTS} value="Juara 1"/></label>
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
