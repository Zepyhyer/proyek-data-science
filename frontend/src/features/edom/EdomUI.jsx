import React from 'react';
import { StyledSelect } from '../../components/StyledSelect.jsx';

export { StyledSelect };

export const TOPIC_COLORS = ['#2563eb', '#0c947c', '#7c3aed', '#d97706', '#dc2626', '#0891b2'];

export const fNum = (v, d = 2) =>
  v == null || !Number.isFinite(Number(v))
    ? '—'
    : Number(v).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });

export const fPct = (v, d = 1) =>
  v == null || !Number.isFinite(Number(v))
    ? '—'
    : fNum(v, d) + '%';

export const exportUrl = (key, sem) => `/edom/export/${key}?semester=${encodeURIComponent(sem || '2025.2')}`;

export const T5_TABS = [
  ['ringkasan', 'Ringkasan', 'dashboard'],
  ['dosen', 'Evaluasi Dosen', 'users'],
  ['perkuliahan', 'Perkuliahan & Ujian', 'clock'],
  ['matakuliah', 'Mata Kuliah & Kelas', 'book'],
  ['aspek', 'Aspek Q1–Q15', 'bars'],
  ['topik', 'Tema Komentar', 'message'],
  ['keluhan', 'Saran & Keluhan', 'alert'],
  ['laporan', 'Ringkasan Mutu', 'file'],
];

export const validT5Tab = (t) => (T5_TABS.some(([id]) => id === t) ? t : 'ringkasan');

export function T5Icon({ name }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <use href={'/static/icons-v6.svg#' + name} />
    </svg>
  );
}

