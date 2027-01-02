import React from 'react';
import { createPortal } from 'react-dom';
import { ROLE } from '../../lib/formatters.js';
import { Card, Form, Icon, Loading, MotionToggle, PageJump, Paging, Select, Stat, Table } from '../../components/CommonUI.jsx';
import { StyledSelect } from '../../components/StyledSelect.jsx';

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
            sub="Unggah foto WebP (disarankan), PNG, atau JPG maks. 3 MB, ukuran gambar akan disesuaikan secara otomatis."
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

function deriveAngkatanFromNim(raw) {
  const clean = String(raw || '').trim().toUpperCase();
  const m = clean.match(/^E1E1(\d{2})/);
  return m ? '20' + m[1] : '';
}

const ROLE_BADGE_CLASS = {
  kajur: 'maba-role-kajur',
  admin: 'maba-role-admin',
  dosen: 'maba-role-dosen',
  mahasiswa: 'maba-role-mhs',
};

export function CredentialResult({ d, onClose, onCreateAnother }) {
  const [feedback, setFeedback] = React.useState('');
  const g = d.generated || {};
  const isMaba = g.kind === 'maba';
  const copy = async () => {
    const lines = [
      ...(g.name ? ['Nama: ' + g.name] : []),
      'Username: ' + g.login,
      'Password: ' + g.password,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      setFeedback('Username dan password berhasil disalin ke clipboard.');
    } catch {
      setFeedback('Salin username dan password dari kolom di bawah secara manual.');
    }
  };
  return (
    <section className="card v6-card maba-cred-card" role="status" aria-live="polite">
      <div className="maba-cred-head">
        <div className="maba-cred-title">
          <span className="maba-cred-icon" aria-hidden="true"><Icon name="check" /></span>
          <div>
            <h3>
              {g.kind === 'reset'
                ? 'Password Akun Berhasil Direset'
                : isMaba
                  ? 'Akun Mahasiswa Baru Berhasil Dibuat'
                  : 'Akun Baru Berhasil Dibuat'}
            </h3>
            <p>
              {g.kind === 'reset'
                ? 'Akun dan data tetap tersimpan; sampaikan password baru berikut secara privat.'
                : isMaba
                  ? (g.student_created === false
                      ? 'Akun login berhasil ditautkan ke data mahasiswa eksisting dan langsung aktif.'
                      : 'Data mahasiswa baru dan akun login portal langsung aktif dan siap digunakan.')
                  : 'Akun berhasil dibuat. Sampaikan kredensial berikut secara privat.'}
            </p>
          </div>
        </div>
        {isMaba && (
          <span className="pill success">
            {g.student_created === false ? 'Ditautkan ke Data Eksisting' : 'Data Baru + Akun Aktif'}
          </span>
        )}
      </div>

      {isMaba && (
        <div className="maba-cred-meta">
          <div><small>Nama Lengkap</small><b>{g.name || '—'}</b></div>
          <div><small>NIM / Username</small><b className="maba-mono">{g.login}</b></div>
          <div><small>Angkatan</small><b>{g.angkatan || '—'}</b></div>
          <div><small>Dosen PA</small><b>{g.advisor || 'Belum ditetapkan'}</b></div>
        </div>
      )}

      <div className="maba-cred-fields">
        <label>
          Username (Login ID)
          <input name="generated_login" className="maba-mono" readOnly value={g.login || ''} onFocus={e => e.target.select()} />
        </label>
        <label>
          {g.kind === 'reset' ? 'Password sementara' : 'Kata sandi awal'}
          <input name="generated_password" className="maba-mono" readOnly value={g.password || ''} onFocus={e => e.target.select()} />
        </label>
      </div>

      <div className="t1-actions" style={{ marginTop: 12 }}>
        <button type="button" className="btn primary" onClick={copy}>
          <Icon name="check" /> Salin Username &amp; Password
        </button>
        {['admin', 'kajur'].includes(d.u?.role) && onCreateAnother && (
          <button type="button" className="btn soft" onClick={onCreateAnother}>
            + Buat Akun Mahasiswa Baru Lagi
          </button>
        )}
        {onClose ? (
          <button type="button" className="btn soft" onClick={onClose}>Tutup</button>
        ) : (
          <a href="/pengguna" className="btn soft">Kembali</a>
        )}
      </div>
      {feedback && <small className="maba-copy-ok" aria-live="polite">{feedback}</small>}
    </section>
  );
}

