import React from 'react';
import { createPortal } from 'react-dom';
import {
  ColumnFilter,
  Empty,
  HARI_ID,
  HARI_KERJA,
  KBK_LABEL,
  KbkBadge,
  Loader,
  Meter,
  NoteStrip,
  NotesCard,
  OverTag,
  PAGE,
  Pagination,
  PembimbingEyeButton,
  PengujiEyeButton,
  Person,
  Pill,
  STATUS_METODE,
  StyledSelect,
  dash,
  dateId,
  downloadCsv,
  initials,
  kategoriKind,
  notifySuccess,
  num,
  pctFmt,
  unique,
  useSection,
} from './TugasAkhirShared.jsx';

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

function colHead(label, cfg) {
  return cfg ? <ColumnFilter label={label} {...cfg} /> : label;
}

function JadwalTable({rows, ui, showStudent, isDosen, isAdmin, canReorderPenguji, csrf, onReorderedPenguji, dosenNama, offset = 0, onEdit, onFix, onDelete, busyActionId, busyDeleteId, filters}) {
  return (
    <ui.Table
      head={[
        'No',
        ...(showStudent ? ['Mahasiswa', 'NIM'] : []),
        ...(isDosen ? [colHead('Peran Anda', filters?.peran)] : []),
        'Tanggal',
        colHead('Jam', filters?.sesi),
        colHead('Ruang', filters?.ruang),
        colHead('Tahap', filters?.jenis),
        'Pembimbing',
        'Penguji',
        ...(isAdmin && (onEdit || onFix || onDelete) ? ['Aksi'] : []),
      ]}
      rows={rows.map((s, idx) => {
        const isDraft = s.status_jadwal === 'Rekomendasi Model' || s.otomatis_model;
        return [
          offset + idx + 1,
          ...(showStudent
            ? [
                <Person name={s.Mahasiswa} nim={s.NIM} sub={s.Angkatan ? 'Angkatan ' + s.Angkatan : ''} />,
                <code className="t1-nim-code">{dash(s.NIM)}</code>,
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
          <PembimbingEyeButton
            pembimbingText={s.Pembimbing}
            nama={s.Mahasiswa}
            nim={s.NIM}
            angkatan={s.Angkatan}
            highlightName={isDosen ? dosenNama : ''}
            emptyText="—"
          />,
          <PengujiEyeButton
            pengujiText={s.Penguji}
            nama={s.Mahasiswa}
            nim={s.NIM}
            angkatan={s.Angkatan}
            highlightName={isDosen ? dosenNama : ''}
            emptyText="—"
            canReorder={Boolean(canReorderPenguji)}
            csrf={csrf || ''}
            onReordered={onReorderedPenguji}
          />,
          ...(isAdmin && (onEdit || onFix || onDelete)
            ? [
                s.ditetapkan_admin ? (
                  <div className="t1-icon-actions">
                    {isDraft && onFix ? (
                      <button
                        type="button"
                        className="t1-icon-btn is-success"
                        disabled={busyActionId === s.id || busyDeleteId === s.id}
                        title={busyActionId === s.id ? 'Menyimpan…' : 'Fix-kan Jadwal Ujian'}
                        aria-label={'Fix-kan jadwal ujian ' + s.Mahasiswa}
                        onClick={() => onFix(s)}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </button>
                    ) : !isDraft ? (
                      <span
                        className="t1-icon-badge is-done"
                        title="Jadwal Sudah Fix"
                        aria-label={'Jadwal sudah fix ' + s.Mahasiswa}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                          <polyline points="22 4 12 14.01 9 11.01" />
                        </svg>
                      </span>
                    ) : null}
                    {onEdit && (
                      <button
                        type="button"
                        className="t1-icon-btn is-edit"
                        disabled={busyActionId === s.id || busyDeleteId === s.id}
                        title="Edit Jadwal Ujian"
                        aria-label={'Edit jadwal ujian ' + s.Mahasiswa}
                        onClick={() => onEdit(s)}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                        </svg>
                      </button>
                    )}
                    {onDelete && (
                      <button
                        type="button"
                        className="t1-icon-btn is-danger"
                        disabled={busyActionId === s.id || busyDeleteId === s.id}
                        title={busyDeleteId === s.id ? 'Menghapus…' : 'Hapus Jadwal Ujian'}
                        aria-label={'Hapus jadwal ujian ' + s.Mahasiswa}
                        onClick={() => onDelete(s)}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                          <path d="M10 11v6" />
                          <path d="M14 11v6" />
                          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                        </svg>
                      </button>
                    )}
                  </div>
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

function EditJadwalModal({row, data, csrf, ui, onClose, onSaved}) {
  const [jenis, setJenis] = React.useState(row.Jenis || 'Proposal');
  const [tgl, setTgl] = React.useState(row.Tanggal || '2027-01-08');
  const [jam, setJam] = React.useState(row.Jam || (data.slots?.[0]?.jam || '08:00 - 10:00'));
  const [ruang, setRuang] = React.useState(row.Ruang || (data.rooms?.[0] || 'Ruang Jurusan'));
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');

  React.useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const dtObj = tgl ? new Date(tgl + 'T00:00:00') : null;
  const isFriday = !!(dtObj && !Number.isNaN(dtObj.getTime()) && dtObj.getDay() === 5);
  const hariName = dtObj && !Number.isNaN(dtObj.getTime()) ? HARI_ID[dtObj.getDay()] : '';
  const maxPerJam = data.max_sesi_per_jam || 2;
  const allDocKeys = [...new Set([...(row.Pembimbing_Keys || []), ...(row.Penguji_Keys || [])])];
  const otherSlots = (data.occupied_slots || []).filter(
    x => x.jadwal_id !== row.id && x.Tanggal === tgl && rangesOverlap(x.Jam, jam)
  );

  const hardErrors = [];
  if (!isFriday) {
    hardErrors.push(`Jadwal ujian wajib hari Jumat (tanggal ${tgl} adalah hari ${hariName || 'tidak valid'}).`);
  }
  if (dtObj && !Number.isNaN(dtObj.getTime())) {
    const refIso = String(row.created_at || '').slice(0, 10);
    const refBase = refIso && /^\d{4}-\d{2}-\d{2}$/.test(refIso) ? new Date(refIso + 'T00:00:00') : new Date();
    refBase.setHours(0, 0, 0, 0);
    const minD = new Date(refBase.getTime() + 30 * 86400000);
    if (dtObj < minD) {
      const minStr = minD.toISOString().slice(0, 10);
      hardErrors.push(`Tanggal ujian minimal 30 hari ke depan sejak pengajuan berkas (paling cepat ${dateId(minStr)}).`);
    }
  }
  const roomHit = otherSlots.find(x => x.Ruang === ruang);
  if (roomHit) {
    hardErrors.push(`Ruang ${ruang} sudah dipakai oleh ${roomHit.Mahasiswa} pada sesi ${roomHit.Jam}.`);
  }
  const sameDayStu = (data.occupied_slots || []).find(
    x => x.jadwal_id !== row.id && x.Tanggal === tgl && x.NIM && x.NIM === row.NIM
  );
  if (sameDayStu) {
    hardErrors.push(
      `Mahasiswa ${row.Mahasiswa} sudah memiliki jadwal ${sameDayStu.Jenis || 'ujian lain'} pada Jumat ${tgl} (${sameDayStu.Jam}). Tahap berbeda tidak boleh di tanggal yang sama.`
    );
  }
  const parallelNotes = [];
  allDocKeys.forEach(dk => {
    const dname = data.doc_names?.[dk] || dk;
    const jumatTeach = data.teaching_busy?.[dk]?.Jumat || {};
    Object.entries(jumatTeach).forEach(([tjam, mk]) => {
      if (rangesOverlap(tjam, jam)) {
        hardErrors.push(`${dname} sedang mengajar "${mk}" pada Jumat ${tjam}.`);
      }
    });
    const others = otherSlots.filter(x => (x.keys || []).includes(dk));
    if (others.length >= maxPerJam) {
      hardErrors.push(`${dname} sudah bertugas di ${others.length} ujian pada jam tersebut (maks. ${maxPerJam}).`);
    } else if (others.length === 1) {
      parallelNotes.push(`${dname} (2/${maxPerJam} · ${others[0].Ruang})`);
    }
  });

  async function submitEdit(doFix) {
    if (hardErrors.length) return;
    setBusy(true);
    setErr('');
    try {
      const r = await fetch('/api/topik1/jadwal/' + row.id + '/ubah', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': csrf || ''},
        body: JSON.stringify({jenis, tanggal: tgl, jam, ruang, fix: doFix}),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menyimpan perubahan jadwal.');
      onSaved(out, doFix);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  }

  const isDraft = row.status_jadwal === 'Rekomendasi Model' || row.otomatis_model;
  const content = (
    <div
      className="t1-modal-bg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="t1-edit-jadwal-title"
      onClick={e => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="t1-modal t1-edit-jadwal-modal">
        <div className="t1-modal-head">
          <div>
            <span className="t1-prop-eyebrow">PENYESUAIAN JADWAL UJIAN · KHUSUS JUMAT</span>
            <h3 id="t1-edit-jadwal-title">Edit Jadwal Ujian · {row.Mahasiswa}</h3>
            <p className="t1-prop-sub">
              {row.NIM} · Status saat ini: <b>{isDraft ? 'Menunggu Konfirmasi Kajur' : 'Sudah Fix'}</b>
            </p>
          </div>
          <button type="button" className="t1-modal-close" aria-label="Tutup dialog" disabled={busy} onClick={onClose}>
            ×
          </button>
        </div>

        <div className="t1-locked-box t1-mb">
          <div className="t1-locked-pair">
            <div>
              <small>Pembimbing</small>
              <b>{row.Pembimbing || '—'}</b>
            </div>
            <div>
              <small>Ketua &amp; Anggota Penguji</small>
              {(() => {
                const uParts = String(row.Penguji || '')
                  .split('/')
                  .map(s => s.trim())
                  .filter(Boolean);
                if (!uParts.length) return <b>—</b>;
                return (
                  <div className="t1-modal-penguji-inline">
                    <b>Ketua: {uParts[0]}</b>
                    {uParts.length > 1 && <small>Anggota: {uParts.slice(1).join(' / ')}</small>}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        <div className="t1-edit-grid t1-mb">
          <div className="t1-field">
            <span className="t1-field-label">Tahap Ujian</span>
            <StyledSelect
              variant="form"
              ariaLabel="Tahap Ujian"
              menuTitle="Pilih Tahap Ujian"
              value={jenis}
              options={(() => {
                const base = data.jenis_list || ['Proposal', 'Hasil', 'Skripsi'];
                const list = jenis && !base.includes(jenis) ? [...base, jenis] : base;
                return list.map(j => ({value: j, label: j}));
              })()}
              onChange={setJenis}
            />
          </div>
          <div className="t1-field">
            <span className="t1-field-label">
              Tanggal Ujian (Jumat) {hariName && <small className={isFriday ? 'muted' : 'red-text'}>· {hariName}</small>}
            </span>
            <div style={{display: 'flex', gap: '6px'}}>
              <input type="date" value={tgl} onChange={e => setTgl(e.target.value)} style={{flex: 1}} />
              {!isFriday && (
                <button type="button" className="btn soft small" onClick={() => setTgl(nearestFriday(tgl))}>
                  Jumat terdekat
                </button>
              )}
            </div>
          </div>
          <div className="t1-field">
            <span className="t1-field-label">Sesi &amp; Jam</span>
            <StyledSelect
              variant="form"
              ariaLabel="Sesi Ujian"
              menuTitle="Pilih Sesi Jumat"
              value={jam}
              options={(data.slots || []).map(s => ({value: s.jam, label: s.label + ' (' + s.jam + ')'}))}
              onChange={setJam}
            />
          </div>
          <div className="t1-field">
            <span className="t1-field-label">Ruangan</span>
            <StyledSelect
              variant="form"
              ariaLabel="Ruangan"
              menuTitle="Pilih Ruangan"
              value={ruang}
              options={(data.rooms || []).map(r => ({value: r, label: r}))}
              onChange={setRuang}
            />
          </div>
        </div>

        {hardErrors.length > 0 ? (
          <div className="error t1-mb" role="alert">
            {hardErrors.join(' ')}
          </div>
        ) : parallelNotes.length > 0 ? (
          <div className="t1-over-notice t1-mb" role="status">
            <ui.Icon name="alert" />
            <div>
              <b>Slot valid (Paralel 2/{maxPerJam})</b>
              <p>Dosen paralel pada jam sama: {parallelNotes.join('; ')}.</p>
            </div>
          </div>
        ) : (
          <div className="flash t1-mb" role="status">
            Slot Jumat, {dateId(tgl)} ({jam}) di {ruang} aman dan bebas bentrok ruangan maupun dosen.
          </div>
        )}

        {err && <div className="error t1-mb" role="alert">{err}</div>}

        <div className="t1-modal-foot">
          <button type="button" className="btn soft" disabled={busy} onClick={onClose}>
            Batal
          </button>
          <button
            type="button"
            className="btn soft"
            disabled={busy || hardErrors.length > 0}
            onClick={() => submitEdit(false)}
          >
            {busy ? 'Menyimpan…' : 'Simpan Perubahan'}
          </button>
          {isDraft && (
            <button
              type="button"
              className="btn primary"
              disabled={busy || hardErrors.length > 0}
              onClick={() => submitEdit(true)}
            >
              {busy ? 'Memproses…' : 'Simpan & Fix-kan Jadwal'}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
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

export function Jadwal({app, d, ui, role}) {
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
  const [busyActionId, setBusyActionId] = React.useState(null);
  const [reqJadwalBusy, setReqJadwalBusy] = React.useState(false);
  const [editingJadwal, setEditingJadwal] = React.useState(null);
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
        const fixCount = realRows.filter(r => r.ditetapkan_admin && r.is_fix !== false && !r.otomatis_model).length;
        const draftCount = realRows.filter(r => r.otomatis_model || r.status_jadwal === 'Rekomendasi Model').length;
        const adminSavedCount = realRows.filter(r => r.ditetapkan_admin).length;
        const cands = data.exam_candidates || [];
        const canAssign = isAdmin && cands.length > 0;
        const showStudent = role !== 'mahasiswa';
        const maxPerJam = data.max_sesi_per_jam || 2;
        const myActiveSub = role === 'mahasiswa' ? data.pengajuan_aktif : null;
        const canStudentRequest = Boolean(myActiveSub?.bisa_ajukan_jadwal);

        async function requestMySchedule() {
          if (!myActiveSub) return;
          setReqJadwalBusy(true);
          setSaveMsg('');
          setSaveErr('');
          try {
            const r = await fetch('/api/topik1/pengajuan/' + myActiveSub.id + '/ajukan-jadwal', {
              method: 'POST',
              credentials: 'same-origin',
              headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
              body: '{}',
            });
            const out = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(out.detail || out.error || 'Gagal mengajukan jadwal ujian.');
            setLiveData(prev => ({...(prev || initialData), ...out}));
            setTab('real');
            const aj = out.auto_jadwal;
            const msg = aj
              ? `Jadwal ujian ${aj.Jenis} berhasil diajukan: ${aj.Hari}, ${dateId(aj.Tanggal)} (${aj.Jam}) di ${aj.Ruang}.`
              : 'Jadwal ujian berhasil diajukan.';
            setSaveMsg(msg);
            notifySuccess('Jadwal Ujian Berhasil Diajukan', msg);
          } catch (err) {
            setSaveErr(err.message);
          } finally {
            setReqJadwalBusy(false);
          }
        }

        const studentReqCard = canStudentRequest && (
          <section className="card v6-card t1-ajukan-jadwal-card" aria-label="Ajukan jadwal ujian">
            <div>
              <span className="t1-prop-eyebrow">TAHAP AKTIF · {String(myActiveSub.tahap_pengajuan || '').toUpperCase()}</span>
              <h3>Sudah siap maju Ujian {myActiveSub.jenis_ujian_tahap_ini || ''}?</h3>
              <p className="muted">
                Tekan tombol di samping untuk mengajukan jadwal ujian hari Jumat (minimal 30 hari ke depan dan bebas bentrok jadwal dosen).
              </p>
            </div>
            <button
              type="button"
              className="btn t1-btn-fix t1-stage-cta"
              disabled={reqJadwalBusy}
              onClick={requestMySchedule}
            >
              <ui.Icon name="clock" />{' '}
              {reqJadwalBusy ? 'Menjadwalkan…' : myActiveSub.label_ajukan_jadwal || 'Ajukan Jadwal Ujian'}
            </button>
          </section>
        );

        if (!simRows.length && !realRows.length && !canAssign) {
          return (
            <>
              {saveErr && <div className="error t1-mb" role="alert">{saveErr}</div>}
              {saveMsg && <div className="flash t1-mb" role="status">{saveMsg}</div>}
              {studentReqCard}
              <ui.Card title={<><ui.Icon name="clock" /> Jadwal Ujian</>}>
                <Empty ui={ui} icon="clock" title="Belum ada jadwal ujian">
                  {role === 'mahasiswa'
                    ? canStudentRequest
                      ? 'Tekan tombol Ajukan Jadwal di atas apabila Anda sudah siap maju ujian.'
                      : 'Anda belum memiliki jadwal ujian saat ini. Setelah pembimbing ditetapkan dan Anda masuk ke tahap Pengajuan Proposal, Anda dapat mengajukan jadwal ujian di sini.'
                    : isAdmin
                      ? 'Belum ada jadwal ujian maupun pengajuan judul yang siap dijadwalkan. Setelah mahasiswa mengajukan judul dan ditetapkan Pembimbing serta Penguji, jadwal ujian dapat diatur di halaman ini.'
                      : 'Belum ada jadwal ujian yang melibatkan Anda sebagai pembimbing atau penguji.'}
                </Empty>
              </ui.Card>
            </>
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
        const countBy = fn => {
          const m = new Map();
          for (const row of baseRows) {
            const key = fn(row);
            if (key) m.set(key, (m.get(key) || 0) + 1);
          }
          return m;
        };
        const sesiCounts = countBy(sesiOf);
        const ruangCounts = countBy(r => r.Ruang);
        const jenisCounts = countBy(r => r.Jenis);
        const jadwalFilters = {
          peran: {
            value: fPeran,
            onChange: v => {
              setFPeran(v);
              setPage(1);
            },
            options: [
              [
                'Pembimbing',
                'Sebagai Pembimbing',
                num(baseRows.filter(r => String(r.Peran_Saya || '').includes('Pembimbing')).length),
              ],
              [
                'Penguji',
                'Sebagai Penguji',
                num(baseRows.filter(r => String(r.Peran_Saya || '').includes('Penguji')).length),
              ],
            ],
            allLabel: 'Semua peran saya',
          },
          sesi: {
            value: fSesi,
            onChange: v => {
              setFSesi(v);
              setPage(1);
            },
            options: [
              ['Pagi', 'Pagi (08:00 - 10:00)', num(sesiCounts.get('Pagi') || 0)],
              ['Siang', 'Siang (13:00 - 15:00)', num(sesiCounts.get('Siang') || 0)],
              ['Sore', 'Sore (15:30 - 17:30)', num(sesiCounts.get('Sore') || 0)],
            ],
            activeText: fSesi,
            allLabel: 'Semua sesi (Jumat)',
          },
          ruang: {
            value: fRuang,
            onChange: v => {
              setFRuang(v);
              setPage(1);
            },
            options: unique(baseRows, 'Ruang').map(r => [r, r, num(ruangCounts.get(r) || 0)]),
            allLabel: 'Semua ruangan',
          },
          jenis: {
            value: fJenis,
            onChange: v => {
              setFJenis(v);
              setPage(1);
            },
            options: unique(baseRows, 'Jenis').map(j => [j, j, num(jenisCounts.get(j) || 0)]),
            allLabel: 'Semua tahap',
          },
        };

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
            const msg =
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
              ') berhasil ditetapkan.';
            setSaveMsg(msg);
            notifySuccess('Jadwal Ujian Disimpan', msg);
            setTab('real');
            setPage(1);
          } catch (err) {
            setSaveErr(err.message);
          } finally {
            setSaving(false);
          }
        }

        async function fixSchedule(row) {
          setBusyActionId(row.id);
          setSaveMsg('');
          setSaveErr('');
          try {
            const r = await fetch('/api/topik1/jadwal/' + row.id + '/fix', {
              method: 'POST',
              credentials: 'same-origin',
              headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
              body: '{}',
            });
            const out = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(out.detail || out.error || 'Gagal mem-fix-kan jadwal ujian.');
            setLiveData(prev => ({...(prev || initialData), ...out}));
            const msg =
              'Jadwal ujian ' +
              row.Mahasiswa +
              ' pada Jumat, ' +
              dateId(row.Tanggal) +
              ' (' +
              row.Jam +
              ', ' +
              row.Ruang +
              ') telah di-Fix-kan secara resmi.';
            setSaveMsg(msg);
            notifySuccess('Jadwal Ujian Di-Fix-kan', msg);
          } catch (err) {
            setSaveErr(err.message);
          } finally {
            setBusyActionId(null);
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
            const msg = 'Jadwal ujian ' + row.Mahasiswa + ' berhasil dihapus. Slot ruangan dan dosen kembali tersedia.';
            setSaveMsg(msg);
            notifySuccess('Jadwal Ujian Dihapus', msg);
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
            setSaveMsg('Jadwal ujian hari Jumat berhasil diperbarui.');
            notifySuccess('Jadwal Diperbarui', 'Jadwal ujian hari Jumat berhasil diperbarui.');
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
                  name="Jadwal Fix (Resmi)"
                  v={num(fixCount)}
                  icon="check"
                  color="green"
                  sub="Sudah dikonfirmasi Kajur / Prodi"
                />
                <ui.Stat
                  name="Menunggu Konfirmasi"
                  v={num(draftCount)}
                  icon="clock"
                  color="blue"
                  sub="Jadwal sementara hari Jumat"
                />
                <ui.Stat name="Maks. mahasiswa / jam" v={num(maxPerJam)} icon="alert" color="red" sub="Pembimbing & Penguji per dosen" />
                <ui.Stat name="Kandidat siap jadwal" v={num(data.total_kandidat)} icon="users" color="gold" sub="Pengajuan aktif memiliki tim dosen" />
              </div>
            )}

            {isDosen && (
              <div className="stats">
                <ui.Stat name="Jadwal resmi saya" v={num(realRows.length)} icon="file" color="green" sub="Khusus hari Jumat" />
                <ui.Stat name="Jadwal ujian Jumat" v={num(simRows.length)} icon="clock" color="blue" sub="Pagi · Siang · Sore" />
                <ui.Stat
                  name="Sebagai Pembimbing"
                  v={num(baseRows.filter(s => String(s.Peran_Saya || '').includes('Pembimbing')).length)}
                  icon="users"
                  color="gold"
                  sub={activeTab === 'real' ? 'Pada jadwal resmi' : 'Pada jadwal ujian Jumat'}
                />
                <ui.Stat
                  name="Sebagai Penguji"
                  v={num(baseRows.filter(s => String(s.Peran_Saya || '').includes('Penguji')).length)}
                  icon="check"
                  color="blue"
                  sub={activeTab === 'real' ? 'Pada jadwal resmi' : 'Pada jadwal ujian Jumat'}
                />
              </div>
            )}

            {saveErr && <div className="error t1-mb" role="alert">{saveErr}</div>}
            {saveMsg && <div className="flash t1-mb" role="status">{saveMsg}</div>}
            {studentReqCard}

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
                  {isDosen ? 'Jadwal Ujian Jumat Saya' : 'Jadwal Ujian Jumat'} ({num(simRows.length)})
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
                  <div className="t1-field">
                    <span className="t1-field-label">Mahasiswa (Pembimbing &amp; Penguji lengkap)</span>
                    <StyledSelect
                      variant="form"
                      searchable
                      wide
                      ariaLabel="Mahasiswa kandidat ujian"
                      menuTitle="Pilih Mahasiswa"
                      searchPlaceholder="Cari nama atau NIM…"
                      value={cand?.cid || ''}
                      placeholder="Belum ada kandidat siap ujian"
                      disabled={!cands.length}
                      options={cands.map(c => ({
                        value: c.cid,
                        label: '[' + c.sumber + '] ' + c.nama + ' (' + c.nim + ' · ' + c.jenis + ')',
                      }))}
                      onChange={v => {
                        const next = cands.find(c => c.cid === v);
                        setCandCid(v);
                        if (next) setJenisUjian(next.jenis || 'Proposal');
                        setSaveErr('');
                      }}
                    />
                  </div>
                  <div className="t1-field">
                    <span className="t1-field-label">Jenis ujian</span>
                    <StyledSelect
                      variant="form"
                      ariaLabel="Jenis ujian"
                      menuTitle="Pilih Jenis Ujian"
                      value={jenisUjian}
                      options={data.jenis_list || ['Proposal', 'Hasil', 'Skripsi', 'Tugas Akhir', 'Sidang']}
                      onChange={setJenisUjian}
                    />
                  </div>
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
                      name="jadwal_tanggal"
                      type="date"
                      value={tgl}
                      onChange={e => {
                        setTgl(e.target.value);
                        setSaveErr('');
                      }}
                    />
                  </label>
                  <div className="t1-field">
                    <span className="t1-field-label">Sesi waktu resmi (Jumat)</span>
                    <StyledSelect
                      variant="form"
                      ariaLabel="Sesi waktu resmi"
                      menuTitle="Pilih Sesi Jumat"
                      value={jam}
                      options={data.slots.map(s => ({value: s.jam, label: s.label + ' (' + s.jam + ')'}))}
                      onChange={v => {
                        setJam(v);
                        setSaveErr('');
                      }}
                    />
                  </div>
                  <div className="t1-field">
                    <span className="t1-field-label">Ruangan (4 ruang paralel)</span>
                    <StyledSelect
                      variant="form"
                      wide
                      ariaLabel="Ruangan ujian"
                      menuTitle="Pilih Ruangan"
                      value={ruang}
                      options={data.rooms.map(rg => {
                        const taken = sameSlot.find(r => r.Ruang === rg);
                        return {
                          value: rg,
                          label: rg + (taken ? ' · Terpakai (' + taken.Mahasiswa + ')' : ' · Tersedia'),
                        };
                      })}
                      onChange={v => {
                        setRuang(v);
                        setSaveErr('');
                      }}
                    />
                  </div>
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
                        ? (activeTab === 'real' ? 'Jadwal Ujian Anda · ' : 'Jadwal Ujian Jumat Anda · ') + (data.dosen_nama || '')
                        : activeTab === 'real'
                          ? isAdmin
                            ? 'Daftar Jadwal Ujian Tugas Akhir (Khusus Jumat)'
                            : 'Jadwal Ujian Saya (Khusus Jumat)'
                          : 'Jadwal Ujian Hari Jumat (Pagi · Siang · Sore)'}
                    </>
                  }
                  sub={
                    isDosen
                      ? 'Hanya menampilkan ujian di mana Anda sebagai Pembimbing atau Penguji (' + num(shown.length) + ' dari ' + num(baseRows.length) + ' jadwal).'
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
                  <div className="filterbar t1-search-row">
                    <label className="v71-search-field">
                      <span>Pencarian jadwal</span>
                      <div className="v71-search-input">
                        <ui.Icon name="search" />
                        <input
                          name="jadwal_q"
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
                    canReorderPenguji={isAdmin}
                    csrf={d?.csrf || ''}
                    onReorderedPenguji={out => {
                      const patchList = arr =>
                        (arr || []).map(row =>
                          row.NIM === out.nim
                            ? {
                                ...row,
                                Penguji: out.penguji,
                                Penguji_Keys: out.penguji_keys?.length ? out.penguji_keys : row.Penguji_Keys,
                                Ketua_Penguji: out.ketua_penguji,
                                Anggota_Penguji: out.anggota_penguji,
                              }
                            : row
                        );
                      setLiveData(prev => {
                        const base = prev || initialData;
                        return {
                          ...base,
                          jadwal: patchList(base.jadwal),
                          jadwal_riil: patchList(base.jadwal_riil),
                        };
                      });
                    }}
                    dosenNama={data.dosen_nama}
                    offset={(p - 1) * PAGE}
                    onEdit={isAdmin && activeTab === 'real' ? row => setEditingJadwal(row) : null}
                    onFix={isAdmin && activeTab === 'real' ? fixSchedule : null}
                    onDelete={isAdmin && activeTab === 'real' ? deleteSchedule : null}
                    busyActionId={busyActionId}
                    busyDeleteId={busyDeleteId}
                    filters={jadwalFilters}
                  />
                  <Pagination page={p} pages={pages} onChange={setPage} />
                </ui.Card>

                {editingJadwal && (
                  <EditJadwalModal
                    row={editingJadwal}
                    data={data}
                    csrf={d?.csrf || ''}
                    ui={ui}
                    onClose={() => setEditingJadwal(null)}
                    onSaved={(out, didFix) => {
                      setLiveData(prev => ({...(prev || initialData), ...out}));
                      const saved = out.item || editingJadwal;
                      setEditingJadwal(null);
                      setSaveErr('');
                      const msg = didFix
                        ? `Jadwal ujian ${saved.Mahasiswa} pada Jumat, ${dateId(saved.Tanggal)} (${saved.Jam}, ${saved.Ruang}) berhasil diperbarui & di-Fix-kan.`
                        : `Jadwal ujian ${saved.Mahasiswa} pada Jumat, ${dateId(saved.Tanggal)} (${saved.Jam}, ${saved.Ruang}) berhasil diperbarui.`;
                      setSaveMsg(msg);
                      notifySuccess(didFix ? 'Jadwal Diperbarui & Di-Fix-kan' : 'Jadwal Ujian Diperbarui', msg);
                    }}
                  />
                )}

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
function BimbinganTerukurModal({open, onClose, dosenName, summary, students = []}) {
  const [filter, setFilter] = React.useState('semua');

  React.useEffect(() => {
    if (!open) return;
    setFilter('semua');
    const onKey = e => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const lewatCount = students.filter(x => x.lewat_batas).length;
  const amanCount = students.length - lewatCount;
  const shown = students.filter(x =>
    filter === 'lewat' ? x.lewat_batas : filter === 'aman' ? !x.lewat_batas : true
  );

  const modal = (
    <div
      className="t1-modal-bg t1-bimb-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="t1-bimb-modal-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="t1-modal t1-bimb-modal">
        <div className="t1-modal-head">
          <div>
            <span className="t1-prop-eyebrow">PEMANTAUAN BIMBINGAN TERUKUR</span>
            <h3 id="t1-bimb-modal-title">Daftar Mahasiswa Bimbingan Anda</h3>
            <p className="t1-prop-sub">
              {dosenName} · <b>{students.length} mahasiswa</b> terukur
              {lewatCount > 0 ? ` · ${lewatCount} melewati batas` : ''}
              {summary?.terlama ? ` · durasi terlama ${num(summary.terlama)} hari` : ''}
            </p>
          </div>
          <button
            type="button"
            className="t1-modal-close"
            aria-label="Tutup daftar bimbingan terukur"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {lewatCount > 0 && amanCount > 0 && (
          <div className="t1-bimb-tabs" role="tablist" aria-label="Filter status bimbingan">
            {[
              ['semua', `Semua (${students.length})`],
              ['lewat', `Melewati Batas (${lewatCount})`],
              ['aman', `Dalam Batas (${amanCount})`],
            ].map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={filter === k}
                className={'t1-bimb-tab' + (filter === k ? ' is-active' : '') + (k === 'lewat' ? ' is-danger' : '')}
                onClick={() => setFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}

        <div className="t1-bimb-list-wrap">
          {shown.length === 0 ? (
            <p className="muted" style={{textAlign: 'center', padding: '18px 0'}}>
              Tidak ada mahasiswa bimbingan pada kategori ini.
            </p>
          ) : (
            <ul className="t1-bimb-list">
              {shown.map((m, idx) => {
                const isOrange = Boolean(m.lewat_batas && (m.lewat_batas_tone === 'warning' || m.tahap === 'Belum Proposal'));
                const isRed = Boolean(m.lewat_batas && !isOrange);
                return (
                  <li
                    key={m.nim || idx}
                    className={'t1-bimb-item' + (isOrange ? ' is-orange' : isRed ? ' is-overdue' : '')}
                    style={{animationDelay: Math.min(idx * 45, 360) + 'ms'}}
                  >
                    <div className="t1-bimb-avatar">{initials(m.nama)}</div>
                    <div className="t1-bimb-body">
                      <div className="t1-bimb-top">
                        <a className="t1-bimb-name" href={'/detail/' + encodeURIComponent(m.nim)}>
                          {m.nama}
                        </a>
                        <code className="t1-nim-code">{m.nim}</code>
                        {m.angkatan && <span className="t1-bimb-meta">Angkatan {m.angkatan}</span>}
                      </div>
                      <div className="t1-bimb-badges">
                        <Pill kind={m.peran === 'Pembimbing 1' ? 'success' : 'pending'}>{m.peran}</Pill>
                        <span className="t1-bimb-stage">{m.tahap}</span>
                        <Pill kind={kategoriKind(m.kategori, m.lewat_batas, m.tahap, m.lewat_batas_tone)}>
                          {m.lewat_batas ? 'Melewati Batas' : 'Dalam Batas'}
                        </Pill>
                        {m.hp && <span className="t1-bimb-hp">HP: {m.hp}</span>}
                      </div>
                      {m.judul && <p className="t1-bimb-title">{m.judul}</p>}
                    </div>
                    <div className={'t1-bimb-days' + (isOrange ? ' is-orange' : isRed ? ' is-overdue' : '')}>
                      <strong>{num(m.hari_n)}</strong>
                      <small>hari</small>
                      {m.batas_hari && <span>Batas {m.batas_hari} hr</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="t1-modal-foot">
          <button type="button" className="btn primary" onClick={onClose}>
            Tutup
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}

function BimbinganTaDosenModal({dosen, onClose}) {
  const [roleTab, setRoleTab] = React.useState('semua');
  const [search, setSearch] = React.useState('');

  React.useEffect(() => {
    if (!dosen) return;
    setRoleTab('semua');
    setSearch('');
    const onKey = e => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [dosen, onClose]);

  if (!dosen) return null;

  const list = (dosen.ta_students || []).filter(x => !x.is_lulus);
  const p1Count = list.filter(x => x.peran.includes('1')).length;
  const p2Count = list.filter(x => x.peran.includes('2')).length;
  const ql = search.trim().toLowerCase();
  const shown = list.filter(x => {
    if (roleTab === 'p1' && !x.peran.includes('1')) return false;
    if (roleTab === 'p2' && !x.peran.includes('2')) return false;
    if (!ql) return true;
    return (x.nama + ' ' + x.nim + ' ' + x.angkatan + ' ' + x.peran + ' ' + x.tahap).toLowerCase().includes(ql);
  });

  const modal = (
    <div
      className="t1-modal-bg t1-bimb-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="t1-ta-dosen-modal-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="t1-modal t1-bimb-modal t1-ta-dosen-modal">
        <div className="t1-modal-head">
          <div>
            <span className="t1-prop-eyebrow">MAHASISWA BIMBINGAN TA AKTIF</span>
            <h3 id="t1-ta-dosen-modal-title">{dosen.Dosen}</h3>
            <p className="t1-prop-sub">
              <b>{num(list.length)} mahasiswa aktif</b> · khusus Pembimbing 1 &amp; 2 (tidak termasuk penguji)
            </p>
          </div>
          <button
            type="button"
            className="t1-modal-close"
            aria-label="Tutup daftar bimbingan TA"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {(list.length > 6 || (p1Count > 0 && p2Count > 0)) && (
          <div className="t1-ta-modal-tools">
            {p1Count > 0 && p2Count > 0 && (
              <div className="t1-bimb-tabs" role="tablist" aria-label="Filter peran pembimbing">
                {[
                  ['semua', `Semua (${list.length})`],
                  ['p1', `Pembimbing 1 (${p1Count})`],
                  ['p2', `Pembimbing 2 (${p2Count})`],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={roleTab === k}
                    className={'t1-bimb-tab' + (roleTab === k ? ' is-active' : '')}
                    onClick={() => setRoleTab(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
            {list.length > 6 && (
              <input
                type="text"
                className="t1-ta-modal-search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari nama atau NIM…"
                aria-label="Cari mahasiswa bimbingan TA"
              />
            )}
          </div>
        )}

        <div className="t1-bimb-list-wrap">
          {shown.length === 0 ? (
            <p className="muted" style={{textAlign: 'center', padding: '18px 0'}}>
              Tidak ada mahasiswa bimbingan TA aktif pada filter ini.
            </p>
          ) : (
            <ul className="t1-ta-stu-list">
              {shown.map((m, idx) => (
                <li
                  key={m.nim || idx}
                  className="t1-ta-stu-row"
                  style={{animationDelay: Math.min(idx * 24, 240) + 'ms'}}
                >
                  <div className="t1-ta-stu-main">
                    <a className="t1-ta-stu-name" href={'/detail/' + encodeURIComponent(m.nim)}>
                      {m.nama}
                    </a>
                    <div className="t1-ta-stu-meta">
                      <code>{m.nim}</code>
                      {m.angkatan && <span>Angkatan {m.angkatan}</span>}
                    </div>
                  </div>
                  <div className="t1-ta-stu-tags">
                    <Pill kind={m.peran.includes('1') ? 'blue' : 'pending'}>
                      {m.peran === 'Pembimbing 1' ? 'P1' : m.peran === 'Pembimbing 2' ? 'P2' : 'P1 & P2'}
                    </Pill>
                    <Pill kind="pending">{m.tahap || 'Aktif'}</Pill>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="t1-modal-foot">
          <button type="button" className="btn primary" onClick={onClose}>
            Tutup
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}

export function Beban({ui, role, rawRole}) {
  const state = useSection('beban');
  const [pick, setPick] = React.useState('');
  const [q, setQ] = React.useState('');
  const [statusF, setStatusF] = React.useState('');
  const [kbkF, setKbkF] = React.useState('');
  const [kuotaF, setKuotaF] = React.useState('');
  const [semesterF, setSemesterF] = React.useState(null);
  const [monModalOpen, setMonModalOpen] = React.useState(false);
  const [taModalDosen, setTaModalDosen] = React.useState(null);

  return (
    <Loader state={state}>
      {data => {
        const mine = data.profiles.find(p => p.saya);
        const profileOrder = [...data.profiles].sort((a, b) => a.Dosen.localeCompare(b.Dosen, 'id'));
        const busyKeys = profileOrder.filter(p => data.teaching_busy?.[p.key]).map(p => p.key);
        const sel = pick || mine?.key || busyKeys[0] || '';
        const busy = data.teaching_busy[sel] || {};
        const selName = data.profiles.find(p => p.key === sel)?.Dosen || sel;
        const jam = [...new Set(Object.values(busy).flatMap(h => Object.keys(h)))].sort();

        const semOpts = data.semester_options || [];
        const defaultSem = data.default_semester || (semOpts[0]?.value || '');
        const activeSem = semesterF === null ? defaultSem : semesterF;
        const semSuffix = activeSem ? 'Semester ' + activeSem : 'Semua Semester';
        const lulusColTitle = 'Lulusan ' + semSuffix;
        const lulusP1Title = 'Lulusan Pembimbing 1 ' + semSuffix;
        const lulusP2Title = 'Lulusan Pembimbing 2 ' + semSuffix;
        const getLulusP1 = p =>
          activeSem ? Number((p.lulus_p1_per_semester || {})[activeSem] || 0) : Number(p.Lulus_P1 || 0);
        const getLulusP2 = p =>
          activeSem ? Number((p.lulus_p2_per_semester || {})[activeSem] || 0) : Number(p.Lulus_P2 || 0);

        const overCount = data.profiles.filter(p => p.is_over).length;
        const filtered = data.profiles.filter(p => {
          if (statusF && p.Status !== statusF) return false;
          if (kbkF && p.KBK !== kbkF) return false;
          if (kuotaF === 'over' && !p.is_over) return false;
          if (kuotaF === 'aman' && p.is_over) return false;
          if (!q.trim()) return true;
          const ql = q.trim().toLowerCase();
          return (p.Dosen + ' ' + p.KBK + ' ' + p.Status).toLowerCase().includes(ql);
        });
        const hasFilter = !!(q || statusF || kbkF || kuotaF || (semesterF !== null && semesterF !== defaultSem));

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
          const capP1 = mine.Kapasitas_P1 ?? 8;
          const capP2 = mine.Kapasitas_P2 ?? 8;
          const capKetua = mine.Kapasitas_Ketua_Penguji ?? 8;
          const capAng = mine.Kapasitas_Anggota_Penguji ?? 8;
          const p1Used = mine.P1 || 0;
          const p2Used = mine.P2 || 0;
          const ketuaUsed = mine.Ketua_Penguji || 0;
          const ang1Used = mine.Anggota_Penguji_1 || 0;
          const ang2Used = mine.Anggota_Penguji_2 || 0;
          const angUsed = mine.Anggota_Penguji ?? (ang1Used + ang2Used);
          const sisaP1 = mine.sisa_p1 ?? Math.max(0, capP1 - p1Used);
          const overP1 = mine.over_p1 ?? Math.max(0, p1Used - capP1);
          const sisaP2 = mine.sisa_p2 ?? Math.max(0, capP2 - p2Used);
          const overP2 = mine.over_p2 ?? Math.max(0, p2Used - capP2);
          const sisaKetua = mine.sisa_ketua_penguji ?? Math.max(0, capKetua - ketuaUsed);
          const overKetua = mine.over_ketua_penguji ?? Math.max(0, ketuaUsed - capKetua);
          const sisaAng = mine.sisa_anggota_penguji ?? Math.max(0, capAng - angUsed);
          const overAng = mine.over_anggota_penguji ?? Math.max(0, angUsed - capAng);
          const bebanRows = [
            ['Pembimbing 1 (Utama)', p1Used, capP1, sisaP1, overP1, ''],
            ['Pembimbing 2 (Pendamping)', p2Used, capP2, sisaP2, overP2, ''],
            [
              'Ketua Penguji',
              ketuaUsed,
              capKetua,
              sisaKetua,
              overKetua,
              mine.bisa_ketua_penguji === false ? 'Hanya Anggota Penguji' : '',
            ],
            [
              'Anggota Penguji (Anggota 1 + Anggota 2)',
              angUsed,
              capAng,
              sisaAng,
              overAng,
              `Anggota 1: ${num(ang1Used)} · Anggota 2: ${num(ang2Used)}`,
            ],
          ];
          const monStudents = mine.monitoring_students || [];
          return (
            <>
              <ui.Card cls="v71-student-profile">
                <div className="v71-person-hero">
                  <div className="v71-person-avatar">{initials(mine.Dosen)}</div>
                  <div className="v71-person-name">
                    <span className="eyebrow">PROFIL DOSEN</span>
                    <h2>{mine.Dosen}</h2>
                    <p>{mine.Status}</p>
                    <div className="t1-cand-meta">
                      <KbkBadge value={mine.KBK} />
                      <Pill kind="success">Kuota Semester: P1 = 8 · P2 = 8 · Ketua Penguji = 8 · Anggota Penguji (1+2) = 8</Pill>
                      <Pill kind="success">Lulus Pembimbing 1: {num(mine.Lulus_P1 || 0)} mhs</Pill>
                      <Pill kind="success">Lulus Pembimbing 2: {num(mine.Lulus_P2 || 0)} mhs</Pill>
                      {mine.is_over && <span className="t1-over-pill">OVER KUOTA</span>}
                    </div>
                  </div>
                </div>
              </ui.Card>

              <div className="stats">
                <ui.Stat
                  name="Bobot Pembimbing 1"
                  v={num(p1Used)}
                  icon="users"
                  color={overP1 > 0 ? 'red' : sisaP1 === 0 ? 'gold' : 'blue'}
                  sub={
                    'dari kuota ' +
                    num(capP1) +
                    (overP1 > 0 ? ' · OVER +' + overP1 : ' · sisa ' + sisaP1)
                  }
                />
                <ui.Stat
                  name="Bobot Pembimbing 2"
                  v={num(p2Used)}
                  icon="users"
                  color={overP2 > 0 ? 'red' : sisaP2 === 0 ? 'gold' : 'blue'}
                  sub={
                    'dari kuota ' +
                    num(capP2) +
                    (overP2 > 0 ? ' · OVER +' + overP2 : ' · sisa ' + sisaP2)
                  }
                />
                <ui.Stat
                  name="Bobot Ketua Penguji"
                  v={num(ketuaUsed)}
                  icon="file"
                  color={overKetua > 0 ? 'red' : sisaKetua === 0 ? 'gold' : 'blue'}
                  sub={
                    mine.bisa_ketua_penguji === false
                      ? 'Hanya Anggota Penguji'
                      : 'dari kuota ' +
                        num(capKetua) +
                        (overKetua > 0 ? ' · OVER +' + overKetua : ' · sisa ' + sisaKetua)
                  }
                />
                <ui.Stat
                  name="Anggota Penguji (1 + 2)"
                  v={num(angUsed)}
                  icon="file"
                  color={overAng > 0 ? 'red' : sisaAng === 0 ? 'gold' : 'green'}
                  sub={
                    `A1: ${num(ang1Used)} · A2: ${num(ang2Used)} · kuota ${num(capAng)}` +
                    (overAng > 0 ? ' · OVER +' + overAng : ' · sisa ' + sisaAng)
                  }
                />
              </div>

              <ui.Card
                title={<><ui.Icon name="bars" /> Bobot &amp; Kapasitas Bimbingan Anda</>}
                sub="Batas kuota semester ini adalah 8 mahasiswa untuk masing-masing peran (Pembimbing 1, Pembimbing 2, Ketua Penguji, dan Anggota Penguji)."
              >
                <ul className="t1-load-bars">
                  {bebanRows.map(([lbl, used, cap, sisa, over, detail]) => {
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
                            {(detail ? detail + ' · ' : '') +
                              (over > 0
                                ? 'Melebihi kuota semester (+' + over + ' mahasiswa)'
                                : 'Terisi ' + pct + '% · Sisa kuota ' + sisa + ' mahasiswa')}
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
                {mine.monitoring && (() => {
                  const lewatAll = Number(mine.monitoring.melewati_batas || 0);
                  const onlyOrange =
                    lewatAll > 0 &&
                    Number(mine.monitoring.melewati_batas_red || 0) === 0 &&
                    Number(mine.monitoring.melewati_batas_orange || 0) > 0;
                  return (
                    <button
                      type="button"
                      className={
                        't1-mon-alert-trigger' + (onlyOrange ? ' is-orange' : lewatAll > 0 ? ' is-warn' : '')
                      }
                      onClick={() => setMonModalOpen(true)}
                      aria-label="Lihat daftar mahasiswa bimbingan terukur Anda"
                    >
                      <span className="t1-mon-alert-text">
                        Pemantauan bimbingan terukur Anda: <b>{mine.monitoring.terukur} mahasiswa</b>,{' '}
                        <b className={onlyOrange ? 't1-orange-text' : lewatAll > 0 ? 'red-text' : ''}>
                          {mine.monitoring.melewati_batas} melewati batas (90/180 hari)
                        </b>
                        , durasi terlama {num(mine.monitoring.terlama)} hari.
                      </span>
                      <span className="t1-mon-alert-cta">
                        Lihat mahasiswa
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </span>
                    </button>
                  );
                })()}
              </ui.Card>

              <BimbinganTerukurModal
                open={monModalOpen}
                onClose={() => setMonModalOpen(false)}
                dosenName={mine.Dosen}
                summary={mine.monitoring}
                students={monStudents}
              />

              <ui.Card title={<><ui.Icon name="book" /> Bidang Keahlian &amp; Kata Kunci Riset Anda</>}>
                <div className="v6-profile">
                  <div>
                    <small>Bidang Keahlian (KBK)</small>
                    <b>{KBK_LABEL[mine.KBK] || mine.KBK}</b>
                  </div>
                  <div>
                    <small>Riwayat Tugas Akhir</small>
                    <b>{mine.TA_Riwayat ?? mine.TA} judul tercatat</b>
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
          Pembimbing_1: p.P1,
          Pembimbing_2: p.P2,
          Ketua_Penguji: p.Ketua_Penguji || 0,
          Anggota_Penguji_1: p.Anggota_Penguji_1 || 0,
          Anggota_Penguji_2: p.Anggota_Penguji_2 || 0,
          Total_Anggota_Penguji: p.Anggota_Penguji ?? ((p.Anggota_Penguji_1 || 0) + (p.Anggota_Penguji_2 || 0)),
          [lulusP1Title.replace(/\s+/g, '_')]: getLulusP1(p),
          [lulusP2Title.replace(/\s+/g, '_')]: getLulusP2(p),
          Total_Lulus_P1_Semua_Semester: p.Lulus_P1 || 0,
          Total_Lulus_P2_Semua_Semester: p.Lulus_P2 || 0,
          Total_Lulus_Semua_Semester: p.Lulus || 0,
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
                <ui.Stat
                  name="Bimbingan Lulus"
                  v={num(mine.Lulus)}
                  icon="cap"
                  color="green"
                  sub={'P1: ' + num(mine.Lulus_P1 || 0) + ' · P2: ' + num(mine.Lulus_P2 || 0) + ' mahasiswa'}
                />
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
                      name="beban_q"
                      value={q}
                      onChange={e => setQ(e.target.value)}
                      placeholder="Nama dosen, KBK, atau status…"
                      aria-label="Cari dosen"
                    />
                  </div>
                </label>
                <StyledSelect
                  variant="filter"
                  ariaLabel="Status dosen"
                  menuTitle="Filter Status Dosen"
                  value={statusF}
                  options={[
                    {value: '', label: 'Semua status dosen'},
                    ...unique(data.profiles, 'Status').map(s => ({value: s, label: s})),
                  ]}
                  onChange={setStatusF}
                />
                <StyledSelect
                  variant="filter"
                  ariaLabel="KBK"
                  menuTitle="Filter KBK"
                  value={kbkF}
                  options={[
                    {value: '', label: 'Semua KBK'},
                    ...unique(data.profiles, 'KBK').map(k => ({value: k, label: KBK_LABEL[k] || k})),
                  ]}
                  onChange={setKbkF}
                />
                <StyledSelect
                  variant="filter"
                  ariaLabel="Status kuota"
                  menuTitle="Filter Status Kuota"
                  value={kuotaF}
                  options={[
                    {value: '', label: 'Semua status kuota'},
                    {value: 'over', label: 'Status OVER (' + overCount + ')'},
                    {value: 'aman', label: 'Dalam batas (' + (data.profiles.length - overCount) + ')'},
                  ]}
                  onChange={setKuotaF}
                />
                {hasFilter && (
                  <button
                    type="button"
                    className="btn soft"
                    onClick={() => {
                      setQ('');
                      setStatusF('');
                      setKbkF('');
                      setKuotaF('');
                      setSemesterF(null);
                    }}
                  >
                    Reset filter
                  </button>
                )}
              </div>

              <div className="table-scroll v71-table t1-beban-table" tabIndex="0" role="region" aria-label="Tabel profil dan beban dosen">
                <table>
                  <thead>
                    <tr>
                      <th scope="col" rowSpan={2}>Dosen</th>
                      <th scope="col" rowSpan={2}>Status</th>
                      <th scope="col" rowSpan={2}>KBK</th>
                      <th scope="col" rowSpan={2}>MK</th>
                      <th scope="col" rowSpan={2}>Publikasi</th>
                      <th scope="col" rowSpan={2}>TA</th>
                      <th scope="col" rowSpan={2}>Pembimbing 1</th>
                      <th scope="col" rowSpan={2}>Pembimbing 2</th>
                      <th scope="col" rowSpan={2}>Ketua Penguji</th>
                      <th scope="col" rowSpan={2}>Anggota Penguji</th>
                      <th scope="colgroup" colSpan={2} className="t1-lulus-group-th">
                        <ColumnFilter
                          label={lulusColTitle}
                          menuTitle="Filter Semester Lulusan"
                          value={activeSem}
                          hideValueBadge
                          allLabel="Semua Semester"
                          options={semOpts.map(s => [s.value, 'Semester ' + s.label, num(s.total)])}
                          onChange={v => setSemesterF(v)}
                        />
                      </th>
                    </tr>
                    <tr>
                      <th scope="col" className="t1-lulus-sub-th">Pembimbing 1</th>
                      <th scope="col" className="t1-lulus-sub-th">Pembimbing 2</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length ? (
                      filtered.map(p => {
                        const ang1 = p.Anggota_Penguji_1 || 0;
                        const ang2 = p.Anggota_Penguji_2 || 0;
                        const angTot = p.Anggota_Penguji ?? (ang1 + ang2);
                        const capAng = p.Kapasitas_Anggota_Penguji ?? 8;
                        return (
                          <tr key={p.key}>
                            <td>
                              <span className="t1-dosen-cell">
                                <b>{p.Dosen}</b>
                                {p.saya && <Pill kind="success">Anda</Pill>}
                              </span>
                            </td>
                            <td>{p.Status}</td>
                            <td><KbkBadge value={p.KBK} /></td>
                            <td>{p.MK}</td>
                            <td>{p.Pub}</td>
                            <td>
                              {Number(p.TA || 0) > 0 ? (
                                <button
                                  type="button"
                                  className="t1-ta-count-btn"
                                  onClick={() => setTaModalDosen(p)}
                                  title={'Lihat daftar ' + num(p.TA) + ' mahasiswa bimbingan TA ' + p.Dosen}
                                  aria-label={'Lihat ' + num(p.TA) + ' mahasiswa bimbingan TA ' + p.Dosen}
                                >
                                  {num(p.TA)}
                                </button>
                              ) : (
                                <span className="muted">0</span>
                              )}
                            </td>
                            <td><Meter used={p.P1 || 0} cap={p.Kapasitas_P1 ?? 8} /></td>
                            <td><Meter used={p.P2 || 0} cap={p.Kapasitas_P2 ?? 8} /></td>
                            <td>
                              <div>
                                <Meter used={p.Ketua_Penguji || 0} cap={p.Kapasitas_Ketua_Penguji ?? 8} />
                                {p.bisa_ketua_penguji === false && <small className="muted">Hanya Anggota</small>}
                              </div>
                            </td>
                            <td title={`Anggota 1: ${num(ang1)} · Anggota 2: ${num(ang2)}`}>
                              <Meter used={angTot} cap={capAng} />
                            </td>
                            <td className="t1-lulus-num-td" title={'Total lulusan Pembimbing 1 semua semester: ' + num(p.Lulus_P1 || 0)}>
                              <b>{num(getLulusP1(p))}</b>
                            </td>
                            <td className="t1-lulus-num-td" title={'Total lulusan Pembimbing 2 semua semester: ' + num(p.Lulus_P2 || 0)}>
                              <b>{num(getLulusP2(p))}</b>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={12} className="empty">Tidak ada data yang sesuai.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </ui.Card>

            <BimbinganTaDosenModal dosen={taModalDosen} onClose={() => setTaModalDosen(null)} />

            {!['admin', 'kajur'].includes(rawRole) && (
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
                              {(row.Homebase ? 'Homebase TI' : 'Nonbase') +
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
            )}

            {busyKeys.length > 0 && (
              <ui.Card
                title={<><ui.Icon name="clock" /> Jadwal Mengajar Dosen</>}
                sub={'Slot mengajar ' + selName + '. Dipakai oleh sistem untuk menghindari bentrok jadwal ujian.'}
                action={
                  role === 'admin' ? (
                    <StyledSelect
                      variant="filter"
                      searchable
                      wide
                      ariaLabel="Pilih dosen"
                      menuTitle="Jadwal Mengajar Dosen"
                      searchPlaceholder="Cari nama dosen…"
                      value={sel}
                      options={busyKeys.map(k => ({value: k, label: data.profiles.find(p => p.key === k)?.Dosen || k}))}
                      onChange={setPick}
                    />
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
                    <b>{mine.TA_Riwayat ?? mine.TA} judul tercatat</b>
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

export function Evaluasi({ui}) {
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
                Aplikasi memakai model ringan (TF-IDF + BM25 + RRF), ditambah prioritas Homebase TI dan kuota khusus dosen Nonbase (maks. 4) pada tahap operasional.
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
