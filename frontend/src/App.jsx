import './features/tugas_akhir/tugas_akhir.css';
import React from 'react';
import {
  TOPIC1_PAGES,
  TOPIC4_PAGES,
  ROLE,
  fmt,
  url,
  assistantSuggestions,
} from './lib/formatters.js';
import {
  MOTION_KEY,
  motionMedia,
  motionPreference,
  syncMotion,
  MotionToggle,
  Loading,
  AssistantHistory,
  Icon,
  Brand,
  Banner,
  Card,
  Stat,
  Table,
  Info,
  Select,
  Form,
  Paging,
} from './components/CommonUI.jsx';
import { Navigation, findNavGroup } from './components/Navigation.jsx';
import { Login } from './features/auth/LoginPage.jsx';
import {
  Predict,
  Graph,
  StudentTable,
  Filters,
  Stats,
  Overview,
  Rank,
  Directory,
  Risk,
  ManualPredict,
  Semester,
  Notes,
  NoteForm,
  TopicCards,
  Alerts,
  ActionFocus,
  CohortReportTable,
  RiskBreakdownCard,
  ManageStudentsPanel,
  EditAcademicPanel,
  ProfileAchievements,
  Profile,
  Profile360,
  ProfileEdit,
  Achievements,
} from './features/akademik/index.jsx';
import {
  Reminder,
  PA,
  Mentoring,
  Confirmations,
  OptimasiPaView,
} from './features/bimbingan/index.jsx';
import {
  Password,
  Accounts,
  Audit,
  Guide,
  AuditMetodologiPage,
} from './features/administrasi/AdminViews.jsx';

const Topic1Pages = React.lazy(() => import('./features/tugas_akhir/index.jsx').then(m => ({ default: m.Topic1Pages })));
const Topic3Pages = React.lazy(() => import('./features/minat_prestasi/index.jsx').then(m => ({ default: m.Topic3Pages })));
const MabaFormPage = React.lazy(() => import('./features/minat_prestasi/index.jsx').then(m => ({ default: m.MabaFormPage })));
const MinatBimbinganView = React.lazy(() => import('./features/minat_prestasi/index.jsx').then(m => ({ default: m.MinatBimbinganView })));
const Topic4Pages = React.lazy(() => import('./features/riset/index.jsx').then(m => ({ default: m.Topic4Pages })));
const IntegratedEdom = React.lazy(() => import('./features/edom/index.jsx').then(m => ({ default: m.IntegratedEdom })));
const EdomPortalPages = React.lazy(() => import('./features/edom/index.jsx').then(m => ({ default: m.EdomPortalPages })));

syncMotion(motionPreference());

class PageErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err) {
    return { err };
  }
  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.err) {
      this.setState({ err: null });
    }
  }
  render() {
    if (this.state.err) {
      return (
        <Card title="Halaman gagal ditampilkan" sub="Terjadi kesalahan saat merender tampilan ini.">
          <div className="error" role="alert">{String(this.state.err?.message || this.state.err)}</div>
          <div className="inline-form" style={{ marginTop: 12 }}>
            <a className="btn primary" href="/dashboard">Kembali ke Beranda</a>
            <button type="button" className="btn soft" onClick={() => location.reload()}>Muat ulang halaman</button>
          </div>
        </Card>
      );
    }
    return this.props.children;
  }
}

