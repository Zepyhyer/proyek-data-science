import React from 'react';
import { InviteBox, SearchSuggest, ColumnFilterMenu, PrestasiBulletList, HowToBox, ActionIcon, ClearAllModal, formatJenjang } from './MinatPortalView';

const CAPAIAN_OPTS=['Juara 1','Juara 2','Juara 3','Juara Harapan','Juara Favorit','Finalis'];

function evidenceInfo(val){
 const s=String(val||'').trim();
 if(!s)return null;
 if(s.startsWith('contoh_'))return {kind:'sample',raw:s};
 if(s.startsWith('http://')||s.startsWith('https://')){
  return {kind:'link',url:s,shortLabel:s.includes('drive.google.com')?'Google Drive ↗':'Tautan ↗'};
 }
 const url='/topic3-uploads/'+encodeURIComponent(s);
 const dlUrl=url+'?download=1';
 if(/\.(png|jpe?g|webp|gif)$/i.test(s))return {kind:'image',url,dlUrl,raw:s};
 if(/\.pdf$/i.test(s))return {kind:'pdf',url,dlUrl,raw:s};
 return {kind:'file',url,dlUrl,raw:s};
}

function collectEvidenceList(r){
 const rawList=[
  ['Tautan Bukti',r?.tautan_bukti],
  ['Surat Tugas',r?.surat_tugas],
  ['Sertifikat',r?.sertifikat],
  ['Bukti Kegiatan',r?.bukti_keikutsertaan],
 ];
 const out=[];const seen=new Set();
 for(const [label,val] of rawList){
  const inf=evidenceInfo(val);
  if(!inf)continue;
  const key=inf.url||inf.raw||label;
  if(seen.has(key))continue;
  seen.add(key);
  out.push({label,info:inf});
 }
 return out;
}

function EvidencePreviewList({row}){
 const items=collectEvidenceList(row);
 if(!items.length)return <span className="muted">Belum ada berkas atau tautan bukti yang dilampirkan.</span>;
 return <div className="v71-bukti-grid">
  {items.map((it,idx)=>{const inf=it.info;return <div key={idx} className="v71-bukti-card">
   <div className="v71-bukti-head">
    <b>{it.label}</b>
    <div className="v71-bukti-actions">
     {inf.kind==='sample'&&<span className="pill neutral">Berkas Sampel</span>}
     {inf.kind==='link'&&<a className="btn primary small v71-action-btn" href={inf.url} target="_blank" rel="noreferrer">Buka {inf.shortLabel}</a>}
     {(inf.kind==='image'||inf.kind==='pdf'||inf.kind==='file')&&<>
      <a className="btn primary small v71-action-btn" href={inf.url} target="_blank" rel="noreferrer">Buka Tab Baru ↗</a>
      <a className="btn soft small v71-action-btn" href={inf.dlUrl} download>Unduh</a>
     </>}
    </div>
   </div>
   {inf.kind==='link'&&<div className="v71-bukti-url" title={inf.url}>{inf.url}</div>}
   {inf.kind==='image'&&<a href={inf.url} target="_blank" rel="noreferrer" title="Klik untuk ukuran penuh"><img className="v71-bukti-img" src={inf.url} alt={it.label}/></a>}
   {inf.kind==='pdf'&&<iframe className="v71-bukti-pdf" src={inf.url} title={it.label}/>}
  </div>;})}
 </div>;
}

function AdminPrestasiFields({Select,row,role,nim,nama,angkatan,onNimChange,onNamaChange,onAngkatanChange,stuGroups}){
 const isMgr=['admin','kajur'].includes(role);
 const statusOpts=isMgr?['Terverifikasi Kajur','Menunggu Verifikasi Kajur','Terverifikasi Admin Prodi','Ditolak']:['Terverifikasi Admin Prodi','Menunggu Verifikasi Kajur','Ditolak'];
 const defStatus=isMgr?'Terverifikasi Kajur':'Terverifikasi Admin Prodi';
 return <div className="v71-form-grid">
  <input type="hidden" name="jenjang_prestasi" value="Saat Kuliah"/>
  <div className="v71-form-sec span-2">1. Identitas Mahasiswa</div>
  <div className="v71-search-field">
   <label htmlFor="prs-modal-nim">NIM{!row&&' (ketik NIM/nama untuk isi otomatis)'}</label>
   <SearchSuggest id="prs-modal-nim" name="nim" required maxLength={32} value={nim} onChange={onNimChange} placeholder="Contoh: E1E127001" groups={stuGroups} onSelectItem={it=>{onNimChange(it.nim);onNamaChange(it.nama);onAngkatanChange(it.angkatan);}}/>
  </div>
  <label>Nama Mahasiswa<input name="nama_mahasiswa" required maxLength={160} value={nama} onChange={e=>onNamaChange(e.target.value)} placeholder="Nama lengkap"/></label>
  <label>Angkatan<input name="angkatan" type="number" min={2018} max={2035} required value={angkatan} onChange={e=>onAngkatanChange(e.target.value)}/></label>
  <label>No. HP / WhatsApp (opsional)<input name="no_hp" maxLength={30} defaultValue={row?.no_hp||''} placeholder="08xxxxxxxxxx"/></label>
  <div className="v71-form-sec span-2">2. Detail Prestasi Saat Kuliah &amp; Verifikasi</div>
  <label>Semester saat kejadian<input name="semester" type="number" min="1" max="20" defaultValue={row?.semester&&Number(row.semester)>0?row.semester:1} required/></label>
  <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value={row?.jenis_prestasi||'Akademik'}/></label>
  <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value={row?.tingkat||'Nasional'}/></label>
  <label>Capaian Prestasi<Select name="prestasi_diraih" options={CAPAIAN_OPTS} value={CAPAIAN_OPTS.includes(row?.prestasi_diraih)?row.prestasi_diraih:'Juara 1'}/></label>
  <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required defaultValue={row?.nama_kegiatan||''} placeholder="Nama lomba atau kejuaraan"/></label>
  <label>Tempat / Penyelenggara<input name="tempat_pelaksanaan" required defaultValue={row?.tempat_pelaksanaan||''} placeholder="Lokasi atau penyelenggara"/></label>
  <label>Waktu Kegiatan (Tahun &ge; Angkatan)<input name="waktu_kegiatan" required defaultValue={row?.waktu_kegiatan||'2026'} placeholder="YYYY-MM-DD atau 2026"/></label>
  <label className="span-2">Nama Pembimbing<input name="nama_pembimbing" defaultValue={row?.nama_pembimbing||''} placeholder="Nama dosen pembimbing"/></label>
  <label>Status Verifikasi<Select name="status_verifikasi" options={statusOpts} value={row?.status_verifikasi||defStatus}/></label>
  <label>Catatan Verifikasi<input name="catatan_verifikasi" defaultValue={row?.catatan_verifikasi||''} placeholder="Opsional"/></label>
  <div className="v71-form-sec span-2">3. Berkas Pendukung (Unggah PDF/Gambar &amp;/atau Tautan)</div>
  <label>Tautan Bukti (Google Drive / URL)<input type="url" name="link_bukti_keikutsertaan" defaultValue={row?.tautan_bukti||(row?.bukti_keikutsertaan?.startsWith('http')?row.bukti_keikutsertaan:'')} placeholder="https://..."/></label>
  <label>Unggah Bukti Kegiatan (PDF/Gambar)<input type="file" name="file_bukti_keikutsertaan" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
  <label>Surat Tugas Pembimbing (PDF/Gambar)<input type="file" name="file_surat_tugas" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
  <label>Sertifikat / Piagam (PDF/Gambar)<input type="file" name="file_sertifikat" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
 </div>;
}

