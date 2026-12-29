import React from 'react';
import { Loading } from '../../components/CommonUI.jsx';
import {
  DonutChart,
  EdomPagination,
  EdomSearchInput,
  EdomSortHeader,
  PredikatBadge,
  RankBadge,
  StyledSelect,
  T5Card,
  T5Icon,
  T5Stat,
  T5_TABS,
  TOPIC_COLORS,
  exportUrl,
  fNum,
  fPct,
  sortEdomRows,
  validT5Tab,
} from './EdomUI.jsx';
import {
  DosenActivityView,
  LaporanAiView,
  MataKuliahKelasView,
  PerkuliahanUjianView,
} from './EdomDetailTabs.jsx';
import { SemesterUploadPanel } from './EdomKelolaView.jsx';

export function EdomSidebarDropdown({ label = 'Evaluasi EDOM', isActive, activeTab, onSelectTab }) {
  const [open, setOpen] = React.useState(Boolean(isActive));

  React.useEffect(() => {
    if (isActive) setOpen(true);
  }, [isActive]);

  return (
    <div className="t5-dropdown">
      <button
        type="button"
        className={'nav-link t5-dropdown-toggle ' + (isActive ? 'active' : '')}
        aria-expanded={open}
        aria-controls="edom-submenu"
        onClick={() => setOpen((v) => !v)}
      >
        <T5Icon name="bars" />
        <span>{label}</span>
        <svg
          className={'t5-chevron ' + (open ? 'open' : '')}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="t5-submenu" id="edom-submenu" role="group" aria-label="Submenu Evaluasi EDOM">
          {T5_TABS.map(([id, subLabel, ic]) => {
            const subActive = isActive && activeTab === id;
            const href = '/edom?tab=' + id;
            if (onSelectTab) {
              return (
                <a
                  key={id}
                  href={href}
                  className={'t5-sublink ' + (subActive ? 'active' : '')}
                  aria-current={subActive ? 'page' : undefined}
                  onClick={(e) => {
                    if (isActive && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
                      e.preventDefault();
                      onSelectTab(id);
                    }
                  }}
                >
                  <T5Icon name={ic} />
                  <span>{subLabel}</span>
                </a>
              );
            }
            return (
              <a
                key={id}
                href={href}
                className={'t5-sublink ' + (subActive ? 'active' : '')}
                aria-current={subActive ? 'page' : undefined}
              >
                <T5Icon name={ic} />
                <span>{subLabel}</span>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function EdomDashboard({ edom, v6Ready, onTabChange, activeTab, onSemesterChange, onEdomUpdate, csrf }) {
  const [internalTab, setInternalTab] = React.useState(() => validT5Tab(activeTab));
  const tab = validT5Tab(activeTab || internalTab);
  const setTab = onTabChange || setInternalTab;
  const activeMeta = T5_TABS.find(([id]) => id === tab) || T5_TABS[0];

  const [aspectQ, setAspectQ] = React.useState('');
  const [aspectSort, setAspectSort] = React.useState('code');
  const [aspectColSort, setAspectColSort] = React.useState({ by: '', dir: '' });
  const [aspectPage, setAspectPage] = React.useState(1);
  const [selectedCluster, setSelectedCluster] = React.useState(null);
  const [commentQ, setCommentQ] = React.useState('');
  const [themeQ, setThemeQ] = React.useState('');
  const [themeFilter, setThemeFilter] = React.useState('all');
  const [themeSort, setThemeSort] = React.useState('total_desc');
  const [themeColSort, setThemeColSort] = React.useState({ by: '', dir: '' });
  const [themePage, setThemePage] = React.useState(1);
  const [showUpload, setShowUpload] = React.useState(false);

  if (!edom) return <T5Card title="Data EDOM belum termuat" />;

  const sem = edom.semester || '2025.2';
  const semLabel = edom.semester_label || '2025.2 — Semester Genap 2025';
  const semList = edom.available_semesters || [{ code: sem, label: semLabel }];
  const sum = edom.summary || {};
  const aspek = edom.aspek || [];
  const dimensi = edom.dimensi || [];
  const topik = edom.topik || [];
  const tema = edom.tema_keluhan || [];
  const modelInfo = edom.model_info || {};

  const filteredAspekBase = [...aspek]
    .filter((a) => {
      if (!aspectQ.trim()) return true;
      const needle = aspectQ.toLowerCase();
      return (
        a.pertanyaan.toLowerCase().includes(needle) ||
        a.teks_pertanyaan.toLowerCase().includes(needle)
      );
    })
    .sort((a, b) => {
      const qa = Number((String(a.pertanyaan || '').match(/\d+/) || [999])[0]);
      const qb = Number((String(b.pertanyaan || '').match(/\d+/) || [999])[0]);
      if (aspectSort === 'rank') return (a.peringkat_aspek || 999) - (b.peringkat_aspek || 999);
      if (aspectSort === 'high') return (b.rata_rata || 0) - (a.rata_rata || 0);
      if (aspectSort === 'low') return (a.rata_rata || 0) - (b.rata_rata || 0);
      if (aspectSort === 'lowpct') return (b.persen_nilai_1_3 || 0) - (a.persen_nilai_1_3 || 0);
      return qa - qb;
    });
  const filteredAspek = sortEdomRows(filteredAspekBase, aspectColSort.by, aspectColSort.dir, [
    'peringkat_aspek',
    'rata_rata',
    'sd',
    'persen_nilai_5',
    'persen_nilai_4_5',
    'persen_nilai_1_3',
  ]);
  const aspectPages = Math.max(1, Math.ceil(filteredAspek.length / 10));
  const curAspectPage = Math.min(aspectPage, aspectPages);
  const pagedAspek = filteredAspek.slice((curAspectPage - 1) * 10, curAspectPage * 10);

  const filteredTopik = topik.filter((t) => {
    if (selectedCluster !== null && t.cluster !== selectedCluster) return false;
    if (!commentQ.trim()) return true;
    const needle = commentQ.toLowerCase();
    const inName = t.nama_topik.toLowerCase().includes(needle);
    const inKw = (t.kata_kunci || []).some((k) => k.toLowerCase().includes(needle));
    const inQuotes = (t.komentar_representatif || []).some((c) => c.komentar.toLowerCase().includes(needle));
    return inName || inKw || inQuotes;
  });

  const filteredTemaBase = [...tema]
    .filter((t) => {
      if (themeQ.trim() && !String(t.tema || '').toLowerCase().includes(themeQ.trim().toLowerCase())) {
        return false;
      }
      if (themeFilter === 'keluhan') return (t.komentar_keluhan || 0) > 0;
      if (themeFilter === 'saran') return (t.komentar_saran || 0) > 0;
      if (themeFilter === 'skor_rendah') return (t.rata_skor_isian || 0) < 3.5;
      if (themeFilter === 'skor_baik') return (t.rata_skor_isian || 0) >= 3.5;
      return true;
    })
    .sort((a, b) => {
      if (themeSort === 'total_asc') return (a.jumlah_komentar || 0) - (b.jumlah_komentar || 0);
      if (themeSort === 'keluhan_desc') return (b.komentar_keluhan || 0) - (a.komentar_keluhan || 0) || (b.jumlah_komentar || 0) - (a.jumlah_komentar || 0);
      if (themeSort === 'saran_desc') return (b.komentar_saran || 0) - (a.komentar_saran || 0) || (b.jumlah_komentar || 0) - (a.jumlah_komentar || 0);
      if (themeSort === 'skor_asc') return (a.rata_skor_isian || 0) - (b.rata_skor_isian || 0);
      if (themeSort === 'skor_desc') return (b.rata_skor_isian || 0) - (a.rata_skor_isian || 0);
      return (b.jumlah_komentar || 0) - (a.jumlah_komentar || 0);
    });
  const filteredTema = sortEdomRows(filteredTemaBase, themeColSort.by, themeColSort.dir, [
    'jumlah_komentar',
    'komentar_keluhan',
    'komentar_saran',
    'rata_skor_isian',
  ]);
  const themePages = Math.max(1, Math.ceil(filteredTema.length / 10));
  const curThemePage = Math.min(themePage, themePages);
  const pagedTema = filteredTema.slice((curThemePage - 1) * 10, curThemePage * 10);

  const maxTemaCount = Math.max(1, ...tema.map((t) => t.jumlah_komentar || 0));

  return (
    <>
      <section className="banner v7-banner v7-hero">
        <div className="v7-banner-copy">
          <span className="eyebrow">EVALUASI DOSEN OLEH MAHASISWA · {semLabel.toUpperCase()}</span>
          <h1>Evaluasi Dosen oleh Mahasiswa</h1>
          <p>
            Rekapitulasi kuantitatif {sum.jumlah_aspek || 15} aspek pembelajaran ({sum.n_responden || 0} jawaban) dan pengelompokan tema{' '}
            {sum.jumlah_komentar || 0} masukan mahasiswa untuk peningkatan mutu perkuliahan.
          </p>
          <div className="t5-hero-actions">
            {edom.xlsx_available && (
              <a className="btn t5-hero-btn" href={exportUrl('xlsx', sem)} download>
                <T5Icon name="download" /> Unduh Ringkasan Excel
              </a>
            )}
            <button
              type="button"
              className="btn t5-hero-btn-ghost"
              onClick={() => setTab('laporan')}
            >
              <T5Icon name="file" /> Lihat Ringkasan Mutu
            </button>
          </div>
        </div>
        <img className="v7-campus" src="/static/campus-uho.webp" alt="Gedung Soleh Solahuddin UHO" />
        <svg className="v7-hero-wave" viewBox="0 0 1000 45" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 39Q125 1 268 22T530 24T820 30L1000 45H0Z" fill="#ffc936" />
          <path d="M0 45Q140 11 295 28T600 23T1000 35V45Z" fill="#65baff" fillOpacity=".85" />
        </svg>
      </section>

      <div className="t5-semester-bar t5-no-print" role="region" aria-label="Pemilihan semester EDOM">
        <div className="t5-semester-left">
          <label htmlFor="t5-sem-select">
            <T5Icon name="clock" /> Periode Semester:
          </label>
          <select
            id="t5-sem-select"
            name="semester"
            value={sem}
            onChange={(e) => onSemesterChange && onSemesterChange(e.target.value)}
          >
            {semList.map((item) => {
              const parts = [];
              if (item.csv_count > 0) parts.push(`${item.csv_count}/${item.csv_total ?? 12} Rekap EDOM`);
              if (item.perkuliahan_available) parts.push('Perkuliahan & UTS/UAS');
              return (
                <option key={item.code} value={item.code}>
                  {item.label} ({parts.length ? parts.join(' · ') : 'Belum ada data'})
                </option>
              );
            })}
          </select>
          <span className="t5-badge info">Aktif: {sem}</span>
        </div>
        <button
          type="button"
          className={'btn small ' + (showUpload ? 'primary' : 'soft')}
          onClick={() => setShowUpload((v) => !v)}
        >
          <T5Icon name="database" /> {showUpload ? 'Tutup Form Upload' : '+ Upload Data Semester'}
        </button>
      </div>

      {showUpload && (
        <SemesterUploadPanel csrf={csrf}
          currentSemester={sem}
          onSuccess={(newEdom) => {
            if (onEdomUpdate) onEdomUpdate(newEdom);
          }}
          onClose={() => setShowUpload(false)}
        />
      )}

      {!v6Ready && (
        <div className="t5-notice warn" role="status">
          <T5Icon name="info" />
          <div>
            <b>Data EDOM tersedia.</b> Rekap evaluasi perkuliahan semester aktif siap ditinjau.
          </div>
        </div>
      )}

      {edom.missing_files && edom.missing_files.length > 0 && (() => {
        const altCsv = semList.find((s) => (s.csv_count || 0) > 0 && s.code !== sem);
        return (
          <div className="t5-notice warn" role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <T5Icon name="alert" />
              <div>
                Data kuesioner EDOM belum lengkap pada periode <b>{semLabel}</b> ({edom.missing_files.length} dari 12 berkas rekap belum tersedia; periode ini hanya memuat {edom.perkuliahan?.available ? 'progres perkuliahan & UTS/UAS' : 'data parsial'}).
              </div>
            </div>
            {altCsv && onSemesterChange && (
              <button type="button" className="btn soft small" onClick={() => onSemesterChange(altCsv.code)}>
                Buka Rekap EDOM ({altCsv.label}) →
              </button>
            )}
          </div>
        );
      })()}

      <div className="stats">
        <T5Stat
          name="Total Jawaban EDOM"
          v={String(sum.n_responden ?? '—')}
          icon="users"
          color="blue"
          sub={`${sum.jumlah_aspek || 0} butir pertanyaan`}
        />
        <T5Stat
          name="Rata-rata Skor"
          v={`${fNum(sum.rata_keseluruhan, 2)} / 5`}
          icon="check"
          color="green"
          sub={`${sum.predikat_keseluruhan || '—'} · ${fPct(sum.rata_persen_4_5)} nilai 4–5`}
        />
        <T5Stat
          name="Dosen & Mata Kuliah"
          v={`${sum.jumlah_dosen ?? '—'} / ${sum.jumlah_mata_kuliah ?? '—'}`}
          icon="cap"
          color="blue"
          sub={`${sum.jumlah_dosen_memadai || 0} dosen memadai · ${sum.jumlah_kelas || 0} kelas`}
        />
        <T5Stat
          name="Tema Keluhan / Saran"
          v={String(sum.jumlah_tema_keluhan ?? '—')}
          icon="alert"
          color="red"
          sub={`${sum.total_keluhan || 0} keluhan · ${sum.total_saran || 0} saran`}
        />
      </div>

      <div className="t5-section-bar t5-no-print" role="status">
        <b>
          <T5Icon name={activeMeta[2]} />
          Sub-menu aktif: {activeMeta[1]}
        </b>
        <small>Pilih bagian lain melalui dropdown Evaluasi EDOM di menu samping.</small>
      </div>

      {tab === 'ringkasan' && (
        <>
          <div className="t5-grid-2">
            <T5Card
              title="Skor Rata-rata per Dimensi"
              sub="Skala Likert 1–5 beserta interval kepercayaan (95% CI)"
            >
              <div className="t5-hbar-list">
                {dimensi.map((d) => {
                  const widthPct = Math.max(0, Math.min(100, ((d.rata_rata || 0) / 5) * 100));
                  return (
                    <div className="t5-hbar-item" key={d.dimensi}>
                      <div className="t5-hbar-head">
                        <b>{d.dimensi}</b>
                        <span>{fNum(d.rata_rata, 2)}</span>
                      </div>
                      <div className="t5-hbar-track" title={`95% CI: ${fNum(d.ci_bawah, 2)} – ${fNum(d.ci_atas, 2)}`}>
                        <div className="t5-hbar-fill" style={{ width: `${widthPct}%` }} />
                      </div>
                      <div className="t5-hbar-sub">
                        Butir {d.butir} · CI 95%: {fNum(d.ci_bawah, 2)}–{fNum(d.ci_atas, 2)} · <b>{d.predikat}</b>
                      </div>
                    </div>
                  );
                })}
              </div>
            </T5Card>

            <T5Card
              title="Distribusi Topik Komentar"
              sub="Klik salah satu klaster untuk melihat komentar representatifnya"
            >
              <DonutChart
                topik={topik}
                selected={selectedCluster}
                onSelect={(cid) => {
                  setSelectedCluster(cid);
                  setTab('topik');
                }}
              />
            </T5Card>
          </div>

          {edom.perkuliahan?.available && (
            <T5Card
              title="Progres Perkuliahan & Ujian"
              sub={`Periode ${semLabel} · ${edom.perkuliahan.summary.total_pertemuan} pertemuan tatap muka di ${edom.perkuliahan.summary.total_kelas} kelas (${edom.perkuliahan.summary.total_mk} mata kuliah)`}
              action={
                <button type="button" className="btn soft small" onClick={() => setTab('perkuliahan')}>
                  Buka Perkuliahan &amp; Ujian →
                </button>
              }
            >
              <div className="t5-grid-3">
                <div className="t5-highlight info">
                  <span className="t5-highlight-tag">Pertemuan (Off / On)</span>
                  <strong>{edom.perkuliahan.summary.total_pertemuan}</strong>
                  <small>
                    {edom.perkuliahan.summary.total_offline} Offline ({fPct(edom.perkuliahan.summary.persen_offline)}) ·{' '}
                    {edom.perkuliahan.summary.total_online} Online ({fPct(edom.perkuliahan.summary.persen_online)})
                  </small>
                </div>
                <div className="t5-highlight best">
                  <span className="t5-highlight-tag">Sudah UTS</span>
                  <strong>{fPct(edom.perkuliahan.summary.persen_uts)}</strong>
                  <small>
                    {edom.perkuliahan.summary.sudah_uts} / {edom.perkuliahan.summary.total_kelas} kelas selesai
                  </small>
                </div>
                <div className="t5-highlight low">
                  <span className="t5-highlight-tag">Sudah UAS</span>
                  <strong>{fPct(edom.perkuliahan.summary.persen_uas)}</strong>
                  <small>
                    {edom.perkuliahan.summary.sudah_uas} / {edom.perkuliahan.summary.total_kelas} kelas selesai
                  </small>
                </div>
              </div>
            </T5Card>
          )}

          <T5Card
            title="Top 5 Dosen (Skor Terbaik · Memadai n≥5)"
            sub="Prioritas dosen dengan responden Memadai (n≥5) dan rata-rata skor tertinggi"
            action={
              <button type="button" className="btn soft small" onClick={() => setTab('dosen')}>
                Lihat semua dosen →
              </button>
            }
          >
            <div className="t5-hbar-list">
              {(edom.dosen || []).filter((d) => d.status_data === 'Memadai').slice(0, 5).map((d, idx) => {
                const w = Math.max(0, Math.min(100, ((d.rata_rata || 0) / 5) * 100));
                return (
                  <div className="t5-hbar-item" key={d.dosen}>
                    <div className="t5-hbar-head">
                      <b>
                        <RankBadge rank={idx + 1} /> <span style={{ marginLeft: 6 }}>{d.dosen}</span>
                      </b>
                      <span>
                        {fNum(d.rata_rata, 2)} / 5 · {d.n_isian} isian
                      </span>
                    </div>
                    <div className="t5-hbar-track">
                      <div className="t5-hbar-fill purple" style={{ width: `${w}%` }} />
                    </div>
                    <div className="t5-hbar-sub">
                      {d.jumlah_mk} MK · {d.n_mahasiswa} mahasiswa unik · Predikat {d.predikat} ·{' '}
                      {d.status_data}
                    </div>
                  </div>
                );
              })}
            </div>
          </T5Card>

          <T5Card
            title="Sorotan Aspek Tertinggi & Terendah"
            sub="Berdasarkan skor rata-rata dari 15 butir evaluasi"
            action={
              <button type="button" className="btn soft small" onClick={() => setTab('aspek')}>
                Lihat semua aspek →
              </button>
            }
          >
            <div className="t5-highlight-grid">
              {sum.aspek_tertinggi && (
                <div className="t5-highlight best">
                  <span className="t5-highlight-tag">Peringkat #{sum.aspek_tertinggi.peringkat_aspek} · Tertinggi ({sum.aspek_tertinggi.pertanyaan})</span>
                  <strong>{fNum(sum.aspek_tertinggi.rata_rata, 2)} / 5,00</strong>
                  <p>{sum.aspek_tertinggi.teks_pertanyaan}</p>
                  <small>
                    {fPct(sum.aspek_tertinggi.persen_nilai_5)} memberi nilai 5 · Nilai 1–3 hanya{' '}
                    {fPct(sum.aspek_tertinggi.persen_nilai_1_3)}
                  </small>
                </div>
              )}
              {sum.aspek_terendah && (
                <div className="t5-highlight low">
                  <span className="t5-highlight-tag">Peringkat #{sum.aspek_terendah.peringkat_aspek} · Perlu Perhatian ({sum.aspek_terendah.pertanyaan})</span>
                  <strong>{fNum(sum.aspek_terendah.rata_rata, 2)} / 5,00</strong>
                  <p>{sum.aspek_terendah.teks_pertanyaan}</p>
                  <small>
                    {fPct(sum.aspek_terendah.persen_nilai_4_5)} memberi nilai 4–5 · Nilai 1–3:{' '}
                    {fPct(sum.aspek_terendah.persen_nilai_1_3)}
                  </small>
                </div>
              )}
            </div>
          </T5Card>

          <T5Card
            title="Tema Saran & Keluhan Prioritas"
            sub={`${sum.total_tema_komentar || 0} komentar terklasifikasi (${sum.total_keluhan || 0} keluhan, ${sum.total_saran || 0} saran)`}
            action={
              <button type="button" className="btn soft small" onClick={() => setTab('keluhan')}>
                Lihat semua tema →
              </button>
            }
          >
            <div className="t5-hbar-list">
              {tema.slice(0, 5).map((t) => {
                const w = ((t.jumlah_komentar || 0) / maxTemaCount) * 100;
                return (
                  <div className="t5-hbar-item" key={t.tema}>
                    <div className="t5-hbar-head">
                      <b>
                        {t.tema}{' '}
                        {t.prioritas_tinggi > 0 && (
                          <span className="t5-badge high" style={{ marginLeft: 6 }}>
                            {t.prioritas_tinggi} prioritas tinggi
                          </span>
                        )}
                      </b>
                      <span>
                        {t.jumlah_komentar} komentar ({fPct(t.persen_dari_komentar)})
                      </span>
                    </div>
                    <div className="t5-hbar-track">
                      <div
                        className={'t5-hbar-fill ' + (t.prioritas_tinggi > 0 ? 'danger' : 'warn')}
                        style={{ width: `${w}%` }}
                      />
                    </div>
                    <div className="t5-hbar-sub">
                      Keluhan: {t.komentar_keluhan} · Saran: {t.komentar_saran} · Rata skor isian:{' '}
                      {fNum(t.rata_skor_isian, 2)}
                    </div>
                  </div>
                );
              })}
            </div>
          </T5Card>
        </>
      )}

      {tab === 'dosen' && <DosenActivityView edom={edom} />}

      {tab === 'perkuliahan' && <PerkuliahanUjianView edom={edom} onSemesterChange={onSemesterChange} />}

      {tab === 'matakuliah' && <MataKuliahKelasView edom={edom} />}

      {tab === 'aspek' && (
        <T5Card
          title="Hasil Evaluasi per Aspek (Q1–Q15)"
          sub="Rekapitulasi kuantitatif 15 butir instrumen evaluasi pembelajaran"
          action={
            <a className="btn soft small" href={exportUrl('hasil_per_aspek', sem)} download>
              <T5Icon name="download" /> Unduh Rekap (.csv)
            </a>
          }
        >
          <div className="t5-filter-row">
            <EdomSearchInput
              value={aspectQ}
              onChange={(v) => {
                setAspectQ(v);
                setAspectPage(1);
              }}
              placeholder="Cari kode Q1–Q15 atau teks pertanyaan..."
              ariaLabel="Cari pertanyaan EDOM"
            />
            <StyledSelect
              variant="filter"
              ariaLabel="Urutkan aspek"
              menuTitle="Urutkan Aspek"
              value={aspectSort}
              options={[
                { value: 'code', label: 'Urut butir Q1–Q15' },
                { value: 'rank', label: 'Urut peringkat skor' },
                { value: 'high', label: 'Skor tertinggi' },
                { value: 'low', label: 'Skor terendah' },
                { value: 'lowpct', label: '% Nilai 1–3 terbesar' },
              ]}
              onChange={(v) => {
                setAspectSort(v);
                setAspectPage(1);
              }}
            />
            {(aspectQ || aspectSort !== 'code' || aspectColSort.by) && (
              <button
                type="button"
                className="btn soft"
                onClick={() => {
                  setAspectQ('');
                  setAspectSort('code');
                  setAspectColSort({ by: '', dir: '' });
                  setAspectPage(1);
                }}
              >
                Reset
              </button>
            )}
          </div>

          <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel aspek EDOM">
            <table>
              <thead>
                <tr>
                  <th scope="col">
                    <EdomSortHeader label="#" sortKey="peringkat_aspek" sortBy={aspectColSort.by} sortDir={aspectColSort.dir} onSort={(by, dir) => setAspectColSort({ by, dir })} />
                  </th>
                  <th scope="col">
                    <EdomSortHeader label="Kode" sortKey="pertanyaan" sortBy={aspectColSort.by} sortDir={aspectColSort.dir} onSort={(by, dir) => setAspectColSort({ by, dir })} />
                  </th>
                  <th scope="col">
                    <EdomSortHeader label="Pertanyaan" sortKey="teks_pertanyaan" sortBy={aspectColSort.by} sortDir={aspectColSort.dir} onSort={(by, dir) => setAspectColSort({ by, dir })} />
                  </th>
                  <th scope="col">
                    <EdomSortHeader label="Rata-rata" sortKey="rata_rata" sortBy={aspectColSort.by} sortDir={aspectColSort.dir} onSort={(by, dir) => setAspectColSort({ by, dir })} />
                  </th>
                  <th scope="col">95% CI</th>
                  <th scope="col">
                    <EdomSortHeader label="SD" sortKey="sd" sortBy={aspectColSort.by} sortDir={aspectColSort.dir} onSort={(by, dir) => setAspectColSort({ by, dir })} />
                  </th>
                  <th scope="col">
                    <EdomSortHeader label="Nilai 5" sortKey="persen_nilai_5" sortBy={aspectColSort.by} sortDir={aspectColSort.dir} onSort={(by, dir) => setAspectColSort({ by, dir })} />
                  </th>
                  <th scope="col">
                    <EdomSortHeader label="Nilai 4–5" sortKey="persen_nilai_4_5" sortBy={aspectColSort.by} sortDir={aspectColSort.dir} onSort={(by, dir) => setAspectColSort({ by, dir })} />
                  </th>
                  <th scope="col">
                    <EdomSortHeader label="Nilai 1–3" sortKey="persen_nilai_1_3" sortBy={aspectColSort.by} sortDir={aspectColSort.dir} onSort={(by, dir) => setAspectColSort({ by, dir })} />
                  </th>
                  <th scope="col">
                    <EdomSortHeader label="Predikat" sortKey="predikat" sortBy={aspectColSort.by} sortDir={aspectColSort.dir} onSort={(by, dir) => setAspectColSort({ by, dir })} />
                  </th>
                </tr>
              </thead>
              <tbody>
                {pagedAspek.map((a) => (
                  <tr key={a.pertanyaan}>
                    <td>
                      <b>{a.peringkat_aspek}</b>
                    </td>
                    <td>
                      <span className="t5-code-pill">{a.pertanyaan}</span>
                    </td>
                    <td style={{ minWidth: 260 }}>{a.teks_pertanyaan}</td>
                    <td>
                      <div className="t5-score-cell">
                        <b>{fNum(a.rata_rata, 2)}</b>
                        <div className="t5-mini-bar">
                          <i style={{ width: `${Math.min(100, ((a.rata_rata || 0) / 5) * 100)}%` }} />
                        </div>
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {fNum(a.ci_bawah, 2)}–{fNum(a.ci_atas, 2)}
                    </td>
                    <td>{fNum(a.sd, 2)}</td>
                    <td>{fPct(a.persen_nilai_5)}</td>
                    <td>{fPct(a.persen_nilai_4_5)}</td>
                    <td>
                      <span className={a.persen_nilai_1_3 >= 7 ? 't5-badge warn' : ''}>
                        {fPct(a.persen_nilai_1_3)}
                      </span>
                    </td>
                    <td>
                      <PredikatBadge predikat={a.predikat} />
                    </td>
                  </tr>
                ))}
                {!pagedAspek.length && (
                  <tr>
                    <td colSpan={10} className="empty">
                      Tidak ada aspek yang sesuai pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <EdomPagination page={curAspectPage} pages={aspectPages} onChange={setAspectPage} />
        </T5Card>
      )}

      {tab === 'topik' && (
        <>
          <T5Card
            title="Filter Topik & Komentar"
            sub="Pengelompokan tema komentar terbuka beserta contoh masukan mahasiswa"
            action={
              <a className="btn soft small" href={exportUrl('topik_profil', sem)} download>
                <T5Icon name="download" /> Unduh Rekap Topik (.csv)
              </a>
            }
          >
            <div className="t5-filter-row" style={{ marginBottom: 0 }}>
              <EdomSearchInput
                value={commentQ}
                onChange={setCommentQ}
                placeholder="Cari topik, kata kunci, atau isi komentar..."
                ariaLabel="Cari komentar EDOM"
              />
              <StyledSelect
                variant="filter"
                ariaLabel="Filter klaster topik"
                menuTitle="Filter Klaster Topik"
                value={selectedCluster === null ? '' : String(selectedCluster)}
                options={[
                  { value: '', label: `Semua klaster (${topik.length})` },
                  ...topik.map((t) => ({
                    value: String(t.cluster),
                    label: `Klaster ${t.cluster} — ${t.nama_topik}`,
                  })),
                ]}
                onChange={(v) => setSelectedCluster(v === '' ? null : Number(v))}
              />
              {(commentQ || selectedCluster !== null) && (
                <button
                  type="button"
                  className="btn soft"
                  onClick={() => {
                    setCommentQ('');
                    setSelectedCluster(null);
                  }}
                >
                  Tampilkan semua
                </button>
              )}
            </div>
          </T5Card>

          <div className="t5-grid-2">
            {filteredTopik.map((t) => {
              const color = TOPIC_COLORS[t.cluster % TOPIC_COLORS.length];
              return (
                <section
                  className="card v6-card t5-topic-card"
                  style={{ '--t5-color': color }}
                  key={t.cluster}
                >
                  <div className="card-heading">
                    <div>
                      <span className="t5-badge info" style={{ marginBottom: 6 }}>
                        Klaster {t.cluster}
                      </span>
                      <h3>{t.nama_topik}</h3>
                    </div>
                    <strong style={{ fontSize: 22, color }}>{fPct(t.persen)}</strong>
                  </div>

                  <div className="t5-topic-metrics">
                    <div className="t5-topic-metric">
                      <small>Komentar</small>
                      <b>{t.jumlah_komentar}</b>
                    </div>
                    <div className="t5-topic-metric">
                      <small>Rata skor isian</small>
                      <b>{fNum(t.rata_skor_isian, 2)}</b>
                    </div>
                    <div className="t5-topic-metric">
                      <small>Di bawah Sangat Baik</small>
                      <b>{fPct(t.persen_skor_di_bawah_sangat_baik)}</b>
                    </div>
                  </div>

                  <div>
                    <small className="muted" style={{ display: 'block', marginBottom: 6, fontWeight: 600 }}>
                      Kata kunci dominan
                    </small>
                    <div className="t5-tags">
                      {(t.kata_kunci || []).map((kw, idx) => (
                        <span className="t5-tag" key={idx}>
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <small className="muted" style={{ display: 'block', marginBottom: 6, fontWeight: 600 }}>
                      Komentar representatif
                    </small>
                    <div className="t5-quotes">
                      {(t.komentar_representatif || []).map((q) => (
                        <blockquote className="t5-quote" key={q.peringkat}>
                          <small>Contoh #{q.peringkat}</small>
                          “{q.komentar}”
                        </blockquote>
                      ))}
                    </div>
                  </div>
                </section>
              );
            })}
            {!filteredTopik.length && (
              <T5Card title="Tidak ditemukan">
                <p className="muted">Tidak ada klaster topik atau komentar yang cocok dengan filter.</p>
              </T5Card>
            )}
          </div>
        </>
      )}

      {tab === 'keluhan' && (
        <T5Card
          title="Tema Saran & Keluhan Mahasiswa"
          sub="Rekapitulasi tema saran dan keluhan beserta rata-rata skor isian"
          action={
            <a className="btn soft small" href={exportUrl('saran_keluhan_tema', sem)} download>
              <T5Icon name="download" /> Unduh Rekap Tema (.csv)
            </a>
          }
        >
          <div className="t5-filter-row">
            <EdomSearchInput
              value={themeQ}
              onChange={(v) => {
                setThemeQ(v);
                setThemePage(1);
              }}
              placeholder="Cari nama tema saran atau keluhan..."
              ariaLabel="Cari tema saran dan keluhan"
            />
            <StyledSelect
              variant="filter"
              ariaLabel="Filter tema saran dan keluhan"
              menuTitle="Filter Tema"
              value={themeFilter}
              options={[
                { value: 'all', label: `Semua tema (${tema.length})` },
                { value: 'keluhan', label: 'Ada keluhan (> 0)' },
                { value: 'saran', label: 'Ada saran (> 0)' },
                { value: 'skor_rendah', label: 'Rata skor isian < 3,50' },
                { value: 'skor_baik', label: 'Rata skor isian ≥ 3,50' },
              ]}
              onChange={(v) => {
                setThemeFilter(v);
                setThemePage(1);
              }}
            />
            <StyledSelect
              variant="filter"
              ariaLabel="Urutkan tema"
              menuTitle="Urutkan Tema"
              value={themeSort}
              options={[
                { value: 'total_desc', label: 'Total komentar terbanyak' },
                { value: 'total_asc', label: 'Total komentar tersedikit' },
                { value: 'keluhan_desc', label: 'Keluhan terbanyak' },
                { value: 'saran_desc', label: 'Saran terbanyak' },
                { value: 'skor_asc', label: 'Rata skor isian terendah' },
                { value: 'skor_desc', label: 'Rata skor isian tertinggi' },
              ]}
              onChange={(v) => {
                setThemeSort(v);
                setThemePage(1);
              }}
            />
            {(themeQ || themeFilter !== 'all' || themeSort !== 'total_desc' || themeColSort.by) && (
              <button
                type="button"
                className="btn soft"
                onClick={() => {
                  setThemeQ('');
                  setThemeFilter('all');
                  setThemeSort('total_desc');
                  setThemeColSort({ by: '', dir: '' });
                  setThemePage(1);
                }}
              >
                Reset
              </button>
            )}
          </div>

          <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel tema saran dan keluhan">
            <table>
              <thead>
                <tr>
                  <th scope="col">
                    <EdomSortHeader label="Tema" sortKey="tema" sortBy={themeColSort.by} sortDir={themeColSort.dir} onSort={(by, dir) => setThemeColSort({ by, dir })} />
                  </th>
                  <th scope="col">
                    <EdomSortHeader label="Total" sortKey="jumlah_komentar" sortBy={themeColSort.by} sortDir={themeColSort.dir} onSort={(by, dir) => setThemeColSort({ by, dir })} />
                  </th>
                  <th scope="col">
                    <EdomSortHeader label="Keluhan" sortKey="komentar_keluhan" sortBy={themeColSort.by} sortDir={themeColSort.dir} onSort={(by, dir) => setThemeColSort({ by, dir })} />
                  </th>
                  <th scope="col">
                    <EdomSortHeader label="Saran" sortKey="komentar_saran" sortBy={themeColSort.by} sortDir={themeColSort.dir} onSort={(by, dir) => setThemeColSort({ by, dir })} />
                  </th>
                  <th scope="col">
                    <EdomSortHeader label="Rata Skor Isian" sortKey="rata_skor_isian" sortBy={themeColSort.by} sortDir={themeColSort.dir} onSort={(by, dir) => setThemeColSort({ by, dir })} />
                  </th>
                </tr>
              </thead>
              <tbody>
                {pagedTema.map((t) => (
                  <tr key={t.tema}>
                    <td style={{ minWidth: 230 }}>
                      <b>{t.tema}</b>
                    </td>
                    <td>{t.jumlah_komentar}</td>
                    <td>{t.komentar_keluhan}</td>
                    <td>{t.komentar_saran}</td>
                    <td>
                      <span className={(t.rata_skor_isian || 0) < 3.5 ? 't5-badge warn' : 't5-badge ok'}>
                        {fNum(t.rata_skor_isian, 2)}
                      </span>
                    </td>
                  </tr>
                ))}
                {!pagedTema.length && (
                  <tr>
                    <td colSpan={5} className="empty">
                      Tidak ada tema yang sesuai dengan filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <EdomPagination page={curThemePage} pages={themePages} onChange={setThemePage} />
          <details className="t5-info-fold"><summary aria-label="Definisi jumlah komentar" title="Definisi jumlah komentar">ⓘ</summary>          <p className="t5-ci-note" style={{ marginTop: 10 }}>
            Catatan: satu komentar dapat memuat keluhan sekaligus saran sehingga jumlah keluhan + saran bisa melebihi total
            komentar unik pada tema tersebut.
          </p></details>
        </T5Card>
      )}

      {tab === 'laporan' && <LaporanAiView edom={edom} onJump={setTab} />}
    </>
  );
}

export function EdomStandaloneShell({ app, d, activeTab, onSelectTab, onSemesterChange, onEdomUpdate }) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobile, setMobile] = React.useState(false);
  const tab = validT5Tab(activeTab || d.edom_tab);
  const activeMeta = T5_TABS.find(([id]) => id === tab) || T5_TABS[0];

  const handleSelect = (id) => {
    setMobile(false);
    if (onSelectTab) {
      onSelectTab(id);
    }
  };

  const navList = d.nav && d.nav.length
    ? d.nav
    : [
      ['dashboard', 'Dashboard Admin', 'dashboard'],
      ['dosen', 'Dosen PA', 'users'],
      ['mahasiswa', 'Seluruh Mahasiswa', 'users'],
      ['monitoring', 'Monitoring Akademik', 'chart'],
      ['prediksi', 'Prediksi Kelulusan', 'cap'],
      ['edom', 'Evaluasi EDOM', 'bars'],
      ['peringatan', 'Peringatan Dini', 'bell'],
      ['bimbingan', 'Pemantauan Bimbingan', 'message'],
      ['laporan', 'Laporan', 'file'],
      ['pengguna', 'Manajemen Pengguna', 'users'],
      ['pengaturan', 'Pengaturan', 'settings'],
    ];

  const groups = [
    ['UTAMA', ['dashboard']],
    ['AKADEMIK', ['dosen', 'mahasiswa', 'profil', 'monitoring', 'nilai', 'prediksi', 'edom']],
    ['PENDAMPINGAN', ['peringatan', 'bimbingan']],
    ['ADMINISTRASI', ['laporan', 'pengguna', 'pengaturan']],
  ];

  return (
    <>
      <a className="v71-skip" href="#main-content">
        Lewati ke konten utama
      </a>
      <div className={'app-shell t5-shell ' + (collapsed ? 'collapsed ' : '') + (mobile ? 'mobile-open' : '')}>
        <aside className="sidebar" id="sidebar">
          <a href="/">
            <div className="brand">
              <img src="/static/logo.webp" alt="Logo TI UHO" />
              <span>
                Sistem Monitoring Mahasiswa
                <small>Teknik Informatika UHO</small>
              </span>
            </div>
          </a>
          <div className="portal-label">
            <T5Icon name="home" />
            Portal Akademik
          </div>
          <nav aria-label="Menu utama">
            {groups.map(([title, keys]) => {
              const links = navList.filter(([p]) => keys.includes(p));
              return links.length ? (
                <div className="v71-nav-group" key={title}>
                  <span className="nav-label">{title}</span>
                  {links.map(([p, l, ic]) =>
                    p === 'edom' ? (
                      <EdomSidebarDropdown
                        key={p}
                        label={l}
                        isActive={true}
                        activeTab={tab}
                        onSelectTab={handleSelect}
                      />
                    ) : (
                      <a key={p} className="nav-link" href={'/' + p}>
                        <T5Icon name={ic} />
                        <span>{l}</span>
                      </a>
                    )
                  )}
                </div>
              ) : null;
            })}
          </nav>
          <div className="sidebar-bottom">
            <a className="help-panel" href="/login">
              <T5Icon name="lock" />
              <span>Halaman Login Portal →</span>
            </a>
          </div>
        </aside>
        <div className="main-shell">
          <header className="topbar">
            <button
              className="icon-button menu-toggle"
              aria-label="Buka atau tutup menu navigasi"
              aria-controls="sidebar"
              onClick={() =>
                matchMedia('(max-width:820px)').matches
                  ? setMobile((v) => !v)
                  : setCollapsed((v) => !v)
              }
            >
              <T5Icon name="menu" />
            </button>
            <span className="crumb">
              Portal Akademik / Evaluasi EDOM / <b>{activeMeta[1]}</b>
            </span>
            <div className="top-actions">
              {d.edom?.xlsx_available && (
                <a className="btn soft small" href={exportUrl('xlsx', d.edom?.semester)} download>
                  <T5Icon name="download" /> Excel
                </a>
              )}
              <a className="btn primary small" href="/login">
                <T5Icon name="lock" /> Masuk Portal
              </a>
            </div>
          </header>
          <main id="main-content" tabIndex={-1} className="content v61-page">
            <EdomDashboard
              edom={d.edom}
              v6Ready={d.v6_ready}
              activeTab={tab}
              onTabChange={handleSelect}
              onSemesterChange={onSemesterChange}
              onEdomUpdate={onEdomUpdate}
            />
            <footer className="page-footer">
              Sistem Informasi Akademik Terpadu · Jurusan Teknik Informatika FT UHO
            </footer>
          </main>
        </div>
      </div>
      <div
        className={'mobile-backdrop ' + (mobile ? 'v61-backdrop-open' : '')}
        onClick={() => setMobile(false)}
      />
    </>
  );
}

export function IntegratedEdom({ app, d, ui }) {
  const [edom, setEdom] = React.useState(null);
  const [error, setError] = React.useState('');
  const [tab, setTab] = React.useState(() => validT5Tab(d.query?.tab));
  React.useEffect(() => {
    if (d.query?.tab) setTab(validT5Tab(d.query.tab));
  }, [d.query?.tab]);
  const load = async (sem) => {
    setError('');
    try {
      const r = await fetch('/api/edom/data?semester=' + encodeURIComponent(sem || '2025.2'), {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
      });
      const ct = r.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        if (r.redirected) {
          window.location.reload();
          return;
        }
        throw Error('Sesi berakhir atau respons server tidak valid (' + r.status + '). Silakan muat ulang halaman.');
      }
      const j = await r.json();
      if (!r.ok) throw Error(j?.detail || 'Data EDOM tidak tersedia (' + r.status + ')');
      setEdom(j);
    } catch (e) {
      setError(e.message);
    }
  };
  React.useEffect(() => {
    load(d.query?.semester);
  }, []);
  return error ? (
    <ui.Card title="Evaluasi Dosen (EDOM)">
      <p role="alert">{error}</p>
      <button className="btn primary" onClick={() => load()}>
        Coba lagi
      </button>
    </ui.Card>
  ) : edom ? (
    <>
      <div className="v71-guide-strip" style={{ marginBottom: 12 }}>
        <span>
          <b>Rekap Mutu Evaluasi Dosen:</b> Pilih sub-menu di dropdown <b>Evaluasi EDOM</b> pada sidebar kiri untuk berpindah antar bagian evaluasi.
        </span>
      </div>
      {(edom.portal_aggregates?.length > 0 || edom.portal_periods?.length > 0) && (
        <ui.Card
          title="Hasil Pengisian Kuesioner Portal Terkini"
          sub="Ringkasan periode EDOM yang diisi langsung melalui portal (periode tertutup dengan minimal 5 responden)."
        >
          {edom.portal_aggregates?.length ? (
            <ui.Table
              head={['Periode', 'Mata Kuliah', 'Dosen', 'Responden', 'Rata-rata', 'Tanpa Seragam', 'Predikat', 'Tema Saran']}
              rows={edom.portal_aggregates.map((r) => [
                r.code,
                r.course,
                <b>{r.lecturer}</b>,
                r.n + ' mhs',
                <b>{r.mean}/5</b>,
                r.mean_non_uniform != null ? r.mean_non_uniform + '/5' : '—',
                <span className="pill success">{r.predikat || '—'}</span>,
                Object.entries(r.themes || {})
                  .map(([k, v]) => `${k} (${v})`)
                  .join(', ') || '—',
              ])}
            />
          ) : (
            <p className="muted">
              Belum ada periode portal tertutup yang mencapai minimal 5 responden (
              {(edom.portal_periods || []).filter((p) => p.is_open).length} periode sedang terbuka).
            </p>
          )}
        </ui.Card>
      )}
      <EdomDashboard
        edom={edom}
        csrf={d.csrf}
        v6Ready={true}
        activeTab={tab}
        onTabChange={(t) => {
          setTab(t);
          const u = new URL(location.href);
          u.pathname = '/edom';
          u.searchParams.set('tab', t);
          history.replaceState(null, '', u.pathname + u.search);
        }}
        onSemesterChange={load}
        onEdomUpdate={setEdom}
      />
    </>
  ) : (
    <Loading />
  );
}