function Pages({ app, d }) {
  const ui = { Card, Stat, Table, Icon, Banner, Info, Select, Form, Paging, Brand, fmt, url };
  if (d.page === 'maba-form') return <React.Suspense fallback={<Card title="Memuat formulir…" />}><MabaFormPage app={app} d={d} ui={ui} /></React.Suspense>;
  if (TOPIC1_PAGES.includes(d.page)) return <React.Suspense fallback={<Card title="Memuat modul Tugas Akhir…" />}><Topic1Pages app={app} d={d} ui={ui} /></React.Suspense>;
  if (TOPIC4_PAGES.includes(d.page)) return <React.Suspense fallback={<Card title="Memuat modul Riset…" />}><Topic4Pages d={d} /></React.Suspense>;
  if (d.page === 'edom') return <React.Suspense fallback={<Card title="Memuat Rekap EDOM…" />}><IntegratedEdom app={app} d={d} ui={ui} /></React.Suspense>;
  if (['edom-isi', 'edom-saya', 'edom-kelola', 'minat-bimbingan', 'optimasi-pa'].includes(d.page)) {
    return (
      <>
        <Banner title={d.title} sub="Sistem Informasi Akademik Terpadu TI UHO" />
        <React.Suspense fallback={<Card title="Memuat layanan…" />}>
          {['edom-isi', 'edom-saya', 'edom-kelola'].includes(d.page) ? (
            <EdomPortalPages app={app} d={d} ui={ui} />
          ) : d.page === 'minat-bimbingan' ? (
            <MinatBimbinganView d={d} ui={ui} />
          ) : (
            <OptimasiPaView app={app} d={d} ui={ui} />
          )}
        </React.Suspense>
      </>
    );
  }
  if (['minat-bakat', 'minat-simulasi', 'prestasi-detail', 'minat-saya', 'prestasi-saya', 'beasiswa', 'beasiswa-saya'].includes(d.page)) {
    return (
      <>
        <Banner title={d.title} sub="Pemetaan minat, bakat, prestasi, dan beasiswa mahasiswa" role="MINAT & PRESTASI" />
        <React.Suspense fallback={<Card title="Memuat layanan…" />}><Topic3Pages app={app} d={d} ui={ui} /></React.Suspense>
      </>
    );
  }
  let p = d.page, s = d.s, admin = ['admin', 'kajur'].includes(d.u.role), student = d.u.role === 'mahasiswa';
  const banner = (
    <Banner
      title={p === 'dashboard' ? (admin ? (d.u.role === 'kajur' ? 'Selamat datang, Ketua Jurusan!' : 'Selamat datang, Administrator!') : student ? 'Selamat datang, ' + d.display_name + '!' : 'Selamat datang, Bapak/Ibu Dosen!') : (p === 'prestasi' && student ? 'Laporan Bukti Prestasi' : d.title)}
      role={'PORTAL ' + ROLE[d.u.role].toUpperCase()}
      hero={p === 'dashboard'}
    />
  );
  let body = null;
  if (p === 'dashboard') {
    body = student ? (
      <>
        <div className="stats">
          <Stat name="IPK" v={fmt(s.ipk)} icon="cap" />
          <Stat name="IPS terakhir" v={fmt(s.ips)} />
          <Stat name="SKS" v={fmt(s.sks, 0)} icon="book" />
          <Stat name="Estimasi studi (bulan)" v={fmt(s.prediction?.lama_studi_perkiraan_bulan, 1)} icon="alert" color="red" />
        </div>
        <ActionFocus d={d} />
        <div className="two-col">
          <Graph data={d.chart} />
          <Risk s={s} d={d} app={app} />
        </div>
        <Reminder d={d} />
        <Notes d={d} />
      </>
    ) : (
      <>
        <Stats d={d} />
        <ActionFocus d={d} />
        {admin && <Overview app={app} d={d} />}
        <div className="two-col">
          <Graph data={d.chart} />
          <Graph data={d.chart} kind="bar" title="SKS Kumulatif" />
        </div>
        {admin ? <Rank d={d} short /> : <Card title="Mahasiswa bimbingan" action={<a className="btn soft" href="/mahasiswa">Lihat semua</a>}><StudentTable rows={d.table_rows} /></Card>}
        <Alerts d={d} app={app} />
      </>
    );
  } else if (p === 'dosen') {
    body = (
      <>
        <div className="v6-tabs v8-subtabs">
          <a className="btn primary" href="/dosen">Rekap Dosen PA</a>
          <a className="btn soft" href="/optimasi-pa">Rekomendasi PA Sesuai Minat</a>
          <a className="btn soft" href="/pa">Penetapan &amp; Pengajuan PA</a>
        </div>
        <Form app={app} d={d} action="/dosen" method="get" cls="filterbar">
          <input name="advisor_q" defaultValue={d.query?.advisor_q || ''} placeholder="Cari dosen PA" />
          <button className="btn primary">Cari</button>
        </Form>
        <Rank d={d} />
        <Directory d={d} />
      </>
    );
  } else if (p === 'detail' || p === 'profil') {
    body = (
      <>
        {student && p === 'profil' && (
          <div className="v6-tabs v8-subtabs">
            <a className="btn primary" href="/profil">Profil &amp; Biodata</a>
            <a className="btn soft" href="/pengaturan">Kata Sandi &amp; Tampilan</a>
          </div>
        )}
        <Profile s={s} d={d} />
        <Profile360 d={d} />
        {p === 'detail' && <EditAcademicPanel app={app} d={d} s={s} />}
        {student && p === 'profil' && <><ProfileAchievements d={d} /><ProfileEdit app={app} d={d} /></>}
        {d.u.role === 'kajur' && <a className="btn soft" href={url('/pa', { q: s.NIM })}>Kelola penetapan PA</a>}
        <div className="v6-tabs">
          {['akademik', 'prediksi', 'bimbingan'].map(t => (
            <a
              key={t}
              className={'btn ' + (app.state.tab === t ? 'primary' : 'soft')}
              href={'#' + t}
              aria-current={app.state.tab === t ? 'page' : undefined}
              onClick={e => {
                e.preventDefault();
                app.setState({ tab: t });
                history.replaceState(null, '', '#' + t);
              }}
            >
              {{ akademik: 'Perkembangan akademik', prediksi: 'Estimasi kelulusan', bimbingan: 'Riwayat bimbingan' }[t]}
            </a>
          ))}
        </div>
        {app.state.tab === 'prediksi' ? (
          <Risk s={s} d={d} app={app} />
        ) : app.state.tab === 'bimbingan' ? (
          <>
            <Mentoring app={app} d={d} compact />
            <Notes d={d} />
            {d.u.role === 'dosen' && <NoteForm app={app} d={d} s={s} />}
          </>
        ) : (
          <div className="two-col wide">
            <Graph data={d.chart} />
            <Semester s={s} />
          </div>
        )}
      </>
    );
  } else if (student && p === 'monitoring') {
    body = (
      <>
        <div className="v6-tabs v8-subtabs">
          <a className="btn primary" href="/monitoring">Perkembangan Akademik</a>
          <a className="btn soft" href="/prediksi">Prediksi Kelulusan</a>
        </div>
        <div className="two-col">
          <Graph data={d.chart} />
          <Graph data={d.chart} kind="bar" title="SKS Kumulatif" />
        </div>
        <Semester s={s} />
      </>
    );
  } else if (student && p === 'prediksi') {
    body = (
      <>
        <div className="v6-tabs v8-subtabs">
          <a className="btn soft" href="/monitoring">Perkembangan Akademik</a>
          <a className="btn primary" href="/prediksi">Prediksi Kelulusan</a>
        </div>
        <div className="two-col">
          <Risk s={s} d={d} app={app} />
          <ManualPredict app={app} d={d} />
        </div>
      </>
    );
  } else if (['mahasiswa', 'monitoring', 'prediksi', 'laporan'].includes(p)) {
    body = (
      <>
        {!student && ['mahasiswa', 'monitoring', 'prediksi'].includes(p) && (
          <div className="v6-tabs v8-subtabs">
            {[['mahasiswa', 'Daftar Mahasiswa'], ['monitoring', 'Perkembangan IPK & SKS'], ['prediksi', 'Prediksi Kelulusan']].map(([k, lbl]) => (
              <a key={k} className={'btn ' + (p === k ? 'primary' : 'soft')} href={'/' + k}>{lbl}</a>
            ))}
          </div>
        )}
        {p === 'prediksi' && (admin ? (
          <>
            <Overview d={d} app={app} />
            <CohortReportTable rows={d.cohort_summary || []} title="Prediksi per Angkatan" />
            <RiskBreakdownCard items={d.risk_breakdown || []} />
          </>
        ) : (
          <>
            <Card title="Jalankan prediksi bimbingan" action={<Predict app={app} d={d} year={d.query?.year} />}>
              <small>Ambang tepat waktu 48 bulan, berdasarkan data semester 4.</small>
            </Card>
            <RiskBreakdownCard items={d.risk_breakdown || []} />
          </>
        ))}
        {p === 'laporan' && (
          <>
            {d.cohort_summary?.length > 0 && <CohortReportTable rows={d.cohort_summary} />}
            <RiskBreakdownCard items={d.risk_breakdown || []} />
            {admin && d.directory?.length > 0 && <Directory d={d} />}
          </>
        )}
        {p === 'mahasiswa' && <ManageStudentsPanel app={app} d={d} />}
        {p === 'prediksi' && <ManualPredict app={app} d={d} />}
        {p === 'monitoring' && (
          <div className="two-col">
            <Graph data={d.chart} />
            <Graph data={d.chart} kind="bar" title="SKS Kumulatif" />
          </div>
        )}
        <Card
          title={d.title + (d.total_filtered != null ? ' (' + d.total_filtered + ')' : '')}
          action={
            <div className="inline-form">
              <a className="btn soft small" href={url('/export', d.query)} download><Icon name="download" /> CSV</a>
              {p === 'laporan' && <button type="button" className="btn soft small" onClick={() => window.print()}>Cetak</button>}
            </div>
          }
        >
          <Filters app={app} d={d} monitor={p === 'monitoring'} />
          <StudentTable rows={d.table_rows} monitor={p === 'monitoring'} />
          <Paging d={d} />
        </Card>
      </>
    );
  } else if (p === 'peringatan' || p === 'notifikasi') {
    body = <Alerts d={d} app={app} />;
  } else if (p === 'bimbingan') {
    body = (
      <>
        <div className="v6-tabs v8-subtabs">
          <a className="btn primary" href="/bimbingan">{d.u.role === 'admin' ? 'Pemantauan Bimbingan' : 'Jadwal Bimbingan'}</a>
          <a className="btn soft" href="/konfirmasi">{d.u.role === 'admin' ? 'Pantau Kartu Bimbingan' : 'Konfirmasi 4 Sesi & Kartu PDF'}</a>
        </div>
        {admin && <Directory d={d} />}
        <Mentoring app={app} d={d} />
        <Notes d={d} />
      </>
    );
  } else if (p === 'pa') {
    body = (
      <>
        {['admin', 'kajur'].includes(d.u.role) && (
          <div className="v6-tabs v8-subtabs">
            <a className="btn soft" href="/dosen">Rekap Dosen PA</a>
            <a className="btn soft" href="/optimasi-pa">Rekomendasi PA Sesuai Minat</a>
            <a className="btn primary" href="/pa">Penetapan &amp; Pengajuan PA</a>
          </div>
        )}
        <PA app={app} d={d} />
      </>
    );
  } else if (p === 'konfirmasi') {
    body = (
      <>
        <div className="v6-tabs v8-subtabs">
          <a className="btn soft" href="/bimbingan">{d.u.role === 'admin' ? 'Pemantauan Bimbingan' : 'Jadwal Bimbingan'}</a>
          <a className="btn primary" href="/konfirmasi">{d.u.role === 'admin' ? 'Pantau Kartu Bimbingan' : 'Konfirmasi 4 Sesi & Kartu PDF'}</a>
        </div>
        <Confirmations app={app} d={d} />
      </>
    );
  } else if (p === 'prestasi') {
    body = student ? (
      <React.Suspense fallback={<Card title="Memuat layanan…" />}><Topic3Pages app={app} d={{ ...d, page: 'prestasi-saya' }} ui={ui} /></React.Suspense>
    ) : (
      <>
        {admin && (
          <div className="v6-tabs v8-subtabs">
            <a className="btn primary" href="/prestasi-detail">Verifikasi Bukti Berkas</a>
            <a className="btn soft" href="/prestasi">Riwayat PA Sebelumnya</a>
          </div>
        )}
        <Achievements app={app} d={d} />
      </>
    );
  } else if (p === 'audit') {
    body = (
      <>
        {d.u.role === 'kajur' && (
          <div className="v6-tabs v8-subtabs">
            <a className="btn primary" href="/audit">Riwayat Audit Sistem</a>
            <a className="btn soft" href="/audit-model">Audit Metodologi &amp; Model</a>
          </div>
        )}
        <Audit app={app} d={d} />
      </>
    );
  } else if (p === 'audit-model' && d.u.role === 'kajur') {
    body = <React.Suspense fallback={<Card title="Memuat audit model…" />}><AuditMetodologiPage d={d} /></React.Suspense>;
  } else if (p === 'pengaturan') {
    body = (
      <>
        {student && (
          <div className="v6-tabs v8-subtabs">
            <a className="btn soft" href="/profil">Profil &amp; Biodata</a>
            <a className="btn primary" href="/pengaturan">Kata Sandi &amp; Tampilan</a>
          </div>
        )}
        <Password app={app} d={d} />
      </>
    );
  } else if (p === 'pengguna') {
    body = <Accounts app={app} d={d} />;
  } else if (p === 'panduan') {
    body = <Guide d={d} />;
  }
  return (
    <>
      {banner}
      {['dashboard', 'profil', 'peringatan', 'notifikasi'].includes(p) && <TopicCards d={d} />}
      {body || <Card title="Halaman tidak tersedia" />}
    </>
  );
}

