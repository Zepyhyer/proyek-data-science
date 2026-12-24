import React from 'react';

const TOPIC_COLORS = ['#2563eb', '#0c947c', '#7c3aed', '#d97706', '#dc2626', '#0891b2'];

const fNum = (v, d = 2) =>
  v == null || !Number.isFinite(Number(v))
    ? '—'
    : Number(v).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });

const fPct = (v, d = 1) =>
  v == null || !Number.isFinite(Number(v))
    ? '—'
    : fNum(v, d) + '%';

const exportUrl = (key, sem) => `/edom/export/${key}?semester=${encodeURIComponent(sem || '2025.2')}`;

function T5Icon({ name }) {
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

function T5Card({ title, sub, action, children, cls = '' }) {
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

function T5Stat({ name, v, icon = 'chart', color = 'blue', sub }) {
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

function DonutChart({ topik, selected, onSelect }) {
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

function SensitivityChart({ rows }) {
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

function SeedStabilityChart({ rows }) {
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

export const T5_TABS = [
  ['ringkasan', 'Ringkasan', 'dashboard'],
  ['dosen', 'Evaluasi Dosen', 'users'],
  ['perkuliahan', 'Perkuliahan & Ujian', 'clock'],
  ['matakuliah', 'Mata Kuliah & Kelas', 'book'],
  ['aspek', 'Aspek Q1–Q15', 'bars'],
  ['topik', 'Topik Komentar', 'message'],
  ['keluhan', 'Saran & Keluhan', 'alert'],
  ['model', 'Evaluasi Model & File', 'database'],
  ['laporan', 'Laporan AI', 'robot'],
];

const validT5Tab = (t) => (T5_TABS.some(([id]) => id === t) ? t : 'ringkasan');

function StatusBadge({ status }) {
  const isOk = String(status || '').toLowerCase() === 'memadai';
  return <span className={'t5-badge ' + (isOk ? 'ok' : 'warn')}>{status || '—'}</span>;
}

function PredikatBadge({ predikat }) {
  const p = String(predikat || '').toLowerCase();
  const cls = p.includes('sangat baik') ? 'ok' : p.includes('baik') && !p.includes('cukup') ? 'info' : 'warn';
  return <span className={'t5-badge ' + cls}>{predikat || '—'}</span>;
}

function RankBadge({ rank }) {
  const cls = rank === 1 ? 'top1' : rank === 2 ? 'top2' : rank === 3 ? 'top3' : '';
  return <span className={'t5-rank-badge ' + cls}>#{rank}</span>;
}

function SemesterUploadPanel({ currentSemester, onSuccess, onClose }) {
  const defaultYear = String(currentSemester || '2025.2').split('.')[0] || '2025';
  const defaultPeriode = String(currentSemester || '2025.2').split('.')[1] === '1' ? '1' : '2';
  const [tahun, setTahun] = React.useState(defaultYear);
  const [periode, setPeriode] = React.useState(defaultPeriode);
  const [files, setFiles] = React.useState([]);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [okMsg, setOkMsg] = React.useState('');

  const validYear = /^\d{4}$/.test(tahun.trim());
  const previewCode = validYear ? `${tahun.trim()}.${periode}` : '—';
  const previewLabel = validYear
    ? `${previewCode} — Semester ${periode === '1' ? 'Ganjil' : 'Genap'} ${tahun.trim()}`
    : 'Masukkan tahun 4 digit (contoh: 2025)';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validYear) {
      setErr('Tahun harus 4 digit angka (contoh: 2025).');
      return;
    }
    if (!files.length) {
      setErr('Pilih minimal satu file CSV atau Excel EDOM.');
      return;
    }
    setBusy(true);
    setErr('');
    setOkMsg('');
    try {
      const fd = new FormData();
      fd.append('tahun', tahun.trim());
      fd.append('periode', periode);
      for (const f of files) {
        fd.append('files', f);
      }
      const res = await fetch('/api/edom/upload', {
        method: 'POST',
        body: fd,
        credentials: 'same-origin',
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(j?.detail || 'Upload gagal (' + res.status + ').');
      }
      setOkMsg(
        `Berhasil menyimpan ${j.saved?.length || 0} file ke ${j.semester_label}${
          j.skipped?.length ? ` (dilewati: ${j.skipped.join(', ')})` : ''
        }.`
      );
      setFiles([]);
      if (onSuccess && j.edom) {
        onSuccess(j.edom);
      }
    } catch (ex) {
      setErr(ex.message || 'Gagal mengunggah file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <T5Card
      cls="t5-upload-panel"
      title="Upload Data EDOM per Semester"
      sub="Aturan kode jurusan: YYYY.1 = Semester Ganjil, YYYY.2 = Semester Genap (contoh: 2025.1 atau 2025.2)"
      action={
        onClose && (
          <button type="button" className="btn soft small" onClick={onClose}>
            Tutup
          </button>
        )
      }
    >
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
        <div className="t5-upload-grid">
          <div className="t5-upload-field">
            <label htmlFor="t5-up-tahun">Tahun Akademik (4 digit)</label>
            <input
              id="t5-up-tahun"
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={tahun}
              onChange={(e) => setTahun(e.target.value.replace(/\D/g, ''))}
              placeholder="2025"
              required
            />
          </div>
          <div className="t5-upload-field">
            <label htmlFor="t5-up-periode">Periode Semester</label>
            <select
              id="t5-up-periode"
              value={periode}
              onChange={(e) => setPeriode(e.target.value)}
            >
              <option value="1">1 — Semester Ganjil (.1)</option>
              <option value="2">2 — Semester Genap (.2)</option>
            </select>
          </div>
          <div className="t5-upload-field">
            <label>Kode Semester Tujuan</label>
            <div className="t5-upload-preview">
              <b>{previewCode}</b>
              <span>{previewLabel}</span>
            </div>
          </div>
        </div>

        <div className="t5-dropzone">
          <label htmlFor="t5-up-files" style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--deep)' }}>
            Pilih file CSV / Excel EDOM (bisa pilih banyak file sekaligus)
          </label>
          <input
            id="t5-up-files"
            type="file"
            multiple
            accept=".csv,.xlsx"
            onChange={(e) => setFiles(Array.from(e.target.files || []))}
          />
          <small className="muted">
            Nama file yang dikenali: <code>hasil_per_aspek.csv</code>, <code>hasil_per_dimensi.csv</code>,{' '}
            <code>hasil_per_dosen.csv</code>, <code>hasil_per_kelas.csv</code>, <code>hasil_per_mata_kuliah.csv</code>,{' '}
            <code>pemetaan_nama.csv</code>, <code>topik_profil.csv</code>, <code>topik_komentar_representatif.csv</code>,{' '}
            <code>saran_keluhan_tema.csv</code>, <code>evaluasi_model.csv</code>, <code>topik_sensitivitas_k.csv</code>,{' '}
            <code>topik_stabilitas_seed.csv</code>, serta file <code>.xlsx</code> EDOM/Perkuliahan.
          </small>
          {files.length > 0 && (
            <div className="t5-tags">
              {files.map((f, i) => (
                <span className="t5-tag" key={i}>
                  {f.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {err && (
          <div className="error" role="alert">
            {err}
          </div>
        )}
        {okMsg && (
          <div className="flash" role="status">
            {okMsg}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="submit" className="btn primary" disabled={busy || !validYear}>
            <T5Icon name="database" /> {busy ? 'Mengunggah & Memproses…' : `Simpan ke Semester ${previewCode}`}
          </button>
        </div>
      </form>
    </T5Card>
  );
}

function MetodeDonut({ metode }) {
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

function ActivityQualityScatter({ rows }) {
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
                {r.dosen}: {r.total_pertemuan} pertemuan | EDOM {fNum(r.edom_rata_rata, 2)} (n={r.edom_n_isian})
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
              {hover.total_pertemuan} pertemuan · EDOM {fNum(hover.edom_rata_rata, 2)} ({hover.edom_status})
            </strong>
          </>
        ) : (
          <span>Arahkan atau klik titik dosen untuk melihat detail pertemuan dan skor EDOM.</span>
        )}
      </div>
    </>
  );
}

function PerkuliahanUjianView({ edom }) {
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [metodeFilter, setMetodeFilter] = React.useState('all');
  const [expanded, setExpanded] = React.useState(null);

  const perk = edom.perkuliahan;
  if (!perk || !perk.available) {
    return (
      <T5Card title="Perkuliahan & Ujian">
        <p className="muted">
          File <code>Evaluasi_Perkuliahan_UTS_UAS_PerKelas_Ganjil_2026_2027.xlsx</code> belum tersedia di folder{' '}
          <code>data/</code>.
        </p>
      </T5Card>
    );
  }

  const s = perk.summary || {};
  const kelasAll = perk.kelas || [];
  const dosenAll = perk.dosen || [];
  const topDosen = [...dosenAll]
    .sort((a, b) => (b.rata_pertemuan_kelas_terisi || 0) - (a.rata_pertemuan_kelas_terisi || 0) || (b.jumlah_kelas_terisi || 0) - (a.jumlah_kelas_terisi || 0))
    .slice(0, 10);
  const maxMeet = Math.max(1, ...topDosen.map((d) => d.rata_pertemuan_kelas_terisi || 0));

  const metodeOpts = (perk.metode || []).map((m) => m.metode);
  const filteredKelas = kelasAll.filter((k) => {
    if (statusFilter === 'uts_yes' && !k.sudah_uts) return false;
    if (statusFilter === 'uts_no' && k.sudah_uts) return false;
    if (statusFilter === 'uas_yes' && !k.sudah_uas) return false;
    if (statusFilter === 'uas_no' && k.sudah_uas) return false;
    if (statusFilter === 'zero' && k.total_pertemuan > 0) return false;
    if (statusFilter === 'nomethod' && k.metode_ujian) return false;
    if (metodeFilter !== 'all') {
      const mVal = k.metode_ujian || 'Belum Diisi';
      if (mVal !== metodeFilter) return false;
    }
    if (!search.trim()) return true;
    const needle = search.toLowerCase();
    return (
      (k.nama_mk || '').toLowerCase().includes(needle) ||
      (k.kode_mk || '').toLowerCase().includes(needle) ||
      (k.kelas || '').toLowerCase().includes(needle) ||
      (k.tim_dosen || []).some((t) => (t.dosen || '').toLowerCase().includes(needle))
    );
  });

  return (
    <>
      <div className="stats">
        <T5Stat
          name="Total Pertemuan"
          v={String(s.total_pertemuan ?? '—')}
          icon="clock"
          color="blue"
          sub={`${s.total_mk || 0} MK · ${s.total_kelas || 0} kelas`}
        />
        <T5Stat
          name="Offline vs Online"
          v={`${s.total_offline ?? 0} / ${s.total_online ?? 0}`}
          icon="users"
          color="green"
          sub={`${fPct(s.persen_offline)} luring · ${fPct(s.persen_online)} daring`}
        />
        <T5Stat
          name="Sudah UTS"
          v={`${s.sudah_uts ?? 0} / ${s.total_kelas ?? 0}`}
          icon="check"
          color="blue"
          sub={`${fPct(s.persen_uts)} selesai · ${s.belum_uts || 0} belum`}
        />
        <T5Stat
          name="Sudah UAS"
          v={`${s.sudah_uas ?? 0} / ${s.total_kelas ?? 0}`}
          icon="alert"
          color="red"
          sub={`${fPct(s.persen_uas)} selesai · ${s.belum_uas || 0} belum`}
        />
      </div>

      <div className="t5-grid-2">
        <T5Card
          title="Progres Perkuliahan & Ujian"
          sub={`Semester ${perk.semester || 'Ganjil 2026/2027'} · Sumber: ${perk.filename}`}
          action={
            <a className="btn soft small" href={exportUrl('perkuliahan_xlsx', edom.semester)} download>
              <T5Icon name="download" /> Excel
            </a>
          }
        >
          <div className="t5-mini-progress">
            <div className="t5-prog-row">
              <div className="t5-prog-head">
                <b>Mode Tatap Muka (Offline vs Online)</b>
                <span>
                  {fPct(s.persen_offline)} / {fPct(s.persen_online)}
                </span>
              </div>
              <div className="t5-stack-track">
                <div className="t5-stack-off" style={{ width: `${s.persen_offline || 0}%` }} />
                <div className="t5-stack-on" style={{ width: `${s.persen_online || 0}%` }} />
              </div>
              <small className="muted">
                {s.total_offline} pertemuan Offline · {s.total_online} pertemuan Online
              </small>
            </div>
            <div className="t5-prog-row">
              <div className="t5-prog-head">
                <b>Pelaksanaan UTS</b>
                <span>
                  {s.sudah_uts}/{s.total_kelas} kelas ({fPct(s.persen_uts)})
                </span>
              </div>
              <div className="t5-hbar-track">
                <div className="t5-hbar-fill" style={{ width: `${s.persen_uts || 0}%` }} />
              </div>
            </div>
            <div className="t5-prog-row">
              <div className="t5-prog-head">
                <b>Pelaksanaan UAS</b>
                <span>
                  {s.sudah_uas}/{s.total_kelas} kelas ({fPct(s.persen_uas)})
                </span>
              </div>
              <div className="t5-hbar-track">
                <div className="t5-hbar-fill warn" style={{ width: `${s.persen_uas || 0}%` }} />
              </div>
            </div>
          </div>
          {(s.kelas_tanpa_pertemuan > 0 || s.kelas_tanpa_metode > 0) && (
            <div className="t5-notice warn" style={{ marginTop: 14 }}>
              <T5Icon name="info" />
              <div>
                Audit kelengkapan: <b>{s.kelas_tanpa_pertemuan} kelas</b> belum tercatat pertemuannya (total 0/kosong) dan{' '}
                <b>{s.kelas_tanpa_metode} kelas</b> belum memiliki metode ujian.
              </div>
            </div>
          )}
        </T5Card>

        <T5Card
          title="Distribusi Metode Ujian"
          sub="Berdasarkan isian per kelas pada file evaluasi perkuliahan"
        >
          <MetodeDonut metode={perk.metode || []} />
        </T5Card>
      </div>

      <T5Card
        title="Top 10 Dosen Paling Aktif (Rata-rata Pertemuan / Kelas Terpenuhi)"
        sub="Dihitung dari total pertemuan dibagi jumlah kelas yang sudah terpenuhi (pertemuan > 0); nama dinormalisasi dengan pemetaan_nama.csv"
      >
        <div className="t5-stack-legend">
          <span>
            <i style={{ background: '#2563eb' }} /> Porsi Offline
          </span>
          <span>
            <i style={{ background: '#0c947c' }} /> Porsi Online
          </span>
        </div>
        <div className="t5-hbar-list">
          {topDosen.map((d, idx) => {
            const avg = d.rata_pertemuan_kelas_terisi || 0;
            const tot = d.total_pertemuan || 0;
            const offShare = tot > 0 ? (d.total_offline / tot) * avg : 0;
            const onShare = tot > 0 ? (d.total_online / tot) * avg : 0;
            return (
              <div className="t5-hbar-item" key={d.dosen}>
                <div className="t5-hbar-head">
                  <b>
                    <RankBadge rank={idx + 1} /> <span style={{ marginLeft: 6 }}>{d.dosen}</span>
                  </b>
                  <span>
                    {fNum(avg, 1)} pert./kelas ({d.jumlah_kelas_terisi}/{d.jumlah_kelas} kelas terpenuhi)
                  </span>
                </div>
                <div className="t5-stack-track">
                  <div className="t5-stack-off" style={{ width: `${(offShare / maxMeet) * 100}%` }} />
                  <div className="t5-stack-on" style={{ width: `${(onShare / maxMeet) * 100}%` }} />
                </div>
                <div className="t5-hbar-sub">
                  Total {d.total_pertemuan} pertemuan ({d.total_offline} off / {d.total_online} on) · {d.jumlah_mk} MK
                  {d.edom_rata_rata != null && ` · Skor EDOM ${fNum(d.edom_rata_rata, 2)} (${d.edom_status})`}
                </div>
              </div>
            );
          })}
        </div>
      </T5Card>

      <T5Card
        title="Matriks Keaktifan Mengajar vs Skor EDOM"
        sub={`${(perk.scatter || []).length} dosen terhubung di kedua dataset (Evaluasi Perkuliahan & EDOM)`}
      >
        <ActivityQualityScatter rows={perk.scatter || []} />
      </T5Card>

      <T5Card
        title="Monitoring Seluruh Kelas (97 Kelas)"
        sub="Klik tombol 'Tim Dosen' untuk melihat rincian pertemuan Offline/Online per dosen pengampu"
        action={
          <a className="btn soft small" href={exportUrl('perkuliahan_xlsx', edom.semester)} download>
            <T5Icon name="download" /> Unduh Excel
          </a>
        }
      >
        <div className="filterbar v71-filters" style={{ marginBottom: 14 }}>
          <label className="v71-search-field">
            <span>Cari mata kuliah, kode, kelas, atau dosen</span>
            <div className="v71-search-input">
              <T5Icon name="search" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Contoh: Deep Learning, EEA61012, Isnawaty..."
                aria-label="Cari kelas perkuliahan"
              />
            </div>
          </label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter status ujian">
            <option value="all">Semua status kelas</option>
            <option value="uts_yes">Sudah UTS</option>
            <option value="uts_no">Belum UTS</option>
            <option value="uas_yes">Sudah UAS</option>
            <option value="uas_no">Belum UAS</option>
            <option value="zero">Pertemuan kosong / 0</option>
            <option value="nomethod">Metode belum diisi</option>
          </select>
          <select value={metodeFilter} onChange={(e) => setMetodeFilter(e.target.value)} aria-label="Filter metode ujian">
            <option value="all">Semua metode</option>
            {metodeOpts.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          {(search || statusFilter !== 'all' || metodeFilter !== 'all') && (
            <button
              type="button"
              className="btn soft"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setMetodeFilter('all');
              }}
            >
              Reset
            </button>
          )}
        </div>

        <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel monitoring kelas UTS dan UAS">
          <table>
            <thead>
              <tr>
                <th scope="col">Mata Kuliah</th>
                <th scope="col">Kelas</th>
                <th scope="col">Jadwal</th>
                <th scope="col">Offline</th>
                <th scope="col">Online</th>
                <th scope="col">Total</th>
                <th scope="col">UTS</th>
                <th scope="col">UAS</th>
                <th scope="col">Metode Ujian</th>
                <th scope="col">Dosen</th>
              </tr>
            </thead>
            <tbody>
              {filteredKelas.map((k, idx) => {
                const rowKey = `${k.mk_full}|${k.kelas}|${idx}`;
                const isOpen = expanded === rowKey;
                return (
                  <React.Fragment key={rowKey}>
                    <tr className={isOpen ? 't5-row-active' : ''}>
                      <td style={{ minWidth: 230 }}>
                        <b>{k.nama_mk}</b>
                        <small>{k.kode_mk || '—'}</small>
                      </td>
                      <td>
                        <span className="t5-badge info">{k.kelas}</span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{k.waktu || '—'}</td>
                      <td>{k.total_offline}</td>
                      <td>{k.total_online}</td>
                      <td>
                        <span className={k.total_pertemuan === 0 ? 't5-badge warn' : ''}>
                          <b>{k.total_pertemuan}</b>
                        </span>
                      </td>
                      <td>
                        <span className={'t5-check ' + (k.sudah_uts ? 'yes' : 'no')}>
                          {k.sudah_uts ? '✓ Sudah' : '○ Belum'}
                        </span>
                      </td>
                      <td>
                        <span className={'t5-check ' + (k.sudah_uas ? 'yes' : 'no')}>
                          {k.sudah_uas ? '✓ Sudah' : '○ Belum'}
                        </span>
                      </td>
                      <td>{k.metode_ujian || <span className="muted">Belum diisi</span>}</td>
                      <td>
                        <button
                          type="button"
                          className={'btn small ' + (isOpen ? 'primary' : 'soft')}
                          onClick={() => setExpanded(isOpen ? null : rowKey)}
                        >
                          {isOpen ? 'Tutup' : `Tim (${(k.tim_dosen || []).length})`}
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="t5-expand-row">
                        <td colSpan={10}>
                          <div className="t5-subtable-wrap">
                            <p className="t5-subtable-title">
                              Tim Dosen Pengampu: {k.nama_mk} — Kelas {k.kelas}
                            </p>
                            <table className="t5-subtable">
                              <thead>
                                <tr>
                                  <th>Dosen (Ternormalisasi)</th>
                                  <th>Nama di Excel</th>
                                  <th>Offline</th>
                                  <th>Online</th>
                                  <th>Total Tatap Muka</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(k.tim_dosen || []).map((t, ti) => (
                                  <tr key={ti}>
                                    <td>
                                      <b>{t.dosen}</b>
                                    </td>
                                    <td className="muted">{t.dosen_raw}</td>
                                    <td>{t.offline}</td>
                                    <td>{t.online}</td>
                                    <td>
                                      <b>{t.total_pertemuan}</b>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {!filteredKelas.length && (
                <tr>
                  <td colSpan={10} className="empty">
                    Tidak ada kelas yang cocok dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </T5Card>
    </>
  );
}

function DosenActivityView({ edom }) {
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [sortBy, setSortBy] = React.useState('aktif');
  const [chartMetric, setChartMetric] = React.useState('avg_terisi');
  const [expanded, setExpanded] = React.useState(null);
  const [selectedDosenQ, setSelectedDosenQ] = React.useState('');

  const dosenAll = edom.dosen || [];
  const aspekAll = [...(edom.aspek || [])].sort((a, b) => {
    const na = Number(String(a.pertanyaan || '').replace(/\D/g, '')) || 0;
    const nb = Number(String(b.pertanyaan || '').replace(/\D/g, '')) || 0;
    return na - nb;
  });
  const sum = edom.summary || {};
  const mapSum = edom.pemetaan_summary || {};
  const activeDosenQ = dosenAll.find((d) => d.dosen === selectedDosenQ) || dosenAll[0] || null;

  if (!dosenAll.length) {
    return (
      <T5Card title="Evaluasi per Dosen">
        <p className="muted">
          Data <code>hasil_per_dosen.csv</code> belum tersedia di folder <code>data/</code>.
        </p>
      </T5Card>
    );
  }

  const filtered = [...dosenAll]
    .filter((d) => {
      if (statusFilter === 'memadai' && d.status_data !== 'Memadai') return false;
      if (statusFilter === 'indikatif' && d.status_data === 'Memadai') return false;
      if (!search.trim()) return true;
      const needle = search.toLowerCase();
      const inName = d.dosen.toLowerCase().includes(needle);
      const inMk = (d.daftar_mk || []).some((m) => m.mata_kuliah.toLowerCase().includes(needle));
      return inName || inMk;
    })
    .sort((a, b) => {
      if (sortBy === 'avg_terisi') return (b.rata_pertemuan_kelas_terisi || 0) - (a.rata_pertemuan_kelas_terisi || 0) || (b.jumlah_kelas_terisi || 0) - (a.jumlah_kelas_terisi || 0);
      if (sortBy === 'pertemuan') return (b.total_pertemuan || 0) - (a.total_pertemuan || 0) || (b.jumlah_mk || 0) - (a.jumlah_mk || 0);
      if (sortBy === 'isian') return (b.n_isian || 0) - (a.n_isian || 0) || (b.jumlah_mk || 0) - (a.jumlah_mk || 0);
      if (sortBy === 'skor') {
        const aOk = a.status_data === 'Memadai' ? 1 : 0;
        const bOk = b.status_data === 'Memadai' ? 1 : 0;
        if (bOk !== aOk) return bOk - aOk;
        return (b.rata_rata || 0) - (a.rata_rata || 0);
      }
      if (sortBy === 'noseragam') return (b.rata_rata_tanpa_seragam || 0) - (a.rata_rata_tanpa_seragam || 0);
      return (a.peringkat_aktif || 999) - (b.peringkat_aktif || 999);
    });

  const topChart = [...(chartMetric === 'skor' ? dosenAll.filter((d) => d.status_data === 'Memadai') : chartMetric === 'avg_terisi' ? dosenAll.filter((d) => (d.jumlah_kelas_terisi || 0) > 0) : dosenAll)]
    .sort((a, b) => {
      if (chartMetric === 'avg_terisi') return (b.rata_pertemuan_kelas_terisi || 0) - (a.rata_pertemuan_kelas_terisi || 0) || (b.jumlah_kelas_terisi || 0) - (a.jumlah_kelas_terisi || 0);
      if (chartMetric === 'pertemuan') return (b.total_pertemuan || 0) - (a.total_pertemuan || 0);
      if (chartMetric === 'isian') return (b.n_isian || 0) - (a.n_isian || 0);
      if (chartMetric === 'skor') return (b.rata_rata || 0) - (a.rata_rata || 0);
      return (b.jumlah_mk || 0) - (a.jumlah_mk || 0) || (b.n_isian || 0) - (a.n_isian || 0);
    })
    .slice(0, 10);

  const chartMax =
    chartMetric === 'skor'
      ? 5
      : Math.max(
          1,
          ...topChart.map((d) =>
            chartMetric === 'avg_terisi'
              ? d.rata_pertemuan_kelas_terisi || 0
              : chartMetric === 'pertemuan'
                ? d.total_pertemuan || 0
                : chartMetric === 'isian'
                  ? d.n_isian || 0
                  : d.jumlah_mk || 0
          )
        );

  return (
    <>
      <div className="t5-grid-3">
        {sum.dosen_paling_aktif && (
          <div className="t5-highlight info">
            <span className="t5-highlight-tag">Paling Aktif (MK Terbanyak)</span>
            <strong>{sum.dosen_paling_aktif.jumlah_mk} MK</strong>
            <p className="t5-highlight-name">{sum.dosen_paling_aktif.dosen}</p>
            <small>
              {sum.dosen_paling_aktif.n_isian} isian · {sum.dosen_paling_aktif.n_mahasiswa} mahasiswa · Skor{' '}
              {fNum(sum.dosen_paling_aktif.rata_rata, 2)}
            </small>
          </div>
        )}
        {sum.dosen_isian_terbanyak && (
          <div className="t5-highlight best">
            <span className="t5-highlight-tag">Total Isian Terbanyak</span>
            <strong>{sum.dosen_isian_terbanyak.n_isian} Isian</strong>
            <p className="t5-highlight-name">{sum.dosen_isian_terbanyak.dosen}</p>
            <small>
              {sum.dosen_isian_terbanyak.n_mahasiswa} mahasiswa · {sum.dosen_isian_terbanyak.jumlah_mk} MK · Skor{' '}
              {fNum(sum.dosen_isian_terbanyak.rata_rata, 2)}
            </small>
          </div>
        )}
        {sum.dosen_skor_tertinggi && (
          <div className="t5-highlight low">
            <span className="t5-highlight-tag">Skor Tertinggi (Memadai, n≥5)</span>
            <strong>{fNum(sum.dosen_skor_tertinggi.rata_rata, 2)} / 5</strong>
            <p className="t5-highlight-name">{sum.dosen_skor_tertinggi.dosen}</p>
            <small>
              {sum.dosen_skor_tertinggi.n_isian} isian · {sum.dosen_skor_tertinggi.n_mahasiswa} mahasiswa ·{' '}
              {sum.dosen_skor_tertinggi.jumlah_mk} MK
            </small>
          </div>
        )}
      </div>

      <T5Card
        title="Perbandingan Top 10 Dosen Aktif"
        sub={
          chartMetric === 'avg_terisi'
            ? 'Berdasarkan rata-rata pertemuan per kelas yang sudah terpenuhi (pertemuan > 0)'
            : chartMetric === 'pertemuan'
              ? 'Berdasarkan total pertemuan tatap muka (Offline + Online) dari data Evaluasi Perkuliahan'
              : chartMetric === 'mk'
                ? 'Berdasarkan jumlah mata kuliah yang tercatat pada hasil_per_kelas.csv'
                : chartMetric === 'isian'
                  ? 'Berdasarkan total isian evaluasi EDOM yang diterima dosen'
                  : 'Berdasarkan skor rata-rata EDOM (khusus status Memadai n≥5)'
        }
        action={
          <div className="t5-metric-switch">
            {[
              ['avg_terisi', 'Rata-rata / Kelas Terpenuhi'],
              ['pertemuan', 'Total Pertemuan'],
              ['mk', 'Jumlah MK'],
              ['isian', 'Total Isian'],
              ['skor', 'Skor Rata-rata'],
            ].map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                className={'btn small ' + (chartMetric === id ? 'primary' : 'soft')}
                onClick={() => setChartMetric(id)}
              >
                {lbl}
              </button>
            ))}
          </div>
        }
      >
        <div className="t5-hbar-list">
          {topChart.map((d, idx) => {
            const val =
              chartMetric === 'avg_terisi'
                ? d.rata_pertemuan_kelas_terisi || 0
                : chartMetric === 'pertemuan'
                  ? d.total_pertemuan || 0
                  : chartMetric === 'isian'
                    ? d.n_isian || 0
                    : chartMetric === 'skor'
                      ? d.rata_rata || 0
                      : d.jumlah_mk || 0;
            const w = Math.max(2, (val / chartMax) * 100);
            return (
              <div className="t5-hbar-item" key={d.dosen}>
                <div className="t5-hbar-head">
                  <b>
                    <RankBadge rank={idx + 1} /> <span style={{ marginLeft: 6 }}>{d.dosen}</span>
                  </b>
                  <span>
                    {chartMetric === 'avg_terisi'
                      ? `${fNum(d.rata_pertemuan_kelas_terisi, 1)} pert./kelas`
                      : chartMetric === 'pertemuan'
                        ? `${d.total_pertemuan ?? 0} pertemuan`
                        : chartMetric === 'mk'
                          ? `${d.jumlah_mk} MK`
                          : chartMetric === 'isian'
                            ? `${d.n_isian} isian`
                            : fNum(d.rata_rata, 2)}
                  </span>
                </div>
                <div className="t5-hbar-track">
                  <div
                    className={'t5-hbar-fill ' + (chartMetric === 'isian' ? 'purple' : '')}
                    style={{ width: `${w}%` }}
                  />
                </div>
                <div className="t5-hbar-sub">
                  {d.total_pertemuan != null
                    ? `${d.jumlah_kelas_terisi}/${d.jumlah_kelas_perkuliahan} kelas terpenuhi · Total ${d.total_pertemuan} pertemuan (${d.pertemuan_offline} off / ${d.pertemuan_online} on) · `
                    : ''}
                  {d.jumlah_mk} MK EDOM · {d.n_isian} isian ({d.n_mahasiswa} mhs) · Skor {fNum(d.rata_rata, 2)} ·{' '}
                  {d.status_data}
                </div>
              </div>
            );
          })}
        </div>
      </T5Card>

      <T5Card
        title="Rata-rata per Pertanyaan (Q1–Q15) per Dosen"
        sub={
          edom.dosen_aspek_available
            ? `Sumber: data/${edom.dosen_aspek_filename} · Profil skor Q1–Q15 dosen dibandingkan rata-rata prodi`
            : 'Pilih dosen untuk melihat ringkasan indikator terendah dan benchmark Q1–Q15 prodi'
        }
        action={
          <select
            className="t5-q-select"
            value={activeDosenQ ? activeDosenQ.dosen : ''}
            onChange={(e) => setSelectedDosenQ(e.target.value)}
            aria-label="Pilih dosen untuk detail Q1-Q15"
          >
            {dosenAll.map((d) => (
              <option key={d.dosen} value={d.dosen}>
                {d.dosen} (Skor {fNum(d.rata_rata, 2)})
              </option>
            ))}
          </select>
        }
      >
        {activeDosenQ && (
          <div className="t5-q-summary">
            <div className="t5-q-kpi">
              <small>Skor Keseluruhan</small>
              <b>{fNum(activeDosenQ.rata_rata, 2)} / 5,00</b>
              <span>Tanpa seragam: {fNum(activeDosenQ.rata_rata_tanpa_seragam, 2)}</span>
            </div>
            <div className="t5-q-kpi">
              <small>Partisipasi EDOM</small>
              <b>{activeDosenQ.n_isian} isian</b>
              <span>
                {activeDosenQ.n_mahasiswa} mahasiswa · {activeDosenQ.jumlah_mk} MK
              </span>
            </div>
            <div className="t5-q-kpi">
              <small>Predikat &amp; Status</small>
              <b>{activeDosenQ.predikat || '—'}</b>
              <span>{activeDosenQ.status_data || '—'}</span>
            </div>
            <div className="t5-q-kpi warn">
              <small>Aspek Terendah Dosen</small>
              <b>{activeDosenQ.aspek_terendah || '—'}</b>
              <span>Nilai 1–3: {fPct(activeDosenQ.persen_nilai_1_3)}</span>
            </div>
          </div>
        )}

        {activeDosenQ && edom.dosen_aspek_available && activeDosenQ.aspek_scores ? (
          <div className="t5-q-grid">
            {aspekAll.map((a) => {
              const qCode = String(a.pertanyaan || '').toUpperCase();
              const dScore = activeDosenQ.aspek_scores[qCode];
              const pScore = a.rata_rata;
              const diff = dScore != null && pScore != null ? dScore - pScore : null;
              return (
                <div className="t5-q-item" key={qCode}>
                  <div className="t5-q-item-head">
                    <div className="t5-q-item-title">
                      <span className="t5-badge info">{qCode}</span>
                      <span>{a.teks_pertanyaan}</span>
                    </div>
                    <div className="t5-q-item-score">
                      <b>{fNum(dScore, 2)}</b>
                      {diff != null && (
                        <small style={{ color: diff >= 0 ? '#0f766e' : '#b45309' }}>
                          {diff >= 0 ? '+' : ''}
                          {fNum(diff, 2)} vs prodi
                        </small>
                      )}
                    </div>
                  </div>
                  <div className="t5-hbar-track">
                    <div
                      className={'t5-hbar-fill ' + (dScore != null && dScore < 4.2 ? 'warn' : '')}
                      style={{ width: `${dScore != null ? Math.min(100, (dScore / 5) * 100) : 0}%` }}
                    />
                  </div>
                  <div className="t5-hbar-sub">Rata-rata Prodi {qCode}: {fNum(pScore, 2)}</div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="t5-q-empty-grid">
            <div className="t5-q-format-box">
              <h4>Rincian Q1–Q15 per Dosen Belum Diunggah</h4>
              <p>
                Dataset saat ini hanya memuat rata-rata keseluruhan per dosen (<code>hasil_per_dosen.csv</code>) serta
                skor Q1–Q15 gabungan seluruh prodi (<code>hasil_per_aspek.csv</code>).
              </p>
              <p>
                Untuk menampilkan grafik skor Q1–Q15 khusus masing-masing dosen, unggah file{' '}
                <code>hasil_per_dosen_aspek.csv</code> melalui tombol <b>+ Upload Data Semester</b> di atas dengan salah
                satu format berikut:
              </p>
              <pre className="t5-q-code">{`# Format Wide (1 baris per dosen)\ndosen,Q1,Q2,Q3,...,Q15\n"Rizal Adi Saputra, S.T., M.Kom.",4.80,4.75,4.70,...,4.85\n\n# Atau Format Long\ndosen,pertanyaan,rata_rata\n"Rizal Adi Saputra, S.T., M.Kom.",Q1,4.80`}</pre>
            </div>
            <div className="t5-q-bench-box">
              <h4>
                <span>Benchmark Prodi (Q1–Q15)</span>
                <span className="t5-badge info">{aspekAll.length} Aspek</span>
              </h4>
              <div className="t5-q-bench-list">
                {aspekAll.map((a) => {
                  const qCode = String(a.pertanyaan || '').toUpperCase();
                  const isLow =
                    activeDosenQ?.aspek_terendah &&
                    String(activeDosenQ.aspek_terendah).toUpperCase().startsWith(qCode + '.');
                  return (
                    <div className={'t5-q-bench-row' + (isLow ? ' is-low' : '')} key={qCode}>
                      <span className="t5-badge info" style={{ flex: 'none' }}>
                        {qCode}
                      </span>
                      <span>{a.teks_pertanyaan}</span>
                      <b>{fNum(a.rata_rata, 2)}</b>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </T5Card>

      <T5Card
        title="Peringkat & Rincian Mata Kuliah per Dosen"
        sub={`${dosenAll.length} baris dosen (${sum.jumlah_dosen_memadai || 0} Memadai, ${dosenAll.length - (sum.jumlah_dosen_memadai || 0)} Indikatif n<5). Klik tombol "Lihat MK" untuk membuka seluruh mata kuliah yang diampu.`}
        action={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <a className="btn soft small" href={exportUrl('hasil_per_dosen', edom.semester)} download>
              <T5Icon name="download" /> CSV Dosen
            </a>
            <a className="btn soft small" href={exportUrl('hasil_per_kelas', edom.semester)} download>
              <T5Icon name="download" /> CSV Kelas
            </a>
          </div>
        }
      >
        <div className="filterbar v71-filters" style={{ marginBottom: 14 }}>
          <label className="v71-search-field">
            <span>Cari nama dosen atau mata kuliah</span>
            <div className="v71-search-input">
              <T5Icon name="search" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Contoh: Rizal, Isnawaty, Deep Learning..."
                aria-label="Cari dosen atau mata kuliah"
              />
            </div>
          </label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter status data">
            <option value="all">Semua status ({dosenAll.length})</option>
            <option value="memadai">Memadai (n≥5)</option>
            <option value="indikatif">Indikatif (n&lt;5)</option>
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan dosen">
            <option value="aktif">Paling aktif (MK &amp; isian)</option>
            <option value="avg_terisi">Rata-rata pertemuan / kelas terpenuhi</option>
            <option value="pertemuan">Total pertemuan terbanyak</option>
            <option value="isian">Total isian terbanyak</option>
            <option value="skor">Skor tertinggi (Memadai)</option>
            <option value="noseragam">Skor tanpa isian seragam</option>
          </select>
          {(search || statusFilter !== 'all' || sortBy !== 'aktif') && (
            <button
              type="button"
              className="btn soft"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setSortBy('aktif');
              }}
            >
              Reset
            </button>
          )}
        </div>

        <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel evaluasi dosen">
          <table>
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Dosen</th>
                <th scope="col">Jml MK</th>
                <th scope="col">Pertemuan</th>
                <th scope="col">Isian</th>
                <th scope="col">Mhs</th>
                <th scope="col">Rata-rata</th>
                <th scope="col">Tanpa Seragam</th>
                <th scope="col">Nilai 5</th>
                <th scope="col">Status Data</th>
                <th scope="col">Predikat</th>
                <th scope="col">Mata Kuliah</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((d) => {
                const isOpen = expanded === d.dosen;
                return (
                  <React.Fragment key={d.dosen}>
                    <tr className={isOpen ? 't5-row-active' : ''}>
                      <td>
                        <RankBadge rank={d.peringkat_aktif} />
                      </td>
                      <td style={{ minWidth: 220 }}>
                        <b>{d.dosen}</b>
                        <small>Terendah: {d.aspek_terendah || '—'}</small>
                      </td>
                      <td>
                        <span className="t5-badge info">{d.jumlah_mk} MK</span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {d.total_pertemuan != null ? (
                          <>
                            <b>{fNum(d.rata_pertemuan_kelas_terisi, 1)} /kls</b>
                            <small>
                              {d.jumlah_kelas_terisi}/{d.jumlah_kelas_perkuliahan} kls · Tot {d.total_pertemuan}
                            </small>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <b>{d.n_isian}</b>
                      </td>
                      <td>{d.n_mahasiswa}</td>
                      <td>
                        <div className="t5-score-cell">
                          <b>{fNum(d.rata_rata, 2)}</b>
                          <div className="t5-mini-bar">
                            <i style={{ width: `${Math.min(100, ((d.rata_rata || 0) / 5) * 100)}%` }} />
                          </div>
                        </div>
                      </td>
                      <td>{fNum(d.rata_rata_tanpa_seragam, 2)}</td>
                      <td>{fPct(d.persen_nilai_5)}</td>
                      <td>
                        <StatusBadge status={d.status_data} />
                      </td>
                      <td>
                        <PredikatBadge predikat={d.predikat} />
                      </td>
                      <td>
                        <button
                          type="button"
                          className={'btn small ' + (isOpen ? 'primary' : 'soft')}
                          onClick={() => setExpanded(isOpen ? null : d.dosen)}
                        >
                          {isOpen ? 'Tutup' : `Lihat ${d.jumlah_mk} MK`}
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="t5-expand-row">
                        <td colSpan={12}>
                          <div className="t5-subtable-wrap">
                            <p className="t5-subtable-title">
                              Seluruh mata kuliah yang diampu: {d.dosen} ({d.jumlah_mk} MK)
                            </p>
                            <table className="t5-subtable">
                              <thead>
                                <tr>
                                  <th>Mata Kuliah</th>
                                  <th>Isian</th>
                                  <th>Mahasiswa</th>
                                  <th>Rata-rata</th>
                                  <th>Tanpa Seragam</th>
                                  <th>Nilai 5</th>
                                  <th>Nilai 1–3</th>
                                  <th>Aspek Terendah</th>
                                  <th>Status Data</th>
                                  <th>Predikat</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(d.daftar_mk || []).map((mk) => (
                                  <tr key={mk.kelas}>
                                    <td>
                                      <b>{mk.mata_kuliah}</b>
                                    </td>
                                    <td>{mk.n_isian}</td>
                                    <td>{mk.n_mahasiswa}</td>
                                    <td>
                                      <b>{fNum(mk.rata_rata, 2)}</b>
                                    </td>
                                    <td>{fNum(mk.rata_rata_tanpa_seragam, 2)}</td>
                                    <td>{fPct(mk.persen_nilai_5)}</td>
                                    <td>{fPct(mk.persen_nilai_1_3)}</td>
                                    <td>{mk.aspek_terendah || '—'}</td>
                                    <td>
                                      <StatusBadge status={mk.status_data} />
                                    </td>
                                    <td>
                                      <PredikatBadge predikat={mk.predikat} />
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {!filtered.length && (
                <tr>
                  <td colSpan={12} className="empty">
                    Tidak ada dosen yang cocok dengan filter pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p className="t5-note-muted">
          <b>Catatan keaktifan &amp; kualitas data:</b> Peringkat <i>Paling Aktif</i> diurutkan berdasarkan jumlah mata
          kuliah yang tercatat pada <code>hasil_per_kelas.csv</code>, lalu total isian evaluasi dan jumlah mahasiswa
          unik. Normalisasi penulisan mengacu pada <code>pemetaan_nama.csv</code> ({mapSum.total_aturan || 0} aturan:{' '}
          {mapSum.varian_dosen || 0} varian dosen &amp; {mapSum.varian_mk || 0} varian mata kuliah). Baris{' '}
          <code>Fid Aksara</code> (n=1, Indikatif) dipertahankan terpisah sesuai file sumber asli{' '}
          <code>hasil_per_dosen.csv</code>.
        </p>
      </T5Card>
    </>
  );
}

function MataKuliahKelasView({ edom }) {
  const [mode, setMode] = React.useState('mk');
  const [q, setQ] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [sortBy, setSortBy] = React.useState('isian');

  const mkRows = edom.mata_kuliah || [];
  const kelasRows = edom.kelas || [];
  const source = mode === 'mk' ? mkRows : kelasRows;

  const filtered = [...source]
    .filter((r) => {
      if (statusFilter === 'memadai' && r.status_data !== 'Memadai') return false;
      if (statusFilter === 'indikatif' && r.status_data === 'Memadai') return false;
      if (!q.trim()) return true;
      const needle = q.toLowerCase();
      return (
        (r.mata_kuliah || '').toLowerCase().includes(needle) ||
        (r.dosen || '').toLowerCase().includes(needle)
      );
    })
    .sort((a, b) => {
      if (sortBy === 'high') return (b.rata_rata || 0) - (a.rata_rata || 0);
      if (sortBy === 'low') return (a.rata_rata || 0) - (b.rata_rata || 0);
      if (sortBy === 'name') return (a.mata_kuliah || '').localeCompare(b.mata_kuliah || '', 'id');
      return (b.n_isian || 0) - (a.n_isian || 0) || (b.rata_rata || 0) - (a.rata_rata || 0);
    });

  return (
    <T5Card
      title={mode === 'mk' ? 'Evaluasi per Mata Kuliah' : 'Evaluasi per Kelas (Mata Kuliah × Dosen)'}
      sub={
        mode === 'mk'
          ? `Sumber: data/hasil_per_mata_kuliah.csv (${mkRows.length} mata kuliah)`
          : `Sumber: data/hasil_per_kelas.csv (${kelasRows.length} pasangan mata kuliah & dosen)`
      }
      action={
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={'btn small ' + (mode === 'mk' ? 'primary' : 'soft')}
            onClick={() => setMode('mk')}
          >
            Per Mata Kuliah ({mkRows.length})
          </button>
          <button
            type="button"
            className={'btn small ' + (mode === 'kelas' ? 'primary' : 'soft')}
            onClick={() => setMode('kelas')}
          >
            Per Kelas ({kelasRows.length})
          </button>
          <a
            className="btn soft small"
            href={exportUrl(mode === 'mk' ? 'hasil_per_mata_kuliah' : 'hasil_per_kelas', edom.semester)}
            download
          >
            <T5Icon name="download" /> CSV
          </a>
        </div>
      }
    >
      <div className="filterbar v71-filters" style={{ marginBottom: 14 }}>
        <label className="v71-search-field">
          <span>{mode === 'mk' ? 'Cari mata kuliah' : 'Cari mata kuliah atau dosen'}</span>
          <div className="v71-search-input">
            <T5Icon name="search" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={mode === 'mk' ? 'Contoh: Machine Learning, Metode Riset...' : 'Contoh: Cloud Computing, Sutardi...'}
              aria-label="Cari mata kuliah atau kelas"
            />
          </div>
        </label>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter status data">
          <option value="all">Semua status</option>
          <option value="memadai">Memadai (n≥5)</option>
          <option value="indikatif">Indikatif (n&lt;5)</option>
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan mata kuliah">
          <option value="isian">Isian terbanyak</option>
          <option value="high">Skor tertinggi</option>
          <option value="low">Skor terendah</option>
          <option value="name">Nama A–Z</option>
        </select>
      </div>

      <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel mata kuliah dan kelas">
        <table>
          <thead>
            <tr>
              <th scope="col">Mata Kuliah</th>
              <th scope="col">{mode === 'mk' ? 'Jml Dosen' : 'Dosen Pengampu'}</th>
              <th scope="col">Isian</th>
              <th scope="col">Mhs</th>
              <th scope="col">Rata-rata</th>
              <th scope="col">Tanpa Seragam</th>
              <th scope="col">Nilai 5</th>
              <th scope="col">Nilai 1–3</th>
              <th scope="col">Status Data</th>
              <th scope="col">Predikat</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r, i) => (
              <tr key={(mode === 'mk' ? r.mata_kuliah : r.kelas) + '_' + i}>
                <td style={{ minWidth: 210 }}>
                  <b>{r.mata_kuliah}</b>
                  <small>Terendah: {r.aspek_terendah || '—'}</small>
                </td>
                <td style={{ minWidth: mode === 'mk' ? 90 : 210 }}>
                  {mode === 'mk' ? <span className="t5-badge info">{r.jumlah_dosen} dosen</span> : r.dosen}
                </td>
                <td>
                  <b>{r.n_isian}</b>
                </td>
                <td>{r.n_mahasiswa}</td>
                <td>
                  <div className="t5-score-cell">
                    <b>{fNum(r.rata_rata, 2)}</b>
                    <div className="t5-mini-bar">
                      <i style={{ width: `${Math.min(100, ((r.rata_rata || 0) / 5) * 100)}%` }} />
                    </div>
                  </div>
                </td>
                <td>{fNum(r.rata_rata_tanpa_seragam, 2)}</td>
                <td>{fPct(r.persen_nilai_5)}</td>
                <td>{fPct(r.persen_nilai_1_3)}</td>
                <td>
                  <StatusBadge status={r.status_data} />
                </td>
                <td>
                  <PredikatBadge predikat={r.predikat} />
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={10} className="empty">
                  Tidak ada data yang cocok dengan filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </T5Card>
  );
}

export function EdomSidebarDropdown({ label = 'Evaluasi EDOM', isActive, activeTab, onSelectTab }) {
  const [open, setOpen] = React.useState(Boolean(isActive));

  React.useEffect(() => {
    if (isActive) setOpen(true);
  }, [isActive]);

  return (
    <div className="t5-dropdown">
      <button
        type="button"
        className={'nav-link t5-dropdown-toggle ' + (isActive ? 'active' : '')}
        aria-expanded={open}
        aria-controls="edom-submenu"
        onClick={() => setOpen((v) => !v)}
      >
        <T5Icon name="bars" />
        <span>{label}</span>
        <svg
          className={'t5-chevron ' + (open ? 'open' : '')}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="t5-submenu" id="edom-submenu" role="group" aria-label="Submenu Evaluasi EDOM">
          {T5_TABS.map(([id, subLabel, ic]) => {
            const subActive = isActive && activeTab === id;
            const href = '/edom?tab=' + id;
            if (onSelectTab) {
              return (
                <a
                  key={id}
                  href={href}
                  className={'t5-sublink ' + (subActive ? 'active' : '')}
                  aria-current={subActive ? 'page' : undefined}
                  onClick={(e) => {
                    if (isActive && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
                      e.preventDefault();
                      onSelectTab(id);
                    }
                  }}
                >
                  <T5Icon name={ic} />
                  <span>{subLabel}</span>
                </a>
              );
            }
            return (
              <a
                key={id}
                href={href}
                className={'t5-sublink ' + (subActive ? 'active' : '')}
                aria-current={subActive ? 'page' : undefined}
              >
                <T5Icon name={ic} />
                <span>{subLabel}</span>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function EdomDashboard({ edom, v6Ready, onTabChange, activeTab, onSemesterChange, onEdomUpdate }) {
  const [internalTab, setInternalTab] = React.useState(() => validT5Tab(activeTab));
  const tab = validT5Tab(activeTab || internalTab);
  const setTab = onTabChange || setInternalTab;
  const activeMeta = T5_TABS.find(([id]) => id === tab) || T5_TABS[0];

  const [aspectQ, setAspectQ] = React.useState('');
  const [aspectSort, setAspectSort] = React.useState('rank');
  const [selectedCluster, setSelectedCluster] = React.useState(null);
  const [commentQ, setCommentQ] = React.useState('');
  const [themeFilter, setThemeFilter] = React.useState('all');
  const [showUpload, setShowUpload] = React.useState(false);

  if (!edom) return <T5Card title="Data EDOM belum termuat" />;

  const sem = edom.semester || '2025.2';
  const semLabel = edom.semester_label || '2025.2 — Semester Genap 2025';
  const semList = edom.available_semesters || [{ code: sem, label: semLabel }];
  const sum = edom.summary || {};
  const aspek = edom.aspek || [];
  const dimensi = edom.dimensi || [];
  const topik = edom.topik || [];
  const tema = edom.tema_keluhan || [];
  const modelInfo = edom.model_info || {};

  const filteredAspek = [...aspek]
    .filter((a) => {
      if (!aspectQ.trim()) return true;
      const needle = aspectQ.toLowerCase();
      return (
        a.pertanyaan.toLowerCase().includes(needle) ||
        a.teks_pertanyaan.toLowerCase().includes(needle)
      );
    })
    .sort((a, b) => {
      if (aspectSort === 'high') return (b.rata_rata || 0) - (a.rata_rata || 0);
      if (aspectSort === 'low') return (a.rata_rata || 0) - (b.rata_rata || 0);
      if (aspectSort === 'lowpct') return (b.persen_nilai_1_3 || 0) - (a.persen_nilai_1_3 || 0);
      return (a.peringkat_aspek || 999) - (b.peringkat_aspek || 999);
    });

  const filteredTopik = topik.filter((t) => {
    if (selectedCluster !== null && t.cluster !== selectedCluster) return false;
    if (!commentQ.trim()) return true;
    const needle = commentQ.toLowerCase();
    const inName = t.nama_topik.toLowerCase().includes(needle);
    const inKw = (t.kata_kunci || []).some((k) => k.toLowerCase().includes(needle));
    const inQuotes = (t.komentar_representatif || []).some((c) => c.komentar.toLowerCase().includes(needle));
    return inName || inKw || inQuotes;
  });

  const filteredTema = tema.filter((t) => {
    if (themeFilter === 'high') return (t.prioritas_tinggi || 0) > 0;
    return true;
  });

  const maxTemaCount = Math.max(1, ...tema.map((t) => t.jumlah_komentar || 0));

  return (
    <>
      <section className="banner v7-banner v7-hero">
        <div className="v7-banner-copy">
          <span className="eyebrow">TOPIK 5 · ANALISIS EDOM · {semLabel.toUpperCase()}</span>
          <h1>Evaluasi Dosen oleh Mahasiswa</h1>
          <p>
            Ringkasan kuantitatif {sum.jumlah_aspek || 15} aspek ({sum.n_responden || 0} jawaban) dan pemetaan topik{' '}
            {sum.jumlah_komentar || 0} komentar mahasiswa menggunakan {modelInfo.algoritma || 'KMeans'}.
          </p>
          <div className="t5-hero-actions">
            {edom.xlsx_available && (
              <a className="btn t5-hero-btn" href={exportUrl('xlsx', sem)} download>
                <T5Icon name="download" /> Unduh Ringkasan Excel
              </a>
            )}
            <button
              type="button"
              className="btn t5-hero-btn-ghost"
              onClick={() => setTab('model')}
            >
              <T5Icon name="database" /> Dataset CSV ({(edom.files || []).filter((f) => f.exists).length}/{(edom.files || []).length})
            </button>
          </div>
        </div>
        <img className="v7-campus" src="/static/campus-uho.webp" alt="Gedung Soleh Solahuddin UHO" />
        <svg className="v7-hero-wave" viewBox="0 0 1000 45" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 39Q125 1 268 22T530 24T820 30L1000 45H0Z" fill="#ffc936" />
          <path d="M0 45Q140 11 295 28T600 23T1000 35V45Z" fill="#65baff" fillOpacity=".85" />
        </svg>
      </section>

      <div className="t5-semester-bar t5-no-print" role="region" aria-label="Pemilihan semester EDOM">
        <div className="t5-semester-left">
          <label htmlFor="t5-sem-select">
            <T5Icon name="clock" /> Periode Semester:
          </label>
          <select
            id="t5-sem-select"
            value={sem}
            onChange={(e) => onSemesterChange && onSemesterChange(e.target.value)}
          >
            {semList.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label} ({item.csv_count ?? '—'}/{item.csv_total ?? 12} CSV)
              </option>
            ))}
          </select>
          <span className="t5-badge info">Aktif: {sem}</span>
        </div>
        <button
          type="button"
          className={'btn small ' + (showUpload ? 'primary' : 'soft')}
          onClick={() => setShowUpload((v) => !v)}
        >
          <T5Icon name="database" /> {showUpload ? 'Tutup Form Upload' : '+ Upload Data Semester'}
        </button>
      </div>

      {showUpload && (
        <SemesterUploadPanel
          currentSemester={sem}
          onSuccess={(newEdom) => {
            if (onEdomUpdate) onEdomUpdate(newEdom);
          }}
          onClose={() => setShowUpload(false)}
        />
      )}

      {!v6Ready && (
        <div className="t5-notice warn" role="status">
          <T5Icon name="info" />
          <div>
            <b>Mode Topik 5 aktif langsung.</b> Data EDOM dari <code>data/</code> sudah tampil penuh tanpa menunggu dataset
            mahasiswa V6 (<code>data_ds_terisi_18-22_v3.csv</code> &amp; <code>data_ds_terisi_23-26_v3.csv</code>).
          </div>
        </div>
      )}

      {edom.missing_files && edom.missing_files.length > 0 && (
        <div className="t5-notice warn" role="alert">
          <T5Icon name="alert" />
          <div>
            File CSV belum ditemukan di <code>data/</code>: {edom.missing_files.join(', ')}.
          </div>
        </div>
      )}

      <div className="stats">
        <T5Stat
          name="Total Jawaban EDOM"
          v={String(sum.n_responden ?? '—')}
          icon="users"
          color="blue"
          sub={`${sum.jumlah_aspek || 0} butir pertanyaan`}
        />
        <T5Stat
          name="Rata-rata Skor"
          v={`${fNum(sum.rata_keseluruhan, 2)} / 5`}
          icon="check"
          color="green"
          sub={`${sum.predikat_keseluruhan || '—'} · ${fPct(sum.rata_persen_4_5)} nilai 4–5`}
        />
        <T5Stat
          name="Komentar Dianalisis"
          v={String(sum.jumlah_komentar ?? '—')}
          icon="message"
          color="blue"
          sub={`${sum.jumlah_topik || 0} klaster topik utama`}
        />
        <T5Stat
          name="Tema Keluhan / Saran"
          v={String(sum.jumlah_tema_keluhan ?? '—')}
          icon="alert"
          color="red"
          sub={`${sum.total_prioritas_tinggi || 0} komentar prioritas tinggi`}
        />
      </div>

      <div className="t5-section-bar" role="status">
        <b>
          <T5Icon name={activeMeta[2]} />
          Sub-menu aktif: {activeMeta[1]}
        </b>
        <small>Pilih bagian lain melalui dropdown Evaluasi EDOM di menu samping.</small>
      </div>

      {tab === 'ringkasan' && (
        <>
          <div className="t5-grid-2">
            <T5Card
              title="Skor Rata-rata per Dimensi"
              sub="Skala Likert 1–5 beserta interval kepercayaan (95% CI)"
            >
              <div className="t5-hbar-list">
                {dimensi.map((d) => {
                  const widthPct = Math.max(0, Math.min(100, ((d.rata_rata || 0) / 5) * 100));
                  return (
                    <div className="t5-hbar-item" key={d.dimensi}>
                      <div className="t5-hbar-head">
                        <b>{d.dimensi}</b>
                        <span>{fNum(d.rata_rata, 2)}</span>
                      </div>
                      <div className="t5-hbar-track" title={`95% CI: ${fNum(d.ci_bawah, 2)} – ${fNum(d.ci_atas, 2)}`}>
                        <div className="t5-hbar-fill" style={{ width: `${widthPct}%` }} />
                      </div>
                      <div className="t5-hbar-sub">
                        Butir {d.butir} · CI 95%: {fNum(d.ci_bawah, 2)}–{fNum(d.ci_atas, 2)} · <b>{d.predikat}</b>
                      </div>
                    </div>
                  );
                })}
              </div>
            </T5Card>

            <T5Card
              title="Distribusi Topik Komentar"
              sub="Klik salah satu klaster untuk melihat komentar representatifnya"
            >
              <DonutChart
                topik={topik}
                selected={selectedCluster}
                onSelect={(cid) => {
                  setSelectedCluster(cid);
                  setTab('topik');
                }}
              />
            </T5Card>
          </div>

          {edom.perkuliahan?.available && (
            <T5Card
              title="Progres Perkuliahan, UTS & UAS (Ganjil 2026/2027)"
              sub={`${edom.perkuliahan.summary.total_pertemuan} pertemuan tatap muka di ${edom.perkuliahan.summary.total_kelas} kelas (${edom.perkuliahan.summary.total_mk} mata kuliah)`}
              action={
                <button type="button" className="btn soft small" onClick={() => setTab('perkuliahan')}>
                  Buka Perkuliahan &amp; Ujian →
                </button>
              }
            >
              <div className="t5-grid-3">
                <div className="t5-highlight info">
                  <span className="t5-highlight-tag">Pertemuan (Off / On)</span>
                  <strong>{edom.perkuliahan.summary.total_pertemuan}</strong>
                  <small>
                    {edom.perkuliahan.summary.total_offline} Offline ({fPct(edom.perkuliahan.summary.persen_offline)}) ·{' '}
                    {edom.perkuliahan.summary.total_online} Online ({fPct(edom.perkuliahan.summary.persen_online)})
                  </small>
                </div>
                <div className="t5-highlight best">
                  <span className="t5-highlight-tag">Sudah UTS</span>
                  <strong>{fPct(edom.perkuliahan.summary.persen_uts)}</strong>
                  <small>
                    {edom.perkuliahan.summary.sudah_uts} / {edom.perkuliahan.summary.total_kelas} kelas selesai
                  </small>
                </div>
                <div className="t5-highlight low">
                  <span className="t5-highlight-tag">Sudah UAS</span>
                  <strong>{fPct(edom.perkuliahan.summary.persen_uas)}</strong>
                  <small>
                    {edom.perkuliahan.summary.sudah_uas} / {edom.perkuliahan.summary.total_kelas} kelas selesai
                  </small>
                </div>
              </div>
            </T5Card>
          )}

          <T5Card
            title="Top 5 Dosen Paling Aktif"
            sub="Berdasarkan jumlah mata kuliah yang diampu (hasil_per_kelas.csv) dan total isian EDOM"
            action={
              <button type="button" className="btn soft small" onClick={() => setTab('dosen')}>
                Lihat semua dosen →
              </button>
            }
          >
            <div className="t5-hbar-list">
              {(edom.dosen || []).slice(0, 5).map((d, idx) => {
                const maxMk = Math.max(1, ...((edom.dosen || []).map((x) => x.jumlah_mk || 0)));
                const w = ((d.jumlah_mk || 0) / maxMk) * 100;
                return (
                  <div className="t5-hbar-item" key={d.dosen}>
                    <div className="t5-hbar-head">
                      <b>
                        <RankBadge rank={idx + 1} /> <span style={{ marginLeft: 6 }}>{d.dosen}</span>
                      </b>
                      <span>
                        {d.jumlah_mk} MK · {d.n_isian} isian
                      </span>
                    </div>
                    <div className="t5-hbar-track">
                      <div className="t5-hbar-fill purple" style={{ width: `${w}%` }} />
                    </div>
                    <div className="t5-hbar-sub">
                      {d.n_mahasiswa} mahasiswa unik · Skor rata-rata {fNum(d.rata_rata, 2)} ({d.predikat}) ·{' '}
                      {d.status_data}
                    </div>
                  </div>
                );
              })}
            </div>
          </T5Card>

          <T5Card
            title="Sorotan Aspek Tertinggi & Terendah"
            sub="Berdasarkan skor rata-rata dari 15 butir evaluasi"
            action={
              <button type="button" className="btn soft small" onClick={() => setTab('aspek')}>
                Lihat semua aspek →
              </button>
            }
          >
            <div className="t5-highlight-grid">
              {sum.aspek_tertinggi && (
                <div className="t5-highlight best">
                  <span className="t5-highlight-tag">Peringkat #{sum.aspek_tertinggi.peringkat_aspek} · Tertinggi ({sum.aspek_tertinggi.pertanyaan})</span>
                  <strong>{fNum(sum.aspek_tertinggi.rata_rata, 2)} / 5,00</strong>
                  <p>{sum.aspek_tertinggi.teks_pertanyaan}</p>
                  <small>
                    {fPct(sum.aspek_tertinggi.persen_nilai_5)} memberi nilai 5 · Nilai 1–3 hanya{' '}
                    {fPct(sum.aspek_tertinggi.persen_nilai_1_3)}
                  </small>
                </div>
              )}
              {sum.aspek_terendah && (
                <div className="t5-highlight low">
                  <span className="t5-highlight-tag">Peringkat #{sum.aspek_terendah.peringkat_aspek} · Perlu Perhatian ({sum.aspek_terendah.pertanyaan})</span>
                  <strong>{fNum(sum.aspek_terendah.rata_rata, 2)} / 5,00</strong>
                  <p>{sum.aspek_terendah.teks_pertanyaan}</p>
                  <small>
                    {fPct(sum.aspek_terendah.persen_nilai_4_5)} memberi nilai 4–5 · Nilai 1–3:{' '}
                    {fPct(sum.aspek_terendah.persen_nilai_1_3)}
                  </small>
                </div>
              )}
            </div>
          </T5Card>

          <T5Card
            title="Tema Saran & Keluhan Prioritas"
            sub={`${sum.total_tema_komentar || 0} komentar terklasifikasi (${sum.total_keluhan || 0} keluhan, ${sum.total_saran || 0} saran)`}
            action={
              <button type="button" className="btn soft small" onClick={() => setTab('keluhan')}>
                Lihat semua tema →
              </button>
            }
          >
            <div className="t5-hbar-list">
              {tema.slice(0, 5).map((t) => {
                const w = ((t.jumlah_komentar || 0) / maxTemaCount) * 100;
                return (
                  <div className="t5-hbar-item" key={t.tema}>
                    <div className="t5-hbar-head">
                      <b>
                        {t.tema}{' '}
                        {t.prioritas_tinggi > 0 && (
                          <span className="t5-badge high" style={{ marginLeft: 6 }}>
                            {t.prioritas_tinggi} prioritas tinggi
                          </span>
                        )}
                      </b>
                      <span>
                        {t.jumlah_komentar} komentar ({fPct(t.persen_dari_komentar)})
                      </span>
                    </div>
                    <div className="t5-hbar-track">
                      <div
                        className={'t5-hbar-fill ' + (t.prioritas_tinggi > 0 ? 'danger' : 'warn')}
                        style={{ width: `${w}%` }}
                      />
                    </div>
                    <div className="t5-hbar-sub">
                      Keluhan: {t.komentar_keluhan} · Saran: {t.komentar_saran} · Rata skor isian:{' '}
                      {fNum(t.rata_skor_isian, 2)}
                    </div>
                  </div>
                );
              })}
            </div>
          </T5Card>
        </>
      )}

      {tab === 'dosen' && <DosenActivityView edom={edom} />}

      {tab === 'perkuliahan' && <PerkuliahanUjianView edom={edom} />}

      {tab === 'matakuliah' && <MataKuliahKelasView edom={edom} />}

      {tab === 'aspek' && (
        <T5Card
          title="Hasil Evaluasi per Aspek (Q1–Q15)"
          sub="Sumber: data/hasil_per_aspek.csv"
          action={
            <a className="btn soft small" href={exportUrl('hasil_per_aspek', sem)} download>
              <T5Icon name="download" /> CSV
            </a>
          }
        >
          <div className="filterbar v71-filters" style={{ marginBottom: 14 }}>
            <label className="v71-search-field">
              <span>Cari butir pertanyaan</span>
              <div className="v71-search-input">
                <T5Icon name="search" />
                <input
                  value={aspectQ}
                  onChange={(e) => setAspectQ(e.target.value)}
                  placeholder="Contoh: Q6, tugas, ujian, RPS..."
                  aria-label="Cari pertanyaan EDOM"
                />
              </div>
            </label>
            <select value={aspectSort} onChange={(e) => setAspectSort(e.target.value)} aria-label="Urutkan aspek">
              <option value="rank">Urut peringkat</option>
              <option value="high">Skor tertinggi</option>
              <option value="low">Skor terendah</option>
              <option value="lowpct">% Nilai 1–3 terbesar</option>
            </select>
            {(aspectQ || aspectSort !== 'rank') && (
              <button
                type="button"
                className="btn soft"
                onClick={() => {
                  setAspectQ('');
                  setAspectSort('rank');
                }}
              >
                Reset
              </button>
            )}
          </div>

          <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel aspek EDOM">
            <table>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Kode</th>
                  <th scope="col">Pertanyaan</th>
                  <th scope="col">Rata-rata</th>
                  <th scope="col">95% CI</th>
                  <th scope="col">SD</th>
                  <th scope="col">Nilai 5</th>
                  <th scope="col">Nilai 4–5</th>
                  <th scope="col">Nilai 1–3</th>
                  <th scope="col">Predikat</th>
                </tr>
              </thead>
              <tbody>
                {filteredAspek.map((a) => (
                  <tr key={a.pertanyaan}>
                    <td>
                      <b>{a.peringkat_aspek}</b>
                    </td>
                    <td>
                      <span className="t5-badge info">{a.pertanyaan}</span>
                    </td>
                    <td style={{ minWidth: 260 }}>{a.teks_pertanyaan}</td>
                    <td>
                      <div className="t5-score-cell">
                        <b>{fNum(a.rata_rata, 2)}</b>
                        <div className="t5-mini-bar">
                          <i style={{ width: `${Math.min(100, ((a.rata_rata || 0) / 5) * 100)}%` }} />
                        </div>
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {fNum(a.ci_bawah, 2)}–{fNum(a.ci_atas, 2)}
                    </td>
                    <td>{fNum(a.sd, 2)}</td>
                    <td>{fPct(a.persen_nilai_5)}</td>
                    <td>{fPct(a.persen_nilai_4_5)}</td>
                    <td>
                      <span className={a.persen_nilai_1_3 >= 7 ? 't5-badge warn' : ''}>
                        {fPct(a.persen_nilai_1_3)}
                      </span>
                    </td>
                    <td>
                      <span className="t5-badge ok">{a.predikat}</span>
                    </td>
                  </tr>
                ))}
                {!filteredAspek.length && (
                  <tr>
                    <td colSpan={10} className="empty">
                      Tidak ada aspek yang sesuai pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </T5Card>
      )}

      {tab === 'topik' && (
        <>
          <T5Card
            title="Filter Topik & Komentar"
            sub="Sumber: data/topik_profil.csv & data/topik_komentar_representatif.csv"
            action={
              <a className="btn soft small" href={exportUrl('topik_profil', sem)} download>
                <T5Icon name="download" /> CSV Profil
              </a>
            }
          >
            <div className="filterbar v71-filters">
              <label className="v71-search-field">
                <span>Cari topik, kata kunci, atau isi komentar</span>
                <div className="v71-search-input">
                  <T5Icon name="search" />
                  <input
                    value={commentQ}
                    onChange={(e) => setCommentQ(e.target.value)}
                    placeholder="Contoh: deep learning, tugas, mudah dipahami..."
                    aria-label="Cari komentar EDOM"
                  />
                </div>
              </label>
              <select
                value={selectedCluster === null ? '' : String(selectedCluster)}
                onChange={(e) => setSelectedCluster(e.target.value === '' ? null : Number(e.target.value))}
                aria-label="Filter klaster topik"
              >
                <option value="">Semua klaster ({topik.length})</option>
                {topik.map((t) => (
                  <option key={t.cluster} value={t.cluster}>
                    Klaster {t.cluster} — {t.nama_topik}
                  </option>
                ))}
              </select>
              {(commentQ || selectedCluster !== null) && (
                <button
                  type="button"
                  className="btn soft"
                  onClick={() => {
                    setCommentQ('');
                    setSelectedCluster(null);
                  }}
                >
                  Tampilkan semua
                </button>
              )}
            </div>
          </T5Card>

          <div className="t5-grid-2">
            {filteredTopik.map((t) => {
              const color = TOPIC_COLORS[t.cluster % TOPIC_COLORS.length];
              return (
                <section
                  className="card v6-card t5-topic-card"
                  style={{ '--t5-color': color }}
                  key={t.cluster}
                >
                  <div className="card-heading">
                    <div>
                      <span className="t5-badge info" style={{ marginBottom: 6 }}>
                        Klaster {t.cluster}
                      </span>
                      <h3>{t.nama_topik}</h3>
                    </div>
                    <strong style={{ fontSize: 22, color }}>{fPct(t.persen)}</strong>
                  </div>

                  <div className="t5-topic-metrics">
                    <div className="t5-topic-metric">
                      <small>Komentar</small>
                      <b>{t.jumlah_komentar}</b>
                    </div>
                    <div className="t5-topic-metric">
                      <small>Rata skor isian</small>
                      <b>{fNum(t.rata_skor_isian, 2)}</b>
                    </div>
                    <div className="t5-topic-metric">
                      <small>Di bawah Sangat Baik</small>
                      <b>{fPct(t.persen_skor_di_bawah_sangat_baik)}</b>
                    </div>
                  </div>

                  <div>
                    <small className="muted" style={{ display: 'block', marginBottom: 6, fontWeight: 600 }}>
                      Kata kunci dominan
                    </small>
                    <div className="t5-tags">
                      {(t.kata_kunci || []).map((kw, idx) => (
                        <span className="t5-tag" key={idx}>
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <small className="muted" style={{ display: 'block', marginBottom: 6, fontWeight: 600 }}>
                      Komentar representatif
                    </small>
                    <div className="t5-quotes">
                      {(t.komentar_representatif || []).map((q) => (
                        <blockquote className="t5-quote" key={q.peringkat}>
                          <small>Contoh #{q.peringkat}</small>
                          “{q.komentar}”
                        </blockquote>
                      ))}
                    </div>
                  </div>
                </section>
              );
            })}
            {!filteredTopik.length && (
              <T5Card title="Tidak ditemukan">
                <p className="muted">Tidak ada klaster topik atau komentar yang cocok dengan filter.</p>
              </T5Card>
            )}
          </div>
        </>
      )}

      {tab === 'keluhan' && (
        <T5Card
          title="Tema Saran & Keluhan Mahasiswa"
          sub="Sumber: data/saran_keluhan_tema.csv"
          action={
            <a className="btn soft small" href={exportUrl('saran_keluhan_tema', sem)} download>
              <T5Icon name="download" /> CSV
            </a>
          }
        >
          <div className="filterbar" style={{ marginBottom: 14 }}>
            <button
              type="button"
              className={'btn small ' + (themeFilter === 'all' ? 'primary' : 'soft')}
              onClick={() => setThemeFilter('all')}
            >
              Semua tema ({tema.length})
            </button>
            <button
              type="button"
              className={'btn small ' + (themeFilter === 'high' ? 'primary' : 'soft')}
              onClick={() => setThemeFilter('high')}
            >
              Prioritas tinggi saja ({tema.filter((t) => (t.prioritas_tinggi || 0) > 0).length})
            </button>
          </div>

          <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel tema saran dan keluhan">
            <table>
              <thead>
                <tr>
                  <th scope="col">Tema</th>
                  <th scope="col">Total</th>
                  <th scope="col">% Komentar</th>
                  <th scope="col">Keluhan</th>
                  <th scope="col">Saran</th>
                  <th scope="col">Prioritas Tinggi</th>
                  <th scope="col">Rata Skor Isian</th>
                </tr>
              </thead>
              <tbody>
                {filteredTema.map((t) => (
                  <tr key={t.tema}>
                    <td style={{ minWidth: 230 }}>
                      <b>{t.tema}</b>
                    </td>
                    <td>{t.jumlah_komentar}</td>
                    <td>{fPct(t.persen_dari_komentar)}</td>
                    <td>{t.komentar_keluhan}</td>
                    <td>{t.komentar_saran}</td>
                    <td>
                      {t.prioritas_tinggi > 0 ? (
                        <span className="t5-badge high">{t.prioritas_tinggi}</span>
                      ) : (
                        <span className="muted">0</span>
                      )}
                    </td>
                    <td>
                      <span className={(t.rata_skor_isian || 0) < 3.5 ? 't5-badge warn' : 't5-badge ok'}>
                        {fNum(t.rata_skor_isian, 2)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="t5-ci-note" style={{ marginTop: 10 }}>
            Catatan: satu komentar dapat memuat keluhan sekaligus saran sehingga jumlah keluhan + saran bisa melebihi total
            komentar unik pada tema tersebut.
          </p>
        </T5Card>
      )}

      {tab === 'model' && (
        <>
          <T5Card
            title="Ringkasan Model Clustering Teks"
            sub="Sumber: data/evaluasi_model.csv"
            action={
              <a className="btn soft small" href={exportUrl('evaluasi_model', sem)} download>
                <T5Icon name="download" /> CSV
              </a>
            }
          >
            <div className="t5-model-kv">
              <div className="t5-kv">
                <small>Model Embedding</small>
                <b>{modelInfo.model_embedding || '—'}</b>
              </div>
              <div className="t5-kv">
                <small>Algoritma</small>
                <b>
                  {modelInfo.algoritma || '—'} (K = {modelInfo.k ?? '—'}, seed = {modelInfo.seed ?? '—'})
                </b>
              </div>
              <div className="t5-kv">
                <small>Jumlah Komentar</small>
                <b>{modelInfo.jumlah_komentar ?? '—'}</b>
              </div>
              <div className="t5-kv">
                <small>Silhouette (Cosine)</small>
                <b>{fNum(modelInfo.silhouette_cosine, 4)}</b>
              </div>
              <div className="t5-kv">
                <small>Rata-rata ARI Antar Seed</small>
                <b>{fNum(modelInfo.ari_rata_rata_antar_seed, 4)}</b>
              </div>
              <div className="t5-kv">
                <small>Status Stabilitas</small>
                <b>{(modelInfo.ari_rata_rata_antar_seed || 0) >= 0.85 ? 'Sangat Stabil' : 'Cukup Stabil'}</b>
              </div>
            </div>
          </T5Card>

          <div className="t5-grid-2">
            <T5Card
              title="Sensitivitas Jumlah Klaster (K = 2–8)"
              sub="Perbandingan skor Silhouette cosine; K=4 dipilih sebagai model final"
            >
              <SensitivityChart rows={edom.sensitivitas_k || []} />
            </T5Card>

            <T5Card
              title="Stabilitas Klaster Antar Seed (ARI)"
              sub="Uji konsistensi terhadap model final pada 5 random seed berbeda"
            >
              <SeedStabilityChart rows={edom.stabilitas_seed || []} />
            </T5Card>
          </div>

          <T5Card
            title="Daftar File Dataset Topik 5 (data/)"
            sub="Semua file CSV yang terbaca langsung oleh dashboard ini"
          >
            <div className="t5-file-grid">
              {(edom.files || []).map((f) => (
                <div className="t5-file-item" key={f.key}>
                  <div>
                    <b>{f.filename}</b>
                    <small>{f.exists ? 'Tersedia & terbaca' : 'Belum ditemukan di folder data/'}</small>
                  </div>
                  {f.exists ? (
                    <a className="btn soft small" href={exportUrl(f.key, sem)} download>
                      <T5Icon name="download" /> Unduh
                    </a>
                  ) : (
                    <span className="t5-badge high">Hilang</span>
                  )}
                </div>
              ))}
              <div className="t5-file-item">
                <div>
                  <b>{edom.xlsx_filename || 'ringkasan_EDOM_agregat.xlsx'}</b>
                  <small>{edom.xlsx_available ? 'File Excel tersedia' : 'Belum ditemukan'}</small>
                </div>
                {edom.xlsx_available ? (
                  <a className="btn soft small" href={exportUrl('xlsx', sem)} download>
                    <T5Icon name="download" /> Unduh
                  </a>
                ) : (
                  <span className="t5-badge warn">Opsional</span>
                )}
              </div>
              {edom.perkuliahan?.filename && (
                <div className="t5-file-item">
                  <div>
                    <b>{edom.perkuliahan.filename}</b>
                    <small>{edom.perkuliahan.available ? 'File Excel perkuliahan terbaca' : 'Belum ditemukan'}</small>
                  </div>
                  {edom.perkuliahan.available ? (
                    <a className="btn soft small" href={exportUrl('perkuliahan_xlsx', sem)} download>
                      <T5Icon name="download" /> Unduh
                    </a>
                  ) : (
                    <span className="t5-badge warn">Opsional</span>
                  )}
                </div>
              )}
            </div>
          </T5Card>

          <SemesterUploadPanel
            currentSemester={sem}
            onSuccess={(newEdom) => {
              if (onEdomUpdate) onEdomUpdate(newEdom);
            }}
          />
        </>
      )}

      {tab === 'laporan' && <LaporanAiView edom={edom} onJump={setTab} />}
    </>
  );
}

function LaporanAiView({ edom, onJump }) {
  const [focus, setFocus] = React.useState('all');
  const [copied, setCopied] = React.useState(false);
  const [showMd, setShowMd] = React.useState(false);

  const lap = edom.laporan_ai;
  if (!lap) {
    return (
      <T5Card title="Laporan AI">
        <p className="muted">Ringkasan laporan belum tersedia.</p>
      </T5Card>
    );
  }

  const execSummary = lap.executive_summary || [];
  const sections = (lap.sections || []).filter((s) => focus === 'all' || s.id === focus);
  const recs = lap.recommendations || [];

  const copyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(lap.markdown || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setShowMd(true);
    }
  };

  const sectionJump = {
    kuantitatif: ['aspek', 'Buka Aspek Q1–Q15 →'],
    dosen: ['dosen', 'Buka Evaluasi Dosen →'],
    perkuliahan: ['perkuliahan', 'Buka Perkuliahan & Ujian →'],
    kualitatif: ['topik', 'Buka Topik Komentar →'],
    model: ['model', 'Buka Evaluasi Model →'],
  };

  return (
    <>
      <T5Card
        title="Laporan AI — Rekapitulasi Menyeluruh EDOM"
        sub="Sintesis otomatis dari seluruh data EDOM, komentar mahasiswa, clustering topik, dan realisasi perkuliahan"
        action={
          <div className="t5-no-print" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn soft small" onClick={copyMarkdown}>
              <T5Icon name="file" /> {copied ? 'Tersalin!' : 'Salin Laporan'}
            </button>
            <a className="btn soft small" href={exportUrl('laporan_ai', edom.semester)} download={`laporan_ai_edom_${edom.semester || '2025.2'}.md`}>
              <T5Icon name="download" /> Unduh (.md)
            </a>
            <button type="button" className="btn primary small" onClick={() => window.print()}>
              <T5Icon name="file" /> Cetak / PDF
            </button>
          </div>
        }
      >
        <div className="t5-ai-hero">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="t5-badge info">Ringkasan Eksekutif</span>
            <small className="muted">Disusun langsung dari 12 CSV EDOM &amp; Excel Perkuliahan (lokal, tanpa API eksternal)</small>
          </div>
          {execSummary.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>

        <div className="filterbar t5-no-print" style={{ marginTop: 14 }}>
          {[
            ['all', 'Semua Bagian'],
            ...(lap.sections || []).map((s) => [s.id, s.title.replace(/^\d+\.\s*/, '')]),
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={'btn small ' + (focus === id ? 'primary' : 'soft')}
              onClick={() => setFocus(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </T5Card>

      <div className="t5-grid-2">
        {sections.map((sec) => {
          const jump = sectionJump[sec.id];
          return (
            <T5Card
              key={sec.id}
              cls="t5-ai-section"
              title={sec.title}
              action={
                <span className="t5-badge ok">{sec.badge}</span>
              }
            >
              <ul className="t5-ai-bullets">
                {(sec.bullets || []).map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
              {jump && onJump && (
                <div className="t5-no-print" style={{ marginTop: 4 }}>
                  <button type="button" className="btn soft small" onClick={() => onJump(jump[0])}>
                    {jump[1]}
                  </button>
                </div>
              )}
            </T5Card>
          );
        })}
      </div>

      <T5Card
        title="Rekomendasi Tindak Lanjut Prioritas"
        sub="Disarikan dari skor aspek terendah, tema keluhan prioritas tinggi, dan audit kelas"
      >
        <div className="t5-rec-list">
          {recs.map((r, i) => (
            <div className="t5-rec-item" key={i}>
              <span className={'t5-badge ' + (r.prioritas === 'Tinggi' ? 'high' : 'warn')}>
                {r.prioritas}
              </span>
              <div>
                <b>{r.bidang}</b>
                <p>{r.aksi}</p>
              </div>
            </div>
          ))}
        </div>
      </T5Card>

      <T5Card
        cls="t5-no-print"
        title="Format Teks / Markdown Siap Salin"
        sub="Cocok untuk ditempel langsung ke laporan Word, dokumen evaluasi prodi, atau presentasi"
        action={
          <button type="button" className="btn soft small" onClick={() => setShowMd((v) => !v)}>
            {showMd ? 'Sembunyikan' : 'Tampilkan Teks'}
          </button>
        }
      >
        {showMd ? (
          <pre className="t5-md-preview">{lap.markdown}</pre>
        ) : (
          <p className="muted" style={{ margin: 0 }}>
            Klik <b>Tampilkan Teks</b> untuk melihat pratinjau Markdown, atau gunakan tombol <b>Salin Laporan</b> /{' '}
            <b>Unduh (.md)</b> di atas.
          </p>
        )}
      </T5Card>
    </>
  );
}

export function EdomStandaloneShell({ app, d, activeTab, onSelectTab, onSemesterChange, onEdomUpdate }) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobile, setMobile] = React.useState(false);
  const tab = validT5Tab(activeTab || d.edom_tab);
  const activeMeta = T5_TABS.find(([id]) => id === tab) || T5_TABS[0];

  const handleSelect = (id) => {
    setMobile(false);
    if (onSelectTab) {
      onSelectTab(id);
    }
  };

  const navList = d.nav && d.nav.length
    ? d.nav
    : [
      ['dashboard', 'Dashboard Admin', 'dashboard'],
      ['dosen', 'Dosen PA', 'users'],
      ['mahasiswa', 'Seluruh Mahasiswa', 'users'],
      ['monitoring', 'Monitoring Akademik', 'chart'],
      ['prediksi', 'Prediksi Kelulusan', 'cap'],
      ['edom', 'Evaluasi EDOM', 'bars'],
      ['peringatan', 'Peringatan Dini', 'bell'],
      ['bimbingan', 'Pemantauan Bimbingan', 'message'],
      ['laporan', 'Laporan', 'file'],
      ['pengguna', 'Manajemen Pengguna', 'users'],
      ['pengaturan', 'Pengaturan', 'settings'],
    ];

  const groups = [
    ['UTAMA', ['dashboard']],
    ['AKADEMIK', ['dosen', 'mahasiswa', 'profil', 'monitoring', 'nilai', 'prediksi', 'edom']],
    ['PENDAMPINGAN', ['peringatan', 'bimbingan']],
    ['ADMINISTRASI', ['laporan', 'pengguna', 'pengaturan']],
  ];

  return (
    <>
      <a className="v71-skip" href="#main-content">
        Lewati ke konten utama
      </a>
      <div className={'app-shell t5-shell ' + (collapsed ? 'collapsed ' : '') + (mobile ? 'mobile-open' : '')}>
        <aside className="sidebar" id="sidebar">
          <a href="/">
            <div className="brand">
              <img src="/static/logo.webp" alt="Logo TI UHO" />
              <span>
                Sistem Monitoring Mahasiswa
                <small>Teknik Informatika UHO</small>
              </span>
            </div>
          </a>
          <div className="portal-label">
            <T5Icon name="home" />
            Portal Akademik
          </div>
          <nav aria-label="Menu utama">
            {groups.map(([title, keys]) => {
              const links = navList.filter(([p]) => keys.includes(p));
              return links.length ? (
                <div className="v71-nav-group" key={title}>
                  <span className="nav-label">{title}</span>
                  {links.map(([p, l, ic]) =>
                    p === 'edom' ? (
                      <EdomSidebarDropdown
                        key={p}
                        label={l}
                        isActive={true}
                        activeTab={tab}
                        onSelectTab={handleSelect}
                      />
                    ) : (
                      <a key={p} className="nav-link" href={'/' + p}>
                        <T5Icon name={ic} />
                        <span>{l}</span>
                      </a>
                    )
                  )}
                </div>
              ) : null;
            })}
          </nav>
          <div className="sidebar-bottom">
            <a className="help-panel" href="/login">
              <T5Icon name="lock" />
              <span>Halaman Login Portal →</span>
            </a>
          </div>
        </aside>
        <div className="main-shell">
          <header className="topbar">
            <button
              className="icon-button menu-toggle"
              aria-label="Buka atau tutup menu navigasi"
              aria-controls="sidebar"
              onClick={() =>
                matchMedia('(max-width:820px)').matches
                  ? setMobile((v) => !v)
                  : setCollapsed((v) => !v)
              }
            >
              <T5Icon name="menu" />
            </button>
            <span className="crumb">
              Portal Akademik / Evaluasi EDOM / <b>{activeMeta[1]}</b>
            </span>
            <div className="top-actions">
              {d.edom?.xlsx_available && (
                <a className="btn soft small" href={exportUrl('xlsx', d.edom?.semester)} download>
                  <T5Icon name="download" /> Excel
                </a>
              )}
              <a className="btn primary small" href="/login">
                <T5Icon name="lock" /> Masuk Portal
              </a>
            </div>
          </header>
          <main id="main-content" tabIndex={-1} className="content v61-page">
            <EdomDashboard
              edom={d.edom}
              v6Ready={d.v6_ready}
              activeTab={tab}
              onTabChange={handleSelect}
              onSemesterChange={onSemesterChange}
              onEdomUpdate={onEdomUpdate}
            />
            <footer className="page-footer">
              Sistem Monitoring Mahasiswa Teknik Informatika UHO · Topik 5 (EDOM)
            </footer>
          </main>
        </div>
      </div>
      <div
        className={'mobile-backdrop ' + (mobile ? 'v61-backdrop-open' : '')}
        onClick={() => setMobile(false)}
      />
    </>
  );
}
