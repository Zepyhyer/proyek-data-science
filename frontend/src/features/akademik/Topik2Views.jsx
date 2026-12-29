import React from 'react';
import { fmt, monthName, pct, url } from '../../lib/formatters.js';
import { Card, Form, Icon, Stat, Paging, Pill, Select, Table } from '../../components/CommonUI.jsx';
import { Risk } from './PrediksiSimulasiView.jsx';
import { PredictionStatus } from './PredictionStatus.jsx';
import './topik2.css';

const statuses = [['Telat Lulus','Diprediksi terlambat'],['Tepat Waktu','Diprediksi tepat waktu'],['Belum Diprediksi','Belum diprediksi']];
function Filters({app,d,path,risk=false}) {
  const q=d.query || {};
  return <Form app={app} d={d} action={path} method="get" cls="t2filters">
    <label>Angkatan<Select name="year" options={d.years || []} value={q.year} all="Semua angkatan"/></label>
    {!!d.advisors?.length && <label>Dosen PA<Select name="advisor" options={d.advisors} value={q.advisor} all="Semua dosen PA"/></label>}
    {risk ? d.u.role!=='admin' && <label>Urutan<Select name="sort" options={[['risk','Keterlambatan terbesar'],['low','IPK terendah'],['high','IPK tertinggi']]} value={q.sort || 'risk'}/></label>
      : <label>Status prediksi<Select name="status" options={statuses} value={q.status} all="Semua status"/></label>}
    <div className="t2actions"><button className="btn primary">Terapkan</button>
      {Object.values(q).some(Boolean) && <a className="btn soft" href={path}>Reset</a>}</div>
  </Form>;
}

function Downloads({query={},path='/export',formats=['xlsx','pdf']}) {
  return <div className="t2actions">{formats.map(format=>
    <a key={format} download className="btn soft small" href={url(path,{...query,format})}>
      <Icon name="download"/>Unduh {format==='xlsx'?'Excel':format.toUpperCase()}
    </a>)}</div>;
}

function Track({items,total,label}) {
  return <div className="t2track" role="img" aria-label={label} title={label}>
    {items.map(([count,color])=>count>0 && total>0 ?
      <i key={color} style={{width:(100*count/total)+'%',background:color}}/>:null)}
  </div>;
}

const green='#09846e', red='#d84b5e', gray='#cbd8ea', blue='#2361cf';
function Key({color,children}) {
  return <span className="t2key"><i style={{background:color}}/>{children}</span>;
}

function Distribution({durations}) {
  const [detail,setDetail]=React.useState(false);
  if(!durations.length) return <p className="t2blank">Belum ada estimasi masa studi.</p>;
  const groups=[[0,42,'≤ 42 bulan'],[43,48,'43–48 bulan'],[49,54,'49–54 bulan'],[55,60,'55–60 bulan'],[61,Infinity,'> 60 bulan']];
  const bins=detail ? durations.map(([m,n])=>[m+' bulan',n,m]) :
    groups.map(([lo,hi,label])=>[label,durations.reduce((a,[m,n])=>a+(m>=lo&&m<=hi?n:0),0),hi]);
  const max=Math.max(1,...bins.map(x=>x[1]));
  return <>
    <div className="t2bins" tabIndex={detail?0:undefined}>{bins.map(([label,n,m])=>
      <div key={label} className="t2bar"><span>{label}</span><Track items={[[n,m>48?red:green]]} total={max} label={label+' · '+n+' mahasiswa'}/><b>{n}</b></div>
    )}</div>
    <button type="button" className="btn soft small" aria-pressed={detail} onClick={()=>setDetail(!detail)}>{detail?'Kelompokkan bulan':'Lihat per bulan'}</button>
  </>;
}

