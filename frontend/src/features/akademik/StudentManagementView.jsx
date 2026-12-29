import { PredictionStatus } from './PredictionStatus.jsx';
import React from 'react';
import { fmt, val } from '../../lib/formatters.js';
import { Card, Form, Icon, Pill, Select, Table } from '../../components/CommonUI.jsx';

export function StudentTable({ rows = [], monitor = false }) {
  const head = [
    'Mahasiswa / NIM',
    'Angkatan',
    'Dosen PA',
    ...(monitor ? ['IPS semester', 'Perubahan IPS'] : []),
    'IPK & SKS',
    'Kelengkapan Data',
    'Prediksi Kelulusan',
    'Aksi',
  ];
  return (
    <Table
      head={head}
      rows={rows.map(s => {
        const ipsSem = monitor ? s.selected_ips : s.ips;
        const delta = monitor ? s.delta : null;
        const completeLabel = s.is_complete_sem4 ? null : (s.completeness_label || '').replace(' dari 4', '/4');
        const personCell = (
          <div className="person">
            <span className="avatar">{(s.Nama_Mahasiswa || '?')[0]}</span>
            <div>
              <b>{s.Nama_Mahasiswa}</b>
              <small>{s.NIM} · {s.status_mahasiswa === 'lulus' ? 'Lulus' : s.status_mahasiswa === 'do' ? 'DO' : 'Aktif'}</small>
            </div>
          </div>
        );
        return [
          personCell,
          s.Angkatan,
          s.Dosen_PA || 'Belum ditetapkan',
          ...(monitor ? [
            fmt(ipsSem),
            delta == null ? '—' : <span className={delta > 0 ? 'green-text' : delta < 0 ? 'red-text' : 'muted'}>{delta > 0 ? '+' + fmt(delta) : delta === 0 ? 'Stabil' : fmt(delta)}</span>,
          ] : []),
          <><b>{fmt(monitor ? s.selected_ipk : s.ipk)}</b><small>SKS: {fmt(monitor ? s.selected_sks : s.sks, 0)}</small></>,
          <>
            <Pill s={s.is_complete_sem4 ? 'Lengkap' : 'Belum Lengkap'} />
            {completeLabel && <small>{completeLabel}</small>}
          </>,
          <PredictionStatus s={s} />,
          <a className="btn soft small" href={'/detail/' + s.NIM}>Lihat profil <Icon name="arrow" /></a>,
        ];
      })}
    />
  );
}

