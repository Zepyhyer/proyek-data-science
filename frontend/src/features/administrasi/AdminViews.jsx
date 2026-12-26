import React from 'react';
import { ROLE } from '../../lib/formatters.js';
import { Card, Form, MotionToggle, Paging, Select, Table } from '../../components/CommonUI.jsx';

const EdomModelAuditView = React.lazy(() => import('../edom/index.jsx').then(m => ({ default: m.EdomModelAuditView })));

export function Password({ app, d }) {
  const [preview, setPreview] = React.useState('');
  const [pickedName, setPickedName] = React.useState('');
  const initials = String(d.display_name || d.u?.role || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();
  const photoSrc = preview || d.avatar_url || '';

  function onPickPhoto(e) {
    const f = e.target.files?.[0];
    setPickedName(f ? f.name : '');
    if (!f) {
      setPreview('');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPreview(typeof reader.result === 'string' ? reader.result : '');
    reader.readAsDataURL(f);
  }

  return (
    <div className="two-col wide">
      <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
        <Card title="Informasi Akun &amp; Preferensi">
          <div className="v6-profile" style={{ marginBottom: 14 }}>
            <div><small>Nama Tampilan</small><b>{d.display_name}</b></div>
            <div><small>Peran Akun</small><b>{ROLE[d.u.role]}</b></div>
            <div><small>ID Login</small><b>{d.u.login}</b></div>
            <div><small>Referensi</small><b>{d.u.ref}</b></div>
          </div>
          <div className="inline-form">
            {d.u.role === 'mahasiswa' && <a className="btn soft small" href="/profil">Profil Saya →</a>}
            {d.u.role === 'mahasiswa' && d.s?.Dosen_PA && <a className="btn soft small" href="/pa">Kelola / Pindah PA →</a>}
            {d.u.role === 'dosen' && <a className="btn soft small" href="/ta-beban">Profil &amp; Kuota Dosen →</a>}
            <a className="btn soft small" href="/panduan">Informasi Sistem →</a>
          </div>
          <div style={{ marginTop: 14 }}><MotionToggle app={app} /></div>
        </Card>

        {['mahasiswa', 'dosen'].includes(d.u.role) && (
          <Card
            title="Foto Profil Akun"
            sub="Unggah foto WebP (disarankan), PNG, atau JPG maks. 3 MB — otomatis dikompres ke WebP agar ringan."
          >
            <Form app={app} d={d} action="/account/photo" cls="form-stack">
              <div className="t1-photo-upload-row">
                <div className="t1-photo-thumb">
                  {photoSrc ? (
                    <img src={photoSrc} alt={'Foto profil ' + d.display_name} />
                  ) : (
                    <span>{initials}</span>
                  )}
                </div>
                <label style={{ flex: 1, minWidth: 0 }}>
                  Pilih berkas foto profil
                  <small className="muted">
                    Pasfoto formal 3 × 4 cm. Format WebP/PNG/JPG (maks. 3 MB).
                    {pickedName ? ' · Dipilih: ' + pickedName : ''}
                  </small>
                  <input name="photo" type="file" required accept="image/webp,image/png,image/jpeg" onChange={onPickPhoto} />
                </label>
              </div>
              <div className="inline-form">
                <button className="btn primary">Simpan Foto Profil</button>
              </div>
            </Form>
            {d.has_photo && (
              <div style={{ marginTop: 10 }}>
                <Form
                  app={app}
                  d={d}
                  action="/account/photo/delete"
                  confirm="Hapus foto profil Anda saat ini?"
                  confirmTitle="Hapus Foto Profil"
                  confirmLabel="Ya, Hapus"
                >
                  <button className="btn soft small">Hapus Foto Profil</button>
                </Form>
              </div>
            )}
          </Card>
        )}
      </div>

      <Card title="Ubah Kata Sandi">
        <Form app={app} d={d} action="/password" cls="form-stack">
          {[
            ['old', 'Kata sandi saat ini'],
            ['new', 'Kata sandi baru (minimal 12 karakter)'],
            ['confirm', 'Konfirmasi kata sandi baru'],
          ].map(([n, l]) => (
            <label key={n}>
              {l}
              <input name={n} type="password" required minLength={n === 'old' ? undefined : 12} autoComplete={n === 'old' ? 'current-password' : 'new-password'} />
            </label>
          ))}
          <button className="btn primary">Simpan kata sandi</button>
        </Form>
      </Card>
    </div>
  );
}

export function CredentialResult({ d }) {
  const [feedback, setFeedback] = React.useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText('Username: ' + d.generated.login + '\nPassword: ' + d.generated.password);
      setFeedback('Username dan password disalin.');
    } catch {
      setFeedback('Salin username dan password dari kolom di bawah secara manual.');
    }
  };
  return (
    <>
      <div className="flash">
        {d.generated.kind === 'reset'
          ? 'Password berhasil direset. Akun dan data tetap tersimpan; gunakan password baru untuk login.'
          : 'Akun berhasil dibuat.'} Sampaikan kredensial secara privat.
      </div>
      <div className="form-stack">
        <label>Username<input name="generated_login" readOnly value={d.generated.login} onFocus={e => e.target.select()} /></label>
        <label>Password sementara<input name="generated_password" readOnly value={d.generated.password} onFocus={e => e.target.select()} /></label>
        <div className="v76-mode">
          <button type="button" className="btn primary" onClick={copy}>Salin username &amp; password</button>
          <a href="/pengguna" className="btn soft">Kembali</a>
        </div>
        <small aria-live="polite">{feedback}</small>
      </div>
    </>
  );
}

