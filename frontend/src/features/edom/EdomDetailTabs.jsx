import React from 'react';
import {
  ActivityQualityScatter,
  MetodeDonut,
  PredikatBadge,
  RankBadge,
  StatusBadge,
  T5Card,
  T5Icon,
  T5Stat,
  exportUrl,
  fNum,
  fPct,
} from './EdomUI.jsx';

export function PerkuliahanUjianView({ edom, onSemesterChange }) {
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [metodeFilter, setMetodeFilter] = React.useState('all');
  const [topMetric, setTopMetric] = React.useState('rata');
  const [showAllDosen, setShowAllDosen] = React.useState(false);
  const [expanded, setExpanded] = React.useState(null);

  const perk = edom.perkuliahan;
  if (!perk || !perk.available) {
    const altPerk = (edom.available_semesters || []).find((s) => s.perkuliahan_available);
    return (
      <T5Card title="Perkuliahan & Ujian">
        <p className="muted" style={{ marginBottom: altPerk ? 12 : 0 }}>
          Data progres pertemuan tatap muka, UTS, dan UAS belum tersedia pada periode <b>{edom.semester_label || edom.semester}</b>.
        </p>
        {altPerk && onSemesterChange && (
          <button type="button" className="btn primary small" onClick={() => onSemesterChange(altPerk.code)}>
            Lihat Data Perkuliahan ({altPerk.label}) →
          </button>
        )}
      </T5Card>
    );
  }

  const s = perk.summary || {};
  const kelasAll = perk.kelas || [];
  const dosenAll = perk.dosen || [];
  const dosenSorted = [...dosenAll].sort((a, b) =>
    topMetric === 'total'
      ? (b.total_pertemuan || 0) - (a.total_pertemuan || 0) ||
        (b.rata_pertemuan_per_kelas || 0) - (a.rata_pertemuan_per_kelas || 0)
      : (b.rata_pertemuan_per_kelas || 0) - (a.rata_pertemuan_per_kelas || 0) ||
        (b.jumlah_kelas || 0) - (a.jumlah_kelas || 0) ||
        (b.total_pertemuan || 0) - (a.total_pertemuan || 0)
  );
  const topDosen = showAllDosen ? dosenSorted : dosenSorted.slice(0, 10);
  const maxMeet =
    topMetric === 'total'
      ? Math.max(1, ...topDosen.map((d) => d.total_pertemuan || 0))
      : Math.max(1, ...topDosen.map((d) => d.rata_pertemuan_per_kelas || 0));

  const metodeOpts = (perk.metode || []).map((m) => m.metode);
  const filteredKelas = kelasAll.filter((k) => {
    if (statusFilter === 'uts_yes' && !k.sudah_uts) return false;
    if (statusFilter === 'uts_no' && k.sudah_uts) return false;
    if (statusFilter === 'uas_yes' && !k.sudah_uas) return false;
    if (statusFilter === 'uas_no' && k.sudah_uas) return false;
    if (statusFilter === 'zero' && k.total_pertemuan > 0) return false;
    if (statusFilter === 'nomethod' && k.metode_ujian) return false;
    if (metodeFilter !== 'all') {
      const mVal = k.metode_ujian || 'Belum Diisi';
      if (mVal !== metodeFilter) return false;
    }
    if (!search.trim()) return true;
    const needle = search.toLowerCase();
    return (
      (k.nama_mk || '').toLowerCase().includes(needle) ||
      (k.kode_mk || '').toLowerCase().includes(needle) ||
      (k.kelas || '').toLowerCase().includes(needle) ||
      (k.tim_dosen || []).some((t) => (t.dosen || '').toLowerCase().includes(needle))
    );
  });

  return (
    <>
      <div className="stats">
        <T5Stat
          name="Total Pertemuan"
          v={String(s.total_pertemuan ?? '—')}
          icon="clock"
          color="blue"
          sub={`${s.total_mk || 0} MK · ${s.total_kelas || 0} kelas`}
        />
        <T5Stat
          name="Offline vs Online"
          v={`${s.total_offline ?? 0} / ${s.total_online ?? 0}`}
          icon="users"
          color="green"
          sub={`${fPct(s.persen_offline)} luring · ${fPct(s.persen_online)} daring`}
        />
        <T5Stat
          name="Sudah UTS"
          v={`${s.sudah_uts ?? 0} / ${s.total_kelas ?? 0}`}
          icon="check"
          color="blue"
          sub={`${fPct(s.persen_uts)} selesai · ${s.belum_uts || 0} belum`}
        />
        <T5Stat
          name="Sudah UAS"
          v={`${s.sudah_uas ?? 0} / ${s.total_kelas ?? 0}`}
          icon="alert"
          color="red"
          sub={`${fPct(s.persen_uas)} selesai · ${s.belum_uas || 0} belum`}
        />
      </div>

      <div className="t5-grid-2">
        <T5Card
          title="Progres Perkuliahan & Ujian"
          sub={`Periode ${edom.semester_label || perk.semester || ''} · Sumber: ${perk.filename}`}
          action={
            <a className="btn soft small" href={exportUrl('perkuliahan_xlsx', edom.semester)} download>
              <T5Icon name="download" /> Unduh Rekap Excel
            </a>
          }
        >
          <div className="t5-mini-progress">
            <div className="t5-prog-row">
              <div className="t5-prog-head">
                <b>Mode Tatap Muka (Offline vs Online)</b>
                <span>
                  {fPct(s.persen_offline)} / {fPct(s.persen_online)}
                </span>
              </div>
              <div className="t5-stack-track">
                <div className="t5-stack-off" style={{ width: `${s.persen_offline || 0}%` }} />
                <div className="t5-stack-on" style={{ width: `${s.persen_online || 0}%` }} />
              </div>
              <small className="muted">
                {s.total_offline} pertemuan Offline · {s.total_online} pertemuan Online
              </small>
            </div>
            <div className="t5-prog-row">
              <div className="t5-prog-head">
                <b>Pelaksanaan UTS</b>
                <span>
                  {s.sudah_uts}/{s.total_kelas} kelas ({fPct(s.persen_uts)})
                </span>
              </div>
              <div className="t5-hbar-track">
                <div className="t5-hbar-fill" style={{ width: `${s.persen_uts || 0}%` }} />
              </div>
            </div>
            <div className="t5-prog-row">
              <div className="t5-prog-head">
                <b>Pelaksanaan UAS</b>
                <span>
                  {s.sudah_uas}/{s.total_kelas} kelas ({fPct(s.persen_uas)})
                </span>
              </div>
              <div className="t5-hbar-track">
                <div className="t5-hbar-fill warn" style={{ width: `${s.persen_uas || 0}%` }} />
              </div>
            </div>
          </div>
          {(s.kelas_tanpa_pertemuan > 0 || s.kelas_tanpa_metode > 0) && (
            <div className="t5-notice warn" style={{ marginTop: 14 }}>
              <T5Icon name="info" />
              <div>
                Audit kelengkapan: <b>{s.kelas_tanpa_pertemuan} kelas</b> belum tercatat pertemuannya (total 0/kosong) dan{' '}
                <b>{s.kelas_tanpa_metode} kelas</b> belum memiliki metode ujian.
              </div>
            </div>
          )}
        </T5Card>

        <T5Card
          title="Distribusi Metode Ujian"
          sub="Berdasarkan isian per kelas pada file evaluasi perkuliahan"
        >
          <MetodeDonut metode={perk.metode || []} />
        </T5Card>
      </div>

      <T5Card
        title={
          topMetric === 'total'
            ? `${showAllDosen ? 'Semua' : 'Top 10'} Dosen · Total Pertemuan Kumulatif`
            : `${showAllDosen ? 'Semua' : 'Top 10'} Konsistensi Kehadiran Dosen (Rata-rata Pertemuan/Kelas)`
        }
        sub={
          topMetric === 'total'
            ? 'Urutan akumulasi total tatap muka Offline + Online di seluruh kelas (dipengaruhi jumlah kelas yang diampu)'
            : 'Diurutkan dari rata-rata pertemuan per kelas tertinggi (mis. 8 pertemuan/kelas pada tim dosen atau 16 pada pengampu tunggal berarti hadir penuh)'
        }
        action={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="t5-metric-switch">
              {[
                ['rata', 'Rata-rata / Kelas'],
                ['total', 'Total Pertemuan'],
              ].map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  className={'btn small ' + (topMetric === id ? 'primary' : 'soft')}
                  onClick={() => setTopMetric(id)}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {dosenAll.length > 10 && (
              <button
                type="button"
                className="btn soft small"
                onClick={() => setShowAllDosen((v) => !v)}
              >
                {showAllDosen ? 'Top 10' : `Semua (${dosenAll.length})`}
              </button>
            )}
          </div>
        }
      >
        <div className="t5-stack-legend">
          <span>
            <i style={{ background: '#2563eb' }} /> Pertemuan Offline
          </span>
          <span>
            <i style={{ background: '#0c947c' }} /> Pertemuan Online
          </span>
        </div>
        <div className="t5-hbar-list">
          {topDosen.map((d, idx) => {
            const klsCount = Math.max(1, d.jumlah_kelas || 1);
            const offBar = topMetric === 'total' ? d.total_offline || 0 : (d.total_offline || 0) / klsCount;
            const onBar = topMetric === 'total' ? d.total_online || 0 : (d.total_online || 0) / klsCount;
            return (
              <div className="t5-hbar-item" key={d.dosen}>
                <div className="t5-hbar-head">
                  <b>
                    <RankBadge rank={idx + 1} /> <span style={{ marginLeft: 6 }}>{d.dosen}</span>
                  </b>
                  <span>
                    {topMetric === 'total'
                      ? `${d.total_pertemuan} pertemuan (${d.total_offline} off / ${d.total_online} on · rata ${fNum(d.rata_pertemuan_per_kelas, 1)}/kls)`
                      : `${fNum(d.rata_pertemuan_per_kelas, 1)} pert/kelas (${d.total_pertemuan} total di ${d.jumlah_kelas} kelas)`}
                  </span>
                </div>
                <div className="t5-stack-track">
                  <div className="t5-stack-off" style={{ width: `${(offBar / maxMeet) * 100}%` }} />
                  <div className="t5-stack-on" style={{ width: `${(onBar / maxMeet) * 100}%` }} />
                </div>
                <div className="t5-hbar-sub">
                  {d.jumlah_kelas} kelas · {d.jumlah_mk} MK · {d.total_offline} Offline / {d.total_online} Online · Rata-rata {fNum(d.rata_pertemuan_per_kelas, 1)} pertemuan/kelas
                  {d.edom_rata_rata != null && ` · Skor EDOM ${fNum(d.edom_rata_rata, 2)} (${d.edom_status})`}
                </div>
              </div>
            );
          })}
        </div>
      </T5Card>

      <T5Card
        title="Matriks Keaktifan Mengajar vs Skor EDOM"
        sub={`${(perk.scatter || []).length} dosen terhubung di kedua dataset (Evaluasi Perkuliahan & EDOM)`}
      >
        <ActivityQualityScatter rows={perk.scatter || []} />
      </T5Card>

      <T5Card
        title="Monitoring Seluruh Kelas (97 Kelas)"
        sub="Klik tombol 'Tim Dosen' untuk melihat rincian pertemuan Offline/Online per dosen pengampu"
        action={
          <a className="btn soft small" href={exportUrl('perkuliahan_xlsx', edom.semester)} download>
            <T5Icon name="download" /> Unduh Excel
          </a>
        }
      >
        <div className="filterbar v71-filters" style={{ marginBottom: 14 }}>
          <label className="v71-search-field">
            <span>Cari mata kuliah, kode, kelas, atau dosen</span>
            <div className="v71-search-input">
              <T5Icon name="search" />
              <input
                name="kelas_q"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Contoh: Deep Learning, EEA61012, Isnawaty..."
                aria-label="Cari kelas perkuliahan"
              />
            </div>
          </label>
          <select name="kelas_status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter status ujian">
            <option value="all">Semua status kelas</option>
            <option value="uts_yes">Sudah UTS</option>
            <option value="uts_no">Belum UTS</option>
            <option value="uas_yes">Sudah UAS</option>
            <option value="uas_no">Belum UAS</option>
            <option value="zero">Pertemuan kosong / 0</option>
            <option value="nomethod">Metode belum diisi</option>
          </select>
          <select name="kelas_metode" value={metodeFilter} onChange={(e) => setMetodeFilter(e.target.value)} aria-label="Filter metode ujian">
            <option value="all">Semua metode</option>
            {metodeOpts.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          {(search || statusFilter !== 'all' || metodeFilter !== 'all') && (
            <button
              type="button"
              className="btn soft"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setMetodeFilter('all');
              }}
            >
              Reset
            </button>
          )}
        </div>

        <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel monitoring kelas UTS dan UAS">
          <table>
            <thead>
              <tr>
                <th scope="col">Mata Kuliah</th>
                <th scope="col">Kelas</th>
                <th scope="col">Jadwal</th>
                <th scope="col">Offline</th>
                <th scope="col">Online</th>
                <th scope="col">Total</th>
                <th scope="col">UTS</th>
                <th scope="col">UAS</th>
                <th scope="col">Metode Ujian</th>
                <th scope="col">Dosen</th>
              </tr>
            </thead>
            <tbody>
              {filteredKelas.map((k, idx) => {
                const rowKey = `${k.mk_full}|${k.kelas}|${idx}`;
                const isOpen = expanded === rowKey;
                return (
                  <React.Fragment key={rowKey}>
                    <tr className={isOpen ? 't5-row-active' : ''}>
                      <td style={{ minWidth: 230 }}>
                        <b>{k.nama_mk}</b>
                        <small>{k.kode_mk || '—'}</small>
                      </td>
                      <td>
                        <span className="t5-badge info">{k.kelas}</span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{k.waktu || '—'}</td>
                      <td>{k.total_offline}</td>
                      <td>{k.total_online}</td>
                      <td>
                        <span className={k.total_pertemuan === 0 ? 't5-badge warn' : ''}>
                          <b>{k.total_pertemuan}</b>
                        </span>
                      </td>
                      <td>
                        <span className={'t5-check ' + (k.sudah_uts ? 'yes' : 'no')}>
                          {k.sudah_uts ? '✓ Sudah' : '○ Belum'}
                        </span>
                      </td>
                      <td>
                        <span className={'t5-check ' + (k.sudah_uas ? 'yes' : 'no')}>
                          {k.sudah_uas ? '✓ Sudah' : '○ Belum'}
                        </span>
                      </td>
                      <td>{k.metode_ujian || <span className="muted">Belum diisi</span>}</td>
                      <td>
                        <button
                          type="button"
                          className={'btn small ' + (isOpen ? 'primary' : 'soft')}
                          onClick={() => setExpanded(isOpen ? null : rowKey)}
                        >
                          {isOpen ? 'Tutup' : `Tim (${(k.tim_dosen || []).length})`}
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="t5-expand-row">
                        <td colSpan={10}>
                          <div className="t5-subtable-wrap">
                            <p className="t5-subtable-title">
                              Tim Dosen Pengampu: {k.nama_mk} — Kelas {k.kelas}
                            </p>
                            <table className="t5-subtable">
                              <thead>
                                <tr>
                                  <th>Dosen (Ternormalisasi)</th>
                                  <th>Nama di Excel</th>
                                  <th>Offline</th>
                                  <th>Online</th>
                                  <th>Total Tatap Muka</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(k.tim_dosen || []).map((t, ti) => (
                                  <tr key={ti}>
                                    <td>
                                      <b>{t.dosen}</b>
                                    </td>
                                    <td className="muted">{t.dosen_raw}</td>
                                    <td>{t.offline}</td>
                                    <td>{t.online}</td>
                                    <td>
                                      <b>{t.total_pertemuan}</b>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {!filteredKelas.length && (
                <tr>
                  <td colSpan={10} className="empty">
                    Tidak ada kelas yang cocok dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </T5Card>
    </>
  );
}

export function DosenActivityView({ edom }) {
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [sortBy, setSortBy] = React.useState('skor');
  const [chartMetric, setChartMetric] = React.useState('skor');
  const [expanded, setExpanded] = React.useState(null);

  const dosenAll = edom.dosen || [];
  const perkDosenAll = edom.perkuliahan?.available ? edom.perkuliahan.dosen || [] : [];
  const sum = edom.summary || {};
  const mapSum = edom.pemetaan_summary || {};

  if (!dosenAll.length) {
    if (perkDosenAll.length) {
      const filteredPerk = [...perkDosenAll]
        .filter((d) => {
          if (!search.trim()) return true;
          const needle = search.toLowerCase();
          return (
            d.dosen.toLowerCase().includes(needle) ||
            (d.daftar_kelas || []).some((k) => (k.nama_mk || '').toLowerCase().includes(needle))
          );
        })
        .sort((a, b) => {
          if (sortBy === 'pertemuan') {
            return (b.total_pertemuan || 0) - (a.total_pertemuan || 0) || (b.rata_pertemuan_per_kelas || 0) - (a.rata_pertemuan_per_kelas || 0);
          }
          if (sortBy === 'mk') {
            return (b.jumlah_kelas || 0) - (a.jumlah_kelas || 0) || (b.rata_pertemuan_per_kelas || 0) - (a.rata_pertemuan_per_kelas || 0);
          }
          return (
            (b.rata_pertemuan_per_kelas || 0) - (a.rata_pertemuan_per_kelas || 0) ||
            (b.jumlah_kelas || 0) - (a.jumlah_kelas || 0) ||
            (b.total_pertemuan || 0) - (a.total_pertemuan || 0)
          );
        });
      return (
        <T5Card
          title="Evaluasi Kehadiran Perkuliahan per Dosen"
          sub={`Periode ${edom.semester_label || edom.semester} — Rekap kuesioner EDOM belum diunggah; menampilkan peringkat konsistensi kehadiran berdasarkan rata-rata pertemuan per kelas (mis. 8 pertemuan pada kelas tim berarti hadir penuh).`}
        >
          <div className="filterbar v71-filters" style={{ marginBottom: 14 }}>
            <label className="v71-search-field">
              <span>Cari nama dosen atau mata kuliah</span>
              <div className="v71-search-input">
                <T5Icon name="search" />
                <input
                  name="dosen_q"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Contoh: Bambang, Fid Aksara, Algoritma..."
                  aria-label="Cari dosen atau mata kuliah"
                />
              </div>
            </label>
            <select name="dosen_sort" value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan dosen">
              <option value="skor">Rata-rata pertemuan / kelas tertinggi</option>
              <option value="pertemuan">Total pertemuan kumulatif</option>
              <option value="mk">Jumlah kelas terbanyak</option>
            </select>
            {(search || sortBy !== 'skor') && (
              <button
                type="button"
                className="btn soft"
                onClick={() => {
                  setSearch('');
                  setSortBy('skor');
                }}
              >
                Reset
              </button>
            )}
          </div>
          <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel evaluasi kehadiran dosen">
            <table>
              <thead>
                <tr>
                  <th scope="col">Rank</th>
                  <th scope="col">Dosen</th>
                  <th scope="col">Rata-rata / Kelas</th>
                  <th scope="col">Jml Kelas</th>
                  <th scope="col">Jml MK</th>
                  <th scope="col">Offline</th>
                  <th scope="col">Online</th>
                  <th scope="col">Total</th>
                  <th scope="col">Rincian</th>
                </tr>
              </thead>
              <tbody>
                {filteredPerk.map((d) => {
                  const isOpen = expanded === d.dosen;
                  const rankNum = sortBy === 'pertemuan' ? d.peringkat_total_pertemuan : d.peringkat_rata_pertemuan || d.peringkat_pertemuan;
                  return (
                    <React.Fragment key={d.dosen}>
                      <tr className={isOpen ? 't5-row-active' : ''}>
                        <td>
                          <RankBadge rank={rankNum} />
                        </td>
                        <td style={{ minWidth: 220 }}>
                          <b>{d.dosen}</b>
                          <small>
                            UTS: {d.kelas_sudah_uts}/{d.jumlah_kelas} kelas · UAS: {d.kelas_sudah_uas}/{d.jumlah_kelas} kelas
                          </small>
                        </td>
                        <td>
                          <b>{fNum(d.rata_pertemuan_per_kelas, 1)}</b> <small className="muted">pert/kelas</small>
                        </td>
                        <td>{d.jumlah_kelas} kelas</td>
                        <td>{d.jumlah_mk} MK</td>
                        <td>{d.total_offline}</td>
                        <td>{d.total_online}</td>
                        <td>{d.total_pertemuan}</td>
                        <td>
                          <button
                            type="button"
                            className={'btn small ' + (isOpen ? 'primary' : 'soft')}
                            onClick={() => setExpanded(isOpen ? null : d.dosen)}
                          >
                            {isOpen ? 'Tutup' : `Lihat ${d.jumlah_kelas} kelas`}
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="t5-expand-row">
                          <td colSpan={9}>
                            <div className="t5-subtable-wrap">
                              <p className="t5-subtable-title">
                                Rincian kelas yang diampu: {d.dosen} ({d.jumlah_kelas} kelas)
                              </p>
                              <table className="t5-subtable">
                                <thead>
                                  <tr>
                                    <th>Mata Kuliah</th>
                                    <th>Kelas</th>
                                    <th>Offline</th>
                                    <th>Online</th>
                                    <th>Total</th>
                                    <th>UTS</th>
                                    <th>UAS</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(d.daftar_kelas || []).map((k, ki) => (
                                    <tr key={ki}>
                                      <td><b>{k.nama_mk}</b></td>
                                      <td>{k.kelas}</td>
                                      <td>{k.offline}</td>
                                      <td>{k.online}</td>
                                      <td><b>{k.total_pertemuan}</b></td>
                                      <td>{k.sudah_uts ? 'Sudah' : 'Belum'}</td>
                                      <td>{k.sudah_uas ? 'Sudah' : 'Belum'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </T5Card>
      );
    }
    return (
      <T5Card title="Evaluasi per Dosen">
        <p className="muted">
          Data rekap evaluasi per dosen belum tersedia untuk periode ini. Silakan unggah berkas rekap EDOM melalui panel Kelola Data.
        </p>
      </T5Card>
    );
  }

  const filtered = [...dosenAll]
    .filter((d) => {
      if (statusFilter === 'memadai' && d.status_data !== 'Memadai') return false;
      if (statusFilter === 'indikatif' && d.status_data === 'Memadai') return false;
      if (!search.trim()) return true;
      const needle = search.toLowerCase();
      const inName = d.dosen.toLowerCase().includes(needle);
      const inMk = (d.daftar_mk || []).some((m) => m.mata_kuliah.toLowerCase().includes(needle));
      return inName || inMk;
    })
    .sort((a, b) => {
      if (sortBy === 'rata_pertemuan') return (b.rata_pertemuan_per_kelas || 0) - (a.rata_pertemuan_per_kelas || 0) || (b.jumlah_kelas_perkuliahan || 0) - (a.jumlah_kelas_perkuliahan || 0);
      if (sortBy === 'pertemuan') return (b.total_pertemuan || 0) - (a.total_pertemuan || 0) || (b.jumlah_mk || 0) - (a.jumlah_mk || 0);
      if (sortBy === 'isian') return (b.n_isian || 0) - (a.n_isian || 0) || (b.jumlah_mk || 0) - (a.jumlah_mk || 0);
      if (sortBy === 'skor') {
        const aOk = a.status_data === 'Memadai' ? 1 : 0;
        const bOk = b.status_data === 'Memadai' ? 1 : 0;
        if (bOk !== aOk) return bOk - aOk;
        return (b.rata_rata || 0) - (a.rata_rata || 0);
      }
      if (sortBy === 'noseragam') return (b.rata_rata_tanpa_seragam || 0) - (a.rata_rata_tanpa_seragam || 0);
      return (a.peringkat_aktif || 999) - (b.peringkat_aktif || 999);
    });

  const topChart = [...(chartMetric === 'skor' ? dosenAll.filter((d) => d.status_data === 'Memadai') : dosenAll)]
    .sort((a, b) => {
      if (chartMetric === 'rata_pertemuan') return (b.rata_pertemuan_per_kelas || 0) - (a.rata_pertemuan_per_kelas || 0) || (b.total_pertemuan || 0) - (a.total_pertemuan || 0);
      if (chartMetric === 'pertemuan') return (b.total_pertemuan || 0) - (a.total_pertemuan || 0);
      if (chartMetric === 'isian') return (b.n_isian || 0) - (a.n_isian || 0);
      if (chartMetric === 'skor') return (b.rata_rata || 0) - (a.rata_rata || 0);
      return (b.jumlah_mk || 0) - (a.jumlah_mk || 0) || (b.n_isian || 0) - (a.n_isian || 0);
    })
    .slice(0, 10);

  const chartMax =
    chartMetric === 'skor'
      ? 5
      : Math.max(
          1,
          ...topChart.map((d) =>
            chartMetric === 'rata_pertemuan'
              ? d.rata_pertemuan_per_kelas || 0
              : chartMetric === 'pertemuan'
                ? d.total_pertemuan || 0
                : chartMetric === 'isian'
                  ? d.n_isian || 0
                  : d.jumlah_mk || 0
          )
        );

  return (
    <>
      <div className="t5-grid-3">
        {sum.dosen_paling_aktif && (
          <div className="t5-highlight info">
            <span className="t5-highlight-tag">Paling Aktif (MK Terbanyak)</span>
            <strong>{sum.dosen_paling_aktif.jumlah_mk} MK</strong>
            <p className="t5-highlight-name">{sum.dosen_paling_aktif.dosen}</p>
            <small>
              {sum.dosen_paling_aktif.n_isian} isian · {sum.dosen_paling_aktif.n_mahasiswa} mahasiswa · Skor{' '}
              {fNum(sum.dosen_paling_aktif.rata_rata, 2)}
            </small>
          </div>
        )}
        {sum.dosen_isian_terbanyak && (
          <div className="t5-highlight best">
            <span className="t5-highlight-tag">Total Isian Terbanyak</span>
            <strong>{sum.dosen_isian_terbanyak.n_isian} Isian</strong>
            <p className="t5-highlight-name">{sum.dosen_isian_terbanyak.dosen}</p>
            <small>
              {sum.dosen_isian_terbanyak.n_mahasiswa} mahasiswa · {sum.dosen_isian_terbanyak.jumlah_mk} MK · Skor{' '}
              {fNum(sum.dosen_isian_terbanyak.rata_rata, 2)}
            </small>
          </div>
        )}
        {sum.dosen_skor_tertinggi && (
          <div className="t5-highlight low">
            <span className="t5-highlight-tag">Skor Tertinggi (Memadai, n≥5)</span>
            <strong>{fNum(sum.dosen_skor_tertinggi.rata_rata, 2)} / 5</strong>
            <p className="t5-highlight-name">{sum.dosen_skor_tertinggi.dosen}</p>
            <small>
              {sum.dosen_skor_tertinggi.n_isian} isian · {sum.dosen_skor_tertinggi.n_mahasiswa} mahasiswa ·{' '}
              {sum.dosen_skor_tertinggi.jumlah_mk} MK
            </small>
          </div>
        )}
      </div>

      <T5Card
        title="Perbandingan Top 10 Dosen"
        sub={
          chartMetric === 'rata_pertemuan'
            ? 'Berdasarkan rata-rata pertemuan per kelas dari data Evaluasi Perkuliahan'
            : chartMetric === 'pertemuan'
              ? 'Berdasarkan total pertemuan tatap muka (Offline + Online) dari data Evaluasi Perkuliahan'
              : chartMetric === 'mk'
                ? 'Berdasarkan jumlah mata kuliah yang tercatat pada hasil_per_kelas.csv'
                : chartMetric === 'isian'
                  ? 'Berdasarkan total isian evaluasi EDOM yang diterima dosen'
                  : 'Berdasarkan skor rata-rata EDOM (khusus status Memadai n≥5)'
        }
        action={
          <div className="t5-metric-switch">
            {[
              ['rata_pertemuan', 'Rata-rata Pertemuan'],
              ['pertemuan', 'Total Pertemuan'],
              ['mk', 'Jumlah MK'],
              ['isian', 'Total Isian'],
              ['skor', 'Skor Rata-rata'],
            ].map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                className={'btn small ' + (chartMetric === id ? 'primary' : 'soft')}
                onClick={() => setChartMetric(id)}
              >
                {lbl}
              </button>
            ))}
          </div>
        }
      >
        <div className="t5-hbar-list">
          {topChart.map((d, idx) => {
            const val =
              chartMetric === 'rata_pertemuan'
                ? d.rata_pertemuan_per_kelas || 0
                : chartMetric === 'pertemuan'
                  ? d.total_pertemuan || 0
                  : chartMetric === 'isian'
                    ? d.n_isian || 0
                    : chartMetric === 'skor'
                      ? d.rata_rata || 0
                      : d.jumlah_mk || 0;
            const w = Math.max(2, (val / chartMax) * 100);
            return (
              <div className="t5-hbar-item" key={d.dosen}>
                <div className="t5-hbar-head">
                  <b>
                    <RankBadge rank={idx + 1} /> <span style={{ marginLeft: 6 }}>{d.dosen}</span>
                  </b>
                  <span>
                    {chartMetric === 'rata_pertemuan'
                      ? `${fNum(d.rata_pertemuan_per_kelas, 1)} pert/kelas`
                      : chartMetric === 'pertemuan'
                        ? `${d.total_pertemuan ?? 0} pertemuan`
                        : chartMetric === 'mk'
                          ? `${d.jumlah_mk} MK`
                          : chartMetric === 'isian'
                            ? `${d.n_isian} isian`
                            : fNum(d.rata_rata, 2)}
                  </span>
                </div>
                <div className="t5-hbar-track">
                  <div
                    className={'t5-hbar-fill ' + (chartMetric === 'isian' ? 'purple' : '')}
                    style={{ width: `${w}%` }}
                  />
                </div>
                <div className="t5-hbar-sub">
                  {d.total_pertemuan != null ? `${d.total_pertemuan} pertemuan (${d.pertemuan_offline} off / ${d.pertemuan_online} on) · ` : ''}
                  {d.jumlah_mk} mata kuliah · {d.n_isian} isian ({d.n_mahasiswa} mhs) · Skor {fNum(d.rata_rata, 2)} ·{' '}
                  {d.status_data}
                </div>
              </div>
            );
          })}
        </div>
      </T5Card>

      <T5Card
        title="Peringkat & Rincian Mata Kuliah per Dosen"
        sub={`${dosenAll.length} dosen (${sum.jumlah_dosen_memadai || 0} Memadai n≥5, ${dosenAll.length - (sum.jumlah_dosen_memadai || 0)} Indikatif n<5). Default diurutkan dari skor tertinggi dengan responden Memadai.`}
        action={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <a className="btn soft small" href={exportUrl('hasil_per_dosen', edom.semester)} download>
              <T5Icon name="download" /> Unduh Rekap Dosen
            </a>
            <a className="btn soft small" href={exportUrl('hasil_per_kelas', edom.semester)} download>
              <T5Icon name="download" /> Unduh Rekap Kelas
            </a>
          </div>
        }
      >
        <div className="filterbar v71-filters" style={{ marginBottom: 14 }}>
          <label className="v71-search-field">
            <span>Cari nama dosen atau mata kuliah</span>
            <div className="v71-search-input">
              <T5Icon name="search" />
              <input
                name="dosen_q"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Contoh: Rizal, Isnawaty, Deep Learning..."
                aria-label="Cari dosen atau mata kuliah"
              />
            </div>
          </label>
          <select name="dosen_status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter status data">
            <option value="all">Semua status ({dosenAll.length})</option>
            <option value="memadai">Memadai (n≥5)</option>
            <option value="indikatif">Indikatif (n&lt;5)</option>
          </select>
          <select name="dosen_sort" value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan dosen">
            <option value="skor">Skor terbaik (Memadai n≥5 dulu)</option>
            <option value="rata_pertemuan">Rata-rata pertemuan / kelas tertinggi</option>
            <option value="aktif">Paling aktif (MK &amp; isian)</option>
            <option value="pertemuan">Total pertemuan terbanyak</option>
            <option value="isian">Total isian terbanyak</option>
            <option value="noseragam">Skor tanpa isian seragam</option>
          </select>
          {(search || statusFilter !== 'all' || sortBy !== 'skor') && (
            <button
              type="button"
              className="btn soft"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setSortBy('skor');
              }}
            >
              Reset
            </button>
          )}
        </div>

        <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel evaluasi dosen">
          <table>
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Dosen</th>
                <th scope="col">Jml MK</th>
                <th scope="col">Pertemuan</th>
                <th scope="col">Isian</th>
                <th scope="col">Mhs</th>
                <th scope="col">Rata-rata</th>
                <th scope="col">Tanpa Seragam</th>
                <th scope="col">Nilai 5</th>
                <th scope="col">Status Data</th>
                <th scope="col">Predikat</th>
                <th scope="col">Mata Kuliah</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((d) => {
                const isOpen = expanded === d.dosen;
                return (
                  <React.Fragment key={d.dosen}>
                    <tr className={isOpen ? 't5-row-active' : ''}>
                      <td>
                        <RankBadge
                          rank={
                            sortBy === 'skor'
                              ? d.peringkat_skor || d.peringkat_aktif
                              : sortBy === 'rata_pertemuan'
                                ? d.peringkat_rata_pertemuan || d.peringkat_aktif
                                : d.peringkat_aktif
                          }
                        />
                      </td>
                      <td style={{ minWidth: 220 }}>
                        <b>{d.dosen}</b>
                        <small>Terendah: {d.aspek_terendah || '—'}</small>
                      </td>
                      <td>
                        <span className="t5-badge info">{d.jumlah_mk} MK</span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {d.total_pertemuan != null ? (
                          <>
                            <b>{d.total_pertemuan}</b>
                            <small>
                              Off {d.pertemuan_offline} / On {d.pertemuan_online}
                            </small>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <b>{d.n_isian}</b>
                      </td>
                      <td>{d.n_mahasiswa}</td>
                      <td>
                        <div className="t5-score-cell">
                          <b>{fNum(d.rata_rata, 2)}</b>
                          <div className="t5-mini-bar">
                            <i style={{ width: `${Math.min(100, ((d.rata_rata || 0) / 5) * 100)}%` }} />
                          </div>
                        </div>
                      </td>
                      <td>{fNum(d.rata_rata_tanpa_seragam, 2)}</td>
                      <td>{fPct(d.persen_nilai_5)}</td>
                      <td>
                        <StatusBadge status={d.status_data} />
                      </td>
                      <td>
                        <PredikatBadge predikat={d.predikat} />
                      </td>
                      <td>
                        <button
                          type="button"
                          className={'btn small ' + (isOpen ? 'primary' : 'soft')}
                          onClick={() => setExpanded(isOpen ? null : d.dosen)}
                        >
                          {isOpen ? 'Tutup' : `Lihat ${d.jumlah_mk} MK`}
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="t5-expand-row">
                        <td colSpan={12}>
                          <div className="t5-subtable-wrap">
                            <p className="t5-subtable-title">
                              Seluruh mata kuliah yang diampu: {d.dosen} ({d.jumlah_mk} MK)
                            </p>
                            <table className="t5-subtable">
                              <thead>
                                <tr>
                                  <th>Mata Kuliah</th>
                                  <th>Isian</th>
                                  <th>Mahasiswa</th>
                                  <th>Rata-rata</th>
                                  <th>Tanpa Seragam</th>
                                  <th>Nilai 5</th>
                                  <th>Nilai 1–3</th>
                                  <th>Aspek Terendah</th>
                                  <th>Status Data</th>
                                  <th>Predikat</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(d.daftar_mk || []).map((mk) => (
                                  <tr key={mk.kelas}>
                                    <td>
                                      <b>{mk.mata_kuliah}</b>
                                    </td>
                                    <td>{mk.n_isian}</td>
                                    <td>{mk.n_mahasiswa}</td>
                                    <td>
                                      <b>{fNum(mk.rata_rata, 2)}</b>
                                    </td>
                                    <td>{fNum(mk.rata_rata_tanpa_seragam, 2)}</td>
                                    <td>{fPct(mk.persen_nilai_5)}</td>
                                    <td>{fPct(mk.persen_nilai_1_3)}</td>
                                    <td>{mk.aspek_terendah || '—'}</td>
                                    <td>
                                      <StatusBadge status={mk.status_data} />
                                    </td>
                                    <td>
                                      <PredikatBadge predikat={mk.predikat} />
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {!filtered.length && (
                <tr>
                  <td colSpan={12} className="empty">
                    Tidak ada dosen yang cocok dengan filter pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <details className="portal-info-content t5-info-fold"><summary title="Catatan kualitas data" aria-label="Catatan kualitas data">ⓘ</summary>        <p className="t5-note-muted">
          <b>Catatan keaktifan &amp; kualitas data:</b> Peringkat <i>Paling Aktif</i> diurutkan berdasarkan jumlah mata
          kuliah yang tercatat pada <code>hasil_per_kelas.csv</code>, lalu total isian evaluasi dan jumlah mahasiswa
          unik. Normalisasi penulisan mengacu pada <code>pemetaan_nama.csv</code> ({mapSum.total_aturan || 0} aturan:{' '}
          {mapSum.varian_dosen || 0} varian dosen &amp; {mapSum.varian_mk || 0} varian mata kuliah). Baris{' '}
          <code>Fid Aksara</code> (n=1, Indikatif) dipertahankan terpisah sesuai file sumber asli{' '}
          <code>hasil_per_dosen.csv</code>.
        </p></details>
      </T5Card>
    </>
  );
}

export function MataKuliahKelasView({ edom }) {
  const [mode, setMode] = React.useState('mk');
  const [q, setQ] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [sortBy, setSortBy] = React.useState('isian');

  const mkRows = edom.mata_kuliah || [];
  const kelasRows = edom.kelas || [];
  const source = mode === 'mk' ? mkRows : kelasRows;

  const filtered = [...source]
    .filter((r) => {
      if (statusFilter === 'memadai' && r.status_data !== 'Memadai') return false;
      if (statusFilter === 'indikatif' && r.status_data === 'Memadai') return false;
      if (!q.trim()) return true;
      const needle = q.toLowerCase();
      return (
        (r.mata_kuliah || '').toLowerCase().includes(needle) ||
        (r.dosen || '').toLowerCase().includes(needle)
      );
    })
    .sort((a, b) => {
      if (sortBy === 'high') return (b.rata_rata || 0) - (a.rata_rata || 0);
      if (sortBy === 'low') return (a.rata_rata || 0) - (b.rata_rata || 0);
      if (sortBy === 'name') return (a.mata_kuliah || '').localeCompare(b.mata_kuliah || '', 'id');
      return (b.n_isian || 0) - (a.n_isian || 0) || (b.rata_rata || 0) - (a.rata_rata || 0);
    });

  return (
    <T5Card
      title={mode === 'mk' ? 'Evaluasi per Mata Kuliah' : 'Evaluasi per Kelas (Mata Kuliah × Dosen)'}
      sub={
        mode === 'mk'
          ? `Rekapitulasi evaluasi ${mkRows.length} mata kuliah pada periode terpilih`
          : `Rekapitulasi evaluasi ${kelasRows.length} kelas (pasangan mata kuliah dan dosen pengampu)`
      }
      action={
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={'btn small ' + (mode === 'mk' ? 'primary' : 'soft')}
            onClick={() => setMode('mk')}
          >
            Per Mata Kuliah ({mkRows.length})
          </button>
          <button
            type="button"
            className={'btn small ' + (mode === 'kelas' ? 'primary' : 'soft')}
            onClick={() => setMode('kelas')}
          >
            Per Kelas ({kelasRows.length})
          </button>
          <a
            className="btn soft small"
            href={exportUrl(mode === 'mk' ? 'hasil_per_mata_kuliah' : 'hasil_per_kelas', edom.semester)}
            download
          >
            <T5Icon name="download" /> Unduh Rekap (.csv)
          </a>
        </div>
      }
    >
      <div className="filterbar v71-filters" style={{ marginBottom: 14 }}>
        <label className="v71-search-field">
          <span>{mode === 'mk' ? 'Cari mata kuliah' : 'Cari mata kuliah atau dosen'}</span>
          <div className="v71-search-input">
            <T5Icon name="search" />
            <input
              name="mk_q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={mode === 'mk' ? 'Contoh: Machine Learning, Metode Riset...' : 'Contoh: Cloud Computing, Sutardi...'}
              aria-label="Cari mata kuliah atau kelas"
            />
          </div>
        </label>
        <select name="mk_status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter status data">
          <option value="all">Semua status</option>
          <option value="memadai">Memadai (n≥5)</option>
          <option value="indikatif">Indikatif (n&lt;5)</option>
        </select>
        <select name="mk_sort" value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan mata kuliah">
          <option value="isian">Isian terbanyak</option>
          <option value="high">Skor tertinggi</option>
          <option value="low">Skor terendah</option>
          <option value="name">Nama A–Z</option>
        </select>
      </div>

      <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel mata kuliah dan kelas">
        <table>
          <thead>
            <tr>
              <th scope="col">Mata Kuliah</th>
              <th scope="col">{mode === 'mk' ? 'Jml Dosen' : 'Dosen Pengampu'}</th>
              <th scope="col">Isian</th>
              <th scope="col">Mhs</th>
              <th scope="col">Rata-rata</th>
              <th scope="col">Tanpa Seragam</th>
              <th scope="col">Nilai 5</th>
              <th scope="col">Nilai 1–3</th>
              <th scope="col">Status Data</th>
              <th scope="col">Predikat</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r, i) => (
              <tr key={(mode === 'mk' ? r.mata_kuliah : r.kelas) + '_' + i}>
                <td style={{ minWidth: 210 }}>
                  <b>{r.mata_kuliah}</b>
                  <small>Terendah: {r.aspek_terendah || '—'}</small>
                </td>
                <td style={{ minWidth: mode === 'mk' ? 90 : 210 }}>
                  {mode === 'mk' ? <span className="t5-badge info">{r.jumlah_dosen} dosen</span> : r.dosen}
                </td>
                <td>
                  <b>{r.n_isian}</b>
                </td>
                <td>{r.n_mahasiswa}</td>
                <td>
                  <div className="t5-score-cell">
                    <b>{fNum(r.rata_rata, 2)}</b>
                    <div className="t5-mini-bar">
                      <i style={{ width: `${Math.min(100, ((r.rata_rata || 0) / 5) * 100)}%` }} />
                    </div>
                  </div>
                </td>
                <td>{fNum(r.rata_rata_tanpa_seragam, 2)}</td>
                <td>{fPct(r.persen_nilai_5)}</td>
                <td>{fPct(r.persen_nilai_1_3)}</td>
                <td>
                  <StatusBadge status={r.status_data} />
                </td>
                <td>
                  <PredikatBadge predikat={r.predikat} />
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={10} className="empty">
                  Tidak ada data yang cocok dengan filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </T5Card>
  );
}

export function LaporanAiView({ edom, onJump }) {
  const [focus, setFocus] = React.useState('all');
  const [copied, setCopied] = React.useState(false);
  const [showMd, setShowMd] = React.useState(false);

  const lap = edom.laporan_ai;
  if (!lap) {
    return (
      <T5Card title="Ringkasan Mutu Perkuliahan">
        <p className="muted">Ringkasan laporan belum tersedia.</p>
      </T5Card>
    );
  }

  const execSummary = lap.executive_summary || [];
  const sections = (lap.sections || []).filter((s) => focus === 'all' || s.id === focus);
  const recs = lap.recommendations || [];

  const copyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(lap.markdown || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setShowMd(true);
    }
  };

  const sectionJump = {
    kuantitatif: ['aspek', 'Buka Aspek Q1–Q15 →'],
    dosen: ['dosen', 'Buka Evaluasi Dosen →'],
    perkuliahan: ['perkuliahan', 'Buka Perkuliahan & Ujian →'],
    kualitatif: ['topik', 'Buka Tema Komentar →'],
  };

  return (
    <>
      <T5Card
        title="Ringkasan Mutu — Rekapitulasi Menyeluruh EDOM"
        sub="Ringkasan terstruktur dari capaian aspek pembelajaran, komentar mahasiswa, dan realisasi perkuliahan"
        action={
          <div className="t5-no-print" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn soft small" onClick={copyMarkdown}>
              <T5Icon name="file" /> {copied ? 'Tersalin!' : 'Salin Laporan'}
            </button>
            <a className="btn soft small" href={exportUrl('laporan_ai', edom.semester)} download={`ringkasan_mutu_edom_${edom.semester || '2025.2'}.md`}>
              <T5Icon name="download" /> Unduh (.md)
            </a>
            <button type="button" className="btn primary small" onClick={() => window.print()}>
              <T5Icon name="file" /> Cetak / PDF
            </button>
          </div>
        }
      >
        <div className="t5-ai-hero">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="t5-badge info">Ringkasan Eksekutif</span>
            <small className="muted">Disusun langsung dari rekap resmi EDOM &amp; Perkuliahan Jurusan TI UHO</small>
          </div>
          {execSummary.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>

        <div className="filterbar t5-no-print" style={{ marginTop: 14 }}>
          {[
            ['all', 'Semua Bagian'],
            ...(lap.sections || []).map((s) => [s.id, s.title.replace(/^\d+\.\s*/, '')]),
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={'btn small ' + (focus === id ? 'primary' : 'soft')}
              onClick={() => setFocus(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </T5Card>

      <div className="t5-grid-2">
        {sections.map((sec) => {
          const jump = sectionJump[sec.id];
          return (
            <T5Card
              key={sec.id}
              cls="t5-ai-section"
              title={sec.title}
              action={
                <span className="t5-badge ok">{sec.badge}</span>
              }
            >
              <ul className="t5-ai-bullets">
                {(sec.bullets || []).map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
              {jump && onJump && (
                <div className="t5-no-print" style={{ marginTop: 4 }}>
                  <button type="button" className="btn soft small" onClick={() => onJump(jump[0])}>
                    {jump[1]}
                  </button>
                </div>
              )}
            </T5Card>
          );
        })}
      </div>

      <T5Card
        title="Rekomendasi Tindak Lanjut Prioritas"
        sub="Disarikan dari skor aspek terendah, tema keluhan prioritas tinggi, dan audit kelas"
      >
        <div className="t5-rec-list">
          {recs.map((r, i) => (
            <div className="t5-rec-item" key={i}>
              <span className={'t5-badge ' + (r.prioritas === 'Tinggi' ? 'high' : 'warn')}>
                {r.prioritas}
              </span>
              <div>
                <b>{r.bidang}</b>
                <p>{r.aksi}</p>
              </div>
            </div>
          ))}
        </div>
      </T5Card>

      <T5Card
        cls="t5-no-print"
        title="Format Teks / Markdown Siap Salin"
        sub="Cocok untuk ditempel langsung ke laporan Word, dokumen evaluasi prodi, atau presentasi"
        action={
          <button type="button" className="btn soft small" onClick={() => setShowMd((v) => !v)}>
            {showMd ? 'Sembunyikan' : 'Tampilkan Teks'}
          </button>
        }
      >
        {showMd ? (
          <pre className="t5-md-preview">{lap.markdown}</pre>
        ) : (
          <p className="muted" style={{ margin: 0 }}>
            Klik <b>Tampilkan Teks</b> untuk melihat pratinjau Markdown, atau gunakan tombol <b>Salin Laporan</b> /{' '}
            <b>Unduh (.md)</b> di atas.
          </p>
        )}
      </T5Card>
    </>
  );
}
