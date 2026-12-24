import React from 'react';
import { STATES, fmt, monthName, pct, url, val } from '../../lib/formatters.js';
import { Card, Form, Icon, Info, MotionNumber, Paging, Pill, Select, Stat, Table } from '../../components/CommonUI.jsx';

export function Predict({ app, d, nim, year, label = 'Perbarui estimasi' }) {
  return (
    <Form app={app} d={d} action="/predict" confirm="Perbarui estimasi masa studi dalam cakupan akun berdasarkan capaian semester 4 dan ambang tepat waktu 48 bulan?">
      {nim && <input type="hidden" name="nim" value={nim} />}
      {year && <input type="hidden" name="year" value={year} />}
      <button disabled={app.state.busy} className="btn primary">
        {app.state.pendingAction === '/predict' ? <span className="v61-spinner" aria-hidden="true" /> : <Icon name="cap" />}
        {app.state.pendingAction === '/predict' ? 'Menghitung estimasi…' : label}
      </button>
    </Form>
  );
}

export class Graph extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hover: null };
  }
  render() {
    return <GraphView {...this.props} hover={this.state.hover} setHover={hover => this.setState({ hover })} />;
  }
}

export function GraphView({ data = {}, kind = 'line', title = 'Perkembangan Akademik', hover, setHover }) {
  const series = kind === 'bar'
    ? [['SKS', data.sks || [], '#2864bc']]
    : [['IPS', data.ips || [], '#2864bc'], ['IPK', data.ipk || [], '#0c947c']];
  const max = kind === 'bar'
    ? Math.max(100, Math.ceil(Math.max(0, ...(data.sks || []).filter(v => v != null)) / 20) * 20)
    : 4;
  const x = i => 60 + i * 110;
  const y = v => 170 - v / max * 140;
  return (
    <Card
      cls="v7-graph"
      title={<><Icon name={kind === 'bar' ? 'bars' : 'chart'} /> {title}</>}
      sub={kind === 'bar' ? 'Rata-rata SKS kumulatif pada semester yang tersedia' : 'Rata-rata IPS dan IPK pada semester yang tersedia'}
    >
      <svg className="v6-chart" viewBox="0 0 460 208" role="group" aria-label={title}>
        {[0, 1, 2, 3, 4].map(i => (
          <g key={i}>
            <line x1="42" x2="445" y1={y(max * i / 4)} y2={y(max * i / 4)} stroke="#e2e9f3" />
            <text x="35" y={y(max * i / 4) + 4} fontSize="11" textAnchor="end" fill="#728197">{max * i / 4}</text>
          </g>
        ))}
        {[0, 1, 2, 3].map(i => (
          <text key={i} x={x(i)} y="195" textAnchor="middle" fontSize="11" fill="#728197">Sem {i + 1}</text>
        ))}
        {series.map(([name, values, color]) => (
          <g key={name}>
            {kind === 'line' && (
              <path
                d={values.reduce((s, v, i) => v == null ? s : s + (i > 0 && values[i - 1] != null ? ' L' : ' M') + x(i) + ' ' + y(v), '')}
                stroke={color}
                fill="none"
                strokeWidth="3"
                className="v6-line"
                pathLength="1"
              />
            )}
            {values.map((v, i) => v == null ? null : kind === 'bar' ? (
              <rect
                key={i}
                x={x(i) - 15}
                y={y(v)}
                width="30"
                height={170 - y(v)}
                rx="4"
                fill={color}
                className="v6-bar"
                style={{ animationDelay: `${i * 90}ms` }}
                tabIndex="0"
                aria-label={`${name} semester ${i + 1}: ${fmt(v)}`}
                onMouseEnter={() => setHover({ name, i, v })}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover({ name, i, v })}
                onBlur={() => setHover(null)}
                onClick={() => setHover({ name, i, v })}
              >
                <title>{`${name} semester ${i + 1}: ${fmt(v)}`}</title>
              </rect>
            ) : (
              <circle
                key={i}
                cx={x(i)}
                cy={y(v)}
                r="5"
                fill={color}
                stroke="white"
                strokeWidth="1.5"
                className="v61-point"
                style={{ animationDelay: `${420 + i * 90}ms` }}
                tabIndex="0"
                aria-label={`${name} semester ${i + 1}: ${fmt(v)}`}
                onMouseEnter={() => setHover({ name, i, v })}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover({ name, i, v })}
                onBlur={() => setHover(null)}
                onClick={() => setHover({ name, i, v })}
              >
                <title>{`${name} semester ${i + 1}: ${fmt(v)}`}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      {!series.some(([, values]) => values.some(v => v != null)) && <p className="muted">Belum ada data semester yang tersedia.</p>}
      <div className="v71-chart-readout" aria-live="polite">
        {hover ? <><b>{hover.name} · Semester {hover.i + 1}</b><strong>{fmt(hover.v, kind === 'bar' ? 1 : 2)}</strong></> : null}
      </div>
      <div className="chart-legend">
        {series.map(([name, , c]) => <span key={name}><i style={{ background: c }} />{name}</span>)}
      </div>
    </Card>
  );
}

export function StudentTable({ rows = [], monitor = false }) {
  return (
    <Table
      head={['Mahasiswa / NIM', 'Angkatan', 'Dosen PA', ...(monitor ? ['IPS semester', 'Perubahan IPS'] : []), 'IPK & SKS', 'Risiko Akademik', 'Status & Estimasi', 'Aksi']}
      rows={rows.map(s => {
        const p = s.prediction || {};
        const topFactor = (s.delay_factors || [])[0];
        const ipsSem = monitor ? s.selected_ips : s.ips;
        const delta = monitor ? s.delta : null;
        return [
          <div className="person"><span className="avatar">{s.Nama_Mahasiswa[0]}</span><div><b>{s.Nama_Mahasiswa}</b><small>{s.NIM} · {s.status_mahasiswa === 'lulus' ? 'Lulus' : s.status_mahasiswa === 'do' ? 'DO' : 'Aktif'}</small></div></div>,
          s.Angkatan,
          s.Dosen_PA || 'Belum ditetapkan',
          ...(monitor ? [
            fmt(ipsSem),
            delta == null ? '—' : <span className={delta > 0 ? 'green-text' : delta < 0 ? 'red-text' : 'muted'}>{delta > 0 ? '+' + fmt(delta) : delta === 0 ? 'Stabil' : fmt(delta)}</span>,
          ] : []),
          <><b>{fmt(monitor ? s.selected_ipk : s.ipk)}</b><small>SKS: {fmt(monitor ? s.selected_sks : s.sks, 0)}</small></>,
          <>
            <span>MK ulang: <b>{val(s.Jml_MK_Mengulang)}</b></span>
            <small>Cuti: {val(s.n_cuti)} · Prestasi: {val(s.jumlah_prestasi)}</small>
          </>,
          <>
            <Pill s={s.status_label || s.pred} />
            {p.lama_studi_perkiraan_bulan != null && (
              <small>{p.perkiraan_bulan_lulus ? 'Est. ' + monthName(p.perkiraan_bulan_lulus) : 'Estimasi'} ({fmt(p.lama_studi_perkiraan_bulan, 0)} bln)</small>
            )}
            {topFactor ? <small>Pemicu: {topFactor.label} (+{fmt(topFactor.months, 1)} bln)</small> : (s.delay_reason ? <small>{s.delay_reason}</small> : (s.eligible_reason && s.status_mahasiswa === 'aktif' ? <small>{s.eligible_reason}</small> : null))}
          </>,
          <a className="btn soft small" href={'/detail/' + s.NIM}>Lihat profil <Icon name="arrow" /></a>,
        ];
      })}
    />
  );
}

export function Filters({ app, d, monitor = false }) {
  const q = d.query || {};
  const hasAdv = Boolean(q.status || q.sort || q.condition || (monitor && d.sem && String(d.sem) !== '4'));
  const hasFilter = Boolean(q.q || q.year || q.advisor || q.student_status || q.condition || q.status || q.sort);
  const [more, setMore] = React.useState(hasAdv);
  const advCount = [q.status, q.sort, monitor ? q.condition : null, monitor && d.sem && String(d.sem) !== '4' ? d.sem : null].filter(Boolean).length;
  return (
    <Form app={app} d={d} action={'/' + d.page} method="get" cls="v8-filter-toolbar">
      <div className={'v8-filter-row' + (d.advisors ? '' : ' no-advisor')}>
        <label className="v71-search-field">
          <span>Pencarian mahasiswa</span>
          <div className="v71-search-input">
            <Icon name="search" />
            <input name="q" defaultValue={q.q || ''} placeholder="Cari nama atau NIM..." aria-label="Cari nama atau NIM" />
          </div>
        </label>
        <label className="v71-filter-field"><span>Angkatan</span><Select name="year" options={d.years || []} value={q.year} all="Semua angkatan" autoSubmit /></label>
        <label className="v71-filter-field"><span>Status studi</span><Select name="student_status" options={[['aktif', 'Aktif'], ['lulus', 'Lulus'], ['do', 'DO']]} value={q.student_status} all="Semua status" autoSubmit /></label>
        {d.advisors && <label className="v71-filter-field"><span>Dosen PA</span><Select name="advisor" options={d.advisors} value={q.advisor} all="Semua dosen PA" autoSubmit /></label>}
        <div className="v8-filter-actions">
          <button type="button" className={'btn small ' + (more || advCount > 0 ? 'primary' : 'soft')} onClick={() => setMore(v => !v)} aria-expanded={more}>
            {more ? 'Tutup Filter ▴' : `Filter Lainnya${advCount ? ' (' + advCount + ')' : ''} ▾`}
          </button>
          <button className="btn primary small">Terapkan</button>
          {hasFilter && <a className="btn soft small" href={'/' + d.page}>Reset</a>}
        </div>
      </div>
      {(more || hasAdv) && (
        <div className="v8-filter-adv">
          {monitor ? (
            <>
              <label className="v71-filter-field"><span>Semester</span><Select name="sem" options={[1, 2, 3, 4].map(i => [i, 'Semester ' + i])} value={d.sem} autoSubmit /></label>
              <label className="v71-filter-field"><span>Perubahan IPS</span><Select name="condition" options={[['up', 'IPS meningkat'], ['down', 'IPS menurun'], ['stable', 'IPS stabil'], ['missing', 'Belum tersedia']]} value={q.condition} all="Semua kondisi" autoSubmit /></label>
            </>
          ) : (
            <label className="v71-filter-field"><span>Prediksi kelulusan</span><Select name="status" options={['Tepat Waktu', 'Telat Lulus', 'Belum Diprediksi', 'Lulus', 'DO']} value={q.status} all="Semua prediksi" autoSubmit /></label>
          )}
          <label className="v71-filter-field"><span>Urutan</span><Select name="sort" options={[['low', 'IPK terendah'], ['high', 'IPK tertinggi']]} value={q.sort} all="Urutan awal" autoSubmit /></label>
        </div>
      )}
    </Form>
  );
}

export function Stats({ d }) {
  const s = d.stats || {};
  return (
    <div className="stats">
      <Stat name={d.u.role === 'dosen' ? 'Mahasiswa bimbingan' : 'Total mahasiswa'} v={s.total} icon="users" />
      <Stat name="Prioritas PA" v={s.risk} icon="alert" color="red" sub="Perlu pendampingan" />
      <Stat name="Tepat waktu" v={s.safe} icon="check" color="green" />
      <Stat name="Belum diprediksi" v={s.pending} icon="clock" color="gold" />
    </div>
  );
}

export function Overview({ app, d }) {
  const o = d.overall;
  const rate = o.mean_months;
  const coverage = o.coverage == null ? 0 : Math.max(0, Math.min(1, o.coverage)) * 100;
  return (
    <Card cls="v7-overview v71-overview v76-compact" title={<><Icon name="cap" /> Estimasi Kelulusan Program Studi</>} action={<Predict app={app} d={d} label="Perbarui estimasi semua" />}>
      <div className="v71-overview-grid">
        <div className="v71-rate">
          <div className="v71-ring" style={{ '--rate': (rate == null ? 0 : Math.max(0, Math.min(1, rate / 72)) * 100) + '%' }}>
            <div>
              <strong><MotionNumber value={fmt(rate, 1)} /></strong>
              <small>bulan</small>
            </div>
          </div>
          <div className="v71-rate-label">
            Rata-rata estimasi lama studi <Info label="Cara membaca estimasi">Rata-rata durasi mahasiswa yang memenuhi syarat estimasi. Ambang tepat waktu 48 bulan (8 semester).</Info>
          </div>
        </div>
        <div className="v71-metric v71-metric-red">
          <div className="v71-metric-top">
            <span className="v71-metric-icon"><Icon name="users" /></span>
            <Info label="Arti prioritas">Estimasi melewati 48 bulan atau masa studi berjalan melampaui tenggat memerlukan pendampingan.</Info>
          </div>
          <strong><MotionNumber value={o.risk} /></strong>
          <b>Perlu pendampingan PA</b>
        </div>
        <div className="v71-metric v71-metric-blue">
          <div className="v71-metric-top">
            <span className="v71-metric-icon"><Icon name="database" /></span>
            <Info label="Arti cakupan">Jumlah mahasiswa yang telah dihitung estimasinya dibandingkan seluruh mahasiswa.</Info>
          </div>
          <strong><MotionNumber value={o.predicted} /><span className="v71-denominator"> / {o.total}</span></strong>
          <b>Cakupan estimasi</b>
          <div className="v71-coverage">
            <div className="v7-coverage-track" role="progressbar" aria-label="Cakupan prediksi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={coverage}>
              <i style={{ width: coverage + '%' }} />
            </div>
            <small>{pct(o.coverage)}</small>
          </div>
        </div>
        <div className="v71-metric v71-metric-green">
          <div className="v71-metric-top">
            <span className="v71-metric-icon"><Icon name="target" /></span>
            <Info label="Syarat estimasi">Mahasiswa aktif dengan rekap IPK, SKS, cuti, dan prestasi semester 1–4 yang lengkap.</Info>
          </div>
          <strong><MotionNumber value={o.eligible} /></strong>
          <b>Data lengkap</b>
        </div>
      </div>
      <div className="v71-overview-footer">
        <span><Icon name="info" /> Ambang tepat waktu: 48 bulan.</span>
        <a href="/panduan">Cara membaca estimasi <Icon name="arrow" /></a>
      </div>
    </Card>
  );
}

export function Rank({ d, short = false }) {
  return (
    <Card title="Prioritas Pendampingan Dosen PA" sub="Berdasarkan jumlah mahasiswa yang memerlukan pendampingan" action={short ? <a className="btn soft" href="/dosen">Lihat semua →</a> : null}>
      <Table
        head={['Dosen PA', 'Bimbingan', 'Diprediksi', 'Prioritas', 'Rata-rata durasi', 'Aksi']}
        rows={(short ? d.ranking.slice(0, 5) : d.ranking).map(r => [
          <b>{r.name}</b>,
          r.total,
          r.predicted,
          <><b className="red-text">{r.risk}</b><div className="rank-track"><i style={{ width: (r.total ? r.risk / r.total : 0) * 100 + '%' }} /></div></>,
          r.mean_months == null ? '—' : fmt(r.mean_months, 1) + ' bulan',
          <a className="btn soft small" href={url('/mahasiswa', { advisor: r.name })}>Lihat mahasiswa</a>,
        ])}
      />
      <small>Prioritas kebutuhan pendampingan, bukan penilaian kinerja dosen.</small>
    </Card>
  );
}

export function Directory({ d }) {
  return (
    <Card
      title="Rekap Dosen PA"
      sub="Beban bimbingan PA dan prioritas pendampingan mahasiswa."
    >
      <Table
        head={['Dosen PA', 'Bimbingan', 'Prioritas', 'Dalam tindak lanjut / belum', 'Selesai', 'Catatan', 'Akun']}
        rows={d.directory.map(r => [
          <a href={url('/mahasiswa', { advisor: r.name })}><b>{r.name}</b></a>,
          r.total,
          r.risk,
          r.open,
          r.done,
          r.notes,
          r.accounts,
        ])}
      />
    </Card>
  );
}

export function Factors({ items = [], reason }) {
  return reason ? (
    <div className="v75-reason">
      <b>{reason}</b>
      {items.length > 0 && (
        <>
          <small>Indikator akademik yang menambah estimasi durasi dibanding rata-rata historis:</small>
          <ul>
            {items.map(f => (
              <li key={f.label}>{f.label}: <b>{fmt(f.value, Number.isInteger(f.value) ? 0 : 2)}</b> (+{fmt(f.months, 1)} bulan)</li>
            ))}
          </ul>
          <small>Indikator pemantauan akademik, bukan keputusan kelulusan akhir.</small>
        </>
      )}
    </div>
  ) : null;
}

export function Risk({ s, app, d }) {
  const p = s.prediction || {};
  const m = p.lama_studi_perkiraan_bulan;
  const status = s.status_label || s.pred;
  const bench = d.cohort_benchmark;
  const sksPct = s.sks != null ? Math.min(100, Math.round((Number(s.sks) / 144) * 100)) : null;
  return (
    <Card cls="v76-risk-card" title="Estimasi Kelulusan" sub="Ambang tepat waktu: 48 bulan · Patokan lulus Prodi: 144 SKS">
      <div className={'v6-risk v75-risk ' + (m == null ? 'v75-no-estimate' : '')}>
        {m != null && (
          <div className="risk-gauge" style={{ '--p': Math.min(100, m / 72 * 100) + '%', '--g': s.priority ? '#dc5656' : '#2864bc' }}>
            <div><strong><MotionNumber value={fmt(m, 1)} /></strong><small>bulan</small></div>
          </div>
        )}
        <div className="v75-risk-content">
          <Pill s={status} />
          {m != null ? (
            <>
              <div className="v75-estimate"><small>Perkiraan lulus</small><strong>{monthName(p.perkiraan_bulan_lulus)}</strong></div>
              <div className="v75-risk-grid">
                <div><small>Lama studi</small><b>{p.lama_studi_perkiraan_teks || fmt(m, 0) + ' bulan'}</b></div>
                <div><small>Sisa studi</small><b>{fmt(p.sisa_studi_bulan, 0)} bulan</b></div>
              </div>
            </>
          ) : (
            <p>{s.status_mahasiswa === 'lulus' ? 'Status kelulusan tercatat pada data akademik.' : s.status_mahasiswa === 'do' ? 'Status DO tercatat pada data akademik.' : p.alasan || 'Data belum memenuhi syarat estimasi.'}</p>
          )}
          {(sksPct != null || bench?.mean_ipk != null) && (
            <div className="v75-risk-grid" style={{ marginTop: 10 }}>
              {sksPct != null && (
                <div>
                  <small>Progres SKS ({fmt(s.sks, 0)} / 144 SKS)</small>
                  <b>{sksPct}% ditempuh</b>
                  <div className="v7-coverage-track" style={{ marginTop: 4 }}><i style={{ width: sksPct + '%' }} /></div>
                </div>
              )}
              {bench?.mean_ipk != null && (
                <div>
                  <small>Rata-rata IPK Angkatan {bench.angkatan}</small>
                  <b>{fmt(bench.mean_ipk)} {s.ipk != null ? (s.ipk >= bench.mean_ipk ? '(Di atas rata-rata)' : '(Di bawah rata-rata)') : ''}</b>
                </div>
              )}
            </div>
          )}
          <Factors items={s.delay_factors} reason={s.delay_reason} />
          {p.peringatan_domain && <small className="red-text">{p.peringatan_domain}</small>}
          {m != null && (
            <details className="v75-details">
              <summary>Rincian perhitungan</summary>
              <p>Rentang: <b>{p.rentang_teks || '—'}</b></p>
              <div className="v75-risk-grid">
                {[
                  ['IPK semester 4', fmt(s.ipk_sem4)],
                  ['SKS semester 4', fmt(s.sks, 0)],
                  ['Mata kuliah mengulang', fmt(s.Jml_MK_Mengulang, 0)],
                  ['Semester cuti', fmt(s.n_cuti, 0)],
                  ['Prestasi tercakup', fmt(s.jumlah_prestasi, 0)],
                ].map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}
              </div>
              <small>Estimasi berbasis data akademik semester 4, bukan ketetapan yudisium resmi.</small>
            </details>
          )}
        </div>
      </div>
      {d.u.role !== 'mahasiswa' && s.status_mahasiswa === 'aktif' && <Predict app={app} d={d} nim={s.NIM} />}
    </Card>
  );
}

export function ManualPredict({ app, d }) {
  const isStudent = d.u.role === 'mahasiswa';
  const [result, setResult] = React.useState(null);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [mode, setMode] = React.useState(isStudent ? 'student' : 'cohort');
  const [query, setQuery] = React.useState('');
  const [nim, setNim] = React.useState(isStudent ? d.s?.NIM || '' : '');
  const s = d.s;
  const candidates = d.prediction_candidates || [];
  const selected = candidates.find(x => x.NIM === nim);
  const options = candidates.filter(x => x.NIM === nim || !query || ((x.Nama_Mahasiswa + ' ' + x.NIM).toLowerCase().includes(query.toLowerCase()))).slice(0, 60);
  const source = mode === 'student' ? selected : s;
  const clear = () => { setResult(null); setError(''); };
  const run = async e => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    clear();
    try {
      const [r] = await app.request('/predict/manual', { method: 'POST', body: new URLSearchParams(new FormData(e.currentTarget)) });
      setResult(r);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const p = result?.prediction;
  const baselineMonths = mode === 'student' ? (selected?.lama_studi_bulan ?? (isStudent ? d.s?.prediction?.lama_studi_perkiraan_bulan : null)) : null;
  const simDelta = (p?.lama_studi_perkiraan_bulan != null && baselineMonths != null)
    ? Math.round(p.lama_studi_perkiraan_bulan - baselineMonths)
    : null;
  if (isStudent && !selected) return <Card title="Simulasi Prediksi Mandiri"><p className="muted">Simulasi tersedia untuk mahasiswa aktif.</p></Card>;
  return (
    <Card title="Simulasi Prediksi Mandiri" sub="Skenario target akhir semester 4 · tidak mengubah data akademik">
      <form className="form-stack v76-pred-form" onSubmit={run} onChange={clear}>
        <input type="hidden" name="csrf" value={d.csrf} />
        <input type="hidden" name="mode" value={mode} />
        <fieldset disabled={busy} className="v76-manual-fields">
          {!isStudent && (
            <div className="v76-mode" role="group" aria-label="Metode simulasi">
              <button type="button" className={'btn ' + (mode === 'cohort' ? 'primary' : 'soft')} aria-pressed={mode === 'cohort'} disabled={busy} onClick={() => { setMode('cohort'); clear(); }}>Berdasarkan angkatan</button>
              <button type="button" className={'btn ' + (mode === 'student' ? 'primary' : 'soft')} aria-pressed={mode === 'student'} disabled={busy} onClick={() => { setMode('student'); clear(); }}>Berdasarkan mahasiswa</button>
            </div>
          )}
          {isStudent && <><input type="hidden" name="nim" value={nim} /><p><b>{selected.Nama_Mahasiswa}</b> · {selected.NIM}</p></>}
          {!isStudent && mode === 'student' && (
            <div className="v75-form-grid">
              <label>Cari nama / NIM<input type="search" name="manual_student_q" value={query} onChange={e => setQuery(e.target.value)} placeholder="Ketik nama atau NIM" /></label>
              <label>
                Mahasiswa
                <select name="nim" required value={nim} onChange={e => setNim(e.target.value)}>
                  <option value="">Pilih mahasiswa</option>
                  {selected && !options.includes(selected) && <option value={selected.NIM}>{selected.Nama_Mahasiswa} · {selected.NIM}</option>}
                  {options.map(x => <option key={x.NIM} value={x.NIM}>{x.Nama_Mahasiswa} · {x.NIM}</option>)}
                </select>
              </label>
            </div>
          )}
          <div className="v75-form-grid" key={mode + '-' + (selected?.NIM || '')}>
            <label>
              Angkatan
              {mode === 'student' ? (
                <><input name="manual_angkatan_preview" readOnly value={selected?.Angkatan || ''} /><input type="hidden" name="angkatan" value={selected?.Angkatan || ''} /></>
              ) : (
                <Select name="angkatan" options={d.years || [2022, 2023, 2024, 2025, 2026]} value={s?.Angkatan || 2024} />
              )}
            </label>
            {[
              ['ipk_sem4', 'IPK semester 4', 0, 4, .01, source?.ipk_sem4],
              ['sks_kumulatif_sem4', 'SKS semester 4', 0, 91, 1, source?.sks],
              ['jml_mk_mengulang', 'Mata kuliah mengulang', 0, 33, 1, source?.Jml_MK_Mengulang],
              ['n_cuti', 'Semester cuti', 0, 3, 1, source?.n_cuti],
              ['jumlah_prestasi', 'Jumlah prestasi terverifikasi', 0, undefined, 1, source?.jumlah_prestasi],
            ].map(([k, label, min, max, step, value]) => (
              <label key={k}>
                {label}
                <input required type="number" name={k} min={min} max={max} step={step} defaultValue={value ?? (mode === 'cohort' && min === 0 && step === 1 && k !== 'sks_kumulatif_sem4' ? 0 : '')} />
              </label>
            ))}
          </div>
          <small className="muted">Nilai di luar rentang historis alumni ditampilkan sebagai ilustrasi estimasi.</small>
        </fieldset>
        <button className="btn primary" disabled={busy || (mode === 'student' && !selected)}>
          <Icon name="cap" />{busy ? 'Menghitung…' : 'Hitung estimasi'}
        </button>
      </form>
      <div aria-live="polite">
        {error && <div className="error">{error}</div>}
        {p && (
          <div className="v75-manual-result">
            {result.extrapolated ? <span className="pill pending">Di luar rentang historis</span> : <Pill s={result.status} />} {result.student?.name && <b>{result.student.name}</b>}
            {p.lama_studi_perkiraan_bulan != null ? (
              <>
                <div className="v75-estimate">
                  <small>{result.extrapolated ? 'Ilustrasi perkiraan lulus' : 'Perkiraan lulus'}</small>
                  <strong>{monthName(p.perkiraan_bulan_lulus)}</strong>
                </div>
                <div className="v75-risk-grid">
                  <div><small>Lama studi</small><b>{p.lama_studi_perkiraan_teks}</b></div>
                  {p.rentang_teks && <div><small>Rentang estimasi</small><b>{p.rentang_teks}</b></div>}
                  {simDelta != null && (
                    <div>
                      <small>Perbandingan estimasi saat ini ({fmt(baselineMonths, 0)} bln)</small>
                      <b className={simDelta < 0 ? 'green-text' : simDelta > 0 ? 'red-text' : ''}>
                        {simDelta < 0 ? `Lebih cepat ${Math.abs(simDelta)} bulan` : simDelta > 0 ? `Lebih lambat ${simDelta} bulan` : 'Sama dengan estimasi saat ini'}
                      </b>
                    </div>
                  )}
                </div>
                {!result.extrapolated && <Factors items={result.factors} reason={p.melewati_ambang ? 'Estimasi melebihi 48 bulan.' : null} />}
                {p.peringatan_domain && <small className="red-text">{p.peringatan_domain}</small>}
              </>
            ) : (
              <p>{p.alasan || 'Skenario di luar cakupan estimasi.'}</p>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

export function Semester({ s }) {
  return (
    <Card title="Riwayat Semester">
      <Table
        head={['Semester', 'Status', 'IPS', 'Perubahan IPS', 'IPK', 'SKS kumulatif']}
        rows={[1, 2, 3, 4].map(i => {
          const ips = s['IPS_Semester_' + i];
          const prev = i > 1 ? s['IPS_Semester_' + (i - 1)] : null;
          const diff = (ips != null && prev != null) ? Math.round((ips - prev) * 100) / 100 : null;
          const st = s['Status_Semester_' + i];
          return [
            'Semester ' + i,
            st ? <span className={'pill ' + (String(st).toLowerCase() === 'cuti' ? 'pending' : 'success')}>{st}</span> : '—',
            fmt(ips),
            diff == null ? '—' : <span className={diff > 0 ? 'green-text' : diff < 0 ? 'red-text' : 'muted'}>{diff > 0 ? '+' + fmt(diff) : diff === 0 ? 'Stabil' : fmt(diff)}</span>,
            fmt(s['IPK_Semester_' + i]),
            fmt(s['SKS_Kumulatif_Semester_' + i], 0),
          ];
        })}
      />
      <small>IPK dan SKS kumulatif resmi terdata mulai semester 4 pada rekap akademik.</small>
    </Card>
  );
}

export function CohortReportTable({ rows = [], title = 'Rekapitulasi per Angkatan', sub = 'Ringkasan status studi, proyeksi kelulusan, dan rata-rata capaian tiap angkatan.' }) {
  return (
    <Card title={title} sub={sub}>
      <Table
        head={['Angkatan', 'Total', 'Aktif / Lulus / DO', 'Sudah Diprediksi', 'Tepat Waktu', 'Berisiko (>48 bln)', 'Rata-rata IPK', 'MK Ulang', 'Rata-rata Studi']}
        rows={rows.map(r => [
          <b>{r.year}</b>,
          r.total,
          `${r.active ?? 0} / ${r.graduated ?? 0} / ${r.dropout ?? 0}`,
          r.predicted,
          r.safe != null ? `${r.safe}${r.safe_pct != null ? ' (' + fmt(r.safe_pct, 1) + '%)' : ''}` : '—',
          r.risk != null ? <span className={r.risk > 0 ? 'red-text' : ''}>{r.risk}{r.risk_pct != null ? ' (' + fmt(r.risk_pct, 1) + '%)' : ''}</span> : '—',
          fmt(r.mean_ipk),
          fmt(r.mean_repeats, 1),
          r.mean_months == null ? '—' : fmt(r.mean_months, 1) + ' bulan',
        ])}
      />
    </Card>
  );
}

export function RiskBreakdownCard({ items = [] }) {
  if (!items.length) return null;
  const max = Math.max(1, ...items.map(x => x.count));
  return (
    <Card title="Faktor Risiko Dominan Program Studi" sub="Agregasi pemicu keterlambatan pada mahasiswa yang diprediksi atau melewati ambang 48 bulan.">
      <div className="v71-bar-list">
        {items.map(it => (
          <div key={it.label} className="v71-bar-btn" style={{ cursor: 'default' }}>
            <div className="v71-bar-head"><span>{it.label}</span><b>{it.count} mahasiswa</b></div>
            <div className="progress" style={{ margin: 0 }}><i style={{ width: Math.round((it.count / max) * 100) + '%' }} /></div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function ManageStudentsPanel({ app, d }) {
  const [mode, setMode] = React.useState('');
  const catalog = d.catalog || [];
  if (!['admin', 'kajur'].includes(d.u?.role)) return null;
  return (
    <Card
      title="Pengelolaan Data Akademik Mahasiswa"
      sub="Tambahkan mahasiswa baru (Maba/pindahan) atau impor pembaruan nilai semester secara massal via CSV."
      action={
        <div className="inline-form">
          <button type="button" className={'btn small ' + (mode === 'create' ? 'primary' : 'soft')} onClick={() => setMode(mode === 'create' ? '' : 'create')}>
            {mode === 'create' ? 'Tutup Form' : '+ Tambah Mahasiswa'}
          </button>
          <button type="button" className={'btn small ' + (mode === 'import' ? 'primary' : 'soft')} onClick={() => setMode(mode === 'import' ? '' : 'import')}>
            {mode === 'import' ? 'Tutup Impor' : 'Impor CSV SIAKAD'}
          </button>
        </div>
      }
    >
      {mode === 'create' && (
        <Form app={app} d={d} action="/mahasiswa/create" cls="form-stack">
          <div className="v75-form-grid">
            <label>NIM<input name="nim" required maxLength={32} placeholder="Contoh: E1E126001" /></label>
            <label>Nama Lengkap<input name="nama_mahasiswa" required maxLength={160} placeholder="Nama lengkap mahasiswa" /></label>
            <label>Angkatan<input name="angkatan" type="number" required min={2015} max={2035} defaultValue={2026} /></label>
            <label>Status Mahasiswa<Select name="status_mahasiswa" options={[['aktif', 'Aktif'], ['lulus', 'Lulus'], ['do', 'DO']]} value="aktif" /></label>
            <label>Dosen PA (opsional)<Select name="advisor" options={catalog} all="Belum ditetapkan" /></label>
            <label>Jenis Kelamin (opsional)<Select name="jenis_kelamin" options={['Laki-laki', 'Perempuan']} all="Pilih" /></label>
            <label>Jalur Masuk (opsional)<input name="jalur_masuk" maxLength={60} placeholder="SNBP / SNBT / Mandiri" /></label>
            <label>Asal Daerah (opsional)<input name="asal_daerah" maxLength={100} placeholder="Kota / Kabupaten" /></label>
            <label>Golongan UKT (opsional)<input name="golongan_ukt" maxLength={40} placeholder="Contoh: UKT 3" /></label>
          </div>
          <details className="v75-details">
            <summary className="btn soft small">Opsional: Isi Capaian Awal Semester 1–4</summary>
            <div className="v75-form-grid" style={{ marginTop: 10 }}>
              {[1, 2, 3, 4].map(i => (
                <React.Fragment key={i}>
                  <label>Status Sem {i}<Select name={'status_sem' + i} options={[['aktif', 'Aktif'], ['cuti', 'Cuti']]} all="Belum ada" /></label>
                  <label>IPS Sem {i}<input name={'ips_sem' + i} type="number" min={0} max={4} step={0.01} placeholder="0.00–4.00" /></label>
                </React.Fragment>
              ))}
              <label>IPK Semester 4<input name="ipk_sem4" type="number" min={0} max={4} step={0.01} placeholder="0.00–4.00" /></label>
              <label>SKS Kumulatif Sem 4<input name="sks_kumulatif_sem4" type="number" min={0} max={91} placeholder="0–91" /></label>
              <label>Jumlah MK Mengulang<input name="jml_mk_mengulang" type="number" min={0} max={33} defaultValue={0} /></label>
            </div>
          </details>
          <button className="btn primary" disabled={app.state.busy}>Simpan Mahasiswa Baru</button>
        </Form>
      )}
      {mode === 'import' && (
        <Form app={app} d={d} action="/mahasiswa/import" cls="form-stack">
          <div className="inline-form">
            <a className="btn soft small" href="/api/mahasiswa/template-csv" download><Icon name="download" /> Unduh Template CSV</a>
          </div>
          <label>
            Pilih File CSV Data Mahasiswa / SIAKAD
            <input type="file" name="file" accept=".csv" required />
          </label>
          <small className="muted">NIM yang sudah ada akan diperbarui nilainya dan dihitung ulang otomatis (Dosen PA eksisting tetap dipertahankan); NIM baru akan ditambahkan.</small>
          <button className="btn primary" disabled={app.state.busy}>Proses Impor CSV</button>
        </Form>
      )}
    </Card>
  );
}

export function EditAcademicPanel({ app, d, s }) {
  const [open, setOpen] = React.useState(false);
  if (!['admin', 'kajur'].includes(d.u?.role) || !s) return null;
  return (
    <Card
      title="Pembaruan Data Akademik & Status"
      sub="Perubahan nilai semester 1–4 atau status mahasiswa otomatis menghitung ulang estimasi kelulusan dan dicatat pada Riwayat Audit."
      action={
        <button type="button" className={'btn small ' + (open ? 'primary' : 'soft')} onClick={() => setOpen(v => !v)}>
          {open ? 'Tutup Form Edit' : 'Edit Data Akademik'}
        </button>
      }
    >
      {open && (
        <div className="form-stack">
          <Form app={app} d={d} action={'/detail/' + s.NIM + '/academic'} cls="form-stack">
            <div className="v75-form-grid">
              <label>Nama Mahasiswa<input name="nama_mahasiswa" required maxLength={160} defaultValue={s.Nama_Mahasiswa || ''} /></label>
              <label>Angkatan<input name="angkatan" type="number" required min={2015} max={2035} defaultValue={s.Angkatan || 2024} /></label>
              <label>Status Mahasiswa<Select name="status_mahasiswa" options={[['aktif', 'Aktif'], ['lulus', 'Lulus'], ['do', 'DO']]} value={s.status_mahasiswa || 'aktif'} /></label>
              <label>Jenis Kelamin<Select name="jenis_kelamin" options={['Laki-laki', 'Perempuan']} all="Kosongkan" value={s.Jenis_Kelamin || ''} /></label>
              <label>Jalur Masuk<input name="jalur_masuk" maxLength={60} defaultValue={s.Jalur_Masuk || ''} /></label>
              <label>Asal Daerah<input name="asal_daerah" maxLength={100} defaultValue={s.Asal_Daerah || ''} /></label>
              <label>Golongan UKT<input name="golongan_ukt" maxLength={40} defaultValue={s.Golongan_UKT || ''} /></label>
            </div>
            <div className="v75-form-grid">
              {[1, 2, 3, 4].map(i => (
                <React.Fragment key={i}>
                  <label>Status Sem {i}<Select name={'status_sem' + i} options={[['aktif', 'Aktif'], ['cuti', 'Cuti']]} all="Belum terdata" value={String(s['Status_Semester_' + i] || '').toLowerCase()} /></label>
                  <label>IPS Sem {i}<input name={'ips_sem' + i} type="number" min={0} max={4} step={0.01} defaultValue={s['IPS_Semester_' + i] ?? ''} /></label>
                </React.Fragment>
              ))}
              <label>IPK Semester 4<input name="ipk_sem4" type="number" min={0} max={4} step={0.01} defaultValue={s.ipk_sem4 ?? ''} /></label>
              <label>SKS Kumulatif Sem 4<input name="sks_kumulatif_sem4" type="number" min={0} max={91} defaultValue={s.sks ?? ''} /></label>
              <label>Jumlah MK Mengulang<input name="jml_mk_mengulang" type="number" min={0} max={33} defaultValue={s.Jml_MK_Mengulang ?? ''} /></label>
            </div>
            <label>Alasan Perubahan (wajib untuk Riwayat Audit)<input name="reason" required maxLength={500} placeholder="Contoh: Sinkronisasi nilai KHS Semester 4 dari SIAKAD" /></label>
            <button className="btn primary" disabled={app.state.busy}>Simpan &amp; Hitung Ulang Estimasi</button>
          </Form>
          {d.u.role === 'kajur' && (
            <details className="v75-details" style={{ marginTop: 8 }}>
              <summary className="btn soft small">Hapus Data Salah Input (Khusus Kajur · Belum Ada Aktivitas)</summary>
              <Form app={app} d={d} action={'/detail/' + s.NIM + '/delete'} confirm={'Hapus data ' + s.NIM + ' secara permanen? Hanya diizinkan bila mahasiswa belum punya akun atau riwayat aktivitas.'} cls="form-stack" style={{ marginTop: 10 }}>
                <label>Ketik ulang NIM ({s.NIM})<input name="confirm_nim" required placeholder={s.NIM} /></label>
                <label>Alasan Penghapusan<input name="reason" required maxLength={500} placeholder="Salah input data mahasiswa baru" /></label>
                <button className="btn soft small">Hapus Permanen</button>
              </Form>
            </details>
          )}
        </div>
      )}
    </Card>
  );
}

export function Notes({ d }) {
  return (
    <Card title="Riwayat Bimbingan">
      {(d.history || []).length ? d.history.map(n => (
        <article className="v6-note" key={n.id}>
          <b>{n.name || n.nim}</b>
          <small>{n.created?.slice(0, 10)} · {n.scheduled ? 'Konsultasi ' + n.scheduled : 'Catatan'} · {n.shared ? 'Dibagikan' : 'Internal'}</small>
          <p>{n.body}</p>
        </article>
      )) : <p className="muted">Belum ada catatan bimbingan.</p>}
    </Card>
  );
}

export function NoteForm({ app, d, s }) {
  return (
    <Card title="Tambah pendampingan">
      <Form app={app} d={d} action={'/note/' + s.NIM} cls="form-stack">
        <label>Jadwal konsultasi<input type="date" name="scheduled" /></label>
        <label>Catatan<textarea name="body" required maxLength="3000" rows="4" /></label>
        <label className="check-label"><input name="shared" type="checkbox" value="yes" /> Bagikan ke mahasiswa</label>
        <button className="btn primary">Simpan catatan</button>
      </Form>
    </Card>
  );
}

export function TopicCards({ d }) {
  const names = { 1: 'Tugas Akhir', 2: 'Akademik & Kelulusan', 3: 'Minat & Prestasi', 4: 'Riset & Kemiripan', 5: 'Evaluasi Dosen (EDOM)' };
  return (
    <Card title="Layanan Akademik">
      <div className="v71-topic-grid">
        {(d.topic_cards || []).map(c => (
          <a key={c.topic} href={c.url} className="v71-topic-pill">
            <small>{names[c.topic] || 'Layanan'}</small>
            <b>{c.title}</b>
            {c.metric && <b className="portal-topic-metric">{c.metric}</b>}
            <span>{c.count ? c.count + ' perlu tindak lanjut' : 'Tidak ada peringatan aktif'}</span>
          </a>
        ))}
      </div>
    </Card>
  );
}

export function Alerts({ app, d }) {
  const isFull = ['peringatan', 'notifikasi'].includes(d.page);
  const scope = d.query?.scope || '';
  const onlyUnread = d.query?.unread === '1';
  const rawList = d.alert_rows || d.alerts || [];
  const list = isFull ? rawList : rawList.filter(a => a.urgent !== false);
  const topicNames = { 1: 'Tugas Akhir', 2: 'Akademik', 3: 'Minat & Prestasi', 4: 'Kemiripan Judul', 5: 'EDOM' };
  return (
    <Card
      title={isFull ? 'Pusat Peringatan &amp; Tindak Lanjut' : 'Peringatan Butuh Tindakan'}
      action={
        <div className="inline-form">
          {isFull && d.unread > 0 && (
            <Form app={app} d={d} action="/read-notifications">
              <input type="hidden" name="next" value={'/' + d.page} />
              <button className="btn soft small">Tandai semua dibaca</button>
            </Form>
          )}
          {d.page === 'dashboard' && <a className="btn soft small" href="/peringatan?scope=action">Lihat semua</a>}
        </div>
      }
    >
      {isFull && (
        <div className="v6-tabs v8-subtabs" style={{ marginBottom: 12 }}>
          <a className={'btn ' + (!scope && !onlyUnread ? 'primary' : 'soft')} href={url('/' + d.page, { ...d.query, scope: '', unread: '', p: 1 })}>Semua ({(d.urgent_total ?? 0) + (d.info_total ?? 0)})</a>
          <a className={'btn ' + (scope === 'action' && !onlyUnread ? 'primary' : 'soft')} href={url('/' + d.page, { ...d.query, scope: 'action', unread: '', p: 1 })}>Perlu Tindakan ({d.urgent_total ?? 0})</a>
          <a className={'btn ' + (onlyUnread ? 'primary' : 'soft')} href={url('/' + d.page, { ...d.query, scope: 'action', unread: onlyUnread ? '' : '1', p: 1 })}>Belum Dibaca ({d.unread ?? 0})</a>
          <a className={'btn ' + (scope === 'info' ? 'primary' : 'soft')} href={url('/' + d.page, { ...d.query, scope: 'info', unread: '', p: 1 })}>Kelengkapan Data / Info ({d.info_total ?? 0})</a>
        </div>
      )}
      {isFull && (
        <Form app={app} d={d} method="get" action={'/' + d.page} cls="v8-filter-toolbar">
          <input type="hidden" name="scope" value={scope} />
          <input type="hidden" name="unread" value={onlyUnread ? '1' : ''} />
          <div className="v71-filters" style={{ margin: 0 }}>
            <label className="v71-search-field"><span>Cari nama / NIM</span><div className="v71-search-input"><Icon name="search" /><input name="q" defaultValue={d.query?.q || ''} placeholder="Cari nama atau NIM..." /></div></label>
            <label className="v71-filter-field"><span>Layanan</span><Select name="topic" options={[[1, 'Tugas Akhir'], [2, 'Akademik & Bimbingan'], [3, 'Minat & Prestasi'], [4, 'Kemiripan Judul'], [5, 'Evaluasi Dosen (EDOM)']]} value={d.query?.topic} all="Semua layanan" autoSubmit /></label>
            <label className="v71-filter-field"><span>Angkatan</span><Select name="cohort" options={d.years || []} value={d.query?.cohort} all="Semua angkatan" autoSubmit /></label>
            <label className="v71-filter-field"><span>Prioritas</span><Select name="priority" options={['Tinggi', 'Sedang', 'Rendah']} value={d.query?.priority} all="Semua prioritas" autoSubmit /></label>
            <label className="v71-filter-field"><span>Jenis peringatan</span><Select name="type" options={d.alert_types || []} value={d.query?.type} all="Semua jenis" autoSubmit /></label>
            <label className="v71-filter-field"><span>Status tindak lanjut</span><Select name="state" options={[...STATES, 'Telah Diajukan', 'Dikonfirmasi', 'Ditolak', 'Dibatalkan']} value={d.query?.state} all="Semua status" autoSubmit /></label>
            <div className="v8-filter-actions"><button className="btn primary">Terapkan</button></div>
          </div>
        </Form>
      )}
      {list.map(a => (
        <article className="alert-row alert-expanded portal-alert" key={a.id}>
          <span className={'stat-icon ' + (a.priority === 'Tinggi' ? 'red' : a.priority === 'Rendah' ? 'green' : 'blue')}><Icon name="alert" /></span>
          <div className="grow">
            <div className="portal-alert-tags">
              <span className="pill neutral">{topicNames[a.topic] || 'Layanan'}</span>
              <span className={'pill ' + (a.priority === 'Tinggi' ? 'danger' : 'pending')}>{a.priority}</span>
              <small>{a.type}</small>
            </div>
            <b>{a.name || a.nim}</b>
            <small>{[a.nim, a.advisor].filter(Boolean).join(' · ')}</small>
            <small>{a.reason}</small>
            <small>{a.status}</small>
          </div>
          {a.trackable && ['admin', 'dosen', 'kajur'].includes(d.u.role) && isFull && (
            <Form app={app} d={d} action={'/alert/' + a.id}>
              <Select name="status" options={STATES} value={a.status} />
              <button className="btn soft small">Simpan</button>
            </Form>
          )}
          <a className="btn primary small" href={a.target || ('/detail/' + a.nim + '#bimbingan')}>Detail</a>
        </article>
      ))}
      {!list.length && <p className="muted">Tidak ada peringatan pada kategori ini.</p>}
      {d.alert_pages > 1 && <Paging d={{ ...d, pg: d.ap, pages: d.alert_pages }} />}
    </Card>
  );
}

export function ActionFocus({ d }) {
  const role = d.u.role;
  const s = d.s;
  const sum = d.action_summary || {};
  if (role === 'mahasiswa') {
    const paOk = Boolean(s?.Dosen_PA);
    const minatOk = Boolean(sum.minat_filled);
    const bimCount = d.reminder?.completed || 0;
    const edomTodo = sum.edom_pending || 0;
    const taStage = sum.ta_stage;
    const steps = [
      { title: 'Penasihat Akademik (PA)', done: paOk, desc: paOk ? s.Dosen_PA : 'Belum ditetapkan', href: '/pa', cta: 'Ajukan PA' },
      { title: 'Minat & Bakat', done: minatOk, desc: minatOk ? 'Sudah diisi' : 'Belum diisi', href: '/minat-saya', cta: 'Isi Minat' },
      { title: 'Bimbingan Semester', done: bimCount >= 4, desc: bimCount + '/4 sesi selesai', href: bimCount >= 4 ? '/konfirmasi' : '/bimbingan', cta: bimCount >= 4 ? 'Cetak PDF' : 'Ajukan Jadwal' },
      { title: 'Evaluasi Dosen (EDOM)', done: edomTodo === 0, desc: edomTodo === 0 ? 'Semua selesai' : edomTodo + ' mata kuliah belum diisi', href: '/edom-isi', cta: 'Isi EDOM' },
      { title: 'Tugas Akhir', done: taStage === 'Wisuda', desc: taStage || (sum.ta_submitted ? 'Judul diajukan' : 'Belum mengajukan'), href: taStage ? '/ta-status' : '/ta-pengajuan', cta: 'Lihat TA' },
    ];
    return (
      <Card title="Checklist Kemajuan Mahasiswa" sub="Pantau langkah penting perkuliahan Anda dalam satu tempat.">
        <div className="v8-checklist">
          {steps.map((it, i) => (
            <a key={i} href={it.href} className={'v8-check-item ' + (it.done ? 'done' : 'todo')}>
              <span className="v8-check-mark">{it.done ? '✓' : i + 1}</span>
              <div><b>{it.title}</b><small>{it.desc}</small></div>
              <span className="btn soft small">{it.done ? 'Lihat' : it.cta}</span>
            </a>
          ))}
        </div>
      </Card>
    );
  }
  const pendingApps = (d.appointments || []).filter(a => a.state === 'Menunggu PA').length;
  const pendingCf = (d.confirm || []).filter(c => c.state === 'Menunggu Kajur').length;
  const cards = [];
  if (role === 'dosen' || role === 'kajur') cards.push(['Pengajuan PA Menunggu', d.pa_pending || 0, '/pa', 'Tinjau PA']);
  if (role === 'dosen' || role === 'kajur') cards.push(['Jadwal Bimbingan Menunggu', pendingApps, '/bimbingan', 'Konfirmasi']);
  if (role === 'kajur') cards.push(['Kartu 4 Sesi Menunggu Kajur', pendingCf, '/konfirmasi', 'Sahkan PDF']);
  if (role === 'admin' || role === 'kajur') cards.push(['Bukti Prestasi Menunggu', sum.prestasi_t3_pending || 0, '/prestasi-detail', 'Verifikasi']);
  else cards.push(['Prestasi PA Menunggu', sum.prestasi_t2_pending || 0, '/prestasi', 'Lihat Prestasi']);
  if (role === 'admin' || role === 'kajur') cards.push(['Pengajuan Judul TA', sum.ta_pending || 0, '/ta-rekomendasi', 'Tinjau Judul']);
  if (role === 'admin') cards.push(['Periode EDOM Aktif', sum.edom_open || 0, '/edom-kelola', 'Kelola EDOM']);
  return (
    <Card title="Yang Perlu Tindakan Hari Ini" sub="Ringkasan antrean tugas yang menunggu keputusan atau verifikasi Anda.">
      <div className="v8-action-grid">
        {cards.map(([lbl, cnt, href, cta]) => (
          <a key={lbl} href={href} className={'v8-action-tile ' + (cnt > 0 ? 'has-work' : '')}>
            <small>{lbl}</small>
            <strong>{cnt}</strong>
            <span className="btn soft small">{cta} →</span>
          </a>
        ))}
      </div>
    </Card>
  );
}

export function QuickStart({ app, d }) {
  const role = d.u.role;
  if (role === 'mahasiswa') return null;
  const links = role === 'kajur'
    ? [['pa', 'users', 'Kelola PA'], ['konfirmasi', 'file', 'Konfirmasi bimbingan'], ['audit', 'file', 'Pantau perubahan']]
    : role === 'admin'
      ? [['ta-rekomendasi', 'users', 'Seleksi judul TA'], ['ta-jadwal', 'file', 'Jadwal ujian'], ['prestasi-detail', 'cap', 'Verifikasi prestasi'], ['edom-kelola', 'settings', 'Kelola EDOM']]
      : [['mahasiswa', 'users', 'Mahasiswa bimbingan'], ['peringatan', 'bell', 'Lihat prioritas'], ['bimbingan', 'message', 'Catat bimbingan']];
  return (
    <section className="card v71-quickstart">
      <div className="v71-quick-heading">
        <div><h3>Mulai dari sini</h3><p>Pilih salah satu fitur yang ingin Anda gunakan.</p></div>
        <button className="text-button" onClick={() => app.dismissGuide(role)}>Sembunyikan</button>
      </div>
      <div className="v71-quick-links">
        {links.map(([path, icon, label]) => (
          <a key={path} href={'/' + path}><Icon name={icon} /><span>{label}</span><Icon name="arrow" /></a>
        ))}
      </div>
      <a className="v71-guide-link" href="/panduan">Lihat panduan penggunaan</a>
    </section>
  );
}

export function WorkflowLinks({ d }) {
  const pending = (d.appointments || []).filter(a => a.state === 'Menunggu PA').length;
  const cf = (d.confirm || []).filter(a => a.state === 'Menunggu Kajur').length;
  return (
    <Card title="Tindak Lanjut Akademik">
      <div className="v71-quick-links">
        {(d.u.role !== 'mahasiswa' || (d.s?.status_mahasiswa === 'aktif' && !d.s?.Dosen_PA)) && (
          <a href="/pa"><Icon name="users" /><span>Pengajuan PA {d.pa_pending != null ? '· ' + d.pa_pending + ' menunggu' : ''}</span><Icon name="arrow" /></a>
        )}
        <a href="/bimbingan"><Icon name="message" /><span>Bimbingan · {pending} menunggu</span><Icon name="arrow" /></a>
        <a href="/konfirmasi"><Icon name="file" /><span>Konfirmasi Kajur · {cf} menunggu</span><Icon name="arrow" /></a>
      </div>
    </Card>
  );
}