export function Accounts({ app, d }) {
  return (
    <>
      <Card title="Manajemen Pengguna">
        {d.generated ? (
          <CredentialResult d={d} />
        ) : (
          <Table
            head={['Nama', 'Peran', 'Login ID', 'Status sandi', 'Tindakan']}
            rows={(d.accounts || []).map(a => [
              a.name,
              ROLE[a.role],
              a.login,
              a.local_initial ? 'Awal / reset' : 'Aktif',
              a.role !== 'kajur' && (d.u.role === 'kajur' || a.role === 'admin') ? (
                <Form app={app} d={d} action={'/pengguna/' + a.id + '/reset'} confirm="Reset password akun ini? Akun dan data tetap tersimpan, password lama tidak berlaku.">
                  <input type="hidden" name="confirm" value="yes" />
                  <button className="btn soft small">Reset Password</button>
                </Form>
              ) : '—',
            ])}
          />
        )}
      </Card>
      {!d.generated && (
        <Card title="Buat akun">
          <Form app={app} d={d} action="/pengguna/create" cls="form-stack">
            <label className="v75-role-field">
              Peran
              <Select name="role" options={(d.u.role === 'kajur' ? ['dosen', 'mahasiswa', 'admin', 'kajur'] : ['dosen', 'mahasiswa']).map(r => [r, ROLE[r]])} />
            </label>
            <label>NIM / nama dosen<input name="ref" list="advisor-catalog" /></label>
            <datalist id="advisor-catalog">{(d.advisors || []).map(a => <option key={a} value={a} />)}</datalist>
            <label>ID login (opsional untuk mahasiswa)<input name="login" /></label>
            <button className="btn primary">Buat akun</button>
          </Form>
        </Card>
      )}
    </>
  );
}

export function Audit({ app, d }) {
  const values = items => items?.length
    ? <ul className="v75-audit-values">{items.map((v, i) => <li key={i}>{v.label && <b>{v.label}: </b>}{v.value}</li>)}</ul>
    : '—';
  return (
    <Card title="Log Perubahan">
      <Form app={app} d={d} action="/audit" method="get" cls="filterbar">
        <input name="q" defaultValue={d.query?.q || ''} placeholder="Cari tindakan, akun, NIM" />
        <button className="btn primary">Cari</button>
      </Form>
      <Table
        head={['Waktu', 'Akun', 'Tindakan', 'Target', 'Sebelum', 'Sesudah', 'Alasan']}
        rows={(d.audit_rows || []).map(a => [a.created, a.actor, a.action, a.target, values(a.before_display), values(a.after_display), a.reason || '—'])}
      />
      <Paging d={d} />
    </Card>
  );
}

export function Guide({ d }) {
  return (
    <Card title="Informasi Sistem">
      <div className="prose">
        <h3>Mulai menggunakan portal</h3>
        <p>Gunakan navigasi samping, filter pencarian, dan TI Academic Assistant untuk mengakses seluruh layanan akademik Program Studi Teknik Informatika UHO secara terpadu.</p>
        <h3>Pemantauan &amp; Estimasi Kelulusan</h3>
        <p>Sistem menghitung perkiraan lama studi dan identifikasi dini kebutuhan pendampingan menggunakan capaian semester 4 (IPK, SKS kumulatif, mata kuliah mengulang, semester cuti, dan prestasi kuliah terverifikasi hingga semester 4) dengan ambang tepat waktu 48 bulan.</p>
        <h3>Penetapan PA &amp; Bimbingan Akademik</h3>
        <p>Mahasiswa baru atau mahasiswa aktif tanpa Penasihat Akademik dapat mengisi minat bakat agar selaras dengan rekomendasi dosen PA. Pengajuan jadwal bimbingan disetujui Dosen PA, dan setelah 4 sesi selesai akan diteruskan ke Ketua Jurusan untuk pengesahan Kartu Kontrol PDF beserta QR verifikasi.</p>
        <h3>Tugas Akhir &amp; Evaluasi Perkuliahan</h3>
        <p>Mahasiswa dapat memeriksa kemiripan judul dan keselarasan roadmap sebelum mengajukan judul TA. Setelah pengajuan masuk, pembimbing dan penguji ditetapkan oleh Admin Prodi dan progres dipantau sesuai batas tahap. Pada akhir perkuliahan, EDOM diisi secara anonim dan hasil agregat hanya ditampilkan bila minimal 5 responden terpenuhi.</p>
      </div>
    </Card>
  );
}

