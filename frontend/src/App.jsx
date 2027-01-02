import { duration } from './features/akademik/PredictionStatus.jsx';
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
  Loader3D,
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
  OnboardingView,
  RingkasanPrediksiView,
  PrediksiKelulusanHub,
  MahasiswaBerisikoView,
  PrediksiSayaMandiriView,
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

function isChunkLoadError(err) {
  const msg = String(err?.message || err || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i.test(msg);
}

function reloadOnceForStaleChunk() {
  try {
    const key = 'uho-chunk-reload-ts';
    const prev = Number(sessionStorage.getItem(key) || '0');
    if (Date.now() - prev > 15000) {
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
      return true;
    }
  } catch { }
  return false;
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('vite:preloadError', e => {
    if (reloadOnceForStaleChunk()) e.preventDefault();
  });
}

class PageErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err) {
    return { err };
  }
  componentDidCatch(err) {
    if (isChunkLoadError(err)) {
      reloadOnceForStaleChunk();
    }
  }
  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.err) {
      this.setState({ err: null });
    }
  }
  render() {
    if (this.state.err) {
      const stale = isChunkLoadError(this.state.err);
      return (
        <Card
          title={stale ? 'Pembaruan sistem tersedia' : 'Halaman gagal ditampilkan'}
          sub={stale ? 'Versi halaman di browser perlu dimuat ulang agar sinkron dengan pembaruan server.' : 'Terjadi kesalahan saat merender tampilan ini.'}
        >
          <div className="error" role="alert">{String(this.state.err?.message || this.state.err)}</div>
          <div className="inline-form" style={{ marginTop: 12 }}>
            <button type="button" className="btn primary" onClick={() => location.reload()}>Muat ulang halaman</button>
            <a className="btn soft" href="/dashboard">Kembali ke Beranda</a>
          </div>
        </Card>
      );
    }
    return this.props.children;
  }
}

