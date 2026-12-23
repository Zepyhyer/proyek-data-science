import React from 'react';
import { fmt, val } from '../../lib/formatters.js';
import { Card, Form, Icon, Paging, Pill, Select, Stat, Table } from '../../components/CommonUI.jsx';

export function ProfileAchievements({ d }) {
  const list = d.profile_achievements || [];
  return (
    <Card title="Kegiatan & Prestasi Terverifikasi" action={<a className="btn soft small" href={d.u?.role === 'mahasiswa' ? '/prestasi-saya' : '/prestasi-detail'}>Lihat semua</a>}>
      {list.some(a => a.illustrative_title) && (
        <p className="muted v76-data-note">Nama kegiatan dari data penelitian merupakan ilustrasi, bukan bukti prestasi sebenarnya.</p>
      )}
      {list.length ? (
        <Table
          head={['Kegiatan / prestasi', 'Capaian / jabatan', 'Semester / periode']}
          rows={list.map(a => [
            <><b>{a.illustrative_title || a.detail_title || a.title}</b><small>{a.category} · {a.level}</small>{a.illustrative_title && <small>Data penelitian</small>}</>,
            <b>{a.result}</b>,
            <>{a.semester}<small>{a.period}</small></>,
          ])}
        />
      ) : (
        <p className="muted">Belum ada kegiatan atau prestasi terverifikasi.</p>
      )}
    </Card>
  );
}

export function Profile({ s, d }) {
  return (
    <Card cls="v71-student-profile">
      <div className="v71-person-hero">
        <div className="v71-person-avatar">
          {d.profile?.photo_type ? (
            <img src={'/profile-file/' + s.NIM + '/photo'} alt="Foto mahasiswa" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />
          ) : (
            String(s.Nama_Mahasiswa || '?').split(' ').slice(0, 2).map(x => x[0]).join('')
          )}
        </div>
        <div className="v71-person-name">
          <span className="eyebrow">PROFIL MAHASISWA</span>
          <h2>{val(s.Nama_Mahasiswa)}</h2>
          <p>{val(s.NIM)} · Angkatan {val(s.Angkatan)}</p>
          <Pill s={s.pred} />
        </div>
        <div className="v71-advisor">
          <Icon name="users" />
          <div>
            <small>Dosen penasihat akademik</small>
            <b>{s.Dosen_PA || 'Belum ditetapkan'}</b>
            {d.page === 'profil' && d.u?.role === 'mahasiswa' && s.Dosen_PA && (
              <a className="text-button" style={{ fontSize: 11, display: 'block', marginTop: 2 }} href="/pa">Ajukan pindah PA →</a>
            )}
          </div>
        </div>
      </div>
      <div className="v71-profile-stats">
        <Stat name="IPK" v={fmt(s.ipk)} icon="cap" />
        <Stat name="IPS terakhir" v={fmt(s.ips)} icon="chart" />
        <Stat name="SKS kumulatif" v={fmt(s.sks, 0)} icon="book" />
      </div>
      <details className="v71-identity">
        <summary>Informasi mahasiswa lainnya</summary>
        <div className="v6-profile">
          {[
            ['Jenis kelamin', s.Jenis_Kelamin],
            ['Jalur masuk', s.Jalur_Masuk],
            ['Asal daerah', s.Asal_Daerah],
            ['UKT', s.Golongan_UKT],
            ['Telepon', d.profile?.phone],
            ['Email', d.profile?.email],
          ].map(([k, v]) => <div key={k}><small>{k}</small><b>{val(v)}</b></div>)}
        </div>
      </details>
    </Card>
  );
}