export class Topic3KajurPrestasi extends React.Component{
 constructor(props){
  super(props);
  this.state={creating:false,editing:null,detail:null,studentModal:null,clearAllOpen:false,clearConfirm:'',createJenjang:'Saat Kuliah',editJenjang:'Saat Kuliah',qInput:props.d?.query?.q||'',selectMode:false,selected:[],selectAllFiltered:false,formNim:'',formNama:'',formAngkatan:2026,openColMenu:null,openActionMenu:null};
 }
 onKey=e=>{
  if(e.key!=='Escape')return;
  if(this.state.creating||this.state.editing||this.state.detail||this.state.clearAllOpen)this.closeModal();
  else if(this.state.studentModal)this.closeStudentModal();
 }
 componentDidMount(){window.addEventListener('keydown',this.onKey);}
 componentWillUnmount(){window.removeEventListener('keydown',this.onKey);}
 closeModal=()=>{this.props.app?.setState?.({error:'',actionError:''});this.setState({creating:false,editing:null,detail:null,clearAllOpen:false,clearConfirm:''});}
 closeStudentModal=()=>{this.props.app?.setState?.({error:'',actionError:''});this.setState({studentModal:null});}
 openModal=st=>{this.props.app?.setState?.({error:'',actionError:''});this.setState(st);}
 componentDidUpdate(prev){
  if(prev.d!==this.props.d){
   const sRows=this.props.d?.topic3_prestasi?.student_rows||[];
   const prevStu=this.state.studentModal;
   const nextStu=prevStu?sRows.find(s=>s.nim===prevStu.nim)||null:null;
   this.setState({creating:false,editing:null,detail:null,studentModal:nextStu,clearAllOpen:false,clearConfirm:'',selectMode:false,selected:[],selectAllFiltered:false,qInput:this.props.d?.query?.q||'',openColMenu:null,openActionMenu:null});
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
  const tp=d.topic3_prestasi||{rows:[],table_rows:[],student_rows:[],student_table_rows:[],years:[]};const q=d.query||{};const ed=this.state.editing;const det=this.state.detail;const stuMod=this.state.studentModal;
  const sortVal=q.sort||'menunggu_desc';
  const viewMode=tp.view_mode||'mahasiswa';
  const isMhsMode=viewMode==='mahasiswa';
  const hasFilter=Boolean(q.q||q.tahun||q.angkatan||q.jenjang||q.tingkat||q.status);
  const pageIds=isMhsMode?(tp.student_table_rows||[]).flatMap(s=>(s.reports||[]).map(x=>x.id)):(tp.table_rows||[]).map(r=>r.id);
  const allFilteredIds=(tp.rows||[]).map(r=>r.id);
  const selSet=new Set(this.state.selected);
  const allPageChecked=pageIds.length>0&&pageIds.every(id=>this.state.selectAllFiltered||selSet.has(id));
  const targetIds=this.state.selectAllFiltered?allFilteredIds:this.state.selected;
  const togglePage=()=>{
   if(allPageChecked){this.setState({selected:[],selectAllFiltered:false});return;}
   this.setState({selected:[...new Set([...this.state.selected,...pageIds])],selectAllFiltered:false});
  };
  const toggleGroup=ids=>{
   if(!ids.length)return;
   if(this.state.selectAllFiltered){const idSet=new Set(ids);this.setState({selected:allFilteredIds.filter(x=>!idSet.has(x)),selectAllFiltered:false});return;}
   const hasAll=ids.every(x=>selSet.has(x));
   this.setState(st=>({selected:hasAll?st.selected.filter(x=>!ids.includes(x)):[...new Set([...st.selected,...ids])]}));
  };
  const toggleOne=id=>toggleGroup([id]);
  const deleteOneReport=r=>{
   const msg='Hapus data prestasi #'+r.id+' ('+r.nama_kegiatan+')?';
   const go=()=>{const fd=new FormData();fd.append('csrf',d.csrf);app.submit('/prestasi-bukti/'+r.id+'/admin-delete',fd);};
   if(app?.askConfirm)app.askConfirm(msg,go);else if(window.confirm(msg))go();
  };
  const confirmBulkDelete=()=>{
   if(!targetIds.length)return;
   if(!hasFilter&&this.state.selectAllFiltered&&allFilteredIds.length>pageIds.length){
    this.openModal({clearAllOpen:true,clearConfirm:''});
    return;
   }
   const goDel=()=>{const fd=new FormData();fd.append('csrf',d.csrf);fd.append('ids',targetIds.join(','));this.setState({selected:[],selectAllFiltered:false});app.submit('/prestasi-bukti/admin-bulk-delete',fd);};
   const msg=`Hapus ${targetIds.length} data prestasi yang dipilih? Data yang sudah tersinkron ke prediksi juga akan dibersihkan.`;
   if(app?.askConfirm)app.askConfirm(msg,goDel);else if(window.confirm(msg))goDel();
  };
  const fileChip=(f,lbl)=>{
   const inf=evidenceInfo(f);
   if(!inf)return null;
   if(inf.kind==='sample')return <span className="pill neutral">{lbl} (Sampel)</span>;
   if(inf.kind==='link')return <a className="v71-chip" href={inf.url} target="_blank" rel="noreferrer">{lbl==='Bukti Kegiatan'?inf.shortLabel:lbl+' ↗'}</a>;
   return <a className="v71-chip" href={inf.url} target="_blank" rel="noreferrer">{lbl} ↗</a>;
  };
  const renderTableEvidence=(reps,onCheck,labelCtx='')=>{
   const all=(Array.isArray(reps)?reps:[reps]).flatMap(x=>collectEvidenceList(x));
   if(!all.length)return <span className="muted">—</span>;
   const sampleOnly=all.every(x=>x.info.kind==='sample');
   const tip=sampleOnly?`Lihat ${all.length} berkas sampel`:`Cek ${all.length} berkas bukti${labelCtx?` — ${labelCtx}`:''}`;
   return <button type="button" className="btn soft small v71-cek-btn" title={tip} aria-label={tip} onClick={onCheck}>
    <ActionIcon name="paperclip"/>
    <span>{sampleOnly?`Sampel (${all.length})`:`Cek (${all.length})`}</span>
   </button>;
  };
  const toggleColMenu=id=>this.setState({openColMenu:id,openActionMenu:null});
  const toggleActionMenu=id=>this.setState({openActionMenu:id,openColMenu:null});
  const mhsSections=[
   {title:'Urutkan Mahasiswa',items:[
    {label:'Nama A–Z',active:sortVal==='nama_asc',params:{sort:'nama_asc'}},
    {label:'Nama Z–A',active:sortVal==='nama_desc',params:{sort:'nama_desc'}},
   ]},
  ];
  const angkSections=[
   {title:'Filter Angkatan',items:[
    {label:'Semua angkatan',active:!q.angkatan,params:{angkatan:''}},
    ...(tp.cohorts||[]).map(y=>({label:'Angkatan '+y,active:String(q.angkatan||'')===String(y),params:{angkatan:String(y)}})),
   ]},
  ];
  const kegSections=[
   {title:'Urutkan Waktu',items:[
    {label:'Terbaru dulu',active:sortVal==='terbaru_desc',params:{sort:'terbaru_desc'}},
    {label:'Terlama dulu',active:sortVal==='terbaru_asc',params:{sort:'terbaru_asc'}},
   ]},
   {title:'Filter Tahun',items:[
    {label:'Semua tahun',active:!q.tahun,params:{tahun:''}},
    ...(tp.years||[]).map(y=>({label:'Tahun '+y,active:String(q.tahun||'')===String(y),params:{tahun:String(y)}})),
   ]},
  ];
  const jnjSections=[
   {title:'Urutkan Tingkat',items:[
    {label:'Internasional > Nasional > Provinsi > Lokal',active:sortVal==='tingkat_desc',params:{sort:'tingkat_desc'}},
    {label:'Tingkat terendah dulu',active:sortVal==='tingkat_asc',params:{sort:'tingkat_asc'}},
   ]},
   {title:'Filter Tingkat',items:[
    {label:'Semua tingkat',active:!q.tingkat,params:{tingkat:''}},
    ...['Internasional','Nasional','Provinsi','Lokal'].map(t=>({label:t,active:q.tingkat===t,params:{tingkat:t}})),
   ]},
  ];
  const stSections=[
   {title:'Urutkan Prioritas',items:[
    {label:'Menunggu dulu',active:sortVal==='menunggu_desc',params:{sort:'menunggu_desc'}},
    {label:'Sudah verifikasi dulu',active:sortVal==='menunggu_asc',params:{sort:'menunggu_asc'}},
   ]},
   {title:'Filter Status',items:[
    {label:'Semua status',active:!q.status,params:{status:''}},
    ...['Menunggu Verifikasi Kajur','Terverifikasi Kajur','Terverifikasi Admin Prodi','Ditolak'].map(s=>({label:s,active:q.status===s,params:{status:s}})),
   ]},
  ];
  const yc=tp.year_counts||[];
  const kpi=tp.kpi||{mhs_berprestasi:tp.kuliah_mhs_count??0,kuliah_total:tp.kuliah_total??0,juara_utama:tp.kuliah_podium??0,intl:tp.kuliah_intl??0,nasional:tp.kuliah_nasional??0,year_label:tp.latest_year,year_count:tp.latest_year_total??0,all_count:tp.total??0,menunggu:tp.menunggu??0,menunggu_kuliah:tp.menunggu_kuliah??0,menunggu_pra:tp.menunggu_pra??0};
  const cohorts=(tp.cohorts||[]).slice(0,6);
  return <>
   {cohorts.length>0&&<div className="v71-cohort-bar" role="region" aria-label="Pilih angkatan ringkasan prestasi">
    <small>Angkatan:</small>
    <a className={'v71-chip-btn '+(!q.angkatan?'active':'')} href={url('/prestasi-detail',{...q,angkatan:'',p:1})}>Semua</a>
    {cohorts.map(y=><a key={y} className={'v71-chip-btn '+(String(q.angkatan||'')===String(y)?'active':'')} href={url('/prestasi-detail',{...q,angkatan:String(q.angkatan||'')===String(y)?'':String(y),p:1})}>{y}</a>)}
   </div>}
   <div className="stats">
    <Stat name="Mahasiswa Berprestasi" v={kpi.mhs_berprestasi??0} icon="cap" sub={'Dari '+(kpi.kuliah_total??0)+' prestasi kuliah'}/>
    <Stat name="Juara 1, 2, dan 3" v={kpi.juara_utama??0} icon="target" color="green" sub={(kpi.intl??0)+' Internasional · '+(kpi.nasional??0)+' Nasional'}/>
    <Stat name={kpi.year_label?'Prestasi Tahun '+kpi.year_label:'Prestasi Terbaru'} v={kpi.year_count??0} icon="chart" color="green" sub={'Total semua tahun: '+(kpi.all_count??0)}/>
    <Stat name="Menunggu Verifikasi" v={kpi.menunggu??0} icon="clock" color={(kpi.menunggu??0)?'red':'green'} sub={(kpi.kuliah_ver??0)+' sudah terverifikasi'}/>
   </div>
   <div className="v71-strips">
    <Card cls="v71-strip-card" title="Ekspor &amp; Impor Data Prestasi" sub="Kolom wajib: nim, nama_kegiatan, prestasi_diraih. Kolom opsional lainnya ikut dibaca otomatis." action={<div className="inline-form"><a className="btn primary small" href={url('/prestasi-bukti/export',q)} download><Icon name="download"/> CSV Prestasi</a><a className="btn soft small" href="/api/prestasi-bukti/template-csv" download>Template CSV</a></div>}>
     <Form app={app} d={d} action="/prestasi-bukti/import-csv" multipart={true} cls="form-stack">
      <div className="v71-upload-zone">
       <div className="v71-upload-meta">
        <b>Pilih File CSV Data Prestasi</b>
        <small>Unggah file .csv untuk menambahkan laporan prestasi secara massal.</small>
       </div>
       <div className="v71-upload-ctrl">
        <input id="prs-import-file" aria-label="File CSV data prestasi" type="file" name="file" accept=".csv" required/>
        <button className="btn primary"><Icon name="download"/> Proses &amp; Impor</button>
       </div>
      </div>
     </Form>
    </Card>
    <InviteBox app={app} d={d} invites={tp.invites||[]} mode="prestasi" ui={ui}/>
   </div>
   <Card title="Verifikasi Berkas Prestasi (Saat Kuliah)" sub={hasFilter?'Menampilkan prestasi kuliah sesuai filter yang dipilih.':'Khusus prestasi selama berkuliah di TI UHO. Prestasi sebelum kuliah (SMP/SMA/umum) dikelola di menu Pemetaan Minat Bakat.'} action={<div className="inline-form">{allFilteredIds.length>0&&<button type="button" className={'btn small '+(this.state.selectMode?'primary':'soft')} onClick={()=>this.setState(st=>({selectMode:!st.selectMode,selected:[],selectAllFiltered:false}))}>{this.state.selectMode?'Batal Pilih':'Pilih Banyak'}</button>}<button type="button" className="btn primary small" onClick={()=>this.openModal({creating:true,editing:null,detail:null,studentModal:null,createJenjang:'Saat Kuliah',formNim:'',formNama:'',formAngkatan:2026})}>+ Tambah Prestasi</button></div>}>
    <HowToBox title="Cara menggunakan halaman Verifikasi Berkas Prestasi" steps={[
     ['Rekap Per Mahasiswa vs Per Laporan','Gunakan Per Mahasiswa untuk melihat seluruh prestasi mahasiswa dalam satu baris, atau Per Laporan untuk memeriksa antrean verifikasi.'],
     ['Pratinjau berkas bukti','Klik tautan pada kolom Berkas Bukti atau ikon Tindakan untuk melihat pratinjau langsung berkas PDF/gambar maupun Google Drive.'],
     ['Filter & urutkan di kolom','Klik judul kolom (Nama ▾, Angkatan ▾, Prestasi ▾, Tingkat ▾, Status ▾) untuk menyaring atau mengurutkan langsung.'],
     ['Hapus banyak','Klik Pilih Banyak di pojok kanan tabel untuk memunculkan kotak centang dan menghapus beberapa data sekaligus.'],
    ]}/>
    <Form app={app} d={d} action="/prestasi-detail" method="get" cls="v8-filter-toolbar v71-toolbar-compact">
     <input type="hidden" name="p" value="1"/>
     {q.view&&<input type="hidden" name="view" value={q.view}/>}
     {q.tahun&&<input type="hidden" name="tahun" value={q.tahun}/>}
     {q.angkatan&&<input type="hidden" name="angkatan" value={q.angkatan}/>}
     {q.jenjang&&<input type="hidden" name="jenjang" value={q.jenjang}/>}
     {q.tingkat&&<input type="hidden" name="tingkat" value={q.tingkat}/>}
     {q.status&&<input type="hidden" name="status" value={q.status}/>}
     <div className="v71-searchbar-strip" style={{marginBottom:0}}>
      <SearchSuggest id="prs-search-q" name="q" value={this.state.qInput} onChange={v=>this.setState({qInput:v})} onClear={()=>{if(q.q)app.go(url('/prestasi-detail',{...q,q:'',p:1}));}} placeholder="Cari nama kegiatan, mahasiswa, NIM, atau pembimbing..." groups={this.buildSuggestGroups()} Icon={Icon} onSelectItem={it=>app.go(url('/prestasi-detail',{...q,q:it.val,p:1}))}/>
      <div className="v71-sort-compact">
       <ActionIcon name="sort"/>
       <Select name="sort" options={[['menunggu_desc','Prioritas Verifikasi'],['menunggu_asc','Sudah Terverifikasi'],['terbaru_desc','Kegiatan Terbaru'],['terbaru_asc','Kegiatan Terlama'],['nama_asc','Nama (A–Z)'],['nama_desc','Nama (Z–A)'],['tingkat_desc','Tingkat Tertinggi'],['tingkat_asc','Tingkat Terendah']]} value={sortVal} onChange={e=>e.currentTarget.form?.requestSubmit()}/>
      </div>
      <button className="btn primary small">Cari</button>
      {hasFilter&&<a className="btn soft small" href="/prestasi-detail">Reset</a>}
      <div className="v71-view-switch" role="group" aria-label="Mode tampilan tabel prestasi">
       <a className={'v71-view-tab'+(isMhsMode?' active':'')} href={url('/prestasi-detail',{...q,view:'mahasiswa',p:1})}>Per Mahasiswa</a>
       <a className={'v71-view-tab'+(!isMhsMode?' active':'')} href={url('/prestasi-detail',{...q,view:'laporan',p:1})}>Per Laporan</a>
      </div>
      <span className="v71-count-pill">{isMhsMode?`${tp.student_rows?.length??0} Mhs · ${tp.rows?.length??0} Lap`:`${tp.rows?.length??0} Laporan`}</span>
     </div>
     <div className="v71-chip-list v71-status-chips" style={{marginTop:2}}>
      <a className={'v71-chip-btn '+(!q.status?'active':'')} href={url('/prestasi-detail',{...q,status:'',p:1})}>Semua</a>
      <a className={'v71-chip-btn '+(q.status==='Menunggu Verifikasi Kajur'?'active':'')} href={url('/prestasi-detail',{...q,status:'Menunggu Verifikasi Kajur',view:'laporan',p:1})}>Menunggu Verifikasi</a>
      <a className={'v71-chip-btn '+(q.status==='Terverifikasi'?'active':'')} href={url('/prestasi-detail',{...q,status:'Terverifikasi',p:1})}>Terverifikasi</a>
      <a className={'v71-chip-btn '+(q.status==='Ditolak'?'active':'')} href={url('/prestasi-detail',{...q,status:'Ditolak',p:1})}>Ditolak</a>
     </div>
     {yc.length>0&&<div className="v71-chip-list v71-chip-scroll-sm" style={{marginTop:2}}>
      <small style={{alignSelf:'center',marginRight:4}}>Per tahun:</small>
      <a className={'v71-chip-btn '+(!q.tahun?'active':'')} href={url('/prestasi-detail',{...q,tahun:'',p:1})}>Semua</a>
      {yc.map(it=><a key={it.year} className={'v71-chip-btn '+(String(q.tahun||'')===String(it.year)?'active':'')} href={url('/prestasi-detail',{...q,tahun:String(q.tahun||'')===String(it.year)?'':String(it.year),p:1})}>{it.year} ({it.total})</a>)}
     </div>}
    </Form>
    {(this.state.selectMode||targetIds.length>0)&&<div className="v71-bulk-bar" role="region" aria-label="Aksi data prestasi terpilih">
     <div className="v71-bulk-info">
      <b>{targetIds.length?`${targetIds.length} data prestasi terpilih`:'Mode pilih banyak aktif — centang baris untuk dihapus'}</b>
      {!this.state.selectAllFiltered&&allPageChecked&&allFilteredIds.length>pageIds.length&&<button type="button" className="btn soft small" onClick={()=>this.setState({selectAllFiltered:true})}>{hasFilter?`Pilih semua ${allFilteredIds.length} data sesuai filter`:`Pilih seluruh ${allFilteredIds.length} data`}</button>}
      {this.state.selectAllFiltered&&<small>{hasFilter?'Semua data prestasi yang cocok dengan filter aktif telah dipilih.':'Seluruh laporan prestasi di semua halaman telah dipilih.'}</small>}
     </div>
     <div className="v71-bulk-actions">
      {targetIds.length>0&&<button type="button" className="btn v71-btn-danger small" onClick={confirmBulkDelete}>Hapus Terpilih ({targetIds.length})</button>}
      <button type="button" className="btn soft small" onClick={()=>this.setState({selectMode:false,selected:[],selectAllFiltered:false})}>Batal</button>
     </div>
    </div>}
    {isMhsMode?<Table cls="v71-table-spacious v71-table-compact" head={[
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label="Pilih semua di halaman ini" disabled={!pageIds.length} checked={allPageChecked} onChange={togglePage}/></div>]:[]),
     <ColumnFilterMenu id="mhs" label="Nama" isOpen={this.state.openColMenu==='mhs'} onToggle={toggleColMenu} isFiltered={sortVal==='nama_asc'||sortVal==='nama_desc'} sections={mhsSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     'NIM',
     <ColumnFilterMenu id="angk" label="Angkatan" isOpen={this.state.openColMenu==='angk'} onToggle={toggleColMenu} isFiltered={Boolean(q.angkatan)} sections={angkSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="keg" label="Prestasi" isOpen={this.state.openColMenu==='keg'} onToggle={toggleColMenu} isFiltered={Boolean(q.tahun||sortVal==='terbaru_desc'||sortVal==='terbaru_asc')} sections={kegSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="jnj" label="Tingkat" isOpen={this.state.openColMenu==='jnj'} onToggle={toggleColMenu} isFiltered={Boolean(q.tingkat||sortVal==='tingkat_desc'||sortVal==='tingkat_asc')} sections={jnjSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     'Berkas Bukti',
     <ColumnFilterMenu id="st" label="Status" isOpen={this.state.openColMenu==='st'} onToggle={toggleColMenu} isFiltered={Boolean(q.status||sortVal==='menunggu_asc')} alignRight={true} sections={stSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     'Tindakan'
    ]} rows={(tp.student_table_rows||[]).map(r=>{const repIds=(r.reports||[]).map(x=>x.id);const checked=repIds.length>0&&(this.state.selectAllFiltered||repIds.every(id=>selSet.has(id)));const lat=r.latest||{};const statusPill=r.menunggu_count>0?['pending',r.menunggu_count===1&&r.total===1?'Menunggu':`Menunggu (${r.menunggu_count})`]:r.terverifikasi_count>0?['success','Terverifikasi']:['danger','Ditolak'];return [
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label={'Pilih semua prestasi '+r.nama_mahasiswa} checked={checked} onChange={()=>toggleGroup(repIds)}/></div>]:[]),
     <div className="person"><span className="avatar">{String(r.nama_mahasiswa||'?')[0]}</span><b><a href={'/detail/'+r.nim} title={r.nama_mahasiswa}>{r.nama_mahasiswa}</a></b></div>,
     <span className="v71-nim-cell">{r.nim}</span>,
     <span className="v71-angk-tag">{r.angkatan}</span>,
     <div style={{maxWidth:190}}>
      <span className="v71-clamp-1" title={lat.nama_kegiatan||''}><b>{lat.nama_kegiatan||'—'}</b></span>
      <small>{r.total} prestasi{lat.prestasi_diraih?` · ${lat.prestasi_diraih}`:''}</small>
     </div>,
     <div><b>{r.highest_tingkat||'—'}</b>{r.highest_year?<small>{r.highest_year}</small>:null}</div>,
     renderTableEvidence(r.reports||[],()=>this.openModal({studentModal:r}),r.nama_mahasiswa),
     <span className={'pill '+statusPill[0]}>{statusPill[1]}</span>,
     <div className="v71-icon-aksi">
      <button type="button" className={'btn small v71-trophy-btn '+(r.menunggu_count>0?'primary':'soft')} title={r.menunggu_count>0?`Periksa ${r.menunggu_count} prestasi menunggu verifikasi`:`Buka daftar ${r.total} prestasi mahasiswa`} aria-label={'Buka daftar prestasi '+r.nama_mahasiswa} onClick={()=>this.openModal({studentModal:r})}><ActionIcon name={r.menunggu_count>0?'doc_check':'trophy'}/><span>{r.total}</span></button>
     </div>
    ];})}/>:<Table cls="v71-table-spacious v71-table-compact" head={[
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label="Pilih semua di halaman ini" disabled={!pageIds.length} checked={allPageChecked} onChange={togglePage}/></div>]:[]),
     <ColumnFilterMenu id="mhs" label="Nama" isOpen={this.state.openColMenu==='mhs'} onToggle={toggleColMenu} isFiltered={sortVal==='nama_asc'||sortVal==='nama_desc'} sections={mhsSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     'NIM',
     <ColumnFilterMenu id="angk" label="Angkatan" isOpen={this.state.openColMenu==='angk'} onToggle={toggleColMenu} isFiltered={Boolean(q.angkatan)} sections={angkSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="keg" label="Kegiatan" isOpen={this.state.openColMenu==='keg'} onToggle={toggleColMenu} isFiltered={Boolean(q.tahun||sortVal==='terbaru_desc'||sortVal==='terbaru_asc')} sections={kegSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="jnj" label="Tingkat" isOpen={this.state.openColMenu==='jnj'} onToggle={toggleColMenu} isFiltered={Boolean(q.tingkat||sortVal==='tingkat_desc'||sortVal==='tingkat_asc')} sections={jnjSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     'Berkas Bukti',
     <ColumnFilterMenu id="st" label="Status" isOpen={this.state.openColMenu==='st'} onToggle={toggleColMenu} isFiltered={Boolean(q.status||sortVal==='menunggu_asc')} alignRight={true} sections={stSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     'Tindakan'
    ]} rows={(tp.table_rows||[]).map(r=>{const isVer=String(r.status_verifikasi||'').startsWith('Terverifikasi');const isMenunggu=String(r.status_verifikasi||'').startsWith('Menunggu');const checked=this.state.selectAllFiltered||selSet.has(r.id);const stLabel=isVer?'Terverifikasi':isMenunggu?'Menunggu':'Ditolak';return [
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label={'Pilih prestasi '+r.nama_kegiatan} checked={checked} onChange={()=>toggleOne(r.id)}/></div>]:[]),
     <div className="person"><span className="avatar">{String(r.nama_mahasiswa||'?')[0]}</span><b><a href={'/detail/'+r.nim} title={r.nama_mahasiswa}>{r.nama_mahasiswa}</a></b></div>,
     <span className="v71-nim-cell">{r.nim}</span>,
     <span className="v71-angk-tag">{r.angkatan}</span>,
     <div style={{maxWidth:185}}><span className="v71-clamp-1" title={r.nama_kegiatan||''}><b>{r.nama_kegiatan||'—'}</b></span><small>{r.prestasi_diraih}{r.waktu_kegiatan||r.tahun?` · ${r.waktu_kegiatan||r.tahun}`:''}</small></div>,
     <div><b>{r.tingkat}</b><small>{r.jenis_prestasi}{r.semester?` · Sem ${r.semester}`:''}</small></div>,
     renderTableEvidence(r,()=>this.openModal({detail:r,creating:false,editing:null}),r.nama_kegiatan),
     <span className={'pill '+(isVer?'success':isMenunggu?'pending':'danger')} title={r.status_verifikasi}>{stLabel}</span>,
     <div className="v71-icon-aksi">
      <button type="button" className={'btn small v71-icon-btn '+(isMenunggu?'primary':'soft')+(r.catatan_verifikasi?' has-note':'')} title={isMenunggu?'Periksa & Verifikasi Berkas':'Lihat Detail & Pratinjau Bukti'} aria-label={(isMenunggu?'Verifikasi ':'Detail ')+r.nama_kegiatan} onClick={()=>this.openModal({detail:r,creating:false,editing:null})}><ActionIcon name={isMenunggu?'doc_check':'doc_search'}/></button>
      <button type="button" className="btn soft small v71-icon-btn" title="Edit Prestasi" aria-label={'Edit '+r.nama_kegiatan} onClick={()=>this.openModal({editing:r,creating:false,detail:null,editJenjang:'Saat Kuliah',formNim:r.nim,formNama:r.nama_mahasiswa,formAngkatan:r.angkatan})}><ActionIcon name="edit"/></button>
      <button type="button" className="btn v71-btn-danger-soft small v71-icon-btn" title="Hapus Prestasi" aria-label={'Hapus '+r.nama_kegiatan} onClick={()=>deleteOneReport(r)}><ActionIcon name="trash"/></button>
     </div>
    ];})}/>}
    <Paging d={{...d,pg:isMhsMode?(tp.student_pg||1):tp.pg,pages:isMhsMode?(tp.student_pages||1):tp.pages}}/>
   </Card>
   {stuMod&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeStudentModal()}}>
    <div className="v71-modal" key={'stu-'+stuMod.nim}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>{stuMod.nim} · Angkatan {stuMod.angkatan}{stuMod.no_hp?` · WA: ${stuMod.no_hp}`:''}</small><h3>Daftar Prestasi {stuMod.nama_mahasiswa} ({stuMod.total})</h3></div><button type="button" className="btn soft small" onClick={this.closeStudentModal}>Tutup ✕</button></div>
     <div className="v71-prestasi-sec">
      {(stuMod.reports||[]).map(item=>{const itemVer=String(item.status_verifikasi||'').startsWith('Terverifikasi');const itemPending=String(item.status_verifikasi||'').startsWith('Menunggu');const tone=itemVer?'success':item.status_verifikasi==='Ditolak'?'danger':item.status_verifikasi==='Tercatat (Pra-Kuliah)'?'neutral':'pending';return <div key={item.id} className="v71-prestasi-card">
       <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center',flexWrap:'wrap'}}>
        <b>{item.nama_kegiatan}</b>
        <span className={'pill '+tone} style={{fontSize:11}}>{item.status_verifikasi}</span>
       </div>
       <small>{item.prestasi_diraih} · {formatJenjang(item.jenjang_prestasi)} · {item.jenis_prestasi} · {item.tingkat}{item.semester!=null?(Number(item.semester)===0?' (Pra-Kuliah)':' · Sem '+item.semester):''} · {item.waktu_kegiatan||item.tahun}</small>
       {item.nama_pembimbing&&<small>Pembimbing: {item.nama_pembimbing}</small>}
       {item.catatan_verifikasi&&<small>Catatan: {item.catatan_verifikasi}</small>}
       {(item.surat_tugas||item.bukti_keikutsertaan||item.tautan_bukti||item.sertifikat)&&<div className="v71-chip-list">{fileChip(item.tautan_bukti,'Tautan Bukti')}{fileChip(item.surat_tugas,'Surat Tugas')}{fileChip(item.bukti_keikutsertaan,'Bukti Kegiatan')}{fileChip(item.sertifikat,'Sertifikat')}</div>}
       <div className="inline-form" style={{marginTop:4}}>
        <button type="button" className={'btn small v71-action-btn '+(itemPending?'primary':'soft')} onClick={()=>this.openModal({detail:item,creating:false,editing:null})}>{itemPending?'Verifikasi':'Detail'}</button>
        <button type="button" className="btn soft small v71-action-btn" onClick={()=>this.openModal({editing:item,creating:false,detail:null,editJenjang:item.jenjang_prestasi||'Saat Kuliah',formNim:item.nim,formNama:item.nama_mahasiswa,formAngkatan:item.angkatan})}>Edit</button>
        <button type="button" className="btn v71-btn-danger-soft small v71-action-btn" onClick={()=>deleteOneReport(item)}>Hapus</button>
       </div>
      </div>;})}
     </div>
     <div className="inline-form" style={{justifyContent:'space-between'}}>
      <div className="inline-form">
       <button type="button" className="btn primary small" onClick={()=>this.openModal({creating:true,editing:null,detail:null,createJenjang:'Saat Kuliah',formNim:stuMod.nim,formNama:stuMod.nama_mahasiswa,formAngkatan:stuMod.angkatan})}>+ Tambah Prestasi</button>
       <a className="btn soft small" href={'/detail/'+stuMod.nim}>Profil Akademik →</a>
      </div>
      <button type="button" className="btn soft small" onClick={this.closeStudentModal}>Tutup</button>
     </div>
    </div>
   </div>}
   {det&&(()=>{const detVer=String(det.status_verifikasi||'').startsWith('Terverifikasi');const vOpts=['admin','kajur'].includes(d.u.role)?['Terverifikasi Kajur','Menunggu Verifikasi Kajur','Ditolak']:['Terverifikasi Admin Prodi','Menunggu Verifikasi Kajur','Ditolak'];return <div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeModal()}}>
    <div className="v71-modal" key={'det-'+det.id}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>{det.nim} · Angkatan {det.angkatan}</small><h3>{det.nama_mahasiswa}</h3></div><button type="button" className="btn soft small" onClick={this.closeModal}>Tutup ✕</button></div>
     {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
     <div className="v71-form-grid">
      <div className="span-2"><small>Daftar Kegiatan / Kompetisi</small><PrestasiBulletList text={det.nama_kegiatan}/></div>
      <div><small>Capaian Prestasi</small><b>{det.prestasi_diraih||'—'}</b></div>
      <div><small>Status Saat Ini</small><b>{det.status_verifikasi}</b></div>
      <div><small>Jenjang &amp; Semester</small><b>{formatJenjang(det.jenjang_prestasi)}{det.semester!=null?(Number(det.semester)===0?' (Sem 0)':` (Semester ${det.semester})`):''}</b></div>
      <div><small>Jenis &amp; Tingkat</small><b>{det.jenis_prestasi} · {det.tingkat}</b></div>
      <div><small>Tempat / Penyelenggara</small><b>{det.tempat_pelaksanaan||'—'}</b></div>
      <div><small>Waktu Kegiatan</small><b>{det.waktu_kegiatan||det.tahun||'—'}</b></div>
      <div><small>Pembimbing</small><b>{det.nama_pembimbing||'Tanpa pembimbing'}</b></div>
      <div><small>No. HP / WhatsApp</small>{det.wa_url?<a className="v71-wa-btn" href={det.wa_url} target="_blank" rel="noreferrer">{det.no_hp}</a>:<b>—</b>}</div>
      <div className="span-2"><small>Pratinjau &amp; Berkas Bukti</small><EvidencePreviewList row={det}/></div>
     </div>
     <div className="v71-form-sec">Keputusan Verifikasi &amp; Catatan Dosen / Kajur</div>
     <Form app={app} d={d} action={detVer?'/prestasi-bukti/'+det.id+'/admin-edit':'/prestasi-bukti/'+det.id+'/verify'} cls="form-stack">
      {detVer&&<>
       <input type="hidden" name="nim" value={det.nim}/>
       <input type="hidden" name="nama_mahasiswa" value={det.nama_mahasiswa}/>
       <input type="hidden" name="angkatan" value={det.angkatan}/>
       <input type="hidden" name="no_hp" value={det.no_hp||''}/>
       <input type="hidden" name="jenjang_prestasi" value={det.jenjang_prestasi||'Saat Kuliah'}/>
       <input type="hidden" name="semester" value={det.semester??(det.jenjang_prestasi==='Saat SMA'?0:1)}/>
       <input type="hidden" name="jenis_prestasi" value={det.jenis_prestasi||'Akademik'}/>
       <input type="hidden" name="tingkat" value={det.tingkat||'Nasional'}/>
       <input type="hidden" name="nama_kegiatan" value={det.nama_kegiatan||''}/>
       <input type="hidden" name="tempat_pelaksanaan" value={det.tempat_pelaksanaan||'—'}/>
       <input type="hidden" name="waktu_kegiatan" value={det.waktu_kegiatan||det.tahun||'2026'}/>
       <input type="hidden" name="prestasi_diraih" value={det.prestasi_diraih||''}/>
       <input type="hidden" name="nama_pembimbing" value={det.nama_pembimbing||''}/>
      </>}
      <label>Status Verifikasi<Select name={detVer?'status_verifikasi':'status'} options={vOpts} value={det.status_verifikasi}/></label>
      <label>Catatan Verifikasi / Masukan Dosen<textarea name={detVer?'catatan_verifikasi':'catatan'} rows="2" maxLength={1000} defaultValue={det.catatan_verifikasi||''} placeholder="Tuliskan catatan verifikasi, masukan pembimbing, atau alasan perbaikan..."/></label>
      <div className="inline-form" style={{justifyContent:'space-between'}}>
       <div className="inline-form"><button className="btn primary small">Simpan Verifikasi &amp; Catatan</button><button type="button" className="btn soft small" onClick={this.closeModal}>Tutup</button></div>
       <a className="btn soft small" href={'/detail/'+det.nim}>Buka Profil Akademik →</a>
      </div>
     </Form>
    </div>
   </div>;})()}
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
   <ClearAllModal open={this.state.clearAllOpen} title="Hapus Semua Data Prestasi" summaryText={<>Tindakan ini akan menghapus permanen seluruh <b>{tp.total} laporan prestasi</b> dan membersihkan prestasi kuliah yang tersinkron ke estimasi kelulusan. Data biodata mahasiswa tetap aman. Disarankan unduh <b>CSV Prestasi</b> terlebih dahulu.</>} action="/prestasi-bukti/admin-clear-all" onClose={this.closeModal} confirmValue={this.state.clearConfirm} onConfirmChange={v=>this.setState({clearConfirm:v})} app={app} d={d} Form={Form}/>
  </>;
 }
}

