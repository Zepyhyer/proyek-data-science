import React from 'react';
import { createPortal } from 'react-dom';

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
    'Ajukan rencana judul, abstrak singkat, serta unggah Dokumen Pengajuan Tugas Akhir dan Dokumen Kartu Bimbingan Tugas Akhir (PDF/DOCX). Admin Prodi / Kajur akan menyeleksi judul serta menetapkan Pembimbing 1, Pembimbing 2, dan Tim Penguji secara bertahap.',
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
      : 'Beban aktif otomatis berkurang saat mahasiswa lulus dan bertambah saat ada pengajuan baru. Kuota seragam seluruh dosen (TI & Nonbase): maks. 8 P1, 8 P2, 12 Penguji / semester (lebih dari batas tetap diizinkan dengan tanda OVER).',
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

export function matchPhoneQuery(hpValue, query) {
  const qRaw = String(query ?? '').trim();
  if (!qRaw || !/^[\d+\-\s().]+$/.test(qRaw)) return false;
  const hpDigits = String(hpValue ?? '').replace(/\D/g, '');
  const qDigits = qRaw.replace(/\D/g, '');
  if (!hpDigits || qDigits.length < 3) return false;
  const toLocal = d => (d.startsWith('62') ? '0' + d.slice(2) : d.startsWith('8') ? '0' + d : d);
  const toIntl = d => (d.startsWith('0') ? '62' + d.slice(1) : d.startsWith('8') ? '62' + d : d);
  const hpLocal = toLocal(hpDigits);
  const qLocal = toLocal(qDigits);
  return (
    hpDigits.includes(qDigits) ||
    hpLocal.includes(qLocal) ||
    toIntl(hpDigits).includes(toIntl(qDigits)) ||
    hpLocal.includes(qDigits)
  );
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

export function SuratBadges({item, ui}) {
  if (!item?.surat_pa_url && !item?.surat_kbk_url) return null;
  return (
    <div className="t1-doc-links">
      {item.surat_pa_url && (
        <a className="btn soft small" href={item.surat_pa_url} target="_blank" rel="noopener noreferrer">
          <ui.Icon name="file" /> Dokumen Pengajuan Tugas Akhir
        </a>
      )}
      {item.surat_kbk_url && (
        <a className="btn soft small" href={item.surat_kbk_url} target="_blank" rel="noopener noreferrer">
          <ui.Icon name="file" /> Dokumen Kartu Bimbingan Tugas Akhir
        </a>
      )}
    </div>
  );
}

export function FileDropField({id, label, file, inputRef, onFile, ui}) {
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
        {label} <span className="red-text">*</span>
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
          required={!file}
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

function usePopoverMenu(onSelect) {
  const [open, setOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const [pos, setPos] = React.useState({top: 0, left: 0, originX: 24, minWidth: 200});
  const btnRef = React.useRef(null);
  const menuRef = React.useRef(null);
  const closeTimerRef = React.useRef(0);

  const motionEnabled = () =>
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('motion-on') &&
    !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  const closeMenu = React.useCallback((restoreFocus = false) => {
    window.clearTimeout(closeTimerRef.current);
    setOpen(false);
    if (motionEnabled()) {
      closeTimerRef.current = window.setTimeout(() => setMounted(false), 170);
    } else {
      setMounted(false);
    }
    if (restoreFocus) btnRef.current?.focus();
  }, []);

  React.useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

  const toggleOpen = (estWidth = 224) => {
    if (open) {
      closeMenu(false);
      return;
    }
    window.clearTimeout(closeTimerRef.current);
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const w = Math.max(estWidth, Math.round(r.width));
      const left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12));
      const spaceBelow = window.innerHeight - r.bottom;
      const top =
        spaceBelow < 220 && r.top > 220
          ? Math.max(12, r.top - 210)
          : Math.min(r.bottom + 6, Math.max(12, window.innerHeight - 240));
      const originX = Math.max(16, Math.min(w - 16, Math.round(r.left - left + r.width / 2)));
      setPos({top, left, originX, minWidth: w});
    }
    setMounted(true);
    setOpen(true);
  };

  React.useEffect(() => {
    if (!open) return;
    const onDown = e => {
      if (btnRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      closeMenu(false);
    };
    const onKey = e => {
      if (e.key === 'Escape') closeMenu(true);
    };
    const onScroll = e => {
      if (menuRef.current?.contains(e.target)) return;
      closeMenu(false);
    };
    const onResize = () => closeMenu(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, closeMenu]);

  const pick = v => {
    closeMenu(false);
    onSelect(v);
  };

  return {open, mounted, pos, btnRef, menuRef, toggleOpen, pick};
}

export function StyledSelect({value, options, onChange, disabled = false, ariaLabel, menuTitle = 'Pilih opsi', dotColors = {}}) {
  const {open, mounted, pos, btnRef, menuRef, toggleOpen, pick} = usePopoverMenu(onChange);
  const dot = dotColors[value];

  const menu = mounted && typeof document !== 'undefined'
    ? createPortal(
        <div
          ref={menuRef}
          className={'t1-col-menu t1-select-menu ' + (open ? 'is-open' : 'is-closing')}
          style={{
            top: pos.top + 'px',
            left: pos.left + 'px',
            minWidth: pos.minWidth + 'px',
            transformOrigin: pos.originX + 'px top',
          }}
          role="listbox"
          aria-label={ariaLabel}
        >
          <div className="t1-col-menu-head">{menuTitle}</div>
          {options.map(opt => {
            const active = value === opt;
            const c = dotColors[opt];
            return (
              <button
                key={opt}
                type="button"
                role="option"
                aria-selected={active}
                className={'t1-col-opt' + (active ? ' active' : '') + (opt === 'Wisuda' ? ' is-wisuda' : '')}
                onClick={() => pick(opt)}
              >
                <span className="t1-select-opt-label">
                  {c && <span className="t1-select-dot" style={{background: c}} aria-hidden="true" />}
                  <span>{opt}</span>
                </span>
                {active && <span className="t1-col-check" aria-hidden="true">✓</span>}
              </button>
            );
          })}
        </div>,
        document.body
      )
    : null;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        className={'t1-select-btn' + (open ? ' open' : '') + (value === 'Wisuda' ? ' is-wisuda' : '')}
        onClick={() => !disabled && toggleOpen(192)}
      >
        <span className="t1-select-opt-label">
          {dot && <span className="t1-select-dot" style={{background: dot}} aria-hidden="true" />}
          <span>{value}</span>
        </span>
        <svg className="t1-col-caret" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {menu}
    </>
  );
}

export function ColumnFilter({label, value, onChange, options, allLabel = 'Semua', activeText}) {
  const {open, mounted, pos, btnRef, menuRef, toggleOpen, pick} = usePopoverMenu(onChange);

  const hasValue = !!value;
  const matched = options.find(o => (Array.isArray(o) ? o[0] : o) === value);
  const badge = activeText || (matched ? (Array.isArray(matched) ? matched[1] : matched) : value);

  const menu = mounted && typeof document !== 'undefined'
    ? createPortal(
        <div
          ref={menuRef}
          className={'t1-col-menu ' + (open ? 'is-open' : 'is-closing')}
          style={{top: pos.top + 'px', left: pos.left + 'px', transformOrigin: pos.originX + 'px top'}}
          role="listbox"
          aria-label={'Filter ' + label}
        >
          <div className="t1-col-menu-head">Filter {label}</div>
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
          {options.map(opt => {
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
          })}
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
        onClick={() => toggleOpen(224)}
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
