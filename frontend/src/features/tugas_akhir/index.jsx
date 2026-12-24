import React from 'react';
import './tugas_akhir.css';
import {EYEBROW, GROUP_LABEL, SUB_BY_ROLE, TOPIC1_PAGES} from './TugasAkhirShared.jsx';
import {BerandaTA, PengajuanJudul, StatusSaya, TugasAkhirDosen} from './PengajuanStatusView.jsx';
import {Monitoring, Rekomendasi} from './SeleksiMonitoringView.jsx';
import {Beban, Jadwal} from './JadwalBebanView.jsx';

export {TOPIC1_PAGES};

/* ------------------------------------------------------------------ sidebar */
export function Topic1Nav({d, Icon}) {
  const items = (d.nav || []).filter(([p]) => TOPIC1_PAGES.includes(p));
  const active = items.some(([p]) => p === d.page);
  const [open, setOpen] = React.useState(active);
  React.useEffect(() => {
    if (active) setOpen(true);
  }, [active]);
  if (!items.length) return null;
  const label = GROUP_LABEL[d.u.role] || 'Tugas Akhir';
  return (
    <div className="v71-nav-group t1-nav">
      <span className="nav-label">TUGAS AKHIR</span>
      <button
        type="button"
        className={'nav-link t1-parent' + (active && !open ? ' active' : active ? ' has-active' : '')}
        aria-expanded={open}
        aria-controls="t1-submenu"
        onClick={() => setOpen(o => !o)}
      >
        <Icon name="cap" />
        <span>{label}</span>
        <svg
          className={'t1-chevron' + (open ? ' open' : '')}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="t1-submenu" id="t1-submenu">
          {items.map(([p, l, ic]) => (
            <a
              key={p}
              className={'nav-link t1-sub' + (d.page === p ? ' active' : '')}
              href={'/' + p}
              aria-current={d.page === p ? 'page' : undefined}
            >
              <Icon name={ic} />
              <span>{l}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------- router */
export function Topic1Pages({app, d, ui}) {
  const rawRole = d.u.role;
  const role = rawRole === 'kajur' ? 'admin' : rawRole;
  const p = d.page;
  const sub = SUB_BY_ROLE[p] ? SUB_BY_ROLE[p](role) : '';
  const tabGroups =
    role === 'admin' && ['ta-beranda', 'ta-monitoring'].includes(p)
      ? [['ta-beranda', 'Ringkasan Tugas Akhir'], ['ta-monitoring', 'Monitoring Prodi (90/180 Hari)']]
      : role === 'admin' && ['ta-jadwal', 'ta-beban'].includes(p)
        ? [['ta-jadwal', 'Jadwal Ujian Jumat'], ['ta-beban', 'Kuota & Beban Dosen']]
        : role === 'dosen' && ['ta-jadwal', 'ta-beban'].includes(p)
          ? [['ta-jadwal', 'Jadwal Ujian Saya'], ['ta-beban', 'Profil & Beban Bimbingan Saya']]
          : role === 'mahasiswa' && ['ta-status', 'ta-jadwal'].includes(p)
            ? [['ta-status', 'Status Tugas Akhir'], ['ta-jadwal', 'Jadwal Ujian Jumat']]
            : null;
  const body =
    p === 'ta-beranda' ? (
      <BerandaTA ui={ui} />
    ) : p === 'ta-status' ? (
      <StatusSaya ui={ui} />
    ) : p === 'ta-pengajuan' ? (
      <PengajuanJudul app={app} d={d} ui={ui} />
    ) : p === 'ta-tugas-akhir' ? (
      <TugasAkhirDosen d={d} ui={ui} />
    ) : p === 'ta-rekomendasi' ? (
      <Rekomendasi d={d} ui={ui} role={role} />
    ) : p === 'ta-monitoring' ? (
      <Monitoring d={d} ui={ui} role={role} />
    ) : p === 'ta-jadwal' ? (
      <Jadwal app={app} d={d} ui={ui} role={role} />
    ) : p === 'ta-beban' ? (
      <Beban ui={ui} role={role} />
    ) : null;
  return (
    <>
      <ui.Banner title={d.title} sub={sub} role={EYEBROW[rawRole] || 'TUGAS AKHIR'} hero={p === 'ta-beranda'} />
      {tabGroups && (
        <div className="v6-tabs v8-subtabs">
          {tabGroups.map(([k, lbl]) => (
            <a key={k} className={'btn ' + (p === k ? 'primary' : 'soft')} href={'/' + k}>
              {lbl}
            </a>
          ))}
        </div>
      )}
      {body}
    </>
  );
}
