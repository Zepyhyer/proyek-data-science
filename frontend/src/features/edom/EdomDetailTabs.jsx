import React from 'react';
import {
  ActivityQualityScatter,
  EdomPagination,
  EdomSearchInput,
  EdomSortHeader,
  MetodeDonut,
  PredikatBadge,
  RankBadge,
  StatusBadge,
  StyledSelect,
  T5Card,
  T5Icon,
  T5Stat,
  exportUrl,
  fNum,
  fPct,
  sortEdomRows,
} from './EdomUI.jsx';

export function PerkuliahanUjianView({ edom, onSemesterChange }) {
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [metodeFilter, setMetodeFilter] = React.useState('all');
  const [colSort, setColSort] = React.useState({ by: '', dir: '' });
  const [page, setPage] = React.useState(1);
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
  const topDosen = [...dosenAll]
    .sort((a, b) => (b.rata_pertemuan_kelas_terisi || 0) - (a.rata_pertemuan_kelas_terisi || 0) || (b.jumlah_kelas_terisi || 0) - (a.jumlah_kelas_terisi || 0))
    .slice(0, 10);
  const maxMeet = Math.max(1, ...topDosen.map((d) => d.rata_pertemuan_kelas_terisi || 0));

  const metodeOpts = (perk.metode || []).map((m) => m.metode);
  const filteredKelasBase = kelasAll.filter((k) => {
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
  const filteredKelas = sortEdomRows(filteredKelasBase, colSort.by, colSort.dir, [
    'total_offline',
    'total_online',
    'total_pertemuan',
    'sudah_uts',
    'sudah_uas',
  ]);
  const kelasPages = Math.max(1, Math.ceil(filteredKelas.length / 10));
  const curKelasPage = Math.min(page, kelasPages);
  const pagedKelas = filteredKelas.slice((curKelasPage - 1) * 10, curKelasPage * 10);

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
        title="Top 10 Dosen Paling Aktif (Rata-rata Pertemuan / Kelas Terpenuhi)"
        sub="Dihitung dari total pertemuan dibagi jumlah kelas yang sudah terpenuhi (pertemuan > 0); nama dinormalisasi dengan pemetaan_nama.csv"
      >
        <div className="t5-stack-legend">
          <span>
            <i style={{ background: '#2563eb' }} /> Porsi Offline
          </span>
          <span>
            <i style={{ background: '#0c947c' }} /> Porsi Online
          </span>
        </div>
        <div className="t5-hbar-list">
          {topDosen.map((d, idx) => {
            const avg = d.rata_pertemuan_kelas_terisi || 0;
            const tot = d.total_pertemuan || 0;
            const offShare = tot > 0 ? (d.total_offline / tot) * avg : 0;
            const onShare = tot > 0 ? (d.total_online / tot) * avg : 0;
            return (
              <div className="t5-hbar-item" key={d.dosen}>
                <div className="t5-hbar-head">
                  <b>
                    <RankBadge rank={idx + 1} /> <span style={{ marginLeft: 6 }}>{d.dosen}</span>
                  </b>
                  <span>
                    {fNum(avg, 1)} pert./kelas ({d.jumlah_kelas_terisi}/{d.jumlah_kelas} kelas terpenuhi)
                  </span>
                </div>
                <div className="t5-stack-track">
                  <div className="t5-stack-off" style={{ width: `${(offShare / maxMeet) * 100}%` }} />
                  <div className="t5-stack-on" style={{ width: `${(onShare / maxMeet) * 100}%` }} />
                </div>
                <div className="t5-hbar-sub">
                  Total {d.total_pertemuan} pertemuan ({d.total_offline} off / {d.total_online} on) · {d.jumlah_mk} MK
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
        <div className="t5-filter-row">
          <EdomSearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Cari mata kuliah, kode, kelas, atau dosen..."
            ariaLabel="Cari kelas perkuliahan"
          />
          <StyledSelect
            variant="filter"
            ariaLabel="Filter status kelas"
            menuTitle="Filter Status Kelas"
            value={statusFilter}
            options={[
              { value: 'all', label: 'Semua status kelas' },
              { value: 'uts_yes', label: 'Sudah UTS' },
              { value: 'uts_no', label: 'Belum UTS' },
              { value: 'uas_yes', label: 'Sudah UAS' },
              { value: 'uas_no', label: 'Belum UAS' },
              { value: 'zero', label: 'Pertemuan kosong / 0' },
              { value: 'nomethod', label: 'Metode belum diisi' },
            ]}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          />
          <StyledSelect
            variant="filter"
            ariaLabel="Filter metode ujian"
            menuTitle="Filter Metode Ujian"
            value={metodeFilter}
            options={[
              { value: 'all', label: 'Semua metode' },
              ...metodeOpts.map((m) => ({ value: m, label: m })),
            ]}
            onChange={(v) => {
              setMetodeFilter(v);
              setPage(1);
            }}
          />
          {(search || statusFilter !== 'all' || metodeFilter !== 'all' || colSort.by) && (
            <button
              type="button"
              className="btn soft"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setMetodeFilter('all');
                setColSort({ by: '', dir: '' });
                setPage(1);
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
                <th scope="col">
                  <EdomSortHeader label="Mata Kuliah" sortKey="nama_mk" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Kelas" sortKey="kelas" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Jadwal" sortKey="waktu" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Offline" sortKey="total_offline" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Online" sortKey="total_online" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Total" sortKey="total_pertemuan" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="UTS" sortKey="sudah_uts" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="UAS" sortKey="sudah_uas" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Metode Ujian" sortKey="metode_ujian" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">Dosen</th>
              </tr>
            </thead>
            <tbody>
              {pagedKelas.map((k, idx) => {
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
                        <span className="t5-code-pill">{k.kelas}</span>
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
              {!pagedKelas.length && (
                <tr>
                  <td colSpan={10} className="empty">
                    Tidak ada kelas yang cocok dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <EdomPagination page={curKelasPage} pages={kelasPages} onChange={setPage} />
      </T5Card>
    </>
  );
}

export function DosenActivityView({ edom }) {
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [sortBy, setSortBy] = React.useState('aktif');
  const [colSort, setColSort] = React.useState({ by: '', dir: '' });
  const [page, setPage] = React.useState(1);
  const [chartMetric, setChartMetric] = React.useState('avg_terisi');
  const [expanded, setExpanded] = React.useState(null);
  const [selectedDosenQ, setSelectedDosenQ] = React.useState('');

  const dosenAll = edom.dosen || [];
  const aspekAll = [...(edom.aspek || [])].sort((a, b) => {
    const na = Number(String(a.pertanyaan || '').replace(/\D/g, '')) || 0;
    const nb = Number(String(b.pertanyaan || '').replace(/\D/g, '')) || 0;
    return na - nb;
  });
  const perkDosenAll = edom.perkuliahan?.available ? edom.perkuliahan.dosen || [] : [];
  const sum = edom.summary || {};
  const mapSum = edom.pemetaan_summary || {};
  const activeDosenQ = dosenAll.find((d) => d.dosen === selectedDosenQ) || dosenAll[0] || null;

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

  const filteredBase = [...dosenAll]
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
      if (sortBy === 'avg_terisi') return (b.rata_pertemuan_kelas_terisi || 0) - (a.rata_pertemuan_kelas_terisi || 0) || (b.jumlah_kelas_terisi || 0) - (a.jumlah_kelas_terisi || 0);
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
  const filtered = sortEdomRows(filteredBase, colSort.by, colSort.dir, [
    'peringkat_aktif',
    'jumlah_mk',
    'rata_pertemuan_kelas_terisi',
    'n_isian',
    'n_mahasiswa',
    'rata_rata',
    'rata_rata_tanpa_seragam',
    'persen_nilai_5',
  ]);
  const dosenPages = Math.max(1, Math.ceil(filtered.length / 10));
  const curDosenPage = Math.min(page, dosenPages);
  const pagedDosen = filtered.slice((curDosenPage - 1) * 10, curDosenPage * 10);

  const topChart = [...(chartMetric === 'skor' ? dosenAll.filter((d) => d.status_data === 'Memadai') : chartMetric === 'avg_terisi' ? dosenAll.filter((d) => (d.jumlah_kelas_terisi || 0) > 0) : dosenAll)]
    .sort((a, b) => {
      if (chartMetric === 'avg_terisi') return (b.rata_pertemuan_kelas_terisi || 0) - (a.rata_pertemuan_kelas_terisi || 0) || (b.jumlah_kelas_terisi || 0) - (a.jumlah_kelas_terisi || 0);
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
            chartMetric === 'avg_terisi'
              ? d.rata_pertemuan_kelas_terisi || 0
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
        title="Perbandingan Top 10 Dosen Aktif"
        sub={
          chartMetric === 'avg_terisi'
            ? 'Berdasarkan rata-rata pertemuan per kelas yang sudah terpenuhi (pertemuan > 0)'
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
              ['avg_terisi', 'Rata-rata / Kelas Terpenuhi'],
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
              chartMetric === 'avg_terisi'
                ? d.rata_pertemuan_kelas_terisi || 0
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
                    {chartMetric === 'avg_terisi'
                      ? `${fNum(d.rata_pertemuan_kelas_terisi, 1)} pert./kelas`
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
                  {d.total_pertemuan != null
                    ? `${d.jumlah_kelas_terisi}/${d.jumlah_kelas_perkuliahan} kelas terpenuhi · Total ${d.total_pertemuan} pertemuan (${d.pertemuan_offline} off / ${d.pertemuan_online} on) · `
                    : ''}
                  {d.jumlah_mk} MK EDOM · {d.n_isian} isian ({d.n_mahasiswa} mhs) · Skor {fNum(d.rata_rata, 2)} ·{' '}
                  {d.status_data}
                </div>
              </div>
            );
          })}
        </div>
      </T5Card>

      <T5Card
        title="Rata-rata per Pertanyaan (Q1–Q15) per Dosen"
        sub={
          edom.dosen_aspek_available
            ? `Sumber: data/${edom.dosen_aspek_filename} · Profil skor Q1–Q15 dosen dibandingkan rata-rata prodi`
            : 'Pilih dosen untuk melihat ringkasan indikator terendah dan benchmark Q1–Q15 prodi'
        }
        action={
          <select
            className="t5-q-select"
            value={activeDosenQ ? activeDosenQ.dosen : ''}
            onChange={(e) => setSelectedDosenQ(e.target.value)}
            aria-label="Pilih dosen untuk detail Q1-Q15"
          >
            {dosenAll.map((d) => (
              <option key={d.dosen} value={d.dosen}>
                {d.dosen} (Skor {fNum(d.rata_rata, 2)})
              </option>
            ))}
          </select>
        }
      >
        {activeDosenQ && (
          <div className="t5-q-summary">
            <div className="t5-q-kpi">
              <small>Skor Keseluruhan</small>
              <b>{fNum(activeDosenQ.rata_rata, 2)} / 5,00</b>
              <span>Tanpa seragam: {fNum(activeDosenQ.rata_rata_tanpa_seragam, 2)}</span>
            </div>
            <div className="t5-q-kpi">
              <small>Partisipasi EDOM</small>
              <b>{activeDosenQ.n_isian} isian</b>
              <span>
                {activeDosenQ.n_mahasiswa} mahasiswa · {activeDosenQ.jumlah_mk} MK
              </span>
            </div>
            <div className="t5-q-kpi">
              <small>Predikat &amp; Status</small>
              <b>{activeDosenQ.predikat || '—'}</b>
              <span>{activeDosenQ.status_data || '—'}</span>
            </div>
            <div className="t5-q-kpi warn">
              <small>Aspek Terendah Dosen</small>
              <b>{activeDosenQ.aspek_terendah || '—'}</b>
              <span>Nilai 1–3: {fPct(activeDosenQ.persen_nilai_1_3)}</span>
            </div>
          </div>
        )}

        {activeDosenQ && edom.dosen_aspek_available && activeDosenQ.aspek_scores ? (
          <div className="t5-q-grid">
            {aspekAll.map((a) => {
              const qCode = String(a.pertanyaan || '').toUpperCase();
              const dScore = activeDosenQ.aspek_scores[qCode];
              const pScore = a.rata_rata;
              const diff = dScore != null && pScore != null ? dScore - pScore : null;
              return (
                <div className="t5-q-item" key={qCode}>
                  <div className="t5-q-item-head">
                    <div className="t5-q-item-title">
                      <span className="t5-badge info">{qCode}</span>
                      <span>{a.teks_pertanyaan}</span>
                    </div>
                    <div className="t5-q-item-score">
                      <b>{fNum(dScore, 2)}</b>
                      {diff != null && (
                        <small style={{ color: diff >= 0 ? '#0f766e' : '#b45309' }}>
                          {diff >= 0 ? '+' : ''}
                          {fNum(diff, 2)} vs prodi
                        </small>
                      )}
                    </div>
                  </div>
                  <div className="t5-hbar-track">
                    <div
                      className={'t5-hbar-fill ' + (dScore != null && dScore < 4.2 ? 'warn' : '')}
                      style={{ width: `${dScore != null ? Math.min(100, (dScore / 5) * 100) : 0}%` }}
                    />
                  </div>
                  <div className="t5-hbar-sub">Rata-rata Prodi {qCode}: {fNum(pScore, 2)}</div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="t5-q-empty-grid">
            <div className="t5-q-format-box">
              <h4>Rincian Q1–Q15 per Dosen Belum Diunggah</h4>
              <p>
                Dataset saat ini hanya memuat rata-rata keseluruhan per dosen (<code>hasil_per_dosen.csv</code>) serta
                skor Q1–Q15 gabungan seluruh prodi (<code>hasil_per_aspek.csv</code>).
              </p>
              <p>
                Untuk menampilkan grafik skor Q1–Q15 khusus masing-masing dosen, unggah file{' '}
                <code>hasil_per_dosen_aspek.csv</code> melalui tombol <b>+ Upload Data Semester</b> di atas dengan salah
                satu format berikut:
              </p>
              <pre className="t5-q-code">{`# Format Wide (1 baris per dosen)\ndosen,Q1,Q2,Q3,...,Q15\n"Rizal Adi Saputra, S.T., M.Kom.",4.80,4.75,4.70,...,4.85\n\n# Atau Format Long\ndosen,pertanyaan,rata_rata\n"Rizal Adi Saputra, S.T., M.Kom.",Q1,4.80`}</pre>
            </div>
            <div className="t5-q-bench-box">
              <h4>
                <span>Benchmark Prodi (Q1–Q15)</span>
                <span className="t5-badge info">{aspekAll.length} Aspek</span>
              </h4>
              <div className="t5-q-bench-list">
                {aspekAll.map((a) => {
                  const qCode = String(a.pertanyaan || '').toUpperCase();
                  const isLow =
                    activeDosenQ?.aspek_terendah &&
                    String(activeDosenQ.aspek_terendah).toUpperCase().startsWith(qCode + '.');
                  return (
                    <div className={'t5-q-bench-row' + (isLow ? ' is-low' : '')} key={qCode}>
                      <span className="t5-badge info" style={{ flex: 'none' }}>
                        {qCode}
                      </span>
                      <span>{a.teks_pertanyaan}</span>
                      <b>{fNum(a.rata_rata, 2)}</b>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </T5Card>

      <T5Card
        title="Peringkat & Rincian Mata Kuliah per Dosen"
        sub={`${dosenAll.length} baris dosen (${sum.jumlah_dosen_memadai || 0} Memadai, ${dosenAll.length - (sum.jumlah_dosen_memadai || 0)} Indikatif n<5). Klik tombol "Lihat MK" untuk membuka seluruh mata kuliah yang diampu.`}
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
        <div className="t5-filter-row">
          <EdomSearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Cari nama dosen atau mata kuliah..."
            ariaLabel="Cari dosen atau mata kuliah"
          />
          <StyledSelect
            variant="filter"
            ariaLabel="Filter status data"
            menuTitle="Filter Status Data"
            value={statusFilter}
            options={[
              { value: 'all', label: `Semua status (${dosenAll.length})` },
              { value: 'memadai', label: 'Memadai (n≥5)' },
              { value: 'indikatif', label: 'Indikatif (n<5)' },
            ]}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          />
          <StyledSelect
            variant="filter"
            ariaLabel="Urutkan dosen"
            menuTitle="Urutkan Dosen"
            value={sortBy}
            options={[
              { value: 'aktif', label: 'Paling aktif (MK & isian)' },
              { value: 'avg_terisi', label: 'Rata-rata pertemuan / kelas terpenuhi' },
              { value: 'pertemuan', label: 'Total pertemuan terbanyak' },
              { value: 'isian', label: 'Total isian terbanyak' },
              { value: 'skor', label: 'Skor tertinggi (Memadai)' },
              { value: 'noseragam', label: 'Skor tanpa isian seragam' },
            ]}
            onChange={(v) => {
              setSortBy(v);
              setPage(1);
            }}
          />
          {(search || statusFilter !== 'all' || sortBy !== 'aktif' || colSort.by) && (
            <button
              type="button"
              className="btn soft"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setSortBy('aktif');
                setColSort({ by: '', dir: '' });
                setPage(1);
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
                <th scope="col">
                  <EdomSortHeader label="Rank" sortKey="peringkat_aktif" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Dosen" sortKey="dosen" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Jml MK" sortKey="jumlah_mk" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Pertemuan" sortKey="rata_pertemuan_kelas_terisi" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Isian" sortKey="n_isian" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Mhs" sortKey="n_mahasiswa" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Rata-rata" sortKey="rata_rata" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Tanpa Seragam" sortKey="rata_rata_tanpa_seragam" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Nilai 5" sortKey="persen_nilai_5" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Status Data" sortKey="status_data" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Predikat" sortKey="predikat" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">Mata Kuliah</th>
              </tr>
            </thead>
            <tbody>
              {pagedDosen.map((d) => {
                const isOpen = expanded === d.dosen;
                return (
                  <React.Fragment key={d.dosen}>
                    <tr className={isOpen ? 't5-row-active' : ''}>
                      <td>
                        <RankBadge rank={sortBy === 'skor' ? d.peringkat_skor || d.peringkat_aktif : d.peringkat_aktif} />
                      </td>
                      <td>
                        <div className="t5-person-cell">
                          <span className="t5-avatar" aria-hidden="true">
                            {(d.dosen || '?').trim().charAt(0).toUpperCase()}
                          </span>
                          <div>
                            <b>{d.dosen}</b>
                            <small>Terendah: {d.aspek_terendah || '—'}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="t5-code-pill">{d.jumlah_mk} MK</span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {d.total_pertemuan != null ? (
                          <>
                            <b>{fNum(d.rata_pertemuan_kelas_terisi, 1)} /kls</b>
                            <small>
                              {d.jumlah_kelas_terisi}/{d.jumlah_kelas_perkuliahan} kls · Tot {d.total_pertemuan}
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
              {!pagedDosen.length && (
                <tr>
                  <td colSpan={12} className="empty">
                    Tidak ada dosen yang cocok dengan filter pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <EdomPagination page={curDosenPage} pages={dosenPages} onChange={setPage} />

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
  const [colSort, setColSort] = React.useState({ by: '', dir: '' });
  const [page, setPage] = React.useState(1);

  const mkRows = edom.mata_kuliah || [];
  const kelasRows = edom.kelas || [];
  const source = mode === 'mk' ? mkRows : kelasRows;

  const filteredBase = [...source]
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
  const filtered = sortEdomRows(filteredBase, colSort.by, colSort.dir, [
    'jumlah_dosen',
    'n_isian',
    'n_mahasiswa',
    'rata_rata',
    'rata_rata_tanpa_seragam',
    'persen_nilai_5',
    'persen_nilai_1_3',
  ]);
  const mkPages = Math.max(1, Math.ceil(filtered.length / 10));
  const curMkPage = Math.min(page, mkPages);
  const pagedMk = filtered.slice((curMkPage - 1) * 10, curMkPage * 10);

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
            onClick={() => {
              setMode('mk');
              setPage(1);
            }}
          >
            Per Mata Kuliah ({mkRows.length})
          </button>
          <button
            type="button"
            className={'btn small ' + (mode === 'kelas' ? 'primary' : 'soft')}
            onClick={() => {
              setMode('kelas');
              setPage(1);
            }}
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
      <div className="t5-filter-row">
        <EdomSearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder={mode === 'mk' ? 'Cari mata kuliah...' : 'Cari mata kuliah atau dosen...'}
          ariaLabel="Cari mata kuliah atau kelas"
        />
        <StyledSelect
          variant="filter"
          ariaLabel="Filter status data"
          menuTitle="Filter Status Data"
          value={statusFilter}
          options={[
            { value: 'all', label: 'Semua status' },
            { value: 'memadai', label: 'Memadai (n≥5)' },
            { value: 'indikatif', label: 'Indikatif (n<5)' },
          ]}
          onChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        />
        <StyledSelect
          variant="filter"
          ariaLabel="Urutkan mata kuliah"
          menuTitle="Urutkan"
          value={sortBy}
          options={[
            { value: 'isian', label: 'Isian terbanyak' },
            { value: 'high', label: 'Skor tertinggi' },
            { value: 'low', label: 'Skor terendah' },
            { value: 'name', label: 'Nama A–Z' },
          ]}
          onChange={(v) => {
            setSortBy(v);
            setPage(1);
          }}
        />
        {(q || statusFilter !== 'all' || sortBy !== 'isian' || colSort.by) && (
          <button
            type="button"
            className="btn soft"
            onClick={() => {
              setQ('');
              setStatusFilter('all');
              setSortBy('isian');
              setColSort({ by: '', dir: '' });
              setPage(1);
            }}
          >
            Reset
          </button>
        )}
      </div>

      <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel mata kuliah dan kelas">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <EdomSortHeader label="Mata Kuliah" sortKey="mata_kuliah" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
              </th>
              <th scope="col">
                <EdomSortHeader label={mode === 'mk' ? 'Jml Dosen' : 'Dosen Pengampu'} sortKey={mode === 'mk' ? 'jumlah_dosen' : 'dosen'} sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
              </th>
              <th scope="col">
                <EdomSortHeader label="Isian" sortKey="n_isian" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
              </th>
              <th scope="col">
                <EdomSortHeader label="Mhs" sortKey="n_mahasiswa" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
              </th>
              <th scope="col">
                <EdomSortHeader label="Rata-rata" sortKey="rata_rata" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
              </th>
              <th scope="col">
                <EdomSortHeader label="Tanpa Seragam" sortKey="rata_rata_tanpa_seragam" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
              </th>
              <th scope="col">
                <EdomSortHeader label="Nilai 5" sortKey="persen_nilai_5" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
              </th>
              <th scope="col">
                <EdomSortHeader label="Nilai 1–3" sortKey="persen_nilai_1_3" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
              </th>
              <th scope="col">
                <EdomSortHeader label="Status Data" sortKey="status_data" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
              </th>
              <th scope="col">
                <EdomSortHeader label="Predikat" sortKey="predikat" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
              </th>
            </tr>
          </thead>
          <tbody>
            {pagedMk.map((r, i) => (
              <tr key={(mode === 'mk' ? r.mata_kuliah : r.kelas) + '_' + i}>
                <td style={{ minWidth: 210 }}>
                  <b>{r.mata_kuliah}</b>
                  <small>Terendah: {r.aspek_terendah || '—'}</small>
                </td>
                <td style={{ minWidth: mode === 'mk' ? 90 : 210 }}>
                  {mode === 'mk' ? <span className="t5-code-pill">{r.jumlah_dosen} dosen</span> : r.dosen}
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
            {!pagedMk.length && (
              <tr>
                <td colSpan={10} className="empty">
                  Tidak ada data yang cocok dengan filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <EdomPagination page={curMkPage} pages={mkPages} onChange={setPage} />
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
  const sum = edom.summary || {};
  const dimensi = edom.dimensi || [];
  const aspek = [...(edom.aspek || [])].sort((a, b) => {
    const na = Number((String(a.pertanyaan || '').match(/\d+/) || [999])[0]);
    const nb = Number((String(b.pertanyaan || '').match(/\d+/) || [999])[0]);
    return na - nb;
  });
  const dosenTop = (edom.dosen || []).slice(0, 10);
  const topik = edom.topik || [];
  const tema = edom.tema_keluhan || [];
  const perk = edom.perkuliahan || {};
  const perkSum = perk.summary || {};
  const printDate = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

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
      <div className="t5-screen-only">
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
      </div>

      <article className="t5-print-report" aria-hidden="true">
        <header className="t5-pr-kop">
          <p className="t5-pr-kop-inst">Kementerian Pendidikan Tinggi, Sains, dan Teknologi</p>
          <p className="t5-pr-kop-inst">Universitas Halu Oleo · Fakultas Teknik</p>
          <p className="t5-pr-kop-sub">Jurusan Teknik Informatika — Kendari</p>
        </header>

        <div className="t5-pr-title">
          <h1>Laporan Evaluasi Dosen oleh Mahasiswa (EDOM) dan Realisasi Perkuliahan</h1>
          <p>
            Periode: <b>{edom.semester_label || edom.semester || '2025.2'}</b> · Tanggal Cetak: {printDate}
          </p>
        </div>

        <section className="t5-pr-sec">
          <h2>I. Ringkasan Eksekutif</h2>
          {execSummary.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
          <p className="t5-pr-table-cap">Tabel 1. Ringkasan Indikator Utama Evaluasi Pembelajaran</p>
          <table className="t5-pr-table">
            <thead>
              <tr>
                <th>Indikator</th>
                <th>Capaian</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Total Jawaban Kuesioner EDOM</td>
                <td><b>{sum.n_responden ?? 0}</b></td>
                <td>{sum.jumlah_aspek || 15} butir instrumen pertanyaan (Q1–Q15)</td>
              </tr>
              <tr>
                <td>Rata-rata Skor Keseluruhan</td>
                <td><b>{fNum(sum.rata_keseluruhan, 2)} / 5,00</b></td>
                <td>Predikat {sum.predikat_keseluruhan || '—'} ({fPct(sum.rata_persen_4_5)} nilai 4–5)</td>
              </tr>
              <tr>
                <td>Cakupan Dosen &amp; Mata Kuliah</td>
                <td><b>{sum.jumlah_dosen ?? 0} Dosen / {sum.jumlah_mata_kuliah ?? 0} MK</b></td>
                <td>{sum.jumlah_dosen_memadai || 0} dosen memadai (n≥5) pada {sum.jumlah_kelas || 0} kelas</td>
              </tr>
              <tr>
                <td>Komentar Terbuka &amp; Tema Masukan</td>
                <td><b>{sum.jumlah_komentar ?? 0} Komentar</b></td>
                <td>{sum.jumlah_topik || 0} klaster topik utama; {sum.jumlah_tema_keluhan || 0} tema saran/keluhan</td>
              </tr>
              {perk.available && (
                <tr>
                  <td>Realisasi Perkuliahan &amp; Ujian</td>
                  <td><b>{perkSum.total_pertemuan || 0} Pertemuan</b></td>
                  <td>
                    {perkSum.total_offline || 0} Offline ({fPct(perkSum.persen_offline)}), {perkSum.total_online || 0} Online ({fPct(perkSum.persen_online)}) · UTS {fPct(perkSum.persen_uts)} · UAS {fPct(perkSum.persen_uas)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <section className="t5-pr-sec">
          <h2>II. Evaluasi Kuantitatif Dimensi dan Aspek (Q1–Q15)</h2>
          <p className="t5-pr-table-cap">Tabel 2. Capaian Rata-rata per Dimensi Pembelajaran</p>
          <table className="t5-pr-table">
            <thead>
              <tr>
                <th>Dimensi Pembelajaran</th>
                <th>Butir</th>
                <th>Visualisasi</th>
                <th>Rata-rata</th>
                <th>95% CI</th>
                <th>Predikat</th>
              </tr>
            </thead>
            <tbody>
              {dimensi.map((dm) => (
                <tr key={dm.dimensi}>
                  <td>{dm.dimensi}</td>
                  <td>{dm.butir}</td>
                  <td>
                    <span className="t5-pr-bar">
                      <i style={{ width: `${Math.min(100, ((dm.rata_rata || 0) / 5) * 100)}%` }} />
                    </span>
                  </td>
                  <td><b>{fNum(dm.rata_rata, 2)}</b></td>
                  <td>{fNum(dm.ci_bawah, 2)}–{fNum(dm.ci_atas, 2)}</td>
                  <td>{dm.predikat}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="t5-pr-table-cap">Tabel 3. Rincian Skor per Butir Pertanyaan (Q1–Q15)</p>
          <table className="t5-pr-table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Aspek Evaluasi</th>
                <th>Skor</th>
                <th>SD</th>
                <th>Nilai 4–5</th>
                <th>Nilai 1–3</th>
                <th>Predikat</th>
              </tr>
            </thead>
            <tbody>
              {aspek.map((a) => (
                <tr key={a.pertanyaan}>
                  <td><b>{a.pertanyaan}</b></td>
                  <td>{a.teks_pertanyaan}</td>
                  <td><b>{fNum(a.rata_rata, 2)}</b></td>
                  <td>{fNum(a.sd, 2)}</td>
                  <td>{fPct(a.persen_nilai_4_5)}</td>
                  <td>{fPct(a.persen_nilai_1_3)}</td>
                  <td>{a.predikat}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="t5-pr-sec">
          <h2>III. Rekapitulasi Kinerja dan Keaktifan Dosen (Top 10)</h2>
          <p className="t5-pr-table-cap">Tabel 4. Daftar 10 Dosen Paling Aktif Berdasarkan Cakupan Mata Kuliah dan Isian</p>
          <table className="t5-pr-table">
            <thead>
              <tr>
                <th>No</th>
                <th>Nama Dosen</th>
                <th>MK</th>
                <th>Pertemuan/Kls</th>
                <th>Isian</th>
                <th>Skor EDOM</th>
                <th>Status</th>
                <th>Predikat</th>
              </tr>
            </thead>
            <tbody>
              {dosenTop.map((d, idx) => (
                <tr key={d.dosen}>
                  <td>{idx + 1}</td>
                  <td>{d.dosen}</td>
                  <td>{d.jumlah_mk}</td>
                  <td>{d.rata_pertemuan_kelas_terisi != null ? fNum(d.rata_pertemuan_kelas_terisi, 1) : '—'}</td>
                  <td>{d.n_isian}</td>
                  <td><b>{fNum(d.rata_rata, 2)}</b></td>
                  <td>{d.status_data}</td>
                  <td>{d.predikat}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {perk.available && (
          <section className="t5-pr-sec">
            <h2>IV. Realisasi Perkuliahan dan Metode Ujian</h2>
            <p className="t5-pr-table-cap">Tabel 5. Distribusi Metode Evaluasi Ujian per Kelas ({perkSum.total_kelas || 0} Kelas)</p>
            <table className="t5-pr-table">
              <thead>
                <tr>
                  <th>Metode Ujian</th>
                  <th>Jumlah Kelas</th>
                  <th>Persentase</th>
                  <th>Visualisasi</th>
                </tr>
              </thead>
              <tbody>
                {(perk.metode || []).map((m) => (
                  <tr key={m.metode}>
                    <td>{m.metode}</td>
                    <td>{m.jumlah}</td>
                    <td>{fPct(m.persen)}</td>
                    <td>
                      <span className="t5-pr-bar">
                        <i style={{ width: `${Math.min(100, m.persen || 0)}%` }} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className="t5-pr-sec">
          <h2>{perk.available ? 'V' : 'IV'}. Analisis Tema Komentar, Saran, dan Keluhan Mahasiswa</h2>
          <p className="t5-pr-table-cap">Tabel {perk.available ? 6 : 5}. Profil Klaster Topik Komentar Terbuka</p>
          <table className="t5-pr-table">
            <thead>
              <tr>
                <th>Klaster</th>
                <th>Tema Utama</th>
                <th>Jumlah</th>
                <th>Persentase</th>
                <th>Rata Skor</th>
              </tr>
            </thead>
            <tbody>
              {topik.map((t) => (
                <tr key={t.cluster}>
                  <td>Klaster {t.cluster}</td>
                  <td>{t.nama_topik}</td>
                  <td>{t.jumlah_komentar}</td>
                  <td>{fPct(t.persen)}</td>
                  <td>{fNum(t.rata_skor_isian, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="t5-pr-table-cap">Tabel {perk.available ? 7 : 6}. Rekapitulasi Tema Saran dan Keluhan Mahasiswa</p>
          <table className="t5-pr-table">
            <thead>
              <tr>
                <th>Tema Masukan</th>
                <th>Total</th>
                <th>Keluhan</th>
                <th>Saran</th>
                <th>Rata Skor Isian</th>
              </tr>
            </thead>
            <tbody>
              {tema.map((t) => (
                <tr key={t.tema}>
                  <td>{t.tema}</td>
                  <td>{t.jumlah_komentar}</td>
                  <td>{t.komentar_keluhan}</td>
                  <td>{t.komentar_saran}</td>
                  <td>{fNum(t.rata_skor_isian, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="t5-pr-sec">
          <h2>{perk.available ? 'VI' : 'V'}. Rekomendasi Tindak Lanjut</h2>
          <ol>
            {recs.map((r, i) => (
              <li key={i}>
                <b>{r.bidang} ({r.prioritas}):</b> {r.aksi}
              </li>
            ))}
          </ol>
        </section>

        <div className="t5-pr-sign">
          <div className="t5-pr-sign-box">
            <div>Kendari, {printDate}</div>
            <div>Ketua Jurusan Teknik Informatika,</div>
            <div style={{ height: 54 }} />
            <div><b>______________________________</b></div>
            <div>NIP. _________________________</div>
          </div>
        </div>
      </article>
    </>
  );
}
