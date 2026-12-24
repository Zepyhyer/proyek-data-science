import React from 'react';
import { ROLE } from '../../lib/formatters.js';
import { Brand, Form, Icon, MotionToggle } from '../../components/CommonUI.jsx';

export function Login({ app, d }) {
  const kajur = d.kajur_login || location.pathname === '/kajur/login';
  const role = kajur ? 'kajur' : app.state.role === 'kajur' ? 'dosen' : app.state.role;
  return (
    <main className="login-shell">
      <section className="login-card">
        <div className="login-visual v7-login-visual">
          <img className="v7-login-photo" src="/static/campus-uho.webp" alt="Gedung Soleh Solahuddin UHO" />
          <Brand />
          <div className="v7-login-copy">
            <span className="eyebrow">PORTAL AKADEMIK</span>
            <h1>Pantau perkembangan.<br />Persiapkan kelulusan.</h1>
            <p>Sistem Informasi Akademik Terpadu TI UHO</p>
          </div>
          <footer className="v7-login-features">
            <svg viewBox="0 0 600 45" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 28Q120 0 270 25T600 8V45H0Z" fill="#f7c642" />
              <path d="M0 37Q125 12 280 32T600 16V45H0Z" fill="#084cae" />
            </svg>
            <div>
              <span><Icon name="chart" /> Monitoring akademik</span>
              <span><Icon name="cap" /> Estimasi kelulusan</span>
              <span><Icon name="users" /> Pendampingan</span>
            </div>
            <small>Jurusan Teknik Informatika · FT UHO</small>
          </footer>
        </div>
        <div className="login-form">
          <div className="eyebrow blue">SISTEM AKADEMIK TERPADU</div>
          <h2>{kajur ? 'Portal Ketua Jurusan' : 'Selamat datang!'}</h2>
          <p className="muted">Masuk untuk mengakses portal akademik Anda.</p>
          {d.invite_notice && <div className="flash" role="status">{d.invite_notice}</div>}
          <Form app={app} d={d} action={kajur ? '/kajur/login' : '/login'} cls="v6-login-form">
            <input type="hidden" name="role" value={role} />
            <input type="hidden" name="next" value={d.next_url || ''} />
            {!kajur && (
              <>
                <span className="v71-field-title" style={{ fontWeight: 600, fontSize: 13 }}>Masuk sebagai</span>
                <div className="role-choice">
                  {['dosen', 'mahasiswa', 'admin'].map(r => (
                    <button
                      key={r}
                      type="button"
                      className={'role ' + (role === r ? 'active' : '')}
                      aria-pressed={role === r}
                      onClick={() => app.setState({ role: r, show: false })}
                    >
                      <Icon name={r === 'dosen' ? 'users' : r === 'admin' ? 'settings' : 'cap'} />
                      {ROLE[r]}
                    </button>
                  ))}
                </div>
              </>
            )}
            <p className="v71-role-help">
              {kajur ? 'Akses Ketua Jurusan untuk pengesahan dan evaluasi prodi.' : null}
              {kajur ? '' : role === 'admin' ? 'Kelola data dan layanan program studi.' : role === 'dosen' ? 'Pantau dan dampingi mahasiswa bimbingan Anda.' : 'Lihat perkembangan akademik, minat, TA, dan EDOM Anda.'}
            </p>
            <label htmlFor="v7-login-id">{role === 'dosen' ? 'NIP / ID dosen' : role === 'admin' ? 'ID Admin' : kajur ? 'ID Kajur' : 'NIM'}</label>
            <div className="input-icon">
              <Icon name="user" />
              <input
                id="v7-login-id"
                key={role}
                name="identity"
                required
                autoComplete="username"
                placeholder={role === 'dosen' ? 'Masukkan NIP atau ID dosen' : role === 'admin' ? 'Masukkan ID admin' : kajur ? 'Masukkan ID Kajur' : 'Masukkan NIM Anda'}
              />
            </div>
            <label htmlFor="v7-login-password">Kata sandi</label>
            <div className="input-icon">
              <Icon name="lock" />
              <input
                id="v7-login-password"
                name="password"
                type={app.state.show ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Masukkan kata sandi"
              />
              <button
                type="button"
                className="icon-button"
                aria-label={app.state.show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                aria-pressed={app.state.show}
                onClick={() => app.setState({ show: !app.state.show })}
              >
                <Icon name="eye" />
              </button>
            </div>
            <button
              type="button"
              className="text-button help-login"
              onClick={() => app?.notify ? app.notify('Hubungi Admin Program Studi TI UHO untuk reset kata sandi Anda.') : null}
            >
              Lupa kata sandi?
            </button>
            {d.error && <div className="error" role="alert">{d.error}</div>}
            <button className="btn primary full" disabled={app.state.busy}>
              {app.state.busy ? <>Memeriksa akun… <span className="v61-spinner" aria-hidden="true" /></> : <>Masuk sebagai {ROLE[role]} <Icon name="arrow" /></>}
            </button>
          </Form>
          <div className="login-footer">
            <MotionToggle app={app} /> <Icon name="lock" /> Portal akademik<br />
            <small>Teknik Informatika UHO</small>
            <p><a href={kajur ? '/login' : '/kajur/login'}>{kajur ? 'Kembali ke login utama' : 'Portal Ketua Jurusan →'}</a></p>
          </div>
        </div>
      </section>
    </main>
  );
}

export { Login as LoginPage };
