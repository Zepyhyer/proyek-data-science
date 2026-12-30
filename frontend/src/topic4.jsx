import React, { useEffect, useState } from 'react';

const API_BASE = '/api/topik4';

const pctFmt = (v) => (v == null || Number.isNaN(Number(v)) ? '—' : `${Number(v).toFixed(1)}%`);

function T4Banner({ title, sub }) {
  return (
    <section className="banner v7-banner v7-subhero">
      <div className="v7-banner-copy">
        <span className="eyebrow">TOPIK 4 · PEMETAAN &amp; KEMIRIPAN TA</span>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
    </section>
  );
}

function T4Stat({ label, value, color = 'blue', sub, onClick, active = false }) {
  const interactiveProps = onClick
    ? {
        role: 'button',
        tabIndex: 0,
        onClick,
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        },
        style: {
          cursor: 'pointer',
          outline: active ? '2px solid #2864bc' : undefined,
        },
        title: 'Klik untuk melihat daftar',
      }
    : {};
  return (
    <div className={`stat card v6-card v7-stat v7-stat-${color}`} {...interactiveProps}>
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
    <div className="table-scroll v71-table" tabIndex="0" role="region" aria-label="Tabel data Topik 4">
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

function T4TrenPage({ app }) {
  const [kk, setKk] = useState('ALL');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeCard, setActiveCard] = useState(null);
  const [tahunMode, setTahunMode] = useState('ujian');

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
  const angkatanSeries = data?.angkatan_series || [];
  const topics = data?.topics || [];
  const kkOpts = meta.kk_options || [{ kode: 'ALL', nama: 'Semua KK' }];
  const taBelumLulus = data?.ta_belum_lulus_list || [];
  const topikJenuhList = data?.topik_jenuh_list || [];
  const peluangList = data?.peluang_list || [];

  const goArsip = () => {
    if (app?.go) app.go('/arsip-ta');
    else window.location.href = '/arsip-ta';
  };
  const toggleCard = (key) => setActiveCard((prev) => (prev === key ? null : key));

  return (
    <>
      <T4Banner
        title="Tren Topik Tugas Akhir"
        sub="Pantau dinamika topik Tugas Akhir Teknik Informatika UHO, TA yang sedang berjalan, keselarasan roadmap, dan peluang riset baru."
      />
      <T4Error msg={err} />
      <div className="stats">
        <T4Stat
          label="Total Judul TA"
          value={loading ? '…' : kpi.total_ta ?? 0}
          color="blue"
          sub={`Dosen (NIP): ${kpi.total_dosen_nip ?? 0} · Klik ke Arsip TA`}
          onClick={goArsip}
        />
        <T4Stat
          label="TA Belum Lulus"
          value={loading ? '…' : kpi.ta_belum_lulus ?? 0}
          color="green"
          sub="Sementara dibuat · Klik lihat daftar"
          active={activeCard === 'belum_lulus'}
          onClick={() => toggleCard('belum_lulus')}
        />
        <T4Stat
          label="Topik Jenuh"
          value={loading ? '…' : kpi.topik_jenuh ?? 0}
          color="red"
          sub="Perlu variasi · Klik lihat daftar"
          active={activeCard === 'jenuh'}
          onClick={() => toggleCard('jenuh')}
        />
        <T4Stat
          label="Peluang Riset"
          value={loading ? '…' : kpi.peluang_riset ?? 0}
          color="gold"
          sub={`Selaras ${pctFmt(kpi.persen_selaras_roadmap ?? 0)} · Klik lihat daftar`}
          active={activeCard === 'peluang'}
          onClick={() => toggleCard('peluang')}
        />
      </div>

      {activeCard === 'belum_lulus' && (
        <T4Card
          title={`Daftar Tugas Akhir Sementara Dibuat / Belum Lulus (${taBelumLulus.length})`}
          sub="Tugas akhir dengan status Proposal, Skripsi, Tugas Akhir, Diterima, atau Diusulkan."
          action={<button type="button" className="btn soft small" onClick={() => setActiveCard(null)}>Tutup</button>}
        >
          <T4Table
            head={['#', 'Nama Mahasiswa', 'NIM / Angk.', 'Judul TA', 'Pembimbing', 'Status']}
            rows={taBelumLulus.map((r, idx) => [
              idx + 1,
              r.nama_mahasiswa || '—',
              <small><b>{r.nim || '—'}</b><br />Angk. {r.tahun_angkatan || '—'}</small>,
              <b>{r.judul}</b>,
              <small>{r.pembimbing || '—'}</small>,
              <span className="pill pending">{r.status_ta}</span>,
            ])}
          />
        </T4Card>
      )}

      {activeCard === 'jenuh' && (
        <T4Card
          title={`Daftar Topik Jenuh / Menurun (${topikJenuhList.length})`}
          sub="Klaster topik dengan tren menurun sehingga disarankan variasi objek atau metode."
          action={<button type="button" className="btn soft small" onClick={() => setActiveCard(null)}>Tutup</button>}
        >
          <T4Table
            head={['Kode', 'Nama Topik', 'Kata Kunci', 'TA', 'Status']}
            rows={topikJenuhList.map((t) => [
              <b>{t.kode_topik}</b>,
              t.nama_topik,
              <small>{t.kata_kunci}</small>,
              t.jumlah_ta,
              <span className="pill danger">{t.status_tren}</span>,
            ])}
          />
        </T4Card>
      )}

      {activeCard === 'peluang' && (
        <T4Card
          title={`Daftar Tema Peluang Riset Belum Terambil (${peluangList.length})`}
          sub="Tema prioritas roadmap yang belum memiliki Tugas Akhir (0 TA)."
          action={<button type="button" className="btn soft small" onClick={() => setActiveCard(null)}>Tutup</button>}
        >
          <T4Table
            head={['ID Tema', 'KK', 'Tema Prioritas', 'Publikasi', 'Status']}
            rows={peluangList.map((p) => [
              <b>{p.id_tema}</b>,
              p.kode_kk,
              p.tema_prioritas,
              p.jumlah_publikasi ?? 0,
              <span className="pill pending">{p.status_peluang}</span>,
            ])}
          />
        </T4Card>
      )}

      <T4Card
        title="Filter &amp; Distribusi TA per Tahun"
        sub="Pilih Kelompok Keahlian dan jenis tahun untuk menyaring ringkasan distribusi TA."
        action={
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn small ${tahunMode === 'ujian' ? 'primary' : 'soft'}`}
              onClick={() => setTahunMode('ujian')}
            >
              Tahun Ujian/Lulus
            </button>
            <button
              type="button"
              className={`btn small ${tahunMode === 'angkatan' ? 'primary' : 'soft'}`}
              onClick={() => setTahunMode('angkatan')}
            >
              Tahun Angkatan
            </button>
            <span style={{ opacity: 0.35 }}>|</span>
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
        {tahunMode === 'angkatan' ? (
          <T4Table
            head={['Tahun Angkatan', 'Total TA']}
            rows={angkatanSeries.map((t) => [t.angkatan, <b>{t.jumlah}</b>])}
          />
        ) : (
          <T4Table
            head={['Tahun Ujian/Lulus/Proposal', 'Total TA']}
            rows={trends.map((t) => [t.tahun, <b>{t.total}</b>])}
          />
        )}
      </T4Card>

      <T4Card
        title={`Ringkasan Klaster Topik (${topics.length})`}
        sub="Kata kunci utama, jumlah TA, nilai p-value, dan status tren tiap klaster."
      >
        <T4Table
          head={['Kode', 'Nama Topik', 'Kata Kunci', 'TA', 'p-val', 'Status']}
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

const statusPillClass = (statusOrCode) => {
  const s = String(statusOrCode || '').toLowerCase();
  if (s === 'high' || s === 'serupa' || s === 'periksa pembimbing') return 'danger';
  if (s === 'medium' || s === 'sedang' || s.includes('domain')) return 'pending';
  return 'success';
};

const htmlEscape = (v) =>
  String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function downloadSimilarityPdf(res, { isMahasiswa = false, displayName = '', studentNim = '' } = {}) {
  if (!res || !Array.isArray(res.hasil)) return;
  const tanggal = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const topScore = res.hasil.length ? Number(res.hasil[0].skor_utama || 0).toFixed(1) : '0.0';
  const rmStatus = res.roadmap_status || {};
  const rmMatches = (res.top_roadmap_matches || [])
    .map((m) => `#${m.nomor_urut} ${m.id_tema} (${m.skor_keselarasan}%)`)
    .join(' · ');
  const badgeColor = (s) => {
    const cls = statusPillClass(s);
    if (cls === 'danger') return '#b91c1c';
    if (cls === 'pending') return '#b45309';
    return '#15803d';
  };
  const badgeBg = (s) => {
    const cls = statusPillClass(s);
    if (cls === 'danger') return '#fee2e2';
    if (cls === 'pending') return '#fef3c7';
    return '#dcfce7';
  };

  const rowsHtml = res.hasil
    .map(
      (item, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${htmlEscape(item.nama_mahasiswa || item.nama || 'Belum terdata')}</td>
        <td style="white-space:nowrap;">${htmlEscape(item.nim || item.nim_mahasiswa || '—')}</td>
        <td style="text-align:center;white-space:nowrap;">A: ${htmlEscape(item.tahun_angkatan || '—')}<br/>L: ${htmlEscape(item.tahun_lulus || '—')}</td>
        <td><b>${htmlEscape(item.judul_ta || '-')}</b></td>
        <td style="text-align:center;font-weight:700;">${Number(item.skor_utama ?? 0).toFixed(1)}%</td>
        <td style="text-align:center;">
          <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;color:${badgeColor(item.status_code || item.status)};background:${badgeBg(item.status_code || item.status)};">
            ${htmlEscape(item.status || '-')}
          </span>
        </td>
      </tr>`
    )
    .join('');

  const mahasiswaMetaRows = isMahasiswa
    ? `
    <tr><td class="lbl">Nama Mahasiswa</td><td><b>${htmlEscape(displayName || 'Mahasiswa')}</b></td></tr>
    <tr><td class="lbl">NIM</td><td><b>${htmlEscape(studentNim || '—')}</b></td></tr>`
    : '';

  const catatanHtml = `
    <div style="margin-top:16px;padding:12px 14px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;">
      <h3 style="margin:0 0 8px;font-size:13px;color:#0f2a5c;">Catatan Hasil Pemeriksaan</h3>
      <p style="margin:0 0 6px;font-size:12px;line-height:1.5;">
        <b>1. Status Kemiripan Judul:</b>
        <span style="display:inline-block;padding:1px 7px;border-radius:999px;font-weight:700;color:${badgeColor(res.status_keseluruhan)};background:${badgeBg(res.status_keseluruhan)};">
          ${htmlEscape(res.status_keseluruhan || '-')}
        </span>
        — ${htmlEscape(res.ringkasan || '')}
        <br/><span style="color:#475569;">Ambang batas: Aman &lt; ${htmlEscape(res.ambang_domain)}% · Sedang ${htmlEscape(res.ambang_domain)}%–&lt;${htmlEscape(res.ambang_utama)}% · Serupa &ge; ${htmlEscape(res.ambang_utama)}%</span>
      </p>
      <p style="margin:0;font-size:12px;line-height:1.5;">
        <b>2. Kesesuaian Terhadap Roadmap TI UHO:</b> ${htmlEscape(rmStatus.label || '—')}
        <br/><span style="color:#475569;">Kelompok Keahlian: ${htmlEscape(rmStatus.kelompok_keahlian || '—')} · Skor: ${htmlEscape(rmStatus.skor_persen ?? 0)}%${rmMatches ? ' · Terdekat: ' + htmlEscape(rmMatches) : ''}</span>
      </p>
    </div>`;

  const pernyataanHtml = isMahasiswa
    ? `
    <div style="margin-top:16px;padding:14px 16px;border-left:4px solid #1d4ed8;background:#f8fafc;border:1px solid #cbd5e1;border-left-width:4px;">
      <h3 style="margin:0 0 8px;font-size:14px;color:#0f172a;">Pernyataan Pengajuan Judul Tugas Akhir</h3>
      <p style="margin:0 0 8px;font-size:12.5px;line-height:1.6;">
        Saya yang bertanda tangan di bawah ini, <b>${htmlEscape(displayName || 'Mahasiswa')}</b> (NIM: <b>${htmlEscape(studentNim || '—')}</b>),
        menyatakan bahwa rencana judul Tugas Akhir <b>&ldquo;${htmlEscape(res.judul_input || '')}&rdquo;</b> telah dilakukan pemeriksaan kemiripan awal
        terhadap arsip Tugas Akhir Program Studi Teknik Informatika Universitas Halu Oleo pada tanggal <b>${htmlEscape(tanggal)}</b>
        dengan hasil status <b>${htmlEscape(res.status_keseluruhan || '-')}</b> (tingkat kemiripan tertinggi <b>${htmlEscape(topScore)}%</b>).
      </p>
      <p style="margin:0;font-size:12.5px;line-height:1.6;">
        Daftar arsip Tugas Akhir pembanding di atas dilampirkan sebagai bahan pertimbangan dan arahan lebih lanjut kepada
        Dosen Pembimbing dalam proses pengajuan judul Tugas Akhir.
      </p>
      <div style="margin-top:24px;display:flex;justify-content:flex-end;">
        <div style="text-align:center;min-width:220px;font-size:12.5px;">
          <div>Kendari, ${htmlEscape(tanggal)}</div>
          <div>Mahasiswa Pengusul,</div>
          <div style="height:52px;"></div>
          <div style="font-weight:700;border-bottom:1px solid #0f172a;padding-bottom:2px;">${htmlEscape(displayName || '................................')}</div>
          <div style="margin-top:2px;">NIM. ${htmlEscape(studentNim || '........................')}</div>
        </div>
      </div>
    </div>`
    : '';

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Laporan Kemiripan Judul TA - TI UHO</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; font-size: 12px; }
    h1 { font-size: 18px; margin: 0 0 4px; color: #0f2a5c; }
    .sub { color: #475569; margin: 0 0 14px; font-size: 12px; }
    .meta { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    .meta td { padding: 5px 8px; border: 1px solid #cbd5e1; vertical-align: top; }
    .meta td.lbl { width: 180px; background: #f1f5f9; font-weight: 700; }
    table.list { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11px; }
    table.list th, table.list td { border: 1px solid #cbd5e1; padding: 6px; vertical-align: top; }
    table.list th { background: #1e40af; color: #ffffff; text-align: left; }
    .footer { margin-top: 14px; font-size: 10.5px; color: #64748b; }
  </style>
</head>
<body>
  <h1>Laporan Pemeriksaan Kemiripan Judul Tugas Akhir</h1>
  <p class="sub">Program Studi Teknik Informatika · Universitas Halu Oleo</p>
  <table class="meta">
    ${mahasiswaMetaRows}
    <tr><td class="lbl">Rencana Judul TA</td><td><b>${htmlEscape(res.judul_input || '')}</b></td></tr>
    <tr><td class="lbl">Tanggal Pemeriksaan</td><td>${htmlEscape(tanggal)}</td></tr>
    <tr>
      <td class="lbl">Status Kemiripan</td>
      <td>
        <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-weight:700;color:${badgeColor(res.status_keseluruhan)};background:${badgeBg(res.status_keseluruhan)};">
          ${htmlEscape(res.status_keseluruhan || '-')}
        </span>
        &nbsp; (Skor tertinggi: <b>${htmlEscape(topScore)}%</b>)
      </td>
    </tr>
    <tr><td class="lbl">Jumlah Pembanding</td><td>${res.hasil.length} Daftar yang Mirip</td></tr>
  </table>
  <h3 style="margin:12px 0 4px;font-size:13px;">Daftar Tugas Akhir yang Mirip</h3>
  <table class="list">
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">#</th>
        <th style="width:140px;">Nama Mahasiswa</th>
        <th style="width:92px;">NIM</th>
        <th style="width:70px;text-align:center;">Angk./Lulus</th>
        <th>Judul TA</th>
        <th style="width:72px;text-align:center;">Kemiripan</th>
        <th style="width:72px;text-align:center;">Status</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  ${catatanHtml}
  ${pernyataanHtml}
  <p class="footer">Dokumen ini dihasilkan oleh Sistem Monitoring &amp; Pemetaan TA Teknik Informatika UHO. Gunakan menu cetak browser &rarr; <b>Save as PDF</b> untuk menyimpan sebagai berkas PDF.</p>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) {
    window.alert('Popup diblokir oleh browser. Izinkan popup untuk menyimpan laporan PDF.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

function T4KemiripanPage({ user, displayName, studentNim }) {
  const [judul, setJudul] = useState('');
  const [abstrak, setAbstrak] = useState('');
  const [peminatan, setPeminatan] = useState('AUTO');
  const [topK, setTopK] = useState(5);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState(null);
  const [totalArsip, setTotalArsip] = useState(null);

  useEffect(() => {
    fetch(`${API_BASE}/health`)
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => {
        if (h?.counts?.ta != null) setTotalArsip(h.counts.ta);
      })
      .catch(() => {});
  }, []);

  const isMahasiswa = user?.role === 'mahasiswa';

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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          judul: judul.trim(),
          abstrak: abstrak.trim(),
          peminatan,
          top_k: topK,
        }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setRes(await r.json());
    } catch (ex) {
      setErr(`Gagal memeriksa kemiripan: ${ex.message}`);
    } finally {
      setBusy(false);
    }
  };

  const rek = res?.rekomendasi || {};
  const arsipCount = res?.total_arsip_ta ?? totalArsip;
  const isAman = String(res?.status_keseluruhan || '').toLowerCase() === 'aman';
  const canDownloadPdf = Boolean(res?.hasil?.length) && (!isMahasiswa || isAman);

  return (
    <>
      <T4Banner
        title="Cek Kemiripan Judul TA"
        sub={`Bandingkan rencana judul TA terhadap ${arsipCount != null ? `${arsipCount} ` : ''}arsip TA TI UHO dan periksa keselarasan terhadap roadmap penelitian.`}
      />
      <T4Error msg={err} />

      <T4Card
        title="Uji Rencana Judul Baru"
        sub="Pemeriksaan awal kemiripan judul dan keselarasan roadmap."
      >
        <form className="form-stack" onSubmit={submit}>
          <label>
            Rencana Judul Tugas Akhir *
            <textarea
              rows="2"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Masukkan judul tugas akhir"
              style={{ resize: 'vertical' }}
              required
            />
          </label>
          <label>
            Peminatan / Kelompok Keahlian
            <select value={peminatan} onChange={(e) => setPeminatan(e.target.value)} aria-label="Pilih Peminatan">
              <option value="AUTO">Otomatis (Deteksi dari Judul)</option>
              <option value="KBJ">KBJ — Komputasi Berbasis Jaringan</option>
              <option value="KCV">KCV — Komputasi Cerdas dan Visualisasi</option>
              <option value="RPL">RPL — Rekayasa Perangkat Lunak</option>
            </select>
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
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end' }}>
            <select value={topK} onChange={(e) => setTopK(Number(e.target.value))} aria-label="Jumlah pembanding">
              <option value={5}>5 Daftar yang Mirip</option>
              <option value={10}>10 Daftar yang Mirip</option>
              <option value={15}>15 Daftar yang Mirip</option>
            </select>
            <button className="btn primary" disabled={busy}>
              {busy ? 'Memeriksa…' : 'Periksa Kemiripan'}
            </button>
          </div>
        </form>
      </T4Card>

      {res && (
        <>
          <T4Card
            title={`${res.hasil?.length || 0} Daftar yang Mirip`}
            sub={
              isMahasiswa
                ? isAman
                  ? 'Status judul Aman. Unduhan PDF sudah mencakup daftar judul TA yang mirip, catatan status & roadmap, serta surat pernyataan pengajuan judul.'
                  : `Status judul saat ini "${res.status_keseluruhan}". Mahasiswa hanya dapat mengunduh PDF pengajuan jika status keseluruhan Aman.`
                : 'Unduhan PDF berisi daftar judul TA yang mirip lengkap beserta nama mahasiswa, NIM, angkatan, catatan status, dan kesesuaian roadmap.'
            }
            action={
              <button
                type="button"
                className="btn primary small"
                onClick={() => downloadSimilarityPdf(res, { isMahasiswa, displayName, studentNim })}
                disabled={!canDownloadPdf}
                title={
                  isMahasiswa && !isAman
                    ? 'Unduhan PDF hanya tersedia jika status kemiripan judul Aman'
                    : undefined
                }
              >
                {isMahasiswa ? 'Download Daftar TA & Pernyataan (PDF)' : 'Download Daftar TA (PDF)'}
              </button>
            }
          >
            <T4Table
              head={['#', 'Nama Mahasiswa', 'NIM', 'Angk. / Lulus', 'Judul TA', 'Kemiripan', 'Status']}
              rows={(res.hasil || []).map((item, idx) => [
                idx + 1,
                item.nama_mahasiswa || item.nama || 'Belum terdata',
                item.nim || item.nim_mahasiswa || '—',
                <small>A: {item.tahun_angkatan || '—'}<br />L: {item.tahun_lulus || '—'}</small>,
                <b>{item.judul_ta}</b>,
                <b>{Number(item.skor_utama).toFixed(1)}%</b>,
                <span className={`pill ${statusPillClass(item.status_code || item.status)}`}>
                  {item.status}
                </span>,
              ])}
            />
          </T4Card>

          <T4Card
            title="Rekomendasi Pengembangan Judul"
            sub={`Peminatan: ${rek.peminatan_terdeteksi || 'Umum'} · Saran bagian judul yang bisa ditambahkan, alternatif metode sesuai peminatan, dan tema roadmap terbuka.`}
          >
            <div className="two-col">
              <div>
                <h4 style={{ margin: '0 0 8px' }}>Bagian yang Bisa Ditambahkan / Dibedakan</h4>
                <ul style={{ margin: 0, paddingLeft: '18px' }}>
                  {(rek.bagian_belum_ada || []).map((item, idx) => (
                    <li key={idx} style={{ marginBottom: '6px' }}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 style={{ margin: '0 0 8px' }}>Alternatif Metode yang Belum Dipakai</h4>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  {(rek.metode_belum_dipakai || []).length ? (
                    rek.metode_belum_dipakai.map((m, idx) => (
                      <span key={idx} className="pill pending">{m}</span>
                    ))
                  ) : (
                    <small>Belum ada saran metode tambahan.</small>
                  )}
                </div>
                {(rek.tema_roadmap_belum_terambil || []).length > 0 && (
                  <>
                    <h4 style={{ margin: '8px 0 6px' }}>Tema Roadmap Belum Terambil (0 TA)</h4>
                    <ul style={{ margin: 0, paddingLeft: '18px' }}>
                      {rek.tema_roadmap_belum_terambil.map((t, idx) => (
                        <li key={idx} style={{ marginBottom: '4px' }}>
                          <b>{t.id_tema}</b> ({t.kode_kk}) — {t.tema_prioritas}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </div>
          </T4Card>
        </>
      )}
    </>
  );
}

function T4RoadmapPage() {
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
          head={['No', 'ID / KK', 'Tema Riset Prioritas', 'TA', 'Publikasi', 'Status', 'Dosen Selaras']}
          rows={themes.map((t) => [
            `#${t.nomor_urut}`,
            <b>{t.id_tema}<br /><small>{t.kode_kk}</small></b>,
            t.tema_prioritas,
            t.jumlah_ta,
            t.jumlah_publikasi,
            <span className={`pill ${t.jumlah_ta === 0 ? 'pending' : 'success'}`}>{t.status_peluang}</span>,
            <small>
              {(t.dosen_selaras || [])
                .slice(0, 3)
                .map((d) => {
                  const info = [
                    d.jumlah_publikasi > 0 ? `${d.jumlah_publikasi} pub` : null,
                    d.jumlah_ta_terkait > 0 ? `${d.jumlah_ta_terkait} TA` : null,
                  ]
                    .filter(Boolean)
                    .join(', ');
                  return `${d.nama_dosen} (${info || '0'})`;
                })
                .join('; ') || '—'}
            </small>,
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
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan daftar dosen">
              <option value="menguji">Urutkan: Menguji Terbanyak</option>
              <option value="publikasi">Urutkan: Publikasi Terbanyak</option>
              <option value="sinta_3yr">Urutkan: Skor SINTA 3 Tahun Tertinggi</option>
            </select>
            <input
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

function T4ArsipPage() {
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
        title={`Eksplorasi Dataset (${data.total || 0} baris)`}
        action={
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[['ta', 'Riwayat TA'], ['publikasi', 'Publikasi Dosen'], ['roadmap', 'Roadmap']].map(([k, l]) => (
              <button key={k} type="button" className={`btn small ${dataset === k ? 'primary' : 'soft'}`} onClick={() => setDataset(k)}>
                {l}
              </button>
            ))}
            {dataset === 'ta' && (
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Urutkan riwayat TA">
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

export function Topic4Pages({ d, app }) {
  if (d.page === 'tren-topik') return <T4TrenPage app={app} />;
  if (d.page === 'cek-kemiripan') {
    return (
      <T4KemiripanPage
        user={d.u}
        displayName={d.display_name}
        studentNim={d.s?.NIM || d.u?.ref || d.u?.login || ''}
      />
    );
  }
  if (d.page === 'keselarasan-roadmap') return <T4RoadmapPage />;
  if (d.page === 'dosen-penguji') return <T4DosenPage />;
  if (d.page === 'arsip-ta') return <T4ArsipPage />;
  return null;
}
