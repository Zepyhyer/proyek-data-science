import React from 'react';
import './topic1.css';

// Topik 1: Integrasi penuh Ruang TA UHO (Beranda, Rekomendasi, Monitoring TA,
// Jadwal Ujian & Cek Bentrok, Profil Dosen, Evaluasi Model) dengan style dasar V7.1.

export const TOPIC1_PAGES = [
  'ta-status',
  'ta-pengajuan',
  'ta-tugas-akhir',
  'ta-beranda',
  'ta-rekomendasi',
  'ta-monitoring',
  'ta-jadwal',
  'ta-beban',
];

const GROUP_LABEL = {
  mahasiswa: 'Tugas Akhir',
  dosen: 'Monitoring Tugas Akhir',
  admin: 'Tugas Akhir',
};

const EYEBROW = {
  mahasiswa: 'PORTAL MAHASISWA · TUGAS AKHIR',
  dosen: 'PORTAL DOSEN PA · TUGAS AKHIR',
  admin: 'PORTAL ADMIN · TUGAS AKHIR',
  kajur: 'PORTAL KETUA JURUSAN · TUGAS AKHIR',
};

const SUB_BY_ROLE = {
  'ta-status': () => 'Pantau tahap pengerjaan, batas waktu 90/180 hari, serta pembimbing dan penguji tugas akhir Anda.',
  'ta-pengajuan': () =>
    'Ajukan judul tugas akhir Anda. Sistem langsung menampilkan Pembimbing 1, Pendamping (P2), dan Dosen Penguji otomatis; perubahan maupun penolakan dari Admin akan otomatis terupdate di sini.',
  'ta-tugas-akhir': () =>
    'Ringkasan jumlah dan daftar tugas akhir mahasiswa di mana Anda bertugas sebagai Pembimbing 1, Pendamping (P2), maupun Dosen Penguji.',
  'ta-beranda': () =>
    'Rekomendasi pembimbing berbasis keahlian, pemantauan progres tugas akhir 90/180 hari, dan penjadwalan ujian 4 ruangan.',
  'ta-rekomendasi': role =>
    role === 'admin'
      ? 'Tinjau pengajuan judul mahasiswa, ubah atau sahkan Pembimbing 1, Pendamping (P2), dan Tim Penguji, atau tolak pengajuan judul yang perlu direvisi.'
      : 'Lihat pengajuan judul mahasiswa dan simulasikan rekomendasi pembimbing atau penguji. Perubahan resmi hanya dilakukan oleh Admin Prodi.',
  'ta-monitoring': role =>
    role === 'dosen'
      ? 'Pemantauan progres tugas akhir mahasiswa terkait Anda. Batas wajar: Proposal ≤90 hari dan Skripsi ≤180 hari.'
      : 'Pemantauan progres tugas akhir angkatan 2020–2023. Batas wajar: Proposal ≤90 hari dan Skripsi ≤180 hari.',
  'ta-jadwal': role =>
    role === 'mahasiswa'
      ? 'Lihat jadwal ujian proposal, hasil, atau sidang tugas akhir Anda yang ditetapkan oleh Admin Prodi (khusus hari Jumat).'
      : role === 'dosen'
        ? 'Menampilkan khusus jadwal ujian hari Jumat di mana Anda bertugas sebagai Pembimbing atau Penguji (maks. 2 mahasiswa di jam yang sama).'
        : 'Tentukan jadwal ujian resmi khusus hari Jumat pada 3 sesi (Pagi 08:00–10:00 · Siang 13:00–15:00 · Sore 15:30–17:30). Setiap dosen maksimal 2 mahasiswa di jam yang sama.',
  'ta-beban': role =>
    role === 'dosen'
      ? 'Lihat profil keahlian, bobot & kuota bimbingan pribadi Anda per semester (maks. 8 P1, 8 P2, 12 Penguji · lebih dari batas ditandai OVER), serta jadwal mengajar Anda.'
      : 'Beban aktif otomatis berkurang saat mahasiswa lulus dan bertambah saat ada pengajuan baru. Kuota seragam seluruh dosen (TI & MIPA): maks. 8 P1, 8 P2, 12 Penguji / semester (lebih dari batas tetap diizinkan dengan tanda OVER).',
};

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const HARI_KERJA = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
const ROLES_LABEL = {P1: 'Pembimbing 1', P2: 'Pembimbing 2', Penguji: 'Penguji'};
const KBK_LABEL = {
  KCV: 'KCV · Komputasi & Visi Komputer',
  KBJ: 'KBJ · Komputasi Berbasis Jaringan',
  RPL: 'RPL · Rekayasa Perangkat Lunak',
};
const STATUS_METODE = {
  Heuristik: 'Penyusunan Cepat',
  FAIL_2: 'Slot Terlalu Ketat (1/sesi)',
  OPTIMAL: 'Optimal Menyeluruh',
  FEASIBLE_TL: 'Jadwal Terpenuhi (Siap Pakai)',
};

const num = (v, n = 0) =>
  v == null || v === '' || Number.isNaN(Number(v))
    ? '—'
    : Number(v).toLocaleString('id-ID', {minimumFractionDigits: n, maximumFractionDigits: n});

const pctFmt = (val, d = 1) =>
  val == null || Number.isNaN(Number(val))
    ? '—'
    : Number(val).toLocaleString('id-ID', {minimumFractionDigits: d, maximumFractionDigits: d}) + '%';

const dash = v => (v == null || v === '' ? '—' : v);

const unique = (rows, k) => [...new Set(rows.map(r => r[k]).filter(Boolean))].sort();

const dateId = s => {
  if (!s) return '—';
  const d = new Date(s + 'T00:00:00');
  return Number.isNaN(d.getTime())
    ? s
    : d.toLocaleDateString('id-ID', {day: 'numeric', month: 'short', year: 'numeric'});
};

