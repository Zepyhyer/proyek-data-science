import React from 'react';

const MODE_LABELS={minat:'Khusus Minat',prestasi:'Khusus Prestasi'};
const invitePath=(m)=>m==='prestasi'?'/lapor-prestasi':'/isi-minat';

export const formatJenjang=(v)=>String(v||'').trim()==='Saat SMA'?'Pra-Kuliah':(v||'Saat Kuliah');

export function evidenceInfo(val){
 const s=String(val||'').trim();
 if(!s)return null;
 if(s.startsWith('contoh_'))return {kind:'sample',raw:s};
 if(s.startsWith('http://')||s.startsWith('https://'))return {kind:'link',url:s};
 const url='/topic3-uploads/'+encodeURIComponent(s);
 const dlUrl=url+'?download=1';
 if(/\.(png|jpe?g|webp|gif)$/i.test(s))return {kind:'image',url,dlUrl,raw:s};
 if(/\.pdf$/i.test(s))return {kind:'pdf',url,dlUrl,raw:s};
 return {kind:'file',url,dlUrl,raw:s};
}

export function collectEvidenceList(r){
 const hasBk=Boolean(String(r?.bukti_keikutsertaan||'').trim());
 const hasUrl=Boolean(String(r?.tautan_bukti||'').trim());
 const urlLbl=(hasBk&&hasUrl&&String(r.bukti_keikutsertaan).trim()!==String(r.tautan_bukti).trim())?'Tautan Bukti':'Bukti Prestasi';
 const rawList=[
  [urlLbl,r?.tautan_bukti],
  ['Surat Tugas',r?.surat_tugas],
  ['Sertifikat',r?.sertifikat],
  ['Bukti Prestasi',r?.bukti_keikutsertaan],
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

export function EvidenceChipList({row}){
 const items=collectEvidenceList(row);
 if(!items.length)return null;
 return <div className="v71-chip-list">
  {items.map((it,idx)=>it.info.kind==='sample'
   ?<span key={idx} className="pill neutral" style={{fontSize:11}}>{it.label} (Sampel)</span>
   :<a key={idx} className="v71-chip" href={it.info.url} target="_blank" rel="noreferrer">{it.label} ↗</a>)}
 </div>;
}

export function hasWholeWord(text,q){
 const k=String(q||'').trim();
 if(!k)return true;
 const esc=k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 return new RegExp('(^|[^a-z0-9\\-])'+esc+'($|[^a-z0-9\\-])','i').test(String(text||''));
}

export function ActionIcon({name}){
 if(name==='edit')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>;
 if(name==='trash')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>;
 if(name==='award')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>;
 if(name==='profile_card')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="M6.2 16c.6-1.6 5-1.6 5.6 0"/><path d="M14.5 9.5h3.5"/><path d="M14.5 13h3.5"/></svg>;
 if(name==='doc_check')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h6.5"/><path d="M14 2v5h5"/><path d="M9 10h4"/><path d="M9 14h2"/><circle cx="17.5" cy="16.5" r="4.2"/><path d="m15.8 16.5 1.1 1.1 2.2-2.2"/></svg>;
 if(name==='doc_search')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h5.5"/><path d="M14 2v5h5"/><path d="M9 10h3"/><path d="M9 14h2"/><circle cx="16.5" cy="16.5" r="3"/><path d="m21 21-2.2-2.2"/></svg>;
 if(name==='trophy')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a3 3 0 0 0 3 3"/><path d="M17 6h3v2a3 3 0 0 1-3 3"/><path d="M12 14v4"/><path d="M8 20h8"/></svg>;
 if(name==='check')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>;
 if(name==='clock')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>;
 if(name==='x')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>;
 if(name==='sort')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/><path d="m21 16-4 4-4-4"/><path d="M17 20V4"/></svg>;
 if(name==='paperclip')return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>;
 return null;
}

export function collectStudentPrestasi(r){
 const kuliah=Array.isArray(r?.prestasi_kuliah)?r.prestasi_kuliah:[];
 const praReports=Array.isArray(r?.prestasi_pra_kuliah)?r.prestasi_pra_kuliah:[];
 const repTexts=praReports.map(x=>String(x.nama_kegiatan||'').trim().toLowerCase()).filter(Boolean);
 const rawItems=Array.isArray(r?.prestasi_sma_items)?r.prestasi_sma_items:splitPrestasiItems(r?.prestasi_sma);
 const praExtra=rawItems.filter(txt=>{
  const low=txt.toLowerCase();
  return !repTexts.some(rep=>rep===low||rep.includes(low)||low.includes(rep));
 });
 const praCount=praReports.reduce((sum,rep)=>sum+Math.max(1,splitPrestasiItems(rep.nama_kegiatan).length),0)+praExtra.length;
 return {kuliah,kuliahCount:kuliah.length,praReports,praExtra,praCount};
}

const NON_INTEREST_HEAD_RE=/(?:\b(?:saat|ketika|selama|pernah|saya|aku|kami|osis|mpk|pramuka|pmr|paskibra|rohis|bendahara|ketua|wakil|sekretaris|anggota|koordinator|panitia|beasiswa|event|ukm|organisasi|pengalaman|mengurus|part\s*time|kuliah|sekolah|sma|smp)\b|\d{4})/i;
const ACH_DISP_SIG_RE=/\b(?:juara|peringkat|rank(?:ing)?|top\s*\d+|medali|emas|perak|perunggu|finalis|semifinalis|harapan|favorit|best|lolos|peraih|pemenang|piagam|sertifikat|beasiswa|osn|osk|osp|ksn|o2sn|fls2n|fls3n|lkti|kti|kir|pkm|gemastik|lidm|kmi|kihajar|lct|cbt|olimpiade|kompetisi|kejuaraan|turnamen|festival|hackathon|lomba|kontes|duta|presenter|pembicara|narasumber|panelis|penulis|tahfidz|hafiz\w*|mewakili|perwakilan|raimuna|porprov)\b/i;
const MIXED_ORG_STORY_RE=/\b(?:ketua\s+(?:osis|pramuka|pmr|mpk|rohis)|anggota\s+(?:sanggar|osis|pramuka|pmr)|lolos\s+jalur\s+snbp|masuk\s+eligible|aktif\s+mengikuti\s+berbagai)\b/i;

export function extractMinatDisplay(raw){
 const txt=String(raw||'').replace(/\s+/g,' ').trim();
 if(!txt||txt==='-'||txt==='—')return {mode:'empty',items:[],exp:'',summarized:false};
 const semi=txt.indexOf(';');
 if(semi>=0){
  const head=txt.slice(0,semi).trim();
  const rest=txt.slice(semi+1).trim();
  if(head&&head.length<=180&&!head.includes('.')&&!head.includes(':')&&!NON_INTEREST_HEAD_RE.test(head)){
   const items=head.split(',').map(x=>x.replace(/^[.\s]+|[.\s]+$/g,'')).filter(Boolean);
   if(items.length&&items.every(x=>x.length<=65&&!NON_INTEREST_HEAD_RE.test(x))){
    return {mode:'parsed',items,exp:rest,summarized:Boolean(rest)};
   }
  }
  return {mode:'raw',items:[],exp:'',summarized:false};
 }
 if(txt.length<=220&&!txt.includes('.')&&!txt.includes(':')&&!NON_INTEREST_HEAD_RE.test(txt)){
  const items=txt.split(',').map(x=>x.replace(/^[.\s]+|[.\s]+$/g,'')).filter(Boolean);
  if(items.length&&items.every(x=>x.length<=65&&!NON_INTEREST_HEAD_RE.test(x))){
   return {mode:'parsed',items,exp:'',summarized:false};
  }
 }
 return {mode:'raw',items:[],exp:'',summarized:false};
}

export function splitPrestasiItems(raw){
 const txt=String(raw||'').trim();
 if(!txt||txt==='-'||txt==='—')return [];
 let norm=txt
  .replace(/\bberturut\s*-\s*turut\b/gi,'berturut-turut')
  .replace(/(?:prestasi\s+)?(?:non[\s\-]*akademik|akademik)\s*:\s*/gi,'\n')
  .replace(/\s*,\s*(?:tetapi|tapi|namun|akan tetapi|melainkan)\s+/gi,'\n')
  .replace(/(?:^|\s)(\d{1,2})\.\s+/g,'\n')
  .replace(/(?:\r?\n|;|•)+/g,'\n')
  .replace(/(?:^|\s)-(?=\s*(?:juara|medali|peraih|peringkat|finalis|top|osn|lomba|olimpiade|raimuna|pertikara|gold)\b)/gi,'\n')
  .replace(/\s+-\s+/g,'\n')
  .replace(/\.\s+(?=(?:Juara|Medali|Peraih|Peringkat|Finalis|Harapan|Lolos|OSN|OSK|KSN|Lomba|Olimpiade|Kompetisi|Kejuaraan|Meraih|Masuk|Perwakilan|Top\s*\d+)\b)/gi,'\n');
 const out=[];const seen=new Set();
 for(const seg of norm.split('\n')){
  const parts=seg.split(/,(?![^()]*\))(?=\s*(?:Juara|Medali|Peraih|Peringkat|Finalis|Lomba|KSN|OSN|OSK|O2SN|FLS2N|FLS3N|Harapan|Lolos|Meraih|Top\s*\d+)\b)/i);
  for(const p of parts){
   let s=p.replace(/^(?:[-–•*]+|\d{1,2}\.)\s*/,'').replace(/[.,;\s]+$/,'').trim();
   if(!s||s.length<=2||/^(?:non akademik|akademik|pramuka)$/i.test(s))continue;
   if(MIXED_ORG_STORY_RE.test(s)||!ACH_DISP_SIG_RE.test(s))return [];
   if(s[0]&&s[0]===s[0].toLowerCase())s=s[0].toUpperCase()+s.slice(1);
   const k=s.toLowerCase();
   if(!seen.has(k)){seen.add(k);out.push(s);}
  }
 }
 return out;
}

export function PrestasiBulletList({text,items:directItems=null,max=0}){
 const rawTxt=String(text||'').trim();
 const parsed=Array.isArray(directItems)?directItems:splitPrestasiItems(rawTxt);
 if(!parsed.length){
  if(!rawTxt||rawTxt==='-'||rawTxt==='—')return <span>—</span>;
  return <span className={max?'v71-clamp-2':undefined}>{rawTxt}</span>;
 }
 const shown=max>0?parsed.slice(0,max):parsed;
 const rest=max>0?Math.max(0,parsed.length-max):0;
 if(shown.length===1&&rest===0)return <span className={max?'v71-clamp-2':undefined}>{shown[0]}</span>;
 return <div className="v71-prestasi-lines">{shown.map((it,i)=><div key={i} className="v71-prestasi-item"><span className="v71-prestasi-idx">{i+1}.</span><span className={max?'v71-clamp-2':undefined}>{it}</span></div>)}{rest>0&&<span className="v71-prestasi-more">+{rest} lainnya</span>}</div>;
}

export function dedupeKeywordLabels(r){
 const raw=(Array.isArray(r?.top_keyword_labels)&&r.top_keyword_labels.length)
  ?r.top_keyword_labels
  :(r?.top_keywords||[]).map(t=>({term:t,label:t}));
 const seen=new Set();const out=[];
 for(const item of raw){
  const lbl=String(item.label||item.term||'').trim();
  const key=lbl.toLowerCase();
  if(!lbl||key==='antar'||seen.has(key))continue;
  seen.add(key);out.push({term:item.term||lbl,label:lbl});
 }
 return out;
}

export class ColumnFilterMenu extends React.Component{
 constructor(props){super(props);this.ref=React.createRef();}
 componentDidMount(){document.addEventListener('mousedown',this.onDoc);document.addEventListener('keydown',this.onEsc);}
 componentWillUnmount(){document.removeEventListener('mousedown',this.onDoc);document.removeEventListener('keydown',this.onEsc);}
 onDoc=e=>{if(this.props.isOpen&&this.ref.current&&!this.ref.current.contains(e.target))this.props.onToggle(null);}
 onEsc=e=>{if(e.key==='Escape'&&this.props.isOpen)this.props.onToggle(null);}
 render(){
  const {id,label,isOpen,onToggle,isFiltered,alignRight,sections=[],app,basePath,q,url}=this.props;
  return <div className="v71-col-filter" ref={this.ref}>
   <button type="button" className={'v71-col-btn'+(isFiltered?' filtered':'')} aria-expanded={isOpen} onClick={()=>onToggle(isOpen?null:id)}>
    <span>{label}</span>{isFiltered&&<span className="v71-col-badge" title="Filter atau urutan aktif"/>}<span className="v71-sort-arrow" aria-hidden="true">{isOpen?'▴':'▾'}</span>
   </button>
   {isOpen&&<div className={'v71-col-menu'+(alignRight?' align-right':'')} role="menu">
    {sections.map((sec,si)=><React.Fragment key={sec.title+si}>
     {si>0&&<div className="v71-col-sep"/>}
     <div className="v71-col-sec">{sec.title}</div>
     {sec.items.map((it,ii)=><button key={ii} type="button" role="menuitem" className={'v71-col-opt'+(it.active?' active':'')} onClick={()=>{onToggle(null);app.go(url(basePath,{...q,...it.params,p:1}));}}>
      <span>{it.label}</span>{it.active&&<span aria-hidden="true">✓</span>}
     </button>)}
    </React.Fragment>)}
   </div>}
  </div>;
 }
}

export class ActionMenu extends React.Component{
 constructor(props){super(props);this.ref=React.createRef();}
 componentDidMount(){document.addEventListener('mousedown',this.onDoc);document.addEventListener('keydown',this.onEsc);}
 componentWillUnmount(){document.removeEventListener('mousedown',this.onDoc);document.removeEventListener('keydown',this.onEsc);}
 onDoc=e=>{if(this.props.isOpen&&this.ref.current&&!this.ref.current.contains(e.target))this.props.onToggle(null);}
 onEsc=e=>{if(e.key==='Escape'&&this.props.isOpen)this.props.onToggle(null);}
 render(){
  const {id,isOpen,onToggle,items=[],label='Tindakan lainnya'}=this.props;
  return <div className="v71-col-filter" ref={this.ref}>
   <button type="button" className="btn soft small v71-more-btn" aria-haspopup="menu" aria-expanded={isOpen} aria-label={label} title={label} onClick={()=>onToggle(isOpen?null:id)}>⋮</button>
   {isOpen&&<div className="v71-col-menu align-right v71-action-menu" role="menu">
    {items.map((it,i)=>it.href
     ?<a key={i} role="menuitem" href={it.href} className={'v71-col-opt'+(it.danger?' danger':'')} onClick={()=>onToggle(null)}>{it.label}</a>
     :<button key={i} type="button" role="menuitem" className={'v71-col-opt'+(it.danger?' danger':'')} onClick={()=>{onToggle(null);it.onClick?.();}}>{it.label}</button>)}
   </div>}
  </div>;
 }
}

export function SortHeader({label,ascKey,descKey,firstDir='asc',currentSort,basePath,q,app,url}){
 const isAsc=currentSort===ascKey;const isDesc=currentSort===descKey;
 const next=isAsc?descKey:(isDesc?ascKey:(firstDir==='desc'?descKey:ascKey));
 const arrow=isAsc?'↑':(isDesc?'↓':'↕');
 return <button type="button" className={'v71-sort-th'+(isAsc||isDesc?' active':'')} aria-label={'Urutkan berdasarkan '+label} onClick={()=>app.go(url(basePath,{...q,sort:next,p:1}))}><span>{label}</span><span className="v71-sort-arrow" aria-hidden="true">{arrow}</span></button>;
}

export function HowToBox({title='Cara menggunakan',steps=[]}){
 return <details className="v75-details v71-howto-box">
  <summary>{title}</summary>
  <ol className="v71-howto-list">{steps.map((s,i)=><li key={i}><b>{s[0]}:</b> {s[1]}</li>)}</ol>
 </details>;
}

export function ClearAllModal({open,title,summaryText,action,onClose,confirmValue,onConfirmChange,app,d,Form}){
 if(!open)return null;
 const valid=String(confirmValue||'').trim().toUpperCase()==='HAPUS';
 return <div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div className="v71-modal" style={{width:'min(480px,100%)'}}>
   <div className="card-heading" style={{marginBottom:0}}><div><small>Konfirmasi Hapus Massal</small><h3>{title}</h3></div><button type="button" className="btn soft small" onClick={onClose}>Tutup ✕</button></div>
   {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
   <div className="v71-clear-warn">{summaryText}</div>
   <Form app={app} d={d} action={action} cls="form-stack">
    <label>Ketik <b>HAPUS</b> untuk mengonfirmasi<input name="confirm_text" value={confirmValue} onChange={e=>onConfirmChange(e.target.value)} autoComplete="off" placeholder="HAPUS" required/></label>
    <div className="inline-form">
     <button className="btn v71-btn-danger" disabled={!valid}><ActionIcon name="trash"/> Kosongkan Semua Data</button>
     <button type="button" className="btn soft" onClick={onClose}>Batal</button>
    </div>
   </Form>
  </div>
 </div>;
}

export class InviteBox extends React.Component{
 constructor(props){super(props);this.state={copied:'',manage:false};this._timer=null;}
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
  const cardSub=isPres?'Formulir laporan prestasi tanpa login (otomatis Menunggu Verifikasi Kajur).':'Formulir pengisian minat mahasiswa tanpa login.';
  const defLabel=isPres?'Formulir Lapor Prestasi TI UHO':'Formulir Minat & Bakat TI UHO';
  const badgeAction=<div className="inline-form" style={{gap:8}}>
   <span className={'pill '+(isOpen?'success':'danger')}>{active?(isOpen?'Dibuka':'Ditutup'):'Belum Ada'}</span>
   <small style={{color:'var(--muted)',fontSize:12}}>{activeCount}/{invites.length} aktif</small>
   <button type="button" className="btn soft small" aria-expanded={this.state.manage} onClick={()=>this.setState(st=>({manage:!st.manage}))}>Kelola ({invites.length}) {this.state.manage?'▴':'▾'}</button>
  </div>;
  return <Card cls="v71-strip-card" title={cardTitle} sub={cardSub} action={badgeAction}>
   {active&&<div className="v71-invite-compact">
    <code className="v71-invite-url" title={full} style={isOpen?undefined:{opacity:.55,textDecoration:'line-through'}}>{full}</code>
    <div className="v71-invite-actions">
     <button type="button" className={'btn small '+(this.state.copied===active.token?'soft':'primary')} onClick={()=>this.copy(full,active.token)}>{this.state.copied===active.token?'Tersalin ✓':'Salin Link'}</button>
     <Form app={app} d={d} action="/minat/invite/toggle" style={{margin:0}}><input type="hidden" name="token" value={active.token}/><input type="hidden" name="is_active" value={isOpen?'0':'1'}/><button className={'btn small '+(isOpen?'soft':'primary')}>{isOpen?'Matikan':'Buka'}</button></Form>
     {isOpen&&<a className="btn soft small" href={path+'?token='+active.token}>Buka Form</a>}
    </div>
   </div>}
   {this.state.manage&&<div className="v71-invite-manage">
    <Form app={app} d={d} action="/minat/invite" cls="filterbar" style={{margin:0}}>
     <input type="hidden" name="form_mode" value={mode}/>
     <Select name="target_scope" options={['Semua Mahasiswa TI UHO','Mahasiswa Aktif 2023–2025','Angkatan 2026','Angkatan 2027']} value={active?.target_scope||'Semua Mahasiswa TI UHO'}/>
     <input name="label" defaultValue={defLabel} placeholder="Label tautan" style={{flex:1,minWidth:150}}/>
     <button className="btn primary small">Buat Baru</button>
     {activeCount>0&&<Form app={app} d={d} action="/minat/invite/close-all" style={{margin:0}}><input type="hidden" name="form_mode" value={mode}/><button className="btn soft small">Matikan Semua</button></Form>}
    </Form>
    {invites.length>0&&invites.map(inv=>{const on=Number(inv.is_active)===1;const link=location.origin+path+'?token='+inv.token;return <div key={inv.token} className="v71-invite-row" style={{padding:'6px 10px'}}>
     <span className={'pill '+(on?'success':'danger')} style={{fontSize:11}}>{on?'Dibuka':'Ditutup'}</span>
     <div style={{flex:1,minWidth:160}}><b style={{fontSize:12,display:'block'}}>{inv.label}</b><small>{inv.target_scope} · <code>?token={inv.token}</code></small></div>
     <div className="v71-invite-actions">
      {on&&<button type="button" className={'btn small '+(this.state.copied===inv.token?'primary':'soft')} onClick={()=>this.copy(link,inv.token)}>{this.state.copied===inv.token?'Tersalin ✓':'Salin'}</button>}
      <Form app={app} d={d} action="/minat/invite/toggle" style={{margin:0}}><input type="hidden" name="token" value={inv.token}/><input type="hidden" name="is_active" value={on?'0':'1'}/><button className={'btn small '+(on?'soft':'primary')}>{on?'Matikan':'Buka'}</button></Form>
     </div>
    </div>})}
   </div>}
  </Card>;
 }
}

function RecBox({rec,recs,fmt}){
 const list=Array.isArray(recs)&&recs.length?recs:(rec?.items||[]);
 if(list.length){
  return <div className="v71-bar-list" style={{marginTop:10}}>{list.map((it,i)=>{const terms=(it.matched_labels&&it.matched_labels.length)?it.matched_labels:(it.matched_terms||[]);return <div key={it.name+i} className="v71-bar-btn"><div className="v71-bar-head"><span><span className="pill pending" style={{marginRight:6,fontSize:10}}>{it.kind||'Saran'}</span>{it.name}</span><b>{fmt(it.score,1)}%</b></div><div className="progress" style={{margin:0}}><i style={{width:Math.min(100,it.score||0)+'%'}}/></div><div style={{display:'flex',flexWrap:'wrap',gap:'4px 10px',alignItems:'center'}}>{terms.length>0&&<small>Kata cocok: {terms.join(', ')}</small>}{it.url&&<a href={it.url} target="_blank" rel="noreferrer" style={{fontSize:11,color:'#2158cf',fontWeight:600}}>{it.url.replace(/^https?:\/\//,'')} ↗</a>}</div></div>;})}</div>;
 }
 if(!rec)return null;
 return <div style={{marginTop:12,display:'grid',gap:8}}><div><b>Saran Kompetisi / Lomba:</b><div className="v71-chip-list">{(rec.lomba||[]).map(x=><span className="v71-chip" key={x}>{x}</span>)}</div></div><div><b>Saran UKM &amp; Komunitas:</b><div className="v71-chip-list">{(rec.ukm||[]).map(x=><span className="v71-chip" key={x}>{x}</span>)}</div></div><div><b>Saran Organisasi &amp; Divisi HMJ:</b><div className="v71-chip-list">{(rec.hmj||[]).map(x=><span className="v71-chip" key={x}>{x}</span>)}</div></div></div>;
}

export function KpiSearchInput({value,onChange,placeholder,Icon}){
 return <div className="v71-search-input" style={{minHeight:36,height:36}}>
  {Icon&&<Icon name="search"/>}
  <input type="search" value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}/>
  {Boolean(value)&&<button type="button" className="v71-search-clear" aria-label="Bersihkan" onClick={()=>onChange('')}>✕</button>}
 </div>;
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
  this.state={detailModal:null,detailTab:'minat',kpiModal:null,kpiSearch:'',kpiTag:'',kpiFillTab:'sudah',editing:null,creating:false,clearAllOpen:false,clearConfirm:'',qInput:props.d?.query?.q||'',selectMode:false,selected:[],selectAllFiltered:false,formNim:'',formNama:'',formAngkatan:2027,openColMenu:null,openActionMenu:null,recTab:'lomba'};
 }
 onKey=e=>{if(e.key==='Escape'&&(this.state.detailModal||this.state.kpiModal||this.state.creating||this.state.editing||this.state.clearAllOpen))this.closeModals();}
 componentDidMount(){window.addEventListener('keydown',this.onKey);}
 componentWillUnmount(){window.removeEventListener('keydown',this.onKey);}
 closeModals=()=>{this.props.app?.setState?.({error:'',actionError:''});this.setState({detailModal:null,kpiModal:null,kpiSearch:'',kpiTag:'',kpiFillTab:'sudah',creating:false,editing:null,clearAllOpen:false,clearConfirm:''});}
 openForm=st=>{this.props.app?.setState?.({error:'',actionError:''});this.setState(st);}
 componentDidUpdate(prev){
  if(prev.d!==this.props.d){
   const nextQ=this.props.d?.query?.q||'';
   this.setState({editing:null,creating:false,detailModal:null,kpiModal:null,kpiSearch:'',kpiTag:'',kpiFillTab:'sudah',clearAllOpen:false,clearConfirm:'',selectMode:false,selected:[],selectAllFiltered:false,qInput:nextQ,openColMenu:null,openActionMenu:null});
  }
 }
 buildSuggestGroups=()=>{
  const qRaw=String(this.state.qInput||'').trim().toLowerCase();
  if(!qRaw)return [];
  const t3=this.props.d?.topic3||{};
  const stuPool=t3.suggest_students||t3.records||[];
  const mhs=stuPool.filter(s=>String(s.nim||'').toLowerCase().startsWith(qRaw)||hasWholeWord(s.nama,qRaw)||hasWholeWord(s.minat||'',qRaw)).slice(0,4).map(s=>({
   key:'mhs-'+s.nim,kind:'student',nim:s.nim,label:s.nama,
   sub:`${s.nim} · Angkatan ${s.angkatan}`+(s.minat?` · ${s.minat}`:''),
   badge:s.has_minat?'Sudah Isi':'Belum',badgeTone:s.has_minat?'success':'pending',
  }));
  const tags=(t3.popular_interests||[]).filter(t=>hasWholeWord(`${t.term} ${t.label}`,qRaw)).slice(0,3).map(t=>({
   key:'tag-'+t.term,kind:'tag',term:t.term,label:t.label,sub:`${t.count} mahasiswa cocok`,badge:'Kata Kunci',badgeTone:'neutral',
  }));
  const recs=(t3.popular_recs||[]).filter(r=>hasWholeWord(`${r.name} ${r.kind}`,qRaw)).slice(0,3).map(r=>({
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
  const t3=d.topic3||{popular_interests:[],popular_recs:[],popular_recs_1:[],popular_recs_2:[],popular_lomba_1:[],popular_lomba_2:[],popular_ukm_1:[],popular_ukm_2:[],categories:[],sources:[],table_rows:[],records:[],invites:[],talents:[],years:[]};
  const q=d.query||{};const popTerms=t3.popular_interests||[];
  const popLomba1=t3.popular_lomba_1||[];const popLomba2=t3.popular_lomba_2||[];
  const popUkm1=t3.popular_ukm_1||[];const popUkm2=t3.popular_ukm_2||[];
  const maxPop=Math.max(1,...popTerms.map(x=>x.count));
  const maxLomba1=Math.max(1,...popLomba1.map(x=>x.count));const maxLomba2=Math.max(1,...popLomba2.map(x=>x.count));
  const maxUkm1=Math.max(1,...popUkm1.map(x=>x.count));const maxUkm2=Math.max(1,...popUkm2.map(x=>x.count));
  const dMod=this.state.detailModal;const ed=this.state.editing;const viewMode=t3.view_mode||'aktif';const isAlumniMode=viewMode==='alumni';const hasFilter=Boolean(q.q||q.tag||q.rec||q.status||q.mhs_status||q.prestasi||q.year||q.kategori||q.sumber||q.arsip_status);
  const pageEligible=isAlumniMode?(t3.alumni_table_rows||[]).map(r=>r.nim):(t3.table_rows||[]).filter(r=>Boolean(r.minat||r.keyword_minat)).map(r=>r.nim);
  const allEligible=isAlumniMode?(t3.alumni_records||[]).map(r=>r.nim):(t3.records||[]).filter(r=>Boolean(r.minat||r.keyword_minat)).map(r=>r.nim);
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
   if(!isAlumniMode&&!hasFilter&&this.state.selectAllFiltered&&allEligible.length>pageEligible.length){
    this.openForm({clearAllOpen:true,clearConfirm:''});
    return;
   }
   const endpoint=isAlumniMode?'/minat/arsip/bulk-delete':'/minat/admin/bulk-delete';
   const goDel=()=>{const fd=new FormData();fd.append('csrf',d.csrf);fd.append('nims',targetNims.join(','));this.setState({selected:[],selectAllFiltered:false});app.submit(endpoint,fd);};
   const msg=isAlumniMode?`Hapus ${targetNims.length} data arsip alumni yang dipilih?`:`Hapus ${targetNims.length} data minat mahasiswa yang dipilih? Data profil akademik utama mahasiswa tetap aman.`;
   if(app?.askConfirm)app.askConfirm(msg,goDel);else if(window.confirm(msg))goDel();
  };
  const sortVal=q.sort||'angkatan_desc';
  const toggleColMenu=id=>this.setState({openColMenu:id,openActionMenu:null});
  const toggleActionMenu=id=>this.setState({openActionMenu:id,openColMenu:null});
  const deleteOneMinat=r=>{
   const msg=(isAlumniMode?'Hapus arsip minat alumni ':'Hapus data minat untuk ')+r.nama+' ('+r.nim+')?';
   const go=()=>{const fd=new FormData();fd.append('csrf',d.csrf);fd.append('nim',r.nim);app.submit(isAlumniMode?'/minat/arsip/delete':'/minat/admin/delete',fd);};
   if(app?.askConfirm)app.askConfirm(msg,go);else if(window.confirm(msg))go();
  };
  const mhsSections=[
   {title:'Urutkan Mahasiswa',items:[
    {label:'Nama A–Z',active:sortVal==='nama_asc',params:{sort:'nama_asc'}},
    {label:'Nama Z–A',active:sortVal==='nama_desc',params:{sort:'nama_desc'}},
   ]},
   {title:'Status Mahasiswa',items:[
    {label:'Semua mahasiswa',active:q.mhs_status!=='aktif'&&q.status!=='aktif',params:{mhs_status:'',status:q.status==='aktif'?'':(q.status||'')}},
    {label:'Mahasiswa Aktif',active:q.mhs_status==='aktif'||q.status==='aktif',params:{mhs_status:'aktif'}},
   ]},
  ];
  const nimSections=[
   {title:'Urutkan NIM',items:[
    {label:'NIM A–Z (Terkecil)',active:sortVal==='nim_asc',params:{sort:'nim_asc'}},
    {label:'NIM Z–A (Terbesar)',active:sortVal==='nim_desc',params:{sort:'nim_desc'}},
   ]},
  ];
  const angkSections=[
   {title:'Urutkan Angkatan',items:[
    {label:'Angkatan terbaru',active:sortVal==='angkatan_desc',params:{sort:'angkatan_desc'}},
    {label:'Angkatan terlama',active:sortVal==='angkatan_asc',params:{sort:'angkatan_asc'}},
   ]},
   {title:'Filter Angkatan',items:[
    {label:'Semua angkatan',active:!q.year,params:{year:''}},
    ...(t3.years||[]).map(y=>({label:'Angkatan '+y,active:String(q.year||'')===String(y),params:{year:String(y)}})),
   ]},
  ];
  const minatSections=[
   {title:'Status Pengisian Minat',items:[
    {label:'Semua minat',active:!['sudah','belum'].includes(q.status||'')&&!q.tag,params:{status:['sudah','belum'].includes(q.status||'')?'':(q.status||''),tag:''}},
    {label:'Sudah Mengisi Minat',active:q.status==='sudah',params:{status:'sudah'}},
    {label:'Belum Mengisi Minat',active:q.status==='belum',params:{status:'belum',rec:'',sumber:'',tag:''}},
   ]},
   ...(popTerms.length?[{title:'Topik Minat',items:[
    {label:'Semua topik minat',active:!q.tag,params:{tag:''}},
    ...popTerms.slice(0,6).map(it=>({label:`${it.label} (${it.count})`,active:q.tag===it.term,params:{tag:it.term,status:q.status==='belum'?'':(q.status||'')}})),
   ]}]:[]),
   ...(t3.sources?.length?[{title:'Sumber Input',items:[
    {label:'Semua sumber',active:!q.sumber,params:{sumber:''}},
    ...(t3.sources||[]).map(s=>({label:s,active:q.sumber===s,params:{sumber:s,status:q.status==='belum'?'':(q.status||'')}})),
   ]}]:[]),
  ];
  const prestasiSections=[
   {title:'Filter Prestasi',items:[
    {label:'Semua (ada & belum)',active:!q.prestasi&&q.status!=='bibit',params:{prestasi:'',status:q.status==='bibit'?'':(q.status||'')}},
    {label:'Punya Prestasi',active:q.prestasi==='punya',params:{prestasi:'punya',status:q.status==='bibit'?'':(q.status||'')}},
    {label:'Prestasi Saat Kuliah',active:q.prestasi==='kuliah',params:{prestasi:'kuliah',status:q.status==='bibit'?'':(q.status||'')}},
    {label:'Prestasi Pra-Kuliah',active:q.prestasi==='pra'||q.status==='bibit',params:{prestasi:'pra',status:q.status==='bibit'?'':(q.status||'')}},
    {label:'Belum Ada Prestasi',active:q.prestasi==='belum',params:{prestasi:'belum',status:q.status==='bibit'?'':(q.status||'')}},
   ]},
  ];
  const recSections=[
   {title:'Urutkan Skor',items:[
    {label:'Skor tertinggi',active:sortVal==='skor_desc',params:{sort:'skor_desc'}},
    {label:'Skor terendah',active:sortVal==='skor_asc',params:{sort:'skor_asc'}},
   ]},
   {title:'Filter Rekomendasi',items:[
    {label:'Semua rekomendasi',active:!(q.rec||q.kategori),params:{rec:'',kategori:''}},
    ...(t3.categories||[]).map(c=>({label:c,active:(q.rec||q.kategori)===c,params:{rec:c,kategori:'',status:q.status==='belum'?'':(q.status||'')}})),
   ]},
  ];
  const kpi=t3.kpi||{mhs_count:t3.aktif_count??0,scope_filled:t3.aktif_filled??0,prestasi_awal:t3.bibit_unclaimed??0,top_interest_label:popTerms[0]?.label||'',top_interest_count:popTerms[0]?.count||0,berprestasi_kuliah:t3.aktif_berprestasi_kuliah??0,berprestasi_pct:t3.aktif_prestasi_pct??0};
  const kpiYears=(t3.years||[]).slice(0,6);
  const exportQuery={...q,q:this.state.qInput,view:viewMode};
  const allFilteredRecs=t3.records||[];
  const kpiAllStudents=allFilteredRecs;
  const kpiFilledStudents=allFilteredRecs.filter(r=>Boolean(r.minat||r.keyword_minat));
  const kpiUnfilledStudents=allFilteredRecs.filter(r=>!Boolean(r.minat||r.keyword_minat));
  const kpiBibitStudents=allFilteredRecs.filter(r=>Boolean(r.is_bibit));
  const kpiTopInterestStudents=kpi.top_interest_label?allFilteredRecs.filter(r=>dedupeKeywordLabels(r).some(k=>k.label===kpi.top_interest_label)):[];
  const kpiKuliahStudents=allFilteredRecs.filter(r=>Boolean(r.has_kuliah_ver));
  const onlyYearFilter=Boolean(q.year&&!q.q&&!q.tag&&!q.rec&&!q.status&&!q.mhs_status&&!q.prestasi&&!q.kategori&&!q.sumber);
  const isBelumMode=q.status==='belum';
  const kpiFillName=isBelumMode?'Belum Mengisi Minat':(onlyYearFilter?('Mengisi Minat '+q.year):(hasFilter?'Sudah Mengisi (Filter)':'Sudah Mengisi Minat'));
  const kpiFillVal=isBelumMode?(kpi.mhs_count??kpiUnfilledStudents.length):(kpi.scope_filled??kpiFilledStudents.length);
  const kpiFillSub=isBelumMode?'Belum ada isian minat · Klik untuk rincian':('dari '+(kpi.mhs_count??kpiAllStudents.length)+' mahasiswa aktif'+(kpiUnfilledStudents.length?` (${kpiUnfilledStudents.length} belum)`:'')+' · Klik untuk rincian');
  const kpiMod=this.state.kpiModal;
  return <>
   {!isAlumniMode&&<>
    <div className="v71-cohort-bar" role="region" aria-label="Pilih angkatan ringkasan KPI">
     <small>Angkatan:</small>
     <a className={'v71-chip-btn '+(!q.year?'active':'')} href={url('/minat-bakat',{...q,year:'',p:1})}>Semua Aktif</a>
     {kpiYears.map(y=><a key={y} className={'v71-chip-btn '+(String(q.year||'')===String(y)?'active':'')} href={url('/minat-bakat',{...q,year:String(q.year||'')===String(y)?'':String(y),p:1})}>{y}</a>)}
    </div>
    <div className="stats">
     <Stat name={kpiFillName} v={kpiFillVal} icon="users" sub={kpiFillSub} onClick={()=>this.openForm({kpiModal:{title:'',sub:isBelumMode?'Daftar mahasiswa aktif yang belum mengisi minat sesuai filter.':'Daftar mahasiswa aktif yang sudah atau belum mengisi minat pada cakupan filter aktif.',kind:'fill'},kpiSearch:'',kpiTag:'',kpiFillTab:isBelumMode?'belum':'sudah'})}/>
     <Stat name="Prestasi Pra-Kuliah" v={kpi.prestasi_awal??0} icon="target" color={(kpi.prestasi_awal??0)?'gold':'green'} sub="Belum ada prestasi kuliah · Klik untuk rincian" onClick={()=>this.openForm({kpiModal:{title:`Prestasi Pra-Kuliah (${kpiBibitStudents.length} mahasiswa)`,sub:'Mahasiswa dengan prestasi sebelum kuliah yang belum tercatat berprestasi kuliah.',kind:'pra',items:kpiBibitStudents},kpiSearch:'',kpiTag:''})}/>
     <Stat name="Minat Terbanyak" v={kpi.top_interest_count??0} icon="chart" color="green" sub={(kpi.top_interest_label?`${kpi.top_interest_label} (${kpi.top_interest_count} mhs)`:'Belum ada data minat')+' · Klik untuk rincian'} onClick={()=>this.openForm({kpiModal:{title:`Minat Terbanyak: ${kpi.top_interest_label||'Belum ada'} (${kpiTopInterestStudents.length} mahasiswa)`,sub:'Pilih minat populer pada cakupan filter aktif atau cari mahasiswa secara langsung.',kind:'tag',tagTerm:kpi.top_interest_term,items:kpiTopInterestStudents},kpiSearch:'',kpiTag:kpi.top_interest_label||popTerms[0]?.label||''})}/>
     <Stat name="Berprestasi Kuliah" v={kpi.berprestasi_kuliah??0} icon="cap" sub={fmt(kpi.berprestasi_pct??0,1)+'% mahasiswa (terverifikasi) · Klik untuk rincian'} onClick={()=>this.openForm({kpiModal:{title:`Mahasiswa Berprestasi Kuliah (${kpiKuliahStudents.length} mahasiswa)`,sub:'Mahasiswa yang memiliki prestasi saat kuliah berstatus terverifikasi.',kind:'kuliah',items:kpiKuliahStudents},kpiSearch:''})}/>
    </div>
    <div className="v71-strips">
     <Card cls="v71-strip-card" title="Ekspor &amp; Impor Data Minat" sub="Unggah atau unduh data minat mahasiswa dalam format Excel/CSV." action={<div className="inline-form"><a className="btn primary small" href={url('/minat/export',exportQuery)} download><Icon name="download"/> Unduh Data</a><a className="btn soft small" href="/api/minat/template-csv" download>Contoh Format</a></div>}>
      <Form app={app} d={d} action="/minat/import-csv" multipart={true} cls="form-stack">
       <div className="v71-upload-zone">
        <div className="v71-upload-meta">
         <b>Pilih Berkas Data Minat</b>
         <small>Unggah berkas .csv untuk menambahkan atau memperbarui data minat mahasiswa sekaligus.</small>
        </div>
        <div className="v71-upload-ctrl">
         <input id="minat-import-file" aria-label="File CSV data minat" type="file" name="file" accept=".csv" required/>
         <button className="btn primary"><Icon name="download"/> Proses &amp; Impor</button>
        </div>
       </div>
      </Form>
     </Card>
     <InviteBox app={app} d={d} invites={t3.invites} ui={ui}/>
    </div>
   </>}
   {isAlumniMode&&<div className="v71-strips">
    <Card cls="v71-strip-card" title="Ekspor &amp; Impor Arsip Alumni" sub="Unggah atau unduh data arsip minat alumni dalam format Excel/CSV." action={<div className="inline-form"><a className="btn primary small" href={url('/minat/export',exportQuery)} download><Icon name="download"/> Unduh Data</a><a className="btn soft small" href="/api/minat/arsip/template-csv" download>Contoh Format</a></div>}>
     <Form app={app} d={d} action="/minat/arsip/import-csv" multipart={true} cls="form-stack">
      <div className="v71-upload-zone">
       <div className="v71-upload-meta">
        <b>Pilih Berkas CSV Arsip Alumni</b>
        <small>Unggah berkas .csv untuk menambah atau memperbarui arsip minat alumni sekaligus.</small>
       </div>
       <div className="v71-upload-ctrl">
        <input id="minat-arsip-import-file" aria-label="File CSV arsip minat alumni" type="file" name="file" accept=".csv" required/>
        <button className="btn primary"><Icon name="download"/> Proses &amp; Impor</button>
       </div>
      </div>
     </Form>
    </Card>
   </div>}
   <Card title={isAlumniMode?'Arsip Alumni — Minat & Bakat':'Daftar Minat Mahasiswa'} sub={isAlumniMode?`Data arsip alumni (${t3.alumni_lulus_count??0} lulus/non-aktif, ${t3.alumni_aktif_count??0} masih aktif) terpisah dari rekap aktif 2023–2026.`:(hasFilter?'Menampilkan hasil pencarian atau filter yang dipilih.':undefined)} action={<div className="inline-form">{allEligible.length>0&&<button type="button" className={'btn small '+(this.state.selectMode?'primary':'soft')} onClick={()=>this.setState(st=>({selectMode:!st.selectMode,selected:[],selectAllFiltered:false}))}>{this.state.selectMode?'Batal Pilih':'Pilih Banyak'}</button>}<button type="button" className="btn primary small" onClick={()=>this.openForm({creating:true,editing:null,formNim:'',formNama:'',formAngkatan:isAlumniMode?2022:2027})}>{isAlumniMode?'+ Tambah Arsip':'+ Tambah Data'}</button></div>}>
    {isAlumniMode?<HowToBox title="Cara menggunakan Arsip Alumni Minat" steps={[
     ['Filter & urutkan di kolom','Klik judul kolom tabel (Nama ▾, NIM ▾, Angkatan ▾, Rekomendasi ▾) untuk menyaring status Lulus/Aktif atau mengurutkan data.'],
     ['Tambah, Edit, & Impor/Ekspor','Gunakan + Tambah Arsip, ikon Detail/Edit/Hapus di kolom Tindakan, atau kartu di atas untuk Impor/Unduh CSV arsip.'],
    ]}/>:<HowToBox title="Cara menggunakan halaman Minat &amp; Bakat" steps={[
     ['Cari & filter','Ketik nama, NIM, atau minat di kolom cari lalu klik Cari, atau klik salah satu minat pada kartu Minat yang Populer di bawah tabel.'],
     ['Filter & urutkan di kolom','Klik judul kolom tabel (Nama ▾, Angkatan ▾, Minat ▾, Prestasi ▾, Rekomendasi ▾) untuk menyaring atau mengurutkan langsung sesuai kolomnya.'],
     ['Tindakan cepat 1 klik','Klik kolom Minat, Prestasi, Rekomendasi, atau ikon Detail untuk membuka rincian lengkap mahasiswa; gunakan ikon Pensil untuk Edit dan ikon Sampah untuk Hapus.'],
     ['Hapus banyak','Klik Pilih Banyak di pojok kanan tabel untuk memunculkan kotak centang dan menghapus beberapa data sekaligus.'],
    ]}/>}
    <Form app={app} d={d} action="/minat-bakat" method="get" cls="v8-filter-toolbar v71-toolbar-compact">
     <input type="hidden" name="p" value="1"/>
     {isAlumniMode&&<input type="hidden" name="view" value="alumni"/>}
     {q.arsip_status&&<input type="hidden" name="arsip_status" value={q.arsip_status}/>}
     {q.status&&<input type="hidden" name="status" value={q.status}/>}
     {q.mhs_status&&<input type="hidden" name="mhs_status" value={q.mhs_status}/>}
     {q.prestasi&&<input type="hidden" name="prestasi" value={q.prestasi}/>}
     {q.year&&<input type="hidden" name="year" value={q.year}/>}
     {q.sumber&&<input type="hidden" name="sumber" value={q.sumber}/>}
     {(q.rec||q.kategori)&&<input type="hidden" name="rec" value={q.rec||q.kategori}/>}
     {q.tag&&<input type="hidden" name="tag" value={q.tag}/>}
     <div className="v71-searchbar-strip" style={{marginBottom:0}}>
      <SearchSuggest id="minat-search-q" name="q" value={this.state.qInput} onChange={v=>this.setState({qInput:v})} onClear={()=>{if(q.q)app.go(url('/minat-bakat',{...q,q:'',view:viewMode,p:1}));}} placeholder="Cari NIM, nama mahasiswa, minat, atau prestasi..." groups={isAlumniMode?[]:this.buildSuggestGroups()} Icon={Icon} onSelectItem={it=>{
       if(it.kind==='student')app.go(url('/minat-bakat',{...q,q:it.nim,status:'',p:1}));
       else if(it.kind==='tag')app.go(url('/minat-bakat',{...q,q:'',tag:it.term,p:1}));
       else if(it.kind==='rec')app.go(url('/minat-bakat',{...q,q:'',rec:it.recName,status:'',p:1}));
      }}/>
      <div className="v71-sort-compact">
       <ActionIcon name="sort"/>
       <Select name="sort" options={[['angkatan_desc','Angkatan Terbaru'],['angkatan_asc','Angkatan Terlama'],['nim_asc','NIM (A–Z)'],['nim_desc','NIM (Z–A)'],['nama_asc','Nama (A–Z)'],['nama_desc','Nama (Z–A)'],['skor_desc','Skor Tertinggi'],['skor_asc','Skor Terendah']]} value={sortVal} onChange={e=>e.currentTarget.form?.requestSubmit()}/>
      </div>
      <button className="btn primary small">Cari</button>
      {hasFilter&&<a className="btn soft small" href={isAlumniMode?url('/minat-bakat',{view:'alumni'}):'/minat-bakat'}>Reset</a>}
      <span className="v71-count-pill">{isAlumniMode?`${t3.alumni_records?.length??0} Arsip`:`${t3.records?.length??0} Mhs`}</span>
     </div>
    </Form>
    {(this.state.selectMode||targetNims.length>0)&&<div className="v71-bulk-bar" role="region" aria-label="Aksi data minat terpilih">
     <div className="v71-bulk-info">
      <b>{targetNims.length?`${targetNims.length} data minat terpilih`:'Mode pilih banyak aktif — centang baris untuk dihapus'}</b>
      {!this.state.selectAllFiltered&&allPageChecked&&allEligible.length>pageEligible.length&&<button type="button" className="btn soft small" onClick={()=>this.setState({selectAllFiltered:true})}>{hasFilter?`Pilih semua ${allEligible.length} data sesuai filter`:`Pilih seluruh ${allEligible.length} data`}</button>}
      {this.state.selectAllFiltered&&<small>{hasFilter?'Semua data terisi yang cocok dengan filter aktif telah dipilih.':'Seluruh data minat di semua halaman telah dipilih.'}</small>}
     </div>
     <div className="v71-bulk-actions">
      {targetNims.length>0&&<button type="button" className="btn v71-btn-danger small" onClick={confirmBulk}>Hapus Terpilih ({targetNims.length})</button>}
      <button type="button" className="btn soft small" onClick={()=>this.setState({selectMode:false,selected:[],selectAllFiltered:false})}>Batal</button>
     </div>
    </div>}
    {isAlumniMode?<Table cls="v71-table-spacious v71-table-compact" head={[
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label="Pilih semua arsip di halaman ini" disabled={!pageEligible.length} checked={allPageChecked} onChange={togglePage}/></div>]:[]),
     <ColumnFilterMenu id="mhs" label="Nama" isOpen={this.state.openColMenu==='mhs'} onToggle={toggleColMenu} isFiltered={sortVal==='nama_asc'||sortVal==='nama_desc'} sections={[{title:'Urutkan Mahasiswa',items:[{label:'Nama A–Z',active:sortVal==='nama_asc',params:{sort:'nama_asc'}},{label:'Nama Z–A',active:sortVal==='nama_desc',params:{sort:'nama_desc'}}]}]} app={app} basePath="/minat-bakat" q={q} url={url}/>,
     <ColumnFilterMenu id="nim" label="NIM" isOpen={this.state.openColMenu==='nim'} onToggle={toggleColMenu} isFiltered={sortVal==='nim_asc'||sortVal==='nim_desc'} sections={nimSections} app={app} basePath="/minat-bakat" q={q} url={url}/>,
     <ColumnFilterMenu id="angk" label="Angkatan" isOpen={this.state.openColMenu==='angk'} onToggle={toggleColMenu} isFiltered={Boolean(q.arsip_status||sortVal==='angkatan_asc')} sections={[{title:'Filter Status',items:[{label:`Semua (${t3.alumni_total??0})`,active:!q.arsip_status,params:{arsip_status:''}},{label:`Lulus / Alumni (${t3.alumni_lulus_count??0})`,active:q.arsip_status==='lulus',params:{arsip_status:'lulus'}},{label:`Masih Aktif (${t3.alumni_aktif_count??0})`,active:q.arsip_status==='aktif',params:{arsip_status:'aktif'}}]},{title:'Urutkan Angkatan',items:[{label:'Terbaru dulu',active:sortVal==='angkatan_desc',params:{sort:'angkatan_desc'}},{label:'Terlama dulu',active:sortVal==='angkatan_asc',params:{sort:'angkatan_asc'}}]}]} app={app} basePath="/minat-bakat" q={q} url={url}/>,
     'No. WA','Minat','Prestasi SMA',
     <ColumnFilterMenu id="rec" label="Rekomendasi" isOpen={this.state.openColMenu==='rec'} onToggle={toggleColMenu} isFiltered={sortVal==='skor_desc'||sortVal==='skor_asc'} alignRight={true} sections={[{title:'Urutkan Skor',items:[{label:'Skor tertinggi',active:sortVal==='skor_desc',params:{sort:'skor_desc'}},{label:'Skor terendah',active:sortVal==='skor_asc',params:{sort:'skor_asc'}}]}]} app={app} basePath="/minat-bakat" q={q} url={url}/>,
     'Tindakan'
    ]} rows={(t3.alumni_table_rows||[]).map(r=>{const mTxt=String(r.minat||r.keyword_minat||'');const md=extractMinatDisplay(mTxt);const shown=md.mode==='parsed'?md.items.join(', '):mTxt;const topRec=r.recommendations?.[0];const prs=collectStudentPrestasi(r);const praList=[...prs.praReports.map(x=>x.nama_kegiatan),...prs.praExtra].filter(Boolean);const pTxt=praList.join('; ')||String(r.prestasi_sma||'');const checked=this.state.selectAllFiltered||selSet.has(r.nim);return [
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label={'Pilih '+r.nama} checked={checked} onChange={()=>toggleOne(r.nim)}/></div>]:[]),
     <div className="person"><span className="avatar">{String(r.nama||'?')[0]}</span><b><a href={'/detail/'+r.nim} title={r.nama}>{r.nama}</a></b></div>,
     <span className="v71-nim-cell">{r.nim}</span>,
     <div style={{display:'flex',gap:4,alignItems:'center',flexWrap:'wrap'}}><span className="v71-angk-tag">{r.angkatan}</span><span className={'pill '+(r.status_mahasiswa==='Aktif'?'success':'neutral')} style={{fontSize:10.5}}>{r.status_mahasiswa||'Lulus'}</span></div>,
     r.wa_url?<a className="v71-wa-btn" href={r.wa_url} target="_blank" rel="noreferrer">{r.no_hp}</a>:<span className="muted">—</span>,
     <div style={{maxWidth:180}}>{mTxt?<button type="button" className="v71-cell-link" style={{width:'100%'}} title="Klik untuk lihat isian minat lengkap" onClick={()=>this.openForm({detailModal:r,detailTab:'minat'})}><span className="v71-clamp-2">{shown}</span></button>:<span className="muted">—</span>}</div>,
     pTxt?<button type="button" className="v71-cell-link" style={{maxWidth:195}} title="Klik untuk lihat prestasi" onClick={()=>this.openForm({detailModal:r,detailTab:'prestasi'})}><span className="v71-clamp-2">{pTxt}</span></button>:<span className="muted">—</span>,
     topRec?<button type="button" className="v71-cell-link" style={{maxWidth:165,gap:2}} title="Klik untuk lihat rekomendasi" onClick={()=>this.openForm({detailModal:r,detailTab:'rekomendasi'})}><span className="pill success" style={{justifySelf:'start'}}>{fmt(topRec.score,0)}% · {topRec.kind}</span><small className="v71-clamp-1" title={topRec.name}>{topRec.name}</small></button>:<span className="muted">—</span>,
     <div className="v71-icon-aksi">
      <button type="button" className="btn primary small v71-icon-btn" title="Lihat Detail Arsip" aria-label={'Lihat detail '+r.nama} onClick={()=>this.openForm({detailModal:r,detailTab:'minat'})}><ActionIcon name="doc_search"/></button>
      <button type="button" className="btn soft small v71-icon-btn" title="Edit Arsip Alumni" aria-label={'Edit arsip '+r.nama} onClick={()=>this.openForm({editing:r,creating:false,formNim:r.nim,formNama:r.nama,formAngkatan:r.angkatan})}><ActionIcon name="edit"/></button>
      <button type="button" className="btn v71-btn-danger-soft small v71-icon-btn" title="Hapus Arsip Alumni" aria-label={'Hapus arsip '+r.nama} onClick={()=>deleteOneMinat(r)}><ActionIcon name="trash"/></button>
     </div>
    ];})}/>:<Table cls="v71-table-spacious v71-table-compact" head={[
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label="Pilih semua di halaman ini" disabled={!pageEligible.length} checked={allPageChecked} onChange={togglePage}/></div>]:[]),
     <ColumnFilterMenu id="mhs" label="Nama" isOpen={this.state.openColMenu==='mhs'} onToggle={toggleColMenu} isFiltered={Boolean(q.mhs_status==='aktif'||q.status==='aktif'||sortVal==='nama_asc'||sortVal==='nama_desc')} sections={mhsSections} app={app} basePath="/minat-bakat" q={q} url={url}/>,
     <ColumnFilterMenu id="nim" label="NIM" isOpen={this.state.openColMenu==='nim'} onToggle={toggleColMenu} isFiltered={sortVal==='nim_asc'||sortVal==='nim_desc'} sections={nimSections} app={app} basePath="/minat-bakat" q={q} url={url}/>,
     <ColumnFilterMenu id="angk" label="Angkatan" isOpen={this.state.openColMenu==='angk'} onToggle={toggleColMenu} isFiltered={Boolean(q.year||sortVal==='angkatan_asc')} sections={angkSections} app={app} basePath="/minat-bakat" q={q} url={url}/>,
     'No. WA',
     <ColumnFilterMenu id="minat" label="Minat" isOpen={this.state.openColMenu==='minat'} onToggle={toggleColMenu} isFiltered={Boolean(['sudah','belum'].includes(q.status||'')||q.tag||q.sumber)} sections={minatSections} app={app} basePath="/minat-bakat" q={q} url={url}/>,
     <ColumnFilterMenu id="prs" label="Prestasi" isOpen={this.state.openColMenu==='prs'} onToggle={toggleColMenu} isFiltered={Boolean(q.prestasi||q.status==='bibit')} sections={prestasiSections} app={app} basePath="/minat-bakat" q={q} url={url}/>,
     <ColumnFilterMenu id="rec" label="Rekomendasi" isOpen={this.state.openColMenu==='rec'} onToggle={toggleColMenu} isFiltered={Boolean(q.rec||q.kategori||sortVal==='skor_desc'||sortVal==='skor_asc')} alignRight={true} sections={recSections} app={app} basePath="/minat-bakat" q={q} url={url}/>,
     'Tindakan'
    ]} rows={(t3.table_rows||[]).map(r=>{const hasData=Boolean(r.minat||r.keyword_minat);const checked=hasData&&(this.state.selectAllFiltered||selSet.has(r.nim));const topRec=r.recommendations?.[0];const prs=collectStudentPrestasi(r);return [
     ...(this.state.selectMode?[<div className="v71-check-cell"><input type="checkbox" aria-label={'Pilih '+r.nama} disabled={!hasData} title={hasData?'Pilih untuk hapus massal':'Belum mengisi minat'} checked={checked} onChange={()=>toggleOne(r.nim)}/></div>]:[]),
     <div className="person"><span className="avatar">{String(r.nama||'?')[0]}</span><b><a href={'/detail/'+r.nim} title={r.nama}>{r.nama}</a></b></div>,
     <span className="v71-nim-cell">{r.nim}</span>,
     <span className="v71-angk-tag">{r.angkatan}</span>,
     r.wa_url?<a className="v71-wa-btn" href={r.wa_url} target="_blank" rel="noreferrer">{r.no_hp}</a>:<span className="muted">—</span>,
     <div style={{maxWidth:180}}>{hasData?(()=>{const mTxt=String(r.minat||r.keyword_minat||'');const md=extractMinatDisplay(mTxt);const shown=md.mode==='parsed'?md.items.join(', '):mTxt;return <button type="button" className="v71-cell-link" style={{width:'100%'}} title="Klik untuk lihat isian minat lengkap" aria-label={'Lihat minat lengkap '+r.nama} onClick={()=>this.openForm({detailModal:r,detailTab:'minat'})}><span className="v71-clamp-2">{shown}</span></button>;})():<span className="muted">—</span>}</div>,
     (prs.kuliahCount>0||prs.praCount>0)?<button type="button" className="v71-cell-link" style={{maxWidth:195,gap:4}} title="Klik untuk lihat daftar prestasi lengkap" aria-label={'Lihat prestasi lengkap '+r.nama} onClick={()=>this.openForm({detailModal:r,detailTab:'prestasi'})}>
      {prs.kuliahCount>0&&(()=>{const k0=prs.kuliah[0];const kTxt=`${k0.nama_kegiatan}${k0.prestasi_diraih?' · '+k0.prestasi_diraih:''}`;return <div>
       <div className="v71-prs-row"><span className="v71-jenjang-mini kuliah">Kuliah</span></div>
       <span className={prs.praCount>0?'v71-clamp-1':'v71-clamp-2'}>{kTxt}</span>
      </div>;})()}
      {prs.praCount>0&&(()=>{const praList=[...prs.praReports.map(x=>x.nama_kegiatan),...prs.praExtra].filter(Boolean);const pTxt=praList.join('; ')||String(r.prestasi_sma||'');return <span className={prs.kuliahCount>0?'v71-clamp-1':'v71-clamp-2'}>{pTxt}</span>;})()}
     </button>:<span className="muted">—</span>,
     topRec?<button type="button" className="v71-cell-link" style={{maxWidth:165,gap:2}} title="Klik untuk lihat seluruh rekomendasi" aria-label={'Lihat rekomendasi '+r.nama} onClick={()=>this.openForm({detailModal:r,detailTab:'rekomendasi'})}>
      <span className="pill success" style={{justifySelf:'start'}}>{fmt(topRec.score,0)}% · {topRec.kind}</span>
      <small className="v71-clamp-1" title={topRec.name}>{topRec.name}</small>
     </button>:(hasData||prs.kuliahCount>0||prs.praCount>0?<span className="pill neutral">Data belum cukup</span>:<span className="muted">Belum mengisi</span>),
     <div className="v71-icon-aksi">
      <button type="button" className="btn primary small v71-icon-btn" title="Lihat Detail Minat, Prestasi & Rekomendasi" aria-label={'Lihat detail '+r.nama} onClick={()=>this.openForm({detailModal:r,detailTab:'minat'})}><ActionIcon name="doc_search"/></button>
      <button type="button" className="btn soft small v71-icon-btn" title="Edit Data Minat" aria-label={'Edit data '+r.nama} onClick={()=>this.openForm({editing:r,creating:false,formNim:r.nim,formNama:r.nama,formAngkatan:r.angkatan})}><ActionIcon name="edit"/></button>
      {hasData&&<button type="button" className="btn v71-btn-danger-soft small v71-icon-btn" title="Hapus Data Minat" aria-label={'Hapus data '+r.nama} onClick={()=>deleteOneMinat(r)}><ActionIcon name="trash"/></button>}
     </div>
    ];})}/>}
    <Paging d={{...d,pg:isAlumniMode?(t3.alumni_pg||1):t3.pg,pages:isAlumniMode?(t3.alumni_pages||1):t3.pages}}/>
   </Card>
   {!isAlumniMode&&<div className="two-col wide">
    <Card title="Minat yang Populer" sub="Klik salah satu untuk menyaring tabel.">
     <div className="v71-bar-list v71-bar-compact">{popTerms.slice(0,8).map(item=><a key={item.term} href={url('/minat-bakat',{...q,tag:q.tag===item.term?'':item.term,p:1})} className={'v71-bar-btn '+(q.tag===item.term?'active':'')}><div className="v71-bar-head"><span>{item.label}</span><b>{item.count} mhs</b></div><div className="progress" style={{margin:0}}><i style={{width:Math.round((item.count/maxPop)*100)+'%'}}/></div></a>)}</div>
    </Card>
    <Card title="Rekomendasi Terpopuler" sub="Pilihan #1 dan #2 dipisah. Klik untuk menyaring tabel." action={<div className="v71-view-switch" role="tablist" aria-label="Kategori rekomendasi">
     <button type="button" role="tab" aria-selected={this.state.recTab==='lomba'} className={'v71-view-tab '+(this.state.recTab==='lomba'?'active':'')} onClick={()=>this.setState({recTab:'lomba'})}>Lomba</button>
     <button type="button" role="tab" aria-selected={this.state.recTab==='ukm'} className={'v71-view-tab '+(this.state.recTab==='ukm'?'active':'')} onClick={()=>this.setState({recTab:'ukm'})}>UKM &amp; Komunitas</button>
    </div>}>
     {(()=>{const isLomba=this.state.recTab==='lomba';const list1=isLomba?popLomba1:popUkm1;const list2=isLomba?popLomba2:popUkm2;const max1=isLomba?maxLomba1:maxUkm1;const max2=isLomba?maxLomba2:maxUkm2;return <div className="two-col" style={{gap:10}}>
      <div>
       <div className="v71-rec-subhead" style={{marginBottom:6}}>Pilihan Utama (#1)</div>
       <div className="v71-bar-list v71-bar-compact">{list1.slice(0,5).map(c=><a key={'r1-'+c.name} href={url('/minat-bakat',{...q,rec:q.rec===c.name?'':c.name,p:1})} className={'v71-bar-btn '+(q.rec===c.name?'active':'')}><div className="v71-bar-head"><span className="v71-clamp-1" title={c.name}>{c.name}</span><b>{c.count}</b></div><div className="progress" style={{margin:0}}><i style={{width:Math.round((c.count/max1)*100)+'%'}}/></div></a>)}</div>
      </div>
      <div>
       <div className="v71-rec-subhead" style={{marginBottom:6}}>Pilihan Alternatif (#2)</div>
       {list2.length?<div className="v71-bar-list v71-bar-compact">{list2.slice(0,5).map(c=><a key={'r2-'+c.name} href={url('/minat-bakat',{...q,rec:q.rec===c.name?'':c.name,p:1})} className={'v71-bar-btn '+(q.rec===c.name?'active':'')}><div className="v71-bar-head"><span className="v71-clamp-1" title={c.name}>{c.name}</span><b>{c.count}</b></div><div className="progress" style={{margin:0}}><i style={{width:Math.round((c.count/max2)*100)+'%'}}/></div></a>)}</div>:<p className="muted" style={{fontSize:12}}>Belum ada data pilihan #2.</p>}
      </div>
     </div>;})()}
    </Card>
   </div>}
   {dMod&&(()=>{const dTab=this.state.detailTab||'minat';const mRaw=dMod.minat||dMod.keyword_minat||'';const md=extractMinatDisplay(mRaw);const kwList=dedupeKeywordLabels(dMod);const prs=collectStudentPrestasi(dMod);const pTotal=prs.kuliahCount+prs.praCount;const rCount=dMod.recommendations?.length||0;const isVer=(s)=>String(s||'').startsWith('Terverifikasi');const isWait=(s)=>String(s||'').startsWith('Menunggu');const stBadge=(s)=>{const tone=isVer(s)?'success':s==='Ditolak'?'danger':isWait(s)?'pending':'neutral';const ic=isVer(s)?'check':s==='Ditolak'?'x':'clock';return <span className={'v71-st-icon '+tone} title={s} aria-label={s}><ActionIcon name={ic}/></span>;};return <div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeModals()}}>
    <div className="v71-modal">
     <div className="card-heading" style={{marginBottom:0}}><div><small>{dMod.nim} · Angkatan {dMod.angkatan}</small><h3>Detail Mahasiswa · {dMod.nama}</h3></div><button type="button" className="btn soft small" onClick={this.closeModals}>Tutup ✕</button></div>
     <div className="v71-view-switch" role="tablist" aria-label="Bagian rincian mahasiswa" style={{alignSelf:'start'}}>
      <button type="button" role="tab" aria-selected={dTab==='minat'} className={'v71-view-tab'+(dTab==='minat'?' active':'')} onClick={()=>this.setState({detailTab:'minat'})}>Minat &amp; Pengalaman</button>
      <button type="button" role="tab" aria-selected={dTab==='prestasi'} className={'v71-view-tab'+(dTab==='prestasi'?' active':'')} onClick={()=>this.setState({detailTab:'prestasi'})}>Prestasi ({pTotal})</button>
      <button type="button" role="tab" aria-selected={dTab==='rekomendasi'} className={'v71-view-tab'+(dTab==='rekomendasi'?' active':'')} onClick={()=>this.setState({detailTab:'rekomendasi'})}>Rekomendasi ({rCount})</button>
     </div>
     {dTab==='minat'&&<div className="v71-form-grid">
      <div><small>Dosen PA</small><b>{dMod.advisor}</b></div>
      <div><small>Asal Data</small><b>{dMod.sumber_input}</b></div>
      <div><small>No. HP / WhatsApp</small>{dMod.wa_url?<a className="v71-wa-btn" href={dMod.wa_url} target="_blank" rel="noreferrer">{dMod.no_hp}</a>:<b>—</b>}</div>
      <div><small>Angkatan</small><b>{dMod.angkatan}</b></div>
      <div className="span-2"><small>Isian Lengkap Minat Mahasiswa</small><p style={{whiteSpace:'pre-line'}}>{mRaw||'Belum mengisi minat'}</p></div>
      <div className="span-2" style={{borderTop:'1px dashed #d5e3fc',paddingTop:10}}>
       <small>Bidang Minat yang Diambil</small>
       <p>{md.mode==='parsed'?md.items.join(', '):(mRaw||'—')}</p>
      </div>
      {md.exp&&<div className="span-2"><small>Pengalaman Sekolah &amp; Organisasi</small><p style={{color:'#52647a',fontSize:12.5}}>{md.exp}</p></div>}
      {kwList.length>0&&<div className="span-2"><small>Kata Kunci Minat</small><div className="v71-chip-list">{kwList.map(k=><span className="v71-chip" key={k.term}>{k.label}</span>)}</div></div>}
     </div>}
     {dTab==='prestasi'&&<>
      <div className="v71-prestasi-sec">
       <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}>
        <h4>Prestasi Saat Kuliah ({prs.kuliahCount})</h4>
        {prs.kuliahCount>0&&<span className="v71-st-legend" style={{marginLeft:0}}>
         <span className="v71-st-legend-item"><span className="v71-st-icon success sm"><ActionIcon name="check"/></span> Terverifikasi</span>
         <span className="v71-st-legend-item"><span className="v71-st-icon pending sm"><ActionIcon name="clock"/></span> Menunggu</span>
         <span className="v71-st-legend-item"><span className="v71-st-icon danger sm"><ActionIcon name="x"/></span> Ditolak</span>
        </span>}
       </div>
       {prs.kuliah.length?prs.kuliah.map(item=><div key={item.id} className="v71-prestasi-card">
        <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center',flexWrap:'wrap'}}><b>{item.nama_kegiatan}</b>{stBadge(item.status_verifikasi)}</div>
        <small>{item.prestasi_diraih} · {item.jenis_prestasi} · {item.tingkat}{item.semester?` · Sem ${item.semester}`:''} · {item.waktu_kegiatan||item.tahun}</small>
        {item.nama_pembimbing&&<small>Pembimbing: {item.nama_pembimbing}</small>}
        <EvidenceChipList row={item}/>
       </div>):<p className="muted" style={{margin:0}}>Belum ada laporan prestasi saat kuliah.</p>}
      </div>
      <div className="v71-prestasi-sec">
       <h4>Prestasi Sebelum Kuliah ({prs.praCount})</h4>
       {prs.praReports.map(item=><div key={item.id} className="v71-prestasi-card">
        <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center',flexWrap:'wrap'}}><PrestasiBulletList text={item.nama_kegiatan}/>{stBadge(item.status_verifikasi)}</div>
        <small>{item.jenis_prestasi} · {item.tingkat} · {item.waktu_kegiatan||item.tahun}</small>
       </div>)}
       {prs.praExtra.length>0&&<div className="v71-prestasi-card"><PrestasiBulletList text={prs.praExtra.join('; ')}/></div>}
       {!prs.praReports.length&&!prs.praExtra.length&&<p className="muted" style={{margin:0}}>Tidak ada catatan prestasi sebelum kuliah.</p>}
      </div>
     </>}
     {dTab==='rekomendasi'&&((rCount>0||dMod.rekomendasi)?<RecBox rec={dMod.rekomendasi} recs={dMod.recommendations} fmt={fmt}/>:<p className="muted" style={{margin:0}}>Data minat atau prestasi belum cukup untuk menyusun rekomendasi.</p>)}
     <div className="inline-form" style={{justifyContent:'space-between'}}>
      <div className="inline-form">
       <a className="btn primary small" href={'/detail/'+dMod.nim}>Profil Akademik Lengkap →</a>
       {dTab==='prestasi'&&prs.kuliahCount>0&&<a className="btn soft small" href={'/prestasi-detail?q='+encodeURIComponent(dMod.nim)}>Kelola di Verifikasi Prestasi →</a>}
      </div>
      <button type="button" className="btn soft small" onClick={this.closeModals}>Tutup</button>
     </div>
    </div>
   </div>;})()}
   {kpiMod&&(()=>{const kq=String(this.state.kpiSearch||'').trim().toLowerCase();const isTagMode=kpiMod.kind==='tag';const isFillMode=kpiMod.kind==='fill';const activeFillTab=isFillMode?(this.state.kpiFillTab||'sudah'):'sudah';const activeTagLbl=isTagMode?(this.state.kpiTag||popTerms[0]?.label||''):'';const activeTagObj=isTagMode?(popTerms.find(t=>t.label===activeTagLbl)||popTerms[0]||null):null;const baseKpi=isFillMode?(activeFillTab==='belum'?kpiUnfilledStudents:activeFillTab==='all'?kpiAllStudents:kpiFilledStudents):(isTagMode&&activeTagLbl?allFilteredRecs.filter(r=>dedupeKeywordLabels(r).some(k=>k.label===activeTagLbl)):(kpiMod.items||[]));const shownKpi=!kq?baseKpi:baseKpi.filter(item=>{const pText=(item.prestasi_kuliah||[]).map(x=>`${x.nama_kegiatan} ${x.prestasi_diraih} ${x.jenis_prestasi} ${x.tingkat}`).join(' ');const rText=(item.recommendations||[]).map(x=>x.name).join(' ');return `${item.nim} ${item.nama} ${item.angkatan} ${item.minat||''} ${item.prestasi_sma||''} ${pText} ${rText}`.toLowerCase().includes(kq);});const fillTitle=activeFillTab==='belum'?`Belum Mengisi Minat (${kpiUnfilledStudents.length} mahasiswa)`:activeFillTab==='all'?`Semua Mahasiswa Aktif (${kpiAllStudents.length} mahasiswa)`:`Sudah Mengisi Minat (${kpiFilledStudents.length} mahasiswa)`;const modalTitle=isFillMode?fillTitle:(isTagMode&&activeTagObj?`Sebaran Minat: ${activeTagObj.label} (${baseKpi.length} mahasiswa)`:kpiMod.title);const tagTermToApply=activeTagObj?.term||kpiMod.tagTerm;return <div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeModals()}}>
    <div className="v71-modal">
     <div className="card-heading" style={{marginBottom:0}}><div><small>Rincian Kartu Ringkasan</small><h3>{modalTitle}</h3><p className="muted" style={{margin:'2px 0 0',fontSize:12}}>{kpiMod.sub}</p></div><button type="button" className="btn soft small" onClick={this.closeModals}>Tutup ✕</button></div>
     <KpiSearchInput value={this.state.kpiSearch} onChange={v=>this.setState({kpiSearch:v})} placeholder="Cari NIM, nama, angkatan, minat, atau prestasi..." Icon={Icon}/>
     {isFillMode&&!isBelumMode&&<div className="v71-chip-list">
      <button type="button" className={'v71-chip-btn '+(activeFillTab==='sudah'?'active':'')} onClick={()=>this.setState({kpiFillTab:'sudah'})}>Sudah Isi ({kpiFilledStudents.length})</button>
      <button type="button" className={'v71-chip-btn '+(activeFillTab==='belum'?'active':'')} onClick={()=>this.setState({kpiFillTab:'belum'})}>Belum Isi ({kpiUnfilledStudents.length})</button>
      <button type="button" className={'v71-chip-btn '+(activeFillTab==='all'?'active':'')} onClick={()=>this.setState({kpiFillTab:'all'})}>Semua Aktif ({kpiAllStudents.length})</button>
     </div>}
     {isTagMode&&popTerms.length>0&&<div className="v71-chip-list">
      {popTerms.map(t=><button key={t.term} type="button" className={'v71-chip-btn '+(activeTagLbl===t.label?'active':'')} onClick={()=>this.setState({kpiTag:t.label})}>{t.label} ({t.count})</button>)}
     </div>}
     <div className="v71-kpi-list">
      {shownKpi.length?shownKpi.map(item=><div key={item.nim} className="v71-kpi-row">
       <div className="v71-kpi-row-main">
        <b>{item.nama} <span className="muted" style={{fontWeight:500}}>({item.nim} · Angkatan {item.angkatan})</span></b>
        {kpiMod.kind==='pra'&&<small>Prestasi pra-kuliah: {item.prestasi_sma||'—'}</small>}
        {kpiMod.kind==='kuliah'&&<small>Prestasi kuliah terverifikasi: {(item.prestasi_kuliah||[]).filter(x=>String(x.status_verifikasi||'').startsWith('Terverifikasi')).map(x=>`${x.nama_kegiatan} (${x.prestasi_diraih})`).join('; ')}</small>}
        {(kpiMod.kind==='fill'||kpiMod.kind==='all'||kpiMod.kind==='tag')&&<small>{item.minat||'Belum mengisi minat'}</small>}
       </div>
       <div className="inline-form" style={{flexShrink:0}}>
        {kpiMod.kind==='pra'||kpiMod.kind==='kuliah'
         ?<button type="button" className="btn soft small" onClick={()=>this.openForm({kpiModal:null,detailModal:item,detailTab:'prestasi'})}>Lihat Prestasi</button>
         :<button type="button" className="btn soft small" onClick={()=>this.openForm({kpiModal:null,detailModal:item,detailTab:'minat'})}>Rincian Minat</button>}
        <a className="btn soft small" href={'/detail/'+item.nim}>Profil</a>
       </div>
      </div>):<p className="muted" style={{margin:0}}>{kq?'Tidak ada mahasiswa yang cocok dengan pencarian.':'Tidak ada mahasiswa pada cakupan ini.'}</p>}
     </div>
     <div className="inline-form" style={{justifyContent:'space-between'}}>
      <div>
       {kpiMod.kind==='fill'&&<a className="btn primary small" href={url('/minat-bakat',{...q,status:activeFillTab==='all'?'':activeFillTab,p:1})}>Terapkan ke Tabel →</a>}
       {kpiMod.kind==='pra'&&<a className="btn primary small" href={url('/minat-bakat',{...q,status:'bibit',p:1})}>Terapkan ke Tabel →</a>}
       {kpiMod.kind==='kuliah'&&<a className="btn primary small" href={url('/minat-bakat',{...q,prestasi:'kuliah',p:1})}>Terapkan ke Tabel →</a>}
       {kpiMod.kind==='tag'&&tagTermToApply&&<a className="btn primary small" href={url('/minat-bakat',{...q,tag:tagTermToApply,p:1})}>Terapkan ke Tabel →</a>}
      </div>
      <button type="button" className="btn soft small" onClick={this.closeModals}>Tutup</button>
     </div>
    </div>
   </div>;})()}
   {(this.state.creating||ed)&&<div className="v71-modal-bg" role="dialog" aria-modal="true" onClick={e=>{if(e.target===e.currentTarget)this.closeModals()}}>
    <div className="v71-modal" key={(isAlumniMode?'arsip-':'')+(ed?ed.nim:'create-minat')}>
     <div className="card-heading" style={{marginBottom:0}}><div><small>{isAlumniMode?(ed?'Edit Arsip Alumni Minat':'Tambah Arsip Alumni Minat'):(ed?'Edit Minat Mahasiswa':'Tambah Data Minat Mahasiswa')}</small><h3>{ed?ed.nama+' ('+ed.nim+')':(isAlumniMode?'Input Arsip Minat Alumni':'Input Minat & Bakat Baru')}</h3></div><button type="button" className="btn soft small" onClick={this.closeModals}>Tutup ✕</button></div>
     {app?.state?.error&&<div className="error" role="alert">{app.state.error}</div>}
     <Form app={app} d={d} action={isAlumniMode?'/minat/arsip/save':'/minat/admin/save'} cls="form-stack">
      <input type="hidden" name="mode" value={ed?'edit':'create'}/>
      {ed&&<input type="hidden" name="orig_nim" value={ed.nim}/>}
      <div className="v71-form-grid">
       {isAlumniMode
        ?<label>NIM<input name="nim" required maxLength={32} value={this.state.formNim} onChange={e=>this.setState({formNim:e.target.value})} placeholder="Contoh: E1E122001"/></label>
        :<div className="v71-search-field">
         <label htmlFor="minat-modal-nim">NIM{!ed&&' (ketik NIM/nama untuk isi otomatis)'}</label>
         <SearchSuggest id="minat-modal-nim" name="nim" required maxLength={32} value={this.state.formNim} onChange={v=>this.setState({formNim:v})} placeholder="Contoh: E1E127001" groups={this.buildModalStudentGroups()} onSelectItem={it=>this.setState({formNim:it.nim,formNama:it.nama,formAngkatan:it.angkatan})}/>
        </div>}
       <label>Nama Mahasiswa<input name="nama_mahasiswa" required maxLength={160} value={this.state.formNama} onChange={e=>this.setState({formNama:e.target.value})} placeholder="Nama lengkap mahasiswa"/></label>
       <label>Angkatan<input name="angkatan" type="number" min={isAlumniMode?2010:2018} max={2035} required value={this.state.formAngkatan} onChange={e=>this.setState({formAngkatan:e.target.value})}/></label>
       <label>No. HP / WhatsApp (opsional)<input name="no_hp" maxLength={30} defaultValue={ed?.no_hp||''} placeholder="08xxxxxxxxxx"/></label>
       {isAlumniMode&&<label className="span-2">Status<Select name="status_mahasiswa" options={['Lulus','Aktif','DO']} value={ed?.status_mahasiswa||'Lulus'}/></label>}
      </div>
      <label>Minat, Bakat &amp; Hobi<textarea name="minat" required rows="3" maxLength={3000} defaultValue={ed?.minat||ed?.keyword_minat||''} placeholder="Tuliskan minat, bidang keahlian, hobi, atau organisasi..."/></label>
      <label>Prestasi Pra-Kuliah (opsional)<input name="prestasi_sma" maxLength={2000} defaultValue={ed?.prestasi_sma||''} placeholder="Contoh: prestasi saat SMA/SMK/MA, SMP, atau umum sebelum masuk kuliah"/></label>
      <div className="inline-form"><button className="btn primary">{ed?'Simpan Perubahan':'Simpan Data Minat'}</button><button type="button" className="btn soft" onClick={this.closeModals}>Batal</button></div>
     </Form>
    </div>
   </div>}
   <ClearAllModal open={this.state.clearAllOpen} title="Hapus Semua Data Minat" summaryText={<>Tindakan ini akan menghapus permanen seluruh <b>{t3.filled_count} data minat</b> (termasuk data tambahan bila ada). Data induk <b>{t3.total_mhs} mahasiswa</b> (NIM, nama, angkatan, dan akun login) tetap aman dengan status Belum Mengisi. Disarankan klik <b>Unduh Data</b> terlebih dahulu.</>} action="/minat/admin/clear-all" onClose={this.closeModals} confirmValue={this.state.clearConfirm} onConfirmChange={v=>this.setState({clearConfirm:v})} app={app} d={d} Form={Form}/>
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
    <label>Prestasi pra-kuliah (opsional)<input name="prestasi_sma" defaultValue={sim?.prestasi_sma||''} placeholder="Contoh: kejuaraan saat SMA/SMP/umum (kosongkan jika tidak ada)"/></label>
    <button className="btn primary"><Icon name="search"/> Uji Minat</button>
   </Form>
  </Card>
  {sim&&<div className="two-col">
   <Card title="Kata Kunci Minat">
    <div className="v71-chip-list" style={{marginBottom:12}}>{dedupeKeywordLabels(sim).map(k=><span className="v71-chip" key={k.term}>{k.label}</span>)}</div>
    <div className="v71-bar-list">{Object.entries(kwScores).map(([k,v])=>{const lbl=(dedupeKeywordLabels(sim).find(x=>x.term===k)?.label)||k;return <div key={k} className="v71-bar-btn"><div className="v71-bar-head"><span>{lbl}</span><b>{fmt(v,1)}%</b></div><div className="progress" style={{margin:0}}><i style={{width:Math.min(100,v)+'%'}}/></div></div>;})}</div>
   </Card>
   <Card title="Daftar Rekomendasi &amp; Skor">
    <RecBox rec={sim.rekomendasi} recs={sim.recommendations} fmt={fmt}/>
   </Card>
  </div>}
 </>;
}

