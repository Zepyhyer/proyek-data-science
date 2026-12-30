import React from 'react';
import { Card as DefaultCard, Stat as DefaultStat, Table as DefaultTable, Icon as DefaultIcon } from '../../components/CommonUI.jsx';
import { SearchSuggest, dedupeKeywordLabels, hasWholeWord } from './MinatPortalView.jsx';

export function MinatBimbinganView({ d, ui }) {
  const { Card, Stat, Table, Icon } = { Card: DefaultCard, Stat: DefaultStat, Table: DefaultTable, Icon: DefaultIcon, ...ui };
  const [mbQ, setMbQ] = React.useState('');
  const [mbYear, setMbYear] = React.useState('');
  const [mbStatus, setMbStatus] = React.useState('');
  const all = d.interest_rows || [];
  const filled = all.filter(r => Boolean(r.keyword_minat)).length;
  const qLower = mbQ.trim().toLowerCase();
  const shown = all.filter(r => {
    const has = Boolean(r.keyword_minat);
    if (mbStatus === 'sudah' && !has) return false;
    if (mbStatus === 'belum' && has) return false;
    if (mbYear && String(r.cohort) !== mbYear) return false;
    if (!qLower) return true;
    const recText = (r.recommendations || []).map(x => x.name).join(' ');
    const kwText = (r.top_keywords || []).join(' ');
    return String(r.nim || '').toLowerCase().startsWith(qLower)
      || hasWholeWord(`${r.name || ''} ${r.keyword_minat || ''} ${r.kategori_utama || ''} ${kwText} ${recText}`, qLower);
  });

  const groups = React.useMemo(() => {
    if (!qLower) return [];
    const mhs = all.filter(r => String(r.nim || '').toLowerCase().startsWith(qLower) || hasWholeWord(r.name, qLower)).slice(0, 4).map(r => ({
      key: 'mb-' + r.nim, val: r.nim, label: r.name,
      sub: `${r.nim} · Angkatan ${r.cohort}` + (r.keyword_minat ? ` · ${r.keyword_minat.slice(0, 50)}` : ''),
      badge: r.keyword_minat ? 'Sudah Isi' : 'Belum', badgeTone: r.keyword_minat ? 'success' : 'pending',
    }));
    const kwMap = new Map();
    const recMap = new Map();
    for (const r of all) {
      for (const item of dedupeKeywordLabels(r)) {
        if (hasWholeWord(`${item.term} ${item.label}`, qLower)) kwMap.set(item.label, (kwMap.get(item.label) || 0) + 1);
      }
      for (const rc of (r.recommendations || [])) {
        if (rc.name && hasWholeWord(rc.name, qLower)) recMap.set(rc.name, (recMap.get(rc.name) || 0) + 1);
      }
    }
    const kws = [...kwMap.entries()].slice(0, 4).map(([lbl, cnt]) => ({
      key: 'mbkw-' + lbl, val: lbl, label: lbl, sub: `${cnt} mahasiswa bimbingan`, badge: 'Kata Kunci', badgeTone: 'neutral',
    }));
    const recs = [...recMap.entries()].slice(0, 4).map(([nm, cnt]) => ({
      key: 'mbrec-' + nm, val: nm, label: nm, sub: `${cnt} mahasiswa cocok`, badge: 'Rekomendasi', badgeTone: 'pending',
    }));
    return [
      { title: 'Mahasiswa Bimbingan', items: mhs },
      { title: 'Kata Kunci Minat', items: kws },
      { title: 'Rekomendasi', items: recs },
    ];
  }, [all, qLower]);

  return (
    <>
      <div className="stats">
        <Stat name="Total Bimbingan" v={all.length} icon="users" />
        <Stat name="Sudah Mengisi Minat" v={filled} icon="target" color="green" />
        <Stat name="Belum Mengisi" v={all.length - filled} icon="clock" color="gold" />
      </div>
      <Card title="Minat Mahasiswa Bimbingan" sub="Pantau arah minat dan rekomendasi lomba/UKM mahasiswa bimbingan Anda.">
        <div className="v8-filter-toolbar">
          <div className="v71-filters" style={{ margin: 0 }}>
            <div className="v71-search-field">
              <label htmlFor="mb-search-q">Cari nama, NIM, atau minat</label>
              <SearchSuggest id="mb-search-q" name="mb_q" value={mbQ} onChange={setMbQ} placeholder="Ketik nama, NIM, kata kunci, atau lomba..." groups={groups} Icon={Icon} onSelectItem={it => setMbQ(it.val)} />
            </div>
            <label className="v71-filter-field">
              <span>Status pengisian</span>
              <select name="mb_status" value={mbStatus} onChange={e => setMbStatus(e.target.value)} aria-label="Filter status pengisian">
                <option value="">Semua status</option>
                <option value="sudah">Sudah Mengisi</option>
                <option value="belum">Belum Mengisi</option>
              </select>
            </label>
            <label className="v71-filter-field">
              <span>Angkatan</span>
              <select name="mb_year" value={mbYear} onChange={e => setMbYear(e.target.value)} aria-label="Filter angkatan">
                <option value="">Semua angkatan</option>
                {(d.interest_years || []).map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
            {(mbQ || mbYear || mbStatus) && (
              <div className="v8-filter-actions">
                <button type="button" className="btn soft" onClick={() => { setMbQ(''); setMbYear(''); setMbStatus(''); }}>Reset</button>
              </div>
            )}
          </div>
        </div>
        <Table
          cls="v71-table-spacious v71-table-compact"
          head={['Mahasiswa', 'Angkatan', 'Minat & Kata Kunci', 'Rekomendasi Teratas', 'Skor', 'Tindakan']}
          rows={shown.map(r => [
            <div className="person"><span className="avatar">{String(r.name || '?')[0]}</span><div><b>{r.name}</b><small>{r.nim}</small></div></div>,
            <span className="v71-angk-tag">{r.cohort}</span>,
            <div style={{ maxWidth: 280 }}>
              <span>{r.keyword_minat || '—'}</span>
              {dedupeKeywordLabels(r).length > 0 && (
                <div className="v71-chip-list">
                  {dedupeKeywordLabels(r).slice(0, 4).map(k => <span key={k.term} className="v71-chip">{k.label}</span>)}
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
