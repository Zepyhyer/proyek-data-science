import React from 'react';
import { Icon } from './CommonUI.jsx';

export function Navigation({ d }) {
  const pinned = ['dashboard', 'peringatan', 'profil'];
  const groups = [
    ['Akademik & Bimbingan', ['mahasiswa', 'dosen', 'optimasi-pa', 'pa', 'monitoring', 'prediksi', 'bimbingan', 'konfirmasi', 'prestasi'], ['mahasiswa', 'dosen', 'pa', 'monitoring', 'bimbingan', 'prestasi']],
    ['Minat & Prestasi', ['minat-bakat', 'minat-saya', 'minat-bimbingan', 'prestasi-saya', 'prestasi-detail', 'minat-simulasi'], ['minat-bakat', 'minat-saya', 'minat-bimbingan', 'prestasi-saya', 'prestasi-detail']],
    ['Tugas Akhir & Riset', ['cek-kemiripan', 'tren-topik', 'keselarasan-roadmap', 'ta-beranda', 'ta-rekomendasi', 'ta-pengajuan', 'ta-status', 'ta-tugas-akhir', 'ta-monitoring', 'ta-jadwal', 'ta-beban', 'dosen-penguji', 'arsip-ta'], ['ta-beranda', 'ta-rekomendasi', 'ta-pengajuan', 'ta-status', 'ta-tugas-akhir', 'ta-jadwal', 'cek-kemiripan']],
    ['Evaluasi Dosen (EDOM)', ['edom-isi', 'edom-saya', 'edom-kelola', 'edom'], ['edom-isi', 'edom-saya', 'edom-kelola', 'edom']],
    ['Administrasi', ['laporan', 'pengguna', 'audit', 'audit-model', 'pengaturan'], ['laporan', 'pengguna', 'audit', 'audit-model', 'pengaturan']],
  ];
  const navMap = Object.fromEntries((d.nav || []).map(x => [x[0], x]));
  const activeGroup = (groups.find(([, allKeys]) => allKeys.includes(d.page)) || [])[0] || '';
  const [openGroup, setOpenGroup] = React.useState(activeGroup);
  React.useEffect(() => { if (activeGroup) setOpenGroup(activeGroup); }, [activeGroup]);
  const pinnedLinks = pinned.map(k => navMap[k]).filter(Boolean);
  const badgeText = d.unread > 99 ? '99+' : d.unread;
  const edomShortcuts = (navMap['edom'] ? [['/edom?tab=dosen', 'Evaluasi per Dosen', 'users', 'dosen'], ['/edom?tab=perkuliahan', 'Perkuliahan & Kelas', 'clock', 'perkuliahan']] : []);

  return (
    <nav aria-label="Menu utama">
      <div className="v71-nav-group">
        {pinnedLinks.map(([p, l, ic]) => (
          <a key={p} className={'nav-link ' + (d.page === p ? 'active' : '')} href={'/' + p} aria-current={d.page === p ? 'page' : undefined}>
            <Icon name={ic} />
            <span>{l}</span>
            {p === 'peringatan' && d.unread > 0 && <span className="nav-count">{badgeText}</span>}
          </a>
        ))}
      </div>
      {groups.map(([title, allKeys, visibleKeys]) => {
        const shownKeys = d.u.role === 'mahasiswa'
          ? visibleKeys.filter(k => k !== 'prestasi')
          : visibleKeys.filter(k => k !== 'monitoring' && (!['admin', 'kajur'].includes(d.u.role) || k !== 'prestasi'));
        const links = shownKeys.map(k => navMap[k]).filter(Boolean);
        if (!links.length) return null;
        const displayTitle = title === 'Administrasi' && d.u.role === 'mahasiswa' ? 'Akun & Pengaturan' : title;
        const open = openGroup === title;
        const hasActive = allKeys.includes(d.page);
        const activeTab = d.query?.tab || 'ringkasan';
        return (
          <div className={'v71-nav-group v71-nav-dropdown' + (open ? ' open' : '') + (hasActive ? ' has-active' : '')} key={title}>
            <button type="button" className={'nav-label nav-group-toggle' + (open ? ' open' : '')} aria-expanded={open} onClick={() => setOpenGroup(open ? '' : title)}>
              <span>{displayTitle}</span>
              <span className="nav-chevron">{open ? '▾' : '▸'}</span>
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
