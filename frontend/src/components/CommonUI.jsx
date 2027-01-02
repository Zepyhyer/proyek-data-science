import React from 'react';
import { LOW, OVERDUE, PENDING, RISK, url } from '../lib/formatters.js';

// V6.1: a single motion preference for CSS and JS; OS reduced motion takes precedence.
export const MOTION_KEY = 'monitor-v61-motion';
export const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
export const motionPreference = () => { try { return localStorage.getItem(MOTION_KEY) !== 'off'; } catch { return true; } };

export function syncMotion(enabled) {
  const active = enabled && !motionMedia.matches;
  document.documentElement.classList.toggle('motion-on', active);
  document.documentElement.classList.toggle('v6-reduce', !active);
  window.dispatchEvent(new Event('v61-motion'));
}

export const motionActive = () => document.documentElement.classList.contains('motion-on') && !motionMedia.matches;
syncMotion(motionPreference());

// Only animate numeric display, never the underlying value or accessible label.
export class MotionNumber extends React.Component {
  constructor(props) {
    super(props);
    this.state = { display: null, source: null };
    this.el = null;
  }

  componentDidMount() {
    window.addEventListener('v61-motion', this.refresh);
    this.start();
  }

  componentDidUpdate(prev) {
    if (prev.value !== this.props.value) this.start();
  }

  componentWillUnmount() {
    clearInterval(this.workflowTimer);
    window.removeEventListener('v61-motion', this.refresh);
    this.stop();
  }

  stop = () => {
    cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
  };

  refresh = () => {
    this.stop();
    this.setState({ display: null, source: null });
  };

  start = () => {
    this.stop();
    const value = this.props.value;
    const text = String(value ?? '—');
    const match = text.match(/^(-?\d+(?:[.,]\d+)?)(%)?$/);
    if (!motionActive() || !match) {
      this.refresh();
      return;
    }
    const target = Number(match[1].replace(',', '.'));
    if (!Number.isFinite(target) || target === 0) {
      this.refresh();
      return;
    }
    const decimals = typeof value === 'number'
      ? (Number.isInteger(value) ? 0 : Math.min(3, (text.split('.')[1] || '').length))
      : (match[1].split(/[.,]/)[1] || '').length;
    const run = () => {
      if (!motionActive()) return;
      let begin;
      const tick = now => {
        if (!motionActive()) {
          this.refresh();
          return;
        }
        if (begin === undefined) begin = now;
        const progress = Math.min(1, (now - begin) / 850);
        const n = target * (1 - Math.pow(1 - progress, 3));
        this.setState({
          source: value,
          display: progress === 1
            ? null
            : n.toLocaleString('id-ID', { useGrouping: false, minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + (match[2] || ''),
        });
        if (progress < 1) this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    };
    if ('IntersectionObserver' in window && this.el) {
      this.observer = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) {
          this.observer.disconnect();
          run();
        }
      }, { threshold: 0.15 });
      this.observer.observe(this.el);
    } else {
      run();
    }
  };

  render() {
    const value = this.props.value ?? '—';
    return (
      <span className="v61-number" ref={el => { this.el = el; }}>
        <span className="v61-number-visual" aria-hidden="true">
          {this.state.source === this.props.value && this.state.display !== null ? this.state.display : value}
        </span>
        <span className="v61-number-exact">{value}</span>
      </span>
    );
  }
}

export function MotionToggle({ app, compact = false }) {
  const enabled = app.state.motion && !app.state.reduced;
  return (
    <button
      type="button"
      className={'motion-toggle v61-toggle' + (compact ? ' v8-motion-compact' : '')}
      aria-label={enabled ? 'Matikan animasi' : 'Aktifkan animasi'}
      aria-pressed={enabled}
      disabled={app.state.reduced}
      title={app.state.reduced ? 'Animasi dimatikan oleh pengaturan aksesibilitas perangkat' : (enabled ? 'Animasi UI aktif · Klik untuk kurangi' : 'Animasi UI nonaktif · Klik untuk aktifkan')}
      onClick={() => app.setState(st => ({ motion: !st.motion }), app.motion)}
    >
      <span aria-hidden="true">{enabled ? '✦' : '○'}</span>
      <span className="motion-label">{compact ? 'Animasi' : ('Animasi ' + (enabled ? 'aktif' : 'nonaktif'))}</span>
    </button>
  );
}

export function Loader3D({ overlay = false, compact = false }) {
  const scene = (
    <div className={'v3d-scene' + (compact ? ' is-compact' : '')} aria-hidden="true">
      <div className="v3d-orbit v3d-orbit-a" />
      <div className="v3d-orbit v3d-orbit-b" />
      <div className="v3d-cube">
        <span className="v3d-face v3d-front" />
        <span className="v3d-face v3d-back" />
        <span className="v3d-face v3d-right" />
        <span className="v3d-face v3d-left" />
        <span className="v3d-face v3d-top" />
        <span className="v3d-face v3d-bottom" />
      </div>
      <div className="v3d-core" />
      <div className="v3d-shadow" />
    </div>
  );
  if (overlay) {
    return (
      <div className="v3d-overlay" role="status" aria-label="Memuat">
        <div className="v3d-overlay-card">{scene}</div>
      </div>
    );
  }
  return (
    <div className={'v3d-stage' + (compact ? ' is-compact' : '')} role="status" aria-label="Memuat">
      {scene}
    </div>
  );
}

