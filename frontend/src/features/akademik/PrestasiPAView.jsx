import React from 'react';
import { fmt, val } from '../../lib/formatters.js';
import { Card, Form, Icon, Paging, Pill, Select, Stat, Table } from '../../components/CommonUI.jsx';

export function Achievements({ app, d }) {
  const role = d.u.role;
  const t3Items = d.topic3_prestasi_items || [];
  const t3Pending = d.topic3_prestasi_pending || 0;
  return (
    <>
      {['mahasiswa', 'dosen'].includes(role) && (
        <Card
          title="Laporan Bukti Prestasi Mahasiswa"
          sub={role === 'mahasiswa'
            ? 'Pelaporan prestasi (Saat Kuliah &amp; Pra-Kuliah) terpusat melalui unggah bukti PDF/foto; prestasi kuliah terverifikasi semester 1–4 otomatis dihitung pada estimasi lama studi.'
            : 'Daftar laporan bukti prestasi mahasiswa bimbingan Anda (verifikasi berkas oleh Admin/Kajur).'}
          action={role === 'mahasiswa' ? <a className="btn primary small" href="/prestasi-saya">Lapor &amp; Kelola Prestasi →</a> : null}
        >
          <Table
            head={['Mahasiswa', 'Kegiatan', 'Jenjang & Tingkat', 'Capaian', 'Status Verifikasi', 'Aksi']}
            rows={t3Items.map(r => [
              <>{r.nama_mahasiswa}<small>{r.nim}</small></>,
              <><b>{r.nama_kegiatan}</b><small>{r.waktu_kegiatan}</small></>,
              <>
                <span className="pill pending">{r.jenjang_prestasi === 'Saat SMA' ? 'Pra-Kuliah' : r.jenjang_prestasi}</span>
                <small>{r.jenis_prestasi} · {r.tingkat}{r.semester != null ? (Number(r.semester) === 0 ? ' · Pra-Kuliah' : ' · Sem ' + r.semester) : ''}</small>
              </>,
              <b>{r.prestasi_diraih}</b>,
              <><Pill s={r.status_verifikasi} />{r.catatan_verifikasi && <small>{r.catatan_verifikasi}</small>}</>,
              role === 'mahasiswa' ? <a className="btn soft small" href="/prestasi-saya">Buka</a> : <a className="btn soft small" href={'/detail/' + r.nim}>Profil</a>,
            ])}
          />
        </Card>
      )}
      {['admin', 'kajur'].includes(role) && (
        <Card
          title="Verifikasi Bukti Prestasi Resmi"
          sub={`Ada ${t3Pending} laporan bukti berkas menunggu verifikasi.`}
          action={<a className="btn primary small" href="/prestasi-detail">Buka Verifikasi Berkas ({t3Pending}) →</a>}
        />
      )}
      {(role !== 'mahasiswa' || (d.achievements || []).length > 0) && (
        <details className="v75-details" open={role !== 'mahasiswa'} style={{ marginTop: 12 }}>
          <summary className="btn soft small">
            {role === 'mahasiswa' ? 'Riwayat Catatan Prestasi Akademik Terdahulu (' + (d.achievements || []).length + ')' : 'Riwayat Catatan Prestasi & Kegiatan PA'}
          </summary>
          <Card title="Riwayat Kegiatan dan Prestasi PA">
            {(d.achievements || []).some(a => a.illustrative_title) && (
              <p className="muted v76-data-note">Nama lomba pada data penelitian yang belum lengkap merupakan ilustrasi, bukan bukti prestasi sebenarnya.</p>
            )}
            <Form app={app} d={d} action="/prestasi" method="get" cls="filterbar">
              <input name="q" defaultValue={d.query?.q || ''} placeholder="Cari mahasiswa / kegiatan" />
              <Select name="review" options={['Menunggu verifikasi', 'Terverifikasi', 'Ditolak', 'Belum diverifikasi']} all="Semua status" value={d.query?.review} autoSubmit />
              <button className="btn primary">Filter</button>
            </Form>
            <Table
              head={['Mahasiswa', 'Kegiatan / prestasi', 'Capaian / jabatan', 'Semester / periode', 'Status', 'Tindakan']}
              rows={(d.achievements || []).map(a => {
                const legacy = a.source === 'simulasi';
                const unknown = legacy && a.detail_state !== 'Terverifikasi';
                const verify = path => (
                  <Form app={app} d={d} action={path} cls="form-stack">
                    <Select name="action" options={[['approve', 'Verifikasi'], ['reject', 'Tolak']]} />
                    <input name="note" placeholder="Alasan jika menolak" />
                    <button className="btn primary small" disabled={app.state.busy}>Simpan</button>
                  </Form>
                );
                return [
                  <>{a.name}<small>{a.nim}</small></>,
                  <>
                    <b>{unknown ? (a.illustrative_title || 'Prestasi ' + a.category) : (a.detail_title || a.title)}</b>
                    <small>{a.category} · {a.level}</small>
                    {unknown && <small>Data penelitian</small>}
                    {a.detail_title && unknown && <small>Usulan: {a.detail_title}</small>}
                    {(a.detail_evidence || a.evidence) && <small>{a.detail_evidence || a.evidence}</small>}
                  </>,
                  <b>{a.result || '—'}</b>,
                  <>{a.semester}<small>{a.period}</small></>,
                  <><Pill s={a.state} /><small>{a.review_note}</small>{a.detail_state && <small>Detail: {a.detail_state} {a.detail_review_note || ''}</small>}</>,
                  <>
                    {role !== 'mahasiswa' && a.state === 'Menunggu verifikasi' && verify('/prestasi/' + a.id + '/verify')}
                    {role !== 'mahasiswa' && a.detail_state === 'Menunggu verifikasi' && verify('/prestasi/' + a.id + '/detail/verify')}
                    {role === 'mahasiswa' && unknown && a.detail_state !== 'Menunggu verifikasi' && (
                      <details className="v75-details">
                        <summary>Lengkapi detail</summary>
                        <Form app={app} d={d} action={'/prestasi/' + a.id + '/detail'} cls="form-stack">
                          <input required name="title" maxLength={180} placeholder="Nama lomba sebenarnya" />
                          <input name="period" maxLength={80} placeholder="Periode" />
                          <input required name="evidence" maxLength={500} placeholder="Bukti" />
                          <button className="btn primary small">Ajukan detail</button>
                        </Form>
                      </details>
                    )}
                  </>,
                ];
              })}
            />
            <Paging d={d} />
          </Card>
        </details>
      )}
    </>
  );
}