function CreateMabaAccountModal({ open, onClose, app, d }) {
  const [nim, setNim] = React.useState('');
  const [nama, setNama] = React.useState('');
  const [advisor, setAdvisor] = React.useState('');
  const [jenisKelamin, setJenisKelamin] = React.useState('');
  const [jalurMasuk, setJalurMasuk] = React.useState('');
  const [asalDaerah, setAsalDaerah] = React.useState('');
  const [noHp, setNoHp] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [passwordMode, setPasswordMode] = React.useState('nim');
  const [customPassword, setCustomPassword] = React.useState('');
  const [showPw, setShowPw] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');

  const angkatan = deriveAngkatanFromNim(nim);
  const cleanNim = nim.trim().toUpperCase();

  React.useEffect(() => {
    if (!open) return;
    setErr('');
    const onKey = e => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    const id = window.setTimeout(() => document.getElementById('maba-nim-input')?.focus(), 45);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(id);
    };
  }, [open, busy, onClose]);

  const resetFields = () => {
    setNim('');
    setNama('');
    setAdvisor('');
    setJenisKelamin('');
    setJalurMasuk('');
    setAsalDaerah('');
    setNoHp('');
    setEmail('');
    setPasswordMode('nim');
    setCustomPassword('');
    setShowPw(false);
    setErr('');
  };

  if (!open || typeof document === 'undefined') return null;

  const advisorOpts = [
    { value: '', label: 'Belum ditetapkan (bisa diajukan nanti)' },
    ...(d.advisors || []).map(a => ({ value: a, label: a })),
  ];
  const genderOpts = [
    { value: '', label: 'Pilih jenis kelamin' },
    { value: 'Laki-laki', label: 'Laki-laki' },
    { value: 'Perempuan', label: 'Perempuan' },
  ];
  const jalurOpts = [
    { value: '', label: 'Pilih jalur masuk' },
    { value: 'SNBP', label: 'SNBP' },
    { value: 'SNBT', label: 'SNBT' },
    { value: 'SMMPTN / Mandiri', label: 'SMMPTN / Mandiri' },
    { value: 'Pindahan / Alih Jenjang', label: 'Pindahan / Alih Jenjang' },
  ];

  const handleSubmit = async e => {
    e.preventDefault();
    setErr('');
    if (!/^E1E1\d{2}[A-Z0-9]{2,8}$/.test(cleanNim)) {
      setErr('Format NIM wajib diawali E1E1 + 2 digit angkatan + nomor urut (contoh: E1E126001).');
      return;
    }
    if (nama.trim().length < 2) {
      setErr('Nama lengkap mahasiswa wajib diisi minimal 2 karakter.');
      return;
    }
    if (passwordMode === 'custom' && (customPassword.length < 6 || customPassword.length > 128)) {
      setErr('Kata sandi manual harus terdiri dari 6–128 karakter.');
      return;
    }

    const fd = new FormData();
    fd.append('csrf', d.csrf || '');
    fd.append('nim', cleanNim);
    fd.append('angkatan', angkatan);
    fd.append('nama_mahasiswa', nama.trim());
    fd.append('advisor', advisor);
    fd.append('jenis_kelamin', jenisKelamin);
    fd.append('jalur_masuk', jalurMasuk);
    fd.append('asal_daerah', asalDaerah.trim());
    fd.append('no_hp', noHp.trim());
    fd.append('email', email.trim());
    fd.append('password_mode', passwordMode);
    if (passwordMode === 'custom') fd.append('custom_password', customPassword);

    setBusy(true);
    try {
      const res = await fetch('/api/pengguna/mahasiswa-baru', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.detail || 'Gagal membuat akun mahasiswa baru (' + res.status + ').');
        return;
      }
      resetFields();
      onClose();
      app.apply(data, '/pengguna');
      app.notify('Akun mahasiswa baru ' + (data.generated?.login || cleanNim) + ' berhasil dibuat.');
    } catch (ex) {
      setErr(ex.message || 'Gagal menghubungi server.');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="t1-modal-bg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="maba-modal-title"
      onClick={e => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="t1-modal t1-modal-wide maba-modal">
        <div className="t1-modal-head t1-modal-head-primary">
          <div>
            <span className="maba-modal-eyebrow">KHUSUS KETUA JURUSAN</span>
            <h3 id="maba-modal-title"><Icon name="cap" /> Buat Akun Mahasiswa Baru</h3>
            <p>Daftarkan data mahasiswa baru sekaligus buat akun login portal akademik dalam satu langkah.</p>
          </div>
          <button
            type="button"
            className="t1-modal-close"
            aria-label="Tutup modal"
            disabled={busy}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="maba-form-stack">
          {err && <div className="error" role="alert">{err}</div>}

          <div className="maba-form-grid">
            <label>
              <span>NIM Mahasiswa <b className="red-text">*</b></span>
              <input
                id="maba-nim-input"
                name="nim"
                required
                maxLength={14}
                value={nim}
                onChange={e => setNim(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                placeholder="Contoh: E1E126001"
                autoComplete="off"
              />
            </label>

            <label>
              <span>Angkatan</span>
              <input
                name="angkatan"
                readOnly
                value={angkatan}
                placeholder="Otomatis dari NIM (E1E1xx…)"
                autoComplete="off"
              />
            </label>

            <label className="maba-col-span">
              <span>Nama Lengkap Mahasiswa <b className="red-text">*</b></span>
              <input
                name="nama_mahasiswa"
                required
                maxLength={160}
                value={nama}
                onChange={e => setNama(e.target.value)}
                placeholder="Nama lengkap sesuai data penerimaan"
                autoComplete="off"
              />
            </label>

            <div className="maba-field-wrap">
              <span className="maba-field-label">Dosen PA (opsional)</span>
              <StyledSelect
                value={advisor}
                options={advisorOpts}
                onChange={setAdvisor}
                variant="form"
                searchable
                placeholder="Belum ditetapkan"
                menuTitle="Pilih Dosen PA"
                searchPlaceholder="Cari nama dosen…"
                ariaLabel="Dosen PA"
              />
            </div>

            <div className="maba-field-wrap">
              <span className="maba-field-label">Jenis Kelamin (opsional)</span>
              <StyledSelect
                value={jenisKelamin}
                options={genderOpts}
                onChange={setJenisKelamin}
                variant="form"
                placeholder="Pilih jenis kelamin"
                menuTitle="Pilih Jenis Kelamin"
                ariaLabel="Jenis Kelamin"
              />
            </div>

            <div className="maba-field-wrap">
              <span className="maba-field-label">Jalur Masuk (opsional)</span>
              <StyledSelect
                value={jalurMasuk}
                options={jalurOpts}
                onChange={setJalurMasuk}
                variant="form"
                placeholder="Pilih jalur masuk"
                menuTitle="Pilih Jalur Masuk"
                ariaLabel="Jalur Masuk"
              />
            </div>

            <label>
              <span>Asal Daerah (opsional)</span>
              <input
                name="asal_daerah"
                maxLength={100}
                value={asalDaerah}
                onChange={e => setAsalDaerah(e.target.value)}
                placeholder="Kota / Kabupaten"
              />
            </label>

            <label>
              <span>No. HP / WhatsApp (opsional)</span>
              <input
                name="no_hp"
                maxLength={25}
                value={noHp}
                onChange={e => setNoHp(e.target.value)}
                placeholder="Contoh: 081234567890"
              />
            </label>

            <label>
              <span>Email Mahasiswa (opsional)</span>
              <input
                name="email"
                type="email"
                maxLength={120}
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="nama@uho.ac.id"
              />
            </label>
          </div>

          <div className="maba-auth-box">
            <div className="maba-auth-head">
              <div>
                <b>Pengaturan Akun Login</b>
                <small>Mahasiswa langsung dapat login melalui portal Mahasiswa menggunakan NIM.</small>
              </div>
              <span className="maba-login-preview">
                ID Login: <strong className="maba-mono">{cleanNim || 'Sesuai NIM'}</strong>
              </span>
            </div>

            <div className="maba-seg" role="radiogroup" aria-label="Mode kata sandi awal">
              {[
                ['nim', 'Samakan dengan NIM'],
                ['auto', 'Acak otomatis'],
                ['custom', 'Isi manual'],
              ].map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  role="radio"
                  aria-checked={passwordMode === val}
                  className={'maba-seg-btn' + (passwordMode === val ? ' active' : '')}
                  onClick={() => setPasswordMode(val)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {passwordMode === 'nim' && (
              <div className="maba-pw-hint">
                Kata sandi awal otomatis disamakan dengan NIM:{' '}
                <b className="maba-mono">{cleanNim || 'E1E126XXX'}</b>
              </div>
            )}
            {passwordMode === 'auto' && (
              <div className="maba-pw-hint">
                Sistem akan menghasilkan kata sandi acak yang kuat dan menampilkannya setelah akun dibuat.
              </div>
            )}
            {passwordMode === 'custom' && (
              <div className="maba-custom-pw">
                <input
                  type={showPw ? 'text' : 'password'}
                  name="custom_password"
                  minLength={6}
                  maxLength={128}
                  required
                  value={customPassword}
                  onChange={e => setCustomPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="btn soft small"
                  onClick={() => setShowPw(v => !v)}
                >
                  {showPw ? 'Sembunyikan' : 'Lihat'}
                </button>
              </div>
            )}
          </div>

          <div className="t1-modal-footer">
            <div className="t1-actions">
              <button type="submit" className="btn primary" disabled={busy}>
                <Icon name="check" /> {busy ? 'Membuat Akun…' : 'Buat Akun Mahasiswa Baru'}
              </button>
              <button type="button" className="btn soft" onClick={onClose} disabled={busy}>
                Batal
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

function CreateOtherAccountModal({ open, onClose, app, d }) {
  const isKajur = ['admin', 'kajur'].includes(d.u?.role);
  const roleChoices = (isKajur ? ['dosen', 'mahasiswa', 'admin', 'kajur'] : ['dosen', 'mahasiswa']).map(r => ({
    value: r,
    label: ROLE[r],
  }));
  const [role, setRole] = React.useState('dosen');
  const [refVal, setRefVal] = React.useState('');
  const [loginId, setLoginId] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');

  React.useEffect(() => {
    if (!open) return;
    setErr('');
    const onKey = e => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const advisorOpts = [
    { value: '', label: 'Pilih nama dosen PA' },
    ...(d.advisors || []).map(a => ({ value: a, label: a })),
  ];

  const handleSubmit = async e => {
    e.preventDefault();
    setErr('');
    const fd = new FormData();
    fd.append('csrf', d.csrf || '');
    fd.append('role', role);
    fd.append('ref', role === 'mahasiswa' ? refVal.trim().toUpperCase() : refVal.trim());
    fd.append('login', loginId.trim());
    setBusy(true);
    try {
      const res = await fetch('/api/pengguna/create', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.detail || 'Gagal membuat akun (' + res.status + ').');
        return;
      }
      setRefVal('');
      setLoginId('');
      onClose();
      app.apply(data, '/pengguna');
      app.notify('Akun ' + (data.generated?.login || '') + ' berhasil dibuat.');
    } catch (ex) {
      setErr(ex.message || 'Gagal menghubungi server.');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="t1-modal-bg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="other-acc-modal-title"
      onClick={e => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="t1-modal">
        <div className="t1-modal-head t1-modal-head-primary">
          <div>
            <h3 id="other-acc-modal-title"><Icon name="users" /> Buat Akun Pengguna</h3>
            <p>Buat akun untuk Dosen PA, mahasiswa eksisting, atau peran administrasi.</p>
          </div>
          <button
            type="button"
            className="t1-modal-close"
            aria-label="Tutup modal"
            disabled={busy}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="maba-form-stack">
          {err && <div className="error" role="alert">{err}</div>}

          <div className="maba-field-wrap">
            <span className="maba-field-label">Peran Akun</span>
            <StyledSelect
              value={role}
              options={roleChoices}
              onChange={v => {
                setRole(v);
                setRefVal('');
              }}
              variant="form"
              menuTitle="Pilih Peran"
              ariaLabel="Peran Akun"
            />
          </div>

          {role === 'dosen' && (
            <div className="maba-field-wrap">
              <span className="maba-field-label">Nama Dosen PA <b className="red-text">*</b></span>
              <StyledSelect
                value={refVal}
                options={advisorOpts}
                onChange={setRefVal}
                variant="form"
                searchable
                placeholder="Pilih dosen dari katalog…"
                menuTitle="Pilih Dosen PA"
                searchPlaceholder="Cari nama dosen…"
                ariaLabel="Nama Dosen PA"
              />
            </div>
          )}

          {role === 'mahasiswa' && (
            <label>
              <span>NIM Mahasiswa Terdaftar <b className="red-text">*</b></span>
              <input
                name="ref"
                required
                value={refVal}
                onChange={e => setRefVal(e.target.value.toUpperCase())}
                placeholder="Contoh: E1E124001"
                autoComplete="off"
              />
            </label>
          )}

          {role !== 'mahasiswa' && (
            <label>
              <span>ID Login (Username / NIP) <b className="red-text">*</b></span>
              <input
                name="login"
                required
                minLength={3}
                maxLength={80}
                value={loginId}
                onChange={e => setLoginId(e.target.value)}
                placeholder={role === 'dosen' ? 'Contoh: NIP atau kode singkat' : 'Username login (3–80 karakter)'}
                autoComplete="off"
              />
            </label>
          )}

          <div className="t1-modal-footer">
            <div className="t1-actions">
              <button type="submit" className="btn primary" disabled={busy}>
                <Icon name="check" /> {busy ? 'Membuat…' : 'Buat Akun'}
              </button>
              <button type="button" className="btn soft" onClick={onClose} disabled={busy}>
                Batal
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

export function Accounts({ app, d }) {
  const [mabaOpen, setMabaOpen] = React.useState(false);
  const [otherOpen, setOtherOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState('');
  const [pg, setPg] = React.useState(1);
  const [dismissedGen, setDismissedGen] = React.useState(false);

  const genKey = d.generated ? `${d.generated.kind || ''}:${d.generated.login || ''}:${d.generated.password || ''}` : '';
  React.useEffect(() => {
    setDismissedGen(false);
  }, [genKey]);

  const isKajur = ['admin', 'kajur'].includes(d.u?.role);
  const accounts = d.accounts || [];
  const totalCount = accounts.length;
  const mhsCount = accounts.filter(a => a.role === 'mahasiswa').length;
  const dosenCount = accounts.filter(a => a.role === 'dosen').length;
  const staffCount = accounts.filter(a => a.role === 'admin' || a.role === 'kajur').length;

  const ql = search.trim().toLowerCase();
  const qPhoneDigits = search.replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '').replace(/\D/g, '');
  const isPhoneSearch = /^[\d+\-\s().–—−]+$/.test(search.replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '').trim()) && qPhoneDigits.length >= 2;
  const normHpLocal = d => (d.startsWith('62') ? '0' + d.slice(2) : d.startsWith('8') ? '0' + d : d);
  const filtered = React.useMemo(() => {
    return accounts.filter(a => {
      if (roleFilter && a.role !== roleFilter) return false;
      if (!ql) return true;
      const hay = [a.name, a.login, a.ref, a.phone, a.advisor, a.angkatan, ROLE[a.role]].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(ql)) return true;
      if (isPhoneSearch && a.phone) {
        const hpD = String(a.phone).replace(/\D/g, '');
        if (hpD && (hpD.includes(qPhoneDigits) || normHpLocal(hpD).includes(normHpLocal(qPhoneDigits)))) return true;
      }
      return false;
    });
  }, [accounts, roleFilter, ql, isPhoneSearch, qPhoneDigits]);

  const perPage = 15;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const curPage = Math.min(pg, totalPages);
  const pageRows = filtered.slice((curPage - 1) * perPage, curPage * perPage);
  const pageNumbers = [...new Set([1, ...Array.from({ length: 5 }, (_, i) => curPage + i - 2).filter(i => i > 0 && i <= totalPages), totalPages])].sort((a, b) => a - b);

  const roleFilterOpts = [
    { value: '', label: 'Semua peran' },
    { value: 'mahasiswa', label: 'Mahasiswa (' + mhsCount + ')' },
    { value: 'dosen', label: 'Dosen PA (' + dosenCount + ')' },
    { value: 'admin', label: 'Administrator' },
    { value: 'kajur', label: 'Ketua Jurusan' },
  ];

  return (
    <>
      <div className="stats">
        <Stat name="Total Akun" v={totalCount} icon="users" color="blue" sub="Seluruh akun terdaftar" />
        <Stat name="Akun Mahasiswa" v={mhsCount} icon="cap" color="green" sub="Login menggunakan NIM" />
        <Stat name="Akun Dosen PA" v={dosenCount} icon="user" color="amber" sub="Login NIP / kode dosen" />
        <Stat name="Admin &amp; Kajur" v={staffCount} icon="lock" color="blue" sub="Pengelola program studi" />
      </div>

      {d.generated && !dismissedGen && (
        <CredentialResult
          d={d}
          onClose={() => setDismissedGen(true)}
          onCreateAnother={isKajur ? () => { setDismissedGen(true); setMabaOpen(true); } : undefined}
        />
      )}

      <Card
        title="Daftar Akun Pengguna"
        sub={
          isKajur
            ? `Menampilkan ${filtered.length} dari ${totalCount} akun · Pengelola prodi dapat mendaftarkan akun mahasiswa baru secara langsung.`
            : `Menampilkan ${filtered.length} dari ${totalCount} akun terdaftar.`
        }
        action={
          <div className="t1-actions">
            {isKajur ? (
              <>
                <button type="button" className="btn primary" onClick={() => setMabaOpen(true)}>
                  <Icon name="cap" /> + Buat Akun Mahasiswa Baru
                </button>
                <button type="button" className="btn soft" onClick={() => setOtherOpen(true)}>
                  + Akun Lainnya
                </button>
              </>
            ) : (
              <button type="button" className="btn primary" onClick={() => setOtherOpen(true)}>
                + Buat Akun
              </button>
            )}
          </div>
        }
      >
        <div className="t1-search-row">
          <label className="v71-search-field">
            <span>Pencarian pengguna</span>
            <div className="v71-search-input">
              <Icon name="search" />
              <input
                type="search"
                value={search}
                onChange={e => { setSearch(e.target.value); setPg(1); }}
                placeholder="Cari nama, NIM, No. HP, ID login, atau Dosen PA…"
                aria-label="Cari nama, NIM, No. HP, ID login, atau Dosen PA"
              />
            </div>
          </label>
          <div className="maba-filter-select">
            <span className="maba-field-label">Peran</span>
            <StyledSelect
              value={roleFilter}
              options={roleFilterOpts}
              onChange={v => { setRoleFilter(v); setPg(1); }}
              variant="filter"
              placeholder="Semua peran"
              menuTitle="Filter Peran"
              ariaLabel="Filter Peran"
            />
          </div>
          {(search || roleFilter) && (
            <button
              type="button"
              className="btn soft"
              onClick={() => { setSearch(''); setRoleFilter(''); setPg(1); }}
            >
              Reset
            </button>
          )}
        </div>

        <Table
          head={['Pengguna', 'Peran', 'Login ID', 'Status Sandi', 'Tindakan']}
          rows={pageRows.map(a => {
            const initial = String(a.name || a.login || '?').trim().charAt(0).toUpperCase();
            const subParts = [];
            if (a.angkatan) subParts.push('Angkatan ' + a.angkatan);
            if (a.advisor) subParts.push('PA: ' + a.advisor);
            else if (a.role === 'mahasiswa') subParts.push('PA belum ditetapkan');
            const canReset = a.role !== 'kajur' && (isKajur || a.role !== 'admin');
            return [
              <div className="person">
                <span className="avatar">{initial}</span>
                <div>
                  <b>{a.name}</b>
                  {subParts.length > 0 && <small>{subParts.join(' · ')}</small>}
                </div>
              </div>,
              <span className={'maba-role-pill ' + (ROLE_BADGE_CLASS[a.role] || '')}>{ROLE[a.role] || a.role}</span>,
              <code className="maba-login-code">{a.login}</code>,
              a.local_initial
                ? <span className="pill pending">Awal / reset</span>
                : <span className="pill success">Aktif</span>,
              canReset ? (
                <Form
                  app={app}
                  d={d}
                  action={'/pengguna/' + a.id + '/reset'}
                  confirm={'Reset password akun ' + a.login + '? Akun dan data tetap tersimpan, password lama tidak berlaku.'}
                  confirmTitle="Reset Kata Sandi"
                  confirmLabel="Ya, Reset"
                >
                  <input type="hidden" name="confirm" value="yes" />
                  <button className="btn soft small">Reset Password</button>
                </Form>
              ) : '—',
            ];
          })}
        />

        {totalPages > 1 && (
          <nav className="pagination v71-pagination" aria-label="Navigasi halaman akun">
            <small>Halaman <b>{curPage}</b> dari {totalPages}</small>
            <div className="v71-page-controls">
              <div className="v71-page-links">
                <button
                  type="button"
                  className={'v71-page-btn' + (curPage <= 1 ? ' disabled' : '')}
                  disabled={curPage <= 1}
                  onClick={() => setPg(curPage - 1)}
                  aria-label="Halaman sebelumnya"
                >
                  ‹
                </button>
                {pageNumbers.map((i, k) => (
                  <React.Fragment key={i}>
                    {k > 0 && i - pageNumbers[k - 1] > 1 && <span className="v71-page-gap">…</span>}
                    <button
                      type="button"
                      className={'v71-page-btn' + (i === curPage ? ' current' : '')}
                      onClick={() => setPg(i)}
                      aria-label={'Halaman ' + i}
                      aria-current={i === curPage ? 'page' : undefined}
                    >
                      {i}
                    </button>
                  </React.Fragment>
                ))}
                <button
                  type="button"
                  className={'v71-page-btn' + (curPage >= totalPages ? ' disabled' : '')}
                  disabled={curPage >= totalPages}
                  onClick={() => setPg(curPage + 1)}
                  aria-label="Halaman berikutnya"
                >
                  ›
                </button>
              </div>
              <PageJump page={curPage} pages={totalPages} onJump={setPg} />
            </div>
          </nav>
        )}
      </Card>

      {isKajur && (
        <CreateMabaAccountModal
          open={mabaOpen}
          onClose={() => setMabaOpen(false)}
          app={app}
          d={d}
        />
      )}
      <CreateOtherAccountModal
        open={otherOpen}
        onClose={() => setOtherOpen(false)}
        app={app}
        d={d}
      />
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
            <Loading compact />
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
          <React.Suspense fallback={<Loading />}>
            <EdomModelAuditView edom={edom} csrf={d.csrf} onEdomUpdate={setEdom} />
          </React.Suspense>
        ) : (
          <Loading />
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
