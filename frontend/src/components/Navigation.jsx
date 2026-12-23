import React from 'react';
import { Icon } from './CommonUI.jsx';

export const NAV_GROUPS = [
  ['Akademik & Bimbingan', 'cap', ['mahasiswa', 'dosen', 'optimasi-pa', 'pa', 'monitoring', 'prediksi', 'bimbingan', 'konfirmasi', 'prestasi']],
  ['Minat & Prestasi', 'target', ['minat-bakat', 'minat-saya', 'minat-bimbingan', 'prestasi-saya', 'prestasi-detail', 'minat-simulasi']],
  ['Tugas Akhir & Riset', 'book', ['ta-beranda', 'ta-rekomendasi', 'ta-pengajuan', 'ta-status', 'ta-tugas-akhir', 'ta-monitoring', 'ta-jadwal', 'ta-beban', 'cek-kemiripan', 'tren-topik', 'keselarasan-roadmap', 'dosen-penguji', 'arsip-ta']],
  ['Evaluasi Dosen (EDOM)', 'chart', ['edom-isi', 'edom-saya', 'edom-kelola', 'edom']],
  ['Administrasi', 'settings', ['laporan', 'pengguna', 'audit', 'audit-model', 'pengaturan']],
];

export function groupDisplayTitle(title, role) {
  if (title === 'Administrasi') {
    if (role === 'mahasiswa') return 'Akun & Pengaturan';
    if (role === 'dosen') return 'Laporan & Akun';
  }
  return title;
}

export function findNavGroup(page, role) {
  const hit = NAV_GROUPS.find(([, , keys]) => keys.includes(page));
  return hit ? groupDisplayTitle(hit[0], role) : '';
}

export function Navigation({ d }) {
  const pinned = ['dashboard', 'peringatan', 'profil'];
  const navMap = Object.fromEntries((d.nav || []).map(x => [x[0], x]));
  const activeGroup = (NAV_GROUPS.find(([, , allKeys]) => allKeys.includes(d.page)) || [])[0] || '';
  const [openGroup, setOpenGroup] = React.useState(activeGroup);
  React.useEffect(() => { if (activeGroup) setOpenGroup(activeGroup); }, [activeGroup]);
  const pinnedLinks = pinned.map(k => navMap[k]).filter(Boolean);
  const badgeText = d.unread > 99 ? '99+' : d.unread;
  const edomShortcuts = (navMap['edom'] ? [['/edom?tab=dosen', 'Evaluasi per Dosen', 'users', 'dosen'], ['/edom?tab=perkuliahan', 'Perkuliahan & Kelas', 'clock', 'perkuliahan']] : []);

  return (
    <nav aria-label="Menu utama">
      <div className="v8-nav-sec">Menu Utama</div>
      <div className="v71-nav-group">
        {pinnedLinks.map(([p, l, ic]) => (
          <a key={p} className={'nav-link ' + (d.page === p ? 'active' : '')} href={'/' + p} aria-current={d.page === p ? 'page' : undefined}>
            <span className="v8-nav-ic"><Icon name={ic} /></span>
            <span>{l}</span>
            {p === 'peringatan' && d.unread > 0 && <span className="nav-count">{badgeText}</span>}
          </a>
        ))}
      </div>
      <div className="v8-nav-sec">Layanan Akademik</div>
      {NAV_GROUPS.map(([title, groupIcon, allKeys]) => {
        const shownKeys = d.u.role === 'mahasiswa'
          ? allKeys.filter(k => k !== 'prestasi')
          : allKeys.filter(k => k !== 'monitoring' && (!['admin', 'kajur'].includes(d.u.role) || k !== 'prestasi'));
        const links = shownKeys.map(k => navMap[k]).filter(Boolean);
        if (!links.length) return null;
        const displayTitle = groupDisplayTitle(title, d.u.role);
        const hasShortcuts = title === 'Evaluasi Dosen (EDOM)' && edomShortcuts.length > 0;
        const activeTab = d.query?.tab || 'ringkasan';

        // Single-item topic groups for a role render directly as a clean link instead of an unnecessary 1-item dropdown.
        if (links.length === 1 && !hasShortcuts) {
          const [p, l, ic] = links[0];
          const isAct = d.page === p;
          return (
            <div className="v71-nav-group" key={title}>
              <a className={'nav-link ' + (isAct ? 'active' : '')} href={'/' + p} aria-current={isAct ? 'page' : undefined}>
                <span className="v8-nav-ic"><Icon name={ic || groupIcon} /></span>
                <span>{l}</span>
              </a>
            </div>
          );
        }

        const open = openGroup === title;
        const hasActive = allKeys.includes(d.page);
        return (
          <div className={'v71-nav-group v71-nav-dropdown' + (open ? ' open' : '') + (hasActive ? ' has-active' : '')} key={title}>
            <button type="button" className={'nav-label nav-group-toggle' + (open ? ' open' : '')} aria-expanded={open} onClick={() => setOpenGroup(open ? '' : title)}>
              <span className="v8-group-title"><span className="v8-nav-ic"><Icon name={groupIcon} /></span><span>{displayTitle}</span></span>
              <svg className={'v8-chevron' + (open ? ' open' : '')} width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
            {open && (
              <div className="nav-dropdown-list">
                {links.map(([p, l, ic]) => {
                  const isAct = p === 'edom' ? d.page === 'edom' && !['dosen', 'perkuliahan'].includes(activeTab) : d.page === p;
                  return (
                    <a key={p} className={'nav-link ' + (isAct ? 'active' : '')} href={'/' + p} aria-current={isAct ? 'page' : undefined}>
                      <Icon name={ic} />
                      <span>{l}</span>
                    </a>
                  );
                })}
                {title === 'Evaluasi Dosen (EDOM)' && edomShortcuts.map(([href, l, ic, tid]) => {
                  const isAct = d.page === 'edom' && activeTab === tid;
                  return (
                    <a key={href} className={'nav-link ' + (isAct ? 'active' : '')} href={href} aria-current={isAct ? 'page' : undefined}>
                      <Icon name={ic} />
                      <span>{l}</span>
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
