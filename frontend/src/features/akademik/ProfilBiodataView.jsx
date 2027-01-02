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
            <img
              src={d.u?.role === 'mahasiswa' && d.avatar_url ? d.avatar_url : '/profile-file/' + s.NIM + '/photo'}
              alt="Foto mahasiswa"
              style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }}
            />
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
            ['Jenis kelamin', s.Jenis_Kelamin === 'L' ? 'Laki-laki' : s.Jenis_Kelamin === 'P' ? 'Perempuan' : s.Jenis_Kelamin],
            ['Agama', s.Agama],
            ['Jalur masuk', s.Jalur_Masuk],
            ['Asal daerah', s.Asal_Daerah],
            ['UKT', s.Golongan_UKT],
            ['Telepon', d.profile?.phone],
            ['Email', d.profile?.email],
            ...(s.Tempat_Lahir || s.Tanggal_Lahir ? [['Tempat, Tanggal Lahir', [s.Tempat_Lahir, s.Tanggal_Lahir].filter(Boolean).join(', ')]] : []),
            ...(s.Alamat_Domisili ? [['Alamat domisili', s.Alamat_Domisili]] : []),
          ].map(([k, v]) => <div key={k}><small>{k}</small><b>{val(v)}</b></div>)}
        </div>
        {d.page === 'profil' && d.u?.role === 'mahasiswa' && (
          <div style={{ marginTop: 12 }}>
            <a className="btn soft small" href="/lengkapi-data">Perbarui Biodata, Riwayat IPK &amp; Minat →</a>
          </div>
        )}
      </details>
    </Card>
  );
}

export function Profile360({ d }) {
  const m360 = d.detail_360;
  if (!m360) return null;
  const { minat, prestasi_berkas: p3 = [], prestasi_pra_berkas: p3Pra = [], ta_monitor: taMon, ta_pengajuan: taSub } = m360;
  const verified3 = p3.filter(x => String(x.status_verifikasi || '').startsWith('Terverifikasi')).length;
  const praNote = String(minat?.prestasi_sma || '').trim();
  const hasPraNote = Boolean(praNote && praNote !== '-' && praNote !== '—');
  return (
    <Card title="Ringkasan Akademik Terpadu" sub="Keterhubungan minat bakat, prestasi saat kuliah, prestasi sebelum kuliah, dan tahapan tugas akhir mahasiswa.">
      <div className="v8-profile360-grid">
        <div className="v8-p360-box">
          <small>Pemetaan Minat &amp; Bakat</small>
          <b>{minat?.kategori_utama || 'Belum mengisi minat'}</b>
          <p>{minat?.keyword_minat || 'Mahasiswa belum mengisi profil minat.'}</p>
        </div>
        <div className="v8-p360-box">
          <small>Prestasi Saat Kuliah</small>
          <b>{p3.length} laporan ({verified3} terverifikasi)</b>
          <p>{p3[0] ? `${p3[0].nama_kegiatan} · ${p3[0].prestasi_diraih} (${p3[0].status_verifikasi})` : 'Belum ada laporan prestasi saat kuliah.'}</p>
          {(hasPraNote || p3Pra.length > 0) && (
            <small style={{ display: 'block', marginTop: 4 }}>
              Prestasi sebelum kuliah: {hasPraNote ? praNote : p3Pra.map(x => x.nama_kegiatan).join('; ')}
            </small>
          )}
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
  const [preview, setPreview] = React.useState('');
  const [fileName, setFileName] = React.useState('');
  const currentSrc = preview || (d.profile?.photo_type ? (d.avatar_url || '/profile-file/' + d.u.ref + '/photo') : '');

  function onPick(e) {
    const f = e.target.files?.[0];
    setFileName(f ? f.name : '');
    if (!f) {
      setPreview('');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPreview(typeof reader.result === 'string' ? reader.result : '');
    reader.readAsDataURL(f);
  }

  return (
    <Card title="Perbarui Profil Saya" sub="Format WebP, PNG, atau JPG (maks. 3 MB), ukuran gambar akan disesuaikan secara otomatis.">
      <Form app={app} d={d} action="/profil" cls="form-stack">
        <label>Telepon<input name="phone" defaultValue={p.phone || ''} maxLength={40} /></label>
        <label>Email<input name="email" type="email" defaultValue={p.email || ''} maxLength={160} /></label>
        <div className="t1-photo-upload-row">
          <div className="t1-photo-thumb">
            {currentSrc ? (
              <img src={currentSrc} alt="Pratinjau foto profil" />
            ) : (
              <span>{String(d.display_name || '?').slice(0, 2).toUpperCase()}</span>
            )}
          </div>
          <label style={{ flex: 1, minWidth: 0 }}>
            Foto profil (pasfoto 3 × 4 cm)
            <small className="muted">
              Mendukung WebP (disarankan), PNG, atau JPG maks. 3 MB. Foto otomatis dipotong proporsional dan dikompres ke WebP.
              {fileName ? ' · Dipilih: ' + fileName : ''}
            </small>
            <input name="photo" type="file" accept="image/webp,image/png,image/jpeg" onChange={onPick} />
          </label>
        </div>
        <button className="btn primary">Simpan profil</button>
      </Form>
    </Card>
  );
}

