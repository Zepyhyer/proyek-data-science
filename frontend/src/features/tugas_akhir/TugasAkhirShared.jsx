import React from 'react';
import { createPortal } from 'react-dom';
import { Loader3D, PageJump } from '../../components/CommonUI.jsx';
import { StyledSelect, usePopoverMenu } from '../../components/StyledSelect.jsx';

export { Loader3D, StyledSelect };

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
    'Ajukan rencana judul, abstrak singkat, serta lampiran Dokumen Pengajuan Judul Tugas Akhir, Dokumen Matriks Tugas Akhir, dan Dokumen Kemiripan Judul (Plagiarisme) (PDF/DOCX, opsional). Kelola juga progres tahap dari Pengajuan Judul, Pengajuan Proposal, Sidang Komisi, hingga Ujian Skripsi.',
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
      ? 'Pantau perkembangan tugas akhir mahasiswa bimbingan dan ujian Anda — batas waktu maksimal 90 hari sebelum proposal dan 180 hari dari proposal ke skripsi.'
      : 'Pantau perkembangan tugas akhir mahasiswa beserta batas waktu pengerjaannya — maksimal 90 hari sebelum proposal dan 180 hari dari proposal ke skripsi.',
  'ta-jadwal': role =>
    role === 'mahasiswa'
      ? 'Lihat jadwal ujian proposal, hasil, atau sidang tugas akhir Anda yang ditetapkan oleh Admin Prodi (khusus hari Jumat).'
      : role === 'dosen'
        ? 'Menampilkan khusus jadwal ujian hari Jumat di mana Anda bertugas sebagai Pembimbing atau Penguji (maks. 2 mahasiswa di jam yang sama).'
        : 'Tentukan jadwal ujian resmi khusus hari Jumat pada 3 sesi (Pagi 08:00–10:00 · Siang 13:00–15:00 · Sore 15:30–17:30). Setiap dosen maksimal 2 mahasiswa di jam yang sama.',
  'ta-beban': role =>
    role === 'dosen'
      ? 'Lihat profil keahlian, bobot & kuota bimbingan pribadi Anda per semester (Pembimbing 1 = 8, Pembimbing 2 = 8, Ketua Penguji = 8, Anggota Penguji 1 + 2 = 8 · lebih dari batas ditandai OVER), serta jadwal mengajar Anda.'
      : 'Beban aktif otomatis berkurang saat mahasiswa lulus dan bertambah saat ada pengajuan baru. Kuota seragam seluruh dosen (TI & Nonbase): Pembimbing 1 = 8, Pembimbing 2 = 8, Ketua Penguji = 8, dan Anggota Penguji (gabungan Anggota 1 + 2) = 8 / semester (lebih dari batas ditandai OVER).',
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

const NON_KETUA_PENGUJI_TOKENS = ['muhammad irwan syahib', 'ryan rinaldi hadistio'];

export function isRestrictedKetuaPenguji(nameOrKey) {
  const s = String(nameOrKey || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return false;
  return NON_KETUA_PENGUJI_TOKENS.some(tok => s.includes(tok));
}

export function matchPhoneQuery(hpValue, query) {
  const cleanedQ = String(query ?? '')
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[–—−]/g, '-')
    .replace(/^(?:no\.?\s*hp|hp|wa|whatsapp|telp|telepon|phone)\s*[:\-]?\s*/i, '')
    .trim();
  if (!cleanedQ || !/^[\d+\-\s().]+$/.test(cleanedQ)) return false;
  const hpDigits = String(hpValue ?? '')
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '')
    .replace(/\D/g, '');
  const qDigits = cleanedQ.replace(/\D/g, '');
  if (hpDigits.length < 3 || qDigits.length < 2) return false;
  const toLocal = d => (d.startsWith('62') ? '0' + d.slice(2) : d.startsWith('8') ? '0' + d : d);
  const toIntl = d => (d.startsWith('0') ? '62' + d.slice(1) : d.startsWith('8') ? '62' + d : d);
  const toCore = d => (d.startsWith('628') ? d.slice(2) : d.startsWith('08') ? d.slice(1) : d);
  const hpLocal = toLocal(hpDigits);
  const qLocal = toLocal(qDigits);
  const hpIntl = toIntl(hpDigits);
  const qIntl = toIntl(qDigits);
  if (
    hpDigits.includes(qDigits) ||
    hpLocal.includes(qLocal) ||
    hpIntl.includes(qIntl) ||
    hpLocal.includes(qDigits) ||
    hpIntl.includes(qDigits)
  ) {
    return true;
  }
  if (/^(?:\+?62|0|8)/.test(cleanedQ)) {
    const qCore = toCore(qDigits);
    const hpCore = toCore(hpDigits);
    if (qCore.length >= 2 && hpCore.includes(qCore)) return true;
  }
  return false;
}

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

export const initials = name => {
  const cleaned = String(name || '?')
    .split(',')[0]
    .replace(/\b(?:Prof|Dr|Drs|Dra|Ir|H|Hj)\.\s*/gi, '')
    .trim();
  const words = (cleaned || String(name || '?')).split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();
};

export const adaIrisan = s => !!s.Konflik && s.Konflik !== 'Aman';

export const kategoriKind = (k, lewat, tahap = '', tone = '') => {
  const isOver = Boolean(lewat || k === 'Melewati Batas' || String(k || '').startsWith('Periksa'));
  if (isOver) {
    return tone === 'warning' || tahap === 'Belum Proposal' ? 'orange' : 'danger';
  }
  return ['Lulus', 'Dalam batas'].includes(k) ? 'success' : 'pending';
};

export const stepIndex = t =>
  t === 'Belum Proposal'
    ? 0
    : t === 'Proposal'
      ? 1
      : t === 'Sidang Komisi'
        ? 2
        : t === 'Wisuda' || t === 'Wisuda / Lulus'
          ? 4
          : t
            ? 3
            : 0;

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
    return <Loader3D />;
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
              <span className={'t1-penguji-chip' + (idx === 0 ? ' is-ketua' : '')} key={nama + idx}>
                <b>{idx === 0 ? 'Ketua Penguji:' : 'Anggota ' + idx + ':'}</b> {nama}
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

