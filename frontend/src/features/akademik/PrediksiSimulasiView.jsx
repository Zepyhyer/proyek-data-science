import React from 'react';
import { STATES, fmt, monthName, pct, url, val } from '../../lib/formatters.js';
import { Card, Form, Icon, Info, MotionNumber, Paging, Pill, Select, Stat, Table } from '../../components/CommonUI.jsx';

export function Predict({ app, d, nim, year, label = 'Perbarui estimasi' }) {
  if (d.u?.role==='admin') return null;
  if (!d.model_ready) return <small>Menunggu model kelulusan</small>;
  return (
    <Form app={app} d={d} action="/predict"  confirm="Perbarui estimasi masa studi dalam cakupan akun berdasarkan capaian semester 4 dan ambang tepat waktu 48 bulan?">
      {nim && <input type="hidden" name="nim" value={nim} />}
      {year && <input type="hidden" name="year" value={year} />}
      <button disabled={app.state.busy} className="btn primary">
        {app.state.pendingAction === '/predict' ? <span className="v61-spinner" aria-hidden="true" /> : <Icon name="cap" />}
        {app.state.pendingAction === '/predict' ? 'Menghitung estimasi…' : label}
      </button>
    </Form>
  );
}


export function Factors({ items = [], reason }) {
  return reason ? (
    <div className="v75-reason">
      <b>{reason}</b>
      {items.length > 0 && (
        <>
          <small>Indikator akademik yang menambah estimasi durasi dibanding rata-rata model:</small>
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
                  ['IPS Semester 1', fmt(s.IPS_Semester_1)],
                  ['IPS Semester 2', fmt(s.IPS_Semester_2)],
                  ['IPS Semester 3', fmt(s.IPS_Semester_3)],
                  ['IPS Semester 4', fmt(s.IPS_Semester_4)],
                  ['IPK Semester 4', fmt(s.ipk_sem4)],
                  ['SKS Kumulatif Sem 4', fmt(s.sks, 0)],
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
              ['ips_sem1', 'IPS Semester 1', 0, 4, .01, source?.IPS_Semester_1, false],
              ['ips_sem2', 'IPS Semester 2', 0, 4, .01, source?.IPS_Semester_2, false],
              ['ips_sem3', 'IPS Semester 3', 0, 4, .01, source?.IPS_Semester_3, false],
              ['ips_sem4', 'IPS Semester 4', 0, 4, .01, source?.IPS_Semester_4, false],
              ['ipk_sem4', 'IPK Semester 4', 0, 4, .01, source?.ipk_sem4, true],
              ['sks_kumulatif_sem4', 'SKS Kumulatif Sem 4', 0, 110, 1, source?.sks, true],
            ].map(([k, label, min, max, step, value, req]) => (
              <label key={k}>
                {label}
                <input required={req} type="number" name={k} min={min} max={max} step={step} defaultValue={value ?? ''} placeholder={req ? 'Wajib' : 'Opsional'} />
              </label>
            ))}
          </div>
          <small className="muted">Struktur variabel terbaru berbasis capaian semester 1–4 (tanpa cuti, MK mengulang, dan prestasi). Model sementara aktif &amp; siap diintegrasikan dengan model terbaru.</small>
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