const dateTimeId = iso => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso.slice(0, 16).replace('T', ' ')
    : d.toLocaleString('id-ID', {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'});
};

const initials = name =>
  String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();

const adaIrisan = s => !!s.Konflik && s.Konflik !== 'Aman';

const kategoriKind = (k, lewat) =>
  lewat || String(k || '').startsWith('Periksa')
    ? 'danger'
    : ['Lulus', 'Dalam batas'].includes(k)
      ? 'success'
      : 'pending';

function downloadCsv(rows, name, columns) {
  if (!rows.length) return;
  const keys = columns || Object.keys(rows[0]);
  const esc = x => {
    let val = String(x ?? '');
    if (/^\s*[=+@-]/.test(val) && !Number.isFinite(Number(val))) val = "'" + val;
    return '"' + val.replaceAll('"', '""') + '"';
  };
  const csv = [keys, ...rows.map(r => keys.map(k => r[k]))].map(a => a.map(esc).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff', csv], {type: 'text/csv;charset=utf-8'}));
  a.download = name + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ------------------------------------------------------------------ sidebar */
export function Topic1Nav({d, Icon}) {
  const items = (d.nav || []).filter(([p]) => TOPIC1_PAGES.includes(p));
  const active = items.some(([p]) => p === d.page);
  const [open, setOpen] = React.useState(active);
  React.useEffect(() => {
    if (active) setOpen(true);
  }, [active]);
  if (!items.length) return null;
  const label = GROUP_LABEL[d.u.role] || 'Tugas Akhir';
  return (
    <div className="v71-nav-group t1-nav">
      <span className="nav-label">TUGAS AKHIR</span>
      <button
        type="button"
        className={'nav-link t1-parent' + (active && !open ? ' active' : active ? ' has-active' : '')}
        aria-expanded={open}
        aria-controls="t1-submenu"
        onClick={() => setOpen(o => !o)}
      >
        <Icon name="cap" />
        <span>{label}</span>
        <svg
          className={'t1-chevron' + (open ? ' open' : '')}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="t1-submenu" id="t1-submenu">
          {items.map(([p, l, ic]) => (
            <a
              key={p}
              className={'nav-link t1-sub' + (d.page === p ? ' active' : '')}
              href={'/' + p}
              aria-current={d.page === p ? 'page' : undefined}
            >
              <Icon name={ic} />
              <span>{l}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- shared helpers */
function useSection(section) {
  const [state, setState] = React.useState({loading: true, data: null, error: ''});
  React.useEffect(() => {
    let live = true;
    setState({loading: true, data: null, error: ''});
    fetch('/api/topik1/' + section, {headers: {Accept: 'application/json'}, credentials: 'same-origin'})
      .then(async r => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.detail || body.error || 'Gagal memuat data.');
        return body;
      })
      .then(data => live && setState({loading: false, data, error: ''}))
      .catch(e => live && setState({loading: false, data: null, error: e.message}));
    return () => {
      live = false;
    };
  }, [section]);
  return state;
}

function AnimNum({value}) {
  const [display, setDisplay] = React.useState(null);
  const elRef = React.useRef(null);
  React.useEffect(() => {
    let frame = 0;
    let obs = null;
    const motionOk = () =>
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('motion-on') &&
      !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

    const start = () => {
      cancelAnimationFrame(frame);
      obs?.disconnect();
      const text = String(value ?? '—');
      const match = text.match(/^(-?\d+(?:[.,]\d+)?)(%)?$/);
      if (!motionOk() || !match) {
        setDisplay(null);
        return;
      }
      const target = Number(match[1].replace(',', '.'));
      if (!Number.isFinite(target) || target === 0) {
        setDisplay(null);
        return;
      }
      const decimals = (match[1].split(/[.,]/)[1] || '').length;
      const run = () => {
        if (!motionOk()) {
          setDisplay(null);
          return;
        }
        let begin;
        const tick = now => {
          if (!motionOk()) {
            setDisplay(null);
            return;
          }
          if (begin === undefined) begin = now;
          const progress = Math.min(1, (now - begin) / 850);
          const n = target * (1 - Math.pow(1 - progress, 3));
          setDisplay(
            progress === 1
              ? null
              : n.toLocaleString('id-ID', {
                  useGrouping: false,
                  minimumFractionDigits: decimals,
                  maximumFractionDigits: decimals,
                }) + (match[2] || '')
          );
          if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      };
      if (typeof window !== 'undefined' && 'IntersectionObserver' in window && elRef.current) {
        obs = new IntersectionObserver(
          entries => {
            if (entries.some(e => e.isIntersecting)) {
              obs.disconnect();
              run();
            }
          },
          {threshold: 0.15}
        );
        obs.observe(elRef.current);
      } else {
        run();
      }
    };

    start();
    const onToggle = () => start();
    window.addEventListener('v61-motion', onToggle);
    return () => {
      window.removeEventListener('v61-motion', onToggle);
      cancelAnimationFrame(frame);
      obs?.disconnect();
    };
  }, [value]);

  const raw = value ?? '—';
  return (
    <span className="v61-number" ref={elRef}>
      <span className="v61-number-visual" aria-hidden="true">
        {display !== null ? display : raw}
      </span>
      <span className="v61-number-exact">{raw}</span>
    </span>
  );
}

function Loader({state, children}) {
  if (state.loading) {
    return (
      <div className="v61-skeleton t1-skeleton" role="status">
        <b>Memuat data tugas akhir…</b>
        <div className="v61-skeleton-grid">
          {[0, 1, 2, 3].map(i => (
            <div key={i} />
          ))}
        </div>
        <div className="v61-skeleton-body" />
      </div>
    );
  }
  if (state.error) return <div className="error" role="alert">{state.error}</div>;
  return children(state.data);
}

function Pill({kind = 'pending', children}) {
  return <span className={'pill ' + kind}>{children}</span>;
}

function KbkBadge({value}) {
  return <span className={'t1-kbk t1-kbk-' + (value || 'other')}>{value || '—'}</span>;
}

function Person({name, sub, nim}) {
  return (
    <div className="person">
      <span className="avatar">{(name || '?')[0]}</span>
      <div>
        <b>{nim ? <a className="t1-link" href={'/detail/' + nim}>{name}</a> : name}</b>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

function Empty({icon = 'info', title, children, ui}) {
  return (
    <div className="empty-state">
      <ui.Icon name={icon} />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

function NoteStrip({ui, children}) {
  return (
    <div className="t1-note-strip">
      <ui.Icon name="info" />
      <span>{children}</span>
    </div>
  );
}

function TimDosenGrid({p1, p2, pengujiList = []}) {
  return (
    <div className="t1-tim-grid">
      <div className="t1-summary-pair">
        <div>
          <small>Pembimbing 1 (Utama)</small>
          <b>{p1 || '—'}</b>
        </div>
        <div>
          <small>Pembimbing 2 (Pendamping)</small>
          <b>{p2 || '—'}</b>
        </div>
      </div>
      <div className="t1-penguji-box">
        <small>Tim Dosen Penguji</small>
        {pengujiList.length ? (
          <div className="t1-penguji-list">
            {pengujiList.map((nama, idx) => (
              <span className="t1-penguji-chip" key={nama + idx}>
                <b>P{idx + 1}:</b> {nama}
              </span>
            ))}
          </div>
        ) : (
          <span className="muted">Belum ditetapkan</span>
        )}
      </div>
    </div>
  );
}

function RiwayatPerubahan({items = []}) {
  if (!items.length) return null;
  return (
    <div className="t1-history">
      <div className="t1-history-title">Riwayat status &amp; penetapan dosen</div>
      {items.map(h => {
        const isReject = h.aksi === 'Ditolak';
        const isRestore = h.aksi === 'Dipulihkan';
        const isEdit = h.aksi === 'Diubah';
        const p1Changed = isEdit && h.p1_lama && h.p1_lama !== h.p1_baru;
        const p2Changed = isEdit && h.p2_lama && h.p2_lama !== h.p2_baru;
        const uChanged = isEdit && h.penguji_lama && h.penguji_lama !== h.penguji_baru;
        const pillKind = isReject ? 'danger' : h.aksi === 'Otomatis' || isEdit ? 'pending' : 'success';
        const pillLabel = isReject
          ? 'Ditolak Admin'
          : isRestore
            ? 'Diterima Kembali & Ditetapkan'
            : h.aksi === 'Otomatis'
              ? 'Rekomendasi Otomatis'
              : isEdit
                ? 'Diubah Admin'
                : 'Disahkan Admin';
        return (
          <article className="v6-note t1-history-item" key={h.id}>
            <div className="t1-sub-head">
              <Pill kind={pillKind}>{pillLabel}</Pill>
              <small className="t1-inline-small">
                {dateTimeId(h.created_at)} · oleh {h.oleh}
              </small>
            </div>
            <div className="t1-history-body">
              {isReject ? (
                <>
                  <div className="red-text">
                    <b>Pengajuan judul ditolak oleh Admin.</b>
                  </div>
                  {h.catatan && (
                    <div>
                      <b>Alasan penolakan:</b> {h.catatan}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div>
                    <b>Pembimbing 1:</b>{' '}
                    {p1Changed ? (
                      <>
                        <span className="t1-old">{h.p1_lama}</span> → <b className="blue-text">{h.p1_baru}</b>
                      </>
                    ) : (
                      h.p1_baru
                    )}
                  </div>
                  <div>
                    <b>Pendamping (P2):</b>{' '}
                    {p2Changed ? (
                      <>
                        <span className="t1-old">{h.p2_lama}</span> → <b className="blue-text">{h.p2_baru}</b>
                      </>
                    ) : (
                      h.p2_baru
                    )}
                  </div>
                  {(h.penguji_baru || h.penguji_lama) && (
                    <div>
                      <b>Penguji:</b>{' '}
                      {uChanged ? (
                        <>
                          <span className="t1-old">{h.penguji_lama}</span> → <b className="blue-text">{h.penguji_baru}</b>
                        </>
                      ) : (
                        h.penguji_baru || '—'
                      )}
                    </div>
                  )}
                  {h.catatan && <small>Catatan: {h.catatan}</small>}
                </>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function NotesCard({items, ui}) {
  return <div className="portal-info-fold"><details><summary aria-label="Catatan dan batasan sistem" title="Catatan dan batasan sistem"><ui.Icon name="info"/></summary><div className="portal-info-content"><b>Catatan &amp; Batasan Sistem</b><ul className="t1-notes">{items.map(t=><li key={t}>{t}</li>)}</ul></div></details></div>;
}

function SlotsCard({profiles, ui}) {
  const groups = unique(profiles, 'KBK');
  return (
    <ui.Card
      title={<><ui.Icon name="users" /> Ketersediaan Pembimbing 1 per KBK</>}
      sub="Jumlah dosen dengan sisa kuota P1 per semester (kuota seragam maks. 8 · lebih dari 8 ditandai OVER)."
    >
      <div className="t1-slots-list">
        {groups.map(g => {
          const people = profiles.filter(r => r.KBK === g);
          const left = people.filter(r => r.P1 < (r.Kapasitas_P1 || 8)).length;
          return (
            <div className="t1-slot-row" key={g}>
              <KbkBadge value={g} />
              <div className="t1-slot-blocks" aria-label={g + ': ' + left + ' dari ' + people.length + ' dosen tersedia'}>
                {people.map((_, i) => (
                  <span key={i} className={i < left ? 'filled t1-kbk-' + g : ''} />
                ))}
              </div>
              <b className="t1-slot-count">
                {left} / {people.length}
              </b>
            </div>
          );
        })}
      </div>
    </ui.Card>
  );
}

function OverTag({used, cap}) {
  const over = Math.max(0, Number(used || 0) - Number(cap || 0));
  if (!over) return null;
  return <span className="t1-over-pill">OVER +{over}</span>;
}

function Meter({used, cap}) {
  const pct = cap ? Math.min(100, Math.round((used / cap) * 100)) : 0;
  const over = Math.max(0, Number(used || 0) - Number(cap || 0));
  return (
    <div className="t1-meter" title={over > 0 ? used + ' dari ' + cap + ' (OVER +' + over + ')' : used + ' dari ' + cap}>
      <span className="t1-meter-head">
        <span>
          <b className={over > 0 ? 'red-text' : ''}>{used}</b> / {cap}
        </span>
        {over > 0 && <span className="t1-over-pill">OVER +{over}</span>}
      </span>
      <div className="t1-track">
        <i style={{width: pct + '%'}} className={pct >= 100 ? 'full' : pct >= 75 ? 'high' : ''} />
      </div>
    </div>
  );
}

function Pagination({page, pages, onChange}) {
  if (pages <= 1) return null;
  const numbers = [...new Set([1, ...Array.from({length: 5}, (_, i) => page + i - 2).filter(i => i > 0 && i <= pages), pages])].sort(
    (a, b) => a - b
  );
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

/* ----------------------------------------------------- 1. beranda ta (admin) */
function BerandaTA({ui}) {
  const state = useSection('ringkasan');
  const [showQuick, setShowQuick] = React.useState(true);

  return (
    <Loader state={state}>
      {data => {
        const st = data.stats;
        const profiles = data.profiles || [];
        const hbCount = profiles.filter(p => p.Homebase).length;
        const mipaCount = profiles.length - hbCount;
        const sisaP1 = profiles.reduce((n, r) => n + Math.max(0, (r.Kapasitas_P1 || 8) - r.P1), 0);
        const pctLulus = st.total ? (st.lulus / st.total) * 100 : 0;
        const covered = st.total - (st.belum_tgl || 0);
        const covPct = st.total ? (covered / st.total) * 100 : 0;

        const statusBars = [
          ['Lulus / Wisuda', st.lulus || 0, 'green'],
          ['Belum proposal', st.belum_proposal || 0, 'gold'],
          ['Periksa >90/180 hari', st.periksa || 0, 'red'],
          ['Angkatan 2023 (TA)', st.belum_tgl || 0, 'muted'],
          ['Dalam batas wajar', st.dalam_batas || 0, 'blue'],
        ];
        const maxBar = Math.max(1, ...statusBars.map(x => x[1]));

        return (
          <>
            {data.pengajuan_menunggu > 0 && (
              <div className="flash t1-alert-bar" role="status">
                <span>
                  Ada <b>{num(data.pengajuan_menunggu)} pengajuan judul TA mahasiswa</b> (rekomendasi otomatis) yang dapat ditinjau atau diubah oleh Admin.
                </span>
                <a className="btn primary small" href="/ta-rekomendasi">
                  Tinjau di Rekomendasi Dosen <ui.Icon name="arrow" />
                </a>
              </div>
            )}

            {showQuick && (
              <section className="card v6-card v71-quickstart">
                <div className="v71-quick-heading">
                  <div>
                    <h3>Mulai dari sini</h3>
                    <p>Pilih salah satu fitur utama Tugas Akhir yang ingin Anda gunakan.</p>
                  </div>
                  <button type="button" className="text-button" onClick={() => setShowQuick(false)}>
                    Sembunyikan
                  </button>
                </div>
                <div className="v71-quick-links">
                  <a href="/ta-rekomendasi">
                    <ui.Icon name="target" />
                    <span>Rekomendasi pembimbing</span>
                    <ui.Icon name="arrow" />
                  </a>
                  <a href="/ta-monitoring">
                    <ui.Icon name="chart" />
                    <span>Monitoring 90/180 hari</span>
                    <ui.Icon name="arrow" />
                  </a>
                  <a href="/ta-jadwal">
                    <ui.Icon name="clock" />
                    <span>Jadwal ujian 4 ruangan</span>
                    <ui.Icon name="arrow" />
                  </a>
                </div>
              </section>
            )}

            <div className="stats">
              <ui.Stat
                name="Total dosen kandidat"
                v={num(profiles.length)}
                icon="users"
                color="blue"
                sub={hbCount + ' Homebase TI · ' + mipaCount + ' MIPA'}
              />
              <ui.Stat
                name="Melewati 90/180 hari"
                v={num(st.periksa)}
                icon="alert"
                color="red"
                sub="Perlu verifikasi prodi"
              />
              <ui.Stat
                name="Kuota P1 tersisa"
                v={num(sisaP1)}
                icon="check"
                color="green"
                sub={
                  'Seragam maks. 8 / semester' +
                  (profiles.some(p => p.P1 > (p.Kapasitas_P1 || 8))
                    ? ' · ' + profiles.filter(p => p.P1 > (p.Kapasitas_P1 || 8)).length + ' dosen OVER'
                    : '')
                }
              />
              <ui.Stat
                name="Jadwal ujian riil"
                v={num(data.jadwal_riil_total)}
                icon="clock"
                color="gold"
                sub={num(data.jadwal_total) + ' jadwal otomatis Jumat'}
              />
            </div>

            <ui.Card
              cls="v7-overview v71-overview"
              title={<><ui.Icon name="cap" /> Ringkasan Tugas Akhir Program Studi</>}
              action={
                <a className="btn primary" href="/ta-rekomendasi">
                  <ui.Icon name="target" /> Buka Rekomendasi
                </a>
              }
            >
              <div className="v71-overview-grid">
                <div className="v71-rate">
                  <div className="v71-ring" style={{'--rate': Math.max(0, Math.min(100, pctLulus)) + '%'}}>
                    <div>
                      <strong><AnimNum value={pctFmt(pctLulus, 1)} /></strong>
                    </div>
                  </div>
                  <div className="v71-rate-label">
                    Sudah lulus
                    <ui.Info label="Tingkat kelulusan data">
                      Proporsi mahasiswa berstatus Lulus/Wisuda dari {num(st.total)} mahasiswa pada data monitoring angkatan 2020–2023.
                    </ui.Info>
                  </div>
                </div>

                <div className="v71-metric v71-metric-red">
                  <div className="v71-metric-top">
                    <span className="v71-metric-icon">
                      <ui.Icon name="alert" />
                    </span>
                    <ui.Info label="Ambang batas durasi">
                      Batas pemantauan Program Studi: Proposal maksimal 90 hari dan Skripsi maksimal 180 hari.
                    </ui.Info>
                  </div>
                  <strong><AnimNum value={num(st.periksa)} /></strong>
                  <b>Melewati batas durasi</b>
                  <small>Proposal &gt;90 hr / Skripsi &gt;180 hr</small>
                </div>

                <div className="v71-metric v71-metric-blue">
                  <div className="v71-metric-top">
                    <span className="v71-metric-icon">
                      <ui.Icon name="database" />
                    </span>
                    <ui.Info label="Cakupan monitoring">
                      Jumlah mahasiswa yang telah memiliki status atau tanggal tahap terukur dari seluruh 355 mahasiswa 2020–2023.
                    </ui.Info>
                  </div>
                  <strong>
                    <AnimNum value={num(covered)} />
                    <span className="v71-denominator"> / {num(st.total)}</span>
                  </strong>
                  <b>Cakupan monitoring 2020–2023</b>
                  <div className="v71-coverage">
                    <div className="v7-coverage-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(covPct)}>
                      <i style={{width: covPct + '%'}} />
                    </div>
                    <small>{pctFmt(covPct, 1)}</small>
                  </div>
                </div>

                <div className="v71-metric v71-metric-green">
                  <div className="v71-metric-top">
                    <span className="v71-metric-icon">
                      <ui.Icon name="clock" />
                    </span>
                    <ui.Info label="Jadwal ujian hari Jumat">
                      Kandidat dengan penguji lengkap yang dijadwalkan khusus hari Jumat (Pagi, Siang, Sore) pada 4 ruangan paralel.
                    </ui.Info>
                  </div>
                  <strong><AnimNum value={num(data.jadwal_total)} /></strong>
                  <b>Jadwal Otomatis Jumat</b>
                  <small>Pagi · Siang · Sore · 4 ruang paralel</small>
                </div>
              </div>
              <div className="v71-overview-footer">
                <span>
                  <ui.Icon name="info" /> Beban dosen aktif mengecualikan mahasiswa Lulus/Wisuda.
                </span>
                <a href="/ta-monitoring">
                  Buka Monitoring TA <ui.Icon name="arrow" />
                </a>
              </div>
            </ui.Card>

            <div className="two-col t1-equal-grid">
              <ui.Card
                title={<><ui.Icon name="bars" /> Distribusi Status Monitoring TA</>}
                sub={'Rekap ' + num(st.total) + ' mahasiswa angkatan ' + Object.keys(st.per_angkatan).join('–')}
              >
                <ul className="t1-bars">
                  {statusBars.map(([lbl, cnt, tone]) => (
                    <li key={lbl}>
                      <span>{lbl}</span>
                      <div className={'progress t1-prog-' + tone}>
                        <i style={{width: Math.round((cnt / maxBar) * 100) + '%'}} />
                      </div>
                      <em>{num(cnt)}</em>
                    </li>
                  ))}
                </ul>
              </ui.Card>

              <SlotsCard profiles={profiles} ui={ui} />
            </div>

            <ui.Card
              title={<><ui.Icon name="alert" /> Mahasiswa Paling Lama di Tahap Saat Ini</>}
              sub={'Batas acuan mayoritas mahasiswa: ' + num(data.q75, 0) + ' hari'}
              action={
                <a className="btn soft small" href="/ta-monitoring">
                  Lihat semua <ui.Icon name="arrow" />
                </a>
              }
            >
              <ui.Table
                head={['Mahasiswa / NIM', 'Angkatan', 'Tahap', 'Lama Pengerjaan', 'Status Durasi']}
                rows={data.top_lewat.map(r => [
                  <Person name={r.nama} sub={r.nim} />,
                  r.angkatan,
                  r.tahap,
                  <span className="red-text t1-strong">{num(r.hari_n)} hari</span>,
                  <Pill kind="danger">{r.kategori}</Pill>,
                ])}
              />
            </ui.Card>

            <NotesCard items={data.catatan} ui={ui} />
          </>
        );
      }}
    </Loader>
  );
}

/* ------------------------------------------------- 2. status ta (mahasiswa) */
const stepIndex = t => (t === 'Belum Proposal' ? 0 : t === 'Proposal' ? 1 : t === 'Wisuda' ? 3 : t ? 2 : 0);

function StatusSaya({ui}) {
  const state = useSection('status');
  return (
    <Loader state={state}>
      {data => {
        if (!data.found) {
          return (
            <ui.Card title={<><ui.Icon name="book" /> Status TA Saya</>}>
              <Empty ui={ui} icon="book" title="Belum ada data TA">
                Data tugas akhir untuk NIM Anda belum tercatat pada data monitoring. Hubungi admin program studi jika Anda sudah mulai mengajukan judul.
              </Empty>
            </ui.Card>
          );
        }
        const r = data.row;
        const now = stepIndex(r.tahap);
        const sisa = r.sisa_hari;
        const latestSub = (data.pengajuan || [])[0];
        const latestActiveSub = (data.pengajuan || []).find(x => x.status !== 'Ditolak');
        const p1Display = latestActiveSub?.p1_nama || (dash(r.P1) !== '—' ? r.P1 : '');
        const p2Display = latestActiveSub?.p2_nama || (dash(r.P2) !== '—' ? r.P2 : '');
        const pengujiDisplay = latestActiveSub?.penguji_nama || '';
        return (
          <>
            <ui.Card cls="v71-student-profile">
              <div className="v71-person-hero">
                <div className="v71-person-avatar">{initials(r.nama)}</div>
                <div className="v71-person-name">
                  <span className="eyebrow">DATA TUGAS AKHIR MAHASISWA</span>
                  <h2>{r.nama}</h2>
                  <p>
                    {r.nim} · Angkatan {r.angkatan}
                  </p>
                  <Pill kind={kategoriKind(r.kategori, r.lewat_batas)}>{r.kategori}</Pill>
                </div>
                <div className="v71-advisor">
                  <ui.Icon name="users" />
                  <div>
                    <small>Pembimbing 1 (Utama)</small>
                    <b>{p1Display || 'Belum ditetapkan'}</b>
                  </div>
                </div>
              </div>
              <div className="v71-profile-stats t1-status-stats">
                <ui.Stat
                  name="Tahap saat ini"
                  v={r.tahap}
                  icon="book"
                  color={r.tahap === 'Wisuda' ? 'green' : 'blue'}
                  sub={'Langkah ' + (now + 1) + ' dari ' + data.alur.length}
                />
                <ui.Stat
                  name="Lama di tahap ini"
                  v={r.hari_n == null ? '—' : num(r.hari_n)}
                  icon="clock"
                  color={r.lewat_batas ? 'red' : 'blue'}
                  sub={r.batas_hari ? 'hari · batas wajar ' + r.batas_hari + ' hari' : 'belum ada tanggal tahap'}
                />
                <ui.Stat
                  name={r.lewat_batas ? 'Melewati batas' : 'Sisa batas waktu'}
                  v={sisa == null ? '—' : num(Math.abs(sisa))}
                  icon={r.lewat_batas ? 'alert' : 'check'}
                  color={r.lewat_batas ? 'red' : sisa == null ? 'gold' : 'green'}
                  sub={sisa == null ? 'Belum berlaku batas waktu' : r.lewat_batas ? 'hari melewati batas wajar' : 'hari tersisa di tahap ini'}
                />
              </div>
            </ui.Card>

            {latestSub && (
              <ui.Card
                title={<><ui.Icon name="file" /> Pengajuan Judul, Pendamping &amp; Penguji Terbaru</>}
                sub={
                  latestSub.status === 'Ditolak'
                    ? 'Ditolak oleh ' + latestSub.ditetapkan_oleh + ' · ' + dateTimeId(latestSub.updated_at)
                    : latestSub.status === 'Ditetapkan'
                      ? 'Terakhir diperbarui oleh ' + latestSub.ditetapkan_oleh + ' · ' + dateTimeId(latestSub.updated_at)
                      : 'Dihasilkan otomatis pada ' + dateTimeId(latestSub.created_at) + ' · Dapat diperbarui atau ditolak Admin Prodi'
                }
                action={
                  <a className={'btn small ' + (latestSub.status === 'Ditolak' ? 'primary' : 'soft')} href="/ta-pengajuan">
                    {latestSub.status === 'Ditolak' ? 'Ajukan Judul Baru' : 'Kelola Pengajuan'} <ui.Icon name="arrow" />
                  </a>
                }
              >
                <div className={'t1-sub-item' + (latestSub.status === 'Ditolak' ? ' t1-sub-rejected' : '')}>
                  <div className="t1-sub-head">
                    <Pill kind={latestSub.status === 'Ditolak' ? 'danger' : latestSub.status === 'Ditetapkan' ? 'success' : 'pending'}>
                      {latestSub.status === 'Ditolak'
                        ? 'Ditolak Admin'
                        : latestSub.status === 'Ditetapkan'
                          ? 'Diperbarui Admin'
                          : 'Rekomendasi Otomatis'}
                    </Pill>
                    {latestSub.status !== 'Ditolak' && latestSub.diubah && (
                      <Pill kind="pending">Update Admin {latestSub.jumlah_perubahan}x</Pill>
                    )}
                    <KbkBadge value={latestSub.kbk_pilihan || latestSub.kbk_prediksi} />
                  </div>
                  <b>{latestSub.judul}</b>
                  {latestSub.status === 'Ditolak' ? (
                    <div className="t1-reject-notice" role="status">
                      <ui.Icon name="alert" />
                      <div>
                        <b>Pengajuan judul ini ditolak oleh Admin Prodi</b>
                        <p>{latestSub.catatan || 'Silakan revisi topik/judul Anda dan ajukan kembali melalui menu Pengajuan Judul TA.'}</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <TimDosenGrid p1={latestSub.p1_nama} p2={latestSub.p2_nama} pengujiList={latestSub.penguji_list} />
                      {latestSub.catatan && <small>Catatan Admin: {latestSub.catatan}</small>}
                    </>
                  )}
                  <RiwayatPerubahan items={latestSub.riwayat} />
                </div>
              </ui.Card>
            )}

            <ui.Card
              title={<><ui.Icon name="chart" /> Tahapan Tugas Akhir</>}
              sub="Posisi tahapan Anda saat ini dari persiapan proposal hingga wisuda."
            >
              <ol className="t1-steps">
                {data.alur.map((s, i) => (
                  <li key={s} className={i < now ? 'done' : i === now ? 'now' : ''}>
                    <span className="t1-dot">{i < now ? '✓' : i + 1}</span>
                    <b>{s}</b>
                    <small>{i < now ? 'Selesai' : i === now ? 'Sedang berjalan' : 'Tahap berikutnya'}</small>
                  </li>
                ))}
              </ol>
            </ui.Card>

            <div className="two-col t1-equal-grid">
              <ui.Card title={<><ui.Icon name="users" /> Susunan Pembimbing &amp; Penguji</>}>
                <ui.Table
                  head={['Peran', 'Nama Dosen']}
                  rows={[
                    ['Pembimbing 1 (Utama)', p1Display ? <b>{p1Display}</b> : <span className="muted">Belum ditetapkan</span>],
                    ['Pembimbing 2 (Pendamping)', p2Display ? <b>{p2Display}</b> : <span className="muted">Belum ditetapkan</span>],
                    ['Tim Penguji', pengujiDisplay ? <b>{pengujiDisplay}</b> : <span className="muted">Belum ditetapkan</span>],
                    ['Dosen PA', dash(r.pa) === '—' ? <span className="muted">Belum tercatat</span> : r.pa],
                  ]}
                />
              </ui.Card>
              <ui.Card title={<><ui.Icon name="arrow" /> Langkah Berikutnya</>}>
                <ul className="t1-notes">
                  {r.tahap === 'Belum Proposal' && (
                    <li>
                      Siapkan rancangan judul dan abstrak singkat, lalu kirim melalui menu{' '}
                      <a className="t1-link" href="/ta-pengajuan">
                        Pengajuan Judul TA
                      </a>
                      . Penetapan pembimbing akan diproses oleh Dosen/Prodi.
                    </li>
                  )}
                  {r.tahap === 'Proposal' && (
                    <li>
                      Selesaikan naskah proposal dan ajukan seminar. Batas pemantauan Prodi adalah <b>{data.batas.Proposal} hari</b>.
                    </li>
                  )}
                  {['Skripsi', 'Tugas Akhir'].includes(r.tahap) && (
                    <li>
                      Lanjutkan bimbingan dan penulisan skripsi. Batas pemantauan Prodi adalah <b>{data.batas.Skripsi} hari</b>.
                    </li>
                  )}
                  {r.tahap === 'Wisuda' && <li>Seluruh tahapan tugas akhir Anda telah selesai.</li>}
                  <li>
                    Periksa jadwal ujian Anda pada menu <a className="t1-link" href="/ta-jadwal">Jadwal Ujian</a>.
                  </li>
                  <li>Jadwal pembimbing dan ujian diperbarui otomatis sesuai penetapan Admin Prodi dan Ketua Jurusan.</li>
                </ul>
              </ui.Card>
            </div>
          </>
        );
      }}
    </Loader>
  );
}

/* ------------------------------------------ 2b. pengajuan judul (mahasiswa) */
const CONTOH = 'Klasifikasi penyakit daun padi menggunakan Convolutional Neural Network';

function PengajuanJudul({app, d, ui}) {
  const state = useSection('pengajuan');
  const [items, setItems] = React.useState(null);
  const [similarity,setSimilarity]=React.useState(null);
  const [similarityBusy,setSimilarityBusy]=React.useState(false);
  const checkTitle=async()=>{
    setSimilarityBusy(true);setSimilarity(null);
    try{const res=await fetch('/api/topik4/kemiripan',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':d.csrf||''},body:JSON.stringify({judul:judul.trim(),abstrak:abstrak.trim(),top_k:3})});if(!res.ok)throw Error('Pemeriksaan belum tersedia');const info=await res.json();setSimilarity(info)}
    catch(e){setSimilarity({ringkasan:e.message})}finally{setSimilarityBusy(false)}
  };
  const [judul, setJudul] = React.useState(d.query?.judul || '');
  const [abstrak, setAbstrak] = React.useState('');
  const [kbk, setKbk] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');

  React.useEffect(() => {
    if (d.query?.judul) setJudul(d.query.judul);
  }, [d.query?.judul]);

  React.useEffect(() => {
    if (state.data?.items) setItems(state.data.items);
  }, [state.data]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch('/api/topik1/pengajuan', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
        body: JSON.stringify({judul, abstrak, kbk}),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal mengajukan judul.');
      setItems(out.items || []);
      setJudul('');
      setAbstrak('');
      setKbk('');
      setNotice('Judul berhasil diajukan! Usulan pembimbing & penguji menunggu pengesahan Admin/Kajur.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function doCancelItem(pid) {
    setError('');
    setNotice('');
    try {
      const r = await fetch('/api/topik1/pengajuan/' + pid + '/batal', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
        body: '{}',
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal membatalkan pengajuan.');
      setItems(out.items || []);
      setNotice('Pengajuan judul dibatalkan.');
    } catch (err) {
      setError(err.message);
    }
  }

  function cancelItem(pid) {
    if (app?.askConfirm) {
      app.askConfirm('Batalkan pengajuan judul TA ini? Anda dapat mengajukan judul baru setelah dibatalkan.', () => doCancelItem(pid));
    } else if (window.confirm('Batalkan pengajuan judul ini?')) {
      doCancelItem(pid);
    }
  }

  function reviseFrom(item) {
    setJudul(item.judul || '');
    setAbstrak(item.abstrak || '');
    setKbk(item.kbk_pilihan || '');
    setError('');
    setNotice('Judul sebelumnya disalin ke formulir. Silakan perbaiki judul/abstrak sesuai catatan Admin lalu ajukan kembali.');
    setTimeout(() => document.getElementById('t1-mhs-judul')?.focus(), 40);
  }

  return (
    <Loader state={state}>
      {data => {
        const list = items ?? data.items ?? [];
        return (
          <div className="t1-recomm-grid">
            <ui.Card
              title={<><ui.Icon name="file" /> Formulir Pengajuan Judul TA</>}
              sub="Isi rencana judul dan abstrak singkat Anda. Sistem langsung menampilkan Pembimbing, Pendamping, dan Penguji otomatis."
              action={
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setJudul('');
                    setAbstrak('');
                    setKbk('');
                    setError('');
                    setNotice('');
                  }}
                >
                  Atur ulang
                </button>
              }
            >
              <form className="t1-form-stack" onSubmit={submit}>
                <div className="t1-field">
                  <div className="t1-label-row">
                    <label htmlFor="t1-mhs-judul">
                      Judul tugas akhir <span className="red-text">*</span>
                    </label>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        setJudul(CONTOH);
                        setError('');
                      }}
                    >
                      Gunakan contoh
                    </button>
                  </div>
                  <textarea
                    id="t1-mhs-judul"
                    required
                    rows={3}
                    maxLength={300}
                    placeholder="Masukkan rencana judul tugas akhir Anda"
                    value={judul}
                    onChange={e => {setJudul(e.target.value);setSimilarity(null)}}
                  />
                </div>

                <label>
                  <span>
                    Abstrak / ringkasan rencana penelitian <span className="muted">(opsional)</span>
                  </span>
                  <textarea
                    rows={4}
                    maxLength={5000}
                    placeholder="Jelaskan singkat latar belakang, metode, dan data yang direncanakan."
                    value={abstrak}
                    onChange={e => setAbstrak(e.target.value)}
                  />
                </label>

                <label>
                  <span>
                    Kelompok bidang keahlian (KBK) <span className="muted">(opsional)</span>
                  </span>
                  <select value={kbk} onChange={e => setKbk(e.target.value)}>
                    <option value="">Biarkan sistem mendeteksi otomatis dari judul</option>
                    {(data.kbk || []).map(k => (
                      <option key={k} value={k}>
                        {KBK_LABEL[k] || k}
                      </option>
                    ))}
                  </select>
                </label>

                <button type="button" className="btn soft" disabled={similarityBusy||judul.trim().length<5} onClick={checkTitle}>{similarityBusy?'Memeriksa…':'Periksa Kemiripan Judul'}</button>
                {similarity&&<div className="v71-guide-strip" style={{display:'grid',gap:6}}>
                 <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}>
                  <b>Hasil Pemeriksaan Kemiripan &amp; Keselarasan Riset</b>
                  {similarity.status_keseluruhan&&<Pill kind={similarity.status_keseluruhan==='Aman'?'success':similarity.status_keseluruhan==='Periksa pembimbing'?'danger':'pending'}>{similarity.status_keseluruhan}</Pill>}
                 </div>
                 <span>{similarity.ringkasan||similarity.summary||'Pemeriksaan selesai.'}</span>
                 {similarity.roadmap_status?.label&&<small>Keselarasan Roadmap: <b>{similarity.roadmap_status.label}</b> ({similarity.roadmap_status.skor_persen??0}%)</small>}
                 <div><a className="btn soft small" href={'/cek-kemiripan?judul='+encodeURIComponent(judul)}>Lihat Detail 5 Judul Pembanding →</a></div>
                </div>}
                {error && <div className="error" role="alert">{error}</div>}
                {notice && <div className="flash" role="status">{notice}</div>}

                <button className="btn primary full" disabled={busy}>
                  {busy ? (
                    <>
                      <span className="v61-spinner" aria-hidden="true" /> Mengirim pengajuan…
                    </>
                  ) : (
                    <>
                      <ui.Icon name="arrow" /> Ajukan Judul TA
                    </>
                  )}
                </button>
              </form>
            </ui.Card>

            <aside className="t1-recomm-aside">
              <ui.Card
                title={<><ui.Icon name="book" /> Riwayat &amp; Status Pengajuan Saya</>}
                sub={list.length ? num(list.length) + ' pengajuan tercatat' : 'Belum ada judul yang diajukan'}
              >
                {list.length === 0 ? (
                  <Empty ui={ui} icon="file" title="Belum ada pengajuan judul">
                    Isi formulir di sebelah kiri lalu klik <b>Ajukan Judul TA</b>. Pembimbing 1, Pendamping (P2), dan Dosen Penguji akan langsung keluar otomatis di sini.
                  </Empty>
                ) : (
                  <div className="t1-sub-list">
                    {list.map(item => {
                      const rejected = item.status === 'Ditolak';
                      return (
                        <article className={'t1-sub-item' + (rejected ? ' t1-sub-rejected' : '')} key={item.id}>
                          <div className="t1-sub-head">
                            <Pill kind={rejected ? 'danger' : item.status === 'Ditetapkan' ? 'success' : 'pending'}>
                              {rejected ? 'Ditolak Prodi' : item.status === 'Ditetapkan' ? 'Disahkan Prodi' : 'Usulan Sistem · Menunggu Pengesahan'}
                            </Pill>
                            {item.kemiripan_skor != null && (
                              <Pill kind={item.kemiripan_skor >= 60 ? 'danger' : 'success'}>
                                Kemiripan {num(item.kemiripan_skor, 1)}%
                              </Pill>
                            )}
                            {item.acc_pembimbing && <Pill kind="success">ACC Ujian ✓</Pill>}
                            {!rejected && item.diubah && <Pill kind="pending">Diperbarui {item.jumlah_perubahan}x</Pill>}
                            <KbkBadge value={item.kbk_pilihan || item.kbk_prediksi} />
                            <small className="t1-sub-date">{dateTimeId(item.updated_at || item.created_at)}</small>
                          </div>
                          <b>{item.judul}</b>
                          {item.abstrak && <p className="muted t1-sub-abs">{item.abstrak}</p>}
                          {rejected ? (
                            <>
                              <div className="t1-reject-notice" role="status">
                                <ui.Icon name="alert" />
                                <div>
                                  <b>Pengajuan judul ditolak oleh {item.ditetapkan_oleh || 'Admin Prodi'}</b>
                                  <p>{item.catatan || 'Silakan revisi judul atau ajukan topik baru.'}</p>
                                </div>
                              </div>
                              <div className="t1-actions t1-mt-sm">
                                <button type="button" className="btn primary small" onClick={() => reviseFrom(item)}>
                                  <ui.Icon name="file" /> Revisi &amp; ajukan ulang
                                </button>
                              </div>
                            </>
                          ) : (
                            <>
                              <TimDosenGrid p1={item.p1_nama} p2={item.p2_nama} pengujiList={item.penguji_list} />
                              {item.status === 'Ditetapkan' ? (
                                <small>
                                  Diperbarui oleh {item.ditetapkan_oleh} ({dateTimeId(item.updated_at)})
                                  {item.catatan ? ' · Catatan: ' + item.catatan : ''}
                                </small>
                              ) : (
                                <div className="t1-actions t1-mt-sm">
                                  <button type="button" className="btn soft small" onClick={() => cancelItem(item.id)}>
                                    Batalkan pengajuan
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                          <RiwayatPerubahan items={item.riwayat} />
                        </article>
                      );
                    })}
                  </div>
                )}
              </ui.Card>

              <NoteStrip ui={ui}>
                Pembimbing 1, Pendamping (P2), dan Tim Penguji dihasilkan otomatis saat judul diajukan. Jika Admin Prodi mengubah dosen atau menolak pengajuan judul, status dan alasannya akan langsung tampil di sini.
              </NoteStrip>
            </aside>
          </div>
        );
      }}
    </Loader>
  );
}

/* ------------------------------------------ 2c. tugas akhir (role dosen) */
function TugasAkhirDosen({d, ui}) {
  const state = useSection('dosen-ta');
  const [tab, setTab] = React.useState('semua');
  const [q, setQ] = React.useState('');
  const [peranF, setPeranF] = React.useState('');
  const [aktifF, setAktifF] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [accBusy, setAccBusy] = React.useState(null);
  const [accMsg, setAccMsg] = React.useState('');
  const [accErr, setAccErr] = React.useState('');
  const [livePengajuan, setLivePengajuan] = React.useState(null);

  React.useEffect(() => {
    if (state.data?.pengajuan) setLivePengajuan(state.data.pengajuan);
  }, [state.data]);

  async function approveUjian(item) {
    setAccBusy(item.id);
    setAccMsg('');
    setAccErr('');
    try {
      const r = await fetch('/api/topik1/pengajuan/' + item.id + '/acc-pembimbing', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
        body: '{}',
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menyetujui kelayakan ujian.');
      if (out.item) {
        setLivePengajuan(prev => (prev || state.data?.pengajuan || []).map(x => (x.id === item.id ? {...x, ...out.item} : x)));
      }
      setAccMsg('ACC kelayakan ujian untuk ' + item.nama + ' tersimpan.');
    } catch (e) {
      setAccErr(e.message);
    } finally {
      setAccBusy(null);
    }
  }

  const reset = () => {
    setQ('');
    setPeranF('');
    setAktifF('');
    setPage(1);
  };

  return (
    <Loader state={state}>
      {data => {
        const s = data.summary;
        const items = data.items || [];
        const pengajuan = livePengajuan ?? data.pengajuan ?? [];
        const shown = items.filter(r => {
          if (peranF && !r.peran.includes(peranF)) return false;
          if (aktifF === 'aktif' && r.tahap === 'Wisuda') return false;
          if (aktifF === 'lulus' && r.tahap !== 'Wisuda') return false;
          if (!q.trim()) return true;
          const ql = q.trim().toLowerCase();
          return [r.nama, r.nim, r.judul, r.p1, r.p2, r.penguji, r.tahap, r.peran.join(' ')].some(v =>
            String(v ?? '')
              .toLowerCase()
              .includes(ql)
          );
        });
        const hasFilter = !!(q || peranF || aktifF);
        const pages = Math.max(1, Math.ceil(shown.length / PAGE));
        const p = Math.min(page, pages);

        const barItems = [
          ['Pembimbing 1 (Utama)', s.p1_aktif, s.kapasitas_p1],
          ['Pembimbing 2 (Pendamping)', s.p2_aktif, s.kapasitas_p2],
          ['Dosen Penguji', s.penguji_aktif, s.kapasitas_penguji],
        ];

        const exportRows = shown.map(r => ({
          NIM: r.nim,
          Nama: r.nama,
          Angkatan: r.angkatan,
          Peran_Anda: r.peran.join(', '),
          Tahap: r.tahap,
          Status: r.kategori,
          Judul: r.judul,
          Pembimbing_1: r.p1,
          Pembimbing_2: r.p2,
          Penguji: r.penguji,
        }));

        const rolePill = pr =>
          pr === 'Pembimbing 1' ? (
            <Pill key={pr} kind="success">
              Pembimbing 1
            </Pill>
          ) : pr === 'Pembimbing 2' ? (
            <Pill key={pr} kind="pending">
              Pembimbing 2
            </Pill>
          ) : (
            <span key={pr} className="t1-kbk t1-kbk-KCV">
              Penguji
            </span>
          );

        return (
          <>
            <div className="stats">
              <ui.Stat
                name="Pembimbing 1 (Utama)"
                v={num(s.p1_aktif)}
                icon="users"
                color={s.p1_aktif > s.kapasitas_p1 ? 'red' : s.p1_aktif === s.kapasitas_p1 ? 'gold' : 'blue'}
                sub={
                  'dari kuota ' +
                  num(s.kapasitas_p1) +
                  (s.over_p1 > 0 ? ' · OVER +' + s.over_p1 : ' · sisa ' + Math.max(0, s.kapasitas_p1 - s.p1_aktif)) +
                  (s.pengajuan_p1 > 0 ? ' · +' + s.pengajuan_p1 + ' baru' : '')
                }
              />
              <ui.Stat
                name="Pembimbing 2 (Pendamping)"
                v={num(s.p2_aktif)}
                icon="users"
                color={s.p2_aktif > s.kapasitas_p2 ? 'red' : 'gold'}
                sub={
                  'dari kuota ' +
                  num(s.kapasitas_p2) +
                  (s.over_p2 > 0 ? ' · OVER +' + s.over_p2 : ' · sisa ' + Math.max(0, s.kapasitas_p2 - s.p2_aktif)) +
                  (s.pengajuan_p2 > 0 ? ' · +' + s.pengajuan_p2 + ' baru' : '')
                }
              />
              <ui.Stat
                name="Dosen Penguji"
                v={num(s.penguji_aktif)}
                icon="file"
                color={s.penguji_aktif > s.kapasitas_penguji ? 'red' : s.penguji_aktif === s.kapasitas_penguji ? 'gold' : 'blue'}
                sub={
                  'dari kuota ' +
                  num(s.kapasitas_penguji) +
                  (s.over_penguji > 0
                    ? ' · OVER +' + s.over_penguji
                    : ' · sisa ' + Math.max(0, s.kapasitas_penguji - s.penguji_aktif)) +
                  (s.pengajuan_penguji > 0 ? ' · +' + s.pengajuan_penguji + ' baru' : '')
                }
              />
              <ui.Stat
                name="Total Mahasiswa TA"
                v={num(s.total_mahasiswa)}
                icon="cap"
                color="green"
                sub={num(s.lulus) + ' bimbingan sudah lulus'}
              />
            </div>

            <ui.Card
              title={<><ui.Icon name="bars" /> Ringkasan Beban Tugas Akhir · {data.dosen}</>}
              sub="Jumlah tugas akhir aktif dibanding kuota semester (maks. 8 P1, 8 P2, 12 Penguji). Jika melebihi kuota diberi tanda OVER dan otomatis berkurang saat mahasiswa lulus."
            >
              <ul className="t1-load-bars">
                {barItems.map(([lbl, used, cap]) => {
                  const pct = cap ? Math.min(100, Math.round((used / cap) * 100)) : 0;
                  const over = Math.max(0, used - cap);
                  const tone = used >= cap ? 'red' : pct >= 75 ? 'gold' : 'blue';
                  return (
                    <li key={lbl}>
                      <div className="t1-load-name">
                        <span className="t1-dosen-cell">
                          <b>{lbl}</b>
                          <OverTag used={used} cap={cap} />
                        </span>
                        <small className={over > 0 ? 'red-text' : ''}>
                          {over > 0
                            ? 'Melebihi kuota semester (+' + over + ' mahasiswa)'
                            : used === cap
                              ? 'Kuota semester penuh (0 tersisa)'
                              : 'Sisa kuota: ' + (cap - used) + ' mahasiswa'}
                        </small>
                      </div>
                      <div className={'progress t1-prog-' + tone}>
                        <i style={{width: pct + '%'}} />
                      </div>
                      <em className={over > 0 ? 'red-text' : ''}>
                        {used} / {cap}
                      </em>
                    </li>
                  );
                })}
              </ul>
              <div className="t1-mt">
                <NoteStrip ui={ui}>
                  Halaman ini menampilkan rekap tugas akhir yang melibatkan Anda. Penetapan dan perubahan Pembimbing maupun Penguji hanya dilakukan oleh Admin Prodi.
                </NoteStrip>
              </div>
            </ui.Card>

            <div className="v6-tabs" role="tablist" aria-label="Tampilan daftar tugas akhir dosen">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'semua'}
                className={'btn ' + (tab === 'semua' ? 'primary' : 'soft')}
                onClick={() => setTab('semua')}
              >
                Semua Tugas Akhir Saya ({num(items.length)})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'baru'}
                className={'btn ' + (tab === 'baru' ? 'primary' : 'soft')}
                onClick={() => setTab('baru')}
              >
                Pengajuan Judul Baru untuk Anda ({num(pengajuan.length)})
              </button>
            </div>

            <div className="t1-tab-panel" key={tab}>
            {tab === 'baru' ? (
              <ui.Card
                title={<><ui.Icon name="file" /> Pengajuan Judul Baru yang Melibatkan Anda</>}
                sub="Daftar pengajuan judul mahasiswa baru di mana Anda terpilih sebagai Pembimbing 1, Pendamping (P2), atau Penguji."
              >
                {accErr && <div className="error t1-mb" role="alert">{accErr}</div>}
                {accMsg && <div className="flash t1-mb" role="status">{accMsg}</div>}
                {pengajuan.length === 0 ? (
                  <Empty ui={ui} icon="file" title="Belum ada pengajuan judul baru untuk Anda">
                    Saat mahasiswa mengajukan judul dan Anda masuk sebagai Pembimbing atau Penguji, datanya akan langsung tampil di sini.
                  </Empty>
                ) : (
                  <div className="t1-sub-list">
                    {pengajuan.map(item => (
                      <article className="t1-sub-item" key={item.id}>
                        <div className="t1-sub-head">
                          {item.peran_saya.map(rolePill)}
                          <Pill kind={item.status === 'Ditetapkan' ? 'success' : 'pending'}>
                            {item.status === 'Ditetapkan' ? 'Disahkan Prodi' : 'Menunggu Pengesahan Prodi'}
                          </Pill>
                          {item.kemiripan_skor != null && (
                            <Pill kind={item.kemiripan_skor >= 60 ? 'danger' : 'success'}>
                              Kemiripan {num(item.kemiripan_skor, 1)}%
                            </Pill>
                          )}
                          {item.acc_pembimbing && <Pill kind="success">ACC Ujian ✓</Pill>}
                          <KbkBadge value={item.kbk_pilihan || item.kbk_prediksi} />
                          <small className="t1-sub-date">{dateTimeId(item.updated_at || item.created_at)}</small>
                        </div>
                        <Person name={item.nama} nim={item.nim} sub={item.nim + (item.angkatan ? ' · Angkatan ' + item.angkatan : '')} />
                        <b>{item.judul}</b>
                        {item.abstrak && <p className="muted t1-sub-abs">{item.abstrak}</p>}
                        <TimDosenGrid p1={item.p1_nama} p2={item.p2_nama} pengujiList={item.penguji_list} />
                        {item.catatan && <small>Catatan Prodi: {item.catatan}</small>}
                        {item.status === 'Ditetapkan' && (item.peran_saya.includes('Pembimbing 1') || item.peran_saya.includes('Pembimbing 2')) && !item.acc_pembimbing && (
                          <div className="t1-actions t1-mt-sm">
                            <button type="button" className="btn primary small" disabled={accBusy === item.id} onClick={() => approveUjian(item)}>
                              {accBusy === item.id ? 'Menyimpan…' : 'ACC Layak Ujian Proposal'}
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </ui.Card>
            ) : (
              <ui.Card
                title={<><ui.Icon name="users" /> Daftar Mahasiswa TA (Pembimbing &amp; Penguji)</>}
                sub={'Menampilkan ' + num(shown.length) + ' dari ' + num(items.length) + ' mahasiswa'}
                action={
                  <button
                    type="button"
                    className="btn soft small"
                    disabled={!shown.length}
                    onClick={() => downloadCsv(exportRows, 'tugas_akhir_dosen')}
                  >
                    <ui.Icon name="download" /> Unduh CSV
                  </button>
                }
              >
                <div className="filterbar v71-filters">
                  <label className="v71-search-field">
                    <span>Pencarian mahasiswa</span>
                    <div className="v71-search-input">
                      <ui.Icon name="search" />
                      <input
                        value={q}
                        onChange={e => {
                          setQ(e.target.value);
                          setPage(1);
                        }}
                        placeholder="Nama mahasiswa, NIM, judul, atau dosen…"
                        aria-label="Cari mahasiswa TA"
                      />
                    </div>
                  </label>
                  <select
                    value={peranF}
                    onChange={e => {
                      setPeranF(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Peran Anda"
                  >
                    <option value="">Semua peran</option>
                    <option value="Pembimbing 1">Pembimbing 1 ({num(s.total_p1_tercatat)})</option>
                    <option value="Pembimbing 2">Pembimbing 2 ({num(s.total_p2_tercatat)})</option>
                    <option value="Penguji">Penguji ({num(s.total_penguji_tercatat)})</option>
                  </select>
                  <select
                    value={aktifF}
                    onChange={e => {
                      setAktifF(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Status kelulusan"
                  >
                    <option value="">Semua status</option>
                    <option value="aktif">Aktif / Belum Lulus ({num(s.total_aktif)})</option>
                    <option value="lulus">Sudah Wisuda</option>
                  </select>
                  {hasFilter && (
                    <button type="button" className="btn soft" onClick={reset}>
                      Reset filter
                    </button>
                  )}
                </div>

                <ui.Table
                  head={['Mahasiswa / NIM', 'Angkatan', 'Peran Anda', 'Tahap / Status', 'Pembimbing 1', 'Pembimbing 2', 'Penguji', 'Aksi']}
                  rows={shown.slice((p - 1) * PAGE, p * PAGE).map(r => [
                    <Person name={r.nama} nim={r.nim} sub={r.nim || '—'} />,
                    dash(r.angkatan),
                    <div className="t1-cand-meta">{r.peran.map(rolePill)}</div>,
                    <div>
                      <b>{dash(r.tahap)}</b>
                      {r.judul && <small>{r.judul}</small>}
                      {r.kategori && <small>{r.kategori}</small>}
                    </div>,
                    dash(r.p1),
                    dash(r.p2),
                    dash(r.penguji),
                    r.nim ? <a className="btn soft small" href={'/detail/' + r.nim}>Profil</a> : '—',
                  ])}
                />
                <Pagination page={p} pages={pages} onChange={setPage} />
              </ui.Card>
            )}
            </div>
          </>
        );
      }}
    </Loader>
  );
}

/* ------------------------------------------- 3. rekomendasi dosen (admin) */
function Rekomendasi({d, ui}) {
  const opsi = useSection('opsi');

  // Daftar judul mahasiswa & editor edit pembimbing/penguji
  const [subs, setSubs] = React.useState([]);
  const [liveDosen, setLiveDosen] = React.useState(null);
  const [qSub, setQSub] = React.useState('');
  const [subFilter, setSubFilter] = React.useState('Semua');
  const [kbkSub, setKbkSub] = React.useState('');
  const [subPage, setSubPage] = React.useState(1);

  const [editing, setEditing] = React.useState(null);
  const [editForm, setEditForm] = React.useState({p1: '', p2: '', penguji: [], catatan: ''});
  const [editTab, setEditTab] = React.useState('P1'); // saran rekomendasi untuk editor
  const [editRec, setEditRec] = React.useState({busy: false, error: '', data: null});
  const [saving, setSaving] = React.useState(false);
  const [saveMsg, setSaveMsg] = React.useState('');
  const [saveErr, setSaveErr] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [rejectReason, setRejectReason] = React.useState('');
  const [rejecting, setRejecting] = React.useState(false);

  React.useEffect(() => {
    if (opsi.data?.pengajuan) setSubs(opsi.data.pengajuan);
    if (opsi.data?.dosen) setLiveDosen(opsi.data.dosen);
  }, [opsi.data]);

  async function fetchRecommend(payload) {
    const r = await fetch('/api/topik1/rekomendasi', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
      body: JSON.stringify(payload),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(out.detail || out.error || 'Gagal memproses rekomendasi.');
    return out;
  }

  async function runEditSuggestion(item, roleKind, curForm) {
    setEditTab(roleKind);
    setEditRec({busy: true, error: '', data: null});
    const body = {
      title: item.judul,
      abstract: item.abstrak || '',
      role: roleKind,
      kbk: roleKind === 'P1' ? item.kbk_pilihan || '' : '',
      top_k: 6,
      filter_quota: false,
      balance: 0.25,
      prioritize_homebase: true,
    };
    if (roleKind !== 'P1') body.p1 = curForm.p1;
    if (roleKind === 'Penguji') body.p2 = curForm.p2;
    try {
      const out = await fetchRecommend(body);
      setEditRec({busy: false, error: '', data: out});
    } catch (err) {
      setEditRec({busy: false, error: err.message, data: null});
    }
  }

  function openEditor(item, startReject = false) {
    const initForm = {
      p1: item.p1_key || '',
      p2: item.p2_key || '',
      penguji: (item.penguji_keys_list || []).slice(0, 3),
      catatan: item.status === 'Ditolak' ? '' : item.catatan || '',
    };
    setEditing(item);
    setEditForm(initForm);
    setSaveMsg('');
    setSaveErr('');
    setCopied(false);
    setRejectOpen(startReject);
    setRejectReason(item.status === 'Ditolak' ? item.catatan || '' : '');
    runEditSuggestion(item, 'P1', initForm);
    setTimeout(() => {
      const target = startReject ? document.getElementById('t1-reject-box') : document.getElementById('t1-editor-panel');
      target?.scrollIntoView({behavior: 'smooth', block: 'start'});
      if (startReject) document.getElementById('t1-reject-input')?.focus();
    }, 60);
  }

  function pickFromSuggestion(key) {
    setSaveMsg('');
    setSaveErr('');
    if (editTab === 'P1') {
      const next = {
        ...editForm,
        p1: key,
        p2: editForm.p2 === key ? '' : editForm.p2,
        penguji: editForm.penguji.filter(k => k !== key),
      };
      setEditForm(next);
      if (editing) runEditSuggestion(editing, 'P2', next);
    } else if (editTab === 'P2') {
      const next = {
        ...editForm,
        p2: key,
        penguji: editForm.penguji.filter(k => k !== key),
      };
      setEditForm(next);
    } else if (editTab === 'Penguji') {
      setEditForm(prev => {
        if (prev.penguji.includes(key)) return {...prev, penguji: prev.penguji.filter(k => k !== key)};
        if (prev.penguji.length >= 3) return {...prev, penguji: [...prev.penguji.slice(0, 2), key]};
        return {...prev, penguji: [...prev.penguji, key]};
      });
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setSaving(true);
    setSaveMsg('');
    setSaveErr('');
    try {
      const cleanPenguji = editForm.penguji.filter(k => k && k !== editForm.p1 && k !== editForm.p2).slice(0, 3);
      const payload = {p1: editForm.p1, p2: editForm.p2, catatan: editForm.catatan};
      if (cleanPenguji.length) payload.penguji = cleanPenguji;
      const r = await fetch('/api/topik1/pengajuan/' + editing.id + '/tetapkan', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
        body: JSON.stringify(payload),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menyimpan perubahan.');
      setSubs(out.items || []);
      if (out.dosen) setLiveDosen(out.dosen);
      if (out.item) {
        setEditing(out.item);
        setEditForm({
          p1: out.item.p1_key || '',
          p2: out.item.p2_key || '',
          penguji: (out.item.penguji_keys_list || []).slice(0, 3),
          catatan: out.item.catatan || '',
        });
      }
      setSaveMsg(
        editing.status === 'Ditolak'
          ? 'Pengajuan judul diterima kembali dan penetapan Pembimbing & Penguji langsung terupdate di akun mahasiswa & dosen.'
          : 'Perubahan Pembimbing & Penguji berhasil disimpan dan otomatis terupdate di akun mahasiswa & dosen.'
      );
      setRejectOpen(false);
    } catch (err) {
      setSaveErr(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function confirmReject() {
    if (!editing) return;
    setRejecting(true);
    setSaveMsg('');
    setSaveErr('');
    try {
      const r = await fetch('/api/topik1/pengajuan/' + editing.id + '/tolak', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
        body: JSON.stringify({alasan: rejectReason}),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menolak pengajuan judul.');
      setSubs(out.items || []);
      if (out.dosen) setLiveDosen(out.dosen);
      if (out.item) {
        setEditing(out.item);
        setRejectReason(out.item.catatan || '');
      }
      setRejectOpen(false);
      setSaveMsg('Pengajuan judul telah ditolak. Status dan alasan penolakan langsung tampil di akun mahasiswa.');
    } catch (err) {
      setSaveErr(err.message);
    } finally {
      setRejecting(false);
    }
  }

  const roleList = [
    ['P1', 'Pembimbing 1'],
    ['P2', 'Pembimbing 2'],
    ['Penguji', 'Penguji'],
  ];

  return (
    <Loader state={opsi}>
      {o => {
        const profiles = liveDosen ?? o.dosen ?? [];
        const nameOf = key => profiles.find(p => p.key === key)?.Dosen || key;
        const autoCount = subs.filter(x => x.status === 'Otomatis' || x.status === 'Menunggu').length;
        const doneCount = subs.filter(x => x.status === 'Ditetapkan').length;
        const rejectCount = subs.filter(x => x.status === 'Ditolak').length;

        const filteredSubs = subs.filter(item => {
          if (subFilter === 'Otomatis' && item.status !== 'Otomatis' && item.status !== 'Menunggu') return false;
          if (subFilter === 'Ditetapkan' && item.status !== 'Ditetapkan') return false;
          if (subFilter === 'Ditolak' && item.status !== 'Ditolak') return false;
          if (kbkSub && (item.kbk_pilihan || item.kbk_prediksi) !== kbkSub) return false;
          if (!qSub.trim()) return true;
          const ql = qSub.trim().toLowerCase();
          return [item.nama, item.nim, item.judul, item.p1_nama, item.p2_nama, item.penguji_nama, item.catatan].some(v =>
            String(v ?? '')
              .toLowerCase()
              .includes(ql)
          );
        });
        const hasSubFilter = !!(qSub || kbkSub || subFilter !== 'Semua');
        const subPages = Math.max(1, Math.ceil(filteredSubs.length / PAGE));
        const sp = Math.min(subPage, subPages);

        const setEditPengujiSlot = (idx, val) => {
          setEditForm(prev => {
            const arr = [prev.penguji[0] || '', prev.penguji[1] || '', prev.penguji[2] || ''];
            arr[idx] = val;
            return {...prev, penguji: arr.filter(Boolean)};
          });
          setSaveMsg('');
          setSaveErr('');
        };

        const dosenOptLabel = (p, roleKey) => {
          const cap = roleKey === 'P1' ? p.Kapasitas_P1 : roleKey === 'P2' ? p.Kapasitas_P2 : p.Kapasitas_Penguji;
          const used = roleKey === 'P1' ? p.P1 : roleKey === 'P2' ? p.P2 : p.Penguji;
          const over = Math.max(0, used - cap);
          const sisa = Math.max(0, cap - used);
          const suffix =
            over > 0
              ? used + '/' + cap + ' · OVER +' + over
              : used >= cap
                ? used + '/' + cap + ' · PENUH (jadi OVER jika ditambah)'
                : used + '/' + cap + ' · sisa ' + sisa;
          return p.Dosen + ' · ' + (p.Homebase ? 'TI' : 'MIPA') + ' (' + suffix + ')';
        };

        const editorOverWarnings = (() => {
          if (!editing) return [];
          const warns = [];
          const check = (key, roleKey, label, prevAssigned) => {
            if (!key) return;
            const prof = profiles.find(p => p.key === key);
            if (!prof) return;
            const cap = roleKey === 'P1' ? prof.Kapasitas_P1 : roleKey === 'P2' ? prof.Kapasitas_P2 : prof.Kapasitas_Penguji;
            const used = roleKey === 'P1' ? prof.P1 : roleKey === 'P2' ? prof.P2 : prof.Penguji;
            const nextUsed = prevAssigned && editing.status !== 'Ditolak' ? used : used + 1;
            if (nextUsed > cap) {
              warns.push(label + ': ' + prof.Dosen + ' (' + nextUsed + '/' + cap + ' · OVER +' + (nextUsed - cap) + ')');
            }
          };
          check(editForm.p1, 'P1', 'Pembimbing 1', editForm.p1 === editing.p1_key);
          check(editForm.p2, 'P2', 'Pembimbing 2', editForm.p2 === editing.p2_key);
          editForm.penguji
            .filter(k => k && k !== editForm.p1 && k !== editForm.p2)
            .forEach((k, i) => check(k, 'Penguji', 'Penguji ' + (i + 1), (editing.penguji_keys_list || []).includes(k)));
          return warns;
        })();

        function copyText(titleText, studentInfo, p1k, p2k, pList) {
          const names = pList.filter(k => k && k !== p1k && k !== p2k).map(nameOf);
          const text =
            'Penetapan Pembimbing & Penguji TA TI UHO\n' +
            (studentInfo ? 'Mahasiswa: ' + studentInfo + '\n' : '') +
            'Judul: ' + (titleText || '-') + '\n' +
            'Pembimbing 1: ' + nameOf(p1k) + '\n' +
            'Pembimbing 2 (Pendamping): ' + nameOf(p2k) + '\n' +
            (names.length ? 'Penguji: ' + names.join(' / ') : '');
          navigator.clipboard?.writeText(text);
          setCopied(true);
        }

        return (
          <>
            <div className="stats">
              <ui.Stat name="Total judul masuk" v={num(subs.length)} icon="file" color="blue" sub="Diajukan mahasiswa" />
              <ui.Stat name="Rekomendasi otomatis" v={num(autoCount)} icon="target" color="gold" sub="Belum ditinjau Admin" />
              <ui.Stat name="Diperbarui Admin" v={num(doneCount)} icon="check" color="green" sub="Sudah ditetapkan / diubah" />
              <ui.Stat name="Ditolak Admin" v={num(rejectCount)} icon="alert" color="red" sub="Perlu revisi / ajukan ulang" />
            </div>

            {editing && (
              <div id="t1-editor-panel" className="t1-recomm-grid">
                <ui.Card
                  title={<><ui.Icon name="settings" /> Kelola Pengajuan, Pembimbing &amp; Penguji</>}
                  sub={editing.nama + ' (' + editing.nim + (editing.angkatan ? ' · Angkatan ' + editing.angkatan : '') + ')'}
                  action={
                    <button
                      type="button"
                      className="btn soft small"
                      onClick={() => {
                        setEditing(null);
                        setRejectOpen(false);
                      }}
                    >
                      Tutup Editor
                    </button>
                  }
                >
                  <div className="t1-active-sub t1-mb">
                    <div>
                      <small>Judul Tugas Akhir Mahasiswa</small>
                      <b>{editing.judul}</b>
                      {editing.abstrak && <small className="t1-mt-sm">{editing.abstrak}</small>}
                    </div>
                    <KbkBadge value={editing.kbk_pilihan || editing.kbk_prediksi} />
                  </div>

                  {editing.status === 'Ditolak' && (
                    <div className="t1-reject-notice t1-mb" role="status">
                      <ui.Icon name="alert" />
                      <div>
                        <b>Status saat ini: Ditolak Admin</b>
                        <p>
                          Alasan: {editing.catatan || '—'}. Anda dapat memperbarui alasan penolakan, atau pilih Pembimbing &amp; Penguji lalu klik{' '}
                          <b>Terima Kembali &amp; Simpan</b> untuk mengaktifkannya kembali.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="t1-form-stack">
                    <TimDosenGrid
                      p1={nameOf(editForm.p1)}
                      p2={nameOf(editForm.p2)}
                      pengujiList={editForm.penguji.filter(k => k && k !== editForm.p1 && k !== editForm.p2).map(nameOf)}
                    />

                    <div className="t1-edit-grid">
                      <label className="t1-field">
                        <span>Pembimbing 1 (Utama)</span>
                        <select
                          value={editForm.p1}
                          onChange={e => {
                            const v = e.target.value;
                            setEditForm(x => ({
                              ...x,
                              p1: v,
                              p2: x.p2 === v ? '' : x.p2,
                              penguji: x.penguji.filter(k => k !== v),
                            }));
                            setSaveMsg('');
                            setSaveErr('');
                          }}
                        >
                          <option value="">Pilih Pembimbing 1</option>
                          {profiles.map(p => (
                            <option key={p.key} value={p.key}>
                              {dosenOptLabel(p, 'P1')}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="t1-field">
                        <span>Pembimbing 2 (Pendamping)</span>
                        <select
                          value={editForm.p2}
                          onChange={e => {
                            const v = e.target.value;
                            setEditForm(x => ({...x, p2: v, penguji: x.penguji.filter(k => k !== v)}));
                            setSaveMsg('');
                            setSaveErr('');
                          }}
                        >
                          <option value="">Pilih Pembimbing 2</option>
                          {profiles
                            .filter(p => p.key !== editForm.p1)
                            .map(p => (
                              <option key={p.key} value={p.key}>
                                {dosenOptLabel(p, 'P2')}
                              </option>
                            ))}
                        </select>
                      </label>
                    </div>

                    <div className="t1-penguji-selects">
                      {[0, 1, 2].map(idx => {
                        const curVal = editForm.penguji[idx] || '';
                        const taken = new Set([editForm.p1, editForm.p2, ...editForm.penguji.filter((_, j) => j !== idx)]);
                        return (
                          <label className="t1-field" key={idx}>
                            <span>Penguji {idx + 1}</span>
                            <select value={curVal} onChange={e => setEditPengujiSlot(idx, e.target.value)}>
                              <option value="">(Kosongkan)</option>
                              {profiles
                                .filter(p => !taken.has(p.key))
                                .map(p => (
                                  <option key={p.key} value={p.key}>
                                    {dosenOptLabel(p, 'Penguji')}
                                  </option>
                                ))}
                            </select>
                          </label>
                        );
                      })}
                    </div>

                    <label className="t1-field">
                      <span>
                        Catatan untuk mahasiswa <span className="muted">(opsional)</span>
                      </span>
                      <input
                        type="text"
                        maxLength={1000}
                        value={editForm.catatan}
                        onChange={e => {
                          setEditForm(x => ({...x, catatan: e.target.value}));
                          setSaveMsg('');
                          setSaveErr('');
                        }}
                        placeholder="Contoh: Pembimbing 2 disesuaikan dengan bidang keahlian dan kuota."
                      />
                    </label>

                    {editorOverWarnings.length > 0 && (
                      <div className="t1-over-notice" role="status">
                        <ui.Icon name="alert" />
                        <div>
                          <b>Peringatan Kuota Semester (Soft Limit · Tetap Bisa Disimpan)</b>
                          <p>
                            Dosen berikut melebihi batas kuota dan akan diberi tanda <b>OVER</b>: {editorOverWarnings.join(' · ')}.
                          </p>
                        </div>
                      </div>
                    )}

                    {saveErr && <div className="error" role="alert">{saveErr}</div>}
                    {saveMsg && <div className="flash" role="status">{saveMsg}</div>}

                    <div className="t1-actions">
                      <button
                        type="button"
                        className="btn primary"
                        disabled={saving || rejecting || !editForm.p1 || !editForm.p2}
                        onClick={saveEdit}
                      >
                        <ui.Icon name="check" />{' '}
                        {saving
                          ? 'Menyimpan…'
                          : editing.status === 'Ditolak'
                            ? 'Terima Kembali & Simpan'
                            : 'Simpan Perubahan'}
                      </button>
                      {editing.status !== 'Ditolak' && (
                        <button
                          type="button"
                          className="btn soft"
                          onClick={() =>
                            copyText(editing.judul, editing.nama + ' (' + editing.nim + ')', editForm.p1, editForm.p2, editForm.penguji)
                          }
                        >
                          <ui.Icon name="file" /> {copied ? 'Ringkasan disalin' : 'Salin ringkasan'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn t1-btn-danger"
                        disabled={saving || rejecting}
                        onClick={() => {
                          setRejectOpen(o => !o);
                          setSaveErr('');
                          setSaveMsg('');
                        }}
                      >
                        <ui.Icon name="alert" /> {editing.status === 'Ditolak' ? 'Ubah Alasan Penolakan' : 'Tolak Judul'}
                      </button>
                    </div>

                    {rejectOpen && (
                      <div id="t1-reject-box" className="t1-reject-box">
                        <div className="t1-reject-head">
                          <b>Tolak Pengajuan Judul Mahasiswa</b>
                          <small>
                            Pengajuan yang ditolak tidak lagi aktif pada daftar bimbingan dosen, dan mahasiswa akan diminta mengajukan judul baru atau revisi.
                          </small>
                        </div>
                        <label className="t1-field">
                          <span>
                            Alasan penolakan <span className="red-text">*</span>
                          </span>
                          <textarea
                            id="t1-reject-input"
                            rows={3}
                            maxLength={1000}
                            value={rejectReason}
                            onChange={e => {
                              setRejectReason(e.target.value);
                              setSaveErr('');
                            }}
                            placeholder="Contoh: Judul terlalu umum / sudah pernah diteliti. Mohon persempit studi kasus dan jelaskan metode yang digunakan."
                          />
                        </label>
                        <div className="t1-actions">
                          <button
                            type="button"
                            className="btn t1-btn-danger-solid"
                            disabled={rejecting || rejectReason.trim().length < 3}
                            onClick={confirmReject}
                          >
                            <ui.Icon name="alert" /> {rejecting ? 'Memproses penolakan…' : 'Konfirmasi Tolak Judul'}
                          </button>
                          <button
                            type="button"
                            className="btn soft"
                            disabled={rejecting}
                            onClick={() => setRejectOpen(false)}
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}

                    <RiwayatPerubahan items={editing.riwayat} />
                  </div>
                </ui.Card>

                <aside className="t1-recomm-aside" aria-live="polite">
                  <div className="v6-tabs" role="tablist" aria-label="Saran rekomendasi untuk judul mahasiswa">
                    {roleList.map(([rk, rl]) => (
                      <button
                        key={rk}
                        type="button"
                        role="tab"
                        aria-selected={editTab === rk}
                        className={'btn ' + (editTab === rk ? 'primary' : 'soft')}
                        disabled={(rk !== 'P1' && !editForm.p1) || (rk === 'Penguji' && !editForm.p2)}
                        onClick={() => runEditSuggestion(editing, rk, editForm)}
                      >
                        Saran {rl}
                      </button>
                    ))}
                  </div>

                  {editRec.busy ? (
                    <div className="v61-skeleton" role="status">
                      <b>Menghitung saran rekomendasi…</b>
                    </div>
                  ) : editRec.error ? (
                    <div className="error" role="alert">{editRec.error}</div>
                  ) : editRec.data ? (
                    <HasilRekomendasi
                      r={editRec.data}
                      ui={ui}
                      selectedKeys={editTab === 'P1' ? [editForm.p1] : editTab === 'P2' ? [editForm.p2] : editForm.penguji}
                      onSelect={pickFromSuggestion}
                    />
                  ) : null}
                </aside>
              </div>
            )}

            <ui.Card
              title={<><ui.Icon name="file" /> Daftar Judul TA Mahasiswa</>}
              sub={'Menampilkan ' + num(filteredSubs.length) + ' dari ' + num(subs.length) + ' judul mahasiswa. Admin dapat mengubah Pembimbing/Penguji atau menolak pengajuan judul.'}
            >
              <div className="filterbar v71-filters">
                <label className="v71-search-field">
                  <span>Pencarian judul / mahasiswa</span>
                  <div className="v71-search-input">
                    <ui.Icon name="search" />
                    <input
                      value={qSub}
                      onChange={e => {
                        setQSub(e.target.value);
                        setSubPage(1);
                      }}
                      placeholder="Cari nama mahasiswa, NIM, judul, atau dosen…"
                      aria-label="Cari pengajuan judul"
                    />
                  </div>
                </label>
                <select
                  value={subFilter}
                  onChange={e => {
                    setSubFilter(e.target.value);
                    setSubPage(1);
                  }}
                  aria-label="Status penetapan"
                >
                  <option value="Semua">Semua status ({subs.length})</option>
                  <option value="Otomatis">Rekomendasi otomatis ({autoCount})</option>
                  <option value="Ditetapkan">Diperbarui Admin ({doneCount})</option>
                  <option value="Ditolak">Ditolak Admin ({rejectCount})</option>
                </select>
                <select
                  value={kbkSub}
                  onChange={e => {
                    setKbkSub(e.target.value);
                    setSubPage(1);
                  }}
                  aria-label="KBK"
                >
                  <option value="">Semua KBK</option>
                  {(o.kbk || []).map(k => (
                    <option key={k} value={k}>
                      {KBK_LABEL[k] || k}
                    </option>
                  ))}
                </select>
                {hasSubFilter && (
                  <button
                    type="button"
                    className="btn soft"
                    onClick={() => {
                      setQSub('');
                      setSubFilter('Semua');
                      setKbkSub('');
                      setSubPage(1);
                    }}
                  >
                    Reset filter
                  </button>
                )}
              </div>

              {filteredSubs.length === 0 ? (
                <Empty ui={ui} icon="file" title="Belum ada judul mahasiswa yang sesuai">
                  {subs.length === 0
                    ? 'Belum ada mahasiswa yang mengajukan judul TA. Saat mahasiswa mengajukan judul, daftarnya otomatis muncul di sini.'
                    : 'Ubah kata kunci atau reset filter untuk melihat semua judul.'}
                </Empty>
              ) : (
                <>
                  <ui.Table
                    head={['Mahasiswa / NIM', 'Judul Tugas Akhir', 'KBK', 'Pembimbing 1', 'Pendamping (P2)', 'Tim Penguji', 'Status', 'Aksi']}
                    rows={filteredSubs.slice((sp - 1) * PAGE, sp * PAGE).map(item => {
                      const rejected = item.status === 'Ditolak';
                      return [
                        <Person name={item.nama} nim={item.nim} sub={item.nim + (item.angkatan ? ' · ' + item.angkatan : '')} />,
                        <div>
                          <b>{item.judul}</b>
                          <small>{dateTimeId(item.updated_at || item.created_at)}</small>
                          {item.kemiripan_skor != null && (
                            <small className={item.kemiripan_skor >= 60 ? 'red-text' : ''}>
                              Kemiripan judul: {num(item.kemiripan_skor, 1)}% ({item.kemiripan_status || 'Terukur'})
                            </small>
                          )}
                          {rejected && item.catatan && (
                            <small className="red-text t1-reject-snippet">Alasan tolak: {item.catatan}</small>
                          )}
                        </div>,
                        <KbkBadge value={item.kbk_pilihan || item.kbk_prediksi} />,
                        rejected ? <span className="muted">—</span> : <b>{dash(item.p1_nama)}</b>,
                        rejected ? <span className="muted">—</span> : dash(item.p2_nama),
                        rejected ? <span className="muted">—</span> : dash(item.penguji_nama),
                        <div>
                          <Pill kind={rejected ? 'danger' : item.status === 'Ditetapkan' ? 'success' : 'pending'}>
                            {rejected ? 'Ditolak Prodi' : item.status === 'Ditetapkan' ? 'Disahkan Prodi' : 'Menunggu Pengesahan'}
                          </Pill>
                          {item.acc_pembimbing && <small style={{color:'#0c947c',fontWeight:600}}>ACC Pembimbing ✓</small>}
                          {!rejected && item.diubah && <small>Update {item.jumlah_perubahan}x</small>}
                        </div>,
                        <div className="t1-row-actions">
                          <button
                            type="button"
                            className={'btn small ' + (editing?.id === item.id && !rejectOpen ? 'primary' : 'soft')}
                            onClick={() => openEditor(item, false)}
                          >
                            {editing?.id === item.id && !rejectOpen ? 'Sedang Diedit' : rejected ? 'Tinjau Ulang' : 'Edit Dosen'}
                          </button>
                          {!rejected && (
                            <button
                              type="button"
                              className="btn small t1-btn-danger"
                              onClick={() => openEditor(item, true)}
                            >
                              Tolak
                            </button>
                          )}
                        </div>,
                      ];
                    })}
                  />
                  <Pagination page={sp} pages={subPages} onChange={setSubPage} />
                </>
              )}
            </ui.Card>
          </>
        );
      }}
    </Loader>
  );
}

function HasilRekomendasi({r, ui, selectedKeys = [], onSelect}) {
  const csvRows = r.rows.map(({key, Homebase_TI, ...row}, i) => ({Peringkat: i + 1, ...row}));
  return (
    <ui.Card
      title={<><ui.Icon name="check" /> Hasil Rekomendasi</>}
      sub={
        (ROLES_LABEL[r.role] || r.role) +
        ' · Prediksi KBK ' +
        r.predicted +
        (r.group && r.group !== r.predicted ? ' · Filter ' + r.group : '') +
        ' · ' +
        num(r.elapsed_ms, 1) +
        ' ms'
      }
      action={
        <button
          type="button"
          className="btn soft small"
          disabled={!csvRows.length}
          onClick={() => downloadCsv(csvRows, 'rekomendasi_' + r.role.toLowerCase())}
        >
          <ui.Icon name="download" /> Unduh CSV
        </button>
      }
    >
      {r.role === 'P1' && (
        <p className="muted t1-mb">
          Klik <b>Pilih sebagai P1</b> pada dosen yang dipilih untuk langsung mencari Pembimbing 2.
        </p>
      )}
      {r.role === 'Penguji' && (
        <p className="muted t1-mb">Penguji dari bidang keahlian (KBK) yang sama diutamakan. Pilih hingga 3 penguji.</p>
      )}
      {r.weak && <div className="flash t1-mb">Topik belum banyak cocok dengan indeks riset. Tambahkan abstrak atau kata kunci.</div>}
      {r.rows.length === 0 ? (
        <Empty ui={ui} icon="search" title="Tidak ada kandidat yang memenuhi filter">
          Coba nonaktifkan filter kuota penuh pada Pengaturan rekomendasi.
        </Empty>
      ) : (
        <div className="t1-candidates">
          {r.rows.map((x, i) => {
            const picked = selectedKeys.includes(x.key);
            const cap = x.Kapasitas || r.capacity;
            return (
              <div className={'t1-candidate' + (i === 0 ? ' top1' : '')} key={x.key}>
                <span className="t1-rank">{i + 1}</span>
                <div className="t1-cand-body">
                  <b>{x.Dosen}</b>
                  <div className="t1-cand-meta">
                    <KbkBadge value={x.KBK} />
                    <span className={'pill ' + (x.Homebase_TI ? 'success' : 'pending')}>
                      {x.Homebase_TI ? 'Homebase TI' : 'MIPA'}
                    </span>
                    {x.Over > 0 ? (
                      <span className="t1-over-pill">OVER +{x.Over}</span>
                    ) : x.Terpakai >= cap ? (
                      <span className="pill pending">Penuh ({x.Terpakai}/{cap})</span>
                    ) : null}
                    <small className="t1-inline-small">
                      Aktif {x.Terpakai}/{cap}
                      {x.Over > 0 ? ' · Melebihi batas' : ' · Tersisa ' + x.Sisa}
                    </small>
                  </div>
                  <small>
                    Relevansi {num(x.Relevansi, 3)}
                    {x.Irisan ? ' · Kata cocok: ' + x.Irisan : ''}
                  </small>
                  <div className="t1-cand-act">
                    <button
                      type="button"
                      className={'btn small ' + (picked ? 'primary' : 'soft')}
                      onClick={() => onSelect(x.key)}
                    >
                      {picked ? 'Terpilih sebagai ' + r.role : 'Pilih sebagai ' + r.role}
                    </button>
                  </div>
                </div>
                <div className="t1-score">
                  <strong>{num(x.Skor, 3)}</strong>
                  <small>Skor</small>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="subtle">
        Metode: {r.method}. Skor dipakai untuk mengurutkan kandidat dan tidak otomatis mengubah kuota dosen.
      </p>
    </ui.Card>
  );
}

/* ----------------------------------------------------- 4. monitoring ta */
const PAGE = 15;

function Monitoring({d, ui, role}) {
  const state = useSection('monitoring');
  const [f, setF] = React.useState({q: '', kategori: '', tahap: '', angkatan: ''});
  const [sumFilter, setSumFilter] = React.useState('Semua');
  const [page, setPage] = React.useState(1);
  const [liveRows, setLiveRows] = React.useState(null);
  const [liveStats, setLiveStats] = React.useState(null);
  const [busyNim, setBusyNim] = React.useState('');
  const [lulusMsg, setLulusMsg] = React.useState('');
  const [lulusErr, setLulusErr] = React.useState('');

  React.useEffect(() => {
    if (state.data) {
      setLiveRows(state.data.rows || []);
      setLiveStats(state.data.stats || null);
    }
  }, [state.data]);

  const set = (k, v) => {
    setF(x => ({...x, [k]: v}));
    setPage(1);
  };
  const reset = () => {
    setF({q: '', kategori: '', tahap: '', angkatan: ''});
    setPage(1);
  };

  async function changeTahap(row, nextTahap) {
    if (!nextTahap || nextTahap === row.tahap) return;
    setBusyNim(row.nim);
    setLulusMsg('');
    setLulusErr('');
    try {
      const r = await fetch('/api/topik1/monitoring/' + encodeURIComponent(row.nim) + '/tahap', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
        body: JSON.stringify({tahap: nextTahap}),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal memperbarui tahap TA.');
      if (out.rows) setLiveRows(out.rows);
      if (out.stats) setLiveStats(out.stats);
      setLulusMsg('Tahap tugas akhir ' + row.nama + ' (' + row.nim + ') diperbarui ke ' + nextTahap + '.');
    } catch (err) {
      setLulusErr(err.message);
    } finally {
      setBusyNim('');
    }
  }

  async function toggleLulus(row, undo = false) {
    setBusyNim(row.nim);
    setLulusMsg('');
    setLulusErr('');
    try {
      const endpoint = undo
        ? '/api/topik1/monitoring/' + encodeURIComponent(row.nim) + '/batal-lulus'
        : '/api/topik1/monitoring/' + encodeURIComponent(row.nim) + '/lulus';
      const r = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
        body: '{}',
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal memperbarui status kelulusan.');
      if (out.rows) setLiveRows(out.rows);
      if (out.stats) setLiveStats(out.stats);
      if (undo) {
        setLulusMsg('Status lulus untuk ' + row.nama + ' (' + row.nim + ') dibatalkan. Beban aktif pembimbing dikembalikan.');
      } else {
        const aff = out.result?.affected || [];
        setLulusMsg(
          row.nama +
            ' (' +
            row.nim +
            ') ditandai Lulus / Wisuda.' +
            (aff.length ? ' Beban aktif ' + aff.join(' & ') + ' otomatis berkurang 1.' : '')
        );
      }
    } catch (err) {
      setLulusErr(err.message);
    } finally {
      setBusyNim('');
    }
  }

  return (
    <Loader state={state}>
      {data => {
        const allRows = liveRows ?? data.rows ?? [];
        const rows = allRows.filter(r => {
          if (f.kategori && r.kategori !== f.kategori) return false;
          if (f.tahap && r.tahap !== f.tahap) return false;
          if (f.angkatan && r.angkatan !== f.angkatan) return false;
          if (!f.q.trim()) return true;
          const ql = f.q.trim().toLowerCase();
          return [r.nama, r.nim, r.hp, r.pa, r.P1, r.P2, r.tahap, r.kategori].some(v =>
            String(v ?? '')
              .toLowerCase()
              .includes(ql)
          );
        });
        const st = liveStats ?? data.stats;
        const pages = Math.max(1, Math.ceil(rows.length / PAGE));
        const p = Math.min(page, pages);
        const hasFilter = !!(f.q || f.kategori || f.tahap || f.angkatan);
        const summaryRows = data.ringkasan_dosen.filter(r => sumFilter === 'Semua' || r.Status === sumFilter);

        if (!allRows.length) {
          return (
            <ui.Card title={<><ui.Icon name="chart" /> Monitoring TA</>}>
              <Empty ui={ui} icon="users" title="Belum ada mahasiswa tercatat">
                Belum ada mahasiswa tugas akhir yang terkait dengan akun Anda sebagai PA, Pembimbing 1, maupun Pembimbing 2.
              </Empty>
            </ui.Card>
          );
        }

        const exportRows = rows.map(r => ({
          NIM: r.nim,
          Nama: r.nama,
          No_HP: r.hp,
          PA: r.pa,
          Angkatan: r.angkatan,
          Tahap: r.tahap,
          Hari: r.hari,
          Status_Durasi: r.kategori,
          P1: r.P1,
          P2: r.P2,
        }));

        return (
          <>
            <div className="stats">
              <ui.Stat name={role === 'dosen' ? 'Mahasiswa terkait' : 'Total mahasiswa'} v={num(st.total)} icon="users" color="blue" />
              <ui.Stat name="Sedang mengerjakan TA" v={num(st.aktif)} icon="book" color="gold" sub="Proposal, skripsi, atau TA" />
              <ui.Stat
                name="Melewati 90/180 hari"
                v={num(st.periksa)}
                icon="alert"
                color="red"
                sub={'Proposal >' + data.batas.Proposal + ' hr · Skripsi >' + data.batas.Skripsi + ' hr'}
              />
              <ui.Stat name="Lulus / Wisuda" v={num(st.lulus)} icon="cap" color="green" />
            </div>

            <ui.Card
              title={<><ui.Icon name="users" /> Daftar Monitoring Tugas Akhir</>}
              sub={
                'Menampilkan ' +
                num(rows.length) +
                ' dari ' +
                num(allRows.length) +
                ' mahasiswa' +
                (role === 'admin' ? ' · Klik Tandai Lulus untuk memperbarui kelulusan dan mengurangi beban pembimbing secara langsung.' : '')
              }
              action={
                <button className="btn soft small" type="button" onClick={() => downloadCsv(exportRows, 'monitoring_ta')}>
                  <ui.Icon name="download" /> Unduh CSV
                </button>
              }
            >
              {lulusErr && <div className="error t1-mb" role="alert">{lulusErr}</div>}
              {lulusMsg && <div className="flash t1-mb" role="status">{lulusMsg}</div>}
              <div className="filterbar v71-filters">
                <label className="v71-search-field">
                  <span>Pencarian mahasiswa</span>
                  <div className="v71-search-input">
                    <ui.Icon name="search" />
                    <input
                      value={f.q}
                      onChange={e => set('q', e.target.value)}
                      placeholder="Nama, NIM, nomor HP, atau pembimbing…"
                      aria-label="Cari mahasiswa"
                    />
                  </div>
                </label>
                <select value={f.kategori} onChange={e => set('kategori', e.target.value)} aria-label="Status durasi">
                  <option value="">Semua status durasi</option>
                  {unique(allRows, 'kategori').map(x => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <select value={f.tahap} onChange={e => set('tahap', e.target.value)} aria-label="Tahap">
                  <option value="">Semua tahap</option>
                  {unique(allRows, 'tahap').map(x => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <select value={f.angkatan} onChange={e => set('angkatan', e.target.value)} aria-label="Angkatan">
                  <option value="">Semua angkatan</option>
                  {data.angkatan.map(a => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
                {hasFilter && (
                  <button type="button" className="btn soft" onClick={reset}>
                    Reset filter
                  </button>
                )}
              </div>

              <ui.Table
                head={[
                  'Mahasiswa / NIM',
                  'No. HP',
                  ...(role === 'admin' ? ['PA'] : ['Peran']),
                  'Angkatan',
                  'Tahap',
                  'Hari',
                  'Status Durasi',
                  'Pembimbing 1',
                  'Pembimbing 2',
                  ...(role === 'admin' ? ['Aksi'] : []),
                ]}
                rows={rows.slice((p - 1) * PAGE, p * PAGE).map(r => [
                  <Person name={r.nama} nim={r.nim} sub={r.nim} />,
                  dash(r.hp),
                  role === 'admin' ? dash(r.pa) : <Pill kind="pending">{r.peran.join(', ') || '—'}</Pill>,
                  r.angkatan,
                  role === 'admin' && r.tahap !== 'Wisuda' && r.tahap !== 'DO' ? (
                    <select
                      aria-label={'Ubah tahap ' + r.nim}
                      value={['Belum Proposal', 'Proposal', 'Hasil', 'Skripsi'].includes(r.tahap) ? r.tahap : 'Proposal'}
                      disabled={busyNim === r.nim}
                      onChange={e => changeTahap(r, e.target.value)}
                      style={{minHeight: 32, padding: '4px 8px', fontSize: 12}}
                    >
                      {['Belum Proposal', 'Proposal', 'Hasil', 'Skripsi'].map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  ) : (
                    r.tahap
                  ),
                  r.hari_n == null ? '—' : <span className={r.lewat_batas ? 'red-text t1-strong' : ''}>{num(r.hari_n)}</span>,
                  <Pill kind={kategoriKind(r.kategori, r.lewat_batas)}>{r.kategori}</Pill>,
                  dash(r.P1),
                  dash(r.P2),
                  ...(role === 'admin'
                    ? [
                        r.lulus_manual ? (
                          <button
                            type="button"
                            className="btn soft small"
                            disabled={busyNim === r.nim}
                            onClick={() => toggleLulus(r, true)}
                          >
                            {busyNim === r.nim ? 'Memproses…' : 'Batalkan Lulus'}
                          </button>
                        ) : r.tahap === 'Wisuda' ? (
                          <span className="muted">Sudah Wisuda</span>
                        ) : (
                          <button
                            type="button"
                            className="btn soft small"
                            disabled={busyNim === r.nim}
                            onClick={() => toggleLulus(r, false)}
                          >
                            {busyNim === r.nim ? 'Memproses…' : 'Tandai Lulus'}
                          </button>
                        ),
                      ]
                    : []),
                ])}
              />
              <Pagination page={p} pages={pages} onChange={setPage} />
            </ui.Card>

            <NoteStrip ui={ui}>
              Kolom PA dan No. HP dilengkapi dari dataset mahasiswa PA berdasarkan NIM. Tanda “—” berarti NIM belum ditemukan atau nilainya kosong pada sumber. Data tanggal ujian angkatan 2023 belum tersedia pada berkas monitoring.
            </NoteStrip>

            {role === 'admin' && data.ringkasan_dosen.length > 0 && (
              <ui.Card
                title={<><ui.Icon name="chart" /> Rekap per Dosen · Semua Pembimbing Terukur</>}
                sub={'Memisahkan Homebase TI, MIPA, dan Non-Homebase · Batas kuartil atas Q75: ' + num(data.q75, 0) + ' hari'}
                action={
                  <div className="t1-mini-tabs" role="tablist" aria-label="Filter status homebase dosen">
                    {['Semua', 'Homebase TI', 'MIPA', 'Non-Homebase'].map(stName => (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={sumFilter === stName}
                        className={'btn small ' + (sumFilter === stName ? 'primary' : 'soft')}
                        key={stName}
                        onClick={() => setSumFilter(stName)}
                      >
                        {stName}
                      </button>
                    ))}
                  </div>
                }
              >
                <ui.Table
                  head={[
                    'Dosen',
                    'Status',
                    'Terukur',
                    'Melewati Batas (90/180 hr)',
                    'Di Atas Q75',
                    'Terlama (hr)',
                    'Persen Q75',
                    'CI 95%',
                    'Sampel Kecil',
                  ]}
                  rows={summaryRows.map(s => [
                    <b>{s.Dosen}</b>,
                    s.Status,
                    s.terukur,
                    <b className={Number(s.melewati_batas) > 0 ? 'red-text' : ''}>{s.melewati_batas}</b>,
                    s.di_atas_Q75,
                    num(s.terlama),
                    num(s.persen_Q75, 1) + '%',
                    num(s.lo95, 1) + '% – ' + num(s.hi95, 1) + '%',
                    s.sampel_kecil === 'True' ? <Pill kind="pending">Ya</Pill> : <Pill kind="success">Tidak</Pill>,
                  ])}
                />
              </ui.Card>
            )}
          </>
        );
      }}
    </Loader>
  );
}

/* ------------------------------------------- 5. jadwal ujian & cek bentrok */
function highlightDosen(text, dosenNama) {
  if (!text || !dosenNama) return dash(text);
  const parts = String(text).split('/').map(p => p.trim()).filter(Boolean);
  const target = dosenNama.toLowerCase();
  return parts.map((p, i) => (
    <React.Fragment key={i}>
      {i > 0 && ' / '}
      {p.toLowerCase().includes(target) ? <b className="blue-text">{p}</b> : p}
    </React.Fragment>
  ));
}

function JadwalTable({rows, ui, showStudent, isDosen, isAdmin, dosenNama, offset = 0, onDelete, busyDeleteId}) {
  return (
    <ui.Table
      head={[
        'No',
        ...(showStudent ? ['Mahasiswa'] : []),
        ...(isDosen ? ['Peran Anda'] : []),
        'Tanggal',
        'Jam',
        'Ruang',
        'Jenis',
        'Pembimbing',
        'Penguji',
        'Status Jadwal',
        ...(isAdmin && onDelete ? ['Aksi'] : []),
      ]}
      rows={rows.map((s, idx) => {
        const konflik = isDosen ? s.Konflik_Saya : s.Konflik;
        const hasKonflik = !!konflik && konflik !== 'Aman';
        return [
          isDosen ? offset + idx + 1 : s.No,
          ...(showStudent
            ? [
                <div>
                  <Person name={s.Mahasiswa} sub={s.NIM || s.Jenis} />
                  {s.ditetapkan_admin && <Pill kind="success">Ditetapkan Admin</Pill>}
                </div>,
              ]
            : []),
          ...(isDosen
            ? [
                s.Peran_Saya === 'Pembimbing' ? (
                  <Pill kind="success">Pembimbing</Pill>
                ) : s.Peran_Saya === 'Penguji' ? (
                  <span className="t1-kbk t1-kbk-KCV">Penguji</span>
                ) : (
                  <Pill kind="pending">{s.Peran_Saya}</Pill>
                ),
              ]
            : []),
          <>
            <b>{dateId(s.Tanggal)}</b>
            <small>{s.Hari}</small>
          </>,
          s.Jam,
          s.Ruang,
          <Pill kind="pending">{s.Jenis}</Pill>,
          isDosen ? highlightDosen(s.Pembimbing, dosenNama) : s.Pembimbing,
          isDosen ? highlightDosen(s.Penguji, dosenNama) : s.Penguji,
          hasKonflik ? <Pill kind="pending">Paralel 2/2: {konflik}</Pill> : <Pill kind="success">Aman</Pill>,
          ...(isAdmin && onDelete
            ? [
                s.ditetapkan_admin ? (
                  <button
                    type="button"
                    className="btn small t1-btn-danger"
                    disabled={busyDeleteId === s.id}
                    onClick={() => onDelete(s)}
                  >
                    {busyDeleteId === s.id ? 'Menghapus…' : 'Hapus'}
                  </button>
                ) : (
                  <span className="muted">Arsip</span>
                ),
              ]
            : []),
        ];
      })}
    />
  );
}

function toMin(hm) {
  const [h, m] = String(hm || '')
    .trim()
    .split(':')
    .map(Number);
  return Number.isNaN(h) || Number.isNaN(m) ? null : h * 60 + m;
}

function rangesOverlap(jamA, jamB) {
  const a = String(jamA || '').split('-').map(toMin);
  const b = String(jamB || '').split('-').map(toMin);
  if (a.length === 2 && b.length === 2 && a.every(x => x != null) && b.every(x => x != null)) {
    return a[0] < b[1] && b[0] < a[1];
  }
  return String(jamA || '').trim() === String(jamB || '').trim();
}

function sesiOf(row) {
  if (row.Slot && ['Pagi', 'Siang', 'Sore'].includes(row.Slot)) return row.Slot;
  const start = toMin(String(row.Jam || '').split('-')[0]);
  if (start == null) return '';
  if (start < 12 * 60) return 'Pagi';
  if (start < 15 * 60 + 15) return 'Siang';
  return 'Sore';
}

function nearestFriday(dateStr) {
  const base = dateStr ? new Date(dateStr + 'T00:00:00') : new Date('2027-01-22T00:00:00');
  if (Number.isNaN(base.getTime())) return '2027-01-22';
  const diff = (5 - base.getDay() + 7) % 7 || 7;
  base.setDate(base.getDate() + diff);
  return base.toISOString().slice(0, 10);
}

function Jadwal({app, d, ui, role}) {
  const state = useSection('jadwal');
  const [liveData, setLiveData] = React.useState(null);
  const [tab, setTab] = React.useState('real');
  const [q, setQ] = React.useState('');
  const [fPeran, setFPeran] = React.useState('');
  const [fSesi, setFSesi] = React.useState('');
  const [fRuang, setFRuang] = React.useState('');
  const [fJenis, setFJenis] = React.useState('');
  const [page, setPage] = React.useState(1);

  // State penetapan jadwal resmi oleh Admin (khusus hari Jumat: Pagi, Siang, Sore)
  const [candCid, setCandCid] = React.useState('');
  const [jenisUjian, setJenisUjian] = React.useState('Proposal');
  const [tgl, setTgl] = React.useState('2027-01-22');
  const [jam, setJam] = React.useState('08:00 - 10:00');
  const [ruang, setRuang] = React.useState('Ruang Jurusan');
  const [saving, setSaving] = React.useState(false);
  const [optimizing, setOptimizing] = React.useState(false);
  const [busyDeleteId, setBusyDeleteId] = React.useState(null);
  const [saveMsg, setSaveMsg] = React.useState('');
  const [saveErr, setSaveErr] = React.useState('');

  React.useEffect(() => {
    if (state.data) {
      setLiveData(state.data);
      const first = (state.data.exam_candidates || [])[0];
      if (first && !candCid) {
        setCandCid(first.cid);
        setJenisUjian(first.jenis || 'Proposal');
      }
      const firstSlot = (state.data.slots || [])[0];
      if (firstSlot && !(state.data.slots || []).some(s => s.jam === jam)) {
        setJam(firstSlot.jam);
      }
    }
  }, [state.data]);

  const resetF = () => {
    setQ('');
    setFPeran('');
    setFSesi('');
    setFRuang('');
    setFJenis('');
    setPage(1);
  };

  return (
    <Loader state={state}>
      {initialData => {
        const data = liveData || initialData;
        const isAdmin = role === 'admin';
        const isDosen = role === 'dosen';
        const simRows = data.jadwal || [];
        const realRows = data.jadwal_riil || [];
        const adminSavedCount = realRows.filter(r => r.ditetapkan_admin).length;
        const cands = data.exam_candidates || [];
        const canAssign = isAdmin && cands.length > 0;
        const showStudent = role !== 'mahasiswa';
        const maxPerJam = data.max_sesi_per_jam || 2;

        if (!simRows.length && !realRows.length && !canAssign) {
          return (
            <ui.Card title={<><ui.Icon name="clock" /> Jadwal Ujian</>}>
              <Empty ui={ui} icon="clock" title="Belum ada jadwal ujian">
                {role === 'mahasiswa'
                  ? 'Anda belum memiliki jadwal ujian yang ditetapkan oleh Admin Prodi saat ini.'
                  : 'Belum ada jadwal ujian yang melibatkan Anda sebagai pembimbing atau penguji.'}
              </Empty>
            </ui.Card>
          );
        }

        const activeTab =
          tab === 'real' && !realRows.length && simRows.length
            ? 'sim'
            : tab === 'sim' && !simRows.length && realRows.length
              ? 'real'
              : tab === 'assign' && !canAssign
                ? realRows.length
                  ? 'real'
                  : 'sim'
                : tab;

        const baseRows = activeTab === 'real' ? realRows : simRows;
        const shown = baseRows.filter(row => {
          if (isDosen && fPeran && !String(row.Peran_Saya || '').includes(fPeran)) return false;
          if (fSesi && sesiOf(row) !== fSesi) return false;
          if (fRuang && row.Ruang !== fRuang) return false;
          if (fJenis && row.Jenis !== fJenis) return false;
          if (!q.trim()) return true;
          const ql = q.trim().toLowerCase();
          return Object.values(row).some(v =>
            String(v ?? '')
              .toLowerCase()
              .includes(ql)
          );
        });
        const hasFilter = !!(q || fPeran || fSesi || fRuang || fJenis);
        const pages = Math.max(1, Math.ceil(shown.length / PAGE));
        const p = Math.min(page, pages);

        // Logika cek bentrok Tentukan Jadwal (khusus hari Jumat, 3 sesi Pagi/Siang/Sore, maks. 2 mahasiswa/jam per dosen)
        const cand = cands.find(c => c.cid === candCid) || cands[0];
        const hariPicked = tgl ? HARI_ID[new Date(tgl + 'T00:00:00').getDay()] : 'Jumat';
        const isFriday = hariPicked === 'Jumat';
        const activeSlotObj = (data.slots || []).find(s => s.jam === jam) || (data.slots || [])[0];
        const docNames = data.doc_names || {};
        const prettyDoc = k =>
          docNames[k] ||
          k
            .split(' ')
            .map(w => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ');

        const sameSlot = (data.occupied_slots || []).filter(r => r.Tanggal === tgl && rangesOverlap(r.Jam, jam));
        const roomTaken = sameSlot.find(r => r.Ruang === ruang);
        const stuTaken = cand
          ? sameSlot.find(
              r =>
                (r.NIM && cand.nim && r.NIM.toUpperCase() === cand.nim.toUpperCase()) ||
                String(r.Mahasiswa || '').toLowerCase() === String(cand.nama || '').toLowerCase()
            )
          : null;

        const docEntries = cand
          ? [
              ...(cand.p_keys || []).map(k => ({key: k, peran: 'Pembimbing'})),
              ...(cand.u_keys || []).map(k => ({key: k, peran: 'Penguji'})),
            ].filter((x, idx, arr) => arr.findIndex(y => y.key === x.key) === idx)
          : [];

        const docChecks = docEntries.map(entry => {
          const name = prettyDoc(entry.key);
          const jumatTeach = data.teaching_busy?.[entry.key]?.Jumat || {};
          const tcEntry = Object.entries(jumatTeach).find(([tjam]) => rangesOverlap(tjam, jam));
          const mk = tcEntry ? tcEntry[1] + ' (Jumat ' + tcEntry[0] + ')' : '';
          const others = sameSlot.filter(r => (r.keys || []).includes(entry.key));
          const count = others.length;
          const nextCount = count + 1;
          const overLimit = count >= maxPerJam;
          return {
            ...entry,
            name,
            mk,
            others,
            count,
            nextCount,
            overLimit,
          };
        });

        const hardErrors = [];
        const warnings = [];
        if (!isFriday) {
          hardErrors.push(
            'Jadwal ujian hanya dilaksanakan pada hari Jumat. Tanggal ' + tgl + ' jatuh pada hari ' + hariPicked + '.'
          );
        }
        if (stuTaken) {
          hardErrors.push(
            'Mahasiswa ' + cand.nama + ' sudah terjadwal di ' + stuTaken.Ruang + ' pada Jumat ' + tgl + ' (' + stuTaken.Jam + ').'
          );
        }
        if (roomTaken) {
          hardErrors.push(
            'Ruang ' + ruang + ' sudah dipakai oleh ' + roomTaken.Mahasiswa + ' pada Jumat ' + tgl + ' (' + roomTaken.Jam + ').'
          );
        }
        for (const dc of docChecks) {
          if (dc.mk) {
            hardErrors.push(dc.name + ' sedang mengajar "' + dc.mk + '" (bentrok dengan sesi ' + (activeSlotObj?.label || '') + ' ' + jam + ').');
          }
          if (dc.overLimit) {
            hardErrors.push(
              dc.name +
                ' sudah membimbing/menguji ' +
                dc.count +
                ' mahasiswa (' +
                dc.others.map(o => o.Mahasiswa + ' · ' + o.Ruang).join(', ') +
                ') pada jam ini — maksimal ' +
                maxPerJam +
                ' mahasiswa di jam yang sama, tidak boleh lebih dari ' +
                maxPerJam +
                '.'
            );
          } else if (dc.count === 1) {
            warnings.push(
              dc.name +
                ' sudah ada 1 mahasiswa di jam ini (' +
                dc.others[0].Mahasiswa +
                ' · ' +
                dc.others[0].Ruang +
                ') → menjadi 2/' +
                maxPerJam +
                ' (batas maks. tercapai).'
            );
          }
        }

        async function saveSchedule() {
          if (!cand || hardErrors.length) return;
          setSaving(true);
          setSaveMsg('');
          setSaveErr('');
          try {
            const r = await fetch('/api/topik1/jadwal', {
              method: 'POST',
              credentials: 'same-origin',
              headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
              body: JSON.stringify({
                cid: cand.cid,
                nim: cand.nim,
                jenis: jenisUjian || cand.jenis || 'Proposal',
                tanggal: tgl,
                jam,
                ruang,
              }),
            });
            const out = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menyimpan jadwal ujian.');
            setLiveData(prev => ({...(prev || initialData), ...out}));
            setSaveMsg(
              'Jadwal ujian ' +
                cand.nama +
                ' pada ' +
                hariPicked +
                ', ' +
                dateId(tgl) +
                ' (' +
                jam +
                ', ' +
                ruang +
                ') berhasil ditetapkan dan langsung tampil di akun Mahasiswa & Dosen terkait.'
            );
            setTab('real');
            setPage(1);
          } catch (err) {
            setSaveErr(err.message);
          } finally {
            setSaving(false);
          }
        }

        async function doDeleteSchedule(row) {
          setBusyDeleteId(row.id);
          setSaveMsg('');
          setSaveErr('');
          try {
            const r = await fetch('/api/topik1/jadwal/' + row.id + '/hapus', {
              method: 'POST',
              credentials: 'same-origin',
              headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
              body: '{}',
            });
            const out = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menghapus jadwal ujian.');
            setLiveData(prev => ({...(prev || initialData), ...out}));
            setSaveMsg('Jadwal ujian ' + row.Mahasiswa + ' berhasil dihapus. Slot ruangan dan dosen kembali tersedia.');
          } catch (err) {
            setSaveErr(err.message);
          } finally {
            setBusyDeleteId(null);
          }
        }

        function deleteSchedule(row) {
          const msg = 'Hapus jadwal ujian ' + row.Mahasiswa + ' pada ' + dateId(row.Tanggal) + ' (' + row.Jam + ')?';
          if (app?.askConfirm) {
            app.askConfirm(msg, () => doDeleteSchedule(row));
          } else if (window.confirm(msg)) {
            doDeleteSchedule(row);
          }
        }

        async function runMilpOptimization() {
          setOptimizing(true);
          setSaveMsg('');
          setSaveErr('');
          try {
            const r = await fetch('/api/topik1/jadwal/optimasi-milp', {
              method: 'POST',
              credentials: 'same-origin',
              headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
              body: '{}',
            });
            const out = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(out.detail || out.error || 'Belum ada slot jadwal yang memenuhi aturan bentrok.');
            setLiveData(prev => ({...(prev || initialData), ...out}));
            const mm = out.milp_meta || {};
            setSaveMsg(
              'Jadwal otomatis hari Jumat berhasil disusun ulang (' +
                (mm.audit?.total_terjadwal || 0) +
                ' mahasiswa terjadwal · ' +
                (mm.audit?.bentrok_slot_paralel ?? 0) +
                ' irisan paralel 2/2).'
            );
          } catch (err) {
            setSaveErr(err.message);
          } finally {
            setOptimizing(false);
          }
        }

        const mm = data.milp_meta || {};
        const milpAudit = mm.audit || {};
        const milpRun = mm.meta || {};

        return (
          <>
            {isAdmin && (
              <div className="stats">
                <ui.Stat
                  name="Jadwal resmi & Admin"
                  v={num(realRows.length)}
                  icon="file"
                  color="green"
                  sub={adminSavedCount > 0 ? adminSavedCount + ' ditetapkan Admin' : 'Jadwal ujian tercatat'}
                />
                <ui.Stat
                  name="Jadwal Otomatis Jumat"
                  v={num(simRows.length)}
                  icon="clock"
                  color="blue"
                  sub="Khusus Jumat · Pagi, Siang, Sore"
                />
                <ui.Stat name="Maks. mahasiswa / jam" v={num(maxPerJam)} icon="alert" color="red" sub="Pembimbing & Penguji per dosen" />
                <ui.Stat name="Kandidat siap jadwal" v={num(data.total_kandidat)} icon="users" color="gold" sub="Pengajuan baru & kandidat prodi" />
              </div>
            )}

            {isDosen && (
              <div className="stats">
                <ui.Stat name="Jadwal resmi saya" v={num(realRows.length)} icon="file" color="green" sub="Khusus hari Jumat" />
                <ui.Stat name="Jadwal otomatis Jumat" v={num(simRows.length)} icon="clock" color="blue" sub="Pagi · Siang · Sore" />
                <ui.Stat
                  name="Sebagai Pembimbing"
                  v={num(baseRows.filter(s => String(s.Peran_Saya || '').includes('Pembimbing')).length)}
                  icon="users"
                  color="gold"
                  sub={activeTab === 'real' ? 'Pada jadwal resmi' : 'Pada jadwal otomatis Jumat'}
                />
                <ui.Stat
                  name="Sebagai Penguji"
                  v={num(baseRows.filter(s => String(s.Peran_Saya || '').includes('Penguji')).length)}
                  icon="check"
                  color="blue"
                  sub={activeTab === 'real' ? 'Pada jadwal resmi' : 'Pada jadwal otomatis Jumat'}
                />
              </div>
            )}

            {saveErr && <div className="error t1-mb" role="alert">{saveErr}</div>}
            {saveMsg && <div className="flash t1-mb" role="status">{saveMsg}</div>}

            <div className="v6-tabs" role="tablist" aria-label="Kategori jadwal ujian">
              {realRows.length > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'real'}
                  className={'btn ' + (activeTab === 'real' ? 'primary' : 'soft')}
                  onClick={() => {
                    setTab('real');
                    resetF();
                  }}
                >
                  {isDosen ? 'Jadwal Resmi Saya' : isAdmin ? 'Jadwal Resmi & Admin' : 'Jadwal Ujian Saya'} ({num(realRows.length)})
                </button>
              )}
              {simRows.length > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'sim'}
                  className={'btn ' + (activeTab === 'sim' ? 'primary' : 'soft')}
                  onClick={() => {
                    setTab('sim');
                    resetF();
                  }}
                >
                  {isDosen ? 'Jadwal Otomatis Jumat Saya' : 'Jadwal Otomatis Jumat'} ({num(simRows.length)})
                </button>
              )}
              {canAssign && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'assign'}
                  className={'btn ' + (activeTab === 'assign' ? 'primary' : 'soft')}
                  onClick={() => {
                    setTab('assign');
                    setSaveErr('');
                  }}
                >
                  Tentukan Jadwal Ujian
                </button>
              )}
            </div>

            <div className="t1-tab-panel" key={activeTab}>
            {activeTab === 'assign' ? (
              <ui.Card
                title={<><ui.Icon name="clock" /> Tentukan Jadwal Ujian Resmi · Khusus Hari Jumat (Admin)</>}
                sub={
                  'Ujian hanya dilaksanakan pada hari Jumat dengan 3 sesi: Pagi (08:00–10:00), Siang (13:00–15:00), dan Sore (15:30–17:30). Setiap dosen maksimal ' +
                  maxPerJam +
                  ' mahasiswa di jam yang sama.'
                }
              >
                <div className="t1-form-grid">
                  <label>
                    Mahasiswa (Pembimbing &amp; Penguji lengkap)
                    <select
                      value={cand?.cid || ''}
                      onChange={e => {
                        const next = cands.find(c => c.cid === e.target.value);
                        setCandCid(e.target.value);
                        if (next) setJenisUjian(next.jenis || 'Proposal');
                        setSaveErr('');
                      }}
                    >
                      {cands.map(c => (
                        <option value={c.cid} key={c.cid}>
                          {'[' + c.sumber + '] ' + c.nama + ' (' + c.nim + ' · ' + c.jenis + ')'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Jenis ujian
                    <select value={jenisUjian} onChange={e => setJenisUjian(e.target.value)}>
                      {(data.jenis_list || ['Proposal', 'Hasil', 'Skripsi', 'Tugas Akhir', 'Sidang']).map(jn => (
                        <option value={jn} key={jn}>
                          {jn}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="t1-label-row">
                      <span>Tanggal ujian · khusus Jumat ({hariPicked})</span>
                      {!isFriday && (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => {
                            setTgl(nearestFriday(tgl));
                            setSaveErr('');
                          }}
                        >
                          Pilih Jumat terdekat
                        </button>
                      )}
                    </span>
                    <input
                      type="date"
                      value={tgl}
                      onChange={e => {
                        setTgl(e.target.value);
                        setSaveErr('');
                      }}
                    />
                  </label>
                  <label>
                    Sesi waktu resmi (Jumat)
                    <select
                      value={jam}
                      onChange={e => {
                        setJam(e.target.value);
                        setSaveErr('');
                      }}
                    >
                      {data.slots.map(s => (
                        <option value={s.jam} key={s.jam}>
                          {s.label} ({s.jam})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Ruangan (4 ruang paralel)
                    <select
                      value={ruang}
                      onChange={e => {
                        setRuang(e.target.value);
                        setSaveErr('');
                      }}
                    >
                      {data.rooms.map(rg => {
                        const taken = sameSlot.find(r => r.Ruang === rg);
                        return (
                          <option value={rg} key={rg}>
                            {rg + (taken ? ' · Terpakai (' + taken.Mahasiswa + ')' : ' · Tersedia')}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                </div>

                {cand && (
                  <div className="t1-summarybox t1-mt">
                    <div className="t1-summary-pair">
                      <div>
                        <small>Pembimbing</small>
                        <b>{cand.pembimbing}</b>
                      </div>
                      <div>
                        <small>Penguji</small>
                        <b>{cand.penguji}</b>
                      </div>
                    </div>
                    <div className="t1-doc-check-list">
                      <small className="t1-history-title">
                        Status Beban Dosen pada {hariPicked}, {dateId(tgl)} ({jam}) · Maks. {maxPerJam} Mahasiswa / Jam
                      </small>
                      {docChecks.map(dc => (
                        <div
                          className={'t1-doc-check-row' + (dc.overLimit || dc.mk ? ' blocked' : dc.count === 1 ? ' warn' : '')}
                          key={dc.key}
                        >
                          <div>
                            <b>{dc.name}</b>
                            <small>
                              {dc.peran}
                              {dc.mk
                                ? ' · Bentrok mengajar: ' + dc.mk
                                : dc.count > 0
                                  ? ' · Sudah terjadwal: ' + dc.others.map(o => o.Mahasiswa + ' (' + o.Ruang + ')').join(', ')
                                  : ' · Belum ada ujian di jam ini'}
                            </small>
                          </div>
                          {dc.mk ? (
                            <Pill kind="danger">Bentrok Mengajar</Pill>
                          ) : dc.overLimit ? (
                            <Pill kind="danger">
                              DITOLAK ({dc.count}/{maxPerJam} · &gt;{maxPerJam})
                            </Pill>
                          ) : dc.count === 1 ? (
                            <Pill kind="pending">
                              Batas Maks. ({dc.nextCount}/{maxPerJam})
                            </Pill>
                          ) : (
                            <Pill kind="success">
                              Aman ({dc.nextCount}/{maxPerJam})
                            </Pill>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="t1-mt">
                  {hardErrors.length > 0 ? (
                    <div className="error" role="alert">
                      <b>Jadwal tidak dapat ditetapkan:</b>
                      <ul className="t1-notes t1-mt-sm">
                        {hardErrors.map((msg, i) => (
                          <li key={i}>{msg}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="flash t1-ok-block">
                      <div>
                        <b>
                          Slot Jumat, {dateId(tgl)} · Sesi {activeSlotObj?.label || ''} ({jam}) di {ruang} valid dan memenuhi batas maks. {maxPerJam} mahasiswa/jam per dosen.
                        </b>
                        {warnings.length > 0 && <p className="t1-mt-sm">Catatan paralel (masih diizinkan): {warnings.join(' ')}</p>}
                      </div>
                    </div>
                  )}
                </div>

                <div className="t1-actions t1-mt">
                  <button
                    type="button"
                    className="btn primary"
                    disabled={saving || hardErrors.length > 0}
                    onClick={saveSchedule}
                  >
                    <ui.Icon name="check" /> {saving ? 'Menyimpan jadwal…' : 'Simpan & Tetapkan Jadwal Ujian'}
                  </button>
                </div>

                <div className="t1-mt">
                  <NoteStrip ui={ui}>
                    Jadwal ujian yang ditetapkan Admin langsung tersimpan ke basis data dan otomatis muncul pada halaman Jadwal Ujian milik Mahasiswa serta Dosen (Pembimbing/Penguji) yang bersangkutan. Sistem memblokir otomatis jika ada dosen yang melebihi {maxPerJam} mahasiswa di jam yang sama.
                  </NoteStrip>
                </div>
              </ui.Card>
            ) : (
              <>
                <ui.Card
                  title={
                    <>
                      <ui.Icon name="clock" />{' '}
                      {isDosen
                        ? (activeTab === 'real' ? 'Jadwal Resmi Anda · ' : 'Jadwal Otomatis Jumat Anda · ') + (data.dosen_nama || '')
                        : activeTab === 'real'
                          ? isAdmin
                            ? 'Jadwal Ujian Resmi & Ditetapkan Admin (Khusus Jumat)'
                            : 'Jadwal Ujian Saya (Khusus Jumat)'
                          : isAdmin
                            ? 'Jadwal Ujian Otomatis Hari Jumat (Pagi · Siang · Sore)'
                            : 'Jadwal Otomatis Hari Jumat (Pagi · Siang · Sore)'}
                    </>
                  }
                  sub={
                    isDosen
                      ? 'Hanya menampilkan ujian di mana Anda sebagai Pembimbing atau Penguji (' + num(shown.length) + ' dari ' + num(baseRows.length) + ' jadwal).'
                      : activeTab === 'sim' && isAdmin && milpAudit.total_terjadwal != null
                        ? 'Menampilkan ' +
                          num(shown.length) +
                          ' dari ' +
                          num(baseRows.length) +
                          ' jadwal otomatis hari Jumat' +
                          (milpAudit.bentrok_slot_paralel != null
                            ? ' · ' + milpAudit.bentrok_slot_paralel + ' bentrok jadwal paralel · maks. ' + milpAudit.maks_ujian_dosen_per_hari + ' ujian/dosen/Jumat'
                            : '')
                        : 'Menampilkan ' + num(shown.length) + ' dari ' + num(baseRows.length) + ' jadwal ujian'
                  }
                  action={
                    <div className="t1-actions">
                      {canAssign && activeTab === 'real' && (
                        <button type="button" className="btn primary small" onClick={() => setTab('assign')}>
                          <ui.Icon name="clock" /> Tentukan Jadwal Baru
                        </button>
                      )}
                      {isAdmin && activeTab === 'sim' && (
                        <button
                          type="button"
                          className="btn primary small"
                          disabled={optimizing}
                          onClick={runMilpOptimization}
                        >
                          <ui.Icon name="target" /> {optimizing ? 'Menyusun Jadwal…' : 'Susun Ulang Jadwal Otomatis'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn soft small"
                        disabled={!shown.length}
                        onClick={() => downloadCsv(shown, 'jadwal_' + activeTab)}
                      >
                        <ui.Icon name="download" /> Unduh CSV
                      </button>
                    </div>
                  }
                >
                  <div className="filterbar v71-filters">
                    <label className="v71-search-field">
                      <span>Pencarian jadwal</span>
                      <div className="v71-search-input">
                        <ui.Icon name="search" />
                        <input
                          value={q}
                          onChange={e => {
                            setQ(e.target.value);
                            setPage(1);
                          }}
                          placeholder="Nama mahasiswa, dosen, atau ruang…"
                          aria-label="Cari jadwal"
                        />
                      </div>
                    </label>
                    {isDosen && (
                      <select
                        value={fPeran}
                        onChange={e => {
                          setFPeran(e.target.value);
                          setPage(1);
                        }}
                        aria-label="Peran Anda"
                      >
                        <option value="">Semua peran saya</option>
                        <option value="Pembimbing">Sebagai Pembimbing</option>
                        <option value="Penguji">Sebagai Penguji</option>
                      </select>
                    )}
                    <select
                      value={fSesi}
                      onChange={e => {
                        setFSesi(e.target.value);
                        setPage(1);
                      }}
                      aria-label="Sesi waktu"
                    >
                      <option value="">Semua sesi (Jumat)</option>
                      <option value="Pagi">Pagi (08:00 - 10:00)</option>
                      <option value="Siang">Siang (13:00 - 15:00)</option>
                      <option value="Sore">Sore (15:30 - 17:30)</option>
                    </select>
                    <select
                      value={fRuang}
                      onChange={e => {
                        setFRuang(e.target.value);
                        setPage(1);
                      }}
                      aria-label="Ruangan"
                    >
                      <option value="">Semua ruangan</option>
                      {unique(baseRows, 'Ruang').map(r => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                    <select
                      value={fJenis}
                      onChange={e => {
                        setFJenis(e.target.value);
                        setPage(1);
                      }}
                      aria-label="Jenis ujian"
                    >
                      <option value="">Semua jenis</option>
                      {unique(baseRows, 'Jenis').map(j => (
                        <option key={j}>{j}</option>
                      ))}
                    </select>
                    {hasFilter && (
                      <button type="button" className="btn soft" onClick={resetF}>
                        Reset filter
                      </button>
                    )}
                  </div>

                  <JadwalTable
                    rows={shown.slice((p - 1) * PAGE, p * PAGE)}
                    ui={ui}
                    showStudent={showStudent}
                    isDosen={isDosen}
                    isAdmin={isAdmin && activeTab === 'real'}
                    dosenNama={data.dosen_nama}
                    offset={(p - 1) * PAGE}
                    onDelete={isAdmin && activeTab === 'real' ? deleteSchedule : null}
                    busyDeleteId={busyDeleteId}
                  />
                  <Pagination page={p} pages={pages} onChange={setPage} />
                </ui.Card>

                {/* Benchmark metode penjadwalan dipindahkan ke Audit Metodologi (Kajur) */}
              </>
            )}
            </div>
          </>
        );
      }}
    </Loader>
  );
}

/* -------------------------------------------------------- 6. profil dosen */
function Beban({ui, role}) {
  const state = useSection('beban');
  const [pick, setPick] = React.useState('');
  const [q, setQ] = React.useState('');
  const [statusF, setStatusF] = React.useState('');
  const [kbkF, setKbkF] = React.useState('');
  const [kuotaF, setKuotaF] = React.useState('');

  return (
    <Loader state={state}>
      {data => {
        const mine = data.profiles.find(p => p.saya);
        const busyKeys = Object.keys(data.teaching_busy);
        const sel = pick || mine?.key || busyKeys[0] || '';
        const busy = data.teaching_busy[sel] || {};
        const selName = data.profiles.find(p => p.key === sel)?.Dosen || sel;
        const jam = [...new Set(Object.values(busy).flatMap(h => Object.keys(h)))].sort();

        const overCount = data.profiles.filter(p => p.is_over).length;
        const filtered = data.profiles.filter(p => {
          if (statusF && p.Status !== statusF) return false;
          if (kbkF && p.KBK !== kbkF) return false;
          if (kuotaF === 'over' && !p.is_over) return false;
          if (kuotaF === 'aman' && p.is_over) return false;
          if (!q.trim()) return true;
          const ql = q.trim().toLowerCase();
          return (p.Dosen + ' ' + p.Kata + ' ' + p.KBK + ' ' + p.Status).toLowerCase().includes(ql);
        });
        const hasFilter = !!(q || statusF || kbkF || kuotaF);

        if (role === 'dosen') {
          if (!mine) {
            return (
              <ui.Card title={<><ui.Icon name="user" /> Profil &amp; Bobot Bimbingan Anda</>}>
                <Empty ui={ui} icon="user" title="Profil bobot bimbingan belum tersedia">
                  Akun Anda belum terhubung dengan data kuota dan bobot bimbingan dosen di sistem.
                </Empty>
              </ui.Card>
            );
          }
          const bebanRows = [
            ['Pembimbing 1 (Utama)', mine.P1, mine.Kapasitas_P1, mine.sisa_p1, mine.over_p1 || 0],
            ['Pembimbing 2 (Pendamping)', mine.P2, mine.Kapasitas_P2, mine.sisa_p2, mine.over_p2 || 0],
            ['Dosen Penguji', mine.Penguji, mine.Kapasitas_Penguji, mine.sisa_penguji, mine.over_penguji || 0],
          ];
          return (
            <>
              <ui.Card cls="v71-student-profile">
                <div className="v71-person-hero">
                  <div className="v71-person-avatar">{initials(mine.Dosen)}</div>
                  <div className="v71-person-name">
                    <span className="eyebrow">PROFIL DOSEN</span>
                    <h2>{mine.Dosen}</h2>
                    <p>
                      {mine.Status} · {mine.MK} Mata Kuliah · {mine.Pub} Publikasi · {mine.TA} Riwayat TA
                    </p>
                    <div className="t1-cand-meta">
                      <KbkBadge value={mine.KBK} />
                      <Pill kind="success">Kuota Semester: Maks 8 P1 · 8 P2 · 12 Penguji</Pill>
                      {mine.is_over && <span className="t1-over-pill">OVER KUOTA</span>}
                    </div>
                  </div>
                </div>
              </ui.Card>

              <div className="stats">
                <ui.Stat
                  name="Bobot Pembimbing 1"
                  v={num(mine.P1)}
                  icon="users"
                  color={(mine.over_p1 || 0) > 0 ? 'red' : mine.sisa_p1 === 0 ? 'gold' : 'blue'}
                  sub={
                    'dari kuota ' +
                    num(mine.Kapasitas_P1) +
                    ((mine.over_p1 || 0) > 0 ? ' · OVER +' + mine.over_p1 : ' · sisa ' + mine.sisa_p1)
                  }
                />
                <ui.Stat
                  name="Bobot Pembimbing 2"
                  v={num(mine.P2)}
                  icon="users"
                  color={(mine.over_p2 || 0) > 0 ? 'red' : 'gold'}
                  sub={
                    'dari kuota ' +
                    num(mine.Kapasitas_P2) +
                    ((mine.over_p2 || 0) > 0 ? ' · OVER +' + mine.over_p2 : ' · sisa ' + mine.sisa_p2)
                  }
                />
                <ui.Stat
                  name="Bobot Penguji"
                  v={num(mine.Penguji)}
                  icon="file"
                  color={(mine.over_penguji || 0) > 0 ? 'red' : mine.sisa_penguji === 0 ? 'gold' : 'blue'}
                  sub={
                    'dari kuota ' +
                    num(mine.Kapasitas_Penguji) +
                    ((mine.over_penguji || 0) > 0 ? ' · OVER +' + mine.over_penguji : ' · sisa ' + mine.sisa_penguji)
                  }
                />
                <ui.Stat
                  name="Bimbingan Lulus"
                  v={num(mine.Lulus)}
                  icon="cap"
                  color="green"
                  sub={mine.Pub + ' publikasi tercatat'}
                />
              </div>

              <ui.Card
                title={<><ui.Icon name="bars" /> Bobot &amp; Kapasitas Bimbingan Anda</>}
                sub="Beban aktif otomatis berkurang saat mahasiswa lulus dan bertambah saat ada pengajuan baru. Melebihi kuota semester diberi tanda OVER. Data dosen lain tidak ditampilkan."
              >
                <ul className="t1-load-bars">
                  {bebanRows.map(([lbl, used, cap, sisa, over]) => {
                    const pct = cap ? Math.min(100, Math.round((used / cap) * 100)) : 0;
                    const tone = used >= cap ? 'red' : pct >= 75 ? 'gold' : 'blue';
                    return (
                      <li key={lbl}>
                        <div className="t1-load-name">
                          <span className="t1-dosen-cell">
                            <b>{lbl}</b>
                            <OverTag used={used} cap={cap} />
                          </span>
                          <small className={over > 0 ? 'red-text' : ''}>
                            {over > 0
                              ? 'Melebihi kuota semester (+' + over + ' mahasiswa)'
                              : 'Terisi ' + pct + '% · Sisa kuota ' + sisa + ' mahasiswa'}
                          </small>
                        </div>
                        <div className={'progress t1-prog-' + tone}>
                          <i style={{width: pct + '%'}} />
                        </div>
                        <em className={over > 0 ? 'red-text' : ''}>
                          {used} / {cap}
                        </em>
                      </li>
                    );
                  })}
                </ul>
                {mine.monitoring && (
                  <p className="subtle">
                    Pemantauan bimbingan terukur Anda: <b>{mine.monitoring.terukur} mahasiswa</b>,{' '}
                    <b className={Number(mine.monitoring.melewati_batas) > 0 ? 'red-text' : ''}>
                      {mine.monitoring.melewati_batas} melewati batas (90/180 hari)
                    </b>
                    , durasi terlama {num(mine.monitoring.terlama)} hari.
                  </p>
                )}
              </ui.Card>

              <ui.Card title={<><ui.Icon name="book" /> Bidang Keahlian &amp; Kata Kunci Riset Anda</>}>
                <div className="v6-profile">
                  <div>
                    <small>Bidang Keahlian (KBK)</small>
                    <b>{KBK_LABEL[mine.KBK] || mine.KBK}</b>
                  </div>
                  <div>
                    <small>Riwayat Tugas Akhir</small>
                    <b>{mine.TA} judul tercatat</b>
                  </div>
                  <div>
                    <small>Mata Kuliah Diampu</small>
                    <b>{mine.MK} mata kuliah</b>
                  </div>
                  <div>
                    <small>Kata Kunci Riset Utama</small>
                    <b>{mine.Kata}</b>
                  </div>
                </div>
              </ui.Card>

              {busyKeys.length > 0 && (
                <ui.Card
                  title={<><ui.Icon name="clock" /> Jadwal Mengajar Anda</>}
                  sub={'Slot mengajar ' + mine.Dosen + '. Dipakai sistem agar jadwal ujian tidak bentrok.'}
                >
                  {jam.length ? (
                    <ui.Table
                      head={['Jam', ...HARI_KERJA]}
                      rows={jam.map(j => [<b>{j}</b>, ...HARI_KERJA.map(h => busy[h]?.[j] || <span className="muted">—</span>)])}
                    />
                  ) : (
                    <Empty ui={ui} icon="clock" title="Tidak ada jadwal mengajar">
                      Data jadwal mengajar Anda belum tersedia.
                    </Empty>
                  )}
                </ui.Card>
              )}
            </>
          );
        }

        const exportRows = filtered.map(p => ({
          Dosen: p.Dosen,
          Status: p.Status,
          KBK: p.KBK,
          MK: p.MK,
          Publikasi: p.Pub,
          TA: p.TA,
          P1: p.P1,
          P2: p.P2,
          Penguji: p.Penguji,
          Lulus: p.Lulus,
          Kata_Kunci: p.Kata,
        }));

        return (
          <>
            {mine ? (
              <div className="stats">
                <ui.Stat
                  name="Kuota Pembimbing 1"
                  v={mine.P1 + ' / ' + mine.Kapasitas_P1}
                  icon="users"
                  color={mine.sisa_p1 === 0 ? 'red' : 'blue'}
                  sub={'Sisa ' + mine.sisa_p1 + ' mahasiswa'}
                />
                <ui.Stat
                  name="Kuota Pembimbing 2"
                  v={mine.P2 + ' / ' + mine.Kapasitas_P2}
                  icon="users"
                  color={mine.sisa_p2 === 0 ? 'red' : 'blue'}
                  sub={'Sisa ' + mine.sisa_p2 + ' mahasiswa'}
                />
                <ui.Stat
                  name="Kuota Penguji"
                  v={mine.Penguji + ' / ' + mine.Kapasitas_Penguji}
                  icon="file"
                  color={mine.sisa_penguji === 0 ? 'red' : 'gold'}
                  sub={'Sisa ' + mine.sisa_penguji + ' mahasiswa'}
                />
                <ui.Stat name="Bimbingan Lulus" v={num(mine.Lulus)} icon="cap" color="green" sub={mine.Pub + ' publikasi tercatat'} />
              </div>
            ) : role === 'dosen' ? (
              <ui.Card title={<><ui.Icon name="user" /> Profil Kuota Anda</>}>
                <Empty ui={ui} icon="user" title="Profil kuota belum terhubung">
                  Akun Anda belum terhubung ke daftar 18 dosen pada data kuota TA. Anda tetap dapat melihat seluruh profil dosen di bawah.
                </Empty>
              </ui.Card>
            ) : null}

            <ui.Card
              title={<><ui.Icon name="users" /> Profil &amp; Beban Dosen</>}
              sub={'Menampilkan ' + num(filtered.length) + ' dari ' + num(data.profiles.length) + ' dosen kandidat'}
              action={
                <button className="btn soft small" type="button" onClick={() => downloadCsv(exportRows, 'profil_dosen')}>
                  <ui.Icon name="download" /> Unduh CSV
                </button>
              }
            >
              <div className="filterbar v71-filters">
                <label className="v71-search-field">
                  <span>Pencarian dosen</span>
                  <div className="v71-search-input">
                    <ui.Icon name="search" />
                    <input
                      value={q}
                      onChange={e => setQ(e.target.value)}
                      placeholder="Nama dosen atau kata kunci keahlian…"
                      aria-label="Cari dosen"
                    />
                  </div>
                </label>
                <select value={statusF} onChange={e => setStatusF(e.target.value)} aria-label="Status dosen">
                  <option value="">Semua status dosen</option>
                  {unique(data.profiles, 'Status').map(s => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <select value={kbkF} onChange={e => setKbkF(e.target.value)} aria-label="KBK">
                  <option value="">Semua KBK</option>
                  {unique(data.profiles, 'KBK').map(k => (
                    <option key={k} value={k}>
                      {KBK_LABEL[k] || k}
                    </option>
                  ))}
                </select>
                <select value={kuotaF} onChange={e => setKuotaF(e.target.value)} aria-label="Status kuota">
                  <option value="">Semua status kuota</option>
                  <option value="over">Status OVER ({overCount})</option>
                  <option value="aman">Dalam batas ({data.profiles.length - overCount})</option>
                </select>
                {hasFilter && (
                  <button
                    type="button"
                    className="btn soft"
                    onClick={() => {
                      setQ('');
                      setStatusF('');
                      setKbkF('');
                      setKuotaF('');
                    }}
                  >
                    Reset filter
                  </button>
                )}
              </div>

              <ui.Table
                head={['Dosen', 'Status', 'KBK', 'MK', 'Publikasi', 'TA', 'P1 (Maks 8)', 'P2 (Maks 8)', 'Penguji (Maks 12)', 'Lulus', 'Kata Kunci']}
                rows={filtered.map(p => [
                  <span className="t1-dosen-cell">
                    <b>{p.Dosen}</b>
                    {p.saya && <Pill kind="success">Anda</Pill>}
                  </span>,
                  p.Status,
                  <KbkBadge value={p.KBK} />,
                  p.MK,
                  p.Pub,
                  p.TA,
                  <Meter used={p.P1} cap={p.Kapasitas_P1} />,
                  <Meter used={p.P2} cap={p.Kapasitas_P2} />,
                  <Meter used={p.Penguji} cap={p.Kapasitas_Penguji} />,
                  p.Lulus,
                  dash(p.Kata),
                ])}
              />
            </ui.Card>

            <ui.Card
              title={<><ui.Icon name="bars" /> Beban Pembimbing 1 per Semester (Kuota Seragam Maks. 8 · Soft Limit)</>}
              sub="Beban aktif otomatis berkurang saat mahasiswa lulus dan bertambah saat ada pengajuan baru. Dosen dengan beban > 8 tetap dapat dipilih dan diberi tanda OVER."
            >
              <ul className="t1-load-bars">
                {[...filtered]
                  .sort((a, b) => b.P1 - a.P1)
                  .map(row => {
                    const pct = row.Kapasitas_P1 ? Math.min(100, Math.round((row.P1 / row.Kapasitas_P1) * 100)) : 0;
                    const over = Math.max(0, row.P1 - row.Kapasitas_P1);
                    const tone = row.P1 >= row.Kapasitas_P1 ? 'red' : pct >= 75 ? 'gold' : 'blue';
                    return (
                      <li key={row.key}>
                        <div className="t1-load-name">
                          <span className="t1-dosen-cell">
                            <b>{row.Dosen}</b>
                            <OverTag used={row.P1} cap={row.Kapasitas_P1} />
                          </span>
                          <small className={over > 0 ? 'red-text' : ''}>
                            {(row.Homebase ? 'Homebase TI' : 'MIPA') +
                              (over > 0 ? ' · Melebihi kuota (+' + over + ')' : ' · Sisa ' + Math.max(0, row.Kapasitas_P1 - row.P1))}
                          </small>
                        </div>
                        <div className={'progress t1-prog-' + tone}>
                          <i style={{width: pct + '%'}} />
                        </div>
                        <em className={over > 0 ? 'red-text' : ''}>
                          {row.P1} / {row.Kapasitas_P1}
                        </em>
                      </li>
                    );
                  })}
              </ul>
            </ui.Card>

            {busyKeys.length > 0 && (
              <ui.Card
                title={<><ui.Icon name="clock" /> Jadwal Mengajar Dosen</>}
                sub={'Slot mengajar ' + selName + '. Dipakai oleh sistem untuk menghindari bentrok jadwal ujian.'}
                action={
                  role === 'admin' ? (
                    <select value={sel} onChange={e => setPick(e.target.value)} aria-label="Pilih dosen">
                      {busyKeys.map(k => (
                        <option key={k} value={k}>
                          {data.profiles.find(p => p.key === k)?.Dosen || k}
                        </option>
                      ))}
                    </select>
                  ) : null
                }
              >
                {jam.length ? (
                  <ui.Table
                    head={['Jam', ...HARI_KERJA]}
                    rows={jam.map(j => [<b>{j}</b>, ...HARI_KERJA.map(h => busy[h]?.[j] || <span className="muted">—</span>)])}
                  />
                ) : (
                  <Empty ui={ui} icon="clock" title="Tidak ada jadwal mengajar">
                    Data jadwal mengajar belum tersedia untuk dosen ini.
                  </Empty>
                )}
              </ui.Card>
            )}

            {mine && (
              <ui.Card title={<><ui.Icon name="book" /> Profil Bidang Keahlian Anda</>}>
                <div className="v6-profile">
                  <div>
                    <small>Bidang Keahlian (KBK)</small>
                    <b>{KBK_LABEL[mine.KBK] || mine.KBK}</b>
                  </div>
                  <div>
                    <small>Riwayat Tugas Akhir</small>
                    <b>{mine.TA} judul tercatat</b>
                  </div>
                  <div>
                    <small>Mata Kuliah Diampu</small>
                    <b>{mine.MK} mata kuliah</b>
                  </div>
                  <div>
                    <small>Kata Kunci Riset Utama</small>
                    <b>{mine.Kata}</b>
                  </div>
                </div>
              </ui.Card>
            )}
          </>
        );
      }}
    </Loader>
  );
}

/* ----------------------------------------------------- 7. evaluasi model */
function DynamicTable({rows, ui}) {
  if (!rows || !rows.length) return <p className="muted">Tidak ada data.</p>;
  const keys = Object.keys(rows[0]);
  return (
    <ui.Table
      head={keys.map(k => k.replaceAll('_', ' '))}
      rows={rows.map(r =>
        keys.map(k => {
          const v = r[k];
          if (v === '' || v == null) return '—';
          if (/^-?\d+\.\d{5,}$/.test(String(v))) return num(v, 4);
          return v;
        })
      )}
    />
  );
}

function Evaluasi({ui}) {
  const state = useSection('evaluasi');
  return (
    <Loader state={state}>
      {data => {
        const {lite, original: o, scenarios = [], ablation = [], simulation = [], validation = [], latency = {}} = data.evaluation;
        const compare = [
          ...lite.map(r => ['Ringan (TF-IDF + BM25 + RRF)', r.skenario, r]),
          ...scenarios.slice(0, 2).map((r, i) => ['MiniLM + leksikal (Model awal)', lite[i]?.skenario || r.skenario, r]),
        ];

        return (
          <>
            <ui.Card
              cls="v7-overview v71-overview"
              title={<><ui.Icon name="bars" /> Ringkasan Performa Evaluasi Temporal (Uji 2022)</>}
            >
              <div className="v71-overview-grid">
                <div className="v71-rate">
                  <div className="v71-ring" style={{'--rate': Math.max(0, Math.min(100, Number(o.Top3_pct) || 0)) + '%'}}>
                    <div>
                      <strong>{pctFmt(o.Top3_pct, 1)}</strong>
                    </div>
                  </div>
                  <div className="v71-rate-label">
                    Akurasi Top-3 (tanpa KBK)
                    <ui.Info label="Arti akurasi Top-3">
                      Proporsi judul TA 2022 di mana Pembimbing 1 aktual muncul dalam 3 peringkat teratas tanpa filter kuota.
                    </ui.Info>
                  </div>
                </div>

                <div className="v71-metric v71-metric-blue">
                  <div className="v71-metric-top">
                    <span className="v71-metric-icon">
                      <ui.Icon name="file" />
                    </span>
                  </div>
                  <strong>
                    {o.hit3}
                    <span className="v71-denominator"> / {o.N}</span>
                  </strong>
                  <b>Hit Top-3 tepat sasaran</b>
                  <small>
                    CI 95%: {pctFmt(o.lo3, 2)} – {pctFmt(o.hi3, 2)}
                  </small>
                </div>

                <div className="v71-metric v71-metric-green">
                  <div className="v71-metric-top">
                    <span className="v71-metric-icon">
                      <ui.Icon name="clock" />
                    </span>
                  </div>
                  <strong>{num(latency.mean_ms, 1)} ms</strong>
                  <b>Rerata latensi inferensi</b>
                  <small>P95: {num(latency.p95_ms, 1)} ms (cache hangat)</small>
                </div>

                <div className="v71-metric v71-metric-red">
                  <div className="v71-metric-top">
                    <span className="v71-metric-icon">
                      <ui.Icon name="info" />
                    </span>
                  </div>
                  <strong>p = {num(o.p3, 4)}</strong>
                  <b>Uji McNemar vs P1 tersering</b>
                  <small>
                    Tersering {pctFmt(o.freq3_pct, 1)} · Acak {pctFmt(o.acak3_pct, 1)}
                  </small>
                </div>
              </div>
              <div className="v71-overview-footer">
                <span>
                  <ui.Icon name="info" /> Uji temporal memakai riwayat hingga 2021 untuk memprediksi 89 judul TA angkatan 2022.
                </span>
              </div>
            </ui.Card>

            <ui.Card
              title={<><ui.Icon name="target" /> Perbandingan Peringkat Pembimbing 1</>}
              sub="Top-3 menghitung seberapa sering P1 aktual muncul di tiga peringkat pertama tanpa filter kuota."
            >
              <ui.Table
                head={['Model', 'KBK', 'Top-1', 'Top-3', 'Top-5', 'MRR']}
                rows={compare.map(([model, kbk, r]) => [
                  <b>{model}</b>,
                  kbk,
                  r.hit1 + '/' + r.N + ' (' + pctFmt((r.hit1 * 100) / r.N, 2) + ')',
                  r.hit3 + '/' + r.N + ' (' + pctFmt((r.hit3 * 100) / r.N, 2) + ')',
                  r.hit5 + '/' + r.N + ' (' + pctFmt((r.hit5 * 100) / r.N, 2) + ')',
                  num(r.MRR, 4),
                ])}
              />
              <p className="subtle">
                Aplikasi memakai model ringan (TF-IDF + BM25 + RRF), ditambah prioritas Homebase TI dan kuota khusus dosen MIPA (maks. 4) pada tahap operasional.
              </p>
            </ui.Card>

            <ui.Card
              title={<><ui.Icon name="clock" /> Benchmark Metode Penjadwalan Multi-Hari</>}
              sub="Perbandingan metode penjadwalan lintas empat ruangan."
            >
              <ui.Table
                head={['Metode', 'Status', 'Detik', 'Gap (%)', 'Terjadwal', 'Hari', 'Irisan Slot', 'Maks / Hari', 'Kelayakan']}
                rows={data.benchmark.map(b => [
                  <b>{b.Metode}</b>,
                  STATUS_METODE[b.Status] || b.Status,
                  b.Detik,
                  b.Gap_Pct,
                  b.Terjadwal,
                  b.Hari,
                  b.Bentrok_Slot,
                  b.Maks_Per_Hari,
                  b.Valid === 'True' ? <Pill kind="success">Valid</Pill> : <Pill kind="danger">Tidak valid</Pill>,
                ])}
              />
            </ui.Card>

            {[
              ['Skenario P1 · model awal', scenarios],
              ['Ablasi metode · model awal', ablation],
              ['Simulasi kuota · model awal', simulation],
              ['Validasi 2021 · model awal', validation],
            ].map(([title, rows]) => (
              <details className="card v6-card t1-accordion" key={title}>
                <summary>
                  <span>{title}</span>
                  <svg className="t1-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </summary>
                <div className="t1-accordion-body">
                  <DynamicTable rows={rows} ui={ui} />
                </div>
              </details>
            ))}

            <NotesCard items={data.catatan} ui={ui} />
          </>
        );
      }}
    </Loader>
  );
}

/* ------------------------------------------------------------------- router */
export function Topic1Pages({app, d, ui}) {
  const rawRole = d.u.role;
  const role = rawRole === 'kajur' ? 'admin' : rawRole;
  const p = d.page;
  const sub = SUB_BY_ROLE[p] ? SUB_BY_ROLE[p](role) : '';
  const tabGroups =
    role === 'admin' && ['ta-beranda', 'ta-monitoring'].includes(p)
      ? [['ta-beranda', 'Ringkasan Tugas Akhir'], ['ta-monitoring', 'Monitoring Prodi (90/180 Hari)']]
      : role === 'admin' && ['ta-jadwal', 'ta-beban'].includes(p)
        ? [['ta-jadwal', 'Jadwal Ujian Jumat'], ['ta-beban', 'Kuota & Beban Dosen']]
        : role === 'dosen' && ['ta-jadwal', 'ta-beban'].includes(p)
          ? [['ta-jadwal', 'Jadwal Ujian Saya'], ['ta-beban', 'Profil & Beban Bimbingan Saya']]
          : role === 'mahasiswa' && ['ta-status', 'ta-jadwal'].includes(p)
            ? [['ta-status', 'Status Tugas Akhir'], ['ta-jadwal', 'Jadwal Ujian Jumat']]
            : null;
  const body =
    p === 'ta-beranda' ? (
      <BerandaTA ui={ui} />
    ) : p === 'ta-status' ? (
      <StatusSaya ui={ui} />
    ) : p === 'ta-pengajuan' ? (
      <PengajuanJudul app={app} d={d} ui={ui} />
    ) : p === 'ta-tugas-akhir' ? (
      <TugasAkhirDosen d={d} ui={ui} />
    ) : p === 'ta-rekomendasi' ? (
      <Rekomendasi d={d} ui={ui} role={role} />
    ) : p === 'ta-monitoring' ? (
      <Monitoring d={d} ui={ui} role={role} />
    ) : p === 'ta-jadwal' ? (
      <Jadwal app={app} d={d} ui={ui} role={role} />
    ) : p === 'ta-beban' ? (
      <Beban ui={ui} role={role} />
    ) : null;
  return (
    <>
      <ui.Banner title={d.title} sub={sub} role={EYEBROW[rawRole] || 'TUGAS AKHIR'} hero={p === 'ta-beranda'} />
      {tabGroups && (
        <div className="v6-tabs v8-subtabs">
          {tabGroups.map(([k, lbl]) => (
            <a key={k} className={'btn ' + (p === k ? 'primary' : 'soft')} href={'/' + k}>
              {lbl}
            </a>
          ))}
        </div>
      )}
      {body}
    </>
  );
}
