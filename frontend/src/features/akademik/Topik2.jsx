import React, { useState } from 'react';
import { Card, Form, Icon, Paging, Select, Stat, Table } from '../../components/CommonUI.jsx';
import { url } from '../../lib/formatters.js';
import './topik2.css';

const sem = [1, 2, 3, 4];
const number = (value) => (value == null ? '—' : Number(value).toFixed(2).replace('.', ','));
const month = (date) =>
  date && /^\d{4}-\d\d/.test(date)
    ? new Date(date.slice(0, 7) + '-01T12:00').toLocaleString('id-ID', { month: 'long', year: 'numeric' })
    : date;
const duration = (n) =>
  n ? Math.floor(n / 12) + ' tahun' + (n % 12 ? ' ' + (n % 12) + ' bulan' : '') : 'Belum diprediksi';
const pa = (d, name) => d.pa_names?.[name] || name || 'Belum ditetapkan';
const explanation =
  'Model sementara V9 menggunakan IPK semester 4 dan total SKS. Tinjau hasil bersama dosen PA sebelum memberi peringatan.';
const status = (n) => (
  <span className={'pill ' + (!n ? 'pending' : n > 48 ? 'danger' : 'success')}>
    {!n ? 'Belum diprediksi' : n > 48 ? 'Telat Lulus' : 'Tepat Waktu'}
  </span>
);

export function Outcome({ prediction: p, source }) {
  const n = p?.lama_studi_perkiraan_bulan;
  return (
    <Card title="Hasil prediksi" sub={source === 'Arsip V9' ? 'Arsip simulasi V9' : explanation}>
      {n ? (
        <div className={'t2-result ' + (n > 48 ? 'late' : '')}>
          {status(n)}
          <strong>{duration(n)}</strong>
          <span>
            {n} bulan ·{' '}
            {n === 48
              ? 'Sesuai ambang'
              : Math.abs(n - 48) + (n > 48 ? ' bulan di atas' : ' bulan di bawah') + ' ambang 48 bulan'}
          </span>
          {p.perkiraan_bulan_lulus && <b>Perkiraan lulus pada {month(p.perkiraan_bulan_lulus)}</b>}
          {p.ekstrapolasi && <small>Jumlah SKS di luar cakupan data latih V9. Estimasi perlu ditinjau.</small>}
          {n > 48 && <p>Tinjau capaian SKS dan IPK bersama dosen PA untuk menyusun rencana studi.</p>}
        </div>
      ) : (
        <p>{p?.alasan || 'Belum ada hasil untuk mahasiswa ini.'}</p>
      )}
    </Card>
  );
}

function SemesterFields({ values, set, required }) {
  const filled = (key) => values[key] != null && values[key] !== '';
  const done = sem.filter((i) => filled('ips' + i) && filled('sks' + i)).length;
  const field = (key, label, credit = false) => (
    <label>
      {label}
      <input
        name={key}
        type="number"
        min="0"
        max={credit ? 30 : 4}
        step={credit ? 1 : 0.01}
        inputMode={credit ? 'numeric' : 'decimal'}
        aria-label={key}
        placeholder={credit ? '0–30' : '0,00–4,00'}
        required={required}
        value={values[key] ?? ''}
        onChange={(e) => set({ ...values, [key]: e.target.value })}
      />
    </label>
  );
  return (
    <>
      <div className="t2-progress">
        <b>{done} dari 4 semester</b>
        <progress value={done} max="4" />
      </div>
      <div className="t2-grid">
        {sem.map((i) => (
          <fieldset key={i}>
            <legend>Semester {i}</legend>
            {field('ips' + i, 'IPS')}
            {field('sks' + i, 'SKS', true)}
          </fieldset>
        ))}
      </div>
      <div className="t2-foot">
        {field('ipk_sem4', 'IPK kumulatif pada KHS semester 4')}
        <div>
          <small>Total SKS semester 1–4</small>
          <strong>{sem.reduce((a, i) => a + Number(values['sks' + i] || 0), 0)} SKS</strong>
        </div>
      </div>
    </>
  );
}