export function Profile360({ d }) {
  const m360 = d.detail_360;
  if (!m360) return null;
  const { minat, prestasi_berkas: p3 = [], ta_monitor: taMon, ta_pengajuan: taSub } = m360;
  const verified3 = p3.filter(x => String(x.status_verifikasi || '').startsWith('Terverifikasi')).length;
  return (
    <Card title="Ringkasan Akademik Terpadu (360°)" sub="Keterhubungan minat bakat, prestasi terverifikasi, dan tahapan tugas akhir mahasiswa.">
      <div className="v8-profile360-grid">
        <div className="v8-p360-box">
          <small>Pemetaan Minat &amp; Bakat</small>
          <b>{minat?.kategori_utama || 'Belum mengisi minat'}</b>
          <p>{minat?.keyword_minat || 'Mahasiswa belum mengisi profil minat.'}</p>
          {minat?.top_keywords?.length > 0 && (
            <div className="v71-chip-list">
              {minat.top_keywords.slice(0, 4).map(k => <span className="v71-chip" key={k}>#{k}</span>)}
            </div>
          )}
        </div>
        <div className="v8-p360-box">
          <small>Prestasi Berkas Resmi</small>
          <b>{p3.length} laporan ({verified3} terverifikasi)</b>
          <p>{p3[0] ? `${p3[0].nama_kegiatan} · ${p3[0].prestasi_diraih} (${p3[0].status_verifikasi})` : 'Belum ada unggahan bukti prestasi resmi.'}</p>
          {d.u.role === 'mahasiswa' ? (
            <a className="btn soft small" href="/prestasi-saya">Kelola Prestasi →</a>
          ) : ['admin', 'kajur'].includes(d.u.role) ? (
            <a className="btn soft small" href="/prestasi-detail">Verifikasi Berkas →</a>
          ) : null}
        </div>
        <div className="v8-p360-box">
          <small>Status Tugas Akhir</small>
          <b>{taMon?.tahap || taSub?.status || 'Belum tercatat TA'}</b>
          <p>{taMon?.judul || taSub?.judul || 'Belum ada judul tugas akhir tercatat.'}</p>
          {taMon?.pembimbing_1 && <small>P1: {taMon.pembimbing_1}{taMon.pembimbing_2 ? ' · P2: ' + taMon.pembimbing_2 : ''}</small>}
        </div>
      </div>
    </Card>
  );
}

export function ProfileEdit({ app, d }) {
  const p = d.profile || {};
  return (
    <Card title="Perbarui Profil Saya" sub="Foto JPEG/PNG maks. 3 MB.">
      <Form app={app} d={d} action="/profil" cls="form-stack">
        <label>Telepon<input name="phone" defaultValue={p.phone || ''} maxLength={40} /></label>
        <label>Email<input name="email" type="email" defaultValue={p.email || ''} maxLength={160} /></label>
        <label>
          Foto profil (pasfoto 3 × 4 cm)
          <small className="muted">Gunakan foto formal dengan latar merah atau biru. Foto akan dipotong otomatis secara proporsional.</small>
          <input name="photo" type="file" accept="image/jpeg,image/png" />
        </label>
        <button className="btn primary">Simpan profil</button>
      </Form>
    </Card>
  );
}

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
            ? 'Pelaporan prestasi (Saat Kuliah &amp; Saat SMA) terpusat melalui unggah bukti PDF/foto; prestasi kuliah terverifikasi semester 1–4 otomatis dihitung pada estimasi lama studi.'
            : 'Daftar laporan bukti prestasi mahasiswa bimbingan Anda (verifikasi berkas oleh Admin/Kajur).'}
          action={role === 'mahasiswa' ? <a className="btn primary small" href="/prestasi-saya">Lapor &amp; Kelola Prestasi →</a> : null}
        >
          <Table
            head={['Mahasiswa', 'Kegiatan', 'Jenjang & Tingkat', 'Capaian', 'Status Verifikasi', 'Aksi']}
            rows={t3Items.map(r => [
              <>{r.nama_mahasiswa}<small>{r.nim}</small></>,
              <><b>{r.nama_kegiatan}</b><small>{r.waktu_kegiatan}</small></>,
              <>
                <span className="pill pending">{r.jenjang_prestasi}</span>
                <small>{r.jenis_prestasi} · {r.tingkat}{r.semester != null ? (Number(r.semester) === 0 ? ' · Sem 0' : ' · Sem ' + r.semester) : ''}</small>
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
