import React from 'react';
import {
  AnimNum,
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
  SlotsCard,
  SuratBadges,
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

/* ----------------------------------------------------- 1. beranda ta (admin) */
export function BerandaTA({ui, rawRole}) {
  const state = useSection('ringkasan');

  return (
    <Loader state={state}>
      {data => {
        const st = data.stats;
        const profiles = data.profiles || [];
        const hbCount = profiles.filter(p => p.Homebase).length;
        const nonbaseCount = profiles.length - hbCount;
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
                  Ada <b>{num(data.pengajuan_menunggu)} pengajuan judul TA mahasiswa</b> yang menunggu seleksi &amp; penetapan dosen oleh Admin Prodi / Kajur.
                </span>
                <a className="btn primary small" href="/ta-rekomendasi">
                  Seleksi di Rekomendasi Dosen <ui.Icon name="arrow" />
                </a>
              </div>
            )}

            <div className="stats">
              <ui.Stat
                name="Total dosen kandidat"
                v={num(profiles.length)}
                icon="users"
                color="blue"
                sub={hbCount + ' Homebase TI · ' + nonbaseCount + ' Nonbase'}
              />
              <ui.Stat
                name={rawRole === 'kajur' ? 'Melewati batas ujian' : 'Melewati 90/180 hari'}
                v={num(st.periksa)}
                icon="alert"
                color="red"
                sub="Perlu verifikasi prodi"
              />
              {rawRole === 'kajur' ? (
                <>
                  <ui.Stat
                    name="Mahasiswa sedang TA"
                    v={num(st.aktif)}
                    icon="book"
                    color="gold"
                    sub="Proposal, skripsi, atau TA"
                  />
                  <ui.Stat
                    name="Total mahasiswa lulus"
                    v={num(st.lulus)}
                    icon="cap"
                    color="green"
                    sub={pctFmt(pctLulus, 1) + ' dari ' + num(st.total) + ' mahasiswa'}
                  />
                </>
              ) : (
                <>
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
                </>
              )}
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
export function StatusSaya({ui}) {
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
                      ? 'Disahkan oleh ' + latestSub.ditetapkan_oleh + ' · ' + dateTimeId(latestSub.updated_at)
                      : 'Diajukan pada ' + dateTimeId(latestSub.created_at) + ' · Menunggu seleksi & penetapan pembimbing oleh Prodi/Kajur'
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
                          ? 'Disahkan Prodi'
                          : 'Menunggu Seleksi Prodi'}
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
                  ) : latestSub.status === 'Ditetapkan' ? (
                    <>
                      <TimDosenGrid p1={latestSub.p1_nama} p2={latestSub.p2_nama} pengujiList={latestSub.penguji_list} />
                      <SuratBadges item={latestSub} ui={ui} />
                      {(!latestSub.penguji_list || latestSub.penguji_list.length === 0) && (
                        <small className="muted">Tim penguji akan ditetapkan Prodi setelah pembimbing menyetujui kelayakan ujian.</small>
                      )}
                      {latestSub.catatan && <small>Catatan Admin: {latestSub.catatan}</small>}
                    </>
                  ) : (
                    <>
                      <SuratBadges item={latestSub} ui={ui} />
                      <small className="muted">Judul sedang ditinjau Admin Prodi / Kajur untuk seleksi &amp; penetapan Pembimbing 1 dan 2.</small>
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
  const [judul, setJudul] = React.useState(d.query?.judul || '');
  const [abstrak, setAbstrak] = React.useState('');
  const [kbk, setKbk] = React.useState('');
  const [suratPa, setSuratPa] = React.useState(null);
  const [suratKbk, setSuratKbk] = React.useState(null);
  const suratPaRef = React.useRef(null);
  const suratKbkRef = React.useRef(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');

  React.useEffect(() => {
    if (d.query?.judul) setJudul(d.query.judul);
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
    if (suratPaRef.current) suratPaRef.current.value = '';
    if (suratKbkRef.current) suratKbkRef.current.value = '';
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!suratPa || !suratKbk) {
      setError('Wajib mengunggah Dokumen Pengajuan Tugas Akhir dan Dokumen Kartu Bimbingan Tugas Akhir (PDF atau DOCX).');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('judul', judul);
      fd.append('abstrak', abstrak);
      fd.append('kbk', kbk);
      fd.append('surat_pa', suratPa);
      fd.append('surat_kbk', suratKbk);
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
      setNotice('Judul serta Dokumen Pengajuan dan Kartu Bimbingan TA berhasil diajukan! Menunggu seleksi & penetapan Pembimbing 1 & 2 oleh Admin Prodi / Kajur.');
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
    clearFiles();
    setError('');
    setNotice('Judul sebelumnya disalin ke formulir. Silakan perbaiki dan unggah kembali Dokumen Pengajuan & Kartu Bimbingan TA sebelum mengajukan.');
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
              sub="Isi rencana judul, abstrak singkat, serta unggah Dokumen Pengajuan Tugas Akhir dan Dokumen Kartu Bimbingan Tugas Akhir (PDF/DOCX)."
              action={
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

                <label>
                  <span>
                    Kelompok bidang keahlian (KBK) <span className="muted">(opsional)</span>
                  </span>
                  <select name="kbk" value={kbk} onChange={e => setKbk(e.target.value)}>
                    <option value="">Biarkan sistem mendeteksi otomatis dari judul</option>
                    {(data.kbk || []).map(k => (
                      <option key={k} value={k}>
                        {KBK_LABEL[k] || k}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="t1-drop-stack">
                  <FileDropField
                    id="t1-mhs-surat-pa"
                    label="Dokumen Pengajuan Tugas Akhir"
                    file={suratPa}
                    inputRef={suratPaRef}
                    onFile={f => validateAndSetFile(f, setSuratPa, suratPaRef, 'Dokumen Pengajuan Tugas Akhir')}
                    ui={ui}
                  />
                  <FileDropField
                    id="t1-mhs-surat-kbk"
                    label="Dokumen Kartu Bimbingan Tugas Akhir"
                    file={suratKbk}
                    inputRef={suratKbkRef}
                    onFile={f => validateAndSetFile(f, setSuratKbk, suratKbkRef, 'Dokumen Kartu Bimbingan Tugas Akhir')}
                    ui={ui}
                  />
                </div>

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
                    Isi formulir serta unggah Dokumen Pengajuan &amp; Kartu Bimbingan Tugas Akhir di sebelah kiri lalu klik <b>Ajukan Judul TA</b>. Setelah judul diajukan, Admin Prodi / Kajur akan menyeleksi dan menetapkan Pembimbing 1 &amp; 2 di sini.
                  </Empty>
                ) : (
                  <div className="t1-sub-list">
                    {list.map(item => {
                      const rejected = item.status === 'Ditolak';
                      return (
                        <article className={'t1-sub-item' + (rejected ? ' t1-sub-rejected' : '')} key={item.id}>
                          <div className="t1-sub-head">
                            <Pill kind={rejected ? 'danger' : item.status === 'Ditetapkan' ? 'success' : 'pending'}>
                              {rejected ? 'Ditolak Prodi' : item.status === 'Ditetapkan' ? 'Disahkan Prodi' : 'Menunggu Seleksi Prodi'}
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
                          ) : item.status === 'Ditetapkan' ? (
                            <>
                              <TimDosenGrid p1={item.p1_nama} p2={item.p2_nama} pengujiList={item.penguji_list} />
                              <SuratBadges item={item} ui={ui} />
                              {(!item.penguji_list || item.penguji_list.length === 0) && (
                                <small className="muted">Tim penguji akan ditetapkan Prodi setelah pembimbing menyetujui kelayakan ujian.</small>
                              )}
                              <small>
                                Disahkan oleh {item.ditetapkan_oleh} ({dateTimeId(item.updated_at)})
                                {item.catatan ? ' · Catatan: ' + item.catatan : ''}
                              </small>
                            </>
                          ) : (
                            <>
                              <SuratBadges item={item} ui={ui} />
                              <small className="muted">Menunggu seleksi judul dan penetapan Pembimbing 1 &amp; 2 oleh Prodi/Kajur.</small>
                              <div className="t1-actions t1-mt-sm">
                                <button type="button" className="btn soft small" onClick={() => cancelItem(item.id)}>
                                  Batalkan pengajuan
                                </button>
                              </div>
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
                Alur penetapan berjalan 2 tahap sesuai SOP universitas: (1) ajukan judul dan periksa kemiripan, (2) Prodi/Kajur menyeleksi dan menetapkan Pembimbing 1 &amp; 2 terlebih dahulu, lalu menetapkan Tim Penguji menjelang ujian proposal.
              </NoteStrip>
            </aside>
          </div>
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
