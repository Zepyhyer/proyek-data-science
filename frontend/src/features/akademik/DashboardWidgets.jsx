import React from 'react';
import { STATES, fmt, monthName, pct, url, val } from '../../lib/formatters.js';
import { Card, Form, Icon, Info, MotionNumber, Paging, Pill, Select, Stat, Table } from '../../components/CommonUI.jsx';

import { Predict } from './PrediksiSimulasiView.jsx';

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
