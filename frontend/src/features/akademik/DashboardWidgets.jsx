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
      <Stat
        name={d.u.role === 'dosen' ? 'Mahasiswa bimbingan' : 'Total mahasiswa'}
        v={s.total}
        icon="users"
        href="/mahasiswa"
      />
      <Stat
        name="Prioritas PA"
        v={s.risk}
        icon="alert"
        color="red"
        sub="Perlu pendampingan"
        href={url('/mahasiswa', { status: 'Telat Lulus' })}
      />
      <Stat
        name="Tepat waktu"
        v={s.safe}
        icon="check"
        color="green"
        href={url('/mahasiswa', { status: 'Tepat Waktu' })}
      />
      <Stat
        name="Belum diprediksi"
        v={s.pending}
        icon="clock"
        color="gold"
        href={url('/mahasiswa', { status: 'Belum Diprediksi' })}
      />
    </div>
  );
}

const STAT_WAVE = (
  <svg className="v7-stat-wave" viewBox="0 0 160 50" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 50Q60 46 95 23T160 4V50Z" fill="currentColor" opacity=".10" />
    <path d="M40 50Q105 41 128 24T160 17V50Z" fill="currentColor" opacity=".12" />
  </svg>
);

export function Overview({ app, d }) {
  const o = d.overall;
  const rate = o.mean_months;
  const coverage = o.coverage == null ? 0 : Math.max(0, Math.min(1, o.coverage)) * 100;
  const metrics = [
    {
      key: 'rate',
      color: 'blue',
      icon: 'clock',
      title: 'Rata-rata lama studi',
      infoLabel: 'Cara membaca estimasi',
      infoText: 'Rata-rata durasi mahasiswa yang memenuhi syarat estimasi. Ambang tepat waktu 48 bulan (8 semester).',
      value: <><MotionNumber value={fmt(rate, 1)} /><span className="v71-denominator"> bln</span></>,
      sub: <small>Ambang tepat waktu 48 bulan</small>,
    },
    {
      key: 'risk',
      color: 'red',
      icon: 'users',
      title: 'Perlu pendampingan PA',
      infoLabel: 'Arti prioritas',
      infoText: 'Estimasi melewati 48 bulan atau masa studi berjalan melampaui tenggat memerlukan pendampingan.',
      value: <MotionNumber value={o.risk} />,
      sub: <small>Estimasi melewati 48 bulan</small>,
    },
    {
      key: 'coverage',
      color: 'blue',
      icon: 'database',
      title: 'Cakupan estimasi',
      infoLabel: 'Arti cakupan',
      infoText: 'Jumlah mahasiswa yang telah dihitung estimasinya dibandingkan seluruh mahasiswa.',
      value: <><MotionNumber value={o.predicted} /><span className="v71-denominator"> / {o.total}</span></>,
      sub: (
        <div className="v71-coverage">
          <div className="v7-coverage-track" role="progressbar" aria-label="Cakupan prediksi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={coverage}>
            <i style={{ width: coverage + '%' }} />
          </div>
          <small>{pct(o.coverage)}</small>
        </div>
      ),
    },
    {
      key: 'eligible',
      color: 'green',
      icon: 'target',
      title: 'Data lengkap',
      infoLabel: 'Syarat estimasi',
      infoText: 'Mahasiswa aktif dengan data akademik semester 1–4 (IPS, IPK, dan SKS kumulatif) yang lengkap.',
      value: <MotionNumber value={o.eligible} />,
      sub: <small>Memenuhi syarat estimasi</small>,
    },
  ];
  return (
    <Card cls="v7-overview v71-overview v76-compact" title={<><Icon name="cap" /> Estimasi Kelulusan Program Studi</>} action={<Predict app={app} d={d} label="Perbarui estimasi semua" />}>
      <div className="v71-overview-grid v71-overview-unified">
        {metrics.map(m => (
          <div key={m.key} className={'stat card v6-card v7-stat v7-stat-' + m.color + ' v71-stat-card'}>
            <span className="v71-stat-wave-clip" aria-hidden="true">{STAT_WAVE}</span>
            <span className={'stat-icon ' + m.color}><Icon name={m.icon} /></span>
            <div className="v7-stat-copy">
              <div className="v71-stat-head">
                <b>{m.title}</b>
                <Info label={m.infoLabel}>{m.infoText}</Info>
              </div>
              <strong className={m.color + '-text'}>{m.value}</strong>
              {m.sub}
            </div>
          </div>
        ))}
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
          <a className="btn soft small" href={url('/mahasiswa', { advisor: r.name, sort: 'risk' })}>Lihat mahasiswa</a>,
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
          <a href={url('/mahasiswa', { advisor: r.name, sort: 'risk' })}><b>{r.name}</b></a>,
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
  const isStaff = ['admin', 'kajur'].includes(role);
  const cards = [];
  if (role === 'dosen' || isStaff) cards.push({ lbl: 'Pengajuan PA Menunggu', cnt: d.pa_pending || 0, href: '/pa', cta: 'Tinjau PA', icon: 'users', activeColor: 'gold' });
  if (role === 'dosen' || isStaff) cards.push({ lbl: 'Jadwal Bimbingan Menunggu', cnt: pendingApps, href: '/bimbingan', cta: 'Konfirmasi', icon: 'message', activeColor: 'gold' });
  if (isStaff) cards.push({ lbl: 'Kartu 4 Sesi Menunggu', cnt: pendingCf, href: '/konfirmasi', cta: 'Sahkan PDF', icon: 'file', activeColor: 'gold' });
  if (isStaff) cards.push({ lbl: 'Bukti Prestasi Menunggu', cnt: sum.prestasi_t3_pending || 0, href: '/prestasi-detail', cta: 'Verifikasi', icon: 'cap', activeColor: 'gold' });
  else cards.push({ lbl: 'Prestasi PA Menunggu', cnt: sum.prestasi_t2_pending || 0, href: '/prestasi', cta: 'Lihat Prestasi', icon: 'cap', activeColor: 'gold' });
  if (isStaff) cards.push({ lbl: 'Pengajuan Judul TA', cnt: sum.ta_pending || 0, href: '/ta-rekomendasi', cta: 'Tinjau Judul', icon: 'book', activeColor: 'gold' });
  if (isStaff) cards.push({ lbl: 'Periode EDOM Aktif', cnt: sum.edom_open || 0, href: '/edom-kelola', cta: 'Kelola EDOM', icon: 'chart', activeColor: 'green' });
  return (
    <Card title="Yang Perlu Tindakan Hari Ini" sub="Ringkasan antrean tugas yang menunggu keputusan atau verifikasi Anda.">
      <div className="v8-action-grid">
        {cards.map(({ lbl, cnt, href, cta, icon, activeColor }) => {
          const color = cnt > 0 ? activeColor : 'blue';
          return (
            <a key={lbl} href={href} className={'stat card v6-card v7-stat v7-stat-' + color + ' v8-action-stat'}>
              <span className={'stat-icon ' + color}><Icon name={icon} /></span>
              <div className="v7-stat-copy">
                <b>{lbl}</b>
                <strong className={color + '-text'}><MotionNumber value={cnt} /></strong>
                <small className="v8-action-cta">{cta} →</small>
              </div>
              {STAT_WAVE}
            </a>
          );
        })}
      </div>
    </Card>
  );
}

export function QuickStart({ app, d }) {
  const role = d.u.role;
  if (role === 'mahasiswa') return null;
  const links = ['admin', 'kajur'].includes(role)
    ? [['ta-rekomendasi', 'users', 'Seleksi judul TA'], ['ta-jadwal', 'file', 'Jadwal ujian'], ['pa', 'users', 'Kelola PA'], ['konfirmasi', 'file', 'Konfirmasi bimbingan'], ['prestasi-detail', 'cap', 'Verifikasi prestasi'], ['edom-kelola', 'settings', 'Kelola EDOM']]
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