export function KHS({ d, app }) {
  const k = d.khs || {};
  const [values, set] = useState(k.data || {});
  if (d.s.status_mahasiswa !== 'aktif')
    return <Card title="Status studi">{d.s.status_label} · Prediksi tersedia untuk mahasiswa aktif.</Card>;
  return (
    <>
      {k.ready && <Outcome prediction={d.s.prediction} />}
      <Card
        title={k.ready ? 'Perbarui data akademik' : 'Lengkapi data akademik'}
        sub="Masukkan IPS dan jumlah SKS sesuai KHS setiap semester. IPK mengikuti KHS semester 4."
      >
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            fd.set('csrf', d.csrf);
            fd.set('version', String(k.version || 0));
            fd.set('mode', e.nativeEvent.submitter?.value || 'submit');
            app.submit('/khs/' + d.s.NIM, fd);
          }}
        >
          <SemesterFields values={values} set={set} required />
          <div className="inline-form">
            {!k.ready && (
              <button type="submit" value="draft" formNoValidate className="btn soft" disabled={app.state.busy}>
                Simpan draf
              </button>
            )}
            <button className="btn primary" value="submit" disabled={app.state.busy}>
              <Icon name="cap" /> Simpan dan prediksi
            </button>
          </div>
          {!k.ready && (
            <small>
              Hasil terkunci sampai data lengkap dikirim setelah semester 4. Draf bisa dilanjutkan nanti.
            </small>
          )}
        </form>
      </Card>
    </>
  );
}

function Toolbar({ app, d, risk }) {
  const q = d.query || {};
  return (
    <Form app={app} d={d} action={'/' + d.page} method="get" cls="t2-tools">
      <label>
        Cari mahasiswa
        <input name="q" placeholder="NIM atau nama" defaultValue={q.q} />
      </label>
      <label>
        Angkatan
        <Select name="year" options={d.years || []} value={q.year} all="Semua angkatan" autoSubmit />
      </label>
      {d.advisors && (
        <label>
          Dosen PA
          <Select name="advisor" options={d.advisors} value={q.advisor} all="Semua dosen PA" autoSubmit />
        </label>
      )}
      {risk && (
        <label>
          Urutan
          <Select
            name="sort"
            options={[
              ['desc', 'Terlambat paling lama'],
              ['asc', 'Terlambat paling singkat'],
            ]}
            value={q.sort}
            autoSubmit
          />
        </label>
      )}
      <button className="btn primary">Terapkan</button>
      <a className="btn soft" href={'/' + d.page}>
        Reset
      </a>
    </Form>
  );
}

function Results({ rows }) {
  return (
    <Table
      head={['Mahasiswa', 'Angkatan', 'Dosen PA', 'Estimasi', 'Status', 'Sumber', 'Tindakan']}
      rows={rows.map((r) => [
        <>
          <b>{r.nama}</b>
          <small>{r.nim}</small>
        </>,
        r.tahun,
        r.pa || 'Belum ditetapkan',
        <>
          {duration(r.bulan)}
          {r.bulan > 48 && <small className="red-text">+{r.bulan - 48} bulan</small>}
        </>,
        status(r.bulan),
        r.sumber,
        <a className="btn soft small" href={'/detail/' + r.nim}>
          Lihat detail →
        </a>,
      ])}
    />
  );
}

