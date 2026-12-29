import React from 'react';
import {
  EdomGroups,
  EdomPagination,
  EdomSearchInput,
  EdomSortHeader,
  SeedStabilityChart,
  SensitivityChart,
  StyledSelect,
  T5Card,
  T5Icon,
  T5Stat,
  exportUrl,
  fNum,
  sortEdomRows,
} from './EdomUI.jsx';

export function SemesterUploadPanel({ currentSemester, onSuccess, onClose, csrf }) {
  const defaultYear = String(currentSemester || '2025.2').split('.')[0] || '2025';
  const defaultPeriode = String(currentSemester || '2025.2').split('.')[1] === '1' ? '1' : '2';
  const [tahun, setTahun] = React.useState(defaultYear);
  const [periode, setPeriode] = React.useState(defaultPeriode);
  const [files, setFiles] = React.useState([]);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [okMsg, setOkMsg] = React.useState('');

  const validYear = /^\d{4}$/.test(tahun.trim());
  const previewCode = validYear ? `${tahun.trim()}.${periode}` : '—';
  const previewLabel = validYear
    ? `${previewCode} — Semester ${periode === '1' ? 'Ganjil' : 'Genap'} ${tahun.trim()}`
    : 'Masukkan tahun 4 digit (contoh: 2025)';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validYear) {
      setErr('Tahun harus 4 digit angka (contoh: 2025).');
      return;
    }
    if (!files.length) {
      setErr('Pilih minimal satu file CSV atau Excel EDOM.');
      return;
    }
    setBusy(true);
    setErr('');
    setOkMsg('');
    try {
      const fd = new FormData();
      fd.append('tahun', tahun.trim());
      fd.append('periode', periode);
      for (const f of files) {
        fd.append('files', f);
      }
      const res = await fetch('/api/edom/upload', {
        method: 'POST',
        headers: {'X-CSRF-Token':csrf||''},
        body: fd,
        credentials: 'same-origin',
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(j?.detail || 'Upload gagal (' + res.status + ').');
      }
      setOkMsg(
        `Berhasil menyimpan ${j.saved?.length || 0} file ke ${j.semester_label}${
          j.skipped?.length ? ` (dilewati: ${j.skipped.join(', ')})` : ''
        }.`
      );
      setFiles([]);
      if (onSuccess && j.edom) {
        onSuccess(j.edom);
      }
    } catch (ex) {
      setErr(ex.message || 'Gagal mengunggah file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <T5Card
      cls="t5-upload-panel"
      title="Upload Data EDOM per Semester"
      sub="Aturan kode jurusan: YYYY.1 = Semester Ganjil, YYYY.2 = Semester Genap (contoh: 2025.1 atau 2025.2)"
      action={
        onClose && (
          <button type="button" className="btn soft small" onClick={onClose}>
            Tutup
          </button>
        )
      }
    >
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
        <div className="t5-upload-grid">
          <div className="t5-upload-field">
            <label htmlFor="t5-up-tahun">Tahun Akademik (4 digit)</label>
            <input
              id="t5-up-tahun"
              name="tahun"
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={tahun}
              onChange={(e) => setTahun(e.target.value.replace(/\D/g, ''))}
              placeholder="2025"
              required
            />
          </div>
          <div className="t5-upload-field">
            <label htmlFor="t5-up-periode">Periode Semester</label>
            <select
              id="t5-up-periode"
              name="periode"
              value={periode}
              onChange={(e) => setPeriode(e.target.value)}
            >
              <option value="1">1 — Semester Ganjil (.1)</option>
              <option value="2">2 — Semester Genap (.2)</option>
            </select>
          </div>
          <div className="t5-upload-field">
            <span style={{ fontWeight: 600, fontSize: 13 }}>Kode Semester Tujuan</span>
            <div className="t5-upload-preview">
              <b>{previewCode}</b>
              <span>{previewLabel}</span>
            </div>
          </div>
        </div>

        <div className="t5-dropzone">
          <label htmlFor="t5-up-files" style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--deep)' }}>
            Pilih file CSV / Excel EDOM (bisa pilih banyak file sekaligus)
          </label>
          <input
            id="t5-up-files"
            name="files"
            type="file"
            multiple
            accept=".csv,.xlsx"
            onChange={(e) => setFiles(Array.from(e.target.files || []))}
          />
          <small className="muted">
            Nama file yang dikenali: <code>hasil_per_aspek.csv</code>, <code>hasil_per_dimensi.csv</code>,{' '}
            <code>hasil_per_dosen.csv</code>, <code>hasil_per_dosen_aspek.csv</code>, <code>hasil_per_kelas.csv</code>, <code>hasil_per_mata_kuliah.csv</code>,{' '}
            <code>pemetaan_nama.csv</code>, <code>topik_profil.csv</code>, <code>topik_komentar_representatif.csv</code>,{' '}
            <code>saran_keluhan_tema.csv</code>, <code>evaluasi_model.csv</code>, <code>topik_sensitivitas_k.csv</code>,{' '}
            <code>topik_stabilitas_seed.csv</code>, serta file <code>.xlsx</code> EDOM/Perkuliahan.
          </small>
          {files.length > 0 && (
            <div className="t5-tags">
              {files.map((f, i) => (
                <span className="t5-tag" key={i}>
                  {f.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {err && (
          <div className="error" role="alert">
            {err}
          </div>
        )}
        {okMsg && (
          <div className="flash" role="status">
            {okMsg}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="submit" className="btn primary" disabled={busy || !validYear}>
            <T5Icon name="database" /> {busy ? 'Mengunggah & Memproses…' : `Simpan ke Semester ${previewCode}`}
          </button>
        </div>
      </form>
    </T5Card>
  );
}

export function EdomModelAuditView({ edom, csrf, onEdomUpdate }) {
  const modelInfo = edom?.model_info || edom?.model || {};
  const sem = edom?.semester || '2025.2';
  return (
    <>
      <T5Card
        title="Ringkasan Model Pengelompokan Komentar EDOM"
        sub="Sumber: evaluasi internal klasterisasi masukan mahasiswa"
        action={
          <a className="btn soft small" href={exportUrl('evaluasi_model', sem)} download>
            <T5Icon name="download" /> CSV
          </a>
        }
      >
        <div className="t5-model-kv">
          <div className="t5-kv">
            <small>Model Embedding</small>
            <b>{modelInfo.model_embedding || '—'}</b>
          </div>
          <div className="t5-kv">
            <small>Algoritma</small>
            <b>
              {modelInfo.algoritma || '—'} (K = {modelInfo.k ?? '—'}, seed = {modelInfo.seed ?? '—'})
            </b>
          </div>
          <div className="t5-kv">
            <small>Jumlah Komentar</small>
            <b>{modelInfo.jumlah_komentar ?? '—'}</b>
          </div>
          <div className="t5-kv">
            <small>Silhouette (Cosine)</small>
            <b>{fNum(modelInfo.silhouette_cosine, 4)}</b>
          </div>
          <div className="t5-kv">
            <small>Rata-rata ARI Antar Seed</small>
            <b>{fNum(modelInfo.ari_rata_rata_antar_seed, 4)}</b>
          </div>
          <div className="t5-kv">
            <small>Status Stabilitas</small>
            <b>{(modelInfo.ari_rata_rata_antar_seed || 0) >= 0.85 ? 'Sangat Stabil' : 'Cukup Stabil'}</b>
          </div>
        </div>
      </T5Card>

      <div className="t5-grid-2">
        <T5Card
          title="Sensitivitas Jumlah Klaster (K = 2–8)"
          sub="Perbandingan skor Silhouette cosine; K=4 dipilih sebagai konfigurasi final"
        >
          <SensitivityChart rows={edom.sensitivitas_k || []} />
        </T5Card>

        <T5Card
          title="Stabilitas Klaster Antar Seed (ARI)"
          sub="Uji konsistensi terhadap konfigurasi final pada 5 random seed berbeda"
        >
          <SeedStabilityChart rows={edom.stabilitas_seed || []} />
        </T5Card>
      </div>

      <T5Card
        title="Daftar Berkas Data EDOM"
        sub="Berkas CSV dan Excel yang terbaca oleh sistem evaluasi perkuliahan"
      >
        <div className="t5-file-grid">
          {(edom.files || []).map((f) => (
            <div className="t5-file-item" key={f.key}>
              <div>
                <b>{f.filename}</b>
                <small>{f.exists ? 'Tersedia & terbaca' : 'Belum ditemukan'}</small>
              </div>
              {f.exists ? (
                <a className="btn soft small" href={exportUrl(f.key, sem)} download>
                  <T5Icon name="download" /> Unduh
                </a>
              ) : (
                <span className="t5-badge high">Hilang</span>
              )}
            </div>
          ))}
          <div className="t5-file-item">
            <div>
              <b>{edom.xlsx_filename || 'ringkasan_EDOM_agregat.xlsx'}</b>
              <small>{edom.xlsx_available ? 'File Excel tersedia' : 'Belum ditemukan'}</small>
            </div>
            {edom.xlsx_available ? (
              <a className="btn soft small" href={exportUrl('xlsx', sem)} download>
                <T5Icon name="download" /> Unduh
              </a>
            ) : (
              <span className="t5-badge warn">Opsional</span>
            )}
          </div>
          {edom.perkuliahan?.filename && (
            <div className="t5-file-item">
              <div>
                <b>{edom.perkuliahan.filename}</b>
                <small>{edom.perkuliahan.available ? 'File Excel perkuliahan terbaca' : 'Belum ditemukan'}</small>
              </div>
              {edom.perkuliahan.available ? (
                <a className="btn soft small" href={exportUrl('perkuliahan_xlsx', sem)} download>
                  <T5Icon name="download" /> Unduh
                </a>
              ) : (
                <span className="t5-badge warn">Opsional</span>
              )}
            </div>
          )}
        </div>
      </T5Card>

      <SemesterUploadPanel csrf={csrf}
        currentSemester={sem}
        onSuccess={(newEdom) => {
          if (onEdomUpdate) onEdomUpdate(newEdom);
        }}
      />
    </>
  );
}


export function EdomKelolaView({ app, d, ui }) {
  const { Card, Form, Table, Select } = ui;
  const periods = d.edom_periods || [];
  const submissions = d.edom_submissions || [];
  const assignablePeriods = periods.filter((r) => r.is_open || !r.submitted);

  const [q, setQ] = React.useState('');
  const [periodFilter, setPeriodFilter] = React.useState('');
  const [cohortFilter, setCohortFilter] = React.useState('');
  const [lecturerFilter, setLecturerFilter] = React.useState('');
  const [colSort, setColSort] = React.useState({ by: '', dir: '' });
  const [page, setPage] = React.useState(1);

  const totalAssigned = periods.reduce((acc, p) => acc + (p.total || 0), 0);
  const totalSubmitted = periods.reduce((acc, p) => acc + (p.submitted || 0), 0);
  const totalPending = Math.max(0, totalAssigned - totalSubmitted);
  const uniqueStudents = new Set(submissions.map((s) => s.nim)).size;

  const periodOpts = [...new Map(submissions.map((s) => [s.code, s.period_label || s.code])).entries()];
  const cohortOpts = [...new Set(submissions.map((s) => s.cohort).filter(Boolean))].sort((a, b) => b - a);
  const lecturerOpts = [...new Set(submissions.map((s) => s.lecturer).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'id')
  );

  const filteredBase = submissions.filter((s) => {
    if (periodFilter && s.code !== periodFilter) return false;
    if (cohortFilter && String(s.cohort || '') !== cohortFilter) return false;
    if (lecturerFilter && s.lecturer !== lecturerFilter) return false;
    if (!q.trim()) return true;
    const needle = q.trim().toLowerCase();
    return (
      String(s.nama || '').toLowerCase().includes(needle) ||
      String(s.nim || '').toLowerCase().includes(needle) ||
      String(s.course || '').toLowerCase().includes(needle) ||
      String(s.lecturer || '').toLowerCase().includes(needle)
    );
  });
  const filtered = sortEdomRows(filteredBase, colSort.by, colSort.dir, ['cohort']);
  const totalPages = Math.max(1, Math.ceil(filtered.length / 10));
  const curPage = Math.min(page, totalPages);
  const paged = filtered.slice((curPage - 1) * 10, curPage * 10);

  return (
    <>
      <div className="stats">
        <T5Stat
          name="Kuesioner Terisi"
          v={String(totalSubmitted)}
          icon="check"
          color="green"
          sub={`${uniqueStudents} mahasiswa telah mengisi`}
        />
        <T5Stat
          name="Total Penugasan"
          v={String(totalAssigned)}
          icon="file"
          color="blue"
          sub={`${totalPending} belum diisi`}
        />
        <T5Stat
          name="Periode EDOM"
          v={String(periods.length)}
          icon="clock"
          color="blue"
          sub={`${periods.filter((p) => p.is_open).length} periode terbuka`}
        />
        <T5Stat
          name="Rekap Anonim Siap"
          v={String((d.edom_aggregates || []).length)}
          icon="bars"
          color="gold"
          sub="Minimal 5 responden per kelas"
        />
      </div>

      <T5Card
        title="Daftar Kuesioner EDOM yang Telah Diisi Mahasiswa"
        sub="Menampilkan status pengisian dari role Mahasiswa. Isi jawaban dan komentar tetap anonim dan tidak ditampilkan per individu."
      >
        <div className="t5-filter-row">
          <EdomSearchInput
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Cari nama mahasiswa, NIM, mata kuliah, atau dosen..."
            ariaLabel="Cari kuesioner terisi mahasiswa"
          />
          <StyledSelect
            variant="filter"
            ariaLabel="Filter periode"
            menuTitle="Filter Periode"
            value={periodFilter}
            options={[
              { value: '', label: 'Semua periode' },
              ...periodOpts.map(([code, lbl]) => ({ value: code, label: lbl })),
            ]}
            onChange={(v) => {
              setPeriodFilter(v);
              setPage(1);
            }}
          />
          <StyledSelect
            variant="filter"
            ariaLabel="Filter angkatan"
            menuTitle="Filter Angkatan"
            value={cohortFilter}
            options={[
              { value: '', label: 'Semua angkatan' },
              ...cohortOpts.map((c) => ({ value: String(c), label: 'Angkatan ' + c })),
            ]}
            onChange={(v) => {
              setCohortFilter(v);
              setPage(1);
            }}
          />
          <StyledSelect
            variant="filter"
            ariaLabel="Filter dosen"
            menuTitle="Filter Dosen"
            value={lecturerFilter}
            options={[
              { value: '', label: 'Semua dosen' },
              ...lecturerOpts.map((l) => ({ value: l, label: l })),
            ]}
            onChange={(v) => {
              setLecturerFilter(v);
              setPage(1);
            }}
          />
          {(q || periodFilter || cohortFilter || lecturerFilter || colSort.by) && (
            <button
              type="button"
              className="btn soft"
              onClick={() => {
                setQ('');
                setPeriodFilter('');
                setCohortFilter('');
                setLecturerFilter('');
                setColSort({ by: '', dir: '' });
                setPage(1);
              }}
            >
              Reset
            </button>
          )}
        </div>

        <div className="table-scroll v71-table" tabIndex={0} role="region" aria-label="Tabel kuesioner terisi mahasiswa">
          <table>
            <thead>
              <tr>
                <th scope="col">
                  <EdomSortHeader label="Mahasiswa" sortKey="nama" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="NIM" sortKey="nim" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Angkatan" sortKey="cohort" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Mata Kuliah" sortKey="course" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Dosen Pengampu" sortKey="lecturer" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">
                  <EdomSortHeader label="Periode" sortKey="period_label" sortBy={colSort.by} sortDir={colSort.dir} onSort={(by, dir) => setColSort({ by, dir })} />
                </th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="t5-person-cell">
                      <span className="t5-avatar" aria-hidden="true">
                        {(s.nama || '?').trim().charAt(0).toUpperCase()}
                      </span>
                      <b>{s.nama}</b>
                    </div>
                  </td>
                  <td>
                    <span className="t5-code-pill">{s.nim}</span>
                  </td>
                  <td>{s.cohort || '—'}</td>
                  <td style={{ minWidth: 180 }}>
                    <b>{s.course}</b>
                  </td>
                  <td style={{ minWidth: 190 }}>{s.lecturer}</td>
                  <td>{s.period_label || s.code}</td>
                  <td>
                    <span className="t5-badge ok">✓ Sudah diisi</span>
                  </td>
                </tr>
              ))}
              {!paged.length && (
                <tr>
                  <td colSpan={7} className="empty">
                    {submissions.length
                      ? 'Tidak ada kuesioner terisi yang sesuai filter.'
                      : 'Belum ada mahasiswa yang mengisi kuesioner EDOM.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <EdomPagination page={curPage} pages={totalPages} onChange={setPage} />
      </T5Card>

      <details className="card v6-card" style={{ padding: '14px 18px' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--deep)', fontSize: 14 }}>
          Pengaturan Periode &amp; Penugasan Mahasiswa ({periods.length} periode)
        </summary>
        <div style={{ display: 'grid', gap: 16, marginTop: 14 }}>
          <Card title="Periode EDOM">
            <Table
              head={['Periode', 'Kategori', 'Status', 'Terisi', 'Tindakan']}
              rows={periods.map((r) => [
                r.label,
                r.demo ? 'Periode Uji' : 'Reguler',
                <span className={'pill ' + (r.is_open ? 'success' : 'pending')}>{r.is_open ? 'Terbuka' : 'Ditutup'}</span>,
                r.submitted + ' / ' + r.total,
                <Form
                  key={r.code}
                  app={app}
                  d={d}
                  action="/edom/toggle"
                  confirm={
                    r.is_open
                      ? 'Tutup periode EDOM ini? Periode yang sudah memiliki pengisian tidak dapat dibuka kembali demi menjaga kerahasiaan hasil.'
                      : undefined
                  }
                >
                  <input type="hidden" name="code" value={r.code} />
                  <button className="btn soft">{r.is_open ? 'Tutup' : 'Buka'}</button>
                </Form>,
              ])}
            />
          </Card>
          <div className="two-col">
            <Card title="Buat periode">
              <Form app={app} d={d} action="/edom/period" cls="form-stack">
                <label>
                  Kode semester
                  <input name="code" placeholder="2026.1" required />
                </label>
                <label>
                  Nama periode
                  <input name="label" placeholder="EDOM Semester Ganjil 2026/2027" required />
                </label>
                <button className="btn primary">Buat periode</button>
              </Form>
            </Card>
            <Card
              title="Tambah penugasan per angkatan (Massal)"
              sub={
                assignablePeriods.length
                  ? 'Tugaskan ke seluruh mahasiswa aktif pada satu angkatan sekaligus.'
                  : 'Buat periode baru terlebih dahulu sebelum menambah penugasan.'
              }
            >
              <Form app={app} d={d} action="/edom/assign-cohort" cls="form-stack">
                <label>
                  Periode
                  <Select
                    name="code"
                    options={assignablePeriods.map((r) => [r.code, r.label + (r.is_open ? ' (Terbuka)' : '')])}
                  />
                </label>
                <label>
                  Angkatan
                  <Select name="cohort" options={d.edom_cohorts || [2024, 2025, 2023, 2022]} />
                </label>
                <label>
                  Mata kuliah
                  <input name="course" placeholder="Contoh: Data Science" required />
                </label>
                <label>
                  Dosen
                  <Select name="lecturer" options={d.edom_lecturers || []} />
                </label>
                <button className="btn primary" disabled={!assignablePeriods.length}>
                  Tugaskan Angkatan
                </button>
              </Form>
            </Card>
          </div>
          <Card
            title="Tambah penugasan satuan (Per NIM)"
            sub={assignablePeriods.length ? undefined : 'Buat periode baru terlebih dahulu sebelum menambah penugasan.'}
          >
            <Form app={app} d={d} action="/edom/assign" cls="filterbar">
              <Select
                name="code"
                options={assignablePeriods.map((r) => [r.code, r.label + (r.is_open ? ' (Terbuka)' : '')])}
              />
              <input name="nim" placeholder="NIM (mis. E1E124001)" required />
              <input name="course" placeholder="Nama mata kuliah" required />
              <Select name="lecturer" options={d.edom_lecturers || []} />
              <button className="btn primary" disabled={!assignablePeriods.length}>
                Tambah
              </button>
            </Form>
          </Card>
        </div>
      </details>

      <EdomGroups d={d} ui={ui} />
    </>
  );
}

