import React from 'react';
import { Card as DefaultCard, Stat as DefaultStat, Table as DefaultTable } from '../../components/CommonUI.jsx';

export function MinatBimbinganView({ d, ui }) {
  const { Card, Stat, Table } = { Card: DefaultCard, Stat: DefaultStat, Table: DefaultTable, ...ui };
  const [mbQ, setMbQ] = React.useState('');
  const [mbYear, setMbYear] = React.useState('');
  const all = d.interest_rows || [];
  const filled = all.filter(r => Boolean(r.keyword_minat)).length;
  const qLower = mbQ.trim().toLowerCase();
  const shown = all.filter(r => (!mbYear || String(r.cohort) === mbYear) && (!qLower || `${r.nim} ${r.name} ${r.keyword_minat || ''} ${r.kategori_utama || ''}`.toLowerCase().includes(qLower)));
  return (
    <>
      <div className="stats">
        <Stat name="Total Bimbingan" v={all.length} icon="users" />
        <Stat name="Sudah Mengisi Minat" v={filled} icon="target" color="green" />
        <Stat name="Belum Mengisi" v={all.length - filled} icon="clock" color="gold" />
      </div>
      <Card title="Minat Mahasiswa Bimbingan" sub="Pantau arah minat dan rekomendasi lomba/UKM mahasiswa bimbingan Anda.">
        <div className="filterbar v71-filters" style={{ marginBottom: 12 }}>
          <label className="v71-search-field">
            <span>Cari nama, NIM, atau minat</span>
            <input name="mb_q" value={mbQ} onChange={e => setMbQ(e.target.value)} placeholder="Cari nama, NIM, atau kata kunci..." />
          </label>
          <select name="mb_year" value={mbYear} onChange={e => setMbYear(e.target.value)} aria-label="Filter angkatan">
            <option value="">Semua angkatan</option>
            {(d.interest_years || []).map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          {(mbQ || mbYear) && (
            <button type="button" className="btn soft" onClick={() => { setMbQ(''); setMbYear(''); }}>Reset</button>
          )}
        </div>
        <Table
          head={['Mahasiswa', 'Angkatan', 'Minat & Kata Kunci', 'Rekomendasi Teratas', 'Skor', 'Aksi']}
          rows={shown.map(r => [
            <div className="person"><span className="avatar">{String(r.name || '?')[0]}</span><div><b>{r.name}</b><small>{r.nim}</small></div></div>,
            r.cohort,
            <div style={{ maxWidth: 280 }}>
              <span>{r.keyword_minat || '—'}</span>
              {r.top_keywords?.length > 0 && (
                <div className="v71-chip-list">
                  {r.top_keywords.slice(0, 4).map(k => <span key={k} className="v71-chip">#{k}</span>)}
                </div>
              )}
            </div>,
            r.recommendations?.length ? <><span className="pill success" style={{ fontSize: 11 }}>{r.recommendations[0].kind}</span><small>{r.recommendations[0].name}</small></> : (r.kategori_utama || '—'),
            r.skor_kecocokan != null ? <b>{r.skor_kecocokan}%</b> : '—',
            <a className="btn soft small" href={'/detail/' + r.nim}>Profil →</a>,
          ])}
        />
      </Card>
    </>
  );
}
