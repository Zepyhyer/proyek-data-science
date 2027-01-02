import React from 'react';
import './tugas_akhir.css';
import {EYEBROW, GROUP_LABEL, SUB_BY_ROLE, SuccessPopupHost, TOPIC1_PAGES} from './TugasAkhirShared.jsx';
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
  const body =
    p === 'ta-beranda' ? (
      <BerandaTA app={app} ui={ui} rawRole={rawRole} />
    ) : p === 'ta-status' ? (
      <StatusSaya app={app} d={d} ui={ui} />
    ) : p === 'ta-pengajuan' ? (
      <PengajuanJudul app={app} d={d} ui={ui} />
    ) : p === 'ta-tugas-akhir' ? (
      <TugasAkhirDosen d={d} ui={ui} />
    ) : p === 'ta-rekomendasi' ? (
      <Rekomendasi d={d} ui={ui} role={role} />
    ) : p === 'ta-monitoring' ? (
      <Monitoring app={app} d={d} ui={ui} role={role} />
    ) : p === 'ta-jadwal' ? (
      <Jadwal app={app} d={d} ui={ui} role={role} />
    ) : p === 'ta-beban' ? (
      <Beban ui={ui} role={role} rawRole={rawRole} />
    ) : null;
  return (
    <>
      <ui.Banner
        title={d.title}
        sub={sub}
        role={p === 'ta-monitoring' ? '' : EYEBROW[rawRole] || 'TUGAS AKHIR'}
        hero={p === 'ta-beranda' || p === 'ta-monitoring'}
        heroImg={p === 'ta-monitoring' ? '/static/fakultas-teknik-uho.webp' : undefined}
        heroAlt={p === 'ta-monitoring' ? 'Gedung Fakultas Teknik UHO' : undefined}
        heroCls={p === 'ta-monitoring' ? 'v7-hero-ft' : ''}
      />
      {body}
      <SuccessPopupHost />
    </>
  );
}