export function RiwayatPerubahan({items = [], collapsible = false}) {
  const [open, setOpen] = React.useState(false);
  if (!items.length) return null;
  const list = items.map(h => {
    const isReject = h.aksi === 'Ditolak';
    const isRevise = h.aksi === 'Direvisi';
    const isRestore = h.aksi === 'Dipulihkan';
    const isEdit = h.aksi === 'Diubah';
    const isSubmit = h.aksi === 'Diajukan';
    const isStage = h.aksi === 'Tahap';
    const actorLabel = h.oleh || 'Prodi';
    const p1Changed = (isEdit || isRevise) && h.p1_lama && h.p1_lama !== h.p1_baru;
    const p2Changed = (isEdit || isRevise) && h.p2_lama && h.p2_lama !== h.p2_baru;
    const uChanged = isEdit && h.penguji_lama && h.penguji_lama !== h.penguji_baru;
    const pillKind = isReject
      ? 'danger'
      : isStage
        ? 'success'
        : h.aksi === 'Otomatis' || isSubmit || isEdit || isRevise
          ? 'pending'
          : 'success';
    const dotTone = isReject
      ? 't1-hist-danger'
      : isStage || isRestore || h.aksi === 'Ditetapkan' || h.aksi === 'ACC Ujian'
        ? 't1-hist-success'
        : isEdit || isSubmit
          ? 't1-hist-warn'
          : 't1-hist-info';
    const pillLabel = isReject
      ? 'Ditolak ' + actorLabel
      : isRevise
        ? 'Direvisi Mahasiswa'
        : isRestore
          ? 'Diterima Kembali & Ditetapkan'
          : isStage
            ? 'Perpindahan Tahap'
            : isSubmit
              ? 'Diajukan Mahasiswa'
              : h.aksi === 'Otomatis'
                ? 'Rekomendasi Otomatis'
                : isEdit
                  ? 'Diubah ' + actorLabel
                  : 'Disahkan ' + actorLabel;
    return (
      <article className={'v6-note t1-history-item ' + dotTone} key={h.id}>
        <div className="t1-sub-head">
          <Pill kind={pillKind}>{pillLabel}</Pill>
          <small className="t1-inline-small">
            {dateTimeId(h.created_at)} · oleh {actorLabel}
          </small>
        </div>
        <div className="t1-history-body">
          {isReject ? (
            <div>
              <b>Catatan:</b> {h.catatan || 'Pengajuan ditolak.'}
            </div>
          ) : isSubmit || isStage || (isRevise && !h.p1_baru && !h.p2_baru) ? (
            <div>{h.catatan || 'Tahap pengajuan diperbarui.'}</div>
          ) : (
            <>
              {isRevise && h.catatan && <div>{h.catatan}</div>}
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
              {!isRevise && h.catatan && <small>Catatan: {h.catatan}</small>}
            </>
          )}
        </div>
      </article>
    );
  });

  if (collapsible) {
    return (
      <div className={'t1-history-fold' + (open ? ' open' : '')}>
        <button
          type="button"
          className="t1-history-fold-btn"
          aria-expanded={open}
          onClick={() => setOpen(o => !o)}
        >
          <span className="t1-history-fold-label">
            <span>Riwayat aktivitas</span>
            <span className="t1-history-count">{items.length}</span>
          </span>
          <svg className="t1-col-caret" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
        <div className="t1-history-fold-grid" aria-hidden={!open}>
          <div className="t1-history-fold-inner">
            <div className="t1-history-fold-body">{list}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="t1-history">
      <div className="t1-history-title">Riwayat status &amp; penetapan dosen</div>
      {list}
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

export function AnggotaMeter({own, total, cap = 8}) {
  const pct = cap ? Math.min(100, Math.round((total / cap) * 100)) : 0;
  const over = Math.max(0, Number(total || 0) - Number(cap || 0));
  const full = total >= cap && over === 0;
  return (
    <div
      className="t1-meter"
      title={
        'Beban slot ini: ' +
        own +
        ' · Gabungan Anggota 1 + Anggota 2: ' +
        total +
        ' / ' +
        cap +
        (over > 0 ? ' (OVER +' + over + ')' : full ? ' (MAX)' : '')
      }
    >
      <span className="t1-meter-head">
        <span>
          <b className={over > 0 ? 'red-text' : ''}>{own}</b>
          <small className="muted" style={{display: 'inline', marginLeft: 4}}>
            ({total}/{cap})
          </small>
        </span>
        {over > 0 ? (
          <span className="t1-over-pill">OVER +{over}</span>
        ) : full ? (
          <span className="t1-max-pill">MAX</span>
        ) : null}
      </span>
      <div className="t1-track">
        <i style={{width: pct + '%'}} className={pct >= 100 ? 'full' : pct >= 75 ? 'high' : ''} />
      </div>
    </div>
  );
}

export const TAHAP_PENGAJUAN_STEPS = [
  'Pengajuan Judul',
  'Pengajuan Proposal',
  'Sidang Komisi',
  'Ujian Skripsi',
  'Yudisium / Wisuda',
];

export function TahapPengajuanStrip({stage = 'Pengajuan Judul', completed = false}) {
  const allDone = completed || stage === 'Wisuda / Lulus' || stage === 'Wisuda';
  const normalizedIdx =
    stage === 'Yudisium / Kelulusan'
      ? 4
      : Math.max(0, TAHAP_PENGAJUAN_STEPS.indexOf(stage));
  return (
    <div className={'t1-stage-bar' + (allDone ? ' is-all-done' : '')} aria-label="Tahap pengajuan TA">
      {TAHAP_PENGAJUAN_STEPS.map((step, i) => {
        const done = allDone || i < normalizedIdx;
        const now = !allDone && i === normalizedIdx;
        return (
          <React.Fragment key={step}>
            <span className={'t1-stage-step' + (done ? ' done' : now ? ' now' : '')}>
              <span className="t1-stage-num">{done ? '✓' : i + 1}</span>
              <span>{step}</span>
            </span>
            {i < TAHAP_PENGAJUAN_STEPS.length - 1 && (
              <span className={'t1-stage-arrow' + (done ? ' done' : '')} aria-hidden="true">→</span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function SuratBadges({item, ui}) {
  if (!item?.surat_pa_url && !item?.surat_kbk_url && !item?.surat_plagiarisme_url) return null;
  return (
    <div className="t1-doc-links">
      {item.surat_pa_url && (
        <a className="btn soft small" href={item.surat_pa_url} target="_blank" rel="noopener noreferrer">
          <ui.Icon name="file" /> Dokumen Pengajuan Judul Tugas Akhir
        </a>
      )}
      {item.surat_kbk_url && (
        <a className="btn soft small" href={item.surat_kbk_url} target="_blank" rel="noopener noreferrer">
          <ui.Icon name="file" /> Dokumen Matriks Tugas Akhir
        </a>
      )}
      {item.surat_plagiarisme_url && (
        <a className="btn soft small" href={item.surat_plagiarisme_url} target="_blank" rel="noopener noreferrer">
          <ui.Icon name="file" /> Dokumen Kemiripan Judul (Plagiarisme)
        </a>
      )}
    </div>
  );
}

export function FileDropField({id, label, file, inputRef, onFile, ui, required = false}) {
  const [drag, setDrag] = React.useState(false);
  const ext = file ? (file.name.split('.').pop() || '').toUpperCase() : '';
  const sizeLabel = file
    ? file.size >= 1024 * 1024
      ? (file.size / (1024 * 1024)).toFixed(2).replace('.', ',') + ' MB'
      : Math.max(1, Math.round(file.size / 1024)) + ' KB'
    : '';

  const handleDrop = e => {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer?.files?.[0] || null;
    if (f) onFile(f);
  };

  return (
    <div className="t1-field">
      <label htmlFor={id} className="t1-drop-label">
        {label} {required ? <span className="red-text">*</span> : <span className="muted">(opsional)</span>}
      </label>
      <div
        className={'t1-dropzone' + (drag ? ' is-drag' : '') + (file ? ' has-file' : '')}
        onDragOver={e => {
          e.preventDefault();
          if (!drag) setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={handleDrop}
      >
        <input
          id={id}
          name={id}
          ref={inputRef}
          className="t1-drop-input"
          type="file"
          required={required && !file}
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={e => onFile(e.target.files?.[0] || null)}
        />
        <span className="t1-drop-icon" aria-hidden="true">
          <ui.Icon name={file ? 'check' : 'file'} />
        </span>
        {file ? (
          <div className="t1-drop-info">
            <div className="t1-drop-name-row">
              <span className="t1-file-ext">{ext}</span>
              <b title={file.name}>{file.name}</b>
            </div>
            <small>{sizeLabel} · Siap dikirim</small>
          </div>
        ) : (
          <div className="t1-drop-info">
            <b>{drag ? 'Lepaskan file di sini' : 'Pilih atau seret file ke sini'}</b>
            <small>Format PDF atau DOCX · Maks. 5 MB</small>
          </div>
        )}
        {file ? (
          <div className="t1-drop-actions">
            <button
              type="button"
              className="btn soft small"
              onClick={() => inputRef.current?.click()}
            >
              Ganti
            </button>
            <button
              type="button"
              className="t1-drop-clear"
              aria-label={'Hapus ' + label}
              title={'Hapus ' + label}
              onClick={() => {
                if (inputRef.current) inputRef.current.value = '';
                onFile(null);
              }}
            >
              ×
            </button>
          </div>
        ) : (
          <span className="t1-drop-btn" aria-hidden="true">
            Pilih file
          </span>
        )}
      </div>
    </div>
  );
}

export function ColumnFilter({
  label,
  value,
  onChange,
  options,
  allLabel = 'Semua',
  activeText,
  hideValueBadge = false,
  menuTitle,
  searchable = false,
  wide = false,
  searchPlaceholder = 'Cari…',
}) {
  const {open, mounted, pos, btnRef, menuRef, toggleOpen, pick} = usePopoverMenu(onChange);
  const [search, setSearch] = React.useState('');

  React.useEffect(() => {
    if (!open) setSearch('');
  }, [open]);

  const hasValue = !!value;
  const matched = options.find(o => (Array.isArray(o) ? o[0] : o) === value);
  const badge = activeText || (matched ? (Array.isArray(matched) ? matched[1] : matched) : value);
  const q = search.trim().toLowerCase();
  const visibleOptions = q
    ? options.filter(opt => {
        const txt = String(Array.isArray(opt) ? opt[1] : opt).toLowerCase();
        return txt.includes(q);
      })
    : options;

  const menuStyle = {
    left: pos.left + 'px',
    maxHeight: pos.maxHeight + 'px',
    transformOrigin: pos.originX + 'px ' + (pos.flipUp ? 'bottom' : 'top'),
  };
  if (pos.flipUp && pos.bottom != null) {
    menuStyle.bottom = pos.bottom + 'px';
  } else {
    menuStyle.top = (pos.top ?? 0) + 'px';
  }

  const menu = mounted && typeof document !== 'undefined'
    ? createPortal(
        <div
          ref={menuRef}
          className={'t1-col-menu ' + (wide ? 'is-wide ' : '') + (open ? 'is-open' : 'is-closing') + (pos.flipUp ? ' flip-up' : '')}
          style={menuStyle}
          role="listbox"
          aria-label={'Filter ' + label}
        >
          <div className="t1-col-menu-head">{menuTitle || 'Filter ' + label}</div>
          {searchable && (
            <div className="t1-select-search">
              <input
                type="search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                autoFocus
              />
            </div>
          )}
          <div className="t1-select-list">
            {!q && (
              <>
                <button
                  type="button"
                  role="option"
                  aria-selected={!hasValue}
                  className={'t1-col-opt' + (!hasValue ? ' active' : '')}
                  onClick={() => pick('')}
                >
                  <span>{allLabel}</span>
                  {!hasValue && <span className="t1-col-check" aria-hidden="true">✓</span>}
                </button>
                <div className="t1-col-sep" />
              </>
            )}
            {visibleOptions.length ? (
              visibleOptions.map(opt => {
                const val = Array.isArray(opt) ? opt[0] : opt;
                const txt = Array.isArray(opt) ? opt[1] : opt;
                const count = Array.isArray(opt) ? opt[2] : undefined;
                const active = value === val;
                return (
                  <button
                    key={val}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={'t1-col-opt' + (active ? ' active' : '')}
                    onClick={() => pick(val)}
                  >
                    <span>{txt}</span>
                    <span className="t1-col-opt-meta">
                      {count !== undefined && <span className="t1-col-opt-cnt">{count}</span>}
                      {active && <span className="t1-col-check" aria-hidden="true">✓</span>}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="t1-select-empty">Tidak ada data cocok.</div>
            )}
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <span className="t1-th-filter">
      <span>{label}</span>
      <button
        ref={btnRef}
        type="button"
        className={'t1-col-btn' + (hasValue ? ' active' : '') + (open ? ' open' : '')}
        aria-label={'Filter ' + label}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={hasValue ? label + ': ' + badge : 'Filter ' + label}
        onClick={() => toggleOpen(wide ? 320 : 224)}
      >
        <svg className="t1-col-funnel" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>
        {hasValue && !hideValueBadge && <span className="t1-col-val">{badge}</span>}
        <svg className="t1-col-caret" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {menu}
    </span>
  );
}

export function ColumnSort({label, sortKey, sortBy, sortDir, onSort}) {
  const isAsc = sortBy === sortKey && sortDir === 'asc';
  const isDesc = sortBy === sortKey && sortDir === 'desc';
  const active = isAsc || isDesc;

  const toggle = () => {
    if (!active) onSort(sortKey, 'asc');
    else if (isAsc) onSort(sortKey, 'desc');
    else onSort('', '');
  };

  const tip = isAsc
    ? label + ': Kecil ke Besar (klik untuk Besar ke Kecil)'
    : isDesc
      ? label + ': Besar ke Kecil (klik untuk reset urutan)'
      : 'Urutkan ' + label + ' (Kecil ke Besar)';

  return (
    <button
      type="button"
      className={'t1-th-sort' + (active ? ' active' : '') + (isAsc ? ' is-asc' : isDesc ? ' is-desc' : '')}
      aria-label={tip}
      aria-pressed={active}
      title={tip}
      onClick={toggle}
    >
      <span>{label}</span>
      <span className={'t1-col-btn t1-sort-toggle' + (active ? ' active' : '') + (isAsc ? ' is-asc' : isDesc ? ' is-desc' : '')} aria-hidden="true">
        <span className="t1-sort-icon-stage">
          <svg className="t1-sort-neutral" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m7 15 5 5 5-5" />
            <path d="m7 9 5-5 5 5" />
          </svg>
          <svg className="t1-sort-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </span>
      </span>
    </button>
  );
}

export function ColumnSortMultiFilter({
  label,
  sortKey,
  sortBy,
  sortDir,
  onSort,
  selected = [],
  onChange,
  options = [],
  allLabel = 'Semua',
  menuTitle,
}) {
  const {open, mounted, pos, btnRef, menuRef, toggleOpen, closeMenu} = usePopoverMenu(() => {});
  const isAsc = sortBy === sortKey && sortDir === 'asc';
  const isDesc = sortBy === sortKey && sortDir === 'desc';
  const selSet = new Set(selected);
  const hasValue = selSet.size > 0;

  const badge =
    selSet.size === 1
      ? selected[0]
      : selSet.size === 2
        ? selected.join(', ')
        : selSet.size > 2
          ? selSet.size + ' dipilih'
          : '';

  const toggleVal = val => {
    const next = new Set(selSet);
    if (next.has(val)) next.delete(val);
    else next.add(val);
    const ordered = options
      .map(o => (Array.isArray(o) ? o[0] : o))
      .filter(v => next.has(v));
    onChange(ordered);
  };

  const menuStyle = {
    left: pos.left + 'px',
    maxHeight: pos.maxHeight + 'px',
    transformOrigin: pos.originX + 'px ' + (pos.flipUp ? 'bottom' : 'top'),
  };
  if (pos.flipUp && pos.bottom != null) {
    menuStyle.bottom = pos.bottom + 'px';
  } else {
    menuStyle.top = (pos.top ?? 0) + 'px';
  }

  const menu =
    mounted && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            className={'t1-col-menu ' + (open ? 'is-open' : 'is-closing') + (pos.flipUp ? ' flip-up' : '')}
            style={menuStyle}
            role="dialog"
            aria-label={'Urutkan dan filter ' + label}
          >
            <div className="t1-col-menu-head">{menuTitle || 'Urutkan & Filter ' + label}</div>
            <div className="t1-multi-sort-row">
              <button
                type="button"
                className={'t1-multi-sort-btn' + (isAsc ? ' active' : '')}
                onClick={() => onSort(isAsc ? '' : sortKey, isAsc ? '' : 'asc')}
              >
                ↑ Ascending
              </button>
              <button
                type="button"
                className={'t1-multi-sort-btn' + (isDesc ? ' active' : '')}
                onClick={() => onSort(isDesc ? '' : sortKey, isDesc ? '' : 'desc')}
              >
                ↓ Descending
              </button>
            </div>
            <div className="t1-col-sep" />
            <div className="t1-select-list">
              <button
                type="button"
                role="option"
                aria-selected={!hasValue}
                className={'t1-col-opt' + (!hasValue ? ' active' : '')}
                onClick={() => onChange([])}
              >
                <span>{allLabel}</span>
                {!hasValue && <span className="t1-col-check" aria-hidden="true">✓</span>}
              </button>
              <div className="t1-col-sep" />
              {options.map(opt => {
                const val = Array.isArray(opt) ? opt[0] : opt;
                const txt = Array.isArray(opt) ? opt[1] : opt;
                const count = Array.isArray(opt) ? opt[2] : undefined;
                const checked = selSet.has(val);
                return (
                  <button
                    key={val}
                    type="button"
                    role="option"
                    aria-selected={checked}
                    className={'t1-col-opt' + (checked ? ' active' : '')}
                    onClick={() => toggleVal(val)}
                  >
                    <span className="t1-multi-opt-label">
                      <span className={'t1-multi-box' + (checked ? ' is-checked' : '')} aria-hidden="true">
                        {checked ? '✓' : ''}
                      </span>
                      <span>{txt}</span>
                    </span>
                    {count !== undefined && <span className="t1-col-opt-cnt">{count}</span>}
                  </button>
                );
              })}
            </div>
            <div className="t1-multi-foot">
              <button type="button" className="t1-multi-link" disabled={!hasValue} onClick={() => onChange([])}>
                Reset pilihan
              </button>
              <button type="button" className="t1-multi-done" onClick={() => closeMenu(true)}>
                Selesai
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <span className="t1-th-combo">
      <ColumnSort label={label} sortKey={sortKey} sortBy={sortBy} sortDir={sortDir} onSort={onSort} />
      <button
        ref={btnRef}
        type="button"
        className={'t1-col-btn' + (hasValue ? ' active' : '') + (open ? ' open' : '')}
        aria-label={'Filter ' + label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={hasValue ? label + ': ' + selected.join(', ') : 'Pilih ' + label + ' (bisa lebih dari satu)'}
        onClick={() => toggleOpen(252)}
      >
        <svg className="t1-col-funnel" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>
        {hasValue && <span className="t1-col-val">{badge}</span>}
        <svg className="t1-col-caret" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {menu}
    </span>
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
      <div className="v71-page-controls">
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
        <PageJump page={page} pages={pages} onJump={onChange} />
      </div>
    </nav>
  );
}

const STAGE_DOC_CONFIG = {
  proposal: {
    docsKey: 'berkas_proposal',
    totalKey: 'berkas_proposal_total',
    countKey: 'berkas_proposal_count',
    requiredKey: 'berkas_proposal_required',
    defaultTotal: 12,
    isVisible: (item, count) => !(item?.tahap_pengajuan === 'Pengajuan Judul' && count === 0),
    title: 'Berkas Pendaftaran Ujian Proposal',
    eyebrow: 'KELENGKAPAN SOP JURUSAN · UJIAN PROPOSAL',
    modalTitleAdvance: 'Kumpulkan Berkas Pendaftaran Ujian Proposal',
    modalTitleUpdate: 'Lengkapi / Perbarui Berkas Ujian Proposal',
    submitAdvance: 'Kirim & Lanjut ke Pengajuan Proposal',
    submitUpdate: n => `Simpan Berkas Proposal (${n})`,
    updateEndpoint: id => '/api/topik1/pengajuan/' + id + '/berkas-proposal',
    allowedExt: ['pdf', 'docx', 'jpg', 'jpeg', 'png', 'webp'],
    accept:
      '.pdf,.docx,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/webp',
    fmtText: 'PDF, DOCX, JPG, PNG, atau WebP',
    maxMb: 5,
    errSave: 'Gagal menyimpan berkas ujian proposal.',
    errReq: (total, ready) =>
      `Lengkapi seluruh ${total} berkas pendaftaran ujian proposal terlebih dahulu (${ready}/${total} terisi).`,
    hintRequired:
      'Seluruh 12 berkas wajib diunggah (PDF, DOCX, JPG, PNG, atau WebP, maks. 5 MB per berkas) sebelum maju ke tahap Pengajuan Proposal.',
    hintOptional:
      'Format diterima: PDF, DOCX, JPG, PNG, atau WebP (maks. 5 MB/berkas). Dalam mode demo saat ini, unggah berkas bersifat opsional sehingga Anda dapat mengunggah sebagian/seluruhnya atau langsung melanjutkan ke Pengajuan Proposal.',
  },
  komisi: {
    docsKey: 'berkas_komisi',
    totalKey: 'berkas_komisi_total',
    countKey: 'berkas_komisi_count',
    requiredKey: 'berkas_komisi_required',
    defaultTotal: 6,
    isVisible: (item, count) => item?.tahap_pengajuan === 'Sidang Komisi' || count > 0,
    title: 'Berkas Pendaftaran Sidang Komisi',
    eyebrow: 'KELENGKAPAN SOP JURUSAN · SIDANG KOMISI',
    modalTitleAdvance: 'Kumpulkan Berkas Pendaftaran Sidang Komisi',
    modalTitleUpdate: 'Lengkapi / Perbarui Berkas Sidang Komisi',
    submitAdvance: 'Kirim & Lanjut ke Sidang Komisi',
    submitUpdate: n => `Simpan Berkas Sidang Komisi (${n})`,
    updateEndpoint: id => '/api/topik1/pengajuan/' + id + '/berkas-komisi',
    allowedExt: ['pdf', 'docx', 'pptx', 'ppt', 'jpg', 'jpeg', 'png', 'webp'],
    accept:
      '.pdf,.docx,.pptx,.ppt,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint,image/jpeg,image/png,image/webp',
    fmtText: 'PDF, DOCX, PPTX, PPT, JPG, PNG, atau WebP',
    maxMb: 10,
    errSave: 'Gagal menyimpan berkas sidang komisi.',
    errReq: (total, ready) =>
      `Lengkapi seluruh ${total} berkas pendaftaran sidang komisi terlebih dahulu (${ready}/${total} terisi).`,
    hintRequired:
      'Seluruh 6 berkas wajib diunggah (PDF, DOCX, PPTX, PPT, JPG, PNG, atau WebP, maks. 10 MB per berkas) sebelum maju ke tahap Sidang Komisi.',
    hintOptional:
      'Format diterima: PDF, DOCX, PPTX, PPT, JPG, PNG, atau WebP (maks. 10 MB/berkas). Dalam mode demo saat ini, unggah berkas bersifat opsional sehingga Anda dapat mengunggah sebagian/seluruhnya atau langsung melanjutkan ke Sidang Komisi.',
  },
  skripsi: {
    docsKey: 'berkas_skripsi',
    totalKey: 'berkas_skripsi_total',
    countKey: 'berkas_skripsi_count',
    requiredKey: 'berkas_skripsi_required',
    defaultTotal: 14,
    isVisible: (item, count) => item?.tahap_pengajuan === 'Ujian Skripsi' || count > 0,
    title: 'Berkas Pendaftaran Ujian Skripsi',
    eyebrow: 'KELENGKAPAN SOP JURUSAN · UJIAN SKRIPSI',
    modalTitleAdvance: 'Kumpulkan Berkas Pendaftaran Ujian Skripsi',
    modalTitleUpdate: 'Lengkapi / Perbarui Berkas Ujian Skripsi',
    submitAdvance: 'Kirim & Lanjut ke Ujian Skripsi',
    submitUpdate: n => `Simpan Berkas Ujian Skripsi (${n})`,
    updateEndpoint: id => '/api/topik1/pengajuan/' + id + '/berkas-skripsi',
    allowedExt: ['pdf', 'docx', 'jpg', 'jpeg', 'png', 'webp'],
    accept:
      '.pdf,.docx,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/webp',
    fmtText: 'PDF, DOCX, JPG, PNG, atau WebP',
    maxMb: 10,
    errSave: 'Gagal menyimpan berkas ujian skripsi.',
    errReq: (total, ready) =>
      `Lengkapi seluruh ${total} berkas pendaftaran ujian skripsi terlebih dahulu (${ready}/${total} terisi).`,
    hintRequired:
      'Seluruh 14 berkas wajib diunggah (PDF, DOCX, JPG, PNG, atau WebP, maks. 10 MB per berkas) sebelum maju ke tahap Ujian Skripsi.',
    hintOptional:
      'Format diterima: PDF, DOCX, JPG, PNG, atau WebP (maks. 10 MB/berkas). Dalam mode demo saat ini, unggah berkas bersifat opsional sehingga Anda dapat mengunggah sebagian/seluruhnya atau langsung melanjutkan ke Ujian Skripsi.',
  },
  yudisium: {
    docsKey: 'berkas_yudisium',
    totalKey: 'berkas_yudisium_total',
    countKey: 'berkas_yudisium_count',
    requiredKey: 'berkas_yudisium_required',
    defaultTotal: 5,
    isVisible: (item, count) =>
      item?.tahap_pengajuan === 'Yudisium / Kelulusan' || Boolean(item?.sudah_lulus) || count > 0,
    title: 'Berkas Yudisium / Kelulusan (Dummy)',
    eyebrow: 'KELENGKAPAN YUDISIUM & KELULUSAN',
    modalTitleAdvance: 'Kumpulkan Berkas Yudisium / Kelulusan',
    modalTitleUpdate: 'Lengkapi / Perbarui Berkas Yudisium',
    submitAdvance: 'Kirim & Masuk Tahap Yudisium',
    submitUpdate: n => `Simpan Berkas Yudisium (${n})`,
    updateEndpoint: id => '/api/topik1/pengajuan/' + id + '/berkas-yudisium',
    allowedExt: ['pdf', 'docx', 'jpg', 'jpeg', 'png', 'webp'],
    accept:
      '.pdf,.docx,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/webp',
    fmtText: 'PDF, DOCX, JPG, PNG, atau WebP',
    maxMb: 10,
    errSave: 'Gagal menyimpan berkas yudisium.',
    errReq: (total, ready) =>
      `Lengkapi seluruh ${total} berkas Yudisium terlebih dahulu (${ready}/${total} terisi).`,
    hintRequired:
      'Seluruh 5 berkas Yudisium wajib diunggah (PDF, DOCX, JPG, PNG, atau WebP, maks. 10 MB per berkas) agar Ketua Jurusan dapat mengesahkan status Lulus / Wisuda.',
    hintOptional:
      'Daftar 5 berkas Yudisium ini bersifat sementara (dummy). Format diterima: PDF, DOCX, JPG, PNG, atau WebP (maks. 10 MB/berkas). Tombol Tandai Lulus pada akun Ketua Jurusan otomatis aktif setelah seluruh 5/5 berkas lengkap.',
  },
};

function StageDocsChecklist({kind = 'proposal', item, ui, onEdit, defaultOpen = false}) {
  const cfg = STAGE_DOC_CONFIG[kind] || STAGE_DOC_CONFIG.proposal;
  const docs = item?.[cfg.docsKey] || [];
  const total = item?.[cfg.totalKey] || docs.length || cfg.defaultTotal;
  const count = item?.[cfg.countKey] || 0;
  const [open, setOpen] = React.useState(defaultOpen);

  if (!docs.length) return null;
  if (!cfg.isVisible(item, count)) return null;

  const complete = count >= total;
  return (
    <div className={'t1-prop-box' + (open ? ' is-open' : '')}>
      <div className="t1-prop-box-bar">
        <button
          type="button"
          className="t1-prop-toggle"
          aria-expanded={open}
          onClick={() => setOpen(v => !v)}
        >
          <span className="t1-prop-toggle-left">
            <ui.Icon name="file" />
            <b>{cfg.title}</b>
            <span className={'t1-prop-count' + (complete ? ' is-complete' : '')}>
              {count} / {total} Ada
            </span>
          </span>
          <span className={'t1-prop-chev' + (open ? ' is-open' : '')} aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </span>
        </button>
        {onEdit && (
          <button
            type="button"
            className="btn soft small t1-prop-edit-btn"
            onClick={() => onEdit(item)}
          >
            <ui.Icon name="file" /> {count > 0 ? 'Lengkapi / Ubah Berkas' : 'Unggah Berkas'}
          </button>
        )}
      </div>

      {open && (
        <div className="t1-prop-collapse">
          <div className="t1-prop-list-scroll">
            <table className="t1-prop-table is-readonly">
              <thead>
                <tr>
                  <th style={{width: '44px', textAlign: 'center'}}>No</th>
                  <th>Berkas/Dokumen</th>
                  <th style={{width: '170px'}}>Dasar</th>
                  <th style={{width: '132px', textAlign: 'center'}}>Ada (✓)</th>
                </tr>
              </thead>
              <tbody>
                {docs.map(doc => (
                  <tr key={doc.key} className={doc.uploaded ? 'is-done' : ''}>
                    <td className="t1-prop-no">{doc.no}</td>
                    <td>
                      <span className="t1-prop-label">{doc.label}</span>
                      {doc.uploaded && doc.orig_name && (
                        <small className="t1-prop-fname" title={doc.orig_name}>{doc.orig_name}</small>
                      )}
                    </td>
                    <td>
                      {doc.dasar ? <span className="t1-prop-dasar">{doc.dasar}</span> : <span className="muted">—</span>}
                    </td>
                    <td className="t1-prop-status-col">
                      {doc.uploaded ? (
                        <div className="t1-prop-view-actions">
                          <span className="t1-prop-check is-ok" title="Berkas sudah diunggah" aria-label="Ada">✓</span>
                          <a className="btn soft small t1-prop-link" href={doc.url} target="_blank" rel="noopener noreferrer">
                            Lihat
                          </a>
                        </div>
                      ) : (
                        <span className="t1-prop-missing">Belum</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function StageDocsModal({kind = 'proposal', item, mode = 'advance', csrf, ui, onSuccess, onCancel}) {
  const cfg = STAGE_DOC_CONFIG[kind] || STAGE_DOC_CONFIG.proposal;
  const docs = item?.[cfg.docsKey] || [];
  const total = item?.[cfg.totalKey] || docs.length || cfg.defaultTotal;
  const required = Boolean(item?.[cfg.requiredKey]);
  const [picked, setPicked] = React.useState({});
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');

  React.useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const readyCount = docs.filter(doc => doc.uploaded || Boolean(picked[doc.key])).length;
  const newPickCount = Object.keys(picked).length;
  const pct = total ? Math.round((readyCount / total) * 100) : 0;

  function pickFile(doc, file) {
    setErr('');
    if (!file) {
      setPicked(prev => {
        const next = {...prev};
        delete next[doc.key];
        return next;
      });
      return;
    }
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!cfg.allowedExt.includes(ext)) {
      setErr(`Format berkas #${doc.no} (${doc.label}) hanya mendukung ${cfg.fmtText}.`);
      return;
    }
    if (file.size > cfg.maxMb * 1024 * 1024) {
      setErr(`Ukuran berkas #${doc.no} maksimal ${cfg.maxMb} MB.`);
      return;
    }
    setPicked(prev => ({...prev, [doc.key]: file}));
  }

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (mode === 'advance' && required && readyCount < total) {
      setErr(cfg.errReq(total, readyCount));
      return;
    }
    if (mode === 'update' && newPickCount === 0) {
      setErr('Pilih minimal satu berkas baru untuk diunggah atau diperbarui.');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(picked).forEach(([k, f]) => {
        if (f) fd.append('doc_' + k, f);
      });
      const url =
        mode === 'advance'
          ? '/api/topik1/pengajuan/' + item.id + '/tahap-berikutnya'
          : cfg.updateEndpoint(item.id);
      const r = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {Accept: 'application/json', 'X-CSRF-Token': csrf || ''},
        body: fd,
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || cfg.errSave);
      onSuccess(out, newPickCount);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  }

  const titleId = `t1-${kind}-modal-title`;
  const content = (
    <div
      className="t1-modal-bg"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={e => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <form className="t1-modal t1-prop-modal" onSubmit={submit}>
        <div className="t1-modal-head">
          <div>
            <span className="t1-prop-eyebrow">{cfg.eyebrow}</span>
            <h3 id={titleId}>{mode === 'advance' ? cfg.modalTitleAdvance : cfg.modalTitleUpdate}</h3>
            <p className="t1-prop-sub">{item?.judul}</p>
          </div>
          <button
            type="button"
            className="t1-modal-close"
            aria-label="Tutup pop-up"
            disabled={busy}
            onClick={onCancel}
          >
            ×
          </button>
        </div>

        <div className="t1-prop-progress-card">
          <div className="t1-prop-progress-top">
            <span>
              Kelengkapan berkas: <b>{readyCount}</b> dari <b>{total}</b> dokumen
              {newPickCount > 0 ? ` · ${newPickCount} berkas baru siap diunggah` : ''}
            </span>
            <span className={'t1-prop-count' + (readyCount >= total ? ' is-complete' : '')}>{pct}%</span>
          </div>
          <div className="t1-prop-track">
            <i style={{width: pct + '%'}} />
          </div>
          <small className="t1-prop-hint">{required ? cfg.hintRequired : cfg.hintOptional}</small>
        </div>

        {err && <div className="error t1-mb" role="alert">{err}</div>}

        <div className="t1-prop-modal-scroll">
          <table className="t1-prop-table">
            <thead>
              <tr>
                <th style={{width: '44px', textAlign: 'center'}}>No</th>
                <th>Berkas/Dokumen</th>
                <th style={{width: '175px'}}>Dasar</th>
                <th style={{width: '215px', textAlign: 'center'}}>Ada (✓) / Unggah</th>
              </tr>
            </thead>
            <tbody>
              {docs.map(doc => {
                const file = picked[doc.key] || null;
                const isReady = doc.uploaded || Boolean(file);
                const inputId = `${kind}-doc-${item.id}-${doc.key}`;
                return (
                  <tr key={doc.key} className={isReady ? 'is-done' : ''}>
                    <td className="t1-prop-no">{doc.no}</td>
                    <td>
                      <span className="t1-prop-label">{doc.label}</span>
                      {file ? (
                        <small className="t1-prop-fname is-new" title={file.name}>
                          File dipilih: {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
                        </small>
                      ) : doc.uploaded ? (
                        <small className="t1-prop-fname" title={doc.orig_name}>
                          Sudah terunggah{doc.orig_name ? ': ' + doc.orig_name : ''}
                        </small>
                      ) : null}
                    </td>
                    <td>
                      {doc.dasar ? <span className="t1-prop-dasar">{doc.dasar}</span> : <span className="muted">—</span>}
                    </td>
                    <td className="t1-prop-upload-col">
                      <div className="t1-prop-upload-ctrl">
                        <span
                          className={'t1-prop-check' + (isReady ? ' is-ok' : '')}
                          title={isReady ? 'Berkas tersedia' : 'Belum diunggah'}
                          aria-label={isReady ? 'Ada' : 'Belum'}
                        >
                          {isReady ? '✓' : ''}
                        </span>
                        <input
                          id={inputId}
                          type="file"
                          className="t1-prop-file-input"
                          accept={cfg.accept}
                          disabled={busy}
                          onChange={e => {
                            const f = e.target.files?.[0] || null;
                            e.target.value = '';
                            pickFile(doc, f);
                          }}
                        />
                        <label htmlFor={inputId} className={'btn small ' + (isReady ? 'soft' : 'primary') + ' t1-prop-pick'}>
                          {isReady ? 'Ganti' : 'Pilih File'}
                        </label>
                        {file ? (
                          <button
                            type="button"
                            className="t1-prop-clear"
                            title="Batalkan file terpilih"
                            aria-label={'Batalkan ' + doc.label}
                            disabled={busy}
                            onClick={() => pickFile(doc, null)}
                          >
                            ×
                          </button>
                        ) : doc.uploaded && doc.url ? (
                          <a
                            className="btn soft small t1-prop-link"
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Lihat
                          </a>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="t1-modal-foot">
          <button type="button" className="btn soft" disabled={busy} onClick={onCancel}>
            Batal
          </button>
          <button
            type="submit"
            className="btn primary"
            disabled={busy || (mode === 'update' && newPickCount === 0)}
          >
            {busy
              ? 'Mengunggah & Menyimpan…'
              : mode === 'advance'
                ? cfg.submitAdvance
                : cfg.submitUpdate(newPickCount)}
          </button>
        </div>
      </form>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}

export function ProposalDocsChecklist(props) {
  return <StageDocsChecklist kind="proposal" {...props} />;
}

export function ProposalDocsModal(props) {
  return <StageDocsModal kind="proposal" {...props} />;
}

export function KomisiDocsChecklist(props) {
  return <StageDocsChecklist kind="komisi" {...props} />;
}

export function KomisiDocsModal(props) {
  return <StageDocsModal kind="komisi" {...props} />;
}

export function SkripsiDocsChecklist(props) {
  return <StageDocsChecklist kind="skripsi" {...props} />;
}

export function SkripsiDocsModal(props) {
  return <StageDocsModal kind="skripsi" {...props} />;
}

export function YudisiumDocsChecklist(props) {
  return <StageDocsChecklist kind="yudisium" {...props} />;
}

export function YudisiumDocsModal(props) {
  return <StageDocsModal kind="yudisium" {...props} />;
}

function DosenListEyeButton({
  listInput,
  textInput,
  nama,
  nim,
  angkatan,
  judul,
  highlightName = '',
  emptyText = '—',
  onEdit,
  canReorder = false,
  showModelScore = false,
  csrf = '',
  onReordered,
  eyebrow,
  roleLabel,
  buttonNoun,
  editText,
}) {
  const [open, setOpen] = React.useState(false);
  const [draftList, setDraftList] = React.useState([]);
  const [dragIdx, setDragIdx] = React.useState(null);
  const [overIdx, setOverIdx] = React.useState(null);
  const [movedKey, setMovedKey] = React.useState('');
  const [savingOrder, setSavingOrder] = React.useState(false);
  const [orderErr, setOrderErr] = React.useState('');
  const [scoreMap, setScoreMap] = React.useState(null);
  const [scoreBusy, setScoreBusy] = React.useState(false);

  const list = React.useMemo(() => {
    if (Array.isArray(listInput) && listInput.length) {
      return listInput.map(x => String(x || '').trim()).filter(Boolean);
    }
    return String(textInput || '')
      .split('/')
      .map(x => x.trim())
      .filter(x => x && x !== '—' && x !== '-');
  }, [listInput, textInput]);

  const reorderEnabled = Boolean(canReorder && nim && list.length > 1);
  const shownList = open && reorderEnabled && draftList.length ? draftList : list;
  const isDirty = reorderEnabled && draftList.length === list.length && draftList.some((x, i) => x !== list[i]);

  React.useEffect(() => {
    if (open) {
      setDraftList(list);
      setDragIdx(null);
      setOverIdx(null);
      setOrderErr('');
    }
  }, [open, list]);

  React.useEffect(() => {
    if (!open || !showModelScore || !list.length) return;
    let live = true;
    setScoreBusy(true);
    const params = new URLSearchParams();
    if (nim) params.set('nim', nim);
    if (judul) params.set('judul', judul);
    params.set('penguji', list.join('||'));
    fetch('/api/topik1/penguji-skor?' + params.toString(), {
      credentials: 'same-origin',
      headers: {Accept: 'application/json'},
    })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (live && data?.scores) setScoreMap(data.scores);
      })
      .catch(() => {})
      .finally(() => {
        if (live) setScoreBusy(false);
      });
    return () => {
      live = false;
    };
  }, [open, showModelScore, nim, judul, list.join('||')]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = e => {
      if (e.key === 'Escape' && !savingOrder) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, savingOrder]);

  if (!list.length) return <span className="muted">{emptyText}</span>;

  const moveItem = (fromIdx, toIdx) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    let blockedMsg = '';
    setDraftList(prev => {
      if (fromIdx >= prev.length || toIdx >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, item);
      if (showModelScore && next.length > 0 && isRestrictedKetuaPenguji(next[0])) {
        blockedMsg = next[0] + ' tidak dapat ditetapkan sebagai Ketua Penguji (hanya dapat menjadi Anggota Penguji).';
        return prev;
      }
      setMovedKey(item);
      window.setTimeout(() => setMovedKey(cur => (cur === item ? '' : cur)), 380);
      return next;
    });
    setOrderErr(blockedMsg);
  };

  const saveOrder = async () => {
    if (!isDirty || savingOrder) return;
    setSavingOrder(true);
    setOrderErr('');
    try {
      const r = await fetch('/api/topik1/penguji-urutan', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': csrf || ''},
        body: JSON.stringify({nim, penguji: draftList}),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menyimpan urutan Tim Penguji.');
      if (onReordered) onReordered(out);
      setOpen(false);
      notifySuccess(
        'Susunan Tim Penguji Diperbarui',
        'Ketua Penguji untuk ' + (nama || nim) + ' kini ' + (out.ketua_penguji || draftList[0]) + '.'
      );
    } catch (err) {
      setOrderErr(err.message);
    } finally {
      setSavingOrder(false);
    }
  };

  const hl = String(highlightName || '').trim().toLowerCase();
  const modal = open && (
    <div
      className="t1-modal-bg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="t1-dosen-list-modal-title"
      onClick={e => {
        if (e.target === e.currentTarget && !savingOrder) setOpen(false);
      }}
    >
      <div className="t1-modal t1-penguji-modal">
        <div className="t1-modal-head">
          <div>
            <span className="t1-prop-eyebrow">{eyebrow}</span>
            <h3 id="t1-dosen-list-modal-title">{nama || 'Mahasiswa'}</h3>
            {(nim || angkatan) && (
              <p className="t1-prop-sub">
                {nim && <code className="t1-nim-code">{nim}</code>}
                {nim && angkatan ? ' · ' : ''}
                {angkatan ? 'Angkatan ' + angkatan : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            className="t1-modal-close"
            disabled={savingOrder}
            aria-label={'Tutup pop-up ' + buttonNoun}
            onClick={() => setOpen(false)}
          >
            ×
          </button>
        </div>

        {reorderEnabled && (
          <div className="t1-reorder-hint">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="7 8 12 3 17 8" />
              <polyline points="7 16 12 21 17 16" />
            </svg>
            <span>Tarik kartu ke atas/bawah atau tekan tombol panah untuk mengatur Ketua &amp; Anggota Penguji.</span>
          </div>
        )}

        {orderErr && (
          <div className="error" role="alert">
            {orderErr}
          </div>
        )}

        <ul className={'t1-penguji-list' + (reorderEnabled ? ' is-sortable' : '')}>
          {shownList.map((nm, idx) => {
            const isMe = hl && nm.toLowerCase().includes(hl);
            const rLbl = roleLabel(idx);
            const isKetua = rLbl === 'Ketua Penguji';
            const noKetua = showModelScore && isRestrictedKetuaPenguji(nm);
            const cannotMoveUp = idx === 0 || (showModelScore && idx === 1 && noKetua);
            const cannotMoveDown =
              idx === shownList.length - 1 ||
              (showModelScore && idx === 0 && shownList[1] && isRestrictedKetuaPenguji(shownList[1]));
            const isDragging = dragIdx === idx;
            const isOver = overIdx === idx && dragIdx !== null && dragIdx !== idx;
            const justMoved = movedKey === nm;
            return (
              <li
                key={nm}
                draggable={reorderEnabled && !savingOrder}
                className={
                  't1-penguji-item' +
                  (isKetua ? ' is-ketua' : '') +
                  (reorderEnabled ? ' is-draggable' : '') +
                  (isDragging ? ' is-dragging' : '') +
                  (isOver ? ' is-drag-over' : '') +
                  (justMoved ? ' is-moved' : '')
                }
                onDragStart={e => {
                  if (!reorderEnabled || savingOrder) return;
                  setDragIdx(idx);
                  e.dataTransfer.effectAllowed = 'move';
                  try {
                    e.dataTransfer.setData('text/plain', String(idx));
                  } catch {}
                }}
                onDragEnter={e => {
                  if (!reorderEnabled || dragIdx === null || dragIdx === idx) return;
                  e.preventDefault();
                  const testNext = [...shownList];
                  const [moved] = testNext.splice(dragIdx, 1);
                  testNext.splice(idx, 0, moved);
                  if (showModelScore && testNext.length > 0 && isRestrictedKetuaPenguji(testNext[0])) {
                    setOrderErr(testNext[0] + ' tidak dapat ditetapkan sebagai Ketua Penguji (hanya dapat menjadi Anggota Penguji).');
                    return;
                  }
                  moveItem(dragIdx, idx);
                  setDragIdx(idx);
                  setOverIdx(idx);
                }}
                onDragOver={e => {
                  if (!reorderEnabled || dragIdx === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (overIdx !== idx) setOverIdx(idx);
                }}
                onDrop={e => {
                  if (!reorderEnabled) return;
                  e.preventDefault();
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setOverIdx(null);
                }}
              >
                {reorderEnabled && (
                  <span className="t1-drag-handle" title="Tahan dan tarik untuk memindahkan" aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="9" cy="6" r="1.7" />
                      <circle cx="15" cy="6" r="1.7" />
                      <circle cx="9" cy="12" r="1.7" />
                      <circle cx="15" cy="12" r="1.7" />
                      <circle cx="9" cy="18" r="1.7" />
                      <circle cx="15" cy="18" r="1.7" />
                    </svg>
                  </span>
                )}
                <span className="t1-penguji-avatar">{initials(nm)}</span>
                <div className="t1-penguji-info">
                  <small>
                    {rLbl}
                    {isKetua && <span className="t1-ketua-tag">Utama</span>}
                    {noKetua && <span className="t1-non-ketua-tag">Hanya Anggota</span>}
                  </small>
                  <b className={isMe ? 'blue-text' : ''}>{nm}</b>
                </div>
                {showModelScore && (
                  <div className="t1-penguji-score-wrap">
                    {(() => {
                      const info = scoreMap?.[nm];
                      if (scoreBusy && !info) {
                        return <span className="t1-penguji-score-pill is-loading">…</span>;
                      }
                      if (info?.skor_persen == null) {
                        return (
                          <span
                            className="t1-penguji-score-pill is-muted"
                            title="Dosen di luar daftar 18 dosen kandidat model TI (skor rekomendasi tidak tersedia)"
                          >
                            —
                          </span>
                        );
                      }
                      const pct = Number(info.skor_persen);
                      const tone = pct >= 70 ? 'is-high' : pct >= 45 ? 'is-mid' : 'is-low';
                      return (
                        <span
                          className={'t1-penguji-score-pill ' + tone}
                          title={
                            'Skor rekomendasi: ' +
                            num(pct, 1) +
                            '%' +
                            (info.beban_penguji != null ? ' · Beban menguji aktif: ' + info.beban_penguji + '/' + (info.kapasitas || 8) : '')
                          }
                        >
                          {num(pct, 1)}%
                        </span>
                      );
                    })()}
                  </div>
                )}
                {reorderEnabled && (
                  <div className="t1-reorder-arrows">
                    <button
                      type="button"
                      className="t1-move-btn"
                      disabled={cannotMoveUp || savingOrder}
                      title={
                        showModelScore && idx === 1 && noKetua
                          ? 'Dosen ini hanya dapat bertugas sebagai Anggota Penguji'
                          : idx === 1
                            ? 'Jadikan Ketua Penguji'
                            : 'Naikkan urutan'
                      }
                      aria-label={'Naikkan ' + nm}
                      onClick={() => moveItem(idx, idx - 1)}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="18 15 12 9 6 15" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="t1-move-btn"
                      disabled={cannotMoveDown || savingOrder}
                      title={
                        showModelScore && idx === 0 && shownList[1] && isRestrictedKetuaPenguji(shownList[1])
                          ? 'Dosen di posisi berikutnya hanya dapat menjadi Anggota Penguji'
                          : 'Turunkan urutan'
                      }
                      aria-label={'Turunkan ' + nm}
                      onClick={() => moveItem(idx, idx + 1)}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <div className="t1-modal-foot">
          <button type="button" className="btn soft" disabled={savingOrder} onClick={() => setOpen(false)}>
            Tutup
          </button>
          {isDirty && (
            <>
              <button
                type="button"
                className="btn soft"
                disabled={savingOrder}
                onClick={() => {
                  setDraftList(list);
                  setOrderErr('');
                }}
              >
                Reset
              </button>
              <button type="button" className="btn primary" disabled={savingOrder} onClick={saveOrder}>
                {savingOrder ? 'Menyimpan…' : 'Simpan Urutan'}
              </button>
            </>
          )}
          {onEdit && !isDirty && (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
            >
              {editText}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        className="t1-eye-btn"
        title={'Lihat ' + buttonNoun + ' (' + list.length + ' dosen)\n' + list.map((n, i) => roleLabel(i) + ': ' + n).join('\n')}
        aria-label={'Lihat daftar ' + buttonNoun + ' ' + (nama || '')}
        onClick={() => setOpen(true)}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        <span>{list.length}</span>
      </button>
      {modal && (typeof document !== 'undefined' ? createPortal(modal, document.body) : modal)}
    </>
  );
}

export function PengujiEyeButton({pengujiList, pengujiText, ...rest}) {
  return (
    <DosenListEyeButton
      listInput={pengujiList}
      textInput={pengujiText}
      eyebrow="SUSUNAN TIM PENGUJI TUGAS AKHIR"
      roleLabel={idx => (idx === 0 ? 'Ketua Penguji' : 'Anggota Penguji ' + idx)}
      buttonNoun="Tim Penguji"
      editText="Ubah Tim Penguji"
      showModelScore
      {...rest}
    />
  );
}

export function PembimbingEyeButton({pembimbingList, pembimbingText, ...rest}) {
  return (
    <DosenListEyeButton
      listInput={pembimbingList}
      textInput={pembimbingText}
      eyebrow="SUSUNAN PEMBIMBING TUGAS AKHIR"
      roleLabel={idx => (idx === 0 ? 'Pembimbing 1 (Utama)' : idx === 1 ? 'Pembimbing 2 (Pendamping)' : 'Pembimbing ' + (idx + 1))}
      buttonNoun="Pembimbing"
      editText="Ubah Pembimbing"
      {...rest}
    />
  );
}

const SUCCESS_EVENT = 't1:success-popup';

export function notifySuccess(title, message = '') {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(SUCCESS_EVENT, {
      detail: {
        id: Date.now() + Math.random(),
        title: title || 'Berhasil!',
        message: message || '',
      },
    })
  );
}

export function SuccessPopupHost() {
  const [popup, setPopup] = React.useState(null);
  const [closing, setClosing] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  const closeTimerRef = React.useRef(null);

  const dismiss = React.useCallback(() => {
    setClosing(true);
    window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setPopup(null);
      setClosing(false);
    }, 180);
  }, []);

  React.useEffect(() => {
    const onShow = e => {
      window.clearTimeout(closeTimerRef.current);
      setClosing(false);
      setPaused(false);
      setPopup(e.detail || {id: Date.now(), title: 'Berhasil!', message: ''});
    };
    window.addEventListener(SUCCESS_EVENT, onShow);
    return () => {
      window.removeEventListener(SUCCESS_EVENT, onShow);
      window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (!popup || closing) return;
    const onKey = e => {
      if (e.key === 'Escape' || e.key === 'Enter') dismiss();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [popup, closing, dismiss]);

  React.useEffect(() => {
    if (!popup || closing || paused) return;
    const t = window.setTimeout(dismiss, 3200);
    return () => window.clearTimeout(t);
  }, [popup, closing, paused, dismiss]);

  if (!popup) return null;

  const content = (
    <div
      className={'t1-ok-backdrop' + (closing ? ' is-closing' : '')}
      role="dialog"
      aria-modal="true"
      aria-labelledby="t1-ok-title"
      onClick={e => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        key={popup.id}
        className={'t1-ok-card' + (closing ? ' is-closing' : '') + (paused ? ' is-paused' : '')}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <div className="t1-ok-icon-wrap" aria-hidden="true">
          <span className="t1-ok-ring" />
          <svg className="t1-ok-svg" viewBox="0 0 56 56" width="68" height="68">
            <circle className="t1-ok-bg" cx="28" cy="28" r="25" />
            <circle className="t1-ok-circle" cx="28" cy="28" r="25" fill="none" />
            <path className="t1-ok-check" fill="none" d="M17.5 28.8 L24.6 35.8 L39 20.8" />
          </svg>
        </div>
        <h3 id="t1-ok-title" className="t1-ok-title">{popup.title}</h3>
        {popup.message && <p className="t1-ok-msg">{popup.message}</p>}
        <button type="button" className="btn primary t1-ok-btn" onClick={dismiss} autoFocus>
          Oke
        </button>
        <div className="t1-ok-bar" aria-hidden="true">
          <span />
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