export function RingkasanPrediksiView({app,d}) {
  const o=d.overall||d.stats||{}, cohorts=d.cohort_summary||[];
  const {total=0,predicted=0,safe=0,late=0,pending=0,eligible=0}=o;
  const share=n=>predicted?pct(n/predicted):'—';
  const stamp=d.updated_at && new Date(d.updated_at);
  const metrics=[['Mahasiswa aktif',total,'users','blue'],['Sudah diprediksi',predicted,'cap','blue'],['Tepat waktu',safe,'check','green'],['Terlambat',late,'alert','red'],['Belum diprediksi',pending,'clock','gold']];
  return <div className="t2view">
    <div className="t2stats">{metrics.map(([name,value,icon,color])=>
      <Stat key={name} name={name} v={value} icon={icon} color={color}/>)}</div>
    <div className="t2pair">
      <Card title="Distribusi hasil prediksi" sub="Batas tepat waktu 48 bulan (8 semester)">
        <div className="t2dist">
          <div className="t2ring" style={{background:predicted?'conic-gradient('+green+' '+(100*safe/predicted)+'%, '+red+' 0)':gray}}>
            <div><strong>{predicted}</strong><small>hasil prediksi</small></div>
          </div>
          <div className="t2legend">
            <div><Key color={green}>Tepat waktu</Key><b>{share(safe)}</b></div>
            <div><Key color={red}>Terlambat</Key><b>{share(late)}</b></div>
            <div><span>Rata-rata studi</span><b>{o.mean_months==null?'—':fmt(o.mean_months,1)+' bulan'}</b></div>
          </div>
        </div>
      </Card>
      <Card title="Cakupan per angkatan">
        <div className="t2keys"><Key color={green}>Tepat waktu</Key><Key color={red}>Terlambat</Key><Key color={gray}>Belum diprediksi</Key></div>
        {!cohorts.length && <p className="t2blank">Tidak ada mahasiswa sesuai filter.</p>}
        {cohorts.map(c=><div className="t2bar t2year" key={c.year}>
          <b>{c.year}</b><Track items={[[c.safe,green],[c.late,red],[c.pending,gray]]} total={c.total}
            label={c.year+' · '+c.safe+' tepat waktu, '+c.late+' terlambat, '+c.pending+' belum diprediksi'}/>
          <span>{c.total} mhs</span>
        </div>)}
      </Card>
      <Card title="Sebaran estimasi studi" sub="Jumlah mahasiswa menurut perkiraan lama studi">
        <Distribution durations={d.durations||[]}/>
      </Card>
      <Card title="Kelengkapan data akademik" sub="Data semester 1–4">
        <div className="t2percent">{total?pct(eligible/total):'—'}</div>
        <Track items={[[eligible,blue]]} total={total} label={eligible+' dari '+total+' mahasiswa lengkap'}/>
        <div className="t2legend">
          <div><Key color={blue}>Lengkap</Key><b>{eligible} mahasiswa</b></div>
          <div><Key color={gray}>Belum lengkap</Key><b>{total-eligible} mahasiswa</b></div>
        </div>
      </Card>
    </div>
    <Card title="Rekap program studi" sub={predicted+' dari '+total+' mahasiswa sudah diprediksi.'}
      action={<div className="t2actions"><Downloads query={{...d.query,student_status:'aktif',rekap:'angkatan'}}/>
      <a className="btn soft small" href={url('/mahasiswa-berisiko',{year:d.query?.year||'',advisor:d.query?.advisor||''})}>Mahasiswa berisiko <Icon name="arrow"/></a></div>}>
      <Filters app={app} d={d} path="/ringkasan-prediksi"/>
      <Table cls="t2recap" head={['Angkatan','Total','Tepat waktu','Terlambat','Belum diprediksi']}
        rows={[...cohorts.map(c=>[c.year,c.total,c.safe,c.late,c.pending]),['Total',total,safe,late,pending]]}/>
      {stamp && !isNaN(stamp) && <small className="t2time">Pembaruan terakhir {stamp.toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Makassar'})} WITA</small>}
    </Card>
  </div>;
}
function SimulasiSem14Card({ app, d, defaultNim = '' }) {
  const isStudent = d.u.role === 'mahasiswa';
  const [result, setResult] = React.useState(null);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [mode, setMode] = React.useState(isStudent ? 'student' : (defaultNim ? 'student' : 'cohort'));
  const [nim, setNim] = React.useState(isStudent ? (d.s?.NIM || '') : defaultNim);
  const candidates = d.prediction_candidates || [];
  const selected = mode === 'cohort' ? null : candidates.find(x => x.NIM === nim) || (isStudent ? d.s : null);
  const [ips, setIps] = React.useState([
    selected?.IPS_Semester_1 ?? '',
    selected?.IPS_Semester_2 ?? '',
    selected?.IPS_Semester_3 ?? '',
    selected?.IPS_Semester_4 ?? '',
  ]);
  const [prior,setPrior]=React.useState(null);
  const [ipk4, setIpk4] = React.useState(selected?.ipk_sem4 ?? '');
  const [sksCum, setSksCum] = React.useState(selected?.sks ?? '');

  React.useEffect(() => {
    setPrior(null);setResult(null);setError('');
    if (selected) {
      setIps([
        selected.IPS_Semester_1 ?? '',
        selected.IPS_Semester_2 ?? '',
        selected.IPS_Semester_3 ?? '',
        selected.IPS_Semester_4 ?? '',
      ]);
      setIpk4(selected.ipk_sem4 ?? '');
      setSksCum(selected.sks ?? '');
    }
  }, [nim,mode]);

  const run = async e => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const fd = new FormData(e.currentTarget);
      const [r] = await app.request('/predict/manual', { method: 'POST', body: new URLSearchParams(fd) });
      setPrior(result); setResult(r);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const p = result?.prediction;
  return (
    <Card
      title="Simulasi Prediksi"
      sub="Bandingkan dua skenario tanpa mengubah data akademik."
    >
      <form className="form-stack" onSubmit={run}>
        <input type="hidden" name="csrf" value={d.csrf} />
        <input type="hidden" name="mode" value={mode} />
        {!isStudent && (
          <div className="v76-mode" role="group" aria-label="Mode simulasi">
            <button type="button" className={'btn small ' + (mode === 'cohort' ? 'primary' : 'soft')} onClick={() => { setMode('cohort'); setPrior(null); setResult(null); }}>Berdasarkan angkatan</button>
            <button type="button" className={'btn small ' + (mode === 'student' ? 'primary' : 'soft')} onClick={() => { setMode('student'); setPrior(null); setResult(null); }}>Berdasarkan mahasiswa</button>
          </div>
        )}
        {isStudent && <input type="hidden" name="nim" value={nim} />}
        {!isStudent && mode === 'student' && (
          <label>
            Pilih mahasiswa
            <select name="nim" required value={nim} onChange={e => setNim(e.target.value)}>
              <option value="">Pilih mahasiswa…</option>
              {candidates.map(x => (
                <option key={x.NIM} value={x.NIM}>{x.Nama_Mahasiswa} · {x.NIM} ({x.Angkatan})</option>
              ))}
            </select>
          </label>
        )}
        <div className="v75-form-grid">
          <label>
            Angkatan
            {mode === 'student' ? (
              <>
                <input readOnly value={selected?.Angkatan || ''} />
                <input type="hidden" name="angkatan" value={selected?.Angkatan || ''} />
              </>
            ) : (
              <Select name="angkatan" options={d.years || [2023, 2024, 2025, 2026]} value={selected?.Angkatan || d.years?.[0] || 2024} />
            )}
          </label>
          <label>
            IPK kumulatif semester 4
            <input required type="number" name="ipk_sem4" min={0} max={4} step={0.01} value={ipk4} onChange={e => setIpk4(e.target.value)} placeholder="0.00–4.00" />
          </label>
          <label>
            SKS kumulatif semester 4
            <input required type="number" name="sks_kumulatif_sem4" min={4} max={96} step={1} value={sksCum} onChange={e => setSksCum(e.target.value)} placeholder="Contoh: 88" />
          </label>
        </div>
        <div className="v75-form-grid">
          {[1, 2, 3, 4].map((sem, idx) => (
            <React.Fragment key={sem}>
              <label>
                IPS Sem. {sem}
                <input required type="number" name={'ips_sem' + sem} min={0} max={4} step={0.01} value={ips[idx]} onChange={e => { const n = [...ips]; n[idx] = e.target.value; setIps(n); }} placeholder="0,00–4,00" />
              </label>
            </React.Fragment>
          ))}
        </div>
        <div className="inline-form">
          <button className="btn primary" disabled={!d.model_ready || busy || (mode === 'student' && !selected)}>
            <Icon name="cap" /> {busy ? 'Menghitung…' : 'Jalankan simulasi'}
          </button>
          <small className="muted">{d.model_version}</small>
        </div>
      </form>
      {error && <div className="error" style={{ marginTop: 10 }}>{error}</div>}
      {p && (
        <div className="v75-manual-result" style={{ marginTop: 12 }}>
          {prior && <Table head={['Variabel','Sebelumnya','Sekarang']} rows={[...Object.keys(result.features).map((key,i)=>[['IPS 1','IPS 2','IPS 3','IPS 4','IPK','SKS'][i],prior.features[key],result.features[key]]),['Estimasi',prior.prediction.lama_studi_perkiraan_teks,p.lama_studi_perkiraan_teks],['Status',prior.status,result.status]]}/>}
          <Pill s={result.status} /> {result.student?.name && <b>{result.student.name}</b>}
          {p.lama_studi_perkiraan_bulan != null ? (
            <div className="v75-risk-grid" style={{ marginTop: 8 }}>
              <div><small>Estimasi lama studi</small><b>{p.lama_studi_perkiraan_teks || `${fmt(p.lama_studi_perkiraan_bulan, 0)} bulan`}</b></div>
              <div><small>Perkiraan kelulusan</small><b>{monthName(p.perkiraan_bulan_lulus)}</b></div>
              <div><small>Batas tepat waktu</small><b>48 bulan</b></div>
            </div>
          ) : (
            <p>{p.alasan || 'Skenario di luar cakupan estimasi.'}</p>
          )}
        </div>
      )}
    </Card>
  );
}

function ResultList({app,d}) {
  return <Card title="Hasil prediksi" action={<Downloads query={d.query} formats={['csv','xlsx','pdf']}/>}>
    <Filters app={app} d={d} path="/prediksi"/>
    <Table head={['Mahasiswa','Angkatan','Dosen PA',...(d.u.role==='admin'?[]:['IPK / SKS']),'Prediksi kelulusan']}
      rows={(d.table_rows||[]).map(s=>[
        <a href={'/detail/'+s.NIM}><b>{s.Nama_Mahasiswa}</b><small>{s.NIM}</small></a>,
        s.Angkatan,s.Dosen_PA||'Belum ditetapkan',
        ...(d.u.role==='admin'?[]:[<>{fmt(s.ipk_sem4)}<small>{fmt(s.sks,0)} SKS</small></>]),
        <PredictionStatus s={s}/>
      ])}/>
    <Paging d={d}/>
  </Card>;
}

export function PrediksiKelulusanHub({app,d}) {
  const [q,search]=React.useState('');
  const [year,setYear]=React.useState('');
  const [ids,setIds]=React.useState([]);
  const [manual,setManual]=React.useState(false);
  const [preview,setPreview]=React.useState(null);
  const [result,setResult]=React.useState(null);
  const [error,setError]=React.useState('');
  const [busy,setBusy]=React.useState(false);
  const [fileName,setFileName]=React.useState('');
  const candidates=d.prediction_candidates||[];
  const chosen=new Set(ids);
  const selected=candidates.filter(x=>chosen.has(x.NIM));
  const list=candidates.filter(x=>(!year||String(x.Angkatan)===year)&&
    (x.NIM+' '+x.Nama_Mahasiswa).toLowerCase().includes(q.trim().toLowerCase()));
  const eligible=selected.filter(x=>x.is_complete_sem4).map(x=>x.NIM);
  const ready=preview?preview.ready_nims:eligible;
  const one=selected.length===1?selected[0]:null;
  const update=next=>{
    setIds(next);setPreview(null);setResult(null);setFileName('');setError('');
  };
  const toggle=id=>update(chosen.has(id)?ids.filter(n=>n!==id):[...ids,id]);
  async function send(file) {
    if(busy)return;
    setBusy(true);setError('');setResult(null);
    const form=new FormData();
    form.set('csrf',d.csrf);
    form.set('action',file?'preview':'process');
    if(file){
      update([]);search('');setYear('');form.set('file',file);
    } else form.set('nims',ready.join(','));
    try {
      const [data]=await app.request('/prediksi/upload-nim',{method:'POST',body:form});
      if(file){setPreview(data);setFileName(file.name)}
      else setResult(data);
    } catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  if(d.u.role==='admin')return <div className="t2view"><ResultList app={app} d={d}/></div>;
  return <div className="t2view">
    <Card title="Pilih mahasiswa" sub={d.u.role==='dosen'?'Hanya mahasiswa bimbingan Anda.':'Cari berdasarkan nama atau NIM, atau pilih satu angkatan.'}
      action={<div className="t2actions">
        <button className="btn soft small" type="button" disabled={busy} aria-expanded={manual}
          onClick={()=>setManual(!manual)}>{manual?'Kembali ke daftar':'Coba nilai lain'}</button>
      </div>}>
      {!manual && <>
        <div className="t2filters">
          <label>Cari mahasiswa<input type="search" placeholder="Nama atau NIM" disabled={busy} value={q}
            onChange={e=>{search(e.target.value);if(preview)update([])}}/></label>
          <label>Angkatan<select disabled={busy} value={year} onChange={e=>{
            const v=e.target.value;setYear(v);search('');
            update(v?candidates.filter(x=>String(x.Angkatan)===v).map(x=>x.NIM):[]);
          }}><option value="">Semua angkatan</option>
            {[...new Set(candidates.map(x=>x.Angkatan))].sort((a,b)=>b-a).map(y=><option key={y}>{y}</option>)}
          </select></label>
          <div className="t2actions">
            <button className="btn soft" disabled={busy||!list.length} onClick={()=>update(list.map(x=>x.NIM))}>Pilih semua ({list.length})</button>
            <button className="btn soft" disabled={busy} onClick={()=>{update([]);search('');setYear('')}}>Reset</button>
          </div>
        </div>
        {(q.trim()||year||ids.length>0)&&!preview&&<div className="t2options">
          {!list.length && <p>Tidak ada mahasiswa yang cocok.</p>}
          {list.map(x=><label className="t2check" key={x.NIM}>
            <input type="checkbox" disabled={busy} checked={chosen.has(x.NIM)} onChange={()=>toggle(x.NIM)}/>
            <span>{x.Nama_Mahasiswa}<small>{x.NIM} · Angkatan {x.Angkatan}</small></span>
            <small>{x.is_complete_sem4?'Siap':'Data belum lengkap'}</small>
          </label>)}
        </div>}
        <div className="t2actions t2upload">
          <label className="btn soft small t2pick"><Icon name="file"/>Unggah daftar NIM
            <input type="file" accept=".csv,.xlsx" disabled={busy} onChange={e=>{const file=e.target.files[0];e.target.value='';if(file)send(file)}}/>
          </label>
          {['xlsx','csv'].map(format=><a key={format} download href={'/prediksi/template-nim?format='+format}>Template {format.toUpperCase()}</a>)}
          <small>Excel atau CSV · Maks. 5 MB · Menggunakan nilai tersimpan</small>
        </div>
        {preview&&<details className="t2review" open>
          <summary>{fileName} · {preview.total_rows} NIM unik · {preview.counts.incomplete} belum siap · {preview.counts.out_of_scope} tidak ditemukan atau di luar akses</summary>
          <Table head={['NIM','Mahasiswa','Pemeriksaan']} rows={preview.details.map(r=>[r.nim,r.name,r.reason])}/>
        </details>}
        {one&&<div className="t2review">
          <a href={'/detail/'+one.NIM}><b>{one.Nama_Mahasiswa}</b> · Lihat detail</a>
          <Table head={['Semester','1','2','3','4']} rows={[
            ['IPS',...[1,2,3,4].map(i=>fmt(one['IPS_Semester_'+i]))],
            ['SKS',...[1,2,3,4].map(i=>fmt(one['SKS_Semester_'+i],0))]
          ]}/>
          <p>IPK {fmt(one.ipk_sem4)} · {fmt(one.sks,0)} SKS · Dosen PA {one.Dosen_PA||'belum ditetapkan'}</p>
        </div>}
        <div className="t2actions">
          <button type="button" className="btn primary" disabled={busy||!d.model_ready||!ready.length||ready.length>1000}
            onClick={()=>send(null)}><Icon name="cap"/>{busy?'Memproses…':'Jalankan Prediksi'}</button>
          <span role="status">{!d.model_ready?'Menunggu model kelulusan.':ready.length>1000?'Pilih maksimal 1.000 mahasiswa.':
            (ids.length||preview)?ready.length+' dari '+(preview?.total_rows??ids.length)+' mahasiswa siap diproses':'Belum ada mahasiswa dipilih'}</span>
        </div>
        {error&&<div role="alert" className="error">{error}</div>}
      </>}
    </Card>
    {manual && <SimulasiSem14Card app={app} d={d} defaultNim={one?.NIM||''}/>}
    {result&&!manual && <Card title={'Hasil terbaru · '+result.processed.length+' mahasiswa'}
      action={<a className="btn soft" href={url('/prediksi',d.query||{})}>Kembali ke semua hasil</a>}>
      <Table head={['Nama dan NIM','Angkatan','Prediksi kelulusan','Detail']} rows={result.processed.map(r=>[
        <><b>{r.name}</b><small>{r.nim}</small></>,r.angkatan,
        <PredictionStatus s={{status_mahasiswa:'aktif',is_complete_sem4:true,prediction:{lama_studi_perkiraan_bulan:r.lama_studi_bulan,perkiraan_bulan_lulus:r.perkiraan_lulus}}}/>,
        <a href={'/detail/'+r.nim+'#prediksi'}>Lihat detail</a>
      ])}/>
      <a className="btn soft small" href="/mahasiswa-berisiko">Mahasiswa berisiko</a>
    </Card>}
    {!result && !manual && <ResultList app={app} d={d}/>}
  </div>;
}
export function MahasiswaBerisikoView({ app, d }) {
  const rows = d.table_rows || [];
  const total = d.total_filtered ?? rows.length;
  const [ids,setIds]=React.useState([]);
  React.useEffect(()=>setIds([]),[JSON.stringify(d.query)]);
  const exportQuery = { ...(d.query || {}), nims:ids.join(',') };

  return (
    <div className="t2view">
      <Card
        title={`${total} mahasiswa berisiko`}
        sub={total?'Rata-rata keterlambatan '+fmt(d.mean_delay,1)+' bulan · '+(ids.length?ids.length+' dipilih':'Seluruh hasil filter'):'Tidak ada hasil di atas 48 bulan untuk filter ini.'}
        action={total>0 && <Downloads path="/mahasiswa-berisiko/export" query={exportQuery} formats={['csv','xlsx','pdf']}/>}
      >
        <Filters app={app} d={d} path="/mahasiswa-berisiko" risk/>
        {d.u.role==='kajur' && <Form app={app} d={d} action="/mahasiswa-berisiko/teruskan" confirm="Kirim rekomendasi untuk mahasiswa terpilih yang memiliki PA?">
          <input type="hidden" name="nims" value={ids.join(',')}/>
          <button className="btn soft small" disabled={!ids.length || app.state.busy}>Teruskan ke dosen PA {ids.length?'('+ids.length+')':''}</button>
        </Form>}
        <Table
          head={['Pilih','Mahasiswa','Angkatan','Dosen PA',...(d.u.role==='admin'?[]:['IPK / SKS']),'Estimasi studi','Prioritas','Tindakan']}
          rows={rows.map(s => {
            const p = s.prediction || {};
            const dm = Math.round(s.delay_months || 0);
            return [
              <input type="checkbox" aria-label={'Pilih '+s.NIM} checked={ids.includes(s.NIM)} onChange={e=>setIds(e.target.checked?[...ids,s.NIM]:ids.filter(id=>id!==s.NIM))}/>,
              <a href={'/detail/'+s.NIM}><b>{s.Nama_Mahasiswa}</b><small>{s.NIM}</small></a>,
              s.Angkatan,
              s.Dosen_PA || 'Belum ditetapkan',
              ...(d.u.role==='admin'?[]:[<><b>{fmt(s.ipk_sem4)}</b><small>{fmt(s.sks, 0)} SKS</small></>]),
              p.lama_studi_perkiraan_teks || (p.lama_studi_perkiraan_bulan != null ? `${fmt(p.lama_studi_perkiraan_bulan, 0)} bln` : '—'),
              <span className={'pill '+(dm>12?'danger':'warning')}>{dm>12?'Tinggi':dm>6?'Sedang':'Rendah'} · +{dm} bulan</span>,
              <a className="btn soft small" href={'/detail/' + s.NIM}>Lihat detail</a>,
            ];
          })}
        />
        <Paging d={d} />
        <div className="v71-guide-strip" style={{ marginTop: 14 }}>
          <span>
            <b>Catatan:</b> Prioritas berdasarkan selisih dari 48 bulan. Rendah 1–6 bulan, sedang 7–12 bulan, tinggi di atas 12 bulan.
            {d.unpredicted_count > 0 ? ` (${d.unpredicted_count} mahasiswa tanpa hasil prediksi tidak dimasukkan dalam daftar ini.)` : ''}
          </span>
        </div>
      </Card>
    </div>
  );
}

export function PrediksiSayaMandiriView({ app, d }) {
  const s = d.s || {};
  const [ips, setIps] = React.useState([
    s.IPS_Semester_1 ?? '',
    s.IPS_Semester_2 ?? '',
    s.IPS_Semester_3 ?? '',
    s.IPS_Semester_4 ?? '',
  ]);
  const [sks, setSks] = React.useState([
    s.SKS_Semester_1 ?? '',
    s.SKS_Semester_2 ?? '',
    s.SKS_Semester_3 ?? '',
    s.SKS_Semester_4 ?? '',
  ]);
  const [khs,setKhs]=React.useState(Boolean(s.is_complete_sem4));
  const filledCount = [0, 1, 2, 3].filter(i => String(ips[i]).trim() !== '' && String(sks[i]).trim() !== '').length;
  const progressPct = Math.round((filledCount / 4) * 100);
  const [changed,setChanged]=React.useState(false);
  const isComplete = !changed && Boolean(s.is_complete_sem4 && s.prediction?.lama_studi_perkiraan_bulan != null);

  return (
    <>
      <Card
        title="Progres Pengisian Data Akademik"
        sub="Isi IPS dan SKS sesuai KHS. Sistem menghitung IPK berbobot SKS dari empat semester."
        action={<span className="pill info">{filledCount} dari 4 semester</span>}
      >
        <div className="v7-coverage-track" style={{ marginBottom: 14 }} role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${progressPct}%` }} />
        </div>
        <Form app={app} d={d} action="/akademik/mandiri" cls="form-stack t2student">
          <Table cls="t2sem"
            head={['Semester', 'IPS (0,00–4,00)', 'SKS semester (1–24)', 'Kelengkapan']}
            rows={[1, 2, 3, 4].map((sem, idx) => {
              const ok = String(ips[idx]).trim() !== '' && String(sks[idx]).trim() !== '';
              return [
                <b>{sem}</b>,
                <input
                  type="number"
                  name={'ips_sem' + sem}
                  min={0}
                  max={4}
                  step={0.01}
                  value={ips[idx]}
                  onChange={e => { const n = [...ips]; n[idx] = e.target.value; setIps(n);setKhs(false);setChanged(true); }}
                  placeholder="0,00"
                  aria-label={`IPS semester ${sem}`}
                />,
                <input
                  type="number"
                  name={'sks_sem' + sem}
                  min={1}
                  max={24}
                  step={1}
                  value={sks[idx]}
                  onChange={e => { const n = [...sks]; n[idx] = e.target.value; setSks(n);setKhs(false);setChanged(true); }}
                  placeholder="SKS"
                  aria-label={`SKS semester ${sem}`}
                />,
                <Pill s={ok ? 'Lengkap' : 'Belum diisi'} />,
              ];
            })}
          />
          <label className="t2-khs"><input type="checkbox" name="khs" value="1" disabled={filledCount!==4} checked={khs} onChange={e=>setKhs(e.target.checked)}/> Saya telah menyelesaikan semester 4 dan mengisi data sesuai KHS.</label>
          <button className="btn primary" disabled={app.state.busy}>
            <Icon name="file"/> {filledCount===4 && khs?'Simpan':'Simpan draf'}
          </button>
          {app.state.actionError === '/akademik/mandiri' && app.state.error && (
            <div className="error" role="alert">{app.state.error}</div>
          )}
        </Form>

        {!changed && s.is_complete_sem4 && !isComplete && <p role="status">Data tersimpan. {s.prediction?.alasan||'Menunggu model kelulusan.'}</p>}
      </Card>

      {isComplete && (
        <div className="two-col">
          <Risk s={s} d={d} app={app} />
          <SimulasiSem14Card app={app} d={d} defaultNim={s.NIM} />
        </div>
      )}
    </>
  );
}
