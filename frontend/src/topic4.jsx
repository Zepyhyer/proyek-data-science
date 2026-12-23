import React, { useEffect, useState } from 'react';

const API_BASE = '/api/topik4';

const pctFmt = (v) => (v == null || Number.isNaN(Number(v)) ? '—' : `${Number(v).toFixed(1)}%`);

function T4Banner({ title, sub }) {
  return (
    <section className="banner v7-banner v7-subhero">
      <div className="v7-banner-copy">
        <span className="eyebrow">RISET &amp; KEMIRIPAN TUGAS AKHIR</span>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
    </section>
  );
}

function T4Stat({ label, value, color = 'blue', sub }) {
  return (
    <div className={`stat card v6-card v7-stat v7-stat-${color}`}>
      <div className="v7-stat-copy">
        <b>{label}</b>
        <strong className={`${color}-text`}>{value ?? '—'}</strong>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

function T4Card({ title, sub, action, children }) {
  return (
    <section className="card v6-card">
      {(title || action) && (
        <div className="card-heading">
          <div>
            <h3>{title}</h3>
            {sub && <p>{sub}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function T4Table({ head, rows }) {
  return (
    <div className="table-scroll v71-table" tabIndex="0" role="region" aria-label="Tabel data riset dan tugas akhir">
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={head.length} className="empty">Tidak ada data yang sesuai.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function T4Error({ msg }) {
  return msg ? <div className="error" role="alert">{msg}</div> : null;
}

function T4TrenPage() {
  const [kk, setKk] = useState('ALL');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    setErr('');
    fetch(`${API_BASE}/tren?kk=${encodeURIComponent(kk)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setData)
      .catch((e) => setErr(`Gagal memuat data tren TA: ${e.message}`))
      .finally(() => setLoading(false));
  }, [kk]);

  const kpi = data?.kpi || {};
  const meta = data?.meta || {};
  const trends = data?.trend_series || [];
  const topics = data?.topics || [];
  const kkOpts = meta.kk_options || [{ kode: 'ALL', nama: 'Semua KK' }];

  return (
    <>
      <T4Banner
        title="Tren Topik Tugas Akhir"
        sub="Pantau dinamika topik Tugas Akhir Teknik Informatika UHO (2024–2026), keselarasan roadmap, dan peluang riset baru."
      />
      <T4Error msg={err} />
      <div className="stats">
        <T4Stat label="Total Judul TA" value={loading ? '…' : kpi.total_ta ?? 0} color="blue" sub={`Dosen (NIP): ${kpi.total_dosen_nip ?? 0}`} />
        <T4Stat label="Topik Naik" value={loading ? '…' : kpi.topik_naik ?? 0} color="green" sub="Minat riset meningkat" />
        <T4Stat label="Topik Jenuh" value={loading ? '…' : kpi.topik_jenuh ?? 0} color="red" sub="Perlu variasi metode/objek" />
        <T4Stat label="Peluang Riset" value={loading ? '…' : kpi.peluang_riset ?? 0} color="gold" sub={`Selaras roadmap ${pctFmt(kpi.persen_selaras_roadmap ?? 0)}`} />
      </div>

      <T4Card
        title="Filter &amp; Distribusi TA per Tahun"
        sub="Pilih Kelompok Keahlian untuk menyaring ringkasan tren tahunan."
        action={
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {kkOpts.map((o) => (
              <button
                key={o.kode}
                type="button"
                className={`btn small ${kk === o.kode ? 'primary' : 'soft'}`}
                onClick={() => setKk(o.kode)}
              >
                {o.kode === 'ALL' ? 'Semua KK' : o.kode}
              </button>
            ))}
          </div>
        }
      >
        <T4Table
          head={['Tahun Ujian/Lulus', 'Total TA']}
          rows={trends.map((t) => [t.tahun, <b>{t.total}</b>])}
        />
      </T4Card>

      <T4Card
        title={`Ringkasan Klaster Topik (${topics.length})`}
        sub="Kata kunci utama, jumlah TA, indeks tren, dan status tiap klaster."
      >
        <T4Table
          head={['Kode', 'Nama Topik', 'Kata Kunci', 'TA', 'Indeks Tren', 'Status']}
          rows={topics.map((t) => [
            <b>{t.kode_topik}</b>,
            t.nama_topik,
            <small>{t.kata_kunci}</small>,
            t.jumlah_ta,
            t.p_value != null ? Number(t.p_value).toFixed(3) : '—',
            <span className="pill pending">{t.status_tren}</span>,
          ])}
        />
      </T4Card>
    </>
  );
}

const T4_CONTOH = [
  'Implementasi CNN untuk Klasifikasi Penyakit Rumput Laut Berbasis Citra Digital',
  'Rancang Bangun Sistem Monitoring Kualitas Air Tambak Udang Berbasis IoT dengan Fuzzy Mamdani',
  'Pengembangan Chatbot Layanan Akademik Berbasis NLP Bahasa Daerah Sulawesi Tenggara',
];

function T4KemiripanPage({initialTitle="",csrf="",role=""}) {
  const [judul, setJudul] = useState(initialTitle);
  const [abstrak, setAbstrak] = useState('');
  const [topK, setTopK] = useState(5);
  const [archiveCount, setArchiveCount] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState(null);

  useEffect(() => {
    setJudul(initialTitle || '');
  }, [initialTitle]);

  useEffect(() => {
    fetch(`${API_BASE}/health`)
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (h?.counts?.ta != null) setArchiveCount(h.counts.ta);
      })
      .catch(() => {});
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (judul.trim().length < 5) {
      setErr('Masukkan rencana judul Tugas Akhir minimal 5 karakter.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const r = await fetch(`${API_BASE}/kemiripan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token':csrf },
        body: JSON.stringify({ judul: judul.trim(), abstrak: abstrak.trim(), top_k: topK }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setRes(await r.json());
    } catch (ex) {
      setErr(`Gagal memeriksa kemiripan: ${ex.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <T4Banner
        title="Cek Kemiripan Judul TA"
        sub={`Bandingkan rencana judul TA terhadap ${archiveCount ?? 'seluruh'} arsip TA TI UHO dan periksa keselarasan terhadap roadmap penelitian.`}
      />
      <T4Error msg={err} />

      <T4Card
        title="Uji Rencana Judul Baru"
        sub="Pemeriksaan awal kemiripan judul dan keselarasan roadmap."
      >
        <div style={{ marginBottom: '10px' }}>
          <small>Coba cepat contoh judul TA:</small>
          <div className="v71-chip-list" style={{ marginTop: '4px' }}>
            {T4_CONTOH.map((c, idx) => (
              <button key={idx} type="button" className="btn soft small" onClick={() => setJudul(c)}>
                Contoh #{idx + 1}
              </button>
            ))}
          </div>
        </div>
        <form className="form-stack" onSubmit={submit}>
          <label>
            Rencana Judul Tugas Akhir *
            <input
              type="text"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Masukkan judul tugas akhir"
              required
            />
          </label>
          <label>
            Abstrak / Ringkasan Singkat (Opsional)
            <textarea
              rows="3"
              value={abstrak}
              onChange={(e) => setAbstrak(e.target.value)}
              placeholder="Tambahkan deskripsi objek penelitian atau metode jika tersedia…"
            />
          </label>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="portal-similarity-actions">
              <select value={topK} onChange={(e) => setTopK(Number(e.target.value))} aria-label="Jumlah pembanding">
                <option value={5}>5 pembanding</option>
                <option value={10}>10 pembanding</option>
                <option value={15}>15 pembanding</option>
              </select>
              <button className="btn primary" disabled={busy}>
                {busy ? 'Memeriksa…' : 'Periksa Kemiripan'}
              </button>
            </div>
          </div>
        </form>
      </T4Card>

      {res && (
        <>
          <div className="two-col">
            <T4Card title="Status Kemiripan Judul" sub={res.metode_aktif}>
              <p>
                <span className={`pill ${res.status_keseluruhan === 'Periksa pembimbing' ? 'danger' : res.status_keseluruhan === 'Aman' ? 'success' : 'pending'}`}>
                  {res.status_keseluruhan}
                </span>
              </p>
              <p>{res.ringkasan}</p>
              <small>
                Objek: <b>{res.komponen?.objek}</b> · Metode: <b>{res.komponen?.metode}</b> · Ambang utama: {res.ambang_utama}% · Domain: {res.ambang_domain}%
              </small>
              {role === 'mahasiswa' && (
                <div style={{ marginTop: '10px' }}>
                  <a className="btn primary small" href={`/ta-pengajuan?judul=${encodeURIComponent(res.judul_input || judul)}`}>
                    Gunakan Judul Ini untuk Ajukan TA →
                  </a>
                </div>
              )}
            </T4Card>

            <T4Card
              title="Kesesuaian Terhadap Roadmap TI UHO"
              sub={`Kelompok Keahlian: ${res.roadmap_status?.kelompok_keahlian || '—'} · Skor: ${res.roadmap_status?.skor_persen ?? 0}%`}
            >
              <p><b>{res.roadmap_status?.label}</b></p>
              <small>
                {(res.top_roadmap_matches || [])
                  .map((m) => `#${m.nomor_urut} ${m.id_tema} (${m.skor_keselarasan}%)`)
                  .join(' · ')}
              </small>
            </T4Card>
          </div>

          <T4Card title={`Top ${res.hasil?.length || 0} Arsip TA Termirip`}>
            <T4Table
              head={['#', 'Judul TA & Mahasiswa', 'Angk. / Lulus', 'Kemiripan Judul', 'Objek', 'Metode', 'Status', 'Alasan']}
              rows={(res.hasil || []).map((item, idx) => [
                idx + 1,
                <div>
                  <b>{item.judul_ta}</b>
                  <br />
                  <small>{item.nim || '—'} · {item.nama_mahasiswa || '—'}</small>
                </div>,
                <small>A: {item.tahun_angkatan || '—'}<br />L: {item.tahun_lulus || '—'}</small>,
                <b>{Number(item.skor_utama).toFixed(1)}%</b>,
                `${Number(item.skor_objek).toFixed(1)}%`,
                item.skor_metode != null ? `${Number(item.skor_metode).toFixed(1)}%` : '—',
                <span className={`pill ${item.status_code === 'high' ? 'danger' : item.status_code === 'medium' ? 'pending' : 'success'}`}>
                  {item.status}
                </span>,
                <small>{item.alasan}</small>,
              ])}
            />
          </T4Card>
        </>
      )}
    </>
  );
}

function T4RoadmapPage({role=""}) {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('all');
  const [err, setErr] = useState('');

  useEffect(() => {
    fetch(`${API_BASE}/keselarasan`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setData)
      .catch((e) => setErr(`Gagal memuat roadmap: ${e.message}`));
  }, []);

  const s = data?.summary || {};
  const perKk = data?.per_kk || [];
  const themes = tab === 'unclaimed' ? data?.unclaimed_themes || [] : data?.themes || [];

  return (
    <>
      <T4Banner
        title="Keselarasan Roadmap Penelitian"
        sub="Pantau persentase keselarasan TA per Kelompok Keahlian, dosen selaras, dan tema prioritas yang belum terambil."
      />
      <T4Error msg={err} />
      <div className="stats">
        <T4Stat label="Selaras Roadmap" value={pctFmt(s.persen_selaras_roadmap ?? 0)} color="green" sub={`Periode ${s.periode_roadmap || '—'}`} />
        <T4Stat label="Selaras Pembimbing" value={pctFmt(s.persen_selaras_pembimbing ?? 0)} color="blue" sub="Cocok publikasi dosen" />
        <T4Stat label="Tema Terambil" value={s.tema_terambil ?? 0} color="blue" sub={`Dari ${s.total_tema ?? 0} tema`} />
        <T4Stat label="Belum Terambil (0 TA)" value={s.tema_belum_terambil ?? 0} color="gold" sub="Peluang riset baru" />
      </div>

      <T4Card title="Ringkasan Keselarasan per Kelompok Keahlian">
        <T4Table
          head={['KK', 'Selaras Roadmap', 'Selaras Pembimbing', 'Tema Terambil', 'Belum Terambil']}
          rows={perKk.map((r) => [
            <b>{r.kode_kk}</b>,
            pctFmt(r.selaras_roadmap_persen),
            pctFmt(r.selaras_pembimbing_persen),
            r.tema_terambil,
            r.tema_belum_terambil,
          ])}
        />
      </T4Card>

      <T4Card
        title="Daftar Tema Prioritas Roadmap &amp; Dosen Selaras"
        action={
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" className={`btn small ${tab === 'all' ? 'primary' : 'soft'}`} onClick={() => setTab('all')}>
              Semua Tema ({data?.themes?.length || 0})
            </button>
            <button type="button" className={`btn small ${tab === 'unclaimed' ? 'primary' : 'soft'}`} onClick={() => setTab('unclaimed')}>
              Belum Terambil ({data?.unclaimed_themes?.length || 0})
            </button>
          </div>
        }
      >
        <T4Table
          head={['No', 'ID / KK', 'Tema Riset Prioritas', 'TA', 'Publikasi', 'Status', 'Dosen Selaras', ...(role === 'mahasiswa' ? ['Aksi'] : [])]}
          rows={themes.map((t) => [
            `#${t.nomor_urut}`,
            <b>{t.id_tema}<br /><small>{t.kode_kk}</small></b>,
            t.tema_prioritas,
            t.jumlah_ta,
            t.jumlah_publikasi,
            <span className={`pill ${t.jumlah_ta === 0 ? 'pending' : 'success'}`}>{t.status_peluang}</span>,
            <small>{(t.dosen_selaras || []).slice(0, 3).map((d) => `${d.nama_dosen} (${d.jumlah_publikasi})`).join('; ') || '—'}</small>,
            ...(role === 'mahasiswa'
              ? [<a className="btn soft small" href={`/cek-kemiripan?judul=${encodeURIComponent(t.tema_prioritas)}`}>Cek Judul</a>]
              : []),
          ])}
        />
      </T4Card>
    </>
  );
}

const T4_FILTERS = [
  ['all', 'Semua'],
  ['internal', 'Internal (NIP)'],
  ['penguji', 'Penguji Aktif'],
  ['eksternal', 'Lintas Prodi'],
  ['no_pub', '0 Publikasi'],
  ['no_nip', 'NIP Belum Terdata'],
];

function T4DosenPage() {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all');
  const [data, setData] = useState({ summary: {}, items: [] });
  const [err, setErr] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`${API_BASE}/dosen?search=${encodeURIComponent(search)}&filter_mode=${encodeURIComponent(filterMode)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(setData)
        .catch((e) => setErr(`Gagal memuat data dosen: ${e.message}`));
    }, 180);
    return () => clearTimeout(t);
  }, [search, filterMode]);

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
        title={`Daftar Dosen &amp; Penguji (${data.items?.length || 0})`}
        action={
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama dosen, NIP, bidang…"
            style={{ maxWidth: '240px' }}
          />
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
          head={['NIP', 'Nama Dosen / Penguji', 'Bidang Ilmu / KK', 'Peran', 'Menguji', 'Publikasi', 'Verifikasi']}
          rows={(data.items || []).map((d) => [
            <small>{d.nip || 'Belum terdata'}</small>,
            <div><b>{d.nama_dosen}</b><br /><small>{d.asal_prodi}</small></div>,
            <small>{d.bidang_keilmuan}</small>,
            <span className={`pill ${d.is_internal ? 'success' : 'pending'}`}>{d.is_internal ? 'Internal' : 'Lintas Prodi'}</span>,
            `${d.frekuensi_menguji}x`,
            `${d.jumlah_publikasi} pub`,
            <div style={{ display: 'flex', gap: '4px' }}>
              <a className="btn soft small" href={d.google_scholar_url} target="_blank" rel="noreferrer">Scholar</a>
              <a className="btn soft small" href={d.sinta_url} target="_blank" rel="noreferrer">SINTA</a>
            </div>,
          ])}
        />
      </T4Card>
    </>
  );
}

function T4ArsipPage() {
  const [dataset, setDataset] = useState('ta');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ total: 0, items: [] });
  const [err, setErr] = useState('');

  useEffect(() => {
    setPage(1);
  }, [dataset, q]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`${API_BASE}/explore?dataset=${encodeURIComponent(dataset)}&q=${encodeURIComponent(q)}&page=${page}&page_size=25`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(setData)
        .catch((e) => setErr(`Gagal memuat arsip: ${e.message}`));
    }, 180);
    return () => clearTimeout(t);
  }, [dataset, q, page]);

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
            <input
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
            head={['NIM / Angk.', 'Mahasiswa', 'Judul TA', 'Pembimbing', 'Penguji', 'Thn Ujian', 'Roadmap']}
            rows={(data.items || []).map((r) => [
              <small><b>{r.nim || '—'}</b><br />Angk. {r.tahun_angkatan || '—'}</small>,
              r.nama_mahasiswa || '—',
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
          <div className="v71-page-links">
            <button type="button" className="btn soft small" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>‹ Prev</button>
            <button type="button" className="btn soft small" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next ›</button>
          </div>
        </div>
      </T4Card>
    </>
  );
}

export const TOPIC4_PAGES = ['tren-topik', 'cek-kemiripan', 'keselarasan-roadmap', 'dosen-penguji', 'arsip-ta'];

export function Topic4Pages({ d }) {
  const role = d.u?.role || '';
  const tabs = [
    ['cek-kemiripan', 'Cek Kemiripan Judul'],
    ['tren-topik', 'Tren Topik TA'],
    ['keselarasan-roadmap', 'Roadmap Penelitian'],
    ...(role !== 'mahasiswa'
      ? [
          ['dosen-penguji', 'Dosen & Penguji'],
          ['arsip-ta', 'Arsip Tugas Akhir'],
        ]
      : []),
  ];
  const bar = (
    <div className="v6-tabs v8-subtabs">
      {tabs.map(([k, lbl]) => (
        <a key={k} className={'btn ' + (d.page === k ? 'primary' : 'soft')} href={'/' + k}>
          {lbl}
        </a>
      ))}
    </div>
  );
  const page =
    d.page === 'tren-topik' ? <T4TrenPage /> :
    d.page === 'cek-kemiripan' ? <T4KemiripanPage initialTitle={d.query?.judul||""} csrf={d.csrf} role={role}/> :
    d.page === 'keselarasan-roadmap' ? <T4RoadmapPage role={role}/> :
    d.page === 'dosen-penguji' ? <T4DosenPage /> :
    d.page === 'arsip-ta' ? <T4ArsipPage /> : null;
  return page ? <>{bar}{page}</> : null;
}