export function AuditMetodologiPage({ d }) {
  const [tab, setTab] = React.useState('jadwal');
  const [taData, setTaData] = React.useState(null);
  const [edom, setEdom] = React.useState(null);
  const [health4, setHealth4] = React.useState(null);
  const [err, setErr] = React.useState('');

  React.useEffect(() => {
    let live = true;
    Promise.all([
      fetch('/api/topik1/jadwal', { headers: { Accept: 'application/json' }, credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/edom/data?semester=' + (d.query?.semester || '2025.2'), { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/topik4/health', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).catch(() => null),
    ]).then(([t1, ed, h4]) => {
      if (!live) return;
      setTaData(t1);
      setEdom(ed);
      setHealth4(h4);
    }).catch(e => live && setErr(e.message));
    return () => { live = false; };
  }, []);

  const benchmark = taData?.benchmark || [];
  const mm = taData?.milp_meta || {};
  const milpAudit = mm.audit || {};

  return (
    <>
      <div className="v71-guide-strip" style={{ marginBottom: 12 }}>
        <span><b>Panel Audit Metodologi &amp; Model (Khusus Ketua Jurusan):</b> Halaman ini merangkum evaluasi algoritmik dan arsitektur model yang berjalan di balik layar tanpa mengganggu tampilan operasional harian.</span>
      </div>
      <div className="v6-tabs v8-subtabs">
        {[
          ['jadwal', 'Optimasi Jadwal & Rekomendasi TA'],
          ['edom', 'Klasterisasi Komentar EDOM & CSV'],
          ['prediksi', 'Estimasi Studi & Kemiripan Judul'],
        ].map(([k, lbl]) => (
          <button key={k} type="button" className={'btn ' + (tab === k ? 'primary' : 'soft')} onClick={() => setTab(k)}>{lbl}</button>
        ))}
      </div>
      {err && <div className="error" role="alert">{err}</div>}
      {tab === 'jadwal' && (
        <Card
          title="Evaluasi Model Penjadwalan &amp; Rekomendasi Pembimbing TA"
          sub={mm.metode ? `Metode terpilih: ${mm.metode} · Terjadwal: ${milpAudit.total_terjadwal ?? '—'} kandidat` : 'Benchmark penjadwalan 4 ruangan khusus hari Jumat (Pagi, Siang, Sore).'}
        >
          {benchmark.length ? (
            <Table
              head={['Metode', 'Status', 'Detik', 'Gap (%)', 'Terjadwal', 'Hari', 'Irisan Slot', 'Maks / Hari', 'Kelayakan']}
              rows={benchmark.map(b => [
                <b>{b.Metode}</b>,
                b.Status,
                b.Detik,
                b.Gap_Pct || '—',
                b.Terjadwal,
                b.Hari,
                b.Bentrok_Slot,
                b.Maks_Per_Hari,
                b.Valid === 'True' ? <span className="pill success">Valid</span> : <span className="pill danger">Tidak layak</span>,
              ])}
            />
          ) : (
            <p className="muted">Memuat benchmark penjadwalan…</p>
          )}
          <div className="v75-risk-grid" style={{ marginTop: 12 }}>
            <div><small>Pencocokan Pembimbing</small><b>TF-IDF + BM25 + Reciprocal Rank Fusion (RRF)</b></div>
            <div><small>Penjadwalan Ujian Jumat</small><b>SciPy HiGHS MILP (3 sesi × 4 ruangan)</b></div>
            <div><small>Batas Beban Dosen</small><b>8 P1 · 8 P2 · 8 Penguji (Soft Limit)</b></div>
          </div>
        </Card>
      )}
      {tab === 'edom' && (
        edom ? (
          <React.Suspense fallback={<Card title="Memuat evaluasi model EDOM…" />}>
            <EdomModelAuditView edom={edom} csrf={d.csrf} onEdomUpdate={setEdom} />
          </React.Suspense>
        ) : (
          <Card title="Memuat evaluasi model EDOM…" />
        )
      )}
      {tab === 'prediksi' && (
        <Card title="Parameter Model Estimasi Studi &amp; Deteksi Kemiripan Judul" sub="Konfigurasi model yang terpasang pada portal akademik.">
          <div className="v75-risk-grid">
            <div><small>Model Estimasi Lama Studi</small><b>{d.model_version || 'Ridge Regression V7.2'}</b></div>
            <div><small>Snapshot Data</small><b>{d.snapshot || '—'}</b></div>
            <div><small>Ambang Kelulusan Tepat Waktu</small><b>48 bulan (8 semester)</b></div>
            <div><small>Fitur Prediksi</small><b>IPK Sem 4, SKS Sem 4, MK Mengulang, Cuti, Prestasi</b></div>
            <div><small>Deteksi Kemiripan Judul</small><b>TF-IDF Unigram + Bigram Cosine Similarity</b></div>
            <div><small>Arsip Judul TA Terindeks</small><b>{health4?.total_ta ?? health4?.ta_count ?? 'Aktif'} arsip</b></div>
          </div>
        </Card>
      )}
    </>
  );
}