export class Topic3StudentMinat extends React.Component{
 render(){
  const {app,d,ui}=this.props;const {Card,Icon}=ui;
  const t3=d.topic3||{};const m=t3.minat;const prsList=t3.prestasi||[];
  const allRecs=m?.recommendations||[];
  const lombaTop3=(m?.lomba_top3&&m.lomba_top3.length?m.lomba_top3:allRecs.filter(x=>x.kind==='Lomba')).slice(0,3);
  const ukmTop3=(m?.ukm_top3&&m.ukm_top3.length?m.ukm_top3:allRecs.filter(x=>x.kind==='UKM')).slice(0,3);
  const bandOf=sc=>{const v=Number(sc||0);if(v>=60)return ['Tinggi','success'];if(v>=42)return ['Sedang','pending'];return ['Rendah','neutral'];};
  const renderRecCard=(it,i)=>{
   const [lvl,tone]=bandOf(it.score);
   const reasons=(it.matched_labels&&it.matched_labels.length)?it.matched_labels:(it.matched_terms||[]);
   return <div key={it.name+i} className="v71-bar-btn" style={{gap:7}}>
    <div className="v71-bar-head">
     <span><b>{it.name}</b></span>
     <span className={'pill '+tone} style={{flexShrink:0}}>{lvl}</span>
    </div>
    {reasons.length>0&&<small style={{color:'#41536b'}}>Cocok karena minatmu: {reasons.join(', ')}</small>}
   </div>;
  };
  return <>
   <HowToBox title="Cara menggunakan halaman Profil Minat" steps={[
    ['Isi data','Tulis minat, bakat, keahlian, atau organisasi yang Anda minati pada kolom Minat, serta prestasi pra-kuliah (SMP/SMA/umum) atau nomor WhatsApp (opsional). Formulir minat tidak memerlukan unggah berkas.'],
    ['Kirim','Klik tombol Simpan Minat di bawah formulir.'],
    ['Setelah dikirim','Data langsung tersimpan, kata kunci dan saran 3 lomba + 3 UKM teratas muncul di bawah formulir.'],
   ]}/>
   <Card title="Profil Minat Saya" sub="Tuliskan minat, keahlian, hobi, atau organisasi yang Anda minati.">
    <form id="t3-student-minat-form" className="form-stack" onSubmit={e=>{e.preventDefault();app.submit('/minat/save',new FormData(e.currentTarget))}}><input type="hidden" name="csrf" value={d.csrf}/>
     <label>Minat<textarea name="minat" required rows="3" defaultValue={m?.minat||m?.keyword_minat||''} placeholder="Tuliskan minat atau keahlian Anda"/></label>
     <div className="v71-form-grid">
      <label>Prestasi pra-kuliah (opsional)<input name="prestasi_sma" defaultValue={m?.prestasi_sma||''} placeholder="Contoh: prestasi saat SMP, SMA/SMK/MA, atau umum sebelum kuliah"/></label>
      <label>No. HP / WhatsApp (opsional)<input name="no_hp" defaultValue={m?.no_hp||''} placeholder="Nomor WhatsApp"/></label>
     </div>
     <div className="inline-form">
      <button className="btn primary"><Icon name="target"/> Simpan Minat</button>
      <a className="btn soft" href="/prestasi-saya">Lapor Prestasi ({prsList.length}) →</a>
     </div>
    </form>
   </Card>
   <Card title="Rekomendasi Lomba &amp; UKM Untukmu">
    {m?<>
     {dedupeKeywordLabels(m).length>0&&<div className="v71-chip-list" style={{marginBottom:12}}>{dedupeKeywordLabels(m).map(k=><span className="v71-chip" key={k.term}>{k.label}</span>)}</div>}
     <div className="two-col">
      <div>
       <div className="v71-rec-subhead" style={{marginBottom:6}}>3 Lomba Teratas</div>
       {lombaTop3.length?<div className="v71-bar-list">{lombaTop3.map((it,i)=>renderRecCard(it,i))}</div>:<p className="muted">Belum ada saran lomba yang cocok. Coba tuliskan minat atau kegiatan yang lebih spesifik.</p>}
      </div>
      <div>
       <div className="v71-rec-subhead" style={{marginBottom:6}}>3 UKM / Komunitas Teratas</div>
       {ukmTop3.length?<div className="v71-bar-list">{ukmTop3.map((it,i)=>renderRecCard(it,i))}</div>:<p className="muted">Belum ada saran UKM yang cocok. Coba tuliskan minat atau kegiatan yang lebih spesifik.</p>}
      </div>
     </div>
    </>:<p className="muted">Isi kolom minat di atas untuk melihat kata kunci dan rekomendasi lomba serta UKM yang sesuai.</p>}
   </Card>
  </>;
 }
}

