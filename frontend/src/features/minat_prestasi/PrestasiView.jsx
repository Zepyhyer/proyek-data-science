import React from 'react';
import { InviteBox, SearchSuggest, KpiSearchInput, ColumnFilterMenu, PrestasiBulletList, HowToBox, ActionIcon, ClearAllModal, formatJenjang, collectEvidenceList, EvidenceChipList } from './MinatPortalView';

const CAPAIAN_OPTS=['Juara 1','Juara 2','Juara 3','Juara Harapan','Juara Favorit','Finalis'];

function EvidencePreviewList({row}){
 const items=collectEvidenceList(row);
 if(!items.length)return <span className="muted">Belum ada berkas atau tautan bukti yang dilampirkan.</span>;
 return <div className="v71-bukti-grid">
  {items.map((it,idx)=>{const inf=it.info;return <div key={idx} className="v71-bukti-card">
   <div className="v71-bukti-head">
    <b>{it.label}</b>
    <div className="v71-bukti-actions">
     {inf.kind==='sample'&&<span className="pill neutral">Berkas Sampel</span>}
     {inf.kind==='link'&&<a className="btn primary small v71-action-btn" href={inf.url} target="_blank" rel="noreferrer">Buka {it.label} ↗</a>}
     {(inf.kind==='image'||inf.kind==='pdf'||inf.kind==='file')&&<>
      <a className="btn primary small v71-action-btn" href={inf.url} target="_blank" rel="noreferrer">Buka {it.label} ↗</a>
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
 const curCapaian=String(row?.prestasi_diraih||'').trim();
 const capOpts=curCapaian&&!CAPAIAN_OPTS.includes(curCapaian)?[curCapaian,...CAPAIAN_OPTS]:CAPAIAN_OPTS;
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
  <label>Capaian Prestasi<Select name="prestasi_diraih" options={capOpts} value={curCapaian||'Juara 1'}/></label>
  <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required defaultValue={row?.nama_kegiatan||''} placeholder="Nama lomba atau kejuaraan"/></label>
  <label>Tempat / Penyelenggara<input name="tempat_pelaksanaan" required defaultValue={row?.tempat_pelaksanaan||''} placeholder="Lokasi atau penyelenggara"/></label>
  <label>Waktu Kegiatan (Tahun &ge; Angkatan)<input name="waktu_kegiatan" required defaultValue={row?.waktu_kegiatan||'2026'} placeholder="YYYY-MM-DD atau 2026"/></label>
  <label className="span-2">Nama Pembimbing<input name="nama_pembimbing" defaultValue={row?.nama_pembimbing||''} placeholder="Nama dosen pembimbing"/></label>
  <label>Status Verifikasi<Select name="status_verifikasi" options={statusOpts} value={row?.status_verifikasi||defStatus}/></label>
  <label>Catatan Verifikasi<input name="catatan_verifikasi" defaultValue={row?.catatan_verifikasi||''} placeholder="Opsional"/></label>
  <div className="v71-form-sec span-2">3. Berkas Pendukung (Unggah PDF/Gambar &amp;/atau Tautan)</div>
  <label>Tautan Bukti (URL penyimpanan / publikasi)<input type="url" name="link_bukti_keikutsertaan" defaultValue={row?.tautan_bukti||(row?.bukti_keikutsertaan?.startsWith('http')?row.bukti_keikutsertaan:'')} placeholder="https://..."/></label>
  <label>Unggah Bukti Prestasi (PDF/Gambar)<input type="file" name="file_bukti_keikutsertaan" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
  <label>Surat Tugas Pembimbing (PDF/Gambar)<input type="file" name="file_surat_tugas" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
  <label>Sertifikat / Piagam (PDF/Gambar)<input type="file" name="file_sertifikat" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
 </div>;
}

export class Topic3KajurPrestasi extends React.Component{
 constructor(props){
  super(props);
  this.state={creating:false,editing:null,detail:null,studentModal:null,kpiModal:null,returnKpiModal:null,kpiRankFilter:'all',kpiSearch:'',clearAllOpen:false,clearConfirm:'',createJenjang:'Saat Kuliah',editJenjang:'Saat Kuliah',qInput:props.d?.query?.q||'',selectMode:false,selected:[],selectAllFiltered:false,formNim:'',formNama:'',formAngkatan:2026,openColMenu:null,openActionMenu:null};
 }
 onKey=e=>{
  if(e.key!=='Escape')return;
  if(this.state.creating||this.state.editing||this.state.detail||this.state.kpiModal||this.state.clearAllOpen)this.closeModal();
  else if(this.state.studentModal)this.closeStudentModal();
 }
 componentDidMount(){window.addEventListener('keydown',this.onKey);}
 componentWillUnmount(){window.removeEventListener('keydown',this.onKey);}
 closeModal=()=>{this.props.app?.setState?.({error:'',actionError:''});this.setState({creating:false,editing:null,detail:null,kpiModal:null,returnKpiModal:null,kpiSearch:'',clearAllOpen:false,clearConfirm:''});}
 closeStudentModal=()=>{this.props.app?.setState?.({error:'',actionError:''});this.setState({studentModal:null});}
 openModal=st=>{this.props.app?.setState?.({error:'',actionError:''});this.setState(st);}
 componentDidUpdate(prev){
  if(prev.d!==this.props.d){
   const sRows=this.props.d?.topic3_prestasi?.student_rows||[];
   const prevStu=this.state.studentModal;
   const nextStu=prevStu?sRows.find(s=>s.nim===prevStu.nim)||null:null;
   this.setState({creating:false,editing:null,detail:null,kpiModal:null,returnKpiModal:null,kpiRankFilter:'all',kpiSearch:'',studentModal:nextStu,clearAllOpen:false,clearConfirm:'',selectMode:false,selected:[],selectAllFiltered:false,qInput:this.props.d?.query?.q||'',openColMenu:null,openActionMenu:null});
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
  const viewMode=tp.view_mode||'laporan';
  const isMhsMode=viewMode==='mahasiswa';
  const isAlumniMode=viewMode==='alumni';
  const sortVal=q.sort||(isAlumniMode?'terbaru_desc':'menunggu_desc');
  const hasFilter=Boolean(q.q||q.tahun||q.angkatan||q.jenjang||q.tingkat||q.status||q.jenis);
  const pageIds=isAlumniMode?(tp.alumni_table_rows||[]).map(r=>r.id):(isMhsMode?(tp.student_table_rows||[]).flatMap(s=>(s.reports||[]).map(x=>x.id)):(tp.table_rows||[]).map(r=>r.id));
  const allFilteredIds=isAlumniMode?(tp.alumni_rows||[]).map(r=>r.id):(tp.rows||[]).map(r=>r.id);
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
   const msg=(isAlumniMode?'Hapus arsip prestasi ':'Hapus data prestasi #')+r.id+' ('+r.nama_kegiatan+')?';
   const go=()=>{const fd=new FormData();fd.append('csrf',d.csrf);app.submit(isAlumniMode?'/prestasi-alumni/'+r.id+'/delete':'/prestasi-bukti/'+r.id+'/admin-delete',fd);};
   if(app?.askConfirm)app.askConfirm(msg,go);else if(window.confirm(msg))go();
  };
  const confirmBulkDelete=()=>{
   if(!targetIds.length)return;
   if(!isAlumniMode&&!hasFilter&&this.state.selectAllFiltered&&allFilteredIds.length>pageIds.length){
    this.openModal({clearAllOpen:true,clearConfirm:''});
    return;
   }
   const endpoint=isAlumniMode?'/prestasi-alumni/bulk-delete':'/prestasi-bukti/admin-bulk-delete';
   const goDel=()=>{const fd=new FormData();fd.append('csrf',d.csrf);fd.append('ids',targetIds.join(','));this.setState({selected:[],selectAllFiltered:false});app.submit(endpoint,fd);};
   const msg=isAlumniMode?`Hapus ${targetIds.length} data arsip prestasi alumni yang dipilih?`:`Hapus ${targetIds.length} data prestasi yang dipilih? Data yang sudah tersinkron ke prediksi juga akan dibersihkan.`;
   if(app?.askConfirm)app.askConfirm(msg,goDel);else if(window.confirm(msg))goDel();
  };
  const countEvidence=reps=>(Array.isArray(reps)?reps:[reps]).reduce((acc,x)=>acc+collectEvidenceList(x).length,0);
  const toggleColMenu=id=>this.setState({openColMenu:id,openActionMenu:null});
  const toggleActionMenu=id=>this.setState({openActionMenu:id,openColMenu:null});
  const mhsSections=[
   {title:'Urutkan Mahasiswa',items:[
    {label:'Nama A–Z',active:sortVal==='nama_asc',params:{sort:'nama_asc'}},
    {label:'Nama Z–A',active:sortVal==='nama_desc',params:{sort:'nama_desc'}},
   ]},
  ];
  const nimSections=[
   {title:'Urutkan NIM',items:[
    {label:'NIM A–Z (Terkecil)',active:sortVal==='nim_asc',params:{sort:'nim_asc'}},
    {label:'NIM Z–A (Terbesar)',active:sortVal==='nim_desc',params:{sort:'nim_desc'}},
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
  const yc=isAlumniMode?(tp.alumni_year_chips||[]):(tp.year_chips||tp.year_counts||[]);
  const alumniCohorts=tp.alumni_cohorts||[];
  const kpi=tp.kpi||{mhs_berprestasi:tp.kuliah_mhs_count??0,kuliah_total:tp.kuliah_total??0,kuliah_ver:tp.kuliah_terverifikasi??0,juara_utama:tp.kuliah_podium??0,intl:tp.kuliah_intl??0,nasional:tp.kuliah_nasional??0,year_label:tp.latest_year,year_count:tp.latest_year_total??0,all_count:tp.total??0,menunggu:tp.menunggu??0,menunggu_kuliah:tp.menunggu_kuliah??0,menunggu_pra:tp.menunggu_pra??0};
  const cohorts=(tp.cohorts||[]).slice(0,6);
  const exportQuery={...q,q:this.state.qInput,view:viewMode};
  const allFilteredRows=tp.rows||[];
  const isVer=s=>String(s||'').startsWith('Terverifikasi');
  const isMenunggu=s=>String(s||'').startsWith('Menunggu');
  const verReports=allFilteredRows.filter(r=>isVer(r.status_verifikasi));
  const verMhsMap=new Map();
  for(const r of verReports){
   if(!verMhsMap.has(r.nim))verMhsMap.set(r.nim,{nim:r.nim,nama_mahasiswa:r.nama_mahasiswa,angkatan:r.angkatan,reports:[]});
   verMhsMap.get(r.nim).reports.push(r);
  }
  const kpiVerStudents=[...verMhsMap.values()];
  const rankOf=s=>{const t=String(s||'');if(/juara\s*1\b|emas/i.test(t))return 1;if(/juara\s*2\b|perak/i.test(t))return 2;if(/juara\s*3\b|perunggu/i.test(t))return 3;return 9;};
  const tingkatW=t=>({Internasional:1,Nasional:2,Provinsi:3,Lokal:4}[t]||5);
  const kpiJuaraReports=verReports.filter(r=>/juara\s*[123]\b|emas|perak|perunggu/i.test(String(r.prestasi_diraih||''))).slice().sort((a,b)=>(rankOf(a.prestasi_diraih)-rankOf(b.prestasi_diraih))||(tingkatW(a.tingkat)-tingkatW(b.tingkat))||(Number(b.tahun||0)-Number(a.tahun||0))||(Number(b.id||0)-Number(a.id||0)));
  const kpiYearReports=kpi.year_label?verReports.filter(r=>Number(r.tahun)===Number(kpi.year_label)):verReports;
  const kpiMenungguReports=allFilteredRows.filter(r=>isMenunggu(r.status_verifikasi));
  const kpiMod=this.state.kpiModal;
  return <>
   {!isAlumniMode&&<>
    {cohorts.length>0&&<div className="v71-cohort-bar" role="region" aria-label="Pilih angkatan ringkasan prestasi">
     <small>Angkatan:</small>
     <a className={'v71-chip-btn '+(!q.angkatan?'active':'')} href={url('/prestasi-detail',{...q,angkatan:'',p:1})}>Semua</a>
     {cohorts.map(y=><a key={y} className={'v71-chip-btn '+(String(q.angkatan||'')===String(y)?'active':'')} href={url('/prestasi-detail',{...q,angkatan:String(q.angkatan||'')===String(y)?'':String(y),p:1})}>{y}</a>)}
    </div>}
    <div className="stats">
     <Stat name="Mahasiswa Berprestasi" v={kpi.mhs_berprestasi??0} icon="cap" sub={(kpi.kuliah_ver??0)+' prestasi terverifikasi · Klik untuk rincian'} onClick={()=>this.openModal({kpiModal:{title:`Mahasiswa Berprestasi (${kpiVerStudents.length} mahasiswa)`,sub:'Mahasiswa yang memiliki prestasi saat kuliah berstatus terverifikasi.',kind:'students',items:kpiVerStudents,applyParams:{...q,status:'Terverifikasi',view:viewMode,p:1}},kpiRankFilter:'all',kpiSearch:'',returnKpiModal:null})}/>
     <Stat name="Juara 1, 2, dan 3" v={kpi.juara_utama??0} icon="target" color="green" sub={(kpi.intl??0)+' Intl · '+(kpi.nasional??0)+' Nas (prestasi terverifikasi) · Klik untuk rincian'} onClick={()=>this.openModal({kpiModal:{title:`Juara 1, 2, dan 3 (${kpiJuaraReports.length} prestasi)`,sub:'Daftar prestasi kuliah terverifikasi dengan capaian Juara 1, 2, 3, atau medali.',kind:'reports',rankFilterable:true,items:kpiJuaraReports,applyParams:{...q,status:'Terverifikasi',view:viewMode,p:1}},kpiRankFilter:'all',kpiSearch:'',returnKpiModal:null})}/>
     <Stat name={kpi.year_label?'Terverifikasi Tahun '+kpi.year_label:'Prestasi Terverifikasi'} v={kpi.year_count??0} icon="chart" color="green" sub={'Total prestasi terverifikasi: '+(kpi.kuliah_ver??0)+' · Klik untuk rincian'} onClick={()=>this.openModal({kpiModal:{title:`${kpi.year_label?'Prestasi Terverifikasi Tahun '+kpi.year_label:'Prestasi Terverifikasi'} (${kpiYearReports.length} prestasi)`,sub:'Daftar prestasi kuliah terverifikasi sesuai tahun dan filter aktif.',kind:'reports',items:kpiYearReports,applyParams:{...q,status:'Terverifikasi',tahun:kpi.year_label?String(kpi.year_label):(q.tahun||''),view:viewMode,p:1}},kpiRankFilter:'all',kpiSearch:'',returnKpiModal:null})}/>
     <Stat name="Menunggu Verifikasi" v={kpi.menunggu??0} icon="clock" color={(kpi.menunggu??0)?'red':'green'} sub={(kpi.menunggu??0)+' laporan perlu diperiksa · Klik untuk rincian'} onClick={()=>this.openModal({kpiModal:{title:`Menunggu Verifikasi (${kpiMenungguReports.length} laporan)`,sub:'Laporan prestasi saat kuliah yang menunggu pemeriksaan dan verifikasi.',kind:'reports',items:kpiMenungguReports,applyParams:{...q,status:'Menunggu Verifikasi Kajur',view:'laporan',p:1}},kpiRankFilter:'all',kpiSearch:'',returnKpiModal:null})}/>
    </div>
    <div className="v71-strips">
     <Card cls="v71-strip-card" title="Ekspor &amp; Impor Data Prestasi" sub="Unggah atau unduh data prestasi mahasiswa dalam format Excel/CSV." action={<div className="inline-form"><a className="btn primary small" href={url('/prestasi-bukti/export',exportQuery)} download><Icon name="download"/> Unduh Data</a><a className="btn soft small" href="/api/prestasi-bukti/template-csv" download>Contoh Format</a></div>}>
      <Form app={app} d={d} action="/prestasi-bukti/import-csv" multipart={true} cls="form-stack">
       <div className="v71-upload-zone">
        <div className="v71-upload-meta">
         <b>Pilih Berkas Data Prestasi</b>
         <small>Unggah berkas .csv untuk menambahkan laporan prestasi secara massal.</small>
        </div>
        <div className="v71-upload-ctrl">
         <input id="prs-import-file" aria-label="Berkas CSV data prestasi" type="file" name="file" accept=".csv" required/>
         <button className="btn primary"><Icon name="download"/> Proses &amp; Impor</button>
        </div>
       </div>
      </Form>
     </Card>
     <InviteBox app={app} d={d} invites={tp.invites||[]} mode="prestasi" ui={ui}/>
    </div>
   </>}
   {isAlumniMode&&<div className="v71-strips">
    <Card cls="v71-strip-card" title="Ekspor &amp; Impor Arsip Prestasi Alumni" sub="Unggah atau unduh data arsip prestasi alumni dalam format Excel/CSV." action={<div className="inline-form"><a className="btn primary small" href={url('/prestasi-bukti/export',exportQuery)} download><Icon name="download"/> Unduh Data</a><a className="btn soft small" href="/api/prestasi-alumni/template-csv" download>Contoh Format</a></div>}>
     <Form app={app} d={d} action="/prestasi-alumni/import-csv" multipart={true} cls="form-stack">
      <div className="v71-upload-zone">
       <div className="v71-upload-meta">
        <b>Pilih Berkas CSV Arsip Prestasi</b>
        <small>Unggah berkas .csv untuk menambahkan data arsip prestasi alumni secara massal.</small>
       </div>
       <div className="v71-upload-ctrl">
        <input id="prs-arsip-import-file" aria-label="Berkas CSV arsip prestasi alumni" type="file" name="file" accept=".csv" required/>
        <button className="btn primary"><Icon name="download"/> Proses &amp; Impor</button>
       </div>
      </div>
     </Form>
    </Card>
   </div>}
   <Card title={isAlumniMode?'Arsip Alumni — Prestasi':'Verifikasi Berkas Prestasi (Saat Kuliah)'} sub={isAlumniMode?'Data historis prestasi alumni untuk pengecekan, pembaruan, dan unduhan Kajur. Terpisah dari hitungan mahasiswa aktif.':(hasFilter?'Menampilkan prestasi kuliah sesuai filter yang dipilih.':'Khusus prestasi selama berkuliah di TI UHO. Prestasi sebelum kuliah (SMP/SMA/umum) dikelola di menu Pemetaan Minat Bakat.')} action={<div className="inline-form">{allFilteredIds.length>0&&<button type="button" className={'btn small '+(this.state.selectMode?'primary':'soft')} onClick={()=>this.setState(st=>({selectMode:!st.selectMode,selected:[],selectAllFiltered:false}))}>{this.state.selectMode?'Batal Pilih':'Pilih Banyak'}</button>}<button type="button" className="btn primary small" onClick={()=>this.openModal({creating:true,editing:null,detail:null,studentModal:null,createJenjang:'Saat Kuliah',formNim:'',formNama:'',formAngkatan:isAlumniMode?2020:2026})}>{isAlumniMode?'+ Tambah Arsip':'+ Tambah Prestasi'}</button></div>}>
    {isAlumniMode?<HowToBox title="Cara menggunakan Arsip Alumni Prestasi" steps={[
     ['Filter & urutkan di kolom','Klik judul kolom tabel (Nama ▾, NIM ▾, Angkatan ▾, Kegiatan ▾, Tingkat ▾) untuk menyaring tahun/tingkat/angkatan atau mengurutkan data.'],
     ['Tambah, Edit, & Impor/Ekspor','Gunakan + Tambah Arsip, ikon Edit/Hapus di kolom Tindakan, atau kartu di atas untuk Impor/Unduh CSV arsip.'],
    ]}/>:<HowToBox title="Cara menggunakan halaman Verifikasi Berkas Prestasi" steps={[
     ['Mode Per Laporan vs Per Mahasiswa','Gunakan Per Laporan untuk memeriksa setiap laporan dan antrean verifikasi secara langsung, atau Per Mahasiswa untuk ringkasan per mahasiswa.'],
     ['Periksa prestasi & berkas','Klik tombol Periksa atau Detail pada kolom Tindakan untuk melihat rincian prestasi, pratinjau/tautan bukti (PDF, gambar, atau URL), dan keputusan verifikasi.'],
     ['Filter & urutkan di kolom','Klik judul kolom (Nama ▾, Angkatan ▾, Prestasi ▾, Tingkat ▾, Status ▾) untuk menyaring atau mengurutkan langsung.'],
     ['Hapus banyak','Klik Pilih Banyak di pojok kanan tabel untuk memunculkan kotak centang dan menghapus beberapa data sekaligus.'],
    ]}/>}
    <Form app={app} d={d} action="/prestasi-detail" method="get" cls="v8-filter-toolbar v71-toolbar-compact">
     <input type="hidden" name="p" value="1"/>
     {q.view&&<input type="hidden" name="view" value={q.view}/>}
     {q.tahun&&<input type="hidden" name="tahun" value={q.tahun}/>}
     {q.angkatan&&<input type="hidden" name="angkatan" value={q.angkatan}/>}
     {q.tingkat&&<input type="hidden" name="tingkat" value={q.tingkat}/>}
     {q.status&&<input type="hidden" name="status" value={q.status}/>}
     <div className="v71-searchbar-strip" style={{marginBottom:0}}>
      <SearchSuggest id="prs-search-q" name="q" value={this.state.qInput} onChange={v=>this.setState({qInput:v})} onClear={()=>{if(q.q)app.go(url('/prestasi-detail',{...q,q:'',p:1}));}} placeholder={isAlumniMode?'Cari nama alumni, NIM, kegiatan, tingkat, atau tahun...':'Cari nama kegiatan, mahasiswa, NIM, tempat, atau pembimbing...'} groups={isAlumniMode?[]:this.buildSuggestGroups()} Icon={Icon} onSelectItem={it=>app.go(url('/prestasi-detail',{...q,q:it.val,p:1}))}/>
      <div className="v71-sort-compact">
       <ActionIcon name="sort"/>
       <Select name="sort" options={isAlumniMode?[['terbaru_desc','Kegiatan Terbaru'],['terbaru_asc','Kegiatan Terlama'],['nim_asc','NIM (A–Z)'],['nim_desc','NIM (Z–A)'],['nama_asc','Nama (A–Z)'],['nama_desc','Nama (Z–A)'],['tingkat_desc','Tingkat Tertinggi'],['tingkat_asc','Tingkat Terendah']]:[['menunggu_desc','Prioritas Verifikasi'],['menunggu_asc','Sudah Terverifikasi'],['terbaru_desc','Kegiatan Terbaru'],['terbaru_asc','Kegiatan Terlama'],['nim_asc','NIM (A–Z)'],['nim_desc','NIM (Z–A)'],['nama_asc','Nama (A–Z)'],['nama_desc','Nama (Z–A)'],['tingkat_desc','Tingkat Tertinggi'],['tingkat_asc','Tingkat Terendah']]} value={sortVal} onChange={e=>e.currentTarget.form?.requestSubmit()}/>
      </div>
      <button className="btn primary small">Cari</button>
      {hasFilter&&<a className="btn soft small" href={url('/prestasi-detail',{view:viewMode})}>Reset</a>}
      {!isAlumniMode&&<div className="v71-view-switch" role="group" aria-label="Mode tampilan tabel prestasi">
       <a className={'v71-view-tab'+(viewMode==='laporan'?' active':'')} href={url('/prestasi-detail',{...q,view:'laporan',tahun:'',angkatan:'',jenis:'',p:1})}>Per Laporan</a>
       <a className={'v71-view-tab'+(isMhsMode?' active':'')} href={url('/prestasi-detail',{...q,view:'mahasiswa',tahun:'',angkatan:'',jenis:'',p:1})}>Per Mahasiswa</a>
      </div>}
      <span className="v71-count-pill">{isAlumniMode?`${tp.alumni_rows?.length??0} Arsip`:(isMhsMode?`${tp.student_rows?.length??0} Mhs · ${tp.rows?.length??0} Lap`:`${tp.rows?.length??0} Laporan`)}</span>
     </div>
     {!isAlumniMode&&<div className="v71-chip-list v71-status-chips" style={{marginTop:2,alignItems:'center'}}>
      <a className={'v71-chip-btn '+(!q.status?'active':'')} href={url('/prestasi-detail',{...q,status:'',view:viewMode,p:1})}>Semua</a>
      <a className={'v71-chip-btn '+(q.status==='Menunggu Verifikasi Kajur'?'active':'')} href={url('/prestasi-detail',{...q,status:'Menunggu Verifikasi Kajur',view:viewMode,p:1})}>Menunggu Verifikasi</a>
      <a className={'v71-chip-btn '+(q.status==='Terverifikasi'?'active':'')} href={url('/prestasi-detail',{...q,status:'Terverifikasi',view:viewMode,p:1})}>Terverifikasi</a>
      <a className={'v71-chip-btn '+(q.status==='Ditolak'?'active':'')} href={url('/prestasi-detail',{...q,status:'Ditolak',view:viewMode,p:1})}>Ditolak</a>
      <span className="v71-st-legend" aria-label="Keterangan ikon status">
       <span className="v71-st-legend-item"><span className="v71-st-icon success sm"><ActionIcon name="check"/></span> Terverifikasi</span>
       <span className="v71-st-legend-item"><span className="v71-st-icon pending sm"><ActionIcon name="clock"/></span> Menunggu</span>
       <span className="v71-st-legend-item"><span className="v71-st-icon danger sm"><ActionIcon name="x"/></span> Ditolak</span>
      </span>
     </div>}
     {!isAlumniMode&&yc.length>0&&<div className="v71-chip-list v71-chip-scroll-sm" style={{marginTop:2}}>
      <small style={{alignSelf:'center',marginRight:4}}>Per tahun:</small>
      <a className={'v71-chip-btn '+(!q.tahun?'active':'')} href={url('/prestasi-detail',{...q,tahun:'',view:viewMode,p:1})}>Semua</a>
      {yc.map(it=><a key={it.year} className={'v71-chip-btn '+(String(q.tahun||'')===String(it.year)?'active':'')} href={url('/prestasi-detail',{...q,tahun:String(q.tahun||'')===String(it.year)?'':String(it.year),view:viewMode,p:1})}>{it.year} ({it.total})</a>)}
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
    {isAlumniMode?<Table cls="v71-table-spacious v71-table-compact" head={[
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label="Pilih semua arsip di halaman ini" disabled={!pageIds.length} checked={allPageChecked} onChange={togglePage}/></div>]:[]),
     <ColumnFilterMenu id="mhs" label="Nama" isOpen={this.state.openColMenu==='mhs'} onToggle={toggleColMenu} isFiltered={sortVal==='nama_asc'||sortVal==='nama_desc'} sections={mhsSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="nim" label="NIM" isOpen={this.state.openColMenu==='nim'} onToggle={toggleColMenu} isFiltered={sortVal==='nim_asc'||sortVal==='nim_desc'} sections={nimSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="angk" label="Angkatan" isOpen={this.state.openColMenu==='angk'} onToggle={toggleColMenu} isFiltered={Boolean(q.angkatan)} sections={[{title:'Filter Angkatan',items:[{label:'Semua angkatan',active:!q.angkatan,params:{angkatan:''}},...alumniCohorts.map(y=>({label:'Angkatan '+y,active:String(q.angkatan||'')===String(y),params:{angkatan:String(y)}}))]}]} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="keg" label="Kegiatan" isOpen={this.state.openColMenu==='keg'} onToggle={toggleColMenu} isFiltered={Boolean(q.tahun||sortVal==='terbaru_asc')} sections={[{title:'Urutkan Waktu',items:[{label:'Terbaru dulu',active:sortVal==='terbaru_desc',params:{sort:'terbaru_desc'}},{label:'Terlama dulu',active:sortVal==='terbaru_asc',params:{sort:'terbaru_asc'}}]},{title:'Filter Tahun',items:[{label:'Semua tahun',active:!q.tahun,params:{tahun:''}},...yc.map(it=>({label:`Tahun ${it.year} (${it.total})`,active:String(q.tahun||'')===String(it.year),params:{tahun:String(it.year)}}))]}]} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="jnj" label="Tingkat" isOpen={this.state.openColMenu==='jnj'} onToggle={toggleColMenu} isFiltered={Boolean(q.tingkat||sortVal==='tingkat_desc'||sortVal==='tingkat_asc')} sections={jnjSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     'Berkas Bukti','Tindakan'
    ]} rows={(tp.alumni_table_rows||[]).map(r=>{const checked=this.state.selectAllFiltered||selSet.has(r.id);return [
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label={'Pilih arsip '+r.nama_kegiatan} checked={checked} onChange={()=>toggleOne(r.id)}/></div>]:[]),
     <div className="person"><span className="avatar">{String(r.nama_mahasiswa||'?')[0]}</span><b>{r.nama_mahasiswa}</b></div>,
     <span className="v71-nim-cell">{r.nim}</span>,
     <span className="v71-angk-tag">{r.angkatan}</span>,
     <div style={{maxWidth:250,display:'grid',gap:1}}>
      <span className="v71-clamp-1" title={r.nama_kegiatan||''}><b>{r.nama_kegiatan||'—'}</b></span>
      <small>{r.prestasi_diraih}{r.tahun?` · ${r.tahun}`:''}</small>
     </div>,
     <div><b>{r.tingkat}</b><small>{r.jenis_prestasi}</small></div>,
     r.bukti_keikutsertaan?<a className="btn soft small" href={r.bukti_keikutsertaan} target="_blank" rel="noreferrer">Bukti Prestasi ↗</a>:<span className="muted">Belum tersedia</span>,
     <div className="v71-icon-aksi">
      <button type="button" className="btn soft small v71-icon-btn" title="Edit Arsip Prestasi" aria-label={'Edit arsip '+r.nama_kegiatan} onClick={()=>this.openModal({editing:r,creating:false,detail:null,formNim:r.nim,formNama:r.nama_mahasiswa,formAngkatan:r.angkatan})}><ActionIcon name="edit"/></button>
      <button type="button" className="btn v71-btn-danger-soft small v71-icon-btn" title="Hapus Arsip Prestasi" aria-label={'Hapus arsip '+r.nama_kegiatan} onClick={()=>deleteOneReport(r)}><ActionIcon name="trash"/></button>
     </div>
    ];})}/>:(isMhsMode?<Table cls="v71-table-spacious v71-table-compact" head={[
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label="Pilih semua di halaman ini" disabled={!pageIds.length} checked={allPageChecked} onChange={togglePage}/></div>]:[]),
     <ColumnFilterMenu id="mhs" label="Nama" isOpen={this.state.openColMenu==='mhs'} onToggle={toggleColMenu} isFiltered={sortVal==='nama_asc'||sortVal==='nama_desc'} sections={mhsSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="nim" label="NIM" isOpen={this.state.openColMenu==='nim'} onToggle={toggleColMenu} isFiltered={sortVal==='nim_asc'||sortVal==='nim_desc'} sections={nimSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="angk" label="Angkatan" isOpen={this.state.openColMenu==='angk'} onToggle={toggleColMenu} isFiltered={Boolean(q.angkatan)} sections={angkSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="keg" label="Prestasi" isOpen={this.state.openColMenu==='keg'} onToggle={toggleColMenu} isFiltered={Boolean(q.tahun||sortVal==='terbaru_desc'||sortVal==='terbaru_asc')} sections={kegSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="jnj" label="Tingkat" isOpen={this.state.openColMenu==='jnj'} onToggle={toggleColMenu} isFiltered={Boolean(q.tingkat||sortVal==='tingkat_desc'||sortVal==='tingkat_asc')} sections={jnjSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="st" label="Status" isOpen={this.state.openColMenu==='st'} onToggle={toggleColMenu} isFiltered={Boolean(q.status||sortVal==='menunggu_asc')} alignRight={true} sections={stSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     'Tindakan'
    ]} rows={(tp.student_table_rows||[]).map(r=>{const repIds=(r.reports||[]).map(x=>x.id);const checked=repIds.length>0&&(this.state.selectAllFiltered||repIds.every(id=>selSet.has(id)));const lat=r.latest||{};const evCount=countEvidence(r.reports||[]);const statusPill=r.menunggu_count>0?['pending','clock',r.menunggu_count===1&&r.total===1?'Menunggu verifikasi':`Menunggu (${r.menunggu_count} dari ${r.total})`,r.menunggu_count>1||r.total>1?r.menunggu_count:null]:r.terverifikasi_count>0?['success','check','Terverifikasi',null]:['danger','x','Ditolak',null];return [
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label={'Pilih semua prestasi '+r.nama_mahasiswa} checked={checked} onChange={()=>toggleGroup(repIds)}/></div>]:[]),
     <div className="person"><span className="avatar">{String(r.nama_mahasiswa||'?')[0]}</span><b><a href={'/detail/'+r.nim} title={r.nama_mahasiswa}>{r.nama_mahasiswa}</a></b></div>,
     <span className="v71-nim-cell">{r.nim}</span>,
     <span className="v71-angk-tag">{r.angkatan}</span>,
     <div style={{maxWidth:220,display:'grid',gap:1}}>
      <span className="v71-clamp-1" title={lat.nama_kegiatan||''}><b>{lat.nama_kegiatan||'—'}</b></span>
      <small>{r.total} prestasi{lat.prestasi_diraih?` · ${lat.prestasi_diraih}`:''} · {evCount?`${evCount} berkas`:'tanpa berkas'}</small>
     </div>,
     <div><b>{r.highest_tingkat||'—'}</b>{r.highest_year?<small>{r.highest_year}</small>:null}</div>,
     <div className="v71-st-cell"><span className={'v71-st-icon '+statusPill[0]+(statusPill[3]!=null?' with-num':'')} title={statusPill[2]} aria-label={statusPill[2]}><ActionIcon name={statusPill[1]}/>{statusPill[3]!=null&&<b>{statusPill[3]}</b>}</span></div>,
     <div className="v71-icon-aksi">
      <button type="button" className={'btn small v71-trophy-btn '+(r.menunggu_count>0?'primary':'soft')} title={r.menunggu_count>0?`Periksa ${r.menunggu_count} prestasi & berkas menunggu verifikasi`:`Buka rincian ${r.total} prestasi & berkas bukti`} aria-label={(r.menunggu_count>0?'Periksa prestasi ':'Detail prestasi ')+r.nama_mahasiswa} onClick={()=>this.openModal({studentModal:r})}><ActionIcon name={r.menunggu_count>0?'doc_check':'doc_search'}/><span>{r.menunggu_count>0?(r.menunggu_count>1?`Periksa (${r.menunggu_count})`:'Periksa'):'Detail'}</span></button>
     </div>
    ];})}/>:<Table cls="v71-table-spacious v71-table-compact" head={[
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label="Pilih semua di halaman ini" disabled={!pageIds.length} checked={allPageChecked} onChange={togglePage}/></div>]:[]),
     <ColumnFilterMenu id="mhs" label="Nama" isOpen={this.state.openColMenu==='mhs'} onToggle={toggleColMenu} isFiltered={sortVal==='nama_asc'||sortVal==='nama_desc'} sections={mhsSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="nim" label="NIM" isOpen={this.state.openColMenu==='nim'} onToggle={toggleColMenu} isFiltered={sortVal==='nim_asc'||sortVal==='nim_desc'} sections={nimSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="angk" label="Angkatan" isOpen={this.state.openColMenu==='angk'} onToggle={toggleColMenu} isFiltered={Boolean(q.angkatan)} sections={angkSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="keg" label="Kegiatan" isOpen={this.state.openColMenu==='keg'} onToggle={toggleColMenu} isFiltered={Boolean(q.tahun||sortVal==='terbaru_desc'||sortVal==='terbaru_asc')} sections={kegSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="jnj" label="Tingkat" isOpen={this.state.openColMenu==='jnj'} onToggle={toggleColMenu} isFiltered={Boolean(q.tingkat||sortVal==='tingkat_desc'||sortVal==='tingkat_asc')} sections={jnjSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     <ColumnFilterMenu id="st" label="Status" isOpen={this.state.openColMenu==='st'} onToggle={toggleColMenu} isFiltered={Boolean(q.status||sortVal==='menunggu_asc')} alignRight={true} sections={stSections} app={app} basePath="/prestasi-detail" q={q} url={url}/>,
     'Tindakan'
    ]} rows={(tp.table_rows||[]).map(r=>{const isVer=String(r.status_verifikasi||'').startsWith('Terverifikasi');const isMenunggu=String(r.status_verifikasi||'').startsWith('Menunggu');const checked=this.state.selectAllFiltered||selSet.has(r.id);const evCount=countEvidence(r);const stTone=isVer?'success':isMenunggu?'pending':'danger';const stIcon=isVer?'check':isMenunggu?'clock':'x';return [
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label={'Pilih prestasi '+r.nama_kegiatan} checked={checked} onChange={()=>toggleOne(r.id)}/></div>]:[]),
     <div className="person"><span className="avatar">{String(r.nama_mahasiswa||'?')[0]}</span><b><a href={'/detail/'+r.nim} title={r.nama_mahasiswa}>{r.nama_mahasiswa}</a></b></div>,
     <span className="v71-nim-cell">{r.nim}</span>,
     <span className="v71-angk-tag">{r.angkatan}</span>,
     <div style={{maxWidth:215,display:'grid',gap:1}}>
      <span className="v71-clamp-1" title={r.nama_kegiatan||''}><b>{r.nama_kegiatan||'—'}</b></span>
      <small>{r.prestasi_diraih}{r.waktu_kegiatan||r.tahun?` · ${r.waktu_kegiatan||r.tahun}`:''} · {evCount?`${evCount} berkas`:'tanpa berkas'}</small>
     </div>,
     <div><b>{r.tingkat}</b><small>{r.jenis_prestasi}{r.semester?` · Sem ${r.semester}`:''}</small></div>,
     <div className="v71-st-cell"><span className={'v71-st-icon '+stTone} title={r.status_verifikasi} aria-label={r.status_verifikasi}><ActionIcon name={stIcon}/></span></div>,
     <div className="v71-icon-aksi">
      <button type="button" className={'btn small v71-icon-btn '+(isMenunggu?'primary':'soft')+(r.catatan_verifikasi?' has-note':'')} title={isMenunggu?'Periksa & Verifikasi Berkas':'Lihat Detail & Pratinjau Bukti'} aria-label={(isMenunggu?'Verifikasi ':'Detail ')+r.nama_kegiatan} onClick={()=>this.openModal({detail:r,creating:false,editing:null})}><ActionIcon name={isMenunggu?'doc_check':'doc_search'}/></button>
      <button type="button" className="btn soft small v71-icon-btn" title="Edit Prestasi" aria-label={'Edit '+r.nama_kegiatan} onClick={()=>this.openModal({editing:r,creating:false,detail:null,editJenjang:'Saat Kuliah',formNim:r.nim,formNama:r.nama_mahasiswa,formAngkatan:r.angkatan})}><ActionIcon name="edit"/></button>
      <button type="button" className="btn v71-btn-danger-soft small v71-icon-btn" title="Hapus Prestasi" aria-label={'Hapus '+r.nama_kegiatan} onClick={()=>deleteOneReport(r)}><ActionIcon name="trash"/></button>
     </div>
    ];})}/>)}
    <Paging d={{...d,pg:isAlumniMode?(tp.alumni_pg||1):(isMhsMode?(tp.student_pg||1):tp.pg),pages:isAlumniMode?(tp.alumni_pages||1):(isMhsMode?(tp.student_pages||1):tp.pages)}}/>
   </Card>
   {stuMod&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeStudentModal()}}>
    <div className="v71-modal" key={'stu-'+stuMod.nim}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>{stuMod.nim} · Angkatan {stuMod.angkatan}{stuMod.no_hp?` · WA: ${stuMod.no_hp}`:''}</small><h3>Daftar Prestasi {stuMod.nama_mahasiswa} ({stuMod.total})</h3></div><button type="button" className="btn soft small" onClick={this.closeStudentModal}>Tutup ✕</button></div>
     <div className="v71-st-legend" style={{marginLeft:0}}>
      <span className="v71-st-legend-item"><span className="v71-st-icon success sm"><ActionIcon name="check"/></span> Terverifikasi</span>
      <span className="v71-st-legend-item"><span className="v71-st-icon pending sm"><ActionIcon name="clock"/></span> Menunggu</span>
      <span className="v71-st-legend-item"><span className="v71-st-icon danger sm"><ActionIcon name="x"/></span> Ditolak</span>
     </div>
     <div className="v71-prestasi-sec">
      {(stuMod.reports||[]).map(item=>{const itemVer=String(item.status_verifikasi||'').startsWith('Terverifikasi');const itemPending=String(item.status_verifikasi||'').startsWith('Menunggu');const tone=itemVer?'success':item.status_verifikasi==='Ditolak'?'danger':'pending';const ic=itemVer?'check':item.status_verifikasi==='Ditolak'?'x':'clock';return <div key={item.id} className="v71-prestasi-card">
       <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center',flexWrap:'wrap'}}>
        <b>{item.nama_kegiatan}</b>
        <span className={'v71-st-icon '+tone} title={item.status_verifikasi} aria-label={item.status_verifikasi}><ActionIcon name={ic}/></span>
       </div>
       <small>{item.prestasi_diraih} · {formatJenjang(item.jenjang_prestasi)} · {item.jenis_prestasi} · {item.tingkat}{item.semester!=null?(Number(item.semester)===0?' (Pra-Kuliah)':' · Sem '+item.semester):''} · {item.waktu_kegiatan||item.tahun}</small>
       {item.nama_pembimbing&&<small>Pembimbing: {item.nama_pembimbing}</small>}
       {item.catatan_verifikasi&&<small>Catatan: {item.catatan_verifikasi}</small>}
       <EvidenceChipList row={item}/>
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
       <input type="hidden" name="tempat_pelaksanaan" value={det.tempat_pelaksanaan||''}/>
       <input type="hidden" name="waktu_kegiatan" value={det.waktu_kegiatan||det.tahun||'2026'}/>
       <input type="hidden" name="prestasi_diraih" value={det.prestasi_diraih||''}/>
       <input type="hidden" name="nama_pembimbing" value={det.nama_pembimbing||''}/>
      </>}
      <label>Status Verifikasi<Select name={detVer?'status_verifikasi':'status'} options={vOpts} value={det.status_verifikasi}/></label>
      <label>Catatan Verifikasi / Masukan Dosen<textarea name={detVer?'catatan_verifikasi':'catatan'} rows="2" maxLength={1000} defaultValue={det.catatan_verifikasi||''} placeholder="Tuliskan catatan verifikasi, masukan pembimbing, atau alasan perbaikan..."/></label>
      <div className="inline-form" style={{justifyContent:'space-between'}}>
       <div className="inline-form">
        <button className="btn primary small">Simpan Verifikasi &amp; Catatan</button>
        {this.state.returnKpiModal&&<button type="button" className="btn soft small" onClick={()=>this.openModal({detail:null,kpiModal:this.state.returnKpiModal,returnKpiModal:null})}>← Kembali ke Daftar</button>}
        <button type="button" className="btn soft small" onClick={this.closeModal}>Tutup</button>
       </div>
       <a className="btn soft small" href={'/detail/'+det.nim}>Buka Profil Akademik →</a>
      </div>
     </Form>
    </div>
   </div>;})()}
   {(this.state.creating||ed)&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeModal()}}>
    <div className="v71-modal" key={(isAlumniMode?'arsip-':'')+(ed?'ed-'+ed.id:'create-prestasi')}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>{isAlumniMode?(ed?'Edit Arsip Prestasi #'+ed.id:'Tambah Arsip Prestasi Alumni'):(ed?'Edit Data Prestasi #'+ed.id:'Tambah Laporan Prestasi')}</small><h3>{ed?ed.nama_kegiatan:(isAlumniMode?'Input Arsip Prestasi Alumni':'Input Data Prestasi Mahasiswa')}</h3></div><button type="button" className="btn soft small" onClick={this.closeModal}>Tutup ✕</button></div>
     {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
     {isAlumniMode?<Form app={app} d={d} action="/prestasi-alumni/save" cls="form-stack">
      <input type="hidden" name="mode" value={ed?'edit':'create'}/>
      {ed&&<input type="hidden" name="id" value={ed.id}/>}
      <div className="v71-form-grid">
       <label>NIM<input name="nim" required maxLength={32} value={this.state.formNim} onChange={e=>this.setState({formNim:e.target.value})} placeholder="Contoh: E1E119039"/></label>
       <label>Nama Mahasiswa<input name="nama_mahasiswa" required maxLength={160} value={this.state.formNama} onChange={e=>this.setState({formNama:e.target.value})} placeholder="Nama lengkap alumni"/></label>
       <label>Angkatan<input name="angkatan" type="number" min={2010} max={2035} required value={this.state.formAngkatan} onChange={e=>this.setState({formAngkatan:e.target.value})}/></label>
       <label>Tahun Prestasi<input name="tahun" type="number" min={2010} max={2035} required defaultValue={ed?.tahun||2021}/></label>
       <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value={ed?.jenis_prestasi||'Akademik'}/></label>
       <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value={ed?.tingkat||'Nasional'}/></label>
       <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required defaultValue={ed?.nama_kegiatan||''} placeholder="Nama lomba atau kejuaraan"/></label>
       <label>Capaian Prestasi<input name="prestasi_diraih" required defaultValue={ed?.prestasi_diraih||'Finalis'} placeholder="Contoh: Juara 1 / Finalis"/></label>
       <label>Tautan Bukti (opsional)<input type="url" name="bukti_keikutsertaan" defaultValue={ed?.bukti_keikutsertaan||''} placeholder="https://drive.google.com/..."/></label>
      </div>
      <div className="inline-form"><button className="btn primary">{ed?'Simpan Perubahan':'Simpan Arsip'}</button><button type="button" className="btn soft" onClick={this.closeModal}>Batal</button></div>
     </Form>:<Form app={app} d={d} action={ed?'/prestasi-bukti/'+ed.id+'/admin-edit':'/prestasi-bukti/admin/create'} multipart={true} cls="form-stack">
      <AdminPrestasiFields Select={Select} row={ed} jenjang={ed?this.state.editJenjang:this.state.createJenjang} onJenjangChange={v=>this.setState(ed?{editJenjang:v}:{createJenjang:v})} role={d.u.role} nim={this.state.formNim} nama={this.state.formNama} angkatan={this.state.formAngkatan} onNimChange={v=>this.setState({formNim:v})} onNamaChange={v=>this.setState({formNama:v})} onAngkatanChange={v=>this.setState({formAngkatan:v})} stuGroups={this.buildModalStudentGroups()}/>
      <div className="inline-form"><button className="btn primary">{ed?'Simpan Perubahan':'Simpan Prestasi'}</button><button type="button" className="btn soft" onClick={this.closeModal}>Batal</button></div>
     </Form>}
    </div>
   </div>}
   <ClearAllModal open={this.state.clearAllOpen} title="Hapus Semua Data Prestasi" summaryText={<>Tindakan ini akan menghapus permanen seluruh <b>{tp.total} laporan prestasi</b> dan memperbarui rekap terkait. Data profil mahasiswa tetap aman. Disarankan klik <b>Unduh Data</b> terlebih dahulu.</>} action="/prestasi-bukti/admin-clear-all" onClose={this.closeModal} confirmValue={this.state.clearConfirm} onConfirmChange={v=>this.setState({clearConfirm:v})} app={app} d={d} Form={Form}/>
   {kpiMod&&(()=>{const rf=this.state.kpiRankFilter||'all';const kq=String(this.state.kpiSearch||'').trim().toLowerCase();const allKpi=kpiMod.items||[];const rankFiltered=kpiMod.rankFilterable&&rf!=='all'?allKpi.filter(it=>rankOf(it.prestasi_diraih)===Number(rf)):allKpi;const shownKpi=!kq?rankFiltered:rankFiltered.filter(it=>{const hay=kpiMod.kind==='students'?`${it.nim} ${it.nama_mahasiswa} ${it.angkatan} ${(it.reports||[]).map(x=>`${x.nama_kegiatan} ${x.prestasi_diraih} ${x.jenis_prestasi} ${x.tingkat} ${x.tahun}`).join(' ')}`:`${it.nim} ${it.nama_mahasiswa} ${it.angkatan} ${it.nama_kegiatan} ${it.prestasi_diraih} ${it.jenis_prestasi} ${it.tingkat} ${it.tempat_pelaksanaan||''} ${it.tahun||''}`;return hay.toLowerCase().includes(kq);});const c1=kpiMod.rankFilterable?allKpi.filter(it=>rankOf(it.prestasi_diraih)===1).length:0;const c2=kpiMod.rankFilterable?allKpi.filter(it=>rankOf(it.prestasi_diraih)===2).length:0;const c3=kpiMod.rankFilterable?allKpi.filter(it=>rankOf(it.prestasi_diraih)===3).length:0;const rankBadge=cap=>{const rk=rankOf(cap);const cls=rk===1?'pending':rk===2?'success':'neutral';return <span className={'pill '+cls} style={{fontSize:10.5}}>{cap}</span>;};const applyHref=kpiMod.applyParams?url('/prestasi-detail',{...kpiMod.applyParams,...(kpiMod.rankFilterable&&rf!=='all'?{q:'Juara '+rf}:{}) }):null;return <div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeModal()}}>
    <div className="v71-modal">
     <div className="card-heading" style={{marginBottom:0}}><div><small>Rincian Kartu Ringkasan</small><h3>{kpiMod.title}</h3><p className="muted" style={{margin:'2px 0 0',fontSize:12}}>{kpiMod.sub}</p></div><button type="button" className="btn soft small" onClick={this.closeModal}>Tutup ✕</button></div>
     <KpiSearchInput value={this.state.kpiSearch} onChange={v=>this.setState({kpiSearch:v})} placeholder="Cari NIM, nama, kegiatan, jenis prestasi, atau tingkat..." Icon={Icon}/>
     {kpiMod.rankFilterable&&<div className="v71-chip-list">
      <button type="button" className={'v71-chip-btn '+(rf==='all'?'active':'')} onClick={()=>this.setState({kpiRankFilter:'all'})}>Semua ({allKpi.length})</button>
      <button type="button" className={'v71-chip-btn '+(rf==='1'?'active':'')} onClick={()=>this.setState({kpiRankFilter:'1'})}>Juara 1 ({c1})</button>
      <button type="button" className={'v71-chip-btn '+(rf==='2'?'active':'')} onClick={()=>this.setState({kpiRankFilter:'2'})}>Juara 2 ({c2})</button>
      <button type="button" className={'v71-chip-btn '+(rf==='3'?'active':'')} onClick={()=>this.setState({kpiRankFilter:'3'})}>Juara 3 ({c3})</button>
     </div>}
     <div className="v71-kpi-list">
      {shownKpi.length?shownKpi.map(it=>kpiMod.kind==='students'
       ?<div key={it.nim} className="v71-kpi-row">
        <div className="v71-kpi-row-main">
         <b>{it.nama_mahasiswa} <span className="muted" style={{fontWeight:500}}>({it.nim} · Angkatan {it.angkatan})</span></b>
         <small>{(it.reports||[]).length} prestasi terverifikasi: {(it.reports||[]).map(x=>`${x.nama_kegiatan} (${x.prestasi_diraih})`).join('; ')}</small>
        </div>
        <div className="inline-form" style={{flexShrink:0}}>
         <button type="button" className="btn soft small" onClick={()=>this.openModal({kpiModal:null,studentModal:{...it,total:(it.reports||[]).length}})}>Buka Daftar</button>
         <a className="btn soft small" href={'/detail/'+it.nim}>Profil</a>
        </div>
       </div>
       :<div key={it.id} className="v71-kpi-row">
        <div className="v71-kpi-row-main">
         <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:6}}><b>{it.nama_kegiatan}</b>{kpiMod.rankFilterable?rankBadge(it.prestasi_diraih):<span className="muted" style={{fontWeight:500}}>· {it.prestasi_diraih}</span>}</div>
         <small>{it.nama_mahasiswa} ({it.nim} · Angkatan {it.angkatan}) · {it.tingkat} · {it.waktu_kegiatan||it.tahun}</small>
        </div>
        <div className="inline-form" style={{flexShrink:0}}>
         <button type="button" className={'btn small '+(String(it.status_verifikasi||'').startsWith('Menunggu')?'primary':'soft')} onClick={()=>this.openModal({kpiModal:null,returnKpiModal:kpiMod,detail:it,creating:false,editing:null})}>{String(it.status_verifikasi||'').startsWith('Menunggu')?'Verifikasi':'Detail'}</button>
        </div>
       </div>):<p className="muted" style={{margin:0}}>{kq?'Tidak ada data yang cocok dengan pencarian.':'Tidak ada data pada cakupan ini.'}</p>}
     </div>
     <div className="inline-form" style={{justifyContent:'space-between'}}>
      <div>{applyHref&&<a className="btn primary small" href={applyHref}>Terapkan ke Tabel →</a>}</div>
      <button type="button" className="btn soft small" onClick={this.closeModal}>Tutup</button>
     </div>
    </div>
   </div>;})()}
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
    ['Lampirkan minimal 1 bukti','Unggah file PDF/gambar (Surat Tugas, Sertifikat, atau Bukti Prestasi maks. 5 MB) dan/atau tempel tautan bukti online. Kedua-duanya dapat diisi bersamaan tanpa saling menimpa.'],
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
      <label>Tautan Bukti (URL penyimpanan / publikasi)<input type="url" name="link_bukti_keikutsertaan" placeholder="https://..."/></label>
      <label>Unggah Bukti Prestasi (PDF/Gambar)<input type="file" name="file_bukti_keikutsertaan" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
     </div>
     <small>Anda bisa mengunggah file PDF sekaligus menempelkan tautan bukti; keduanya akan tampil di halaman pemeriksaan Kajur.</small>
     <button className="btn primary"><Icon name="cap"/> Kirim Laporan</button>
    </Form>
   </Card>
   <Card title="Riwayat Prestasi Saya" sub="Laporan sebelum verifikasi dapat diperbaiki. Laporan baru pada semester kuliah 1–4 yang telah terverifikasi otomatis diperhitungkan dalam estimasi kelulusan.">
    <Table cls="v71-table-spacious v71-table-compact" head={['Kegiatan','Jenjang & Tingkat','Capaian','Berkas Bukti','Status','Tindakan']} rows={rows.map(r=>{const locked=String(r.status_verifikasi||'').startsWith('Terverifikasi');const pillTone=locked?'success':r.status_verifikasi==='Ditolak'?'danger':r.status_verifikasi==='Tercatat (Pra-Kuliah)'?'neutral':'pending';return [
     <div><b>{r.nama_kegiatan}</b><small>{r.tempat_pelaksanaan} · {r.waktu_kegiatan}</small><small>Pembimbing: {r.nama_pembimbing||'—'}</small></div>,
     <div><span className="pill neutral">{formatJenjang(r.jenjang_prestasi)}</span><small>{r.jenis_prestasi} · {r.tingkat}{r.semester!=null?(Number(r.semester)===0?' · Pra-Kuliah (Sem 0)':` · Sem ${r.semester}`):''}</small></div>,
     <b>{r.prestasi_diraih}</b>,
     <EvidenceChipList row={r}/>,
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
       <label>Capaian Prestasi<Select name="prestasi_diraih" options={(() => { const cv = String(ed.prestasi_diraih || '').trim(); return cv && !CAPAIAN_OPTS.includes(cv) ? [cv, ...CAPAIAN_OPTS] : CAPAIAN_OPTS; })()} value={String(ed.prestasi_diraih || '').trim() || 'Juara 1'}/></label>
       <label>Nama Pembimbing<input name="nama_pembimbing" required defaultValue={ed.nama_pembimbing||''}/></label>
       <label>Ganti Surat Tugas (opsional)<input type="file" name="file_surat_tugas" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
       <label>Ganti Sertifikat (opsional)<input type="file" name="file_sertifikat" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
       <label>Tautan Bukti (URL penyimpanan / publikasi)<input type="url" name="link_bukti_keikutsertaan" defaultValue={ed.tautan_bukti||(ed.bukti_keikutsertaan?.startsWith('http')?ed.bukti_keikutsertaan:'')} placeholder="https://..."/></label>
       <label>Ganti Bukti Prestasi (opsional)<input type="file" name="file_bukti_keikutsertaan" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
      </div>
      <small>Kosongkan unggahan berkas jika tidak ingin mengganti berkas yang sudah ada.</small>
      <div className="inline-form"><button className="btn primary">Simpan Perubahan</button><button type="button" className="btn soft" onClick={()=>this.setState({editing:null})}>Batal</button></div>
     </Form>
    </div>
   </div>}
  </>;
 }
}