export function T5Card({ title, sub, action, children, cls = '' }) {
  return (
    <section className={'card v6-card ' + cls}>
      {(title || action) && (
        <div className="card-heading">
          <div>
            <h3>{title}</h3>
            {sub && <p>{sub}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function T5Stat({ name, v, icon = 'chart', color = 'blue', sub }) {
  return (
    <div className={'stat card v6-card v7-stat v7-stat-' + color}>
      <span className={'stat-icon ' + color}>
        <T5Icon name={icon} />
      </span>
      <div className="v7-stat-copy">
        <b>{name}</b>
        <strong className={color + '-text'}>{v}</strong>
        {sub && <small>{sub}</small>}
      </div>
      <svg className="v7-stat-wave" viewBox="0 0 160 50" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 50Q60 46 95 23T160 4V50Z" fill="currentColor" opacity=".10" />
        <path d="M40 50Q105 41 128 24T160 17V50Z" fill="currentColor" opacity=".12" />
      </svg>
    </div>
  );
}

export function StatusBadge({ status }) {
  const isOk = String(status || '').toLowerCase() === 'memadai';
  return <span className={'t5-badge ' + (isOk ? 'ok' : 'warn')}>{status || '—'}</span>;
}

export function PredikatBadge({ predikat }) {
  const p = String(predikat || '').toLowerCase();
  const cls = p.includes('sangat baik')
    ? 'ok'
    : p.includes('baik') && !p.includes('cukup')
      ? 'info'
      : p.includes('kurang')
        ? 'high'
        : 'warn';
  return <span className={'t5-badge ' + cls}>{predikat || '—'}</span>;
}

export function RankBadge({ rank }) {
  const cls = rank === 1 ? 'top1' : rank === 2 ? 'top2' : rank === 3 ? 'top3' : '';
  return <span className={'t5-rank-badge ' + cls}>#{rank}</span>;
}

export function DonutChart({ topik, selected, onSelect }) {
  const total = topik.reduce((acc, t) => acc + (t.jumlah_komentar || 0), 0) || 1;
  const r = 68;
  const cx = 95;
  const cy = 95;
  const C = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="t5-donut-wrap">
      <svg className="t5-donut-svg" viewBox="0 0 190 190" role="img" aria-label="Distribusi klaster topik komentar">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e9eff8" strokeWidth="26" />
        {topik.map((t, i) => {
          const share = (t.jumlah_komentar || 0) / total;
          const dash = share * C;
          const curOffset = offset;
          offset += dash;
          const color = TOPIC_COLORS[i % TOPIC_COLORS.length];
          const isActive = selected === t.cluster;
          return (
            <circle
              key={t.cluster}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={color}
              strokeWidth={isActive ? 31 : 26}
              strokeDasharray={`${Math.max(dash - 1.5, 0)} ${C}`}
              strokeDashoffset={-curOffset}
              transform={`rotate(-90 ${cx} ${cy})`}
              style={{ cursor: 'pointer', transition: 'stroke-width .18s' }}
              onClick={() => onSelect(t.cluster)}
            >
              <title>
                {t.nama_topik}: {t.jumlah_komentar} komentar ({fPct(t.persen)})
              </title>
            </circle>
          );
        })}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="24" fontWeight="750" fill="#17243b">
          {total}
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" fontSize="11" fill="#52647a">
          komentar
        </text>
      </svg>
      <div className="t5-donut-legend">
        {topik.map((t, i) => {
          const color = TOPIC_COLORS[i % TOPIC_COLORS.length];
          const active = selected === t.cluster;
          return (
            <div
              key={t.cluster}
              className={'t5-legend-row' + (active ? ' active' : '')}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(t.cluster)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(t.cluster);
                }
              }}
            >
              <span className="t5-dot" style={{ background: color }} />
              <div className="t5-legend-copy">
                <b>{t.nama_topik}</b>
                <small>
                  Klaster {t.cluster} · Rata skor {fNum(t.rata_skor_isian)}
                </small>
              </div>
              <span className="t5-legend-val">
                {t.jumlah_komentar} ({fPct(t.persen)})
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SensitivityChart({ rows }) {
  const [hover, setHover] = React.useState(null);
  if (!rows.length) return <p className="muted">Belum ada data sensitivitas K.</p>;

  const vals = rows.map((r) => r.silhouette_cosine || 0);
  const minY = Math.max(0, Math.floor((Math.min(...vals) - 0.03) * 20) / 20);
  const maxY = Math.ceil((Math.max(...vals) + 0.03) * 20) / 20;
  const x = (i) => 56 + (rows.length === 1 ? 190 : (i * 380) / (rows.length - 1));
  const y = (v) => 170 - ((v - minY) / Math.max(0.01, maxY - minY)) * 135;

  const path = rows.map((r, i) => `${i === 0 ? 'M' : 'L'}${x(i)} ${y(r.silhouette_cosine || 0)}`).join(' ');

  return (
    <>
      <svg className="v6-chart" viewBox="0 0 470 210" role="img" aria-label="Sensitivitas Silhouette terhadap jumlah klaster K">
        {[0, 1, 2, 3, 4].map((t) => {
          const val = minY + ((maxY - minY) * t) / 4;
          return (
            <g key={t}>
              <line x1="48" x2="450" y1={y(val)} y2={y(val)} stroke="#e2e9f3" />
              <text x="42" y={y(val) + 4} fontSize="11" textAnchor="end" fill="#728197">
                {fNum(val, 2)}
              </text>
            </g>
          );
        })}
        <path d={path} fill="none" stroke="#2563eb" strokeWidth="3" />
        {rows.map((r, i) => {
          const px = x(i);
          const py = y(r.silhouette_cosine || 0);
          return (
            <g key={r.k}>
              <circle
                cx={px}
                cy={py}
                r={r.dipakai ? 7 : 5}
                fill={r.dipakai ? '#0c947c' : '#2563eb'}
                stroke="#fff"
                strokeWidth="2"
                tabIndex={0}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHover(r)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(r)}
                onBlur={() => setHover(null)}
                onClick={() => setHover(r)}
              >
                <title>
                  K={r.k}: Silhouette {fNum(r.silhouette_cosine, 4)}
                  {r.dipakai ? ' (dipakai)' : ''}
                </title>
              </circle>
              <text x={px} y="195" textAnchor="middle" fontSize="11" fontWeight={r.dipakai ? '700' : '400'} fill={r.dipakai ? '#0c947c' : '#64748b'}>
                K={r.k}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="v71-chart-readout" aria-live="polite">
        {hover ? (
          <>
            <b>
              K = {hover.k} {hover.dipakai ? '(Model Final)' : ''} · Klaster min/maks: {hover.cluster_terkecil}–{hover.cluster_terbesar}
            </b>
            <strong>Silhouette {fNum(hover.silhouette_cosine, 4)}</strong>
          </>
        ) : (
          <span>Arahkan atau klik titik K untuk melihat skor Silhouette. Titik hijau menandai K=4 yang dipakai.</span>
        )}
      </div>
    </>
  );
}

export function SeedStabilityChart({ rows }) {
  const [hover, setHover] = React.useState(null);
  if (!rows.length) return <p className="muted">Belum ada data stabilitas seed.</p>;

  const x = (i) => 70 + (rows.length === 1 ? 160 : (i * 330) / (rows.length - 1));
  const y = (v) => 170 - Math.max(0, Math.min(1, v)) * 135;

  return (
    <>
      <svg className="v6-chart" viewBox="0 0 470 210" role="img" aria-label="Stabilitas ARI antar seed terhadap model final">
        {[0, 0.25, 0.5, 0.75, 1].map((val) => (
          <g key={val}>
            <line x1="48" x2="450" y1={y(val)} y2={y(val)} stroke="#e2e9f3" />
            <text x="42" y={y(val) + 4} fontSize="11" textAnchor="end" fill="#728197">
              {fNum(val, 2)}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          const px = x(i);
          const py = y(r.ari_terhadap_model_final || 0);
          return (
            <g key={r.seed_uji}>
              <rect
                x={px - 22}
                y={py}
                width="44"
                height={170 - py}
                rx="6"
                fill="#0c947c"
                tabIndex={0}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHover(r)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(r)}
                onBlur={() => setHover(null)}
                onClick={() => setHover(r)}
              >
                <title>
                  Seed {r.seed_uji}: ARI {fNum(r.ari_terhadap_model_final, 4)}
                </title>
              </rect>
              <text x={px} y={py - 6} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0f766e">
                {fNum(r.ari_terhadap_model_final, 3)}
              </text>
              <text x={px} y="195" textAnchor="middle" fontSize="11" fill="#64748b">
                Seed {r.seed_uji}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="v71-chart-readout" aria-live="polite">
        {hover ? (
          <>
            <b>Seed uji {hover.seed_uji}</b>
            <strong>
              ARI {fNum(hover.ari_terhadap_model_final, 4)} · Silhouette {fNum(hover.silhouette_cosine, 4)}
            </strong>
          </>
        ) : (
          <span>Adjusted Rand Index (ARI) mendekati 1,0 menunjukkan hasil klaster sangat stabil antar seed.</span>
        )}
      </div>
    </>
  );
}

export function MetodeDonut({ metode }) {
  const total = metode.reduce((acc, m) => acc + (m.jumlah || 0), 0) || 1;
  const r = 68;
  const cx = 95;
  const cy = 95;
  const C = 2 * Math.PI * r;
  const colors = {
    'Project Based Learning': '#2563eb',
    Tertulis: '#0c947c',
    'Case Method': '#7c3aed',
    'Belum Diisi': '#cbd5e1',
  };
  let offset = 0;

  return (
    <div className="t5-donut-wrap">
      <svg className="t5-donut-svg" viewBox="0 0 190 190" role="img" aria-label="Distribusi metode ujian per kelas">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e9eff8" strokeWidth="26" />
        {metode.map((m, i) => {
          const share = (m.jumlah || 0) / total;
          const dash = share * C;
          const curOffset = offset;
          offset += dash;
          const color = colors[m.metode] || TOPIC_COLORS[i % TOPIC_COLORS.length];
          return (
            <circle
              key={m.metode}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={color}
              strokeWidth="26"
              strokeDasharray={`${Math.max(dash - 1.5, 0)} ${C}`}
              strokeDashoffset={-curOffset}
              transform={`rotate(-90 ${cx} ${cy})`}
            >
              <title>
                {m.metode}: {m.jumlah} kelas ({fPct(m.persen)})
              </title>
            </circle>
          );
        })}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="24" fontWeight="750" fill="#17243b">
          {total}
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" fontSize="11" fill="#52647a">
          kelas
        </text>
      </svg>
      <div className="t5-donut-legend">
        {metode.map((m, i) => (
          <div className="t5-legend-row" key={m.metode} style={{ cursor: 'default' }}>
            <span className="t5-dot" style={{ background: colors[m.metode] || TOPIC_COLORS[i % TOPIC_COLORS.length] }} />
            <div className="t5-legend-copy">
              <b>{m.metode}</b>
            </div>
            <span className="t5-legend-val">
              {m.jumlah} ({fPct(m.persen)})
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ActivityQualityScatter({ rows }) {
  const [hover, setHover] = React.useState(null);
  if (!rows || !rows.length) {
    return <p className="muted">Belum ada dosen yang cocok antara data perkuliahan dan data EDOM.</p>;
  }

  const maxX = Math.max(20, Math.ceil((Math.max(...rows.map((r) => r.total_pertemuan)) + 5) / 10) * 10);
  const minY = 3.8;
  const maxY = 5.0;
  const x = (v) => 56 + (Math.max(0, Math.min(maxX, v)) / maxX) * 440;
  const y = (v) => 222 - ((Math.max(minY, Math.min(maxY, v)) - minY) / (maxY - minY)) * 185;

  const sortedX = [...rows.map((r) => r.total_pertemuan)].sort((a, b) => a - b);
  const sortedY = [...rows.map((r) => r.edom_rata_rata)].sort((a, b) => a - b);
  const medX = sortedX[Math.floor(sortedX.length / 2)];
  const medY = sortedY[Math.floor(sortedY.length / 2)];

  return (
    <>
      <div className="t5-stack-legend">
        <span>
          <i style={{ background: '#2563eb' }} /> Status Memadai (n≥5)
        </span>
        <span>
          <i style={{ background: '#f59e0b' }} /> Indikatif (n&lt;5)
        </span>
        <span>
          <i style={{ background: '#94a3b8' }} /> Garis putus-putus: median ({medX} pertemuan / skor {fNum(medY, 2)})
        </span>
      </div>
      <svg className="t5-scatter-svg" viewBox="0 0 520 260" role="img" aria-label="Matriks keaktifan mengajar vs skor EDOM">
        {[3.8, 4.1, 4.4, 4.7, 5.0].map((v) => (
          <g key={v}>
            <line x1="56" x2="496" y1={y(v)} y2={y(v)} stroke="#e5ecf5" />
            <text x="49" y={y(v) + 4} fontSize="11" textAnchor="end" fill="#64748b">
              {fNum(v, 1)}
            </text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const val = Math.round(maxX * t);
          return (
            <g key={t}>
              <line x1={x(val)} x2={x(val)} y1="37" y2="222" stroke="#eef2f8" />
              <text x={x(val)} y="240" fontSize="11" textAnchor="middle" fill="#64748b">
                {val}
              </text>
            </g>
          );
        })}
        <line x1={x(medX)} x2={x(medX)} y1="37" y2="222" stroke="#94a3b8" strokeDasharray="4 4" />
        <line x1="56" x2="496" y1={y(medY)} y2={y(medY)} stroke="#94a3b8" strokeDasharray="4 4" />
        <text x="492" y="51" fontSize="10" textAnchor="end" fill="#0f766e" fontWeight="700">
          Aktif &amp; Skor Tinggi
        </text>
        <text x="276" y="256" fontSize="11" textAnchor="middle" fill="#475569" fontWeight="600">
          Total Pertemuan Tatap Muka (Offline + Online)
        </text>
        <text x="15" y="130" fontSize="11" textAnchor="middle" fill="#475569" fontWeight="600" transform="rotate(-90 15 130)">
          Skor Rata-rata EDOM
        </text>
        {rows.map((r) => {
          const isOk = r.edom_status === 'Memadai';
          const isHover = hover && hover.dosen === r.dosen;
          return (
            <circle
              key={r.dosen}
              className="t5-scatter-dot"
              cx={x(r.total_pertemuan)}
              cy={y(r.edom_rata_rata)}
              r={isHover ? 9 : 6.5}
              fill={isOk ? '#2563eb' : '#f59e0b'}
              fillOpacity={isHover ? 1 : 0.85}
              stroke="#fff"
              strokeWidth="2"
              tabIndex={0}
              onMouseEnter={() => setHover(r)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(r)}
              onBlur={() => setHover(null)}
              onClick={() => setHover(r)}
            >
              <title>
                {r.dosen}: rata {fNum(r.rata_pertemuan_per_kelas, 1)} pert/kelas ({r.total_pertemuan} total) | EDOM {fNum(r.edom_rata_rata, 2)} (n={r.edom_n_isian})
              </title>
            </circle>
          );
        })}
      </svg>
      <div className="v71-chart-readout" aria-live="polite">
        {hover ? (
          <>
            <b>
              {hover.dosen} · {hover.jumlah_kelas} kelas (Off {hover.offline} / On {hover.online})
            </b>
            <strong>
              Rata {fNum(hover.rata_pertemuan_per_kelas, 1)} pert/kelas ({hover.total_pertemuan} total) · EDOM {fNum(hover.edom_rata_rata, 2)} ({hover.edom_status})
            </strong>
          </>
        ) : (
          <span>Arahkan atau klik titik dosen untuk melihat detail pertemuan dan skor EDOM.</span>
        )}
      </div>
    </>
  );
}

export function EdomGroups({ d, ui }) {
  const { Card, Table } = ui;
  const questions = d.questions || [];
  return (
    <Card title="Hasil Pengisian Kuesioner Portal">
      <p>Hasil tersedia setelah periode ditutup dan minimal lima responden pada mata kuliah yang sama.</p>
      {!d.edom_aggregates?.length ? (
        <p>Belum ada kelompok evaluasi yang memenuhi minimal 5 responden.</p>
      ) : (
        d.edom_aggregates.map((r, i) => (
          <details key={i} className="integrated-detail">
            <summary>
              {r.course} · {r.lecturer} · {r.code} — <b>{r.mean}/5</b> ({r.predikat || '—'}) · {r.n} responden
              {r.mean_non_uniform != null ? ` · Tanpa seragam: ${r.mean_non_uniform}/5` : ''}
            </summary>
            {!!r.dimensions?.length && (
              <>
                <b>Ringkasan 5 Dimensi Pembelajaran</b>
                <Table
                  head={['Dimensi', 'Butir', 'Rata-rata', 'Predikat']}
                  rows={r.dimensions.map((dm) => [dm.dimensi, dm.butir, dm.rata_rata, dm.predikat])}
                />
              </>
            )}
            <b>Rincian 15 Butir (Q1–Q15)</b>
            <Table
              head={['No', 'Aspek', 'Rata-rata']}
              rows={questions.map((q, j) => ['Q' + (j + 1), q, (r.aspects || [])[j]])}
            />
            {!!Object.keys(r.themes || {}).length && (
              <>
                <b>Tema Saran Mahasiswa</b>
                <Table head={['Tema', 'Jumlah']} rows={Object.entries(r.themes)} />
              </>
            )}
            {!!r.comments?.length && (
              <>
                <b>Saran Mahasiswa (Anonim)</b>
                <ul>
                  {r.comments.map((cm, k) => (
                    <li key={k}>{cm}</li>
                  ))}
                </ul>
              </>
            )}
          </details>
        ))
      )}
    </Card>
  );
}

export function EdomSearchInput({ value, onChange, placeholder, ariaLabel }) {
  return (
    <label className="t5-search-box">
      <T5Icon name="search" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
      />
    </label>
  );
}

export function EdomSortHeader({ label, sortKey, sortBy, sortDir, onSort }) {
  const isAsc = sortBy === sortKey && sortDir === 'asc';
  const isDesc = sortBy === sortKey && sortDir === 'desc';
  const active = isAsc || isDesc;
  const toggle = () => {
    if (!active) onSort(sortKey, 'asc');
    else if (isAsc) onSort(sortKey, 'desc');
    else onSort('', '');
  };
  const tip = isAsc
    ? `${label}: Kecil ke Besar (klik untuk Besar ke Kecil)`
    : isDesc
      ? `${label}: Besar ke Kecil (klik untuk reset urutan)`
      : `Urutkan ${label}`;
  return (
    <button
      type="button"
      className={'t5-th-sort' + (active ? ' active' : '')}
      aria-label={tip}
      aria-pressed={active}
      title={tip}
      onClick={toggle}
    >
      <span>{label}</span>
      <span className={'t5-sort-toggle' + (active ? ' active' : '')} aria-hidden="true">
        {isAsc ? (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="18 15 12 9 6 15" />
          </svg>
        ) : isDesc ? (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        ) : (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m7 15 5 5 5-5" />
            <path d="m7 9 5-5 5 5" />
          </svg>
        )}
      </span>
    </button>
  );
}

export function EdomPagination({ page, pages, onChange }) {
  if (!pages || pages <= 1) return null;
  const numbers = [
    ...new Set([1, ...Array.from({ length: 5 }, (_, i) => page + i - 2).filter((i) => i > 0 && i <= pages), pages]),
  ].sort((a, b) => a - b);
  return (
    <nav className="pagination v71-pagination" aria-label="Navigasi halaman">
      <small>
        Halaman <b>{page}</b> dari {pages}
      </small>
      <div className="v71-page-links">
        <button
          type="button"
          className={'v71-page-btn' + (page <= 1 ? ' disabled' : '')}
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          aria-label="Halaman sebelumnya"
        >
          ‹
        </button>
        {numbers.map((i, k) => (
          <React.Fragment key={i}>
            {k > 0 && i - numbers[k - 1] > 1 && <span className="v71-page-gap">…</span>}
            <button
              type="button"
              className={'v71-page-btn' + (i === page ? ' current' : '')}
              onClick={() => onChange(i)}
              aria-label={'Halaman ' + i}
              aria-current={i === page ? 'page' : undefined}
            >
              {i}
            </button>
          </React.Fragment>
        ))}
        <button
          type="button"
          className={'v71-page-btn' + (page >= pages ? ' disabled' : '')}
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
          aria-label="Halaman berikutnya"
        >
          ›
        </button>
      </div>
    </nav>
  );
}

export function sortEdomRows(list, sortKey, sortDir, numericKeys = []) {
  if (!sortKey || !sortDir) return list;
  const mul = sortDir === 'desc' ? -1 : 1;
  const isNum = numericKeys.includes(sortKey);
  return [...list].sort((a, b) => {
    const av = typeof sortKey === 'function' ? sortKey(a) : a[sortKey];
    const bv = typeof sortKey === 'function' ? sortKey(b) : b[sortKey];
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (isNum) return (Number(av) - Number(bv)) * mul;
    return String(av).localeCompare(String(bv), 'id', { numeric: true, sensitivity: 'base' }) * mul;
  });
}