function Summary({ app, d, risk }) {
  const t = d.t2 || {},
    q = d.query || {};
  const percent = t.predicted ? Math.round((1000 * t.safe) / t.predicted) / 10 : 0;
  const rows = (d.table_rows || []).map((s) => ({
    nama: s.Nama_Mahasiswa,
    nim: s.NIM,
    pa: pa(d, s.Dosen_PA),
    tahun: s.Angkatan,
    bulan: s.prediction.lama_studi_perkiraan_bulan,
    sumber: s.asal_hasil,
  }));
  return (
    <>
      <Card
        title={risk ? 'Estimasi di atas 48 bulan' : 'Cakupan prediksi'}
        sub="Mahasiswa aktif · Arsip V9 dan hasil KHS sementara"
        action={
          <a className="btn primary small" href={url('/t2/unduh', { ...q, risk: risk ? '1' : '0' })} download>
            <Icon name="download" />
            {risk ? 'Unduh daftar peringatan' : 'Unduh rekap'}
          </a>
        }
      >
        <Toolbar app={app} d={d} risk={risk} />
      </Card>
      {!risk && (
        <>
          <div className="stats">
            <Stat name="Mahasiswa aktif" v={t.total} icon="users" />
            <Stat name="Tepat waktu" v={t.safe} color="green" icon="check" />
            <Stat name="Terlambat" v={t.late} color="red" icon="alert" />
            <Stat name="Belum diprediksi" v={t.pending} color="gold" icon="clock" />
          </div>
          <div className="two-col">
            <Card title="Distribusi hasil prediksi" sub="Persentase dari mahasiswa yang sudah diprediksi">
              <div className="t2-distribution">
                <div
                  className="t2-ring"
                  style={{
                    background: t.predicted ? 'conic-gradient(#10866e ' + percent + '%, #d04158 0)' : '#e2e9f5',
                  }}
                >
                  <div>
                    <strong>{t.predicted}</strong>
                    <small>hasil prediksi</small>
                  </div>
                </div>
                <div className="t2-legend">
                  <b>Tepat waktu · {t.predicted ? percent.toLocaleString('id-ID') + '%' : '—'}</b>
                  <b>Terlambat · {t.predicted ? (100 - percent).toLocaleString('id-ID') + '%' : '—'}</b>
                  <small>Rata-rata masa studi</small>
                  <strong>{t.mean ? t.mean.toLocaleString('id-ID') + ' bulan' : '—'}</strong>
                </div>
              </div>
              <a
                className="btn soft"
                href={url('/risiko', { year: q.year || '', advisor: q.advisor || '', q: q.q || '' })}
              >
                Lihat {t.late} mahasiswa berisiko →
              </a>
            </Card>
            <Card title="Cakupan per angkatan" sub="Tepat waktu · Terlambat · Belum diprediksi">
              {(d.cohorts || []).map((c) => (
                <div key={c.year} className="t2-bars">
                  <b>{c.year}</b>
                  <div>
                    <i style={{ width: (100 * c.safe) / c.total + '%' }} />
                    <i style={{ width: (100 * c.late) / c.total + '%' }} />
                  </div>
                  <span>
                    {c.safe} / {c.late} / {c.pending}
                  </span>
                </div>
              ))}
              {!t.total && <p>Tidak ada mahasiswa sesuai filter.</p>}
            </Card>
          </div>
        </>
      )}
      <Card
        title={(risk ? 'Mahasiswa berisiko' : 'Rekap mahasiswa') + ' (' + (t.total || 0) + ')'}
        sub={risk ? 'Unduhan tidak mengirim pesan kepada mahasiswa. ' + explanation : explanation}
      >
        <Results rows={rows} />
        <Paging d={d} />
      </Card>
    </>
  );
}

