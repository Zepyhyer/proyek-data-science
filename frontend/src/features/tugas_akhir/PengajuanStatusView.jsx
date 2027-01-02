import React from 'react';
import { createPortal } from 'react-dom';
import {
  ColumnFilter,
  Empty,
  FileDropField,
  KBK_LABEL,
  KbkBadge,
  KomisiDocsChecklist,
  KomisiDocsModal,
  Loader,
  NoteStrip,
  NotesCard,
  OverTag,
  PAGE,
  Pagination,
  PengujiEyeButton,
  Person,
  Pill,
  ProposalDocsChecklist,
  ProposalDocsModal,
  RiwayatPerubahan,
  SkripsiDocsChecklist,
  SkripsiDocsModal,
  StyledSelect,
  SuratBadges,
  TahapPengajuanStrip,
  TimDosenGrid,
  YudisiumDocsChecklist,
  YudisiumDocsModal,
  dash,
  dateTimeId,
  downloadCsv,
  initials,
  kategoriKind,
  matchPhoneQuery,
  notifySuccess,
  num,
  pctFmt,
  stepIndex,
  useSection,
} from './TugasAkhirShared.jsx';

function toWhatsAppNumber(rawHp) {
  const digits = String(rawHp || '').replace(/\D+/g, '');
  if (!digits || digits.length < 9 || digits.length > 15) return '';
  if (digits.startsWith('62')) return digits.length >= 10 ? digits : '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

function buildTaWarningWhatsAppUrl(r) {
  const waNum = toWhatsAppNumber(r?.hp);
  if (!waNum) return '';
  const nama = String(r.nama || '').trim() || 'Mahasiswa';
  const nim = String(r.nim || '').trim();
  const tahap = String(r.tahap || 'Proposal').trim();
  const isBelumProp = tahap.toLowerCase() === 'belum proposal';
  const hariTxt = r.hari_n != null ? `${Math.round(Number(r.hari_n))} hari` : 'melebihi batas waktu';

  const intro = isBelumProp
    ? `Kami dari Jurusan Teknik Informatika, Fakultas Teknik Universitas Halu Oleo menginformasikan bahwa berdasarkan data monitoring Tugas Akhir, progres TA Anda pada tahap ${tahap} telah berjalan selama ${hariTxt} dan telah melewati batas waktu pengerjaan (maksimal 90 hari untuk melaksanakan Ujian Proposal).`
    : `Kami dari Jurusan Teknik Informatika, Fakultas Teknik Universitas Halu Oleo menginformasikan bahwa berdasarkan data monitoring Tugas Akhir, progres TA Anda pada tahap ${tahap} telah berjalan selama ${hariTxt} dan telah melewati batas waktu pengerjaan (maksimal 180 hari dari Proposal ke Skripsi).`;

  const lines = [
    `Assalamu'alaikum warahmatullahi wabarakatuh / Selamat pagi/siang, ${nama}${nim ? ` (${nim})` : ''}.`,
    '',
    intro,
  ];
  const pems = [];
  if (r.P1) pems.push(`• Pembimbing 1: ${r.P1}`);
  if (r.P2) pems.push(`• Pembimbing 2: ${r.P2}`);
  if (pems.length) {
    lines.push('', ...pems);
  }
  lines.push(
    '',
    'Mohon segera menghubungi dosen pembimbing Anda untuk melaporkan progres terkini dan menjadwalkan tindak lanjut penyelesaian Tugas Akhir. Jika ada kendala yang dihadapi, silakan segera berkoordinasi dengan Jurusan atau Dosen Pembimbing.',
    '',
    'Terima kasih atas perhatiannya.',
    '',
    'TTD',
    'Ketua Jurusan Teknik Informatika FT UHO'
  );
  return `https://wa.me/${waNum}?text=${encodeURIComponent(lines.join('\n'))}`;
}

function WhatsAppIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.52 3.48A11.82 11.82 0 0 0 12.05 0C5.49 0 .16 5.33.16 11.89c0 2.1.55 4.14 1.59 5.95L0 24l6.33-1.66a11.85 11.85 0 0 0 5.72 1.46h.01c6.56 0 11.89-5.33 11.89-11.89 0-3.18-1.24-6.16-3.43-8.43Zm-8.47 18.3h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.84 9.84 0 0 1-1.51-5.25c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.88-9.89 9.88Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
    </svg>
  );
}

