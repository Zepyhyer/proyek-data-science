import React from 'react';
import { Icon } from './CommonUI.jsx';

export const NAV_GROUPS = [
  [
    'Riset & Kemiripan TA',
    'search',
    ['cek-kemiripan', 'tren-topik', 'keselarasan-roadmap', 'dosen-penguji', 'arsip-ta'],
    {
      mahasiswa: ['cek-kemiripan'],
      dosen: ['cek-kemiripan'],
      admin: ['cek-kemiripan'],
      kajur: ['cek-kemiripan'],
    },
  ],
  [
    'Tugas Akhir',
    'book',
    ['ta-beranda', 'ta-rekomendasi', 'ta-pengajuan', 'ta-status', 'ta-tugas-akhir', 'ta-monitoring', 'ta-jadwal', 'ta-beban'],
    {
      mahasiswa: ['ta-status', 'ta-pengajuan', 'ta-jadwal'],
      dosen: ['ta-tugas-akhir', 'ta-jadwal'],
      admin: ['ta-beranda', 'ta-rekomendasi', 'ta-jadwal'],
      kajur: ['ta-beranda', 'ta-rekomendasi', 'ta-jadwal'],
    },
  ],
  [
    'Akademik & Bimbingan',
    'cap',
    ['mahasiswa', 'dosen', 'optimasi-pa', 'pa', 'monitoring', 'prediksi', 'bimbingan', 'konfirmasi', 'prestasi'],
    {
      mahasiswa: ['monitoring', 'pa', 'bimbingan', 'konfirmasi'],
      dosen: ['mahasiswa', 'pa', 'bimbingan', 'prestasi'],
      admin: ['mahasiswa', 'dosen', 'pa', 'bimbingan'],
      kajur: ['mahasiswa', 'dosen', 'pa', 'konfirmasi'],
    },
  ],
  [
    'Minat & Prestasi',
    'target',
    ['minat-bakat', 'minat-saya', 'minat-bimbingan', 'prestasi-saya', 'prestasi-detail', 'beasiswa', 'beasiswa-saya', 'minat-simulasi'],
    {
      mahasiswa: ['minat-saya', 'prestasi-saya', 'beasiswa-saya'],
      dosen: ['minat-bimbingan'],
      admin: ['minat-bakat', 'prestasi-detail', 'beasiswa'],
      kajur: ['minat-bakat', 'prestasi-detail', 'beasiswa'],
    },
  ],
  [
    'Evaluasi Dosen (EDOM)',
    'chart',
    ['edom-isi', 'edom-saya', 'edom-kelola', 'edom'],
    {
      mahasiswa: ['edom-isi'],
      dosen: ['edom-saya'],
      admin: ['edom', 'edom-kelola'],
      kajur: ['edom', 'edom-kelola'],
    },
  ],
  [
    'Administrasi',
    'settings',
    ['laporan', 'pengguna', 'audit', 'audit-model', 'pengaturan'],
    {
      mahasiswa: ['pengaturan'],
      dosen: ['laporan', 'pengaturan'],
      admin: ['laporan', 'pengguna', 'pengaturan'],
      kajur: ['laporan', 'pengguna', 'audit', 'pengaturan'],
    },
  ],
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

  return (
    <nav aria-label="Menu utama">
      <div className="v8-nav-sec">Menu Utama</div>
      <div className="v71-nav-group">
        {pinnedLinks.map(([p, l, ic]) => (
          <a key={p} className={'nav-link ' + (d.page === p ? 'active' : '')} href={'/' + p} aria-current={d.page === p ? 'page' : undefined}>
            <Icon name={ic} />
            <span>{l}</span>
            {p === 'peringatan' && d.unread > 0 && <span className="nav-count">{badgeText}</span>}
          </a>
        ))}
      </div>
      <div className="v8-nav-sec">Layanan Akademik</div>
      {NAV_GROUPS.map(([title, groupIcon, allKeys, visibleByRole]) => {
        const shownKeys = (visibleByRole && visibleByRole[d.u.role]) || allKeys;
        const links = shownKeys.map(k => navMap[k]).filter(Boolean);
        if (!links.length) return null;
        const displayTitle = groupDisplayTitle(title, d.u.role);

        // Single-item topic groups for a role render directly as a clean link instead of an unnecessary 1-item dropdown.
        if (links.length === 1) {
          const [p, l, ic] = links[0];
          const isAct = allKeys.includes(d.page);
          return (
            <div className="v71-nav-group" key={title}>
              <a className={'nav-link ' + (isAct ? 'active' : '')} href={'/' + p} aria-current={isAct ? 'page' : undefined}>
                <Icon name={ic || groupIcon} />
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
              <span className="v8-group-title"><Icon name={groupIcon} /><span>{displayTitle}</span></span>
              <svg className={'v8-chevron' + (open ? ' open' : '')} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
            {open && (
              <div className="nav-dropdown-list">
                {links.map(([p, l, ic]) => {
                  const isAct =
                    d.page === p ||
                    (p === 'mahasiswa' && d.page === 'prediksi') ||
                    (p === 'monitoring' && d.page === 'prediksi') ||
                    (p === 'dosen' && d.page === 'optimasi-pa') ||
                    (p === 'bimbingan' && d.page === 'konfirmasi' && ['admin', 'dosen'].includes(d.u.role)) ||
                    (p === 'konfirmasi' && d.page === 'bimbingan' && d.u.role === 'kajur') ||
                    (p === 'minat-bakat' && d.page === 'minat-simulasi') ||
                    (p === 'ta-beranda' && d.page === 'ta-monitoring') ||
                    (p === 'ta-jadwal' && d.page === 'ta-beban') ||
                    (p === 'cek-kemiripan' && ['tren-topik', 'keselarasan-roadmap', 'dosen-penguji', 'arsip-ta'].includes(d.page)) ||
                    (p === 'audit' && d.page === 'audit-model');
                  return (
                    <a key={p} className={'nav-link ' + (isAct ? 'active' : '')} href={'/' + p} aria-current={isAct ? 'page' : undefined}>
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
