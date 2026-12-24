import React from 'react';
import {
  SeedStabilityChart,
  SensitivityChart,
  T5Card,
  T5Icon,
  exportUrl,
  fNum,
} from './EdomPrimitives.jsx';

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
            <code>hasil_per_dosen.csv</code>, <code>hasil_per_kelas.csv</code>, <code>hasil_per_mata_kuliah.csv</code>,{' '}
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

export function EdomGroups({ d, ui }) {
  const { Card, Table } = ui;
  return (
    <Card title="Hasil Pengisian Kuesioner Portal">
      <p>Hasil tersedia setelah periode ditutup dan minimal lima responden pada mata kuliah yang sama.</p>
      {!d.edom_aggregates?.length ? (
        <p>Belum ada kelompok evaluasi yang memenuhi minimal 5 responden.</p>
      ) : (
        d.edom_aggregates.map((r, i) => (
          <details key={i} className="integrated-detail">
            <summary>
              {r.course} · {r.lecturer} · {r.code} — <b>{r.mean}/5</b> ({r.predikat || '—'}) · {r.n} responden
              {r.mean_non_uniform != null ? ` · Tanpa seragam: ${r.mean_non_uniform}/5` : ''}
            </summary>
            {!!r.dimensions?.length && (
              <>
                <b>Ringkasan 5 Dimensi Pembelajaran</b>
                <Table
                  head={['Dimensi', 'Butir', 'Rata-rata', 'Predikat']}
                  rows={r.dimensions.map((dm) => [dm.dimensi, dm.butir, dm.rata_rata, dm.predikat])}
                />
              </>
            )}
            <b>Rincian 15 Butir (Q1–Q15)</b>
            <Table
              head={['No', 'Aspek', 'Rata-rata']}
              rows={d.questions.map((q, j) => ['Q' + (j + 1), q, r.aspects[j]])}
            />
            {!!Object.keys(r.themes || {}).length && (
              <>
                <b>Tema Saran Mahasiswa</b>
                <Table head={['Tema', 'Jumlah']} rows={Object.entries(r.themes)} />
              </>
            )}
            {!!r.comments?.length && (
              <>
                <b>Saran Mahasiswa (Anonim)</b>
                <ul>
                  {r.comments.map((cm, k) => (
                    <li key={k}>{cm}</li>
                  ))}
                </ul>
              </>
            )}
          </details>
        ))
      )}
    </Card>
  );
}

