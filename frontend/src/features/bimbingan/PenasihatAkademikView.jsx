import React from 'react';
import { ROLE } from '../../lib/formatters.js';
import { Card, Form, Paging, Pill, Select, Table } from '../../components/CommonUI.jsx';

export function PA({ app, d }) {
  const role = d.u.role;
  const c = d.current;
  const requests = d.pa_requests || [];
  const suggest = d.query?.suggest || '';

  if (role !== 'kajur') {
    return (
      <>
        <Card
          title="Penetapan Penasihat Akademik (PA)"
          sub="Kewenangan penetapan, penggantian, dan pencabutan Dosen PA berada sepenuhnya pada Ketua Jurusan (Kajur)."
        >
          {role === 'mahasiswa' ? (
            <div className="form-stack">
              <p>Dosen PA saat ini: <b>{c?.pembimbing_akademik || 'Belum ditetapkan oleh Ketua Jurusan'}</b></p>
              <div className="v71-guide-strip">
                <span>
                  <b>Informasi:</b> Mahasiswa tidak lagi mengajukan atau mengganti Dosen PA secara mandiri. Penetapan PA dilakukan langsung oleh Ketua Jurusan berdasarkan pemetaan bidang minat &amp; beban bimbingan. Pastikan Anda melengkapi <a href="/minat-saya">Minat &amp; Bakat Saya</a>.
                </span>
              </div>
              <div className="inline-form">
                <a className="btn soft" href="/profil">Kembali ke Profil</a>
                <a className="btn soft" href="/bimbingan">Buka Bimbingan Saya</a>
              </div>
            </div>
          ) : role === 'dosen' ? (
            <div className="form-stack">
              <div className="v71-guide-strip">
                <span>
                  <b>Informasi:</b> Penetapan atau pengalihan mahasiswa bimbingan dilakukan oleh Ketua Jurusan. Anda dapat memantau seluruh mahasiswa bimbingan melalui menu <a href="/mahasiswa">Mahasiswa Bimbingan</a>.
                </span>
              </div>
              <div className="inline-form">
                <a className="btn primary" href="/mahasiswa">Lihat Mahasiswa Bimbingan</a>
                <a className="btn soft" href="/bimbingan">Monitoring Bimbingan</a>
              </div>
            </div>
          ) : (
            <div className="form-stack">
              <div className="v71-guide-strip">
                <span>
                  <b>Mode Pemantauan Admin:</b> Penetapan, penggantian, dan pencabutan Dosen PA hanya dapat dieksekusi oleh Ketua Jurusan.
                </span>
              </div>
              <div className="inline-form">
                <a className="btn soft" href="/dosen">Buka Rekap Dosen PA</a>
                <a className="btn soft" href="/mahasiswa">Data Akademik Mahasiswa</a>
              </div>
            </div>
          )}
        </Card>
        {requests.length > 0 && (
          <Card title="Arsip Riwayat Penetapan PA">
            <Table
              head={['Mahasiswa', 'Dosen PA', 'Pengaju', 'Status', 'Catatan']}
              rows={requests.map(r => [
                <>{r.name}<small>{r.nim}</small></>,
                r.advisor,
                ROLE[r.initiator] || r.initiator,
                <Pill s={r.state} />,
                <>{r.reason}{r.decision_note && <small>{r.decision_note}</small>}</>,
              ])}
            />
            <Paging d={d} />
          </Card>
        )}
      </>
    );
  }

  return (
    <>
      <Card
        title="Penetapan, Penggantian & Pencabutan Dosen PA (Khusus Kajur)"
        sub="Cari mahasiswa berdasarkan nama atau NIM, pilih Dosen PA resmi beserta gelarnya, dan cantumkan alasan untuk Riwayat Audit."
        action={
          <a className="btn soft small" href="/optimasi-pa">
            Lihat Rekomendasi PA (Topik 3) →
          </a>
        }
      >
        {suggest && (
          <div className="flash" role="status">
            Rekomendasi dosen terpilih sesuai minat mahasiswa: <b>{suggest}</b>. Isi alasan perubahan lalu klik <b>Simpan penetapan</b>.
          </div>
        )}
        <Form app={app} d={d} action="/pa" method="get" cls="filterbar">
          <input name="q" defaultValue={d.query?.q || ''} required placeholder="Cari nama atau NIM mahasiswa..." />
          <button className="btn primary">Cari mahasiswa</button>
        </Form>
        {d.query?.q && (
          <>
            <p className="muted" style={{ margin: '10px 0' }}>{d.candidate_count} mahasiswa ditemukan (maks. 30 ditampilkan)</p>
            <Table
              head={['Mahasiswa', 'Dosen PA Saat Ini', 'Status', 'Penetapan oleh Kajur']}
              rows={(d.candidates || []).map(item => [
                <>{item.name}<small>{item.nim}</small></>,
                <b>{item.pa || 'Belum ditetapkan'}</b>,
                item.status,
                <Form app={app} d={d} action="/pa/assign" cls="form-stack" confirm="Simpan penetapan / perubahan Dosen PA untuk mahasiswa ini?">
                  <input type="hidden" name="nim" value={item.nim} />
                  <input type="hidden" name="expected_pa" value={item.pa || ''} />
                  <Select name="advisor" options={(d.catalog || []).map(a => a.name)} all="Kosongkan / cabut PA" value={suggest || item.pa || ''} />
                  <input required name="reason" defaultValue={suggest ? 'Penetapan PA berdasarkan rekomendasi minat (Topik 3)' : ''} placeholder="Alasan penetapan / penggantian (wajib audit)" maxLength={500} />
                  <button className="btn primary small">Simpan penetapan</button>
                </Form>,
              ])}
            />
          </>
        )}
      </Card>

      {requests.length > 0 && (
        <Card title="Riwayat Permohonan & Penetapan PA" sub={(d.pending_count || 0) + ' arsip menunggu keputusan'}>
          <Form app={app} d={d} action="/pa" method="get" cls="filterbar">
            <Select name="state" options={['Menunggu', 'Disetujui', 'Ditolak', 'Dibatalkan']} all="Semua status" value={d.query?.state} autoSubmit />
            <button className="btn primary">Filter</button>
          </Form>
          <Table
            head={['Mahasiswa', 'Dosen PA', 'Pengaju', 'Status', 'Keputusan Kajur']}
            rows={requests.map(r => [
              <>{r.name}<small>{r.nim}</small></>,
              r.advisor,
              <>{ROLE[r.initiator] || r.initiator}<small>{r.reason}</small></>,
              <><Pill s={r.state} /><small>{r.decision_note}</small></>,
              r.state === 'Menunggu' ? (
                <Form app={app} d={d} action={'/pa/' + r.id + '/decision'} cls="form-stack">
                  <Select name="action" options={[['approve', 'Setujui'], ['reject', 'Tolak'], ['cancel', 'Batalkan']]} />
                  <input name="note" required placeholder="Alasan keputusan Kajur" maxLength={500} />
                  <button className="btn primary small">Simpan keputusan</button>
                </Form>
              ) : (r.decision_by || '—'),
            ])}
          />
          <Paging d={d} />
        </Card>
      )}
    </>
  );
}