export class Topic3StudentPrestasi extends React.Component{
 constructor(props){super(props);this.state={editing:null,jenjang:'Saat Kuliah',editJenjang:'Saat Kuliah'};}
 componentDidUpdate(prev){if(prev.d!==this.props.d&&this.state.editing)this.setState({editing:null});}
 render(){
  const {app,d,ui}=this.props;const {Card,Table,Select,Form,Icon}=ui;
  const t3=d.topic3||{};const rows=t3.prestasi||[];const ed=this.state.editing;
  return <>
   <HowToBox title="Cara menggunakan halaman Prestasi Saya" steps={[
    ['Isi data','Lengkapi nomor WhatsApp, semester kuliah (1+), jenis, tingkat kompetisi, nama kegiatan, tempat, waktu (tahun >= angkatan), capaian, dan pembimbing.'],
    ['Lampirkan minimal 1 bukti','Unggah file PDF/gambar (Surat Tugas, Sertifikat, atau Bukti Kegiatan maks. 5 MB) dan/atau tempel tautan Google Drive/publikasi. Kedua-duanya dapat diisi bersamaan tanpa saling menimpa.'],
    ['Kirim','Klik tombol Kirim Laporan.'],
    ['Setelah dikirim','Laporan berstatus Menunggu Verifikasi Kajur dan masih dapat diubah sebelum diverifikasi. Kejuaraan semester 1–4 yang terverifikasi masuk estimasi kelulusan. (Prestasi sebelum kuliah dicatat di menu Minat Saya.)'],
   ]}/>
   <Card title="Lapor Prestasi Saat Kuliah" sub="Khusus kejuaraan selama berkuliah di TI UHO (prestasi sebelum kuliah dicatat di menu Minat Saya).">
    <Form app={app} d={d} action="/prestasi-bukti/lapor" multipart={true} cls="form-stack">
     <input type="hidden" name="jenjang_prestasi" value="Saat Kuliah"/>
     <div className="v71-form-grid">
      <div className="v71-form-sec span-2">1. Identitas Mahasiswa</div>
      <label>Nama Mahasiswa<input name="student_name" readOnly value={t3.nama||''}/></label>
      <label>NIM<input name="student_nim" readOnly value={t3.nim||''}/></label>
      <label className="span-2">No. HP / WhatsApp<input name="no_hp" required defaultValue={t3.minat?.no_hp||''} placeholder="Nomor WhatsApp aktif"/></label>
      <div className="v71-form-sec span-2">2. Detail Kegiatan Saat Kuliah &amp; Capaian</div>
      <label>Semester saat kejadian<input name="semester" type="number" min="1" max="20" defaultValue="1" required/></label>
      <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value="Akademik"/></label>
      <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value="Nasional"/></label>
      <label>Capaian Prestasi<Select name="prestasi_diraih" options={CAPAIAN_OPTS} value="Juara 1"/></label>
      <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required placeholder="Nama kompetisi"/></label>
      <label>Tempat Pelaksanaan<input name="tempat_pelaksanaan" required placeholder="Lokasi atau daring"/></label>
      <label>Waktu Kegiatan<input type="date" name="waktu_kegiatan" required/></label>
      <label className="span-2">Nama Pembimbing<input name="nama_pembimbing" required placeholder="Nama dosen/pembimbing"/></label>
      <div className="v71-form-sec span-2">3. Berkas Bukti (Wajib minimal 1: Unggah PDF/Gambar atau Tautan)</div>
      <label>Surat Tugas Pembimbing (PDF/Gambar)<input type="file" name="file_surat_tugas" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
      <label>Sertifikat / Piagam (PDF/Gambar)<input type="file" name="file_sertifikat" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
      <label>Tautan Bukti (Google Drive / URL)<input type="url" name="link_bukti_keikutsertaan" placeholder="https://drive.google.com/..."/></label>
      <label>Unggah Bukti Kegiatan (PDF/Gambar)<input type="file" name="file_bukti_keikutsertaan" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
     </div>
     <small>Anda bisa mengunggah file PDF sekaligus menempelkan tautan Google Drive; keduanya akan tampil di halaman pemeriksaan Kajur.</small>
     <button className="btn primary"><Icon name="cap"/> Kirim Laporan</button>
    </Form>
   </Card>
   <Card title="Riwayat Prestasi Saya" sub="Laporan sebelum verifikasi dapat diperbaiki. Laporan baru pada semester kuliah 1–4 yang telah terverifikasi otomatis diperhitungkan dalam estimasi kelulusan.">
    <Table head={['Kegiatan','Jenjang & Tingkat','Capaian','Berkas Bukti','Status','Aksi']} rows={rows.map(r=>{const locked=String(r.status_verifikasi||'').startsWith('Terverifikasi');const pillTone=locked?'success':r.status_verifikasi==='Ditolak'?'danger':r.status_verifikasi==='Tercatat (Pra-Kuliah)'?'neutral':'pending';const fileChip=(f,lbl)=>f?(String(f).startsWith('contoh_')?<span className="pill neutral" style={{fontSize:11}}>{lbl} (Sampel)</span>:<a className="v71-chip" href={String(f).startsWith('http')?f:'/topic3-uploads/'+f} target="_blank" rel="noreferrer">{lbl}</a>):null;return [
     <div><b>{r.nama_kegiatan}</b><small>{r.tempat_pelaksanaan} · {r.waktu_kegiatan}</small><small>Pembimbing: {r.nama_pembimbing||'—'}</small></div>,
     <div><span className="pill pending">{formatJenjang(r.jenjang_prestasi)}</span><small>{r.jenis_prestasi} · {r.tingkat}{r.semester!=null?(Number(r.semester)===0?' · Pra-Kuliah (Sem 0)':` · Sem ${r.semester}`):''}</small></div>,
     <b>{r.prestasi_diraih}</b>,
     <div className="v71-chip-list">{fileChip(r.tautan_bukti,'Tautan Bukti')}{fileChip(r.surat_tugas,'Surat Tugas')}{fileChip(r.bukti_keikutsertaan,'Bukti Kegiatan')}{fileChip(r.sertifikat,'Sertifikat')}</div>,
     <div><span className={'pill '+pillTone}>{r.status_verifikasi}</span>{r.catatan_verifikasi&&<small>{r.catatan_verifikasi}</small>}</div>,
     locked?<small>Terkunci (Terverifikasi)</small>:<div className="v71-icon-aksi"><button type="button" className="btn soft small v71-icon-btn" title="Edit Laporan" aria-label="Edit laporan" onClick={()=>this.setState({editing:r,editJenjang:r.jenjang_prestasi||'Saat Kuliah'})}><ActionIcon name="edit"/></button><Form app={app} d={d} action={'/prestasi-bukti/'+r.id+'/delete'} confirm="Hapus laporan prestasi ini?"><button className="btn v71-btn-danger-soft small v71-icon-btn" title="Hapus Laporan" aria-label="Hapus laporan"><ActionIcon name="trash"/></button></Form></div>
    ]})}/>
   </Card>
   {ed&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget){app?.setState?.({error:'',actionError:''});this.setState({editing:null})}}}>
    <div className="v71-modal" key={ed.id}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>Edit Laporan #{ed.id}</small><h3>{ed.nama_kegiatan}</h3></div><button type="button" className="btn soft small" onClick={()=>{app?.setState?.({error:'',actionError:''});this.setState({editing:null})}}>Tutup ✕</button></div>
     {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
     <Form app={app} d={d} action={'/prestasi-bukti/'+ed.id+'/edit'} multipart={true} cls="form-stack">
      <input type="hidden" name="jenjang_prestasi" value="Saat Kuliah"/>
      <div className="v71-form-grid">
       <label>No. HP / WhatsApp<input name="no_hp" required defaultValue={ed.no_hp||t3.minat?.no_hp||''}/></label>
       <label>Semester saat kejadian<input name="semester" type="number" min="1" max="20" defaultValue={ed.semester&&Number(ed.semester)>0?ed.semester:1} required/></label>
       <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value={ed.jenis_prestasi}/></label>
       <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value={ed.tingkat}/></label>
       <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required defaultValue={ed.nama_kegiatan||''}/></label>
       <label>Tempat Pelaksanaan<input name="tempat_pelaksanaan" required defaultValue={ed.tempat_pelaksanaan||''}/></label>
       <label>Waktu Kegiatan<input type="date" name="waktu_kegiatan" required defaultValue={ed.waktu_kegiatan||''}/></label>
       <label>Capaian Prestasi<Select name="prestasi_diraih" options={CAPAIAN_OPTS} value={CAPAIAN_OPTS.includes(ed.prestasi_diraih)?ed.prestasi_diraih:'Juara 1'}/></label>
       <label>Nama Pembimbing<input name="nama_pembimbing" required defaultValue={ed.nama_pembimbing||''}/></label>
       <label>Ganti Surat Tugas (opsional)<input type="file" name="file_surat_tugas" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
       <label>Ganti Sertifikat (opsional)<input type="file" name="file_sertifikat" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
       <label>Tautan Bukti (Google Drive / URL)<input type="url" name="link_bukti_keikutsertaan" defaultValue={ed.tautan_bukti||(ed.bukti_keikutsertaan?.startsWith('http')?ed.bukti_keikutsertaan:'')} placeholder="https://..."/></label>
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
