import React, { useEffect, useState } from 'react';
import { PageJump } from '../../components/CommonUI.jsx';
import { API_BASE, T4Banner, T4Card, T4Error, T4Stat, T4Table } from './RisetUI.jsx';

const T4_FILTERS = [
  ['all', 'Semua'],
  ['internal', 'Internal (NIP)'],
  ['penguji', 'Penguji Aktif'],
  ['eksternal', 'Lintas Prodi'],
  ['no_pub', '0 Publikasi'],
  ['no_nip', 'NIP Belum Terdata'],
];

export function T4DosenPage() {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all');
  const [sortBy, setSortBy] = useState('menguji');
  const [data, setData] = useState({ summary: {}, items: [] });
  const [err, setErr] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`${API_BASE}/dosen?search=${encodeURIComponent(search)}&filter_mode=${encodeURIComponent(filterMode)}&sort_by=${encodeURIComponent(sortBy)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(setData)
        .catch((e) => setErr(`Gagal memuat data dosen: ${e.message}`));
    }, 180);
    return () => clearTimeout(t);
  }, [search, filterMode, sortBy]);

  const s = data.summary || {};

  return (
    <>
      <T4Banner
        title="Dosen &amp; Penguji TA"
        sub="Data NIP dosen, bidang keilmuan, frekuensi menguji, publikasi, serta tautan verifikasi Google Scholar dan SINTA."
      />
      <T4Error msg={err} />
      <div className="stats">
        <T4Stat label="Total Penguji Unik" value={s.total_penguji_unik ?? 0} color="blue" sub={`Dosen NIP: ${s.total_dosen_nip ?? 0}`} />
        <T4Stat label="Penguji Internal" value={s.penguji_internal ?? 0} color="green" />
        <T4Stat label="Penguji Lintas Prodi" value={s.penguji_eksternal ?? 0} color="blue" />
        <T4Stat label="Total Publikasi" value={s.total_publikasi ?? 0} color="gold" sub={`0 publikasi: ${s.penguji_belum_ada_publikasi ?? 0}`} />
      </div>

      <T4Card
        title={`Daftar Dosen & Penguji (${data.items?.length || 0})`}
        action={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <select name="dosen_sort" value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan daftar dosen">
              <option value="menguji">Urutkan: Menguji Terbanyak</option>
              <option value="publikasi">Urutkan: Publikasi Terbanyak</option>
              <option value="sinta_3yr">Urutkan: Skor SINTA 3 Tahun Tertinggi</option>
            </select>
            <input
              name="dosen_search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama dosen, NIP, bidang…"
              style={{ maxWidth: '220px' }}
            />
          </div>
        }
      >
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
          {T4_FILTERS.map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={`btn small ${filterMode === k ? 'primary' : 'soft'}`}
              onClick={() => setFilterMode(k)}
            >
              {lbl}
            </button>
          ))}
        </div>
        <T4Table
          head={['NIP', 'Nama Dosen / Penguji', 'Bidang Ilmu / KK', 'Peran', 'Menguji', 'Publikasi', 'Skor SINTA 3 Tahun', 'Verifikasi']}
          rows={(data.items || []).map((d) => [
            <small>{d.nip || 'Belum terdata'}</small>,
            <div><b>{d.nama_dosen}</b><br /><small>{d.asal_prodi}</small></div>,
            <small>{d.bidang_keilmuan}</small>,
            <span className={`pill ${d.is_internal ? 'success' : 'pending'}`}>{d.is_internal ? 'Internal' : 'Lintas Prodi'}</span>,
            `${d.frekuensi_menguji}x`,
            `${d.jumlah_publikasi} pub`,
            <b>{d.sinta_score_3yr != null ? d.sinta_score_3yr : '—'}</b>,
            <div style={{ display: 'flex', gap: '4px' }}>
              {d.google_scholar_url ? (
                <a className="btn soft small" href={d.google_scholar_url} target="_blank" rel="noreferrer">Scholar</a>
              ) : (
                <span className="btn soft small" style={{ opacity: 0.5, cursor: 'default' }} title="Profil Google Scholar belum terdata">Scholar —</span>
              )}
              {d.sinta_url ? (
                <a className="btn soft small" href={d.sinta_url} target="_blank" rel="noreferrer">SINTA</a>
              ) : (
                <span className="btn soft small" style={{ opacity: 0.5, cursor: 'default' }} title="Profil SINTA belum terdata">SINTA —</span>
              )}
            </div>,
          ])}
        />
      </T4Card>
    </>
  );
}

export function T4ArsipPage() {
  const [dataset, setDataset] = useState('ta');
  const [q, setQ] = useState('');
  const [sortBy, setSortBy] = useState('default');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ total: 0, items: [] });
  const [err, setErr] = useState('');

  useEffect(() => {
    setPage(1);
  }, [dataset, q, sortBy]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`${API_BASE}/explore?dataset=${encodeURIComponent(dataset)}&q=${encodeURIComponent(q)}&sort_by=${encodeURIComponent(sortBy)}&page=${page}&page_size=25`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(setData)
        .catch((e) => setErr(`Gagal memuat arsip: ${e.message}`));
    }, 180);
    return () => clearTimeout(t);
  }, [dataset, q, sortBy, page]);

  const totalPages = Math.max(1, Math.ceil((data.total || 0) / 25));

  return (
    <>
      <T4Banner
        title="Arsip &amp; Eksplorasi Data Akademik"
        sub="Telusuri riwayat Tugas Akhir lengkap (NIM, angkatan, pembimbing, penguji, tahun ujian), publikasi dosen, dan roadmap."
      />
      <T4Error msg={err} />
      <T4Card
        title={`Eksplorasi Arsip & Data (${data.total || 0} baris)`}
        action={
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[['ta', 'Riwayat TA'], ['publikasi', 'Publikasi Dosen'], ['roadmap', 'Roadmap']].map(([k, l]) => (
              <button key={k} type="button" className={`btn small ${dataset === k ? 'primary' : 'soft'}`} onClick={() => setDataset(k)}>
                {l}
              </button>
            ))}
            {dataset === 'ta' && (
              <select name="arsip_sort" value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan riwayat TA">
                <option value="default">Urutan Awal</option>
                <option value="tahun_ujian_desc">Tahun Ujian (Terbaru)</option>
                <option value="tahun_ujian_asc">Tahun Ujian (Terlama)</option>
                <option value="roadmap_asc">Roadmap (#1 → #19)</option>
                <option value="roadmap_desc">Roadmap (#19 → #1)</option>
                <option value="angkatan_desc">Tahun Angkatan (Terbaru)</option>
                <option value="angkatan_asc">Tahun Angkatan (Terlama)</option>
              </select>
            )}
            <input
              name="arsip_q"
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari kata kunci…"
              style={{ maxWidth: '200px' }}
            />
          </div>
        }
      >
        {dataset === 'ta' && (
          <T4Table
            head={['Nama Mahasiswa', 'NIM / Angk.', 'Judul TA', 'Pembimbing', 'Penguji', 'Thn Ujian', 'Roadmap']}
            rows={(data.items || []).map((r) => [
              r.nama_mahasiswa || '—',
              <small><b>{r.nim || '—'}</b><br />Angk. {r.tahun_angkatan || '—'}</small>,
              r.judul_asli,
              <small>{[r.pembimbing_1, r.pembimbing_2].filter(Boolean).join('; ') || '—'}</small>,
              <small>{[r.penguji_1, r.penguji_2, r.penguji_3].filter(Boolean).join('; ') || '—'}</small>,
              r.tahun_lulus || '—',
              r.id_tema_roadmap ? <span className={`pill ${r.is_selaras_roadmap ? 'success' : 'pending'}`}>{r.nomor_roadmap ? `#${r.nomor_roadmap} ` : ''}{r.id_tema_roadmap}</span> : '—',
            ])}
          />
        )}
        {dataset === 'publikasi' && (
          <T4Table
            head={['Dosen / NIP', 'Judul Publikasi', 'Jurnal', 'Tahun', 'Roadmap']}
            rows={(data.items || []).map((p) => [
              <div><b>{p.nama_dosen}</b><br /><small>{p.nip || '—'}</small></div>,
              p.judul,
              <small>{p.jurnal || '—'}</small>,
              p.tahun || '—',
              p.id_tema_roadmap || '—',
            ])}
          />
        )}
        {dataset === 'roadmap' && (
          <T4Table
            head={['No', 'ID / KK', 'Tema Prioritas', 'Kata Kunci', 'TA', 'Publikasi']}
            rows={(data.items || []).map((r) => [
              `#${r.nomor_urut}`,
              <b>{r.id_tema} ({r.kode_kk})</b>,
              r.tema_prioritas,
              <small>{r.kata_kunci}</small>,
              r.jumlah_ta ?? 0,
              r.jumlah_publikasi ?? 0,
            ])}
          />
        )}
        <div className="pagination v71-pagination" style={{ marginTop: '12px' }}>
          <small>Halaman <b>{page}</b> dari {totalPages}</small>
          <div className="v71-page-controls">
            <div className="v71-page-links">
              <button type="button" className="btn soft small" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>‹ Prev</button>
              <button type="button" className="btn soft small" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next ›</button>
            </div>
            <PageJump page={page} pages={totalPages} onJump={setPage} />
          </div>
        </div>
      </T4Card>
    </>
  );
}