export function Filters({ app, d, monitor = false }) {
  const q = d.query || {};
  const hasFilter = Boolean(q.lengkap || q.q || q.year || q.advisor || q.student_status || q.condition || q.status || q.risk_cat || q.sort);
  return (
    <Form app={app} d={d} action={'/' + d.page} method="get" cls="v8-filter-toolbar v10-filter-always">
      <div className="v10-filter-grid">
        <label className="v71-search-field v10-filter-search">
          <span>Pencarian mahasiswa</span>
          <div className="v71-search-input">
            <Icon name="search" />
            <input name="q" defaultValue={q.q || ''} placeholder="Cari nama, NIM, atau No. HP..." aria-label="Cari nama, NIM, atau No. HP" />
          </div>
        </label>
        <label className="v71-filter-field">
          <span>Angkatan</span>
          <Select name="year" options={d.years || []} value={q.year} all="Semua angkatan" autoSubmit />
        </label>
        {d.advisors && (
          <label className="v71-filter-field">
            <span>Dosen PA</span>
            <Select name="advisor" options={d.advisors} value={q.advisor} all="Semua dosen PA" autoSubmit />
          </label>
        )}
        <label className="v71-filter-field">
          <span>Status akademik</span>
          <Select name="student_status" options={[['aktif', 'Aktif'], ['lulus', 'Lulus'], ['do', 'DO']]} value={q.student_status} all="Semua status" autoSubmit />
        </label>
        <label className="v71-filter-field">
          <span>Kelengkapan</span>
          <Select name="lengkap" options={[['ya', 'Lengkap'], ['tidak', 'Belum lengkap']]} value={q.lengkap} all="Semua data" autoSubmit />
        </label>
        {monitor ? (
          <>
            <label className="v71-filter-field">
              <span>Semester</span>
              <Select name="sem" options={[1, 2, 3, 4].map(i => [i, 'Semester ' + i])} value={d.sem} autoSubmit />
            </label>
            <label className="v71-filter-field">
              <span>Perubahan IPS</span>
              <Select name="condition" options={[['up', 'IPS meningkat'], ['down', 'IPS menurun'], ['stable', 'IPS stabil'], ['missing', 'Belum tersedia']]} value={q.condition} all="Semua kondisi" autoSubmit />
            </label>
          </>
        ) : (
          <>
            <label className="v71-filter-field">
              <span>Prediksi kelulusan</span>
              <Select name="status" options={['Telat Lulus', 'Tepat Waktu', 'Belum Diprediksi', 'Lulus', 'DO']} value={q.status} all="Semua prediksi" autoSubmit />
            </label>
            <label className="v71-filter-field">
              <span>Risiko keterlambatan</span>
              <Select
                name="risk_cat"
                options={[
                  ['high', 'Tinggi (>12 bulan)'],
                  ['moderate', 'Sedang (7–12 bulan)'],
                  ['rendah', 'Rendah (1–6 bulan)'],
                  ['ontime', 'Tepat waktu (≤48 bln)'],
                  ['pending', 'Belum diprediksi'],
                ]}
                value={q.risk_cat}
                all="Semua risiko"
                autoSubmit
              />
            </label>
          </>
        )}
        <label className="v71-filter-field">
          <span>Urutan</span>
          <Select
            name="sort"
            options={[
              ['risk', 'Terlambat dulu (Prioritas)'],
              ['low', 'IPK terendah'],
              ['high', 'IPK tertinggi'],
            ]}
            value={q.sort}
            all="Urutan awal"
            autoSubmit
          />
        </label>
        <div className="v8-filter-actions v10-filter-btns">
          <button className="btn primary small">Terapkan</button>
          {hasFilter && <a className="btn soft small" href={'/' + d.page}>Reset</a>}
        </div>
      </div>
    </Form>
  );
}


export function Semester({ s }) {
  return (
    <Card title="Riwayat Semester">
      <Table
        head={['Semester', 'Status', 'IPS', 'Perubahan IPS', 'IPK', 'SKS kumulatif']}
        rows={[1, 2, 3, 4].map(i => {
          const ips = s['IPS_Semester_' + i];
          const prev = i > 1 ? s['IPS_Semester_' + (i - 1)] : null;
          const diff = (ips != null && prev != null) ? Math.round((ips - prev) * 100) / 100 : null;
          const st = s['Status_Semester_' + i];
          return [
            'Semester ' + i,
            st ? <span className={'pill ' + (String(st).toLowerCase() === 'cuti' ? 'pending' : 'success')}>{st}</span> : '—',
            fmt(ips),
            diff == null ? '—' : <span className={diff > 0 ? 'green-text' : diff < 0 ? 'red-text' : 'muted'}>{diff > 0 ? '+' + fmt(diff) : diff === 0 ? 'Stabil' : fmt(diff)}</span>,
            fmt(s['IPK_Semester_' + i]),
            fmt(s['SKS_Kumulatif_Semester_' + i], 0),
          ];
        })}
      />
      <small>IPK dan SKS kumulatif resmi terdata mulai semester 4 pada rekap akademik.</small>
    </Card>
  );
}


