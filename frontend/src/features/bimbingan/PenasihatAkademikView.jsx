import React from 'react';
import { ROLE, dateTime } from '../../lib/formatters.js';
import { Card, Form, Icon, Paging, Pill, Select, Table } from '../../components/CommonUI.jsx';

export function PA({ app, d }) {
  const role = d.u.role;
  const c = d.current;
  const requests = d.pa_requests || [];
  const suggest = d.query?.suggest || '';

  if (role === 'mahasiswa' && c?.pembimbing_akademik) {
    return (
      <>
        <Card title="Penasihat Akademik Saya" sub="Anda dapat mengajukan permohonan pindah PA ke Ketua Jurusan bila diperlukan.">
          <p>PA saat ini: <b>{c.pembimbing_akademik}</b></p>
          {c.status_mahasiswa === 'aktif' && !d.pending_count && (
            <details className="v75-details" style={{ margin: '10px 0' }}>
              <summary className="btn soft small">Ajukan Pindah PA ke Ketua Jurusan</summary>
              <Form app={app} d={d} action="/pa/change-request" cls="form-stack" style={{ marginTop: 10 }}>
                <label>
                  Pilih Dosen PA Tujuan
                  <Select name="advisor" options={(d.available || []).filter(a => a.name !== c.pembimbing_akademik).map(a => a.name)} all="Pilih dosen tujuan" />
                </label>
                <label>
                  Alasan Pindah PA
                  <textarea name="reason" required maxLength={450} placeholder="Jelaskan alasan pengajuan pindah PA untuk ditinjau Ketua Jurusan..." />
                </label>
                <button className="btn primary">Kirim Permohonan Pindah PA</button>
              </Form>
            </details>
          )}
          <a className="btn soft" href="/profil">Kembali ke profil</a>
        </Card>
        {requests.length > 0 && (
          <Card title="Riwayat Pengajuan &amp; Pindah PA">
            <Table
              head={['Dosen PA', 'Status', 'Alasan / Catatan']}
              rows={requests.map(r => [r.advisor, <Pill s={r.state} />, <>{r.reason}{r.decision_note && <small>{r.decision_note}</small>}</>])}
            />
          </Card>
        )}
      </>
    );
  }

  return (
    <>
      {role === 'mahasiswa' && (
        <Card title="Penasihat Akademik Saya">
          <p>PA saat ini: <b>{c?.pembimbing_akademik || 'Belum ditetapkan'}</b></p>
          {c?.status_mahasiswa === 'aktif' && !c.pembimbing_akademik && !d.pending_count && (
            <>
              <div className="v71-guide-strip" style={{ marginBottom: 12 }}>
                <span><b>Tips:</b> Belum tahu ingin memilih dosen PA siapa? Pastikan Anda sudah mengisi <a href="/minat-saya">Minat &amp; Bakat Saya</a> agar bidang minat Anda terbaca oleh sistem rekomendasi PA.</span>
              </div>
              <Form app={app} d={d} action="/pa/request" cls="form-stack">
                <label>Pilih dosen PA<Select name="advisor" options={(d.available || []).map(a => a.name)} all="Pilih dosen" /></label>
                <label>Alasan pengajuan<textarea name="reason" maxLength={500} /></label>
                <button className="btn primary" disabled={!d.available?.length}>Kirim pengajuan</button>
              </Form>
            </>
          )}
          <small>PA baru ditetapkan setelah persetujuan pihak tujuan. Perubahan PA yang sudah ada melalui Kajur.</small>
        </Card>
      )}
      {['dosen', 'kajur'].includes(role) && (
        <Card
          title={role === 'kajur' ? 'Penetapan PA mahasiswa' : 'Cari calon mahasiswa bimbingan'}
        >
          {suggest && role === 'kajur' && (
            <div className="flash" role="status">Rekomendasi dosen terpilih sesuai minat mahasiswa: <b>{suggest}</b>. Isi alasan perubahan lalu klik <b>Simpan penetapan</b>.</div>
          )}
          <Form app={app} d={d} action="/pa" method="get" cls="filterbar">
            <input name="q" defaultValue={d.query?.q} required placeholder="Nama atau NIM" />
            <button className="btn primary">Cari mahasiswa</button>
          </Form>
          {d.query?.q && (
            <>
              <p>{d.candidate_count} hasil (maks. 30 ditampilkan)</p>
              <Table
                head={['Mahasiswa', 'PA saat ini', 'Status', 'Tindakan']}
                rows={(d.candidates || []).map(c => [
                  <>{c.name}<small>{c.nim}</small></>,
                  <>{c.pa || 'Belum ditetapkan'}</>,
                  c.status,
                  role === 'kajur' ? (
                    <Form app={app} d={d} action="/pa/assign" cls="form-stack" confirm="Tetapkan atau kosongkan PA?">
                      <input type="hidden" name="nim" value={c.nim} />
                      <input type="hidden" name="expected_pa" value={c.pa || ''} />
                      <Select name="advisor" options={(d.catalog || []).map(a => a.name)} all="Belum ditetapkan / kosongkan PA" value={suggest || c.pa || ''} />
                      <input required name="reason" defaultValue={suggest ? 'Penetapan sesuai kesesuaian minat mahasiswa' : ''} placeholder="Alasan perubahan" maxLength={500} />
                      <button className="btn primary small">Simpan penetapan</button>
                    </Form>
                  ) : c.pending ? 'Pengajuan menunggu' : !c.account ? 'Belum memiliki akun' : (
                    <Form app={app} d={d} action="/pa/request" cls="form-stack">
                      <input type="hidden" name="nim" value={c.nim} />
                      <input name="reason" placeholder="Alasan pengajuan" />
                      <button className="btn primary small">Ajukan sebagai bimbingan</button>
                    </Form>
                  ),
                ])}
              />
            </>
          )}
        </Card>
      )}
      <Card title="Riwayat Pengajuan PA" sub={d.pending_count + ' pengajuan menunggu'}>
        <Form app={app} d={d} action="/pa" method="get" cls="filterbar">
          <Select name="state" options={['Menunggu', 'Disetujui', 'Ditolak', 'Dibatalkan']} all="Semua status" value={d.query?.state} autoSubmit />
          <button className="btn primary">Filter</button>
        </Form>
        <Table
          head={['Mahasiswa', 'Dosen PA', 'Pengaju', 'Status', 'Keputusan']}
          rows={requests.map(r => {
            const sender = role === r.initiator;
            const actions = role === 'kajur'
              ? [['approve', 'Setujui'], ['reject', 'Tolak'], ['cancel', 'Batalkan']]
              : role === 'admin'
                ? []
                : sender
                  ? [['cancel', 'Batalkan']]
                  : [['approve', 'Setujui'], ['reject', 'Tolak']];
            return [
              <>{r.name}<small>{r.nim}</small></>,
              r.advisor,
              <>{ROLE[r.initiator]}<small>{r.reason}</small></>,
              <><Pill s={r.state} /><small>{r.decision_note}</small></>,
              r.state === 'Menunggu' && actions.length ? (
                <Form app={app} d={d} action={'/pa/' + r.id + '/decision'} cls="form-stack">
                  <Select name="action" options={actions} />
                  <input name="note" required={role === 'kajur'} placeholder="Alasan (wajib jika menolak)" maxLength={500} />
                  <button className="btn primary small">Simpan keputusan</button>
                </Form>
              ) : r.decision_by || '—',
            ];
          })}
        />
        <Paging d={d} />
      </Card>
    </>
  );
}

