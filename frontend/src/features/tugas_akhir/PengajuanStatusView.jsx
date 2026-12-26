import React from 'react';
import { createPortal } from 'react-dom';
import {
  ColumnFilter,
  Empty,
  FileDropField,
  KBK_LABEL,
  KbkBadge,
  Loader,
  NoteStrip,
  NotesCard,
  OverTag,
  PAGE,
  Pagination,
  Person,
  Pill,
  RiwayatPerubahan,
  StyledSelect,
  SuratBadges,
  TahapPengajuanStrip,
  TimDosenGrid,
  dash,
  dateTimeId,
  downloadCsv,
  initials,
  kategoriKind,
  num,
  pctFmt,
  stepIndex,
  useSection,
} from './TugasAkhirShared.jsx';

function RingkasanDetailModal({kind, data, rawRole, ui, onClose}) {
  const [q, setQ] = React.useState('');

  React.useEffect(() => {
    setQ('');
  }, [kind]);

  React.useEffect(() => {
    if (!kind) return;
    const onKey = e => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [kind, onClose]);

  if (!kind || typeof document === 'undefined') return null;

  const ql = q.trim().toLowerCase();
  const profiles = data.profiles || [];
  const lewatList = data.list_lewat_batas || data.top_lewat || [];
  const aktifList = data.list_sedang_ta || [];
  const lulusList = data.list_lulus || [];
  const jadwalList = data.list_jadwal_riil || [];

  let title = '';
  let sub = '';
  let head = [];
  let rows = [];
  let totalCount = 0;

  if (kind === 'dosen' || kind === 'kuota') {
    const filtered = profiles.filter(p =>
      !ql || [p.Dosen_Gelar, p.Dosen, p.KBK, p.Status].some(v => String(v ?? '').toLowerCase().includes(ql))
    );
    totalCount = profiles.length;
    title = kind === 'kuota' ? 'Detail Kuota Pembimbing 1 per Dosen' : 'Daftar Dosen Kandidat Pembimbing & Penguji';
    sub =
      kind === 'kuota'
        ? 'Kuota seragam maks. 8 P1 per semester (batas lunak, lebih dari 8 ditandai OVER).'
        : 'Seluruh dosen kandidat Prodi TI (Homebase TI dan Nonbase) beserta beban aktif semester ini.';
    head = ['Nama Dosen', 'KBK', 'Status', 'Beban P1', 'Beban P2', 'Penguji'];
    rows = filtered.map(p => [
      <b>{p.Dosen_Gelar || p.Dosen}</b>,
      <KbkBadge value={p.KBK} />,
      <Pill kind={p.Homebase ? 'success' : 'pending'}>{p.Homebase ? 'Homebase TI' : 'Nonbase'}</Pill>,
      <span>
        <b>{num(p.P1)}</b>/{num(p.Kapasitas_P1 || 8)} <OverTag used={p.P1} cap={p.Kapasitas_P1 || 8} />
      </span>,
      <span>
        <b>{num(p.P2)}</b>/{num(p.Kapasitas_P2 || 8)} <OverTag used={p.P2} cap={p.Kapasitas_P2 || 8} />
      </span>,
      <span>
        <b>{num(p.Penguji)}</b>/{num(p.Kapasitas_Penguji || 8)} <OverTag used={p.Penguji} cap={p.Kapasitas_Penguji || 8} />
      </span>,
    ]);
  } else if (kind === 'lewat') {
    const filtered = lewatList.filter(r =>
      !ql || [r.nama, r.nim, r.angkatan, r.tahap, r.P1, r.P2, r.kategori].some(v => String(v ?? '').toLowerCase().includes(ql))
    );
    totalCount = lewatList.length;
    title = rawRole === 'kajur' ? 'Mahasiswa Melewati Batas Ujian' : 'Mahasiswa Melewati Batas 90/180 Hari';
    sub = 'Proposal >90 hari atau Proposal ke Skripsi/TA >180 hari yang perlu verifikasi prodi.';
    head = ['Mahasiswa / NIM', 'Angkatan', 'Tahap', 'Lama Pengerjaan', 'Pembimbing 1', 'Pembimbing 2'];
    rows = filtered.map(r => [
      <Person name={r.nama} nim={r.nim} sub={r.nim} />,
      r.angkatan,
      <Pill kind="danger">{r.tahap}</Pill>,
      <span className="red-text t1-strong">{r.hari_n == null ? '—' : num(r.hari_n) + ' hari'}</span>,
      dash(r.P1),
      dash(r.P2),
    ]);
  } else if (kind === 'aktif') {
    const filtered = aktifList.filter(r =>
      !ql || [r.nama, r.nim, r.angkatan, r.tahap, r.P1, r.P2].some(v => String(v ?? '').toLowerCase().includes(ql))
    );
    totalCount = aktifList.length;
    title = 'Daftar Mahasiswa Sedang Mengerjakan TA';
    sub = 'Seluruh mahasiswa aktif pada tahap Proposal, Skripsi, atau Tugas Akhir.';
    head = ['Mahasiswa / NIM', 'Angkatan', 'Tahap', 'Lama Pengerjaan', 'Pembimbing 1', 'Pembimbing 2'];
    rows = filtered.map(r => [
      <Person name={r.nama} nim={r.nim} sub={r.nim} />,
      r.angkatan,
      <Pill kind={kategoriKind(r.kategori, r.hari_n != null && ((r.tahap === 'Proposal' && r.hari_n > 90) || (['Skripsi', 'Tugas Akhir'].includes(r.tahap) && r.hari_n > 180)))}>{r.tahap}</Pill>,
      r.hari_n == null ? '—' : num(r.hari_n) + ' hari',
      dash(r.P1),
      dash(r.P2),
    ]);
  } else if (kind === 'lulus') {
    const filtered = lulusList.filter(r =>
      !ql || [r.nama, r.nim, r.angkatan, r.P1, r.P2].some(v => String(v ?? '').toLowerCase().includes(ql))
    );
    totalCount = lulusList.length;
    title = 'Daftar Mahasiswa Lulus / Wisuda';
    sub = 'Mahasiswa tugas akhir yang telah dinyatakan lulus / wisuda.';
    head = ['Mahasiswa / NIM', 'Angkatan', 'Status', 'Pembimbing 1', 'Pembimbing 2'];
    rows = filtered.map(r => [
      <Person name={r.nama} nim={r.nim} sub={r.nim} />,
      r.angkatan,
      <Pill kind="success">{r.tahap || 'Wisuda'}</Pill>,
      dash(r.P1),
      dash(r.P2),
    ]);
  } else if (kind === 'jadwal') {
    const filtered = jadwalList.filter(s =>
      !ql || [s.Mahasiswa, s.NIM, s.Tanggal, s.Ruang, s.Jenis, s.Pembimbing, s.Penguji].some(v => String(v ?? '').toLowerCase().includes(ql))
    );
    totalCount = jadwalList.length;
    title = 'Daftar Jadwal Ujian Riil';
    sub = 'Jadwal ujian tugas akhir resmi yang telah ditetapkan oleh Admin Prodi / Kajur.';
    head = ['Mahasiswa / NIM', 'Tanggal & Jam', 'Ruang', 'Jenis', 'Pembimbing', 'Penguji'];
    rows = filtered.map(s => [
      <Person name={s.Mahasiswa} nim={s.NIM} sub={s.NIM || s.Angkatan} />,
      <>
        <b>{s.Tanggal}</b>
        <small>{s.Hari} · {s.Jam}</small>
      </>,
      s.Ruang,
      <Pill kind="pending">{s.Jenis}</Pill>,
      dash(s.Pembimbing),
      dash(s.Penguji),
    ]);
  }

  return createPortal(
    <div
      className="t1-modal-bg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="t1-ringkasan-modal-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="t1-modal t1-modal-xl">
        <div className="t1-modal-head t1-modal-head-primary">
          <div>
            <h3 id="t1-ringkasan-modal-title">
              {title} <span className="t1-history-count">{num(totalCount)}</span>
            </h3>
            <p>{sub}</p>
          </div>
          <button type="button" className="t1-modal-close" aria-label="Tutup detail" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="t1-modal-search">
          <div className="v71-search-input">
            <ui.Icon name="search" />
            <input
              type="search"
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Cari nama, NIM, KBK, atau pembimbing…"
              aria-label="Cari dalam detail ringkasan"
            />
          </div>
          <small className="muted">
            Menampilkan {num(rows.length)} dari {num(totalCount)} data
          </small>
        </div>

        <div className="t1-modal-table-wrap">
          {rows.length === 0 ? (
            <Empty ui={ui} icon="search" title="Tidak ada data yang ditampilkan">
              {totalCount === 0 ? 'Belum ada data tercatat pada kategori ini.' : 'Tidak ada hasil yang cocok dengan pencarian Anda.'}
            </Empty>
          ) : (
            <ui.Table head={head} rows={rows} />
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ----------------------------------------------------- 1. beranda ta (admin) */
export function BerandaTA({ui, rawRole}) {
  const state = useSection('ringkasan');
  const [detailKind, setDetailKind] = React.useState(null);

  return (
    <Loader state={state}>
      {data => {
        const st = data.stats;
        const profiles = data.profiles || [];
        const hbCount = profiles.filter(p => p.Homebase).length;
        const nonbaseCount = profiles.length - hbCount;
        const sisaP1 = profiles.reduce((n, r) => n + Math.max(0, (r.Kapasitas_P1 || 8) - r.P1), 0);
        const pctLulus = st.total ? (st.lulus / st.total) * 100 : 0;

        return (
          <>
            {data.pengajuan_menunggu > 0 && (
              <div className="flash t1-alert-bar" role="status">
                <span>
                  Ada <b>{num(data.pengajuan_menunggu)} pengajuan judul TA mahasiswa</b> yang menunggu penetapan pembimbing oleh Ketua Jurusan / Admin Prodi.
                </span>
                <a className="btn primary small" href="/ta-rekomendasi">
                  Tetapkan di Rekomendasi Dosen <ui.Icon name="arrow" />
                </a>
              </div>
            )}

            <div className="stats">
              <button
                type="button"
                className="t1-stat-trigger"
                aria-label="Lihat detail daftar dosen kandidat"
                onClick={() => setDetailKind('dosen')}
              >
                <ui.Stat
                  name="Total dosen kandidat"
                  v={num(profiles.length)}
                  icon="users"
                  color="blue"
                  sub={hbCount + ' Homebase TI · ' + nonbaseCount + ' Nonbase · Klik detail'}
                />
              </button>
              <button
                type="button"
                className="t1-stat-trigger"
                aria-label="Lihat detail mahasiswa melewati batas ujian"
                onClick={() => setDetailKind('lewat')}
              >
                <ui.Stat
                  name={rawRole === 'kajur' ? 'Melewati batas ujian' : 'Melewati 90/180 hari'}
                  v={num(st.periksa)}
                  icon="alert"
                  color="red"
                  sub="Perlu verifikasi prodi · Klik detail"
                />
              </button>
              {rawRole === 'kajur' ? (
                <>
                  <button
                    type="button"
                    className="t1-stat-trigger"
                    aria-label="Lihat detail mahasiswa sedang TA"
                    onClick={() => setDetailKind('aktif')}
                  >
                    <ui.Stat
                      name="Mahasiswa sedang TA"
                      v={num(st.aktif)}
                      icon="book"
                      color="gold"
                      sub="Proposal, skripsi, atau TA · Klik detail"
                    />
                  </button>
                  <button
                    type="button"
                    className="t1-stat-trigger"
                    aria-label="Lihat detail total mahasiswa lulus"
                    onClick={() => setDetailKind('lulus')}
                  >
                    <ui.Stat
                      name="Total mahasiswa lulus"
                      v={num(st.lulus)}
                      icon="cap"
                      color="green"
                      sub={pctFmt(pctLulus, 1) + ' dari ' + num(st.total) + ' mahasiswa · Klik detail'}
                    />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="t1-stat-trigger"
                    aria-label="Lihat detail kuota P1 tersisa"
                    onClick={() => setDetailKind('kuota')}
                  >
                    <ui.Stat
                      name="Kuota P1 tersisa"
                      v={num(sisaP1)}
                      icon="check"
                      color="green"
                      sub={
                        'Seragam maks. 8 / semester' +
                        (profiles.some(p => p.P1 > (p.Kapasitas_P1 || 8))
                          ? ' · ' + profiles.filter(p => p.P1 > (p.Kapasitas_P1 || 8)).length + ' dosen OVER'
                          : '') +
                        ' · Klik detail'
                      }
                    />
                  </button>
                  <button
                    type="button"
                    className="t1-stat-trigger"
                    aria-label="Lihat detail jadwal ujian riil"
                    onClick={() => setDetailKind('jadwal')}
                  >
                    <ui.Stat
                      name="Jadwal ujian riil"
                      v={num(data.jadwal_riil_total)}
                      icon="clock"
                      color="gold"
                      sub={num(data.jadwal_total) + ' jadwal otomatis Jumat · Klik detail'}
                    />
                  </button>
                </>
              )}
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

            <RingkasanDetailModal
              kind={detailKind}
              data={data}
              rawRole={rawRole}
              ui={ui}
              onClose={() => setDetailKind(null)}
            />
          </>
        );
      }}
    </Loader>
  );
}

function RejectNoteCallout({actor, note, ui}) {
  return (
    <div className="t1-reject-callout" role="status">
      <span className="t1-reject-callout-icon" aria-hidden="true">
        <ui.Icon name="alert" />
      </span>
      <div className="t1-reject-callout-body">
        <span className="t1-reject-callout-eyebrow">
          Catatan Penolakan · {actor || 'Ketua Jurusan'}
        </span>
        <p className="t1-reject-callout-text">
          {note || 'Silakan revisi judul, abstrak, atau dokumen lampiran Anda sebelum mengajukan kembali.'}
        </p>
      </div>
    </div>
  );
}

function RejectedSubmissionCard({item, ui, onRevise, reviseDisabled = false}) {
  const actor = item.ditetapkan_oleh || 'Ketua Jurusan';
  const hasDocs = !!(item.surat_pa_url || item.surat_kbk_url || item.surat_plagiarisme_url);

  return (
    <article className="t1-sub-item t1-sub-rejected">
      <div className="t1-sub-head">
        <Pill kind="danger">
          {actor === 'Ketua Jurusan' ? 'Ditolak Ketua Jurusan' : 'Ditolak Prodi'}
        </Pill>
        {item.kemiripan_skor != null && (
          <Pill kind={item.kemiripan_skor >= 60 ? 'danger' : 'success'}>
            Kemiripan {num(item.kemiripan_skor, 1)}%
          </Pill>
        )}
        <KbkBadge value={item.kbk_pilihan || item.kbk_prediksi} />
        <small className="t1-sub-date">{dateTimeId(item.updated_at || item.created_at)}</small>
      </div>

      <div className="t1-sub-main-row">
        <b className="t1-sub-title">{item.judul}</b>
        {onRevise && (
          <div className="t1-reject-actions">
            <button
              type="button"
              className="btn primary small t1-reject-cta"
              disabled={reviseDisabled}
              title={
                reviseDisabled
                  ? 'Batalkan pengajuan aktif terlebih dahulu sebelum merevisi pengajuan ini.'
                  : 'Buka pop-up untuk merevisi dan mengirim ulang pengajuan ini'
              }
              onClick={() => onRevise(item)}
            >
              <ui.Icon name="file" /> Revisi Pengajuan
            </button>
          </div>
        )}
      </div>

      <RejectNoteCallout actor={actor} note={item.catatan} ui={ui} />

      {hasDocs && <SuratBadges item={item} ui={ui} />}

      <RiwayatPerubahan items={item.riwayat} collapsible />
    </article>
  );
}

function ReviseSubmissionModal({item, kbkList, csrf, ui, onSuccess, onCancel}) {
  const [judul, setJudul] = React.useState(item.judul || '');
  const [abstrak, setAbstrak] = React.useState(item.abstrak || '');
  const [kbk, setKbk] = React.useState(item.kbk_pilihan || '');
  const [suratPa, setSuratPa] = React.useState(null);
  const [suratKbk, setSuratKbk] = React.useState(null);
  const [suratPlagiarisme, setSuratPlagiarisme] = React.useState(null);
  const suratPaRef = React.useRef(null);
  const suratKbkRef = React.useRef(null);
  const suratPlagiarismeRef = React.useRef(null);
  const [similarity, setSimilarity] = React.useState(null);
  const [similarityBusy, setSimilarityBusy] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    document.addEventListener('keydown', onKey);
    const id = window.setTimeout(() => {
      document.getElementById('t1-revise-judul-' + item.id)?.focus();
    }, 45);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(id);
    };
  }, [busy, item.id, onCancel]);

  function validateAndSetFile(file, setter, ref, label) {
    setError('');
    if (!file) {
      setter(null);
      return;
    }
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!['pdf', 'docx'].includes(ext)) {
      if (ref.current) ref.current.value = '';
      setter(null);
      setError(`Format ${label} hanya mendukung PDF atau DOCX.`);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      if (ref.current) ref.current.value = '';
      setter(null);
      setError(`Ukuran ${label} maksimal 5 MB.`);
      return;
    }
    setter(file);
  }

  async function checkSimilarity() {
    setSimilarityBusy(true);
    setSimilarity(null);
    try {
      const res = await fetch('/api/topik4/kemiripan', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', 'X-CSRF-Token': csrf || ''},
        body: JSON.stringify({judul: judul.trim(), abstrak: abstrak.trim(), top_k: 3}),
      });
      if (!res.ok) throw Error('Pemeriksaan belum tersedia');
      const info = await res.json();
      setSimilarity(info);
    } catch (e) {
      setSimilarity({ringkasan: e.message});
    } finally {
      setSimilarityBusy(false);
    }
  }

  async function submitRevise(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('judul', judul);
      fd.append('abstrak', abstrak);
      fd.append('kbk', kbk);
      if (suratPa) fd.append('surat_pa', suratPa);
      if (suratKbk) fd.append('surat_kbk', suratKbk);
      if (suratPlagiarisme) fd.append('surat_plagiarisme', suratPlagiarisme);
      const r = await fetch('/api/topik1/pengajuan/' + item.id + '/revisi', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {Accept: 'application/json', 'X-CSRF-Token': csrf || ''},
        body: fd,
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal menyimpan revisi pengajuan.');
      onSuccess(out);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="t1-modal-bg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="t1-revise-modal-title"
      onClick={e => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="t1-modal t1-modal-wide">
        <div className="t1-modal-head t1-modal-head-primary">
          <div>
            <h3 id="t1-revise-modal-title">Revisi Pengajuan Tugas Akhir</h3>
            <p>Perbaiki judul, abstrak, KBK, atau dokumen lampiran sesuai catatan penolakan, lalu kirim ulang.</p>
          </div>
          <button
            type="button"
            className="t1-modal-close"
            aria-label="Tutup pop-up revisi"
            disabled={busy}
            onClick={onCancel}
          >
            ×
          </button>
        </div>

        <RejectNoteCallout actor={item.ditetapkan_oleh || 'Ketua Jurusan'} note={item.catatan} ui={ui} />

        <form className="t1-form-stack" onSubmit={submitRevise}>
          <label className="t1-field">
            <span>
              Judul tugas akhir (hasil revisi) <span className="red-text">*</span>
            </span>
            <textarea
              id={'t1-revise-judul-' + item.id}
              required
              rows={3}
              maxLength={300}
              value={judul}
              onChange={e => {
                setJudul(e.target.value);
                setSimilarity(null);
              }}
              placeholder="Perbaiki rencana judul tugas akhir Anda sesuai catatan"
            />
          </label>

          <label className="t1-field">
            <span>
              Abstrak / ringkasan rencana penelitian <span className="muted">(opsional)</span>
            </span>
            <textarea
              rows={3}
              maxLength={5000}
              value={abstrak}
              onChange={e => setAbstrak(e.target.value)}
              placeholder="Perjelas latar belakang, studi kasus, metode, dan data penelitian."
            />
          </label>

          <div className="t1-field">
            <span className="t1-field-label">
              Kelompok bidang keahlian (KBK) <span className="muted">(opsional)</span>
            </span>
            <StyledSelect
              variant="form"
              ariaLabel="Kelompok bidang keahlian (KBK)"
              menuTitle="Pilih KBK"
              value={kbk}
              options={[
                {value: '', label: 'Biarkan sistem mendeteksi otomatis dari judul'},
                ...(kbkList || ['KBJ', 'KCV', 'RPL']).map(k => ({value: k, label: KBK_LABEL[k] || k})),
              ]}
              onChange={setKbk}
            />
          </div>

          <div className="t1-drop-stack">
            <div>
              <FileDropField
                id={'t1-rev-pa-' + item.id}
                label="Dokumen Pengajuan Judul Tugas Akhir"
                required={false}
                file={suratPa}
                inputRef={suratPaRef}
                onFile={f => validateAndSetFile(f, setSuratPa, suratPaRef, 'Dokumen Pengajuan Judul Tugas Akhir')}
                ui={ui}
              />
              {item.has_surat_pa && !suratPa && (
                <small className="t1-existing-file-note">Lampiran sebelumnya sudah tersimpan — unggah baru jika ingin mengganti.</small>
              )}
            </div>
            <div>
              <FileDropField
                id={'t1-rev-kbk-' + item.id}
                label="Dokumen Matriks Tugas Akhir"
                required={false}
                file={suratKbk}
                inputRef={suratKbkRef}
                onFile={f => validateAndSetFile(f, setSuratKbk, suratKbkRef, 'Dokumen Matriks Tugas Akhir')}
                ui={ui}
              />
              {item.has_surat_kbk && !suratKbk && (
                <small className="t1-existing-file-note">Lampiran sebelumnya sudah tersimpan — unggah baru jika ingin mengganti.</small>
              )}
            </div>
            <div>
              <FileDropField
                id={'t1-rev-plag-' + item.id}
                label="Dokumen Kemiripan Judul (Plagiarisme)"
                required={false}
                file={suratPlagiarisme}
                inputRef={suratPlagiarismeRef}
                onFile={f => validateAndSetFile(f, setSuratPlagiarisme, suratPlagiarismeRef, 'Dokumen Kemiripan Judul (Plagiarisme)')}
                ui={ui}
              />
              {item.has_surat_plagiarisme && !suratPlagiarisme && (
                <small className="t1-existing-file-note">Lampiran sebelumnya sudah tersimpan — unggah baru jika ingin mengganti.</small>
              )}
            </div>
          </div>

          <div className="t1-actions">
            <button
              type="button"
              className="btn soft small"
              disabled={similarityBusy || judul.trim().length < 5}
              onClick={checkSimilarity}
            >
              {similarityBusy ? 'Memeriksa…' : 'Periksa Kemiripan Judul'}
            </button>
          </div>

          {similarity && (
            <div className="v71-guide-strip" style={{display: 'grid', gap: 6}}>
              <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap'}}>
                <b>Hasil Pemeriksaan Kemiripan &amp; Keselarasan Riset</b>
                {similarity.status_keseluruhan && (
                  <Pill kind={similarity.status_keseluruhan === 'Aman' ? 'success' : ['Serupa', 'Periksa pembimbing'].includes(similarity.status_keseluruhan) ? 'danger' : 'pending'}>
                    {similarity.status_keseluruhan}
                  </Pill>
                )}
              </div>
              <span>{similarity.ringkasan || similarity.summary || 'Pemeriksaan selesai.'}</span>
            </div>
          )}

          {error && <div className="error" role="alert">{error}</div>}

          <div className="t1-actions t1-modal-footer">
            <button type="submit" className="btn primary" disabled={busy || !judul.trim()}>
              {busy ? (
                <>
                  <span className="v61-spinner" aria-hidden="true" /> Mengirim revisi…
                </>
              ) : (
                <>
                  <ui.Icon name="arrow" /> Kirim Revisi Pengajuan
                </>
              )}
            </button>
            <button type="button" className="btn soft" disabled={busy} onClick={onCancel}>
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------------------------- 2. status ta (mahasiswa) */
export function StatusSaya({app, d, ui}) {
  const state = useSection('status');
  const [livePengajuan, setLivePengajuan] = React.useState(null);
  const [stageBusy, setStageBusy] = React.useState(null);
  const [revisingId, setRevisingId] = React.useState(null);
  const [stageMsg, setStageMsg] = React.useState('');
  const [stageErr, setStageErr] = React.useState('');

  React.useEffect(() => {
    if (state.data?.pengajuan) setLivePengajuan(state.data.pengajuan);
  }, [state.data]);

  async function advanceStageStatus(item) {
    setStageBusy(item.id);
    setStageMsg('');
    setStageErr('');
    try {
      const r = await fetch('/api/topik1/pengajuan/' + item.id + '/tahap-berikutnya', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
        body: '{}',
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal memperbarui tahap pengajuan.');
      if (out.items) setLivePengajuan(out.items);
      setStageMsg('Tahap pengajuan berhasil dilanjutkan ke ' + (out.item?.tahap_pengajuan || item.tahap_berikutnya) + '.');
    } catch (err) {
      setStageErr(err.message);
    } finally {
      setStageBusy(null);
    }
  }

  async function doCancelStatusItem(pid) {
    setStageMsg('');
    setStageErr('');
    try {
      const r = await fetch('/api/topik1/pengajuan/' + pid + '/batal', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
        body: '{}',
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal membatalkan pengajuan.');
      if (out.items) setLivePengajuan(out.items);
      setStageMsg('Pengajuan judul dibatalkan.');
    } catch (err) {
      setStageErr(err.message);
    }
  }

  function cancelStatusItem(pid) {
    if (app?.askConfirm) {
      app.askConfirm('Batalkan pengajuan judul TA ini? Anda dapat mengajukan judul baru setelah dibatalkan.', () => doCancelStatusItem(pid));
    } else if (window.confirm('Batalkan pengajuan judul ini?')) {
      doCancelStatusItem(pid);
    }
  }

  return (
    <Loader state={state}>
      {data => {
        const pengajuanList = livePengajuan ?? data.pengajuan ?? [];
        const hasActiveSub = pengajuanList.some(x => x.status !== 'Ditolak');
        const kbkList = data.kbk || ['KBJ', 'KCV', 'RPL'];
        const revisingItem = pengajuanList.find(x => x.id === revisingId && x.status === 'Ditolak') || null;

        const riwayatCard = (
          <>
            <ui.Card
              title={<><ui.Icon name="book" /> Riwayat &amp; Status Pengajuan Saya</>}
              sub={pengajuanList.length ? num(pengajuanList.length) + ' pengajuan tercatat' : 'Belum ada judul yang diajukan'}
              action={
                <a className="btn primary small" href="/ta-pengajuan">
                  <ui.Icon name="file" /> Ajukan Judul TA
                </a>
              }
            >
              {stageErr && <div className="error t1-mb" role="alert">{stageErr}</div>}
              {stageMsg && <div className="flash t1-mb" role="status">{stageMsg}</div>}
              {pengajuanList.length === 0 ? (
                <Empty ui={ui} icon="file" title="Belum ada pengajuan judul">
                  Anda belum mengirim pengajuan judul TA. Klik tombol <b>Ajukan Judul TA</b> di atas untuk mulai mengajukan.
                </Empty>
              ) : (
                <div className="t1-sub-list">
                  {pengajuanList.map(item => {
                    const rejected = item.status === 'Ditolak';
                    if (rejected) {
                      return (
                        <RejectedSubmissionCard
                          key={item.id}
                          item={item}
                          ui={ui}
                          reviseDisabled={hasActiveSub}
                          onRevise={it => {
                            setRevisingId(it.id);
                            setStageMsg('');
                            setStageErr('');
                          }}
                        />
                      );
                    }
                    return (
                      <article className="t1-sub-item" key={item.id}>
                        <div className="t1-sub-head">
                          <Pill kind={item.status === 'Ditetapkan' ? 'success' : 'pending'}>
                            {item.status === 'Ditetapkan'
                              ? 'Pembimbing Ditetapkan'
                              : 'Menunggu Penetapan Kajur'}
                          </Pill>
                          {item.direvisi && (
                            <Pill kind="pending">Revisi ke-{item.jumlah_revisi}</Pill>
                          )}
                          {item.kemiripan_skor != null && (
                            <Pill kind={item.kemiripan_skor >= 60 ? 'danger' : 'success'}>
                              Kemiripan {num(item.kemiripan_skor, 1)}%
                            </Pill>
                          )}
                          {item.acc_pembimbing && <Pill kind="success">ACC Ujian ✓</Pill>}
                          {item.diubah && <Pill kind="pending">Diperbarui {item.jumlah_perubahan}x</Pill>}
                          <KbkBadge value={item.kbk_pilihan || item.kbk_prediksi} />
                          <small className="t1-sub-date">{dateTimeId(item.updated_at || item.created_at)}</small>
                        </div>
                        <b className="t1-sub-title">{item.judul}</b>
                        {item.abstrak && <p className="muted t1-sub-abs">{item.abstrak}</p>}
                        <div className="t1-stage-hero-inline">
                          <TahapPengajuanStrip stage={item.tahap_pengajuan || 'Pengajuan Judul'} />
                          {item.tahap_berikutnya ? (
                            <button
                              type="button"
                              className="btn primary t1-stage-cta"
                              disabled={stageBusy === item.id || item.status !== 'Ditetapkan'}
                              title={
                                item.status !== 'Ditetapkan'
                                  ? 'Tombol aktif setelah Pembimbing 1 & 2 ditetapkan oleh Ketua Jurusan / Prodi.'
                                  : 'Lanjutkan ke tahap ' + item.tahap_berikutnya
                              }
                              onClick={() => advanceStageStatus(item)}
                            >
                              <ui.Icon name="arrow" />{' '}
                              {stageBusy === item.id ? 'Memproses…' : 'Lanjut ke ' + item.tahap_berikutnya}
                            </button>
                          ) : (
                            <span className="t1-stage-done-badge">
                              <ui.Icon name="check" /> Tahap Sidang Komisi
                            </span>
                          )}
                        </div>
                        {item.status === 'Ditetapkan' && (item.p1_nama || item.p2_nama) && (
                          <TimDosenGrid p1={item.p1_nama} p2={item.p2_nama} pengujiList={item.penguji_list} />
                        )}
                        <SuratBadges item={item} ui={ui} />
                        {item.status === 'Ditetapkan' ? (
                          <>
                            {(!item.penguji_list || item.penguji_list.length === 0) && (
                              <small className="muted">Tim penguji belum ditetapkan — akan ditambahkan Prodi setelah pembimbing menyetujui kelayakan ujian.</small>
                            )}
                            <small>
                              Ditetapkan oleh {item.ditetapkan_oleh} ({dateTimeId(item.updated_at)})
                              {item.catatan ? ' · Catatan: ' + item.catatan : ''}
                            </small>
                          </>
                        ) : (
                          <>
                            <small className="muted">
                              Pengajuan judul Anda sedang menunggu penetapan Pembimbing 1 &amp; 2 oleh Ketua Jurusan / Prodi. Nama pembimbing akan tampil setelah ditetapkan, dan Tim Penguji menyusul menjelang ujian.
                            </small>
                            <div className="t1-actions t1-mt-sm">
                              <button type="button" className="btn soft small" onClick={() => cancelStatusItem(item.id)}>
                                Batalkan pengajuan
                              </button>
                            </div>
                          </>
                        )}
                        <RiwayatPerubahan items={item.riwayat} collapsible />
                      </article>
                    );
                  })}
                </div>
              )}
            </ui.Card>

            {revisingItem && (
              <ReviseSubmissionModal
                item={revisingItem}
                kbkList={kbkList}
                csrf={d?.csrf || ''}
                ui={ui}
                onCancel={() => setRevisingId(null)}
                onSuccess={out => {
                  if (out.items) setLivePengajuan(out.items);
                  setRevisingId(null);
                  setStageErr('');
                  setStageMsg(
                    'Revisi pengajuan TA berhasil dikirim! Menunggu penetapan Pembimbing 1 & 2 oleh Ketua Jurusan / Prodi.'
                  );
                }}
              />
            )}
          </>
        );

        if (!data.found) {
          return (
            <>
              {riwayatCard}
              {pengajuanList.length === 0 && (
                <ui.Card title={<><ui.Icon name="book" /> Status TA Saya</>}>
                  <Empty ui={ui} icon="book" title="Belum ada data TA">
                    Data tugas akhir untuk NIM Anda belum tercatat pada data monitoring. Hubungi admin program studi jika Anda sudah mulai mengajukan judul.
                  </Empty>
                </ui.Card>
              )}
            </>
          );
        }
        const r = data.row;
        const now = stepIndex(r.tahap);
        const sisa = r.sisa_hari;
        const latestApprovedSub = pengajuanList.find(x => x.status === 'Ditetapkan');
        const p1Display = latestApprovedSub?.p1_nama || (dash(r.P1) !== '—' ? r.P1 : '');
        const p2Display = latestApprovedSub?.p2_nama || (dash(r.P2) !== '—' ? r.P2 : '');
        const pengujiDisplay = latestApprovedSub?.penguji_nama || '';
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

            {riwayatCard}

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

export function PengajuanJudul({app, d, ui}) {
  const state = useSection('pengajuan');
  const [items, setItems] = React.useState(null);
  const [similarity,setSimilarity]=React.useState(null);
  const [similarityBusy,setSimilarityBusy]=React.useState(false);
  const checkTitle=async()=>{
    setSimilarityBusy(true);setSimilarity(null);
    try{const res=await fetch('/api/topik4/kemiripan',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':d.csrf||''},body:JSON.stringify({judul:judul.trim(),abstrak:abstrak.trim(),top_k:3})});if(!res.ok)throw Error('Pemeriksaan belum tersedia');const info=await res.json();setSimilarity(info)}
    catch(e){setSimilarity({ringkasan:e.message})}finally{setSimilarityBusy(false)}
  };
  const getInitialJudul = () => {
    if (d.query?.judul) return d.query.judul;
    if (typeof window !== 'undefined' && window.location?.search) {
      return new URLSearchParams(window.location.search).get('judul') || '';
    }
    return '';
  };
  const [judul, setJudul] = React.useState(getInitialJudul);
  const [abstrak, setAbstrak] = React.useState('');
  const [kbk, setKbk] = React.useState('');
  const [suratPa, setSuratPa] = React.useState(null);
  const [suratKbk, setSuratKbk] = React.useState(null);
  const [suratPlagiarisme, setSuratPlagiarisme] = React.useState(null);
  const suratPaRef = React.useRef(null);
  const suratKbkRef = React.useRef(null);
  const suratPlagiarismeRef = React.useRef(null);
  const [busy, setBusy] = React.useState(false);
  const [stageBusyId, setStageBusyId] = React.useState(null);
  const [stageNotice, setStageNotice] = React.useState('');
  const [stageError, setStageError] = React.useState('');
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');

  React.useEffect(() => {
    const qJudul =
      d.query?.judul ||
      (typeof window !== 'undefined' && window.location?.search
        ? new URLSearchParams(window.location.search).get('judul') || ''
        : '');
    if (qJudul) setJudul(qJudul);
  }, [d.query?.judul]);

  React.useEffect(() => {
    if (state.data?.items) setItems(state.data.items);
  }, [state.data]);

  function validateAndSetFile(file, setter, ref, label) {
    setError('');
    if (!file) {
      setter(null);
      return;
    }
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!['pdf', 'docx'].includes(ext)) {
      if (ref.current) ref.current.value = '';
      setter(null);
      setError(`Format ${label} hanya mendukung PDF atau DOCX.`);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      if (ref.current) ref.current.value = '';
      setter(null);
      setError(`Ukuran ${label} maksimal 5 MB.`);
      return;
    }
    setter(file);
  }

  function clearFiles() {
    setSuratPa(null);
    setSuratKbk(null);
    setSuratPlagiarisme(null);
    if (suratPaRef.current) suratPaRef.current.value = '';
    if (suratKbkRef.current) suratKbkRef.current.value = '';
    if (suratPlagiarismeRef.current) suratPlagiarismeRef.current.value = '';
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('judul', judul);
      fd.append('abstrak', abstrak);
      fd.append('kbk', kbk);
      if (suratPa) fd.append('surat_pa', suratPa);
      if (suratKbk) fd.append('surat_kbk', suratKbk);
      if (suratPlagiarisme) fd.append('surat_plagiarisme', suratPlagiarisme);
      const r = await fetch('/api/topik1/pengajuan', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {Accept: 'application/json', 'X-CSRF-Token': d.csrf},
        body: fd,
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal mengajukan judul.');
      setItems(out.items || []);
      setJudul('');
      setAbstrak('');
      setKbk('');
      clearFiles();
      setNotice(
        suratPa || suratKbk || suratPlagiarisme
          ? 'Judul & dokumen TA berhasil diajukan! Menunggu penetapan Pembimbing 1 & 2 oleh Ketua Jurusan / Prodi (Tim Penguji menyusul menjelang ujian).'
          : 'Judul TA berhasil diajukan! Menunggu penetapan Pembimbing 1 & 2 oleh Ketua Jurusan / Prodi (Tim Penguji menyusul menjelang ujian).'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function advanceStage(item) {
    setStageBusyId(item.id);
    setStageError('');
    setStageNotice('');
    try {
      const r = await fetch('/api/topik1/pengajuan/' + item.id + '/tahap-berikutnya', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
        body: '{}',
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal melanjutkan tahap pengajuan.');
      setItems(out.items || []);
      setStageNotice('Tahap pengajuan berhasil dilanjutkan ke ' + (out.item?.tahap_pengajuan || item.tahap_berikutnya) + '.');
    } catch (err) {
      setStageError(err.message);
    } finally {
      setStageBusyId(null);
    }
  }

  return (
    <Loader state={state}>
      {data => {
        const list = items ?? data.items ?? [];
        const activeSub = list.find(x => x.status !== 'Ditolak');
        return (
          <>
            {activeSub && (
              <section className="card v6-card t1-stage-hero" aria-label="Progres tahap pengajuan TA">
                <div className="t1-stage-hero-main">
                  <div className="t1-stage-hero-copy">
                    <span className="t1-stage-eyebrow">PROGRES TAHAP TUGAS AKHIR</span>
                    <h3>{activeSub.judul}</h3>
                    <TahapPengajuanStrip stage={activeSub.tahap_pengajuan || 'Pengajuan Judul'} />
                  </div>
                  <div className="t1-stage-hero-action t1-actions">
                    {activeSub.tahap_berikutnya ? (
                      <button
                        type="button"
                        className="btn primary t1-stage-cta"
                        disabled={stageBusyId === activeSub.id || activeSub.status !== 'Ditetapkan'}
                        title={
                          activeSub.status !== 'Ditetapkan'
                            ? 'Tombol aktif setelah Pembimbing 1 & 2 ditetapkan oleh Ketua Jurusan / Prodi.'
                            : 'Lanjutkan ke tahap ' + activeSub.tahap_berikutnya
                        }
                        onClick={() => advanceStage(activeSub)}
                      >
                        <ui.Icon name="arrow" />{' '}
                        {stageBusyId === activeSub.id ? 'Memproses…' : 'Lanjut ke ' + activeSub.tahap_berikutnya}
                      </button>
                    ) : (
                      <span className="t1-stage-done-badge">
                        <ui.Icon name="check" /> Tahap Sidang Komisi
                      </span>
                    )}
                    <a className="btn soft" href="/ta-status">
                      <ui.Icon name="book" /> Cek Status TA
                    </a>
                  </div>
                </div>
                {stageNotice && <div className="flash t1-mt-sm" role="status">{stageNotice}</div>}
                {stageError && <div className="error t1-mt-sm" role="alert">{stageError}</div>}
              </section>
            )}

            <ui.Card
              title={<><ui.Icon name="file" /> Formulir Pengajuan Judul TA</>}
              sub="Isi rencana judul, abstrak singkat, serta lampiran Dokumen Pengajuan Judul Tugas Akhir, Dokumen Matriks Tugas Akhir, dan Dokumen Kemiripan Judul (Plagiarisme) (PDF/DOCX, opsional)."
              action={
                <div className="t1-row-actions">
                  <a className="btn soft small" href="/ta-status">
                    <ui.Icon name="book" /> Cek Status Tugas Akhir <ui.Icon name="arrow" />
                  </a>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setJudul('');
                      setAbstrak('');
                      setKbk('');
                      clearFiles();
                      setError('');
                      setNotice('');
                    }}
                  >
                    Atur ulang
                  </button>
                </div>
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
                    name="abstrak"
                    rows={4}
                    maxLength={5000}
                    placeholder="Jelaskan singkat latar belakang, metode, dan data yang direncanakan."
                    value={abstrak}
                    onChange={e => setAbstrak(e.target.value)}
                  />
                </label>

                <div className="t1-field">
                  <span className="t1-field-label">
                    Kelompok bidang keahlian (KBK) <span className="muted">(opsional)</span>
                  </span>
                  <StyledSelect
                    variant="form"
                    ariaLabel="Kelompok bidang keahlian (KBK)"
                    menuTitle="Pilih KBK"
                    value={kbk}
                    options={[
                      {value: '', label: 'Biarkan sistem mendeteksi otomatis dari judul'},
                      ...(data.kbk || []).map(k => ({value: k, label: KBK_LABEL[k] || k})),
                    ]}
                    onChange={setKbk}
                  />
                </div>

                <div className="t1-drop-stack">
                  <FileDropField
                    id="t1-mhs-surat-pa"
                    label="Dokumen Pengajuan Judul Tugas Akhir"
                    required={false}
                    file={suratPa}
                    inputRef={suratPaRef}
                    onFile={f => validateAndSetFile(f, setSuratPa, suratPaRef, 'Dokumen Pengajuan Judul Tugas Akhir')}
                    ui={ui}
                  />
                  <FileDropField
                    id="t1-mhs-surat-kbk"
                    label="Dokumen Matriks Tugas Akhir"
                    required={false}
                    file={suratKbk}
                    inputRef={suratKbkRef}
                    onFile={f => validateAndSetFile(f, setSuratKbk, suratKbkRef, 'Dokumen Matriks Tugas Akhir')}
                    ui={ui}
                  />
                  <FileDropField
                    id="t1-mhs-surat-plagiarisme"
                    label="Dokumen Kemiripan Judul (Plagiarisme)"
                    required={false}
                    file={suratPlagiarisme}
                    inputRef={suratPlagiarismeRef}
                    onFile={f => validateAndSetFile(f, setSuratPlagiarisme, suratPlagiarismeRef, 'Dokumen Kemiripan Judul (Plagiarisme)')}
                    ui={ui}
                  />
                </div>

                <button type="button" className="btn soft" disabled={similarityBusy||judul.trim().length<5} onClick={checkTitle}>{similarityBusy?'Memeriksa…':'Periksa Kemiripan Judul'}</button>
                {similarity&&<div className="v71-guide-strip" style={{display:'grid',gap:6}}>
                 <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}>
                  <b>Hasil Pemeriksaan Kemiripan &amp; Keselarasan Riset</b>
                  {similarity.status_keseluruhan&&<Pill kind={similarity.status_keseluruhan==='Aman'?'success':['Serupa','Periksa pembimbing'].includes(similarity.status_keseluruhan)?'danger':'pending'}>{similarity.status_keseluruhan}</Pill>}
                 </div>
                 <span>{similarity.ringkasan||similarity.summary||'Pemeriksaan selesai.'}</span>
                 {similarity.roadmap_status?.label&&<small>Keselarasan Roadmap: <b>{similarity.roadmap_status.label}</b> ({similarity.roadmap_status.skor_persen??0}%)</small>}
                 <div><a className="btn soft small" href={'/cek-kemiripan?judul='+encodeURIComponent(judul)}>Lihat Detail 5 Judul Pembanding →</a></div>
                </div>}
                {error && <div className="error" role="alert">{error}</div>}
                {notice && (
                  <div className="flash t1-alert-bar" role="status">
                    <span>{notice}</span>
                    <a className="btn soft small" href="/ta-status">
                      Cek Status Tugas Akhir <ui.Icon name="arrow" />
                    </a>
                  </div>
                )}

                <div className="t1-actions">
                  <button className="btn primary" disabled={busy}>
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
                  <a className="btn soft" href="/ta-status">
                    <ui.Icon name="book" /> Cek Status Tugas Akhir
                  </a>
                </div>
              </form>
            </ui.Card>

            <NoteStrip ui={ui}>
              Alur penetapan berjalan 2 tahap: (1) setelah judul diajukan, Ketua Jurusan / Prodi meninjau rekomendasi dan menetapkan Pembimbing 1 &amp; 2 (belum tampil di akun Anda sampai ditetapkan); (2) Tim Penguji menyusul menjelang ujian proposal. Pantau seluruh riwayat dan status pengajuan Anda melalui tombol <b>Cek Status Tugas Akhir</b>.
            </NoteStrip>
          </>
        );
      }}
    </Loader>
  );
}

/* ------------------------------------------ 2c. tugas akhir (role dosen) */
export function TugasAkhirDosen({d, ui}) {
  const state = useSection('dosen-ta');
  const [tab, setTab] = React.useState('semua');
  const [q, setQ] = React.useState('');
  const [angkatanF, setAngkatanF] = React.useState('');
  const [peranF, setPeranF] = React.useState('');
  const [tahapF, setTahapF] = React.useState('');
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
    setAngkatanF('');
    setPeranF('');
    setTahapF('');
    setPage(1);
  };

  return (
    <Loader state={state}>
      {data => {
        const s = data.summary;
        const items = data.items || [];
        const pengajuan = livePengajuan ?? data.pengajuan ?? [];
        const angkatanOpts = [...new Set(items.map(r => String(r.angkatan || '').trim()).filter(Boolean))].sort((a, b) => b.localeCompare(a));
        const tahapOpts = [...new Set(items.map(r => String(r.tahap || '').trim()).filter(Boolean))].sort();
        const shown = items.filter(r => {
          if (angkatanF && String(r.angkatan || '').trim() !== angkatanF) return false;
          if (peranF && !r.peran.includes(peranF)) return false;
          if (tahapF === '__aktif' && r.tahap === 'Wisuda') return false;
          if (tahapF === '__lulus' && r.tahap !== 'Wisuda') return false;
          if (tahapF.startsWith('tahap:') && String(r.tahap || '').trim() !== tahapF.slice(6)) return false;
          if (!q.trim()) return true;
          const ql = q.trim().toLowerCase();
          return [r.nama, r.nim, r.judul, r.p1, r.p2, r.penguji, r.tahap, r.angkatan, r.peran.join(' ')].some(v =>
            String(v ?? '')
              .toLowerCase()
              .includes(ql)
          );
        });
        const hasFilter = !!(q || angkatanF || peranF || tahapF);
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
              sub="Jumlah tugas akhir aktif dibanding kuota semester (maks. 8 P1, 8 P2, 8 Penguji). Jika melebihi kuota diberi tanda OVER dan otomatis berkurang saat mahasiswa lulus."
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
                title={<><ui.Icon name="file" /> Bimbingan &amp; Pengujian Judul TA Disahkan Prodi</>}
                sub="Daftar judul tugas akhir yang sudah diseleksi &amp; ditetapkan Prodi di mana Anda bertugas sebagai Pembimbing 1, Pendamping (P2), atau Penguji."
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
                        <SuratBadges item={item} ui={ui} />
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
                <div className="filterbar t1-search-row">
                  <label className="v71-search-field">
                    <span>Pencarian mahasiswa</span>
                    <div className="v71-search-input">
                      <ui.Icon name="search" />
                      <input
                        name="ta_dosen_q"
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
                  {hasFilter && (
                    <button type="button" className="btn soft" onClick={reset}>
                      Reset filter
                    </button>
                  )}
                </div>

                <ui.Table
                  head={[
                    'Mahasiswa / NIM',
                    <ColumnFilter
                      label="Angkatan"
                      value={angkatanF}
                      onChange={v => {
                        setAngkatanF(v);
                        setPage(1);
                      }}
                      options={angkatanOpts}
                      allLabel="Semua angkatan"
                    />,
                    <ColumnFilter
                      label="Peran Anda"
                      value={peranF}
                      onChange={v => {
                        setPeranF(v);
                        setPage(1);
                      }}
                      options={[
                        ['Pembimbing 1', 'Pembimbing 1', num(s.total_p1_tercatat)],
                        ['Pembimbing 2', 'Pembimbing 2', num(s.total_p2_tercatat)],
                        ['Penguji', 'Penguji', num(s.total_penguji_tercatat)],
                      ]}
                      activeText={peranF === 'Pembimbing 1' ? 'P1' : peranF === 'Pembimbing 2' ? 'P2' : peranF}
                      allLabel="Semua peran"
                    />,
                    <ColumnFilter
                      label="Tahap / Status"
                      value={tahapF}
                      onChange={v => {
                        setTahapF(v);
                        setPage(1);
                      }}
                      options={[
                        ['__aktif', 'Aktif / Belum Lulus', num(s.total_aktif)],
                        ['__lulus', 'Sudah Wisuda', num(s.lulus)],
                        ...tahapOpts.map(t => ['tahap:' + t, 'Tahap: ' + t]),
                      ]}
                      activeText={
                        tahapF === '__aktif'
                          ? 'Aktif'
                          : tahapF === '__lulus'
                            ? 'Wisuda'
                            : tahapF.startsWith('tahap:')
                              ? tahapF.slice(6)
                              : ''
                      }
                      allLabel="Semua tahap & status"
                    />,
                    'Pembimbing 1',
                    'Pembimbing 2',
                    'Penguji',
                    'Aksi',
                  ]}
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