export function ManageStudentsPanel({ app, d }) {
  const [mode, setMode] = React.useState('');
  const catalog = d.catalog || [];
  if (!['admin', 'kajur'].includes(d.u?.role)) return null;
  return (
    <Card
      title="Pengelolaan Data Akademik Mahasiswa"
      sub="Tambahkan mahasiswa baru (Maba/pindahan) atau impor pembaruan nilai semester secara massal via CSV."
      action={
        <div className="inline-form">
          {['admin', 'kajur'].includes(d.u?.role) && (
            <a className="btn soft small" href="/pengguna">
              Buat Akun Mahasiswa Baru →
            </a>
          )}
          <button type="button" className={'btn small ' + (mode === 'create' ? 'primary' : 'soft')} onClick={() => setMode(mode === 'create' ? '' : 'create')}>
            {mode === 'create' ? 'Tutup Form' : '+ Tambah Mahasiswa'}
          </button>
          <button type="button" className={'btn small ' + (mode === 'import' ? 'primary' : 'soft')} onClick={() => setMode(mode === 'import' ? '' : 'import')}>
            {mode === 'import' ? 'Tutup Impor' : 'Impor CSV SIAKAD'}
          </button>
        </div>
      }
    >
      {mode === 'create' && (
        <Form app={app} d={d} action="/mahasiswa/create" cls="form-stack">
          <div className="v75-form-grid">
            <label>NIM<input name="nim" required maxLength={32} placeholder="Contoh: E1E126001" /></label>
            <label>Nama Lengkap<input name="nama_mahasiswa" required maxLength={160} placeholder="Nama lengkap mahasiswa" /></label>
            <label>Angkatan<input name="angkatan" type="number" required min={2015} max={2035} defaultValue={2026} /></label>
            <label>Status Mahasiswa<Select name="status_mahasiswa" options={[['aktif', 'Aktif'], ['lulus', 'Lulus'], ['do', 'DO']]} value="aktif" /></label>
            <label>Dosen PA (opsional)<Select name="advisor" options={catalog} all="Belum ditetapkan" /></label>
            <label>Jenis Kelamin (opsional)<Select name="jenis_kelamin" options={['Laki-laki', 'Perempuan']} all="Pilih" /></label>
            <label>Jalur Masuk (opsional)<input name="jalur_masuk" maxLength={60} placeholder="SNBP / SNBT / Mandiri" /></label>
            <label>Asal Daerah (opsional)<input name="asal_daerah" maxLength={100} placeholder="Kota / Kabupaten" /></label>
            <label>Golongan UKT (opsional)<input name="golongan_ukt" maxLength={40} placeholder="Contoh: UKT 3" /></label>
          </div>
          <details className="v75-details">
            <summary className="btn soft small">Opsional: Isi Capaian Awal Semester 1–4</summary>
            <div className="v75-form-grid" style={{ marginTop: 10 }}>
              {[1, 2, 3, 4].map(i => (
                <React.Fragment key={i}>
                  <label>Status Sem {i}<Select name={'status_sem' + i} options={[['aktif', 'Aktif'], ['cuti', 'Cuti']]} all="Belum ada" /></label>
                  <label>IPS Sem {i}<input name={'ips_sem' + i} type="number" min={0} max={4} step={0.01} placeholder="0.00–4.00" /></label>
                </React.Fragment>
              ))}
              <label>IPK Semester 4<input name="ipk_sem4" type="number" min={0} max={4} step={0.01} placeholder="0.00–4.00" /></label>
              <label>SKS Kumulatif Sem 4<input name="sks_kumulatif_sem4" type="number" min={0} max={91} placeholder="0–91" /></label>
              <label>Jumlah MK Mengulang<input name="jml_mk_mengulang" type="number" min={0} max={33} defaultValue={0} /></label>
            </div>
          </details>
          <button className="btn primary" disabled={app.state.busy}>Simpan Mahasiswa Baru</button>
        </Form>
      )}
      {mode === 'import' && (
        <Form app={app} d={d} action="/mahasiswa/import" cls="form-stack">
          <div className="inline-form">
            <a className="btn soft small" href="/api/mahasiswa/template-csv" download><Icon name="download" /> Unduh Template CSV</a>
          </div>
          <label>
            Pilih File CSV Data Mahasiswa / SIAKAD
            <input type="file" name="file" accept=".csv" required />
          </label>
          <small className="muted">NIM yang sudah ada akan diperbarui nilainya dan dihitung ulang otomatis (Dosen PA eksisting tetap dipertahankan); NIM baru akan ditambahkan.</small>
          <button className="btn primary" disabled={app.state.busy}>Proses Impor CSV</button>
        </Form>
      )}
    </Card>
  );
}