class App extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      d: null,
      busy: false,
      error: '',
      pageError: '',
      role: 'dosen',
      show: false,
      tab: 'akademik',
      mobile: false,
      collapsed: false,
      ai: false,
      messages: [],
      q: '',
      motion: motionPreference(),
      reduced: motionMedia.matches,
      pendingAction: '',
      pageKey: 0,
      hiddenGuides: [],
      modalConfirm: null,
      toast: '',
    };
    this.serial = 0;
    try {
      const saved = JSON.parse(localStorage.getItem('monitor-v71-guide') || '[]');
      if (Array.isArray(saved)) this.state.hiddenGuides = saved;
    } catch { }
  }
  componentDidMount() {
    window.addEventListener('popstate', this.pop);
    window.addEventListener('resize', this.viewport);
    document.addEventListener('keydown', this.closeOverlay);
    document.addEventListener('click', this.click);
    motionMedia.addEventListener('change', this.mediaChange);
    this.motion();
    this.load(location.pathname + location.search + location.hash);
    this.workflowTimer = setInterval(this.refreshWorkflow, 45000);
  }
  componentWillUnmount() {
    clearInterval(this.workflowTimer);
    clearTimeout(this.toastTimer);
    window.removeEventListener('popstate', this.pop);
    window.removeEventListener('resize', this.viewport);
    document.removeEventListener('keydown', this.closeOverlay);
    document.removeEventListener('click', this.click);
    motionMedia.removeEventListener('change', this.mediaChange);
  }
  askConfirm = (message, onConfirm) => this.setState({ modalConfirm: { message, onConfirm } });
  notify = msg => {
    clearTimeout(this.toastTimer);
    this.setState({ toast: msg });
    this.toastTimer = setTimeout(() => this.setState({ toast: '' }), 3800);
  };
  dismissGuide = role => this.setState(st => ({ hiddenGuides: [...new Set([...st.hiddenGuides, role])] }), () => this.saveGuide());
  showGuide = role => this.setState(st => ({ hiddenGuides: st.hiddenGuides.filter(r => r !== role) }), () => this.saveGuide());
  saveGuide = () => { try { localStorage.setItem('monitor-v71-guide', JSON.stringify(this.state.hiddenGuides)); } catch { } };
  viewport = () => { if (!matchMedia('(max-width:1024px)').matches && this.state.mobile) this.setState({ mobile: false }); };
  closeOverlay = e => { if (e.key === 'Escape' && (this.state.mobile || this.state.ai || this.state.modalConfirm)) this.setState({ mobile: false, ai: false, modalConfirm: null }); };
  pop = () => this.load(location.pathname + location.search + location.hash);
  mediaChange = () => this.setState({ reduced: motionMedia.matches }, this.motion);
  motion = () => {
    syncMotion(this.state.motion);
    try { localStorage.setItem(MOTION_KEY, this.state.motion ? 'on' : 'off'); } catch { }
  };
  click = e => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || a.hasAttribute('download') || a.target || a.getAttribute('href').startsWith('#')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || u.pathname === '/export' || u.searchParams.get('classic') === '1') return;
    e.preventDefault();
    this.go(u.pathname + u.search + u.hash);
  };
  refreshWorkflow = async () => {
    const livePages = ['dashboard', 'peringatan', 'notifikasi', 'bimbingan', 'konfirmasi', 'ta-rekomendasi', 'ta-monitoring', 'prestasi-detail'];
    if (document.hidden || this.state.busy || !this.state.d?.u || !livePages.includes(this.state.d.page)) return;
    const id = this.serial, path = location.pathname + location.search;
    try {
      const [d, r] = await this.request(path);
      if (id === this.serial && !this.state.busy && !r.redirected && d.u?.id === this.state.d?.u?.id) {
        this.setState(st => ({ d: { ...d, flash: st.d.flash } }));
      }
    } catch { }
  };
  go = path => { history.pushState(null, '', path); this.load(path); };
  apply = (d, path) => {
    this.setState(st => ({
      d,
      error: '',
      pageError: '',
      actionError: '',
      busy: false,
      pendingAction: '',
      pageKey: st.pageKey + 1,
      tab: ['prediksi', 'bimbingan'].includes(path.split('#')[1]) ? path.split('#')[1] : 'akademik',
      mobile: false,
      role: d.selected || st.role,
      ...(!d.u ? { messages: [], ai: false, aiBusy: false, q: '' } : {}),
    }));
    document.title = (d.title || 'Masuk') + ' · Monitoring TI UHO';
  };
  request = async (path, options = {}) => {
    let u = new URL(path, location.href);
    let res = await fetch('/api' + u.pathname + u.search, {
      ...options,
      headers: { Accept: 'application/json', ...(options.headers || {}) },
      credentials: 'same-origin',
    });
    if (!res.ok) {
      let j;
      try { j = await res.json(); } catch { }
      const err = new Error(j?.detail || 'Permintaan gagal (' + res.status + ').');
      err.status = res.status;
      throw err;
    }
    return [await res.json(), res];
  };
  load = async path => {
    const id = ++this.serial;
    this.setState({ busy: true, error: '', pendingAction: 'navigation' });
    try {
      let [d, r] = await this.request(path);
      if (id !== this.serial) return;
      let u = new URL(r.url);
      let target = u.pathname.replace(/^\/api(?=\/|$)/, '') + u.search;
      if (r.redirected) history.replaceState(null, '', target || '/');
      this.apply(d, path);
      window.scrollTo(0, 0);
    } catch (e) {
      if (id === this.serial) {
        if (e.status !== 401 && this.state.d?.u) {
          this.setState({ busy: false, pendingAction: '', pageError: e.message, error: '' });
          return;
        }
        if (e.status !== 401 && !this.state.d?.u) {
          try {
            const [dash] = await this.request('/dashboard');
            if (id === this.serial && dash?.u) {
              this.setState({ d: dash, busy: false, pendingAction: '', pageError: e.message, error: '' });
              return;
            }
          } catch { }
        }
        if (id === this.serial) {
          this.setState({ busy: false, pendingAction: '', error: e.message, pageError: '', d: null });
        }
      }
    }
  };
  submit = async (action, form) => {
    if (this.state.busy) return;
    let id = ++this.serial;
    this.setState({ busy: true, error: '', pendingAction: action });
    try {
      let [d, r] = await this.request(action, {
        method: 'POST',
        body: [...form.values()].some(v => v instanceof File) ? form : new URLSearchParams(form),
      });
      if (id !== this.serial) return;
      let u = new URL(r.url), path = u.pathname.replace(/^\/api(?=\/|$)/, '') + u.search;
      let anchor = action.startsWith('/note/') ? '#bimbingan' : action === '/predict' && form.get('nim') ? '#prediksi' : '';
      if (r.redirected) history.pushState(null, '', path + anchor);
      this.apply(d, path + anchor);
      if (action === '/bimbingan/request') {
        setTimeout(() => document.getElementById('jadwal-bimbingan')?.scrollIntoView({
          block: 'nearest',
          behavior: this.state.motion && !this.state.reduced ? 'smooth' : 'auto',
        }), 100);
      }
    } catch (e) {
      if (id === this.serial) this.setState({ busy: false, pendingAction: '', error: e.message, actionError: action });
    }
  };
  ask = async q => {
    if (!q.trim() || this.state.aiBusy) return;
    this.setState(st => ({ ai: true, aiBusy: true, q: '', messages: [...st.messages, { mine: true, message: q }] }));
    const account = JSON.stringify(this.state.d.u);
    try {
      const [r] = await this.request('/assistant/query', {
        method: 'POST',
        body: new URLSearchParams({ csrf: this.state.d.csrf, q, page: this.state.d.page }),
      });
      this.setState(st => JSON.stringify(st.d?.u) === account ? ({ aiBusy: false, messages: [...st.messages, r] }) : null);
    } catch (e) {
      this.setState(st => JSON.stringify(st.d?.u) === account ? ({ aiBusy: false, messages: [...st.messages, { message: e.message }] }) : null);
    }
  };
  render() {
    let { d, busy, error, ai, messages, collapsed, mobile, modalConfirm, toast } = this.state;
    const modalEl = modalConfirm && (
      <div className="v8-confirm-bg" role="dialog" aria-modal="true" onClick={e => { if (e.target === e.currentTarget) this.setState({ modalConfirm: null }); }}>
        <div className="v8-confirm">
          <h3>Konfirmasi Tindakan</h3>
          <p>{modalConfirm.message}</p>
          <div className="inline-form">
            <button type="button" className="btn primary" onClick={() => { const fn = modalConfirm.onConfirm; this.setState({ modalConfirm: null }); fn && fn(); }}>Lanjutkan</button>
            <button type="button" className="btn soft" onClick={() => this.setState({ modalConfirm: null })}>Batal</button>
          </div>
        </div>
      </div>
    );
    const toastEl = toast && <div className="v6-toast" role="status">{toast}</div>;
    if (!d && !error) return <main className="login-shell"><Loading /></main>;
    if (!d) {
      return (
        <main className="login-shell">
          <div className="card">
            <h2>Gagal memuat</h2>
            {error && (
              <>
                <p>{error}</p>
                <button className="btn primary" onClick={() => this.load(location.pathname + location.search)}>Coba lagi</button>
                <a className="btn soft" href="/login">Kembali ke login</a>
              </>
            )}
          </div>
        </main>
      );
    }
    if (!d.u) {
      if (d.page === 'maba-form') {
        return <React.Suspense fallback={<main className="login-shell"><Loading /></main>}><MabaFormPage app={this} d={d} ui={{ Card, Select, Form, Icon, Brand, fmt }} /></React.Suspense>;
      }
      return <><Login app={this} d={d} />{modalEl}{toastEl}{error && <div className="v6-toast">{error}</div>}</>;
    }
    const role = d.u.role;
    const roleShort = ROLE[role] || 'Pengguna';
    const identityName = d.display_name || roleShort;
    const identityInitial = identityName.charAt(0).toUpperCase();
    const identitySub = role === 'mahasiswa'
      ? (d.s?.NIM || d.u?.ref || 'Teknik Informatika UHO')
      : role === 'dosen'
        ? 'Dosen Pembimbing Akademik'
        : role === 'kajur'
          ? 'Jurusan Teknik Informatika'
          : 'Admin Program Studi TI';
    const activeGroupTitle = findNavGroup(d.page, role);
    const crumbPrefix = activeGroupTitle || ('Portal ' + roleShort);
    const searchPlaceholder = role === 'mahasiswa'
      ? 'Cari layanan atau tanya…'
      : role === 'dosen'
        ? 'Cari NIM/nama bimbingan…'
        : 'Cari NIM/nama atau tanya…';
    return (
      <>
        <a className="v71-skip" href="#main-content">Lewati ke konten utama</a>
        <div className={'app-shell ' + (collapsed ? 'collapsed ' : '') + (mobile ? 'mobile-open' : '')}>
          <aside className="sidebar" id="sidebar">
            <div className="v8-sidebar-top">
              <a href="/dashboard"><Brand /></a>
              <button
                type="button"
                className="v8-drawer-close"
                aria-label="Tutup menu navigasi"
                onClick={() => this.setState({ mobile: false })}
              >
                ×
              </button>
            </div>
            <div className={'portal-label v8-portal-badge role-' + role}>
              <span className="v8-portal-avatar" aria-hidden="true">{identityInitial}</span>
              <span className="v8-portal-meta">
                <span className="v8-portal-kicker">Portal {roleShort}</span>
                <strong title={identityName}>{identityName}</strong>
                <small>{identitySub}</small>
              </span>
            </div>
            <Navigation d={d} />
            <div className="sidebar-bottom">
              <a className="help-panel" href="/panduan"><Icon name="info" /><span>Panduan penggunaan</span><Icon name="arrow" /></a>
              <Form app={this} d={d} action="/logout"><button className="nav-link logout"><Icon name="logout" /><span>Keluar</span></button></Form>
            </div>
          </aside>
          <div className="main-shell">
            <header className="topbar">
              <button
                className="icon-button menu-toggle"
                aria-label="Buka atau tutup menu navigasi"
                aria-controls="sidebar"
                aria-expanded={matchMedia('(max-width:1024px)').matches ? mobile : !collapsed}
                onClick={() => this.setState(st => matchMedia('(max-width:1024px)').matches ? { mobile: !st.mobile } : { collapsed: !st.collapsed })}
              >
                <Icon name="menu" />
              </button>
              <span className="crumb"><span className="v8-crumb-root">{crumbPrefix}</span><span className="v8-crumb-sep" aria-hidden="true">/</span><b>{d.title}</b></span>
              <div className="top-actions">
                <form
                  className="global-search"
                  onSubmit={e => {
                    e.preventDefault();
                    const q = String(new FormData(e.currentTarget).get('q') || '').trim();
                    e.currentTarget.reset();
                    if (!q) return;
                    if (role !== 'mahasiswa') {
                      const nimM = q.match(/\b(e1e1\d{5})\b/i);
                      if (nimM) { this.go('/detail/' + nimM[1].toUpperCase()); return; }
                      if (!/^(bagaimana|ringkasan|status|hasil|prediksi|estimasi|apa|kapan|jadwal|peringatan)/i.test(q) && q.split(/\s+/).length <= 3 && !/\?$/.test(q)) {
                        this.go(url('/mahasiswa', { q }));
                        return;
                      }
                    }
                    this.ask(q);
                  }}
                >
                  <input required name="q" maxLength="300" placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
                  <button className="icon-button" aria-label="Kirim pencarian"><Icon name="search" /></button>
                </form>
                <a className="bell" href="/notifikasi" aria-label="Notifikasi" title={d.unread > 0 ? d.unread + ' peringatan butuh tindak lanjut' : 'Pusat notifikasi'}>
                  <Icon name="bell" />
                  {d.unread > 0 && <sup>{d.unread > 99 ? '99+' : d.unread}</sup>}
                </a>
                <MotionToggle app={this} compact />
                <a className="v7-profile-link" href="/pengaturan" title={'Profil & Pengaturan Akun (' + roleShort + ')'}>
                  <span className="v7-avatar">{(d.display_name || roleShort).charAt(0).toUpperCase()}</span>
                  <span className="profile-name">{d.display_name}<small>{roleShort}</small></span>
                </a>
              </div>
            </header>
            <main id="main-content" tabIndex={-1} className="content v61-page" aria-busy={busy} key={this.state.pageKey}>
              {d.flash && <div className="flash" role="status">{d.flash}</div>}
              {error && <div className="error" role="alert">{error}</div>}
              {this.state.pageError ? (
                <Card title="Halaman tidak dapat dimuat" sub="Sesi Anda tetap aktif di dalam portal.">
                  <div className="error" role="alert">{this.state.pageError}</div>
                  <div className="inline-form" style={{ marginTop: 12 }}>
                    <a className="btn primary" href="/dashboard">Kembali ke Beranda</a>
                    <button type="button" className="btn soft" onClick={() => this.load(location.pathname + location.search)}>Coba lagi</button>
                  </div>
                </Card>
              ) : (
                <PageErrorBoundary resetKey={this.state.pageKey}>
                  <Pages d={d} app={this} />
                </PageErrorBoundary>
              )}
              <footer className="page-footer">Sistem Informasi Akademik Terpadu · Jurusan Teknik Informatika FT UHO · <a href="/panduan">Informasi sistem</a></footer>
            </main>
          </div>
        </div>
        <div className={'mobile-backdrop ' + (mobile ? 'v61-backdrop-open' : '')} onClick={() => this.setState({ mobile: false })} />
        {busy && (
          <>
            <div className="v61-progress" aria-hidden="true" />
            <div className="v6-loading" role="status">
              <span className="v61-spinner" aria-hidden="true" />
              {this.state.pendingAction === '/predict' ? 'Menghitung estimasi…' : this.state.pendingAction === 'navigation' ? 'Memuat halaman…' : 'Memproses…'}
            </div>
          </>
        )}
        <button className="v6-ai-launch" aria-expanded={ai} onClick={() => this.setState({ ai: !ai })}>
          <Icon name="robot" /> TI Assistant <span aria-hidden="true">✦</span>
        </button>
        {ai && (
          <section className="v6-ai-panel" aria-label="TI Academic Assistant">
            <header>
              <div className="v71-ai-brand">
                <span><Icon name="robot" /></span>
                <div><b>TI Academic Assistant</b><small>Bantuan informasi akademik</small></div>
              </div>
              <button className="icon-button" onClick={() => this.setState({ ai: false })} aria-label="Tutup asisten">×</button>
            </header>
            <AssistantHistory messages={messages} busy={this.state.aiBusy}>
              <p className="ai-bubble">Tanyakan informasi tugas akhir, kelulusan, minat, penelitian, atau EDOM.</p>
              {messages.map((m, i) => (
                <div key={i} className={'v61-message ' + (m.mine ? 'v61-mine' : '')}>
                  <p className={'ai-bubble ' + (m.mine ? 'mine' : '')}>{m.message}</p>
                  {m.items?.map((x, j) => <a className="v6-ai-result" key={j} href={x.url}><b>{x.title}</b><small>{x.subtitle}</small></a>)}
                  {m.action?.kind === 'predict' && (
                    <Form app={this} d={d} action="/predict" confirm="Perbarui estimasi masa studi sesuai cakupan akun?">
                      <input type="hidden" name="year" value={m.action.year} />
                      <button className="btn primary small">{m.action.label}</button>
                    </Form>
                  )}
                </div>
              ))}
              {this.state.aiBusy && <p className="ai-bubble v61-typing"><span aria-hidden="true"><i /><i /><i /></span> Mencari informasi…</p>}
            </AssistantHistory>
            <div className="v71-suggestion-label">Coba tanyakan</div>
            <div className="v6-suggestions">
              {assistantSuggestions(d).map(q => <button className="btn soft small" key={q} onClick={() => this.ask(q)}>{q}</button>)}
            </div>
            <form className="filterbar" onSubmit={e => { e.preventDefault(); this.ask(this.state.q); }}>
              <input name="assistant_q" aria-label="Pertanyaan akademik" maxLength="300" required value={this.state.q} onChange={e => this.setState({ q: e.target.value })} placeholder="Tanyakan informasi akademik…" />
              <button className="btn primary" aria-label="Kirim pertanyaan" disabled={this.state.aiBusy}><Icon name="arrow" /></button>
            </form>
            <small className="v71-ai-disclaimer">Asisten informasi terpadu · Sesuai hak akses akun</small>
          </section>
        )}
        {modalEl}
        {toastEl}
      </>
    );
  }
}

export { Pages, Login, Navigation, App };
export default App;
