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
      head={['Mahasiswa / NIM', 'Angkatan', 'Dosen PA', ...(monitor ? ['IPS semester', 'Perubahan IPS'] : []), 'IPK', 'SKS', 'Status kelulusan', 'Aksi']}
      rows={rows.map(s => [
        <div className="person"><span className="avatar">{s.Nama_Mahasiswa[0]}</span><div><b>{s.Nama_Mahasiswa}</b><small>{s.NIM}</small></div></div>,
        s.Angkatan,
        s.Dosen_PA || 'Belum ditetapkan',
        ...(monitor ? [fmt(s.selected_ips), fmt(s.delta)] : []),
        fmt(monitor ? s.selected_ipk : s.ipk),
        fmt(monitor ? s.selected_sks : s.sks, 0),
        <>
          <Pill s={s.status_label || s.pred} />
          {s.status_mahasiswa === 'aktif' && s.prediction?.lama_studi_perkiraan_bulan != null && <small>Estimasi studi</small>}
          {s.prediction?.lama_studi_perkiraan_bulan != null && <small>{fmt(s.prediction.lama_studi_perkiraan_bulan, 1)} bulan</small>}
          {s.delay_reason && <small>{s.delay_reason}</small>}
        </>,
        <a className="btn soft small" href={'/detail/' + s.NIM}>Lihat profil <Icon name="arrow" /></a>,
      ])}
    />
  );
}

export function Filters({ app, d, monitor = false }) {
  const q = d.query || {};
  return (
    <Form app={app} d={d} action={'/' + d.page} method="get" cls="filterbar v71-filters">
      <label className="v71-search-field">
        <span>Pencarian mahasiswa</span>
        <div className="v71-search-input">
          <Icon name="search" />
          <input name="q" defaultValue={q.q || ''} placeholder="Nama atau NIM" aria-label="Cari nama atau NIM" />
        </div>
      </label>
      <Select name="year" options={d.years || []} value={q.year} all="Semua angkatan" autoSubmit />
      {d.advisors && <Select name="advisor" options={d.advisors} value={q.advisor} all="Semua dosen PA" autoSubmit />}
      {monitor ? (
        <>
          <Select name="sem" options={[1, 2, 3, 4].map(i => [i, 'Semester ' + i])} value={d.sem} autoSubmit />
          <Select name="condition" options={[['up', 'IPS meningkat'], ['down', 'IPS menurun'], ['stable', 'IPS stabil'], ['missing', 'Belum tersedia']]} value={q.condition} all="Semua kondisi" autoSubmit />
        </>
      ) : (
        <Select name="status" options={['Tepat Waktu', 'Telat Lulus', 'Belum Diprediksi', 'Lulus', 'DO']} value={q.status} all="Semua prediksi" autoSubmit />
      )}
      <Select name="sort" options={[['low', 'IPK terendah'], ['high', 'IPK tertinggi']]} value={q.sort} all="Urutan awal" autoSubmit />
      <button className="btn primary">Terapkan filter</button>
      <a className="btn soft" href={'/' + d.page}>Reset filter</a>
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
      action={<div className="inline-form"><a className="btn soft small" href="/ta-beban">Beban Bimbingan TA →</a><a className="btn soft small" href="/dosen-penguji">Profil Riset &amp; Penguji →</a></div>}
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
  return (
    <Card cls="v76-risk-card" title="Estimasi Kelulusan" sub="Ambang tepat waktu: 48 bulan">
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
              <label>Cari nama / NIM<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Ketik nama atau NIM" /></label>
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
                <><input readOnly value={selected?.Angkatan || ''} /><input type="hidden" name="angkatan" value={selected?.Angkatan || ''} /></>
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
        head={['Semester', 'Status', 'IPS', 'IPK', 'SKS kumulatif']}
        rows={[1, 2, 3, 4].map(i => [i, val(s['Status_Semester_' + i]), fmt(s['IPS_Semester_' + i]), fmt(s['IPK_Semester_' + i]), fmt(s['SKS_Kumulatif_Semester_' + i], 0)])}
      />
      <small>IPK dan SKS kumulatif terdata mulai semester 4 pada rekap akademik.</small>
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
        <Form app={app} d={d} method="get" action={'/' + d.page} cls="filterbar portal-alert-filters">
          <input type="hidden" name="scope" value={scope} />
          <input type="hidden" name="unread" value={onlyUnread ? '1' : ''} />
          <input name="q" defaultValue={d.query?.q || ''} placeholder="Cari nama / NIM" />
          <Select name="topic" options={[[1, 'Tugas Akhir'], [2, 'Akademik & Bimbingan'], [3, 'Minat & Prestasi'], [4, 'Kemiripan Judul'], [5, 'Evaluasi Dosen (EDOM)']]} value={d.query?.topic} all="Semua layanan" autoSubmit />
          <Select name="cohort" options={d.years || []} value={d.query?.cohort} all="Semua angkatan" autoSubmit />
          <Select name="priority" options={['Tinggi', 'Sedang', 'Rendah']} value={d.query?.priority} all="Semua prioritas" autoSubmit />
          <Select name="type" options={d.alert_types || []} value={d.query?.type} all="Semua jenis" autoSubmit />
          <Select name="state" options={[...STATES, 'Telah Diajukan', 'Dikonfirmasi', 'Ditolak', 'Dibatalkan']} value={d.query?.state} all="Semua status" autoSubmit />
          <button className="btn primary">Terapkan</button>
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