export function Loading({ compact = false }) {
  return <Loader3D compact={compact} />;
}

export class AssistantHistory extends React.Component {
  scroll = () => { if (this.el) this.el.scrollTop = this.el.scrollHeight; };
  componentDidMount() { this.scroll(); }
  componentDidUpdate(prev) { if (prev.messages !== this.props.messages || prev.busy !== this.props.busy) this.scroll(); }
  render() {
    return (
      <div className="v6-ai-history" ref={el => { this.el = el; }} aria-live="polite" aria-busy={!!this.props.busy}>
        {this.props.children}
      </div>
    );
  }
}

export function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <use href={'/static/icons-v6.svg#' + name} />
    </svg>
  );
}

export function Brand() {
  return (
    <div className="brand">
      <img src="/static/logo.webp" alt="Logo TI UHO" />
      <span>Sistem Cerdas Akademik<small>Teknik Informatika UHO</small></span>
    </div>
  );
}

export function Banner({
  title,
  sub = 'Monitoring akademik dan pendampingan mahasiswa.',
  role = 'PORTAL AKADEMIK',
  hero = false,
  heroImg = '/static/campus-uho.webp',
  heroAlt = 'Gedung Soleh Solahuddin UHO',
  heroCls = '',
}) {
  return (
    <section className={'banner v7-banner ' + (hero ? 'v7-hero' : 'v7-subhero') + (heroCls ? ' ' + heroCls : '')}>
      <div className="v7-banner-copy">
        {role && <span className="eyebrow">{role}</span>}
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {hero && (
        <>
          <img className="v7-campus" src={heroImg} alt={heroAlt} />
          <svg className="v7-hero-wave" viewBox="0 0 1000 45" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 39Q125 1 268 22T530 24T820 30L1000 45H0Z" fill="#ffc936" />
            <path d="M0 45Q140 11 295 28T600 23T1000 35V45Z" fill="#65baff" fillOpacity=".85" />
          </svg>
        </>
      )}
    </section>
  );
}

export function Card({ title, sub, action, children, cls = '' }) {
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

export function Stat({ name, v, icon = 'chart', color = 'blue', sub, onClick, href, title }) {
  const interactive = typeof onClick === 'function';
  const content = (
    <>
      <span className={'stat-icon ' + color}><Icon name={icon} /></span>
      <div className="v7-stat-copy">
        <b>{name}</b>
        <strong className={color + '-text'}><MotionNumber value={v} /></strong>
        {sub && <small>{sub}</small>}
      </div>
      <svg className="v7-stat-wave" viewBox="0 0 160 50" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 50Q60 46 95 23T160 4V50Z" fill="currentColor" opacity=".10" />
        <path d="M40 50Q105 41 128 24T160 17V50Z" fill="currentColor" opacity=".12" />
      </svg>
    </>
  );
  if (href) {
    return (
      <a
        href={href}
        className={'stat card v6-card v7-stat v7-stat-' + color + ' v8-action-stat'}
        title={title || 'Klik untuk melihat data ' + name}
      >
        {content}
      </a>
    );
  }
  return (
    <div
      className={'stat card v6-card v7-stat v7-stat-' + color + (interactive ? ' v71-stat-clickable' : '')}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      title={title || (interactive ? 'Klik untuk melihat daftar rinci ' + name : undefined)}
      onClick={onClick}
      onKeyDown={interactive ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(e); } } : undefined}
    >
      {content}
    </div>
  );
}

export function Pill({ s }) {
  const label = ({
    [RISK]: 'Telat Lulus',
    [OVERDUE]: 'Telat Lulus',
    [LOW]: 'Tepat Waktu',
    [PENDING]: 'Belum Diprediksi',
    'Lulus (data simulasi)': 'Lulus',
    'DO (data simulasi)': 'DO',
  })[s] || s;
  return (
    <span className={'pill ' + (['Telat Lulus', 'DO', 'Ditolak', 'Perlu perbaikan', 'Dibatalkan'].includes(label) ? 'danger' : ['Tepat Waktu', 'Lulus', 'Disetujui', 'Dikonfirmasi', 'Selesai', 'Terverifikasi', 'Disetujui Kajur'].includes(label) ? 'success' : 'pending')}>
      {label || '—'}
    </span>
  );
}

export function Info({ children, label = 'Penjelasan' }) {
  return (
    <details className="v71-info">
      <summary aria-label={label} title={label}><Icon name="info" /></summary>
      <div className="v71-info-text">{children}</div>
    </details>
  );
}

