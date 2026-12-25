import React from 'react';
import { ROLE, dateTime } from '../../lib/formatters.js';
import { Card, Form, Icon, Paging, Pill, Select, Table } from '../../components/CommonUI.jsx';

export function OptimasiPaView({ app, d, ui }) {
  const { Card: C, Form: F, Select: S, Table: T } = { Card, Form, Select, Table, ...ui };
  const [paQ, setPaQ] = React.useState('');
  const allStudents = d.pa_students || [];
  const qLower = paQ.trim().toLowerCase();
  const filtered = allStudents.filter(r => r.nim === d.query?.nim || !qLower || `${r.nim} ${r.name} ${r.cohort || ''}`.toLowerCase().includes(qLower)).slice(0, 80);
  const pm = d.pa_minat;
  return (
    <>
      <div className="v6-tabs v8-subtabs">
        <a className="btn soft" href="/dosen">Rekap Dosen PA</a>
        <a className="btn primary" href="/optimasi-pa">Rekomendasi PA Sesuai Minat</a>
        {d.u.role === 'kajur' && <a className="btn soft" href="/pa">Penetapan &amp; Pengajuan PA</a>}
      </div>
      <C
        title="Rekomendasi PA"
        sub={d.u.role === 'kajur'
          ? 'Urutan berdasarkan kecocokan minat mahasiswa dengan profil keahlian dosen dan jumlah bimbingan aktif.'
          : 'Bahan pertimbangan kecocokan minat mahasiswa dengan profil dosen. Penetapan resmi PA dilakukan oleh Ketua Jurusan.'}
      >
        <F app={app} d={d} action="/optimasi-pa" method="get" cls="filterbar v71-filters">
          <label className="v71-search-field">
            <span>Cari cepat NIM / nama</span>
            <input type="search" name="pa_student_q" value={paQ} onChange={e => setPaQ(e.target.value)} placeholder="Ketik NIM atau nama untuk menyaring daftar..." />
          </label>
          <label>
            <span>Pilih mahasiswa aktif</span>
            <S name="nim" all="Pilih mahasiswa aktif" options={filtered.map(r => [r.nim, r.nim + ' · ' + r.name + (r.pa ? ' (PA: ' + r.pa + ')' : ' (Belum ada PA)')])} value={d.query?.nim} autoSubmit />
          </label>
          <button className="btn primary">Cari rekomendasi</button>
        </F>
        {d.query?.nim && (
          <div className="v71-guide-strip" style={{ marginTop: 12 }}>
            <span>
              <b>PA saat ini:</b> {d.pa_selected || 'Belum ditetapkan'} · <b>Fokus minat:</b> {pm?.kategori_utama || 'Belum mengisi minat'} {pm?.top_keywords?.length ? '(' + pm.top_keywords.slice(0, 4).map(k => '#' + k).join(', ') + ')' : ''}
            </span>
          </div>
        )}
        <T
          head={['Dosen', 'Beban aktif', 'Kecocokan kata', 'Kata yang cocok', ...(d.query?.nim && d.u.role === 'kajur' ? ['Aksi'] : [])]}
          rows={(d.pa_options || []).map(r => [
            <b>{r.name}</b>,
            r.load + ' mhs',
            <span className={'pill ' + (r.score > 0 ? 'success' : 'pending')}>{r.score} cocok</span>,
            r.match.join(', ') || '—',
            ...(d.query?.nim && d.u.role === 'kajur' ? [<a className="btn soft small" href={'/pa?q=' + encodeURIComponent(d.query.nim) + '&suggest=' + encodeURIComponent(r.name)}>Pilih Dosen Ini →</a>] : []),
          ])}
        />
        {d.query?.nim && (
          <div style={{ marginTop: 12 }}>
            <a className="btn primary" href={'/pa?q=' + encodeURIComponent(d.query.nim)}>{d.u.role === 'kajur' ? 'Buka penetapan PA →' : 'Lihat riwayat PA →'}</a>
          </div>
        )}
      </C>
    </>
  );
}