/* ----------------------------------------------------- 1. beranda ta (admin) */
export function BerandaTA({app, ui, rawRole}) {
  const state = useSection('ringkasan');
  const currentYear = String(new Date().getFullYear());

  const goTo = path => {
    if (app?.go) app.go(path);
    else window.location.href = path;
  };

  return (
    <Loader state={state}>
      {data => {
        const st = data.stats;
        const profiles = data.profiles || [];
        const hbCount = profiles.filter(p => p.Homebase).length;
        const nonbaseCount = profiles.length - hbCount;
        const sisaP1 = profiles.reduce((n, r) => n + Math.max(0, (r.Kapasitas_P1 || 8) - r.P1), 0);
        const lulusTahunIni = Number((st.lulus_per_tahun || {})[currentYear] || 0);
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
                aria-label="Buka halaman daftar dosen kandidat dan beban"
                onClick={() => goTo('/ta-beban')}
              >
                <ui.Stat
                  name="Total dosen kandidat"
                  v={num(profiles.length)}
                  icon="users"
                  color="blue"
                  sub={hbCount + ' Homebase TI · ' + nonbaseCount + ' Nonbase'}
                />
              </button>
              <button
                type="button"
                className="t1-stat-trigger"
                aria-label="Buka monitoring mahasiswa melewati batas ujian"
                onClick={() => goTo('/ta-monitoring?kategori=' + encodeURIComponent('Melewati Batas'))}
              >
                <ui.Stat
                  name={['admin', 'kajur'].includes(rawRole) ? 'Melewati batas ujian' : 'Melewati batas waktu'}
                  v={num(st.periksa)}
                  icon="alert"
                  color="red"
                  sub="Lewat batas waktu pengerjaan"
                />
              </button>
              {['admin', 'kajur'].includes(rawRole) ? (
                <>
                  <button
                    type="button"
                    className="t1-stat-trigger"
                    aria-label="Buka monitoring mahasiswa sedang TA"
                    onClick={() => goTo('/ta-monitoring?fokus=aktif')}
                  >
                    <ui.Stat
                      name="Mahasiswa sedang TA"
                      v={num(st.aktif)}
                      icon="book"
                      color="gold"
                      sub="Mahasiswa aktif menyusun TA"
                    />
                  </button>
                  <button
                    type="button"
                    className="t1-stat-trigger"
                    aria-label={'Buka rekap lulusan per dosen tahun ' + currentYear}
                    onClick={() => goTo('/ta-beban')}
                  >
                    <ui.Stat
                      name={'Total Mahasiswa Lulus Tahun ' + currentYear}
                      v={num(lulusTahunIni)}
                      icon="cap"
                      color="green"
                    />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="t1-stat-trigger"
                    aria-label="Buka halaman kuota dan beban dosen"
                    onClick={() => goTo('/ta-beban')}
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
                          : '')
                      }
                    />
                  </button>
                  <button
                    type="button"
                    className="t1-stat-trigger"
                    aria-label="Buka halaman jadwal ujian"
                    onClick={() => goTo('/ta-jadwal')}
                  >
                    <ui.Stat
                      name="Jadwal ujian"
                      v={num(data.jadwal_riil_total)}
                      icon="clock"
                      color="gold"
                      sub="Khusus hari Jumat (Pagi · Siang · Sore)"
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
                head={['Mahasiswa / NIM', 'Angkatan', 'Tahap', 'Lama Pengerjaan', 'Status Durasi', 'Hubungi']}
                rows={data.top_lewat.map(r => {
                  const isOrange = r.lewat_batas_tone === 'warning' || (r.lewat_batas && r.tahap === 'Belum Proposal');
                  const waHref = buildTaWarningWhatsAppUrl(r);
                  return [
                    <Person name={r.nama} sub={r.nim} />,
                    r.angkatan,
                    r.tahap,
                    <span className={(isOrange ? 't1-orange-text' : 'red-text') + ' t1-strong'}>
                      {num(r.hari_n)} hari
                    </span>,
                    <Pill kind={kategoriKind(r.kategori, r.lewat_batas, r.tahap, r.lewat_batas_tone)}>
                      {r.kategori}
                    </Pill>,
                    waHref ? (
                      <a
                        className="t1-wa-btn"
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Hubungi ${r.nama} via WhatsApp (${r.hp})`}
                        aria-label={`Hubungi ${r.nama} via WhatsApp`}
                      >
                        <WhatsAppIcon />
                      </a>
                    ) : null,
                  ];
                })}
              />
            </ui.Card>

            <NotesCard items={data.catatan} ui={ui} />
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
  const [liveRow, setLiveRow] = React.useState(null);
  const [stageBusy, setStageBusy] = React.useState(null);
  const [jadwalBusy, setJadwalBusy] = React.useState(null);
  const [revisingId, setRevisingId] = React.useState(null);
  const [proposalModal, setProposalModal] = React.useState(null);
  const [komisiModal, setKomisiModal] = React.useState(null);
  const [skripsiModal, setSkripsiModal] = React.useState(null);
  const [yudisiumModal, setYudisiumModal] = React.useState(null);
  const [stageMsg, setStageMsg] = React.useState('');
  const [stageErr, setStageErr] = React.useState('');

  React.useEffect(() => {
    if (state.data?.pengajuan) setLivePengajuan(state.data.pengajuan);
    if (state.data?.row !== undefined) setLiveRow(state.data.row);
  }, [state.data]);

  async function advanceStageStatus(item) {
    if (item.tahap_berikutnya === 'Pengajuan Proposal') {
      setStageMsg('');
      setStageErr('');
      setProposalModal({itemId: item.id, mode: 'advance'});
      return;
    }
    if (item.tahap_berikutnya === 'Sidang Komisi') {
      setStageMsg('');
      setStageErr('');
      setKomisiModal({itemId: item.id, mode: 'advance'});
      return;
    }
    if (item.tahap_berikutnya === 'Ujian Skripsi') {
      setStageMsg('');
      setStageErr('');
      setSkripsiModal({itemId: item.id, mode: 'advance'});
      return;
    }
    if (item.tahap_berikutnya === 'Yudisium / Kelulusan') {
      setStageMsg('');
      setStageErr('');
      setYudisiumModal({itemId: item.id, mode: 'advance'});
      return;
    }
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
      if (out.row) setLiveRow(out.row);
      const msg =
        out.item?.tahap_pengajuan === 'Sidang Komisi'
          ? 'Tahap pengajuan berhasil dilanjutkan ke Sidang Komisi (batas waktu pengerjaan: 180 hari).'
          : 'Tahap pengajuan berhasil dilanjutkan ke ' + (out.item?.tahap_pengajuan || item.tahap_berikutnya) + '.';
      setStageMsg(msg);
      notifySuccess('Tahap Berhasil Dilanjutkan', msg);
    } catch (err) {
      setStageErr(err.message);
    } finally {
      setStageBusy(null);
    }
  }

  async function requestExamScheduleStatus(item) {
    setJadwalBusy(item.id);
    setStageMsg('');
    setStageErr('');
    try {
      const r = await fetch('/api/topik1/pengajuan/' + item.id + '/ajukan-jadwal', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d?.csrf || ''},
        body: '{}',
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal mengajukan jadwal ujian.');
      if (out.items) setLivePengajuan(out.items);
      if (out.row) setLiveRow(out.row);
      const aj = out.auto_jadwal;
      const msg = aj
        ? `Jadwal ujian ${aj.Jenis} berhasil diajukan: ${aj.Hari}, ${aj.Tanggal} (${aj.Jam}) di ${aj.Ruang}.`
        : 'Jadwal ujian berhasil diajukan.';
      setStageMsg(msg);
      notifySuccess('Jadwal Ujian Berhasil Diajukan', msg);
    } catch (err) {
      setStageErr(err.message);
    } finally {
      setJadwalBusy(null);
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
      notifySuccess('Pengajuan Dibatalkan', 'Pengajuan judul TA Anda telah dibatalkan.');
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
        const proposalItem = proposalModal ? pengajuanList.find(x => x.id === proposalModal.itemId) || null : null;
        const komisiItem = komisiModal ? pengajuanList.find(x => x.id === komisiModal.itemId) || null : null;
        const skripsiItem = skripsiModal ? pengajuanList.find(x => x.id === skripsiModal.itemId) || null : null;
        const yudisiumItem = yudisiumModal ? pengajuanList.find(x => x.id === yudisiumModal.itemId) || null : null;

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
                          <Pill kind={item.sudah_lulus || item.status === 'Ditetapkan' ? 'success' : 'pending'}>
                            {item.sudah_lulus
                              ? 'Lulus / Wisuda ✓'
                              : item.status === 'Ditetapkan'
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
                          <TahapPengajuanStrip stage={item.tahap_pengajuan || 'Pengajuan Judul'} completed={Boolean(item.sudah_lulus)} />
                          <div className="t1-stage-cta-group">
                            {!item.sudah_lulus && item.bisa_ajukan_jadwal && (
                              <button
                                type="button"
                                className="btn t1-btn-fix t1-stage-cta"
                                disabled={jadwalBusy === item.id || stageBusy === item.id}
                                onClick={() => requestExamScheduleStatus(item)}
                              >
                                <ui.Icon name="clock" />{' '}
                                {jadwalBusy === item.id ? 'Menjadwalkan…' : item.label_ajukan_jadwal || 'Ajukan Jadwal Ujian'}
                              </button>
                            )}
                            {item.sudah_lulus ? (
                              <span className="t1-stage-done-badge is-lulus">
                                <ui.Icon name="check" /> Lulus / Wisuda ✓
                              </span>
                            ) : item.tahap_berikutnya ? (
                              <button
                                type="button"
                                className="btn primary t1-stage-cta"
                                disabled={
                                  stageBusy === item.id ||
                                  jadwalBusy === item.id ||
                                  item.status !== 'Ditetapkan' ||
                                  item.bisa_lanjut_tahap === false
                                }
                                title={
                                  item.alasan_tunggu_tahap ||
                                  (item.status !== 'Ditetapkan'
                                    ? 'Tombol aktif setelah Pembimbing 1 & 2 ditetapkan oleh Ketua Jurusan / Prodi.'
                                    : 'Lanjutkan ke tahap ' + item.tahap_berikutnya)
                                }
                                onClick={() => advanceStageStatus(item)}
                              >
                                <ui.Icon name="arrow" />{' '}
                                {stageBusy === item.id ? 'Memproses…' : 'Lanjut ke ' + item.tahap_berikutnya}
                              </button>
                            ) : item.bisa_tandai_lulus ? (
                              <span className="t1-stage-done-badge">
                                <ui.Icon name="check" /> Berkas Yudisium Lengkap · Menunggu Pengesahan Lulus
                              </span>
                            ) : (
                              <span className="t1-stage-wait-badge">
                                <ui.Icon name="file" /> Lengkapi Berkas Yudisium ({item.berkas_yudisium_count || 0}/{item.berkas_yudisium_total || 5})
                              </span>
                            )}
                          </div>
                        </div>
                        {!item.sudah_lulus && item.status === 'Ditetapkan' && item.tahap_berikutnya && item.bisa_lanjut_tahap === false && item.alasan_tunggu_tahap && (
                          <div className="t1-stage-lock-hint" role="status">
                            <ui.Icon name="clock" /> <span>{item.alasan_tunggu_tahap}</span>
                          </div>
                        )}
                        {!item.sudah_lulus && item.tahap_pengajuan === 'Yudisium / Kelulusan' && !item.bisa_tandai_lulus && item.alasan_belum_lulus && (
                          <div className="t1-stage-lock-hint" role="status">
                            <ui.Icon name="info" /> <span>{item.alasan_belum_lulus}</span>
                          </div>
                        )}
                        {item.status === 'Ditetapkan' && (item.p1_nama || item.p2_nama) && (
                          <TimDosenGrid p1={item.p1_nama} p2={item.p2_nama} pengujiList={item.penguji_list} />
                        )}
                        <SuratBadges item={item} ui={ui} />
                        {item.status === 'Ditetapkan' && (
                          <>
                            <ProposalDocsChecklist
                              item={item}
                              ui={ui}
                              onEdit={
                                item.sudah_lulus
                                  ? undefined
                                  : it => {
                                      setStageMsg('');
                                      setStageErr('');
                                      setProposalModal({itemId: it.id, mode: 'update'});
                                    }
                              }
                            />
                            <KomisiDocsChecklist
                              item={item}
                              ui={ui}
                              onEdit={
                                item.sudah_lulus
                                  ? undefined
                                  : it => {
                                      setStageMsg('');
                                      setStageErr('');
                                      setKomisiModal({itemId: it.id, mode: 'update'});
                                    }
                              }
                            />
                            <SkripsiDocsChecklist
                              item={item}
                              ui={ui}
                              onEdit={
                                item.sudah_lulus
                                  ? undefined
                                  : it => {
                                      setStageMsg('');
                                      setStageErr('');
                                      setSkripsiModal({itemId: it.id, mode: 'update'});
                                    }
                              }
                            />
                            <YudisiumDocsChecklist
                              item={item}
                              ui={ui}
                              defaultOpen={!item.sudah_lulus && item.tahap_pengajuan === 'Yudisium / Kelulusan'}
                              onEdit={
                                item.sudah_lulus
                                  ? undefined
                                  : it => {
                                      setStageMsg('');
                                      setStageErr('');
                                      setYudisiumModal({itemId: it.id, mode: 'update'});
                                    }
                              }
                            />
                          </>
                        )}
                        {item.status === 'Ditetapkan' && item.jadwal_ujian && (
                          <div className={'t1-auto-jadwal-strip' + (item.jadwal_ujian.is_fix ? ' is-fix' : '')}>
                            <div>
                              <span className="t1-auto-jadwal-eyebrow">
                                {item.jadwal_ujian.is_fix ? 'JADWAL UJIAN RESMI' : 'JADWAL UJIAN TERJADWAL'}
                              </span>
                              <b>
                                {item.jadwal_ujian.Jenis} · {item.jadwal_ujian.Hari}, {item.jadwal_ujian.Tanggal} ·{' '}
                                {item.jadwal_ujian.Slot} ({item.jadwal_ujian.Jam}) · {item.jadwal_ujian.Ruang}
                              </b>
                              <small>
                                {item.jadwal_ujian.is_fix
                                  ? 'Telah dikonfirmasi oleh ' + (item.jadwal_ujian.oleh || 'Ketua Jurusan') + '.'
                                  : 'Menunggu konfirmasi Ketua Jurusan.'}
                              </small>
                            </div>
                            <a className="btn soft small" href="/ta-jadwal">
                              <ui.Icon name="clock" /> Lihat Jadwal
                            </a>
                          </div>
                        )}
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
                  const msg =
                    'Revisi pengajuan TA berhasil dikirim! Menunggu penetapan Pembimbing 1 & 2 oleh Ketua Jurusan / Prodi.';
                  setStageMsg(msg);
                  notifySuccess('Revisi Berhasil Dikirim', msg);
                }}
              />
            )}

            {proposalItem && (
              <ProposalDocsModal
                item={proposalItem}
                mode={proposalModal.mode}
                csrf={d?.csrf || ''}
                ui={ui}
                onCancel={() => setProposalModal(null)}
                onSuccess={(out, uploadedNow) => {
                  if (out.items) setLivePengajuan(out.items);
                  if (out.row) setLiveRow(out.row);
                  const wasAdvance = proposalModal.mode === 'advance';
                  setProposalModal(null);
                  setStageErr('');
                  const totalUp = out.item?.berkas_proposal_count ?? uploadedNow;
                  const totalAll = out.item?.berkas_proposal_total ?? 12;
                  const aj = out.auto_jadwal;
                  const msg = wasAdvance
                    ? `Pengajuan Proposal berhasil (${totalUp}/${totalAll} berkas terunggah). Klik tombol "Ajukan Jadwal Ujian Proposal" jika Anda sudah siap maju ujian.`
                    : `Berkas ujian proposal berhasil diperbarui (${totalUp}/${totalAll} berkas terunggah).`;
                  setStageMsg(msg);
                  notifySuccess(wasAdvance ? 'Pengajuan Proposal Berhasil' : 'Berkas Proposal Tersimpan', msg);
                }}
              />
            )}

            {komisiItem && (
              <KomisiDocsModal
                item={komisiItem}
                mode={komisiModal.mode}
                csrf={d?.csrf || ''}
                ui={ui}
                onCancel={() => setKomisiModal(null)}
                onSuccess={(out, uploadedNow) => {
                  if (out.items) setLivePengajuan(out.items);
                  if (out.row) setLiveRow(out.row);
                  const wasAdvance = komisiModal.mode === 'advance';
                  setKomisiModal(null);
                  setStageErr('');
                  const totalUp = out.item?.berkas_komisi_count ?? uploadedNow;
                  const totalAll = out.item?.berkas_komisi_total ?? 6;
                  const msg = wasAdvance
                    ? `Pendaftaran Sidang Komisi berhasil (${totalUp}/${totalAll} berkas terunggah). Batas waktu pengerjaan 180 hari. Setelah Sidang Komisi selesai, lanjutkan ke tahap Ujian Skripsi.`
                    : `Berkas sidang komisi berhasil diperbarui (${totalUp}/${totalAll} berkas terunggah).`;
                  setStageMsg(msg);
                  notifySuccess(wasAdvance ? 'Pendaftaran Sidang Komisi Berhasil' : 'Berkas Sidang Komisi Tersimpan', msg);
                }}
              />
            )}

            {skripsiItem && (
              <SkripsiDocsModal
                item={skripsiItem}
                mode={skripsiModal.mode}
                csrf={d?.csrf || ''}
                ui={ui}
                onCancel={() => setSkripsiModal(null)}
                onSuccess={(out, uploadedNow) => {
                  if (out.items) setLivePengajuan(out.items);
                  if (out.row) setLiveRow(out.row);
                  const wasAdvance = skripsiModal.mode === 'advance';
                  setSkripsiModal(null);
                  setStageErr('');
                  const totalUp = out.item?.berkas_skripsi_count ?? uploadedNow;
                  const totalAll = out.item?.berkas_skripsi_total ?? 14;
                  const msg = wasAdvance
                    ? `Pendaftaran Ujian Skripsi berhasil (${totalUp}/${totalAll} berkas terunggah). Klik tombol "Ajukan Jadwal Ujian Skripsi" jika Anda sudah siap maju ujian.`
                    : `Berkas ujian skripsi berhasil diperbarui (${totalUp}/${totalAll} berkas terunggah).`;
                  setStageMsg(msg);
                  notifySuccess(wasAdvance ? 'Pendaftaran Ujian Skripsi Berhasil' : 'Berkas Ujian Skripsi Tersimpan', msg);
                }}
              />
            )}

            {yudisiumItem && (
              <YudisiumDocsModal
                item={yudisiumItem}
                mode={yudisiumModal.mode}
                csrf={d?.csrf || ''}
                ui={ui}
                onCancel={() => setYudisiumModal(null)}
                onSuccess={(out, uploadedNow) => {
                  if (out.items) setLivePengajuan(out.items);
                  if (out.row) setLiveRow(out.row);
                  const wasAdvance = yudisiumModal.mode === 'advance';
                  setYudisiumModal(null);
                  setStageErr('');
                  const totalUp = out.item?.berkas_yudisium_count ?? uploadedNow;
                  const totalAll = out.item?.berkas_yudisium_total ?? 5;
                  const ready = totalUp >= totalAll;
                  const msg = ready
                    ? `Berkas Yudisium lengkap (${totalUp}/${totalAll}). Ketua Jurusan kini dapat mengesahkan status Lulus / Wisuda Anda.`
                    : `Berkas Yudisium tersimpan (${totalUp}/${totalAll}). Lengkapi seluruh ${totalAll} berkas agar dapat ditandai Lulus oleh Ketua Jurusan.`;
                  setStageMsg(msg);
                  notifySuccess(wasAdvance ? 'Masuk Tahap Yudisium / Kelulusan' : 'Berkas Yudisium Tersimpan', msg);
                }}
              />
            )}
          </>
        );

        if (!data.found && !liveRow) {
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
        const r = liveRow ?? data.row;
        const now = stepIndex(r.tahap);
        const allStepsDone = r.tahap === 'Wisuda' || r.kategori === 'Lulus';
        const sisa = r.sisa_hari;
        const latestApprovedSub = pengajuanList.find(x => x.status === 'Ditetapkan');
        const p1Display = latestApprovedSub?.p1_nama || (dash(r.P1) !== '—' ? r.P1 : '');
        const p2Display = latestApprovedSub?.p2_nama || (dash(r.P2) !== '—' ? r.P2 : '');
        const pengujiDisplay = latestApprovedSub?.penguji_nama || '';
        const batasLabel =
          r.tahap === 'Belum Proposal'
            ? 'Belum Proposal 90 hari'
            : ['Proposal', 'Sidang Komisi', 'Skripsi', 'Tugas Akhir'].includes(r.tahap)
              ? 'Proposal ke Skripsi 180 hari'
              : r.batas_hari + ' hari';
        const isOrangeOverdue = Boolean(
          r.lewat_batas && (r.lewat_batas_tone === 'warning' || r.tahap === 'Belum Proposal')
        );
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
                  <Pill kind={kategoriKind(r.kategori, r.lewat_batas, r.tahap, r.lewat_batas_tone)}>{r.kategori}</Pill>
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
                  color={allStepsDone ? 'green' : 'blue'}
                  sub={
                    allStepsDone
                      ? 'Selesai (' + data.alur.length + ' dari ' + data.alur.length + ' tahap)'
                      : 'Langkah ' + (now + 1) + ' dari ' + data.alur.length
                  }
                />
                <ui.Stat
                  name="Lama di tahap ini"
                  v={r.hari_n == null ? '—' : num(r.hari_n)}
                  icon="clock"
                  color={isOrangeOverdue ? 'gold' : r.lewat_batas ? 'red' : 'blue'}
                  sub={r.batas_hari ? 'hari · batas ' + batasLabel : 'belum ada tanggal tahap'}
                />
                <ui.Stat
                  name={r.lewat_batas ? 'Melewati batas' : 'Sisa batas waktu'}
                  v={sisa == null ? '—' : num(Math.abs(sisa))}
                  icon={r.lewat_batas ? 'alert' : 'check'}
                  color={isOrangeOverdue ? 'gold' : r.lewat_batas ? 'red' : sisa == null ? 'gold' : 'green'}
                  sub={
                    sisa == null
                      ? 'Belum berlaku batas waktu'
                      : r.lewat_batas
                        ? 'hari melewati batas ' + batasLabel
                        : 'hari tersisa (batas ' + batasLabel + ')'
                  }
                />
              </div>
            </ui.Card>

            {riwayatCard}

            <ui.Card
              title={<><ui.Icon name="chart" /> Tahapan Tugas Akhir</>}
              sub="Posisi tahapan Anda saat ini dari persiapan proposal hingga wisuda."
            >
              <ol className={'t1-steps' + (allStepsDone ? ' is-all-done' : '')}>
                {data.alur.map((s, i) => {
                  const done = allStepsDone || i < now;
                  const current = !allStepsDone && i === now;
                  return (
                    <li key={s} className={done ? 'done' : current ? 'now' : ''}>
                      <span className="t1-dot">{done ? '✓' : i + 1}</span>
                      <b>{s}</b>
                      <small>{done ? 'Selesai' : current ? 'Sedang berjalan' : 'Tahap berikutnya'}</small>
                    </li>
                  );
                })}
              </ol>
            </ui.Card>

            <div className="two-col t1-equal-grid">
              <ui.Card title={<><ui.Icon name="users" /> Susunan Pembimbing &amp; Penguji</>}>
                <ui.Table
                  head={['Peran', 'Nama Dosen']}
                  rows={[
                    ['Pembimbing 1 (Utama)', p1Display ? <b>{p1Display}</b> : <span className="muted">Belum ditetapkan</span>],
                    ['Pembimbing 2 (Pendamping)', p2Display ? <b>{p2Display}</b> : <span className="muted">Belum ditetapkan</span>],
                    (() => {
                      const uParts = String(pengujiDisplay || '')
                        .split('/')
                        .map(x => x.trim())
                        .filter(Boolean);
                      return [
                        'Ketua Penguji',
                        uParts[0] ? <b>{uParts[0]}</b> : <span className="muted">Belum ditetapkan</span>,
                      ];
                    })(),
                    (() => {
                      const uParts = String(pengujiDisplay || '')
                        .split('/')
                        .map(x => x.trim())
                        .filter(Boolean);
                      const anggota = uParts.slice(1);
                      return [
                        'Anggota Penguji',
                        anggota.length ? <b>{anggota.join(' / ')}</b> : <span className="muted">Belum ditetapkan</span>,
                      ];
                    })(),
                    ['Dosen PA', dash(r.pa) === '—' ? <span className="muted">Belum tercatat</span> : r.pa],
                  ]}
                />
              </ui.Card>
              <ui.Card title={<><ui.Icon name="arrow" /> Langkah Berikutnya</>}>
                <ul className="t1-notes">
                  {r.tahap === 'Belum Proposal' && (
                    <li>
                      Siapkan rancangan judul dan naskah proposal melalui menu{' '}
                      <a className="t1-link" href="/ta-pengajuan">
                        Pengajuan Judul TA
                      </a>
                      . Setelah pembimbing ditetapkan, batas waktu untuk maju Proposal adalah{' '}
                      <b>{data.batas['Belum Proposal'] || 90} hari</b> (peringatan oranye jika terlewati).
                    </li>
                  )}
                  {r.tahap === 'Proposal' && (
                    <li>
                      Selesaikan revisi proposal dan lanjutkan bimbingan menuju Sidang Komisi &amp; Skripsi. Batas waktu dari Proposal ke Skripsi adalah{' '}
                      <b>{data.batas.Proposal || 180} hari</b> (selama belum melewati 180 hari masih dalam batas aman).
                    </li>
                  )}
                  {['Skripsi', 'Tugas Akhir', 'Sidang Komisi'].includes(r.tahap) && (
                    <li>
                      Lanjutkan bimbingan menuju Sidang Komisi / Ujian Skripsi. Batas waktu pengerjaan dari Proposal ke Skripsi adalah{' '}
                      <b>{data.batas['Sidang Komisi'] || data.batas.Skripsi || 180} hari</b> (jika melewati 180 hari akan ditandai Melewati Batas).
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
  const [jadwalBusyId, setJadwalBusyId] = React.useState(null);
  const [proposalModal, setProposalModal] = React.useState(null);
  const [komisiModal, setKomisiModal] = React.useState(null);
  const [skripsiModal, setSkripsiModal] = React.useState(null);
  const [yudisiumModal, setYudisiumModal] = React.useState(null);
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
      const okMsg =
        suratPa || suratKbk || suratPlagiarisme
          ? 'Judul & dokumen TA berhasil diajukan! Menunggu penetapan Pembimbing 1 & 2 oleh Ketua Jurusan / Prodi.'
          : 'Judul TA berhasil diajukan! Menunggu penetapan Pembimbing 1 & 2 oleh Ketua Jurusan / Prodi.';
      setNotice(okMsg);
      notifySuccess('Judul TA Berhasil Diajukan', okMsg);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function advanceStage(item) {
    if (item.tahap_berikutnya === 'Pengajuan Proposal') {
      setStageError('');
      setStageNotice('');
      setProposalModal({itemId: item.id, mode: 'advance'});
      return;
    }
    if (item.tahap_berikutnya === 'Sidang Komisi') {
      setStageError('');
      setStageNotice('');
      setKomisiModal({itemId: item.id, mode: 'advance'});
      return;
    }
    if (item.tahap_berikutnya === 'Ujian Skripsi') {
      setStageError('');
      setStageNotice('');
      setSkripsiModal({itemId: item.id, mode: 'advance'});
      return;
    }
    if (item.tahap_berikutnya === 'Yudisium / Kelulusan') {
      setStageError('');
      setStageNotice('');
      setYudisiumModal({itemId: item.id, mode: 'advance'});
      return;
    }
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
      const msg = 'Tahap pengajuan berhasil dilanjutkan ke ' + (out.item?.tahap_pengajuan || item.tahap_berikutnya) + '.';
      setStageNotice(msg);
      notifySuccess('Tahap Berhasil Dilanjutkan', msg);
    } catch (err) {
      setStageError(err.message);
    } finally {
      setStageBusyId(null);
    }
  }

  async function requestExamSchedule(item) {
    setJadwalBusyId(item.id);
    setStageError('');
    setStageNotice('');
    try {
      const r = await fetch('/api/topik1/pengajuan/' + item.id + '/ajukan-jadwal', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': d.csrf},
        body: '{}',
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.detail || out.error || 'Gagal mengajukan jadwal ujian.');
      setItems(out.items || []);
      const aj = out.auto_jadwal;
      const msg = aj
        ? `Jadwal ujian ${aj.Jenis} berhasil diajukan: ${aj.Hari}, ${aj.Tanggal} (${aj.Jam}) di ${aj.Ruang}.`
        : 'Jadwal ujian berhasil diajukan.';
      setStageNotice(msg);
      notifySuccess('Jadwal Ujian Berhasil Diajukan', msg);
    } catch (err) {
      setStageError(err.message);
    } finally {
      setJadwalBusyId(null);
    }
  }

  return (
    <Loader state={state}>
      {data => {
        const list = items ?? data.items ?? [];
        const activeSub = list.find(x => x.status !== 'Ditolak');
        const proposalItem = proposalModal ? list.find(x => x.id === proposalModal.itemId) || null : null;
        const komisiItem = komisiModal ? list.find(x => x.id === komisiModal.itemId) || null : null;
        const skripsiItem = skripsiModal ? list.find(x => x.id === skripsiModal.itemId) || null : null;
        const yudisiumItem = yudisiumModal ? list.find(x => x.id === yudisiumModal.itemId) || null : null;
        return (
          <>
            {proposalItem && (
              <ProposalDocsModal
                item={proposalItem}
                mode={proposalModal.mode}
                csrf={d.csrf}
                ui={ui}
                onCancel={() => setProposalModal(null)}
                onSuccess={(out, uploadedNow) => {
                  setItems(out.items || []);
                  setProposalModal(null);
                  setStageError('');
                  const totalUp = out.item?.berkas_proposal_count ?? uploadedNow;
                  const totalAll = out.item?.berkas_proposal_total ?? 12;
                  const aj = out.auto_jadwal;
                  const msg = `Pengajuan Proposal berhasil (${totalUp}/${totalAll} berkas terunggah). Klik tombol "Ajukan Jadwal Ujian Proposal" jika Anda sudah siap maju ujian.`;
                  setStageNotice(msg);
                  notifySuccess('Pengajuan Proposal Berhasil', msg);
                }}
              />
            )}
            {komisiItem && (
              <KomisiDocsModal
                item={komisiItem}
                mode={komisiModal.mode}
                csrf={d.csrf}
                ui={ui}
                onCancel={() => setKomisiModal(null)}
                onSuccess={(out, uploadedNow) => {
                  setItems(out.items || []);
                  setKomisiModal(null);
                  setStageError('');
                  const totalUp = out.item?.berkas_komisi_count ?? uploadedNow;
                  const totalAll = out.item?.berkas_komisi_total ?? 6;
                  const msg = `Pendaftaran Sidang Komisi berhasil (${totalUp}/${totalAll} berkas terunggah). Batas waktu pengerjaan 180 hari. Setelah Sidang Komisi selesai, lanjutkan ke tahap Ujian Skripsi.`;
                  setStageNotice(msg);
                  notifySuccess('Pendaftaran Sidang Komisi Berhasil', msg);
                }}
              />
            )}
            {skripsiItem && (
              <SkripsiDocsModal
                item={skripsiItem}
                mode={skripsiModal.mode}
                csrf={d.csrf}
                ui={ui}
                onCancel={() => setSkripsiModal(null)}
                onSuccess={(out, uploadedNow) => {
                  setItems(out.items || []);
                  setSkripsiModal(null);
                  setStageError('');
                  const totalUp = out.item?.berkas_skripsi_count ?? uploadedNow;
                  const totalAll = out.item?.berkas_skripsi_total ?? 14;
                  const msg = `Pendaftaran Ujian Skripsi berhasil (${totalUp}/${totalAll} berkas terunggah). Klik tombol "Ajukan Jadwal Ujian Skripsi" jika Anda sudah siap maju ujian.`;
                  setStageNotice(msg);
                  notifySuccess('Pendaftaran Ujian Skripsi Berhasil', msg);
                }}
              />
            )}
            {yudisiumItem && (
              <YudisiumDocsModal
                item={yudisiumItem}
                mode={yudisiumModal.mode}
                csrf={d.csrf}
                ui={ui}
                onCancel={() => setYudisiumModal(null)}
                onSuccess={(out, uploadedNow) => {
                  setItems(out.items || []);
                  setYudisiumModal(null);
                  setStageError('');
                  const totalUp = out.item?.berkas_yudisium_count ?? uploadedNow;
                  const totalAll = out.item?.berkas_yudisium_total ?? 5;
                  const ready = totalUp >= totalAll;
                  const msg = ready
                    ? `Berkas Yudisium lengkap (${totalUp}/${totalAll}). Ketua Jurusan kini dapat mengesahkan status Lulus / Wisuda Anda.`
                    : `Berkas Yudisium tersimpan (${totalUp}/${totalAll}). Lengkapi seluruh ${totalAll} berkas pada Status Tugas Akhir agar dapat ditandai Lulus oleh Ketua Jurusan.`;
                  setStageNotice(msg);
                  notifySuccess('Masuk Tahap Yudisium / Kelulusan', msg);
                }}
              />
            )}
            {activeSub && (
              <section className="card v6-card t1-stage-hero" aria-label="Progres tahap pengajuan TA">
                <div className="t1-stage-hero-main">
                  <div className="t1-stage-hero-copy">
                    <span className="t1-stage-eyebrow">PROGRES TAHAP TUGAS AKHIR</span>
                    <h3>{activeSub.judul}</h3>
                    <TahapPengajuanStrip stage={activeSub.tahap_pengajuan || 'Pengajuan Judul'} completed={Boolean(activeSub.sudah_lulus)} />
                  </div>
                  <div className="t1-stage-hero-action t1-actions">
                    {!activeSub.sudah_lulus && activeSub.bisa_ajukan_jadwal && (
                      <button
                        type="button"
                        className="btn t1-btn-fix t1-stage-cta"
                        disabled={jadwalBusyId === activeSub.id || stageBusyId === activeSub.id}
                        onClick={() => requestExamSchedule(activeSub)}
                      >
                        <ui.Icon name="clock" />{' '}
                        {jadwalBusyId === activeSub.id ? 'Menjadwalkan…' : activeSub.label_ajukan_jadwal || 'Ajukan Jadwal Ujian'}
                      </button>
                    )}
                    {activeSub.sudah_lulus ? (
                      <span className="t1-stage-done-badge is-lulus">
                        <ui.Icon name="check" /> Lulus / Wisuda ✓
                      </span>
                    ) : activeSub.tahap_berikutnya ? (
                      <button
                        type="button"
                        className="btn primary t1-stage-cta"
                        disabled={
                          stageBusyId === activeSub.id ||
                          jadwalBusyId === activeSub.id ||
                          activeSub.status !== 'Ditetapkan' ||
                          activeSub.bisa_lanjut_tahap === false
                        }
                        title={
                          activeSub.alasan_tunggu_tahap ||
                          (activeSub.status !== 'Ditetapkan'
                            ? 'Tombol aktif setelah Pembimbing 1 & 2 ditetapkan oleh Ketua Jurusan / Prodi.'
                            : 'Lanjutkan ke tahap ' + activeSub.tahap_berikutnya)
                        }
                        onClick={() => advanceStage(activeSub)}
                      >
                        <ui.Icon name="arrow" />{' '}
                        {stageBusyId === activeSub.id ? 'Memproses…' : 'Lanjut ke ' + activeSub.tahap_berikutnya}
                      </button>
                    ) : activeSub.bisa_tandai_lulus ? (
                      <span className="t1-stage-done-badge">
                        <ui.Icon name="check" /> Berkas Yudisium Lengkap · Menunggu Pengesahan Lulus
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn primary t1-stage-cta"
                        onClick={() => setYudisiumModal({itemId: activeSub.id, mode: 'update'})}
                      >
                        <ui.Icon name="file" /> Lengkapi Berkas Yudisium ({activeSub.berkas_yudisium_count || 0}/{activeSub.berkas_yudisium_total || 5})
                      </button>
                    )}
                    <a className="btn soft" href="/ta-status">
                      <ui.Icon name="book" /> Cek Status TA
                    </a>
                  </div>
                </div>
                {!activeSub.sudah_lulus && activeSub.status === 'Ditetapkan' && activeSub.tahap_berikutnya && activeSub.bisa_lanjut_tahap === false && activeSub.alasan_tunggu_tahap && (
                  <div className="t1-stage-lock-hint t1-mt-sm" role="status">
                    <ui.Icon name="clock" /> <span>{activeSub.alasan_tunggu_tahap}</span>
                  </div>
                )}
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
      const msg = 'ACC kelayakan ujian untuk ' + item.nama + ' tersimpan.';
      setAccMsg(msg);
      notifySuccess('ACC Ujian Berhasil', msg);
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
          if (peranF) {
            if (peranF === 'Penguji') {
              if (!r.peran.some(p => p === 'Penguji' || p === 'Ketua Penguji' || p === 'Anggota Penguji')) return false;
            } else if (!r.peran.includes(peranF)) {
              return false;
            }
          }
          if (tahapF === '__aktif' && r.tahap === 'Wisuda') return false;
          if (tahapF === '__lulus' && r.tahap !== 'Wisuda') return false;
          if (tahapF.startsWith('tahap:') && String(r.tahap || '').trim() !== tahapF.slice(6)) return false;
          if (!q.trim()) return true;
          const ql = q.trim().toLowerCase();
          return (
            [r.nama, r.nim, r.hp, r.judul, r.p1, r.p2, r.penguji, r.tahap, r.angkatan, r.peran.join(' ')].some(v =>
              String(v ?? '')
                .toLowerCase()
                .includes(ql)
            ) || matchPhoneQuery(r.hp, q)
          );
        });
        const hasFilter = !!(q || angkatanF || peranF || tahapF);
        const pages = Math.max(1, Math.ceil(shown.length / PAGE));
        const p = Math.min(page, pages);

        const capP1 = s.kapasitas_p1 ?? 8;
        const capP2 = s.kapasitas_p2 ?? 8;
        const capKetua = s.kapasitas_ketua_penguji ?? 8;
        const capAng = s.kapasitas_anggota_penguji ?? 8;
        const p1Used = s.p1_aktif || 0;
        const p2Used = s.p2_aktif || 0;
        const ketuaUsed = s.ketua_penguji_aktif || 0;
        const ang1Used = s.anggota_penguji_1_aktif || 0;
        const ang2Used = s.anggota_penguji_2_aktif || 0;
        const angUsed = s.anggota_penguji_aktif ?? (ang1Used + ang2Used);
        const sisaP1 = s.sisa_p1 ?? Math.max(0, capP1 - p1Used);
        const overP1 = s.over_p1 ?? Math.max(0, p1Used - capP1);
        const sisaP2 = s.sisa_p2 ?? Math.max(0, capP2 - p2Used);
        const overP2 = s.over_p2 ?? Math.max(0, p2Used - capP2);
        const sisaKetua = s.sisa_ketua_penguji ?? Math.max(0, capKetua - ketuaUsed);
        const overKetua = s.over_ketua_penguji ?? Math.max(0, ketuaUsed - capKetua);
        const sisaAng = s.sisa_anggota_penguji ?? Math.max(0, capAng - angUsed);
        const overAng = s.over_anggota_penguji ?? Math.max(0, angUsed - capAng);
        const barItems = [
          ['Pembimbing 1 (Utama)', p1Used, capP1, ''],
          ['Pembimbing 2 (Pendamping)', p2Used, capP2, ''],
          ['Ketua Penguji', ketuaUsed, capKetua, data.profile?.bisa_ketua_penguji === false ? 'Hanya Anggota Penguji' : ''],
          ['Anggota Penguji (Anggota 1 + Anggota 2)', angUsed, capAng, `Anggota 1: ${num(ang1Used)} · Anggota 2: ${num(ang2Used)}`],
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
          ) : pr === 'Ketua Penguji' ? (
            <span key={pr} className="t1-kbk t1-kbk-RPL">
              Ketua Penguji
            </span>
          ) : (
            <span key={pr} className="t1-kbk t1-kbk-KCV">
              {pr === 'Anggota Penguji' ? 'Anggota Penguji' : 'Penguji'}
            </span>
          );

        return (
          <>
            <div className="stats">
              <ui.Stat
                name="Pembimbing 1 (Utama)"
                v={num(p1Used)}
                icon="users"
                color={overP1 > 0 ? 'red' : sisaP1 === 0 ? 'gold' : 'blue'}
                sub={
                  'dari kuota ' +
                  num(capP1) +
                  (overP1 > 0 ? ' · OVER +' + overP1 : ' · sisa ' + sisaP1) +
                  (s.pengajuan_p1 > 0 ? ' · +' + s.pengajuan_p1 + ' baru' : '')
                }
              />
              <ui.Stat
                name="Pembimbing 2 (Pendamping)"
                v={num(p2Used)}
                icon="users"
                color={overP2 > 0 ? 'red' : sisaP2 === 0 ? 'gold' : 'blue'}
                sub={
                  'dari kuota ' +
                  num(capP2) +
                  (overP2 > 0 ? ' · OVER +' + overP2 : ' · sisa ' + sisaP2) +
                  (s.pengajuan_p2 > 0 ? ' · +' + s.pengajuan_p2 + ' baru' : '')
                }
              />
              <ui.Stat
                name="Ketua Penguji"
                v={num(ketuaUsed)}
                icon="file"
                color={overKetua > 0 ? 'red' : sisaKetua === 0 ? 'gold' : 'blue'}
                sub={
                  data.profile?.bisa_ketua_penguji === false
                    ? 'Hanya Anggota Penguji'
                    : 'dari kuota ' +
                      num(capKetua) +
                      (overKetua > 0 ? ' · OVER +' + overKetua : ' · sisa ' + sisaKetua)
                }
              />
              <ui.Stat
                name="Anggota Penguji (1 + 2)"
                v={num(angUsed)}
                icon="cap"
                color={overAng > 0 ? 'red' : sisaAng === 0 ? 'gold' : 'green'}
                sub={
                  `A1: ${num(ang1Used)} · A2: ${num(ang2Used)} · kuota ${num(capAng)}` +
                  (overAng > 0 ? ' · OVER +' + overAng : ' · sisa ' + sisaAng)
                }
              />
            </div>

            <ui.Card
              title={<><ui.Icon name="bars" /> Ringkasan Beban Tugas Akhir · {data.dosen}</>}
              sub="Kuota per semester: Pembimbing 1 = 8, Pembimbing 2 = 8, Ketua Penguji = 8, dan Anggota Penguji (gabungan Anggota 1 + Anggota 2) = 8 mahasiswa. Jika melebihi kuota diberi tanda OVER dan otomatis berkurang saat mahasiswa lulus."
            >
              <ul className="t1-load-bars">
                {barItems.map(([lbl, used, cap, detail]) => {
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
                          {(detail ? detail + ' · ' : '') +
                            (over > 0
                              ? 'Melebihi kuota semester (+' + over + ' mahasiswa)'
                              : used === cap
                                ? 'Kuota semester penuh (0 tersisa)'
                                : 'Sisa kuota: ' + (cap - used) + ' mahasiswa')}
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
                        <ProposalDocsChecklist item={item} ui={ui} />
                        <KomisiDocsChecklist item={item} ui={ui} />
                        <SkripsiDocsChecklist item={item} ui={ui} />
                        <YudisiumDocsChecklist item={item} ui={ui} />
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
                        placeholder="Nama mahasiswa, NIM, No. HP, judul, atau dosen…"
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
                      {r.kategori && (
                        <div className="t1-mt-sm">
                          <Pill kind={kategoriKind(r.kategori, r.lewat_batas, r.tahap, r.lewat_batas_tone)}>
                            {r.kategori}
                          </Pill>
                        </div>
                      )}
                    </div>,
                    dash(r.p1),
                    dash(r.p2),
                    <PengujiEyeButton
                      pengujiText={r.penguji}
                      nama={r.nama}
                      nim={r.nim}
                      angkatan={r.angkatan}
                      judul={r.judul}
                      emptyText="—"
                    />,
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