export class MabaFormPage extends React.Component{
 constructor(props){
  super(props);
  this.state={copied:false};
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
    <HowToBox title="Cara menggunakan formulir minat" steps={[
     ['Isi data','Lengkapi NIM, nama lengkap, angkatan, lalu tuliskan minat, bakat, dan prestasi pra-kuliah (opsional). Formulir minat tidak memerlukan unggah berkas.'],
     ['Kirim','Klik tombol Kirim Minat & Lihat Rekomendasi.'],
     ['Setelah dikirim','Data minat Anda tersimpan ke portal TI UHO dan halaman langsung menampilkan kata kunci beserta rekomendasi kegiatan yang cocok.'],
    ]}/>
    {res&&<Card title={'Hasil Pemetaan Minat · '+res.nama_mahasiswa} sub={res.nim+' · Angkatan '+res.angkatan+' · Fokus utama: '+res.kategori_utama}>
     <div className="v71-chip-list" style={{marginBottom:10}}>{dedupeKeywordLabels(res).map(k=><span className="v71-chip" key={k.term}>{k.label}</span>)}</div>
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
     <label>Prestasi Pra-Kuliah (opsional)<input name="prestasi_sma" maxLength={2000} defaultValue={res?.prestasi_sma||''} placeholder="Contoh: kejuaraan saat SMP, SMA/SMK/MA, atau umum sebelum masuk kuliah"/></label>
     <div className="inline-form">
      {isStaff
       ?<><a href={d.u.role==='dosen'?'/minat-bimbingan':'/minat-bakat'} className="btn primary">Kembali ke Pemetaan Minat</a>{['admin','kajur'].includes(d.u.role)&&<a href="/minat-simulasi" className="btn soft">Uji Pemetaan Minat →</a>}</>
       :<button className="btn primary" disabled={Boolean(app?.state?.busy)}><Icon name="target"/>{app?.state?.busy?'Menyimpan…':'Kirim Minat & Lihat Rekomendasi'}</button>}
     </div>
    </form>
   </>}
   {mode==='prestasi'&&<>
    <HowToBox title="Cara menggunakan formulir lapor prestasi" steps={[
     ['Isi data','Lengkapi identitas mahasiswa serta detail kejuaraan selama kuliah di TI UHO (semester 1+, tingkat, nama kegiatan, waktu >= angkatan, dan capaian).'],
     ['Unggah bukti (wajib minimal 1)','Lampirkan file PDF/gambar (Surat Tugas, Sertifikat, atau Bukti Prestasi maks. 5 MB) dan/atau tempel tautan bukti online. Keduanya dapat diisi bersamaan tanpa saling menimpa.'],
     ['Kirim','Klik tombol Kirim Laporan Prestasi.'],
     ['Setelah dikirim','Laporan berstatus Menunggu Verifikasi Kajur untuk diperiksa Admin/Kajur. Kejuaraan semester 1–4 yang terverifikasi ikut dihitung pada estimasi kelulusan. (Prestasi sebelum kuliah dicatat lewat formulir Minat & Bakat.)'],
    ]}/>
    {pres&&<Card title={'Laporan Prestasi Terkirim · '+pres.nama_mahasiswa} sub={pres.nim+' · Angkatan '+pres.angkatan}>
     <p><b>{pres.nama_kegiatan}</b> — {pres.prestasi_diraih} ({pres.tingkat})</p>
     <span className="pill pending">{pres.status_verifikasi}</span>
    </Card>}
    <div className="v71-guide-strip" style={{marginBottom:12}}><span>Formulir ini khusus untuk prestasi <b>Saat Kuliah</b>. Untuk prestasi sebelum kuliah (SMP/SMA/umum), gunakan formulir <b>Minat &amp; Bakat</b>.</span></div>
    <form id="t3-maba-prestasi-form" className="form-stack" onSubmit={e=>{e.preventDefault();if(!isStaff)app.submit('/lapor-prestasi/submit',new FormData(e.currentTarget));}}>
     <input type="hidden" name="csrf" value={d.csrf}/>
     <input type="hidden" name="token" value={inv.token}/>
     <input type="hidden" name="jenjang_prestasi" value="Saat Kuliah"/>
     <div className="v71-form-grid">
      <div className="v71-form-sec span-2">1. Identitas Mahasiswa</div>
      <label>NIM / No. Registrasi<input name="nim" required maxLength={32} placeholder="Contoh: E1E127001"/></label>
      <label>Nama Lengkap<input name="nama_lengkap" required maxLength={160} placeholder="Sesuai data pendaftaran"/></label>
      <label>Angkatan<input name="angkatan" type="number" min={2018} max={2035} defaultValue={defCohort} required/></label>
      <label>No. HP / WhatsApp<input name="no_hp" maxLength={30} placeholder="08xxxxxxxxxx"/></label>
      <div className="v71-form-sec span-2">2. Detail Kegiatan Saat Kuliah &amp; Capaian</div>
      <label>Semester saat kejadian<input name="semester" type="number" min="1" max="20" defaultValue="1" required/></label>
      <label>Jenis Prestasi<Select name="jenis_prestasi" options={['Akademik','Non Akademik']} value="Akademik"/></label>
      <label>Tingkat Kompetisi<Select name="tingkat" options={['Internasional','Nasional','Provinsi','Lokal']} value="Nasional"/></label>
      <label>Capaian Prestasi<Select name="prestasi_diraih" options={['Juara 1','Juara 2','Juara 3','Juara Harapan','Juara Favorit','Finalis']} value="Juara 1"/></label>
      <label className="span-2">Nama Kegiatan / Kompetisi<input name="nama_kegiatan" required placeholder="Nama kompetisi"/></label>
      <label>Tempat Pelaksanaan<input name="tempat_pelaksanaan" required placeholder="Lokasi atau penyelenggara"/></label>
      <label>Waktu Kegiatan<input type="date" name="waktu_kegiatan" required/></label>
      <label className="span-2">Nama Pembimbing<input name="nama_pembimbing" required placeholder="Nama dosen/pembimbing"/></label>
      <div className="v71-form-sec span-2">3. Berkas Bukti (Wajib minimal 1: Unggah PDF/Gambar atau Tautan)</div>
      <label>Surat Tugas Pembimbing (PDF/Gambar)<input type="file" name="file_surat_tugas" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
      <label>Sertifikat / Piagam (PDF/Gambar)<input type="file" name="file_sertifikat" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
      <label>Tautan Bukti (URL penyimpanan / publikasi)<input type="url" name="link_bukti_keikutsertaan" placeholder="https://..."/></label>
      <label>Unggah Bukti Prestasi (PDF/Gambar)<input type="file" name="file_bukti_keikutsertaan" accept=".pdf,.jpg,.jpeg,.png,.webp"/></label>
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