export function Table({ head, rows, cls = '' }) {
  return (
    <div className={'table-scroll v71-table' + (cls ? ' ' + cls : '')} tabIndex="0" role="region" aria-label="Tabel data, geser jika diperlukan">
      <table>
        <thead>
          <tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>) : <tr><td colSpan={head.length} className="empty">Tidak ada data yang sesuai.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export const FIELD_LABEL = {
  year: 'Angkatan',
  advisor: 'Dosen PA',
  sem: 'Semester',
  condition: 'Perubahan IPS',
  status: 'Status',
  sort: 'Urutan',
  state: 'Status pendampingan',
  nim: 'Mahasiswa',
  topic: 'Layanan',
  cohort: 'Angkatan',
  priority: 'Prioritas',
  type: 'Jenis',
  review: 'Status verifikasi',
  semester: 'Semester',
  rec: 'Rekomendasi',
  sumber: 'Sumber',
  tahun: 'Tahun',
  jenjang: 'Jenjang',
  tingkat: 'Tingkat',
};

export function Select({ name, options, value, all, onChange, autoSubmit }) {
  const handleChange = e => {
    if (onChange) onChange(e);
    else if (autoSubmit) e.currentTarget.form?.requestSubmit();
  };
  return (
    <select
      key={name + '-' + String(value ?? '')}
      name={name}
      defaultValue={value ?? ''}
      onChange={(onChange || autoSubmit) ? handleChange : undefined}
      aria-label={FIELD_LABEL[name] || name}
    >
      {all && <option value="">{all}</option>}
      {options.map(o => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

export function Form({ app, d, action, confirm, confirmTitle, confirmLabel, children, cls = 'inline-form', method = 'post' }) {
  return (
    <form
      className={cls}
      onSubmit={e => {
        e.preventDefault();
        const el = e.currentTarget;
        const goSubmit = () => {
          const form = new FormData(el);
          if (method === 'get') {
            app.go(url(action, Object.fromEntries(form)));
            return;
          }
          app.submit(action, form);
        };
        if (confirm) {
          if (app?.askConfirm) {
            app.askConfirm(confirm, goSubmit, { title: confirmTitle, confirmLabel });
            return;
          }
          if (!window.confirm(confirm)) return;
        }
        goSubmit();
      }}
    >
      {method === 'post' && <input type="hidden" name="csrf" value={d.csrf} />}
      {children}
    </form>
  );
}

export function PageJump({ page, pages, onJump }) {
  const [val, setVal] = React.useState(String(page));
  React.useEffect(() => {
    setVal(String(page));
  }, [page]);
  if (pages <= 1) return null;
  const submit = e => {
    e.preventDefault();
    const n = parseInt(String(val || '').trim(), 10);
    if (!Number.isFinite(n)) {
      setVal(String(page));
      return;
    }
    const clamped = Math.min(pages, Math.max(1, n));
    setVal(String(clamped));
    if (clamped !== page) onJump(clamped);
  };
  return (
    <form className="v71-page-jump" onSubmit={submit} aria-label="Lompat ke halaman tertentu">
      <label className="v71-page-jump-label">
        <span>Ke hal.</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={pages}
          value={val}
          onChange={e => setVal(e.target.value)}
          onFocus={e => e.target.select()}
          aria-label={'Masukkan nomor halaman 1 sampai ' + pages}
          placeholder={'1–' + pages}
        />
      </label>
      <button type="submit" className="v71-page-btn v71-page-jump-btn" title={'Pindah ke halaman (1–' + pages + ')'}>
        Buka
      </button>
    </form>
  );
}

export function Paging({ d }) {
  const n = Math.max(1, Number(d.pages) || 1);
  const p = Math.min(n, Math.max(1, Number(d.pg) || 1));
  if (n <= 1) return null;
  const numbers = [...new Set([1, ...Array.from({ length: 5 }, (_, i) => p + i - 2).filter(i => i > 0 && i <= n), n])].sort((a, b) => a - b);
  const href = i => url('/' + d.page, { ...d.query, p: i });
  const jumpTo = target => {
    const dest = href(target);
    history.pushState(null, '', dest);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };
  return (
    <nav className="pagination v71-pagination" aria-label="Navigasi halaman">
      <small>Halaman <b>{p}</b> dari {n}</small>
      <div className="v71-page-controls">
        <div className="v71-page-links">
          {p > 1 ? <a className="v71-page-btn" href={href(p - 1)} aria-label="Halaman sebelumnya">‹</a> : <span className="v71-page-btn disabled" aria-disabled="true">‹</span>}
          {numbers.map((i, k) => (
            <React.Fragment key={i}>
              {k > 0 && i - numbers[k - 1] > 1 && <span className="v71-page-gap">…</span>}
              <a className={'v71-page-btn ' + (i === p ? 'current' : '')} href={href(i)} aria-label={'Halaman ' + i} aria-current={i === p ? 'page' : undefined}>{i}</a>
            </React.Fragment>
          ))}
          {p < n ? <a className="v71-page-btn" href={href(p + 1)} aria-label="Halaman berikutnya">›</a> : <span className="v71-page-btn disabled" aria-disabled="true">›</span>}
        </div>
        <PageJump page={p} pages={n} onJump={jumpTo} />
      </div>
    </nav>
  );
}