export function EdomIsiView({ app, d, ui }) {
  const { Card, Form } = ui;
  const list = d.edom_assignments || [];
  const done = list.filter((a) => a.submitted).length;
  const pct = list.length ? Math.round((done / list.length) * 100) : 0;
  const labels = ['Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik'];
  return (
    <>
      <Card
        title="Evaluasi Dosen oleh Mahasiswa (EDOM)"
        sub="Isi secara objektif dan mandiri. Seluruh jawaban bersifat anonim dan tidak ditautkan dengan identitas NIM Anda."
      >
        {list.length > 0 && (
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <b>
                Progres pengisian Anda: {done} dari {list.length} mata kuliah selesai
              </b>
              <span className={'pill ' + (done === list.length ? 'success' : 'pending')}>{pct}%</span>
            </div>
            <div className="progress" style={{ margin: 0 }}>
              <i style={{ width: pct + '%' }} />
            </div>
          </div>
        )}
      </Card>
      <div className="integrated-grid">
        {list.map((a) => (
          <Card key={a.id} title={a.course} sub={a.label + ' · ' + a.lecturer}>
            {a.submitted ? (
              <p>
                <span className="pill success">Telah diisi</span>
              </p>
            ) : !a.is_open ? (
              <p>
                <span className="pill pending">Periode ditutup</span>
              </p>
            ) : (
              <details open={list.length <= 2}>
                <summary className="btn primary">Isi evaluasi</summary>
                <Form app={app} d={d} action="/edom/submit" cls="form-stack">
                  <input type="hidden" name="assignment" value={a.id} />
                  {d.questions.map((q, i) => (
                    <div key={i} className="v71-edom-q">
                      <b>
                        {i + 1}. {q}
                      </b>
                      <div className="v71-scale-row">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <label key={n} className="v71-scale-opt" title={labels[n - 1]}>
                            <input type="radio" name={'q' + i} value={n} required />
                            <span>
                              <b>{n}</b>
                              <small>{labels[n - 1]}</small>
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                  <label>
                    Saran (opsional; jangan tulis identitas pribadi)
                    <textarea name="comment" maxLength={1500} placeholder="Tuliskan masukan yang membangun untuk perkuliahan..." />
                  </label>
                  <button className="btn primary">Kirim evaluasi</button>
                </Form>
              </details>
            )}
          </Card>
        ))}
      </div>
      {!list.length && <Card title="Belum ada evaluasi yang ditugaskan" />}
    </>
  );
}

export function EdomSayaView({ app, d, ui }) {
  const { Card, Form, Table, Select, Stat } = ui;
  const own = d.edom_own || [];
  const perkOwn = d.edom_perkuliahan_own || [];
  const mkRows = own.flatMap((r) => r.daftar_mk || []);
  const kelasPerk = perkOwn.flatMap((r) => r.daftar_kelas || []);
  return (
    <>
      <Card
        title="Hasil EDOM saya"
        sub="Hanya menampilkan hasil milik dosen yang sedang login; kelompok dengan kurang dari 5 responden disembunyikan demi privasi."
      >
        <Form app={app} d={d} action="/edom-saya" method="get">
          <Select
            name="semester"
            options={(d.edom_semesters || []).map((x) => [x.code, x.label])}
            value={d.query?.semester || '2025.2'}
            autoSubmit
          />
          <button className="btn primary">Tampilkan</button>
        </Form>
        {own.length ? (
          <>
            <div className="stats" style={{ marginTop: 14 }}>
              {own.map((r, i) => (
                <React.Fragment key={i}>
                  <Stat name="Responden" v={`${r.n_mahasiswa} mhs (${r.n_isian} isian)`} icon="users" />
                  <Stat name="Mata Kuliah" v={`${r.jumlah_mk} MK`} icon="book" />
                  <Stat name="Rata-rata Skor" v={`${fNum(r.rata_rata, 2)} / 5`} icon="chart" color="green" />
                  <Stat name="Tanpa Isian Seragam" v={r.rata_rata_tanpa_seragam != null ? fNum(r.rata_rata_tanpa_seragam, 2) : '—'} icon="check" />
                  <Stat name="Predikat" v={r.predikat} icon="cap" />
                </React.Fragment>
              ))}
            </div>
            {mkRows.length > 0 && (
              <>
                <h4 style={{ marginTop: 16, marginBottom: 8 }}>Rincian Evaluasi per Mata Kuliah yang Diampu</h4>
                <Table
                  head={['Mata Kuliah', 'Isian', 'Mahasiswa', 'Rata-rata', 'Tanpa Seragam', 'Nilai 1–3', 'Aspek Terendah', 'Status Data', 'Predikat']}
                  rows={mkRows.map((mk) => [
                    <b>{mk.mata_kuliah}</b>,
                    mk.n_isian,
                    mk.n_mahasiswa,
                    <b>{fNum(mk.rata_rata, 2)}</b>,
                    mk.rata_rata_tanpa_seragam != null ? fNum(mk.rata_rata_tanpa_seragam, 2) : '—',
                    `${fNum(mk.persen_nilai_1_3 ?? 0, 1)}%`,
                    mk.aspek_terendah || '—',
                    mk.status_data,
                    <span className="pill success">{mk.predikat}</span>,
                  ])}
                />
              </>
            )}
          </>
        ) : (
          <p className="muted" style={{ marginTop: 10 }}>
            Belum ada hasil historis yang memenuhi ambang minimal 5 responden pada semester ini.
          </p>
        )}
      </Card>
      {perkOwn.length > 0 && (
        <Card
          title="Progres Pertemuan & Ujian Kelas yang Diampu"
          sub={`Periode ${d.edom_perkuliahan_semester || d.query?.semester || '2026.1'} — Rekapitulasi tatap muka offline/online serta status UTS/UAS untuk kelas Anda.`}
        >
          <div className="stats">
            {perkOwn.map((r, i) => (
              <React.Fragment key={i}>
                <Stat name="Total Pertemuan" v={r.total_pertemuan} icon="clock" />
                <Stat name="Offline / Online" v={`${r.total_offline} / ${r.total_online}`} icon="users" color="green" />
                <Stat name="Sudah UTS" v={`${r.kelas_sudah_uts} / ${r.jumlah_kelas} kelas`} icon="check" />
                <Stat name="Sudah UAS" v={`${r.kelas_sudah_uas} / ${r.jumlah_kelas} kelas`} icon="file" />
              </React.Fragment>
            ))}
          </div>
          {kelasPerk.length > 0 && (
            <Table
              head={['Mata Kuliah', 'Kelas', 'Offline', 'Online', 'Total Pertemuan', 'UTS', 'UAS', 'Metode Ujian']}
              rows={kelasPerk.map((k) => [
                <b>{k.nama_mk}</b>,
                k.kelas,
                k.offline,
                k.online,
                <b>{k.total_pertemuan}</b>,
                k.sudah_uts ? <span className="pill success">Sudah</span> : <span className="pill pending">Belum</span>,
                k.sudah_uas ? <span className="pill success">Sudah</span> : <span className="pill pending">Belum</span>,
                k.metode_ujian || 'Belum Diisi',
              ])}
            />
          )}
        </Card>
      )}
      <EdomGroups d={d} ui={ui} />
    </>
  );
}

export function EdomKelolaView({ app, d, ui }) {
  const { Card, Form, Table, Select } = ui;
  const periods = d.edom_periods || [];
  const assignablePeriods = periods.filter((r) => r.is_open || !r.submitted);
  return (
    <>
      <div className="v6-tabs v8-subtabs">
        <a className="btn primary" href="/edom-kelola">
          Kelola Pengisian Kuesioner
        </a>
        <a className="btn soft" href="/edom">
          Rekap Mutu EDOM
        </a>
      </div>
      <div className="v71-guide-strip">
        <span>
          <b>Alur Pengisian EDOM:</b> 1. Buat periode → 2. Tambah penugasan mahasiswa (satuan atau per angkatan, bisa sebelum maupun saat periode terbuka) → 3. Klik <b>Buka</b> agar mahasiswa mengisi → 4. Klik <b>Tutup</b> jika pengisian sudah selesai untuk mempublikasikan hasil (minimal 5 responden).
        </span>
      </div>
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
      <EdomGroups d={d} ui={ui} />
    </>
  );
}

export function EdomPortalPages({ app, d, ui }) {
  const p = d.page;
  if (p === 'edom-isi') return <EdomIsiView app={app} d={d} ui={ui} />;
  if (p === 'edom-saya') return <EdomSayaView app={app} d={d} ui={ui} />;
  if (p === 'edom-kelola') return <EdomKelolaView app={app} d={d} ui={ui} />;
  return null;
}
