import React, { useEffect, useState } from 'react';
import { API_BASE, T4Banner, T4Card, T4Error, T4Stat, T4Table, pctFmt } from './T4Primitives.jsx';

export function T4TrenPage() {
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

export function T4KemiripanPage({initialTitle="",csrf="",role=""}) {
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
              name="judul"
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
              name="abstrak"
              rows="3"
              value={abstrak}
              onChange={(e) => setAbstrak(e.target.value)}
              placeholder="Tambahkan deskripsi objek penelitian atau metode jika tersedia…"
            />
          </label>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="portal-similarity-actions">
              <select name="top_k" value={topK} onChange={(e) => setTopK(Number(e.target.value))} aria-label="Jumlah pembanding">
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

export function T4RoadmapPage({role=""}) {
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
