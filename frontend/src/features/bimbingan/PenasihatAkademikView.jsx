import React from 'react';
import { Card, Form, Select, Table } from '../../components/CommonUI.jsx';

export function PA({ app, d }) {
  if (d.u.role !== 'kajur') return null;
  const list = d.catalog || [];
  return (
    <Card
      title="Penetapan Dosen PA"
      sub="Cari mahasiswa untuk menetapkan, mengganti, atau melepas PA. Riwayat bimbingan yang selesai tetap tersimpan."
    >
      {d.conflicts?.map((c) => (
        <p key={c.nim} className="t2-muted">
          Perlu peninjauan SK · <a href={'/pa?q=' + c.nim}>{c.name}</a> tercantum pada dua PA (
          {c.options.join(' dan ')}). Periksa SK sebelum menetapkan.
        </p>
      ))}
      <Form app={app} d={d} action="/pa" method="get" cls="filterbar">
        <input name="q" defaultValue={d.query?.q || ''} placeholder="NIM atau nama mahasiswa" required />
        <button className="btn primary">Cari mahasiswa</button>
        <a href="/mahasiswa?advisor=missing" className="btn soft">
          Belum memiliki PA
        </a>
      </Form>
      {d.query?.q && (
        <>
          <p>
            {d.candidate_count} hasil{' '}
            {d.candidate_count > 30 ? '· Hanya 30 hasil pertama. Persempit pencarian.' : ''}
          </p>
          <Table
            head={['Mahasiswa', 'Dosen PA sekarang', 'Penetapan']}
            rows={(d.candidates || []).map((s) => [
              <>
                <b>{s.name}</b>
                <small>
                  {s.nim} · {s.cohort}
                </small>
                <a href={'/optimasi-pa?nim=' + s.nim}>Rekomendasi PA →</a>
              </>,
              <>
                {d.pa_names?.[s.pa] || s.pa || 'Belum ditetapkan'}
                <small>{s.source}</small>
              </>,
              <Form
                key={s.nim + s.pa}
                app={app}
                d={d}
                action="/pa/assign"
                cls="form-stack"
                confirm={'Simpan perubahan PA untuk ' + s.name + '? Jadwal yang masih terbuka akan dibatalkan.'}
              >
                <input type="hidden" name="nim" value={s.nim} />
                <input type="hidden" name="expected_pa" value={s.pa || ''} />
                <Select
                  name="advisor"
                  value={d.query?.suggest || s.pa || ''}
                  all={s.pa ? 'Lepas PA' : 'Pilih PA'}
                  options={list.map((a) => [
                    a.name,
                    (d.pa_names?.[a.name] || a.name) + (a.login_ready ? '' : ' · akun belum aktif'),
                  ])}
                />
                <input name="reason" required maxLength={500} placeholder="Alasan atau nomor SK" />
                <button className="btn primary small">Simpan penetapan</button>
              </Form>,
            ])}
          />
        </>
      )}
    </Card>
  );
}