function Calculator({ app, d }) {
  const [tab, setTab] = useState(0),
    [values, setValues] = useState({}),
    [result, setResult] = useState(null);
  const [nim, setNim] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [limit, setLimit] = useState(20);
  const list = d.prediction_candidates || [],
    selected = list.find((s) => s.NIM === nim);
  const run = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const download = e.nativeEvent.submitter?.value === 'download';
    f.set('csrf', d.csrf);
    if (download) f.set('download', '1');
    setBusy(true);
    setError('');
    try {
      const res = await fetch(url('/api/t2/hitung', { year: f.get('year') || '' }), {
        method: 'POST',
        body: f,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error((await res.json()).detail || 'Periksa kembali data.');
      if (download) {
        if (!res.headers.get('content-disposition')) throw new Error('Silakan masuk kembali.');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(await res.blob());
        a.download = 'peringatan-hasil.xlsx';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      } else {
        const data = await res.json();
        if (!data.rows && !data.prediction) throw new Error('Silakan masuk kembali.');
        setResult(data);
        setLimit(20);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const rows = result?.rows || [];
  return (
    <>
      <Card
        title="Hitung estimasi kelulusan"
        sub="Pilih data yang ingin dianalisis. Simulasi dan unggahan tidak mengubah KHS."
      >
        <div className="v6-tabs t2-tabs">
          {['Individual', 'Massal', 'Upload Dataset', 'Simulasi'].map((t, i) => (
            <button
              type="button"
              key={i}
              aria-pressed={tab === i}
              disabled={busy}
              className={'btn ' + (tab === i ? 'primary' : 'soft')}
              onClick={() => {
                setTab(i);
                setResult(null);
                setError('');
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <form
          key={tab}
          className="form-stack"
          onSubmit={run}
          onChange={() => {
            setResult(null);
            setError('');
          }}
        >
          {tab === 0 && (
            <>
              <label>
                Mahasiswa aktif
                <select name="nim" required value={nim} onChange={(e) => setNim(e.target.value)}>
                  <option value="">Pilih NIM dan nama mahasiswa</option>
                  {list.map((s) => (
                    <option key={s.NIM} value={s.NIM}>
                      {s.NIM} · {s.Nama_Mahasiswa}
                    </option>
                  ))}
                </select>
              </label>
              {selected && (
                <>
                  <Table
                    head={['Data', ...sem.map((i) => 'Semester ' + i)]}
                    rows={[
                      ['IPS', ...sem.map((i) => number(selected['IPS_Semester_' + i]))],
                      ['SKS', ...sem.map((i) => selected.sks_per_semester?.[i - 1] ?? '—')],
                    ]}
                  />
                  <b>
                    IPK semester 4 · {number(selected.ipk_sem4)}　 Total SKS · {selected.sks ?? '—'}
                  </b>
                </>
              )}
            </>
          )}
          {tab === 1 && (
            <label>
              Angkatan
              <Select name="year" all="Semua angkatan" options={d.years || []} />
            </label>
          )}
          {tab === 2 && (
            <>
              <a href="/t2/template" className="btn soft" download>
                <Icon name="download" /> Unduh templat Excel
              </a>
              <label>
                Data mahasiswa
                <input name="file" required type="file" accept=".csv,.xlsx" />
              </label>
              <small>
                Excel atau CSV UTF-8 hingga 2 MB. Isi NIM untuk membaca hasil tersimpan, atau lengkapi sembilan
                nilai untuk simulasi. Hanya mahasiswa aktif dalam cakupan akun ini.
              </small>
            </>
          )}
          {tab === 3 && (
            <>
              <input name="mode" type="hidden" value="simulasi" />
              <SemesterFields values={values} set={setValues} required />
            </>
          )}
          <div className="inline-form">
            <button value="calculate" className="btn primary" disabled={busy || (tab !== 3 && !list.length)}>
              {busy ? 'Memproses…' : 'Jalankan prediksi'}
            </button>
            {tab !== 3 && rows.some((r) => r.bulan > 48) && (
              <button value="download" className="btn soft" disabled={busy}>
                <Icon name="download" />
                Unduh daftar peringatan
              </button>
            )}
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {tab !== 3 && !list.length && (
            <div className="t2-muted">
              Belum ada mahasiswa aktif dalam cakupan akun ini. Penetapan PA dilakukan oleh Ketua Jurusan.
            </div>
          )}
          <small>{explanation} Untuk arsip V9, sistem menampilkan hasil simulasi yang sudah tersedia.</small>
        </form>
      </Card>
      {result &&
        (tab === 3 || tab === 0 ? (
          <Outcome
            source={rows[0]?.sumber}
            prediction={
              result.prediction || {
                lama_studi_perkiraan_bulan: rows[0]?.bulan,
                perkiraan_bulan_lulus: rows[0]?.tanggal,
              }
            }
          />
        ) : (
          <Card
            title={'Hasil · ' + rows.length + ' mahasiswa'}
            sub={rows.filter((r) => r.bulan > 48).length + ' mahasiswa diprediksi terlambat'}
          >
            <Results rows={rows.slice(0, limit)} />
            {limit < rows.length && (
              <button className="btn soft" onClick={() => setLimit(limit + 20)}>
                Tampilkan lagi
              </button>
            )}
          </Card>
        ))}
    </>
  );
}

export function Topik2({ app, d }) {
  if (d.u.role === 'mahasiswa') return <KHS key={d.s.NIM + '-' + d.khs?.version} d={d} app={app} />;
  return d.page === 'prediksi' ? (
    <Calculator app={app} d={d} />
  ) : (
    <Summary app={app} d={d} risk={d.page === 'risiko'} />
  );
}
