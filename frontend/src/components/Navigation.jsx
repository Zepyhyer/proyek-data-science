import React from 'react';
import { Icon } from './CommonUI.jsx';

const EDOM_SUBTABS = [
  ['ringkasan', 'Ringkasan', 'dashboard'],
  ['dosen', 'Evaluasi Dosen', 'users'],
  ['perkuliahan', 'Perkuliahan & Ujian', 'clock'],
  ['matakuliah', 'Mata Kuliah & Kelas', 'book'],
  ['aspek', 'Aspek Q1–Q15', 'bars'],
  ['topik', 'Tema Komentar', 'message'],
  ['keluhan', 'Saran & Keluhan', 'alert'],
  ['laporan', 'Ringkasan Mutu', 'file'],
];

// 4-grup sidebar (UTAMA, LAYANAN AKADEMIK [T1-T5], BIMBINGAN AKADEMIK, ADMINISTRASI) + dropdown subtab EDOM
export const NAV_GROUPS = [
  ['T1', 'Tugas Akhir', 'book', ['ta-beranda', 'ta-status', 'ta-pengajuan', 'ta-tugas-akhir', 'ta-rekomendasi', 'ta-monitoring', 'ta-jadwal', 'ta-beban']],
  ['T2', 'Prediksi Kelulusan', 'cap', ['ringkasan-prediksi', 'prediksi', 'mahasiswa-berisiko']],
  ['T3', 'Minat & Bakat', 'target', ['minat-bakat', 'minat-simulasi', 'minat-saya', 'minat-bimbingan', 'optimasi-pa', 'prestasi', 'prestasi-detail', 'prestasi-saya']],
  ['T4', 'Tren & Kemiripan TA', 'chart', ['tren-topik', 'cek-kemiripan', 'keselarasan-roadmap', 'dosen-penguji', 'arsip-ta']],
  ['T5', 'EDOM', 'bars', ['edom', 'edom-kelola', 'edom-isi', 'edom-saya']],
];

export function findNavGroup(page) {
  const hit = NAV_GROUPS.find(([, , , keys]) => keys.includes(page));
  return hit ? hit[1] : '';
}

export function Navigation({ d }) {
  const flatTop = [
    ['UTAMA', ['dashboard', 'mahasiswa', 'profil', 'peringatan']],
  ];
  const flatBimbingan = [
    ['BIMBINGAN AKADEMIK', ['dosen', 'pa', 'bimbingan', 'konfirmasi']],
  ];
  const flatBottom = [
    ['ADMINISTRASI', ['laporan', 'pengguna', 'audit', 'audit-model', 'pengaturan']],
  ];
  const activeTopic = (NAV_GROUPS.find(([, , , keys]) => keys.includes(d.page)) || [])[1] || null;
  const [openGroups, setOpenGroups] = React.useState(() => (activeTopic ? [activeTopic] : []));
  const prevTopic = React.useRef(activeTopic);

  React.useEffect(() => {
    if (activeTopic && activeTopic !== prevTopic.current) {
      setOpenGroups(prev => (prev.includes(activeTopic) ? prev : [...prev, activeTopic]));
    }
    prevTopic.current = activeTopic;
  }, [activeTopic]);

  const toggle = t => setOpenGroups(prev => (prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]));

  const currentEdomTab =
    d.page === 'edom'
      ? (d.query?.tab || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : '') || 'ringkasan')
      : '';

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
    </a>
  );

  const renderEdomSubtabs = (visible = true) =>
    EDOM_SUBTABS.map(([id, subLabel, subIc]) => {
      const subActive = d.page === 'edom' && currentEdomTab === id;
      return (
        <a
          key={'edom-' + id}
          className={'nav-link nav-sublink' + (subActive ? ' active' : '')}
          href={'/edom?tab=' + id}
          tabIndex={!visible ? -1 : undefined}
          aria-current={subActive ? 'page' : undefined}
        >
          <Icon name={subIc} />
          <span>{subLabel}</span>
        </a>
      );
    });

  const topicItems = NAV_GROUPS.map(([, title, ic, keys]) => {
    const links = keys.map(key => d.nav.find(([p]) => p === key)).filter(Boolean);
    if (!links.length) return null;
    if (d.u.role === 'mahasiswa' && title === 'EDOM' && links.length === 1) {
      const [p, l, lic] = links[0];
      return renderLink(p, l, lic || ic);
    }
    const open = openGroups.includes(title);
    const hasEdom = title === 'EDOM' && links.some(([p]) => p === 'edom');
    const displayTitle = title === 'EDOM' && hasEdom ? 'Evaluasi EDOM' : title;
    return (
      <div className="nav-dropdown" key={title}>
        <button type="button" className="nav-link nav-group-toggle" aria-expanded={open} onClick={() => toggle(title)}>
          <Icon name={ic} />
          <span>{displayTitle}</span>
          <span className="nav-caret" aria-hidden="true">▸</span>
        </button>
        <div className={'nav-submenu-wrap' + (open ? ' open' : '')} aria-hidden={!open}>
          <div className="nav-submenu-inner">
            {links.flatMap(([p, l, lic]) => (p === 'edom' ? renderEdomSubtabs(open) : [renderLink(p, l, lic, true, open)]))}
          </div>
        </div>
      </div>
    );
  }).filter(Boolean);

  const renderSection = ([title, keys]) => {
    const links = keys.map(key => d.nav.find(([p]) => p === key)).filter(Boolean);
    return links.length ? (
      <div className="v71-nav-group" key={title}>
        <span className="nav-label">{title}</span>
        {links.map(([p, l, ic]) => renderLink(p, l, ic))}
      </div>
    ) : null;
  };

  return (
    <nav aria-label="Menu utama">
      {flatTop.map(renderSection)}
      {topicItems.length > 0 && (
        <div className="v71-nav-group">
          <span className="nav-label">LAYANAN AKADEMIK</span>
          {topicItems}
        </div>
      )}
      {flatBimbingan.map(renderSection)}
      {flatBottom.map(renderSection)}
    </nav>
  );
}