export function EditAcademicPanel({ app, d, s }) {
  const [open, setOpen] = React.useState(false);
  if (!['admin', 'kajur'].includes(d.u?.role) || !s) return null;
  return (
    <Card
      title="Pembaruan Data Akademik & Status"
      sub="Perubahan nilai semester 1–4 atau status mahasiswa otomatis menghitung ulang estimasi kelulusan dan dicatat pada Riwayat Audit."
      action={
        <button type="button" className={'btn small ' + (open ? 'primary' : 'soft')} onClick={() => setOpen(v => !v)}>
          {open ? 'Tutup Form Edit' : 'Edit Data Akademik'}
        </button>
      }
    >
      {open && (
        <div className="form-stack">
          <Form app={app} d={d} action={'/detail/' + s.NIM + '/academic'} cls="form-stack">
            <div className="v75-form-grid">
              <label>Nama Mahasiswa<input name="nama_mahasiswa" required maxLength={160} defaultValue={s.Nama_Mahasiswa || ''} /></label>
              <label>Angkatan<input name="angkatan" type="number" required min={2015} max={2035} defaultValue={s.Angkatan || 2024} /></label>
              <label>Status Mahasiswa<Select name="status_mahasiswa" options={[['aktif', 'Aktif'], ['lulus', 'Lulus'], ['do', 'DO']]} value={s.status_mahasiswa || 'aktif'} /></label>
              <label>Jenis Kelamin<Select name="jenis_kelamin" options={['Laki-laki', 'Perempuan']} all="Kosongkan" value={s.Jenis_Kelamin || ''} /></label>
              <label>Jalur Masuk<input name="jalur_masuk" maxLength={60} defaultValue={s.Jalur_Masuk || ''} /></label>
              <label>Asal Daerah<input name="asal_daerah" maxLength={100} defaultValue={s.Asal_Daerah || ''} /></label>
              <label>Golongan UKT<input name="golongan_ukt" maxLength={40} defaultValue={s.Golongan_UKT || ''} /></label>
            </div>
            <div className="v75-form-grid">
              {[1, 2, 3, 4].map(i => (
                <React.Fragment key={i}>
                  <label>Status Sem {i}<Select name={'status_sem' + i} options={[['aktif', 'Aktif'], ['cuti', 'Cuti']]} all="Belum terdata" value={String(s['Status_Semester_' + i] || '').toLowerCase()} /></label>
                  <label>IPS Sem {i}<input name={'ips_sem' + i} type="number" min={0} max={4} step={0.01} defaultValue={s['IPS_Semester_' + i] ?? ''} /></label>
                </React.Fragment>
              ))}
              <label>IPK Semester 4<input name="ipk_sem4" type="number" min={0} max={4} step={0.01} defaultValue={s.ipk_sem4 ?? ''} /></label>
              <label>SKS Kumulatif Sem 4<input name="sks_kumulatif_sem4" type="number" min={0} max={91} defaultValue={s.sks ?? ''} /></label>
              <label>Jumlah MK Mengulang<input name="jml_mk_mengulang" type="number" min={0} max={33} defaultValue={s.Jml_MK_Mengulang ?? ''} /></label>
            </div>
            <label>Alasan Perubahan (wajib untuk Riwayat Audit)<input name="reason" required maxLength={500} placeholder="Contoh: Sinkronisasi nilai KHS Semester 4 dari SIAKAD" /></label>
            <button className="btn primary" disabled={app.state.busy}>Simpan &amp; Hitung Ulang Estimasi</button>
          </Form>
          {['admin', 'kajur'].includes(d.u?.role) && (
            <details className="v75-details" style={{ marginTop: 8 }}>
              <summary className="btn soft small">Hapus Data Salah Input (Belum Ada Aktivitas)</summary>
              <Form app={app} d={d} action={'/detail/' + s.NIM + '/delete'} confirm={'Hapus data ' + s.NIM + ' secara permanen? Hanya diizinkan bila mahasiswa belum punya akun atau riwayat aktivitas.'} cls="form-stack" style={{ marginTop: 10 }}>
                <label>Ketik ulang NIM ({s.NIM})<input name="confirm_nim" required placeholder={s.NIM} /></label>
                <label>Alasan Penghapusan<input name="reason" required maxLength={500} placeholder="Salah input data mahasiswa baru" /></label>
                <button className="btn soft small">Hapus Permanen</button>
              </Form>
            </details>
          )}
        </div>
      )}
    </Card>
  );
}