function Pages({ app, d }) {
  const ui = { Card, Stat, Table, Icon, Banner, Info, Select, Form, Paging, Brand, fmt, url };
  if (d.page === 'lengkapi-data') return <OnboardingView key={d.onboarding?.nim || d.u?.ref || 'onb'} app={app} d={d} />;
  if (d.page === 'maba-form') return <React.Suspense fallback={<Loading />}><MabaFormPage app={app} d={d} ui={ui} /></React.Suspense>;
  if (TOPIC1_PAGES.includes(d.page)) return <React.Suspense fallback={<Loading />}><Topic1Pages app={app} d={d} ui={ui} /></React.Suspense>;
  if (TOPIC4_PAGES.includes(d.page)) return <React.Suspense fallback={<Loading />}><Topic4Pages d={d} app={app} /></React.Suspense>;
  if (d.page === 'edom') return <React.Suspense fallback={<Loading />}><IntegratedEdom app={app} d={d} ui={ui} /></React.Suspense>;
  if (['edom-isi', 'edom-saya', 'edom-kelola', 'minat-bimbingan', 'optimasi-pa'].includes(d.page)) {
    return (
      <>
        <Banner title={d.title} sub="Sistem Informasi Akademik Terpadu TI UHO" />
        <React.Suspense fallback={<Loading />}>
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
        <React.Suspense fallback={<Loading />}><Topic3Pages app={app} d={d} ui={ui} /></React.Suspense>
      </>
    );
  }
  let p = d.page, s = d.s, admin = ['admin', 'kajur'].includes(d.u.role), student = d.u.role === 'mahasiswa';
  const topik2Sub = ({
    dashboard: admin
      ? 'Pantau ringkasan data mahasiswa, perkiraan kelulusan, bimbingan akademik, dan layanan jurusan dalam satu tampilan.'
      : student
        ? 'Lihat ringkasan nilai akademik, perkiraan kelulusan, dan jadwal bimbingan Anda bersama Dosen PA.'
        : 'Pantau perkembangan akademik, jadwal bimbingan, dan status kelulusan mahasiswa bimbingan Anda.',
    mahasiswa: admin
      ? 'Kelola dan pantau data akademik seluruh mahasiswa Teknik Informatika berdasarkan angkatan, status, dan Dosen PA.'
      : 'Daftar mahasiswa bimbingan akademik Anda beserta ringkasan IPK, SKS, dan status studinya.',
    'ringkasan-prediksi': 'Gambaran umum hasil perkiraan ketepatan waktu kelulusan mahasiswa per angkatan.',
    prediksi: student
      ? 'Lihat perkiraan masa studi dan ketepatan waktu kelulusan Anda berdasarkan capaian nilai akademik.'
      : admin
        ? 'Pantau perkiraan kelulusan mahasiswa per angkatan serta jalankan simulasi masa studi.'
        : 'Pantau perkiraan kelulusan mahasiswa bimbingan Anda dan jalankan simulasi studi bila diperlukan.',
    'mahasiswa-berisiko': 'Daftar mahasiswa yang berpotensi lulus terlambat sehingga perlu pendampingan lebih lanjut dari Dosen PA.',
    monitoring: student
      ? 'Pantau perkembangan nilai IPS, IPK, dan jumlah SKS Anda dari semester ke semester.'
      : 'Pantau perkembangan nilai IPS, IPK, dan SKS mahasiswa untuk melihat kemajuan studinya.',
    dosen: 'Daftar Dosen Penasihat Akademik beserta jumlah mahasiswa bimbingan dan ringkasan pendampingannya.',
    pa: 'Atur dan perbarui pembagian Dosen Penasihat Akademik untuk setiap mahasiswa.',
    bimbingan: student
      ? 'Ajukan jadwal konsultasi dan lihat catatan bimbingan Anda bersama Dosen PA.'
      : admin
        ? 'Pantau aktivitas bimbingan akademik dan catatan pertemuan antara mahasiswa dan Dosen PA.'
        : 'Kelola jadwal konsultasi, catatan pertemuan, dan tindak lanjut bimbingan mahasiswa Anda.',
    konfirmasi: student
      ? 'Pantau status pengesahan kartu bimbingan akademik Anda.'
      : admin
        ? 'Tinjau dan sahkan kartu bimbingan akademik mahasiswa yang sudah disetujui Dosen PA.'
        : 'Tinjau dan setujui kartu bimbingan mahasiswa yang telah memenuhi minimal 4 kali pertemuan.',
    peringatan: 'Daftar pengingat penting terkait bimbingan akademik, risiko keterlambatan studi, dan tindak lanjut yang perlu segera ditangani.',
    notifikasi: 'Daftar pengingat penting terkait bimbingan akademik, risiko keterlambatan studi, dan tindak lanjut yang perlu segera ditangani.',
    profil: 'Lihat dan perbarui data diri, riwayat nilai semester, serta informasi akademik Anda.',
    detail: 'Rincian lengkap data akademik, perkiraan kelulusan, dan riwayat bimbingan mahasiswa.',
    laporan: 'Rekap data akademik dan perkiraan kelulusan mahasiswa yang siap diunduh atau dicetak sebagai laporan.',
    pengguna: 'Kelola akun login untuk mahasiswa, dosen, dan pengelola jurusan.',
    audit: 'Catatan aktivitas perubahan data dan tindakan penting yang dilakukan di dalam website.',
    'audit-model': 'Informasi ringkas mengenai evaluasi hasil perkiraan kelulusan dan penjadwalan.',
    pengaturan: 'Ubah kata sandi akun dan atur preferensi tampilan website Anda.',
    panduan: 'Panduan singkat penggunaan fitur akademik, bimbingan, dan layanan mahasiswa.',
    prestasi: student
      ? 'Laporkan dan pantau status verifikasi bukti prestasi akademik maupun nonakademik Anda.'
      : 'Pantau daftar kegiatan dan bukti prestasi mahasiswa.',
  })[p] || 'Pantau data akademik dan pendampingan mahasiswa Teknik Informatika.';
  const banner = (
    <Banner
      title={p === 'dashboard' ? (admin ? (d.u.role === 'kajur' ? 'Selamat datang, Ketua Jurusan!' : 'Selamat datang, Administrator!') : student ? 'Selamat datang, ' + d.display_name + '!' : 'Selamat datang, Bapak/Ibu Dosen!') : (p === 'prestasi' && student ? 'Laporan Bukti Prestasi' : d.title)}
      sub={topik2Sub}
      role=""
      hero={true}
      heroImg="/static/fakultas-teknik-uho.webp"
      heroAlt="Gedung Fakultas Teknik UHO"
      heroCls="v7-hero-ft"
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
          <div className="t2forecast"><Stat name="Estimasi kelulusan"
            v={s.prediction?.lama_studi_perkiraan_bulan != null ? duration(s.prediction.lama_studi_perkiraan_bulan) : 'Belum tersedia'}
            icon={s.prediction?.lama_studi_perkiraan_bulan != null ? 'cap' : 'lock'}
            color={s.prediction?.lama_studi_perkiraan_bulan > 48 ? 'red' : 'blue'} /></div>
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
        <Profile s={s} d={d} />
        <Profile360 d={d} />
        {p === 'detail' && <EditAcademicPanel app={app} d={d} s={s} />}
        {student && p === 'profil' && <><ProfileAchievements d={d} /><ProfileEdit app={app} d={d} /></>}
        {['admin', 'kajur'].includes(d.u.role) && <a className="btn soft" href={url('/pa', { q: s.NIM })}>Kelola penetapan PA</a>}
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
        <div className="two-col">
          <Graph data={d.chart} />
          <Graph data={d.chart} kind="bar" title="SKS Kumulatif" />
        </div>
        <Semester s={s} />
      </>
    );
  } else if (p === 'ringkasan-prediksi') {
    body = <RingkasanPrediksiView app={app} d={d} />;
  } else if (p === 'mahasiswa-berisiko') {
    body = <MahasiswaBerisikoView app={app} d={d} />;
  } else if (p === 'prediksi') {
    body = student ? <PrediksiSayaMandiriView app={app} d={d} /> : <PrediksiKelulusanHub app={app} d={d} />;
  } else if (['mahasiswa', 'monitoring', 'laporan'].includes(p)) {
    body = (
      <>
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
        {admin && <Directory d={d} />}
        <Mentoring app={app} d={d} />
        <Notes d={d} />
      </>
    );
  } else if (p === 'pa') {
    body = <PA app={app} d={d} />;
  } else if (p === 'konfirmasi') {
    body = <Confirmations app={app} d={d} />;
  } else if (p === 'prestasi') {
    body = student ? (
      <React.Suspense fallback={<Loading />}><Topic3Pages app={app} d={{ ...d, page: 'prestasi-saya' }} ui={ui} /></React.Suspense>
    ) : (
      <Achievements app={app} d={d} />
    );
  } else if (p === 'audit') {
    body = (
      <>
        {['admin', 'kajur'].includes(d.u.role) && (
          <div className="v6-tabs v8-subtabs">
            <a className="btn soft" href="/audit-model">Audit Metodologi &amp; Model</a>
          </div>
        )}
        <Audit app={app} d={d} />
      </>
    );
  } else if (p === 'audit-model' && ['admin', 'kajur'].includes(d.u.role)) {
    body = <React.Suspense fallback={<Loading />}><AuditMetodologiPage d={d} /></React.Suspense>;
  } else if (p === 'pengaturan') {
    body = <Password app={app} d={d} />;
  } else if (p === 'pengguna') {
    body = <Accounts app={app} d={d} />;
  } else if (p === 'panduan') {
    body = <Guide d={d} />;
  }
  return (
    <>
      {banner}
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
      aiSuggestionsOpen: true,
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
    this.lastActivity = Date.now();
    this.lastServerTouch = Date.now();
    this.idleLoggingOut = false;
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
    document.addEventListener('pointerdown', this.markActivity, { passive: true });
    document.addEventListener('keydown', this.markActivity, { passive: true });
    document.addEventListener('touchstart', this.markActivity, { passive: true });
    window.addEventListener('scroll', this.markActivity, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    motionMedia.addEventListener('change', this.mediaChange);
    this.motion();
    this.load(location.pathname + location.search + location.hash);
    this.workflowTimer = setInterval(this.refreshWorkflow, 45000);
    this.idleTimer = setInterval(this.checkIdleTimeout, 15000);
  }
  componentWillUnmount() {
    clearInterval(this.workflowTimer);
    clearInterval(this.idleTimer);
    clearTimeout(this.toastTimer);
    window.removeEventListener('popstate', this.pop);
    window.removeEventListener('resize', this.viewport);
    document.removeEventListener('keydown', this.closeOverlay);
    document.removeEventListener('click', this.click);
    document.removeEventListener('pointerdown', this.markActivity);
    document.removeEventListener('keydown', this.markActivity);
    document.removeEventListener('touchstart', this.markActivity);
    window.removeEventListener('scroll', this.markActivity);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    motionMedia.removeEventListener('change', this.mediaChange);
  }
  markActivity = () => {
    if (!this.idleLoggingOut) this.lastActivity = Date.now();
  };
  onVisibilityChange = () => {
    if (!document.hidden) this.checkIdleTimeout();
  };
  checkIdleTimeout = async () => {
    const d = this.state.d;
    if (!d?.u || this.idleLoggingOut) return;
    const idleSec = Number(d.session_idle_seconds) || 600;
    const nowMs = Date.now();
    if (nowMs - this.lastActivity < idleSec * 1000) {
      const keepaliveMs = Math.min(240000, Math.floor(idleSec * 400));
      if (this.lastActivity > this.lastServerTouch && nowMs - this.lastServerTouch >= keepaliveMs) {
        this.lastServerTouch = nowMs;
        try {
          const res = await fetch('/api/session/ping', {
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
          });
          if (res.ok) {
            const j = await res.json();
            if (!j?.ok && !j?.u) {
              const target = new URL(res.url).pathname.replace(/^\/api(?=\/|$)/, '') || '/';
              history.replaceState(null, '', target);
              this.apply(j, target);
            }
          }
        } catch { }
      }
      return;
    }
    this.idleLoggingOut = true;
    const loginPath = d.u.role === 'kajur' ? '/kajur/login' : '/';
    const mins = Math.max(1, Math.round(idleSec / 60));
    try {
      await fetch('/api/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        body: new URLSearchParams({ csrf: d.csrf || '' }),
      });
    } catch { }
    history.replaceState(null, '', loginPath);
    await this.load(loginPath);
    this.notify('Sesi berakhir otomatis karena tidak ada aktivitas selama ' + mins + ' menit.');
    this.idleLoggingOut = false;
  };
  askConfirm = (message, onConfirm, opts = {}) => this.setState({ modalConfirm: { message, onConfirm, ...opts } });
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
      const [d, r] = await this.request(path, { headers: { 'X-Portal-Background': '1' } });
      if (id === this.serial && !this.state.busy) {
        if (!d.u) {
          let target = new URL(r.url).pathname.replace(/^\/api(?=\/|$)/, '') || '/';
          history.replaceState(null, '', target);
          this.apply(d, target);
          return;
        }
        if (!r.redirected && d.u?.id === this.state.d?.u?.id) {
          this.setState(st => ({ d: { ...d, flash: st.d.flash } }));
        }
      }
    } catch { }
  };
  go = path => { history.pushState(null, '', path); this.load(path); };
  apply = (d, path) => {
    if (d?.u) {
      this.lastActivity = Date.now();
      this.lastServerTouch = Date.now();
    }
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
    const clean = String(q || '').trim();
    if (!clean || this.state.aiBusy) return;
    const recentHistory = this.state.messages.slice(-6).map(m => ({
      role: m.mine ? 'user' : 'assistant',
      content: String(m.message || '').slice(0, 600),
    }));
    this.setState(st => ({
      ai: true,
      aiBusy: true,
      aiSuggestionsOpen: false,
      q: '',
      messages: [...st.messages, { mine: true, message: clean }],
    }));
    const account = JSON.stringify(this.state.d.u);
    try {
      const [r] = await this.request('/assistant/query', {
        method: 'POST',
        body: new URLSearchParams({
          csrf: this.state.d.csrf,
          q: clean,
          page: this.state.d.page,
          history: JSON.stringify(recentHistory),
        }),
      });
      this.setState(st => JSON.stringify(st.d?.u) === account ? ({ aiBusy: false, messages: [...st.messages, r] }) : null);
    } catch (e) {
      this.setState(st => JSON.stringify(st.d?.u) === account ? ({ aiBusy: false, messages: [...st.messages, { message: e.message }] }) : null);
    }
  };
  renderAiText = text => {
    const lines = String(text || '').split('\n');
    return lines.map((line, li) => {
      const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
      return (
        <React.Fragment key={li}>
          {parts.map((part, pi) => {
            if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
              return <strong key={pi}>{part.slice(2, -2)}</strong>;
            }
            if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
              return <code key={pi} className="v71-ai-code">{part.slice(1, -1)}</code>;
            }
            return <React.Fragment key={pi}>{part}</React.Fragment>;
          })}
          {li < lines.length - 1 && <br />}
        </React.Fragment>
      );
    });
  };
  render() {
    let { d, busy, error, ai, messages, collapsed, mobile, modalConfirm, toast } = this.state;
    const modalEl = modalConfirm && (
      <div className="v8-confirm-bg" role="dialog" aria-modal="true" onClick={e => { if (e.target === e.currentTarget) this.setState({ modalConfirm: null }); }}>
        <div className="v8-confirm">
          <h3>{modalConfirm.title || 'Konfirmasi Tindakan'}</h3>
          <p>{modalConfirm.message}</p>
          <div className="inline-form">
            <button type="button" className={'btn ' + (modalConfirm.danger ? 'v71-btn-danger' : 'primary')} onClick={() => { const fn = modalConfirm.onConfirm; this.setState({ modalConfirm: null }); fn && fn(); }}>{modalConfirm.confirmLabel || 'Lanjutkan'}</button>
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
      return <><Login app={this} d={d} />{modalEl}{toastEl}{busy && <Loader3D overlay />}{error && <div className="v6-toast">{error}</div>}</>;
    }
    if (d.page === 'lengkapi-data' && d.onboarding_required) {
      return (
        <>
          <OnboardingView key={d.onboarding?.nim || d.u?.ref || 'onb'} app={this} d={d} standalone />
          {modalEl}
          {toastEl}
          {busy && (
            <>
              <div className="v61-progress" aria-hidden="true" />
              <Loader3D overlay />
            </>
          )}
        </>
      );
    }
    const role = d.u.role;
    const roleShort = ROLE[role] || 'Pengguna';
    const activeGroupTitle = findNavGroup(d.page, role);
    const crumbPrefix = activeGroupTitle || ('Portal ' + roleShort);
    const searchPlaceholder = role === 'mahasiswa'
      ? 'Cari layanan atau tanya…'
      : role === 'dosen'
        ? 'Cari NIM/nama/HP bimbingan…'
        : 'Cari NIM/nama/HP atau tanya…';
    return (
      <>
        <a className="v71-skip" href="#main-content">Lewati ke konten utama</a>
        <div className={'app-shell ' + (collapsed ? 'collapsed ' : '') + (mobile ? 'mobile-open' : '')}>
          <aside className="sidebar" id="sidebar">
            <a href="/dashboard"><Brand /></a>
            <div className="portal-label"><Icon name="home" />Portal {roleShort}</div>
            <Navigation d={d} />
            <div className="sidebar-bottom">
              <a className="help-panel" href="/panduan"><Icon name="info" /><span>Panduan penggunaan →</span></a>
              <Form
                app={this}
                d={d}
                action="/logout"
                confirm="Apakah Anda yakin ingin keluar dari portal akademik?"
                confirmTitle="Konfirmasi Keluar"
                confirmLabel="Ya, Keluar"
              >
                <button className="nav-link logout"><Icon name="logout" /><span>Keluar</span></button>
              </Form>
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
              {d.demo && <span className="pill warning">Demo</span>}<span className="crumb"><span className="v8-crumb-root">{crumbPrefix}</span><span className="v8-crumb-sep" aria-hidden="true">/</span><b>{d.title}</b></span>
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
                      const cleanPhone = q.replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '').replace(/[–—−]/g, '-').trim();
                      const isPhoneQ = /^[\d+\-\s().]+$/.test(cleanPhone) && cleanPhone.replace(/\D/g, '').length >= 4;
                      if (isPhoneQ) {
                        if (d.page === 'ta-monitoring') {
                          this.go(url('/ta-monitoring', { q: cleanPhone }));
                        } else {
                          this.go(url('/mahasiswa', { q: cleanPhone }));
                        }
                        return;
                      }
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
                  <span className="v7-avatar">
                    {d.avatar_url ? (
                      <img
                        src={d.avatar_url}
                        alt={d.display_name || roleShort}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }}
                      />
                    ) : (
                      (d.display_name || roleShort).charAt(0).toUpperCase()
                    )}
                  </span>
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
            <Loader3D overlay />
          </>
        )}
        <button className="v6-ai-launch" aria-expanded={ai} onClick={() => this.setState({ ai: !ai })}>
          <Icon name="robot" /> TI Assistant <span aria-hidden="true">✦</span>
        </button>
        {ai && (() => {
          const suggestions = assistantSuggestions(d);
          const showChips = this.state.aiSuggestionsOpen;
          return (
            <section className="v6-ai-panel" aria-label="TI Academic Assistant">
              <header>
                <div className="v71-ai-brand">
                  <span><Icon name="robot" /></span>
                  <div><b>TI Academic Assistant</b><small>Asisten Informasi Akademik</small></div>
                </div>
                <div className="v71-ai-actions">
                  {messages.length > 0 && (
                    <button
                      type="button"
                      className="icon-button"
                      title="Mulai percakapan baru"
                      aria-label="Reset percakapan"
                      disabled={this.state.aiBusy}
                      onClick={() => this.setState({ messages: [], aiSuggestionsOpen: true })}
                    >
                      ↻
                    </button>
                  )}
                  <button type="button" className="icon-button" onClick={() => this.setState({ ai: false })} aria-label="Tutup asisten">×</button>
                </div>
              </header>
              <AssistantHistory messages={messages} busy={this.state.aiBusy}>
                <p className="ai-bubble">
                  Halo! Saya <strong>TI Academic Assistant</strong> yang siap membantu informasi Tugas Akhir, estimasi kelulusan, bimbingan PA, minat &amp; prestasi, riset, dan EDOM sesuai hak akses Anda.
                </p>
                {messages.map((m, i) => (
                  <div key={i} className={'v61-message ' + (m.mine ? 'v61-mine' : '')}>
                    <p className={'ai-bubble ' + (m.mine ? 'mine' : '')}>
                      {m.mine ? m.message : this.renderAiText(m.message)}
                    </p>
                    {m.items?.map((x, j) => <a className="v6-ai-result" key={j} href={x.url}><b>{x.title}</b><small>{x.subtitle}</small></a>)}
                    {m.action?.kind === 'predict' && (
                      <Form app={this} d={d} action="/predict" confirm="Perbarui estimasi masa studi sesuai cakupan akun?">
                        <input type="hidden" name="year" value={m.action.year} />
                        <button className="btn primary small">{m.action.label}</button>
                      </Form>
                    )}
                  </div>
                ))}
                {this.state.aiBusy && <p className="ai-bubble v61-typing"><span aria-hidden="true"><i /><i /><i /></span> Sedang Menjawab…</p>}
              </AssistantHistory>
              <button
                type="button"
                className="v71-suggestion-toggle"
                aria-expanded={showChips}
                onClick={() => this.setState(st => ({ aiSuggestionsOpen: !showChips }))}
              >
                <span>Pertanyaan cepat ({suggestions.length})</span>
                <span aria-hidden="true">{showChips ? '▾' : '▸'}</span>
              </button>
              {showChips && (
                <div className="v6-suggestions">
                  {suggestions.map(q => (
                    <button type="button" className="btn soft small" key={q} disabled={this.state.aiBusy} onClick={() => this.ask(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              )}
              <form className="filterbar" onSubmit={e => { e.preventDefault(); this.ask(this.state.q); }}>
                <input name="assistant_q" aria-label="Pertanyaan akademik" maxLength="400" required value={this.state.q} onChange={e => this.setState({ q: e.target.value })} placeholder="Tanyakan informasi akademik…" />
                <button className="btn primary" aria-label="Kirim pertanyaan" disabled={this.state.aiBusy}><Icon name="arrow" /></button>
              </form>
              <small className="v71-ai-disclaimer">Asisten informasi akademik · Sesuai hak akses akun</small>
            </section>
          );
        })()}
        {modalEl}
        {toastEl}
      </>
    );
  }
}

export { Pages, Login, Navigation, App };
export default App;
