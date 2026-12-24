import React from 'react';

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

export const GROUP_LABEL = {
  mahasiswa: 'Tugas Akhir',
  dosen: 'Monitoring Tugas Akhir',
  admin: 'Tugas Akhir',
};

export const EYEBROW = {
  mahasiswa: 'PORTAL MAHASISWA · TUGAS AKHIR',
  dosen: 'PORTAL DOSEN PA · TUGAS AKHIR',
  admin: 'PORTAL ADMIN · TUGAS AKHIR',
  kajur: 'PORTAL KETUA JURUSAN · TUGAS AKHIR',
};

export const SUB_BY_ROLE = {
  'ta-status': () => 'Pantau tahap pengerjaan, batas waktu 90/180 hari, serta pembimbing dan penguji tugas akhir Anda.',
  'ta-pengajuan': () =>
    'Ajukan rencana judul dan abstrak tugas akhir Anda. Admin Prodi / Kajur akan menyeleksi judul serta menetapkan Pembimbing 1, Pembimbing 2, dan Tim Penguji secara bertahap.',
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

export const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const HARI_KERJA = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
export const ROLES_LABEL = {P1: 'Pembimbing 1', P2: 'Pembimbing 2', Penguji: 'Penguji'};
export const KBK_LABEL = {
  KCV: 'KCV · Komputasi & Visi Komputer',
  KBJ: 'KBJ · Komputasi Berbasis Jaringan',
  RPL: 'RPL · Rekayasa Perangkat Lunak',
};
export const STATUS_METODE = {
  Heuristik: 'Penyusunan Cepat',
  FAIL_2: 'Slot Terlalu Ketat (1/sesi)',
  OPTIMAL: 'Optimal Menyeluruh',
  FEASIBLE_TL: 'Jadwal Terpenuhi (Siap Pakai)',
};
export const PAGE = 15;

export const num = (v, n = 0) =>
  v == null || v === '' || Number.isNaN(Number(v))
    ? '—'
    : Number(v).toLocaleString('id-ID', {minimumFractionDigits: n, maximumFractionDigits: n});

export const pctFmt = (val, d = 1) =>
  val == null || Number.isNaN(Number(val))
    ? '—'
    : Number(val).toLocaleString('id-ID', {minimumFractionDigits: d, maximumFractionDigits: d}) + '%';

export const dash = v => (v == null || v === '' ? '—' : v);

export const unique = (rows, k) => [...new Set(rows.map(r => r[k]).filter(Boolean))].sort();

export const dateId = s => {
  if (!s) return '—';
  const d = new Date(s + 'T00:00:00');
  return Number.isNaN(d.getTime())
    ? s
    : d.toLocaleDateString('id-ID', {day: 'numeric', month: 'short', year: 'numeric'});
};

export const dateTimeId = iso => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso.slice(0, 16).replace('T', ' ')
    : d.toLocaleString('id-ID', {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'});
};

export const initials = name =>
  String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();

export const adaIrisan = s => !!s.Konflik && s.Konflik !== 'Aman';

export const kategoriKind = (k, lewat) =>
  lewat || String(k || '').startsWith('Periksa')
    ? 'danger'
    : ['Lulus', 'Dalam batas'].includes(k)
      ? 'success'
      : 'pending';

export const stepIndex = t => (t === 'Belum Proposal' ? 0 : t === 'Proposal' ? 1 : t === 'Wisuda' ? 3 : t ? 2 : 0);

export function downloadCsv(rows, name, columns) {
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

/* ---------------------------------------------------------- shared helpers */
export function useSection(section) {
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

export function AnimNum({value}) {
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

export function Loader({state, children}) {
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

export function Pill({kind = 'pending', children}) {
  return <span className={'pill ' + kind}>{children}</span>;
}

export function KbkBadge({value}) {
  return <span className={'t1-kbk t1-kbk-' + (value || 'other')}>{value || '—'}</span>;
}

export function Person({name, sub, nim}) {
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

export function Empty({icon = 'info', title, children, ui}) {
  return (
    <div className="empty-state">
      <ui.Icon name={icon} />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

export function NoteStrip({ui, children}) {
  return (
    <div className="t1-note-strip">
      <ui.Icon name="info" />
      <span>{children}</span>
    </div>
  );
}

export function TimDosenGrid({p1, p2, pengujiList = []}) {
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

export function RiwayatPerubahan({items = []}) {
  if (!items.length) return null;
  return (
    <div className="t1-history">
      <div className="t1-history-title">Riwayat status &amp; penetapan dosen</div>
      {items.map(h => {
        const isReject = h.aksi === 'Ditolak';
        const isRestore = h.aksi === 'Dipulihkan';
        const isEdit = h.aksi === 'Diubah';
        const isSubmit = h.aksi === 'Diajukan';
        const p1Changed = isEdit && h.p1_lama && h.p1_lama !== h.p1_baru;
        const p2Changed = isEdit && h.p2_lama && h.p2_lama !== h.p2_baru;
        const uChanged = isEdit && h.penguji_lama && h.penguji_lama !== h.penguji_baru;
        const pillKind = isReject ? 'danger' : h.aksi === 'Otomatis' || isSubmit || isEdit ? 'pending' : 'success';
        const pillLabel = isReject
          ? 'Ditolak Admin'
          : isRestore
            ? 'Diterima Kembali & Ditetapkan'
            : isSubmit
              ? 'Diajukan Mahasiswa'
              : h.aksi === 'Otomatis'
                ? 'Menunggu Seleksi Prodi'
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
              ) : isSubmit ? (
                <div>{h.catatan || 'Judul diajukan dan menunggu seleksi Prodi / Kajur.'}</div>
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

export function NotesCard({items, ui}) {
  return <div className="portal-info-fold"><details><summary aria-label="Catatan dan batasan sistem" title="Catatan dan batasan sistem"><ui.Icon name="info"/></summary><div className="portal-info-content"><b>Catatan &amp; Batasan Sistem</b><ul className="t1-notes">{items.map(t=><li key={t}>{t}</li>)}</ul></div></details></div>;
}

export function SlotsCard({profiles, ui}) {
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

export function OverTag({used, cap}) {
  const over = Math.max(0, Number(used || 0) - Number(cap || 0));
  if (!over) return null;
  return <span className="t1-over-pill">OVER +{over}</span>;
}

export function Meter({used, cap}) {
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

export function Pagination({page, pages, onChange}) {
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
