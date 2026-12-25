import React from 'react';
import { Icon } from './CommonUI.jsx';

export const NAV_GROUPS = [
  ['Tren & Kemiripan TA', 'chart', ['tren-topik', 'cek-kemiripan', 'keselarasan-roadmap', 'dosen-penguji', 'arsip-ta']],
  ['Tugas Akhir', 'book', ['ta-beranda', 'ta-status', 'ta-pengajuan', 'ta-tugas-akhir', 'ta-rekomendasi', 'ta-monitoring', 'ta-jadwal', 'ta-beban']],
  ['Prediksi Kelulusan', 'cap', ['dosen', 'mahasiswa', 'monitoring', 'prediksi', 'pa', 'prestasi', 'bimbingan', 'konfirmasi']],
  ['Minat & Bakat', 'target', ['minat-bakat', 'minat-simulasi', 'minat-saya', 'minat-bimbingan', 'optimasi-pa', 'prestasi-detail', 'prestasi-saya']],
  ['EDOM', 'bars', ['edom', 'edom-kelola', 'edom-isi', 'edom-saya']],
];

export function findNavGroup(page) {
  const hit = NAV_GROUPS.find(([, , keys]) => keys.includes(page));
  return hit ? hit[0] : '';
}

export function Navigation({ d }) {
  const flatTop = [['UTAMA', ['dashboard']], ['LAYANAN TERPADU', ['peringatan', 'profil']]];
  const flatBottom = [['ADMINISTRASI', ['laporan', 'pengguna', 'audit', 'pengaturan']]];
  const activeTopic = (NAV_GROUPS.find(([, , keys]) => keys.includes(d.page)) || [])[0] || null;
  const [openGroups, setOpenGroups] = React.useState([]);
  const prevTopic = React.useRef(activeTopic);

  React.useEffect(() => {
    try {
      localStorage.removeItem('monitor-v8-nav-open');
      localStorage.removeItem('monitor-v8-nav-closed');
    } catch {}
  }, []);

  React.useEffect(() => {
    if (activeTopic && prevTopic.current !== activeTopic) {
      setOpenGroups(prev => (prev.includes(activeTopic) ? prev : [...prev, activeTopic]));
    }
    prevTopic.current = activeTopic;
  }, [activeTopic]);

  const toggle = t => setOpenGroups(prev => (prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]));

  const renderLink = (p, l, ic, sub = false, visible = true) => (
    <a
      key={p}
      className={'nav-link' + (sub ? ' nav-sublink' : '') + (d.page === p ? ' active' : '')}
      href={'/' + p}
      tabIndex={sub && !visible ? -1 : undefined}
      aria-current={d.page === p ? 'page' : undefined}
    >
      <Icon name={ic} />
      <span>{l}</span>
      {p === 'peringatan' && d.unread > 0 && <span className="nav-count">{d.unread}</span>}
    </a>
  );

  const topicItems = NAV_GROUPS.map(([title, ic, keys]) => {
    const links = d.nav.filter(([p]) => keys.includes(p));
    if (!links.length) return null;
    if (['mahasiswa', 'dosen'].includes(d.u.role) && title === 'EDOM' && links.length === 1) {
      const [p, l, lic] = links[0];
      return renderLink(p, l, lic || ic);
    }
    const open = openGroups.includes(title);
    return (
      <div className="nav-dropdown" key={title}>
        <button type="button" className="nav-link nav-group-toggle" aria-expanded={open} onClick={() => toggle(title)}>
          <Icon name={ic} />
          <span>{title}</span>
          <span className="nav-caret" aria-hidden="true">▸</span>
        </button>
        <div className={'nav-submenu-wrap' + (open ? ' open' : '')} aria-hidden={!open}>
          <div className="nav-submenu-inner">
            {links.map(([p, l, lic]) => renderLink(p, l, lic, true, open))}
          </div>
        </div>
      </div>
    );
  }).filter(Boolean);

  return (
    <nav aria-label="Menu utama">
      {flatTop.map(([title, keys]) => {
        const links = d.nav.filter(([p]) => keys.includes(p));
        return links.length ? (
          <div className="v71-nav-group" key={title}>
            <span className="nav-label">{title}</span>
            {links.map(([p, l, ic]) => renderLink(p, l, ic))}
          </div>
        ) : null;
      })}
      {topicItems.length > 0 && (
        <div className="v71-nav-group">
          <span className="nav-label">LAYANAN AKADEMIK</span>
          {topicItems}
        </div>
      )}
      {flatBottom.map(([title, keys]) => {
        const links = d.nav.filter(([p]) => keys.includes(p));
        return links.length ? (
          <div className="v71-nav-group" key={title}>
            <span className="nav-label">{title}</span>
            {links.map(([p, l, ic]) => renderLink(p, l, ic))}
          </div>
        ) : null;
      })}
    </nav>
  );
}
