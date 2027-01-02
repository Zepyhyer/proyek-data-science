import React from 'react';
import { Brand, Card, Form, Icon } from '../../components/CommonUI.jsx';
import { StyledSelect } from '../../components/StyledSelect.jsx';

const MINAT_CHIPS = [
  'Web Development',
  'Mobile App',
  'Machine Learning / AI',
  'Data Science',
  'UI/UX Design',
  'Cyber Security',
  'Jaringan Komputer',
  'IoT / Robotika',
  'Game Development',
  'Desain Grafis',
  'Fotografi & Videografi',
  'Public Speaking',
  'Kewirausahaan',
  'Organisasi & Kepemimpinan',
  'Karya Tulis Ilmiah',
];

function computeAvgIps(semesters, count) {
  const vals = [];
  for (let i = 0; i < count; i++) {
    const s = semesters[i];
    if (!s || s.status !== 'aktif') continue;
    const n = parseFloat(String(s.ips || '').replace(',', '.'));
    if (Number.isFinite(n) && n >= 0 && n <= 4) vals.push(n);
  }
  if (!vals.length) return { avg: '', min: null, max: null, count: 0 };
  const avg = (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2);
  return { avg, min: Math.min(...vals), max: Math.max(...vals), count: vals.length };
}

export function OnboardingView({ app, d, standalone = false }) {
  const ob = d.onboarding || {};
  const policy = ob.policy || {};
  const opts = ob.options || {};
  const init = ob.initial || {};
  const reqSems = Number(policy.required_semesters || 0);
  const isMaba = Boolean(policy.is_maba);
  const needSem4 = Boolean(policy.need_sem4_summary);
  const completedBefore = Boolean(ob.status?.completed);

  const [form, setForm] = React.useState(() => ({
    jenis_kelamin: init.jenis_kelamin || '',
    agama: init.agama || '',
    asal_daerah: init.asal_daerah || '',
    jalur_masuk: init.jalur_masuk || '',
    golongan_ukt: init.golongan_ukt || '',
    no_hp: init.no_hp || '',
    email: init.email || '',
    tempat_lahir: init.tempat_lahir || '',
    tanggal_lahir: init.tanggal_lahir || '',
    alamat_domisili: init.alamat_domisili || '',
    semesters: (init.semesters || [1, 2, 3, 4].map(i => ({ index: i, status: i <= reqSems ? 'aktif' : '', ips: '' }))).map(s => ({ ...s })),
    ipk_sem4: init.ipk_sem4 || '',
    ipk_terakhir_tersedia: init.ipk_terakhir_tersedia || '',
    sks_kumulatif_sem4: init.sks_kumulatif_sem4 || '',
    jml_mk_mengulang: init.jml_mk_mengulang ?? '0',
    keyword_minat: init.keyword_minat || '',
    minat_sma: init.minat_sma || '',
    pengalaman_kuliah: init.pengalaman_kuliah || '',
    prestasi_sma: init.prestasi_sma || '',
  }));
  const [ipkManual, setIpkManual] = React.useState(Boolean(init.ipk_sem4 || init.ipk_terakhir_tersedia));
  const [localErr, setLocalErr] = React.useState('');
  const footerErrRef = React.useRef(null);

  const avgInfo = React.useMemo(() => computeAvgIps(form.semesters, reqSems), [form.semesters, reqSems]);
  const allCuti = reqSems > 0 && form.semesters.slice(0, reqSems).every(s => s.status === 'cuti');
  const asalOptions = React.useMemo(
    () =>
      (opts.asal_daerah || []).map(item =>
        item && typeof item === 'object'
          ? { value: item.nama || '', label: item.nama || '', sub: item.provinsi || '' }
          : { value: String(item), label: String(item), sub: '' }
      ),
    [opts.asal_daerah]
  );

  const fail = msg => {
    setLocalErr(msg);
    setTimeout(() => footerErrRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 30);
  };

  const setVal = (k, v) => {
    setForm(prev => ({ ...prev, [k]: v }));
    setLocalErr('');
  };

  const setSemField = (idx, field, value) => {
    setForm(prev => {
      const nextSems = prev.semesters.map((s, i) => {
        if (i !== idx) return s;
        if (field === 'status' && value === 'cuti') return { ...s, status: 'cuti', ips: '' };
        return { ...s, [field]: value };
      });
      const calc = computeAvgIps(nextSems, reqSems);
      const next = { ...prev, semesters: nextSems };
      if (calc.avg) {
        const curIpk = parseFloat(String(needSem4 ? prev.ipk_sem4 : prev.ipk_terakhir_tersedia).replace(',', '.'));
        const outOfRange =
          !Number.isFinite(curIpk) ||
          (calc.min != null && calc.max != null && (curIpk < calc.min - 0.05 || curIpk > calc.max + 0.05));
        if (!ipkManual || outOfRange) {
          if (needSem4) next.ipk_sem4 = calc.avg;
          else next.ipk_terakhir_tersedia = calc.avg;
        }
      }
      return next;
    });
    setLocalErr('');
  };

  const toggleChip = chip => {
    setForm(prev => {
      const cur = String(prev.keyword_minat || '').trim();
      const parts = cur ? cur.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean) : [];
      const exists = parts.some(p => p.toLowerCase() === chip.toLowerCase());
      const nextParts = exists ? parts.filter(p => p.toLowerCase() !== chip.toLowerCase()) : [...parts, chip];
      return { ...prev, keyword_minat: nextParts.join(', ') };
    });
    setLocalErr('');
  };

  const handleSubmit = e => {
    e.preventDefault();
    setLocalErr('');
    if (!form.jenis_kelamin) return fail('Pilih jenis kelamin terlebih dahulu.');
    if (!form.agama) return fail('Pilih agama terlebih dahulu.');
    if (form.asal_daerah.trim().length < 2) return fail('Asal daerah wajib diisi.');
    if (!form.jalur_masuk) return fail('Pilih jalur masuk terlebih dahulu.');
    if (!form.golongan_ukt) return fail('Pilih golongan UKT terlebih dahulu.');
    if (!/^[0-9+\-\s()]{8,25}$/.test(form.no_hp.trim())) return fail('Masukkan No. HP / WhatsApp yang valid (8–25 angka).');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return fail('Masukkan alamat email aktif yang valid.');
    if (reqSems > 0) {
      for (let i = 0; i < reqSems; i++) {
        const s = form.semesters[i];
        if (s.status === 'aktif') {
          const n = parseFloat(String(s.ips || '').replace(',', '.'));
          if (!Number.isFinite(n) || n < 0 || n > 4) {
            return fail(`IPS Semester ${i + 1} wajib diisi dengan angka 0,00 – 4,00.`);
          }
        }
      }
      if (needSem4 && !allCuti) {
        const ipk4 = parseFloat(String(form.ipk_sem4 || avgInfo.avg || '').replace(',', '.'));
        if (!Number.isFinite(ipk4) || ipk4 < 0 || ipk4 > 4) {
          return fail('IPK Semester 4 wajib diisi dengan angka 0,00 – 4,00.');
        }
        if (avgInfo.min != null && avgInfo.max != null && (ipk4 < avgInfo.min - 0.05 || ipk4 > avgInfo.max + 0.05)) {
          return fail(`IPK Semester 4 (${ipk4.toFixed(2)}) harus berada di antara IPS semester aktif (${avgInfo.min.toFixed(2)} – ${avgInfo.max.toFixed(2)}).`);
        }
        const sks = Number(String(form.sks_kumulatif_sem4).replace(',', '.'));
        if (String(form.sks_kumulatif_sem4).trim() === '' || !Number.isInteger(sks) || sks < 0 || sks > 96) {
          return fail('SKS kumulatif semester 4 wajib diisi (bilangan bulat 0 – 96).');
        }
      }
    }
    if (form.keyword_minat.trim().length < 3) {
      return fail('Tuliskan atau pilih minimal satu minat / bakat Anda.');
    }

    const fd = new FormData();
    fd.append('csrf', d.csrf || '');
    fd.append('jenis_kelamin', form.jenis_kelamin);
    fd.append('agama', form.agama);
    fd.append('asal_daerah', form.asal_daerah.trim());
    fd.append('jalur_masuk', form.jalur_masuk);
    fd.append('golongan_ukt', form.golongan_ukt);
    fd.append('no_hp', form.no_hp.trim());
    fd.append('email', form.email.trim());
    fd.append('tempat_lahir', form.tempat_lahir.trim());
    fd.append('tanggal_lahir', form.tanggal_lahir.trim());
    fd.append('alamat_domisili', form.alamat_domisili.trim());
    for (let i = 0; i < 4; i++) {
      const s = form.semesters[i] || { status: '', ips: '' };
      fd.append(`status_sem${i + 1}`, i < reqSems ? (s.status || 'aktif') : '');
      fd.append(`ips_sem${i + 1}`, i < reqSems && s.status === 'aktif' ? String(s.ips || '').replace(',', '.') : '');
    }
    fd.append('ipk_sem4', needSem4 && !allCuti ? String(form.ipk_sem4 || avgInfo.avg || '').replace(',', '.') : '');
    fd.append('ipk_terakhir_tersedia', !needSem4 && reqSems > 0 ? String(form.ipk_terakhir_tersedia || avgInfo.avg || '').replace(',', '.') : '');
    fd.append(
      'sks_kumulatif_sem4',
      needSem4 ? (allCuti ? '0' : String(Math.round(Number(String(form.sks_kumulatif_sem4).replace(',', '.'))))) : ''
    );
    fd.append(
      'jml_mk_mengulang',
      reqSems > 0 ? (allCuti ? '0' : String(Math.round(Number(String(form.jml_mk_mengulang || '0').replace(',', '.')) || 0))) : '0'
    );
    fd.append('keyword_minat', form.keyword_minat.trim());
    fd.append('minat_sma', form.minat_sma.trim());
    fd.append('pengalaman_kuliah', form.pengalaman_kuliah.trim());
    fd.append('prestasi_sma', form.prestasi_sma.trim());
    app.submit('/lengkapi-data', fd);
  };

  const errMsg = localErr || app?.state?.error || '';
  const selectedChips = new Set(
    String(form.keyword_minat || '')
      .split(/[,;\n]+/)
      .map(x => x.trim().toLowerCase())
      .filter(Boolean)
  );

  const formBody = (
    <div className="v8-onb-wrap">
      <div className="v8-onb-hero">
        <div className="v8-onb-hero-top">
          {standalone ? <Brand /> : <span className="eyebrow">BIODATA &amp; KELENGKAPAN AKADEMIK</span>}
          <div className="inline-form">
            {completedBefore && (
              <a className="btn soft small" href="/dashboard">
                Kembali ke Beranda
              </a>
            )}
            {standalone && (
              <Form app={app} d={d} action="/logout">
                <button className="btn soft small"><Icon name="logout" /> Keluar</button>
              </Form>
            )}
          </div>
        </div>
        <div className="v8-onb-ident">
          <div>
            <h1>Lengkapi Data Diri Mahasiswa</h1>
            <p>
              Sebelum menggunakan seluruh layanan akademik, lengkapi biodata, riwayat IPK sesuai angkatan, serta minat &amp; bakat Anda agar seluruh fitur (Prediksi Kelulusan, Penasihat Akademik, Minat &amp; Prestasi, dan Tugas Akhir) terhubung akurat.
            </p>
          </div>
          <div className="v8-onb-badge-card">
            <small>Identitas Otomatis dari NIM</small>
            <strong>{ob.nama || d.display_name}</strong>
            <div className="v8-onb-pills">
              <span className="pill success">{ob.nim || d.u?.ref}</span>
              <span className="pill pending">Angkatan {policy.angkatan || '—'}</span>
              <span className="pill">{policy.semester_label || 'Mahasiswa Aktif'}</span>
            </div>
            {ob.advisor && <small className="v8-onb-pa">Dosen PA: <b>{ob.advisor}</b></small>}
          </div>
        </div>
        <div className="v8-onb-steps" aria-hidden="true">
          <div className="is-done"><span>1</span><b>Data Diri</b></div>
          <div className="is-done"><span>2</span><b>{isMaba ? 'Status Maba' : 'Riwayat IPK'}</b></div>
          <div className="is-done"><span>3</span><b>Minat &amp; Bakat</b></div>
        </div>
      </div>

      {d.flash && <div className="flash" role="status">{d.flash}</div>}
      {errMsg && <div className="error" role="alert">{errMsg}</div>}

      <form className="v8-onb-form" onSubmit={handleSubmit} noValidate>
        <Card
          title="1. Data Diri Mahasiswa"
          sub="Lengkapi identitas diri, asal daerah, agama, jalur masuk, dan kontak WhatsApp aktif Anda."
        >
          <div className="v8-onb-grid">
            <div className="v8-onb-field">
              <span>Jenis Kelamin <em className="red-text">*</em></span>
              <StyledSelect
                value={form.jenis_kelamin}
                options={[
                  { value: 'L', label: 'Laki-laki (L)' },
                  { value: 'P', label: 'Perempuan (P)' },
                ]}
                onChange={v => setVal('jenis_kelamin', v)}
                variant="form"
                placeholder="Pilih jenis kelamin…"
                menuTitle="Pilih Jenis Kelamin"
                ariaLabel="Jenis Kelamin"
              />
            </div>

            <div className="v8-onb-field">
              <span>Agama <em className="red-text">*</em></span>
              <StyledSelect
                value={form.agama}
                options={(opts.agama || ['Islam', 'Kristen Protestan', 'Katolik', 'Hindu', 'Buddha', 'Konghucu', 'Lainnya']).map(a => ({ value: a, label: a }))}
                onChange={v => setVal('agama', v)}
                variant="form"
                placeholder="Pilih agama…"
                menuTitle="Pilih Agama"
                ariaLabel="Agama"
              />
            </div>

            <div className="v8-onb-field">
              <span>Asal Daerah (Kabupaten / Kota) <em className="red-text">*</em></span>
              <StyledSelect
                value={form.asal_daerah}
                options={asalOptions}
                onChange={v => setVal('asal_daerah', v)}
                variant="form"
                searchable
                wide
                placeholder="Pilih kabupaten / kota asal…"
                menuTitle="Pilih Asal Daerah (Seluruh Indonesia)"
                searchPlaceholder="Cari kab./kota atau provinsi…"
                ariaLabel="Asal Daerah"
              />
            </div>

            <div className="v8-onb-field">
              <span>Jalur Masuk <em className="red-text">*</em></span>
              <StyledSelect
                value={form.jalur_masuk}
                options={(opts.jalur_masuk || ['SNBP', 'SNBT', 'Mandiri']).map(j => ({ value: j, label: j }))}
                onChange={v => setVal('jalur_masuk', v)}
                variant="form"
                placeholder="Pilih jalur masuk…"
                menuTitle="Pilih Jalur Masuk"
                ariaLabel="Jalur Masuk"
              />
            </div>

            <div className="v8-onb-field">
              <span>Golongan UKT <em className="red-text">*</em></span>
              <StyledSelect
                value={form.golongan_ukt}
                options={(opts.golongan_ukt || ['UKT-1', 'UKT-2', 'UKT-3', 'UKT-4', 'UKT-5', 'UKT-6', 'UKT-7', 'UKT-8', 'KIP-Kuliah']).map(u => ({ value: u, label: u }))}
                onChange={v => setVal('golongan_ukt', v)}
                variant="form"
                searchable
                placeholder="Pilih golongan UKT…"
                menuTitle="Pilih Golongan UKT"
                searchPlaceholder="Cari golongan UKT…"
                ariaLabel="Golongan UKT"
              />
            </div>

            <label className="v8-onb-field">
              <span>No. HP / WhatsApp Aktif <em className="red-text">*</em></span>
              <input
                name="no_hp"
                type="tel"
                inputMode="tel"
                value={form.no_hp}
                onChange={e => setVal('no_hp', e.target.value)}
                maxLength={25}
                placeholder="08xxxxxxxxxx"
                required
              />
            </label>

            <label className="v8-onb-field">
              <span>Email Aktif <em className="red-text">*</em></span>
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={e => setVal('email', e.target.value)}
                maxLength={160}
                placeholder="nama@email.com"
                required
              />
            </label>

            <label className="v8-onb-field">
              <span>Tempat Lahir <small className="muted">(opsional)</small></span>
              <input
                name="tempat_lahir"
                value={form.tempat_lahir}
                onChange={e => setVal('tempat_lahir', e.target.value)}
                maxLength={100}
                placeholder="Contoh: Kendari"
              />
            </label>

            <label className="v8-onb-field">
              <span>Tanggal Lahir <small className="muted">(opsional)</small></span>
              <input
                name="tanggal_lahir"
                type="date"
                value={form.tanggal_lahir}
                onChange={e => setVal('tanggal_lahir', e.target.value)}
              />
            </label>

            <label className="v8-onb-field v8-onb-span2">
              <span>Alamat Domisili Saat Ini <small className="muted">(opsional)</small></span>
              <input
                name="alamat_domisili"
                value={form.alamat_domisili}
                onChange={e => setVal('alamat_domisili', e.target.value)}
                maxLength={250}
                placeholder="Alamat tempat tinggal / kos di Kendari"
              />
            </label>
          </div>
        </Card>

        <Card
          title="2. Riwayat Akademik & IPK"
          sub={
            isMaba
              ? `Terdeteksi dari NIM (${ob.nim}) sebagai Mahasiswa Baru Angkatan ${policy.angkatan} (Semester 1).`
              : needSem4
                ? `Angkatan ${policy.angkatan} (Semester ${policy.semester_berjalan}). Lengkapi riwayat IPS Semester 1 sampai 4, IPK Semester 4, SKS Kumulatif, dan MK Mengulang agar selaras dengan Prediksi Kelulusan.`
                : `Angkatan ${policy.angkatan} (Semester ${policy.semester_berjalan}). Lengkapi riwayat IPS Semester 1 sampai ${reqSems} dan IPK terkini Anda.`
          }
        >
          {isMaba ? (
            <div className="v8-onb-maba-note">
              <Icon name="cap" />
              <div>
                <b>Mahasiswa Baru Angkatan {policy.angkatan}</b>
                <p>
                  Karena NIM Anda menunjukkan angkatan {policy.angkatan} (Semester 1 berjalan), riwayat IPS/IPK semester sebelumnya belum diperlukan. Anda bisa langsung melengkapi bagian Minat &amp; Bakat di bawah.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className={'v8-onb-sem-grid' + (reqSems === 2 ? ' is-two' : '')}>
                {form.semesters.slice(0, reqSems).map((sem, idx) => {
                  const isCuti = sem.status === 'cuti';
                  return (
                    <div key={sem.index} className={'v8-onb-sem-card' + (isCuti ? ' is-cuti' : '')}>
                      <b>Semester {sem.index}</b>
                      <div className="v8-onb-field">
                        <span>Status</span>
                        <StyledSelect
                          value={sem.status || 'aktif'}
                          options={[
                            { value: 'aktif', label: 'Aktif' },
                            { value: 'cuti', label: 'Cuti' },
                          ]}
                          onChange={v => setSemField(idx, 'status', v)}
                          variant="form"
                          menuTitle={`Status Semester ${sem.index}`}
                          ariaLabel={`Status Semester ${sem.index}`}
                          dotColors={{ aktif: '#10b981', cuti: '#f59e0b' }}
                        />
                      </div>
                      <label className="v8-onb-field">
                        <span>IPS Semester {sem.index} {!isCuti && <em className="red-text">*</em>}</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="4"
                          disabled={isCuti}
                          value={isCuti ? '' : sem.ips}
                          onChange={e => setSemField(idx, 'ips', e.target.value)}
                          placeholder={isCuti ? 'Cuti' : '0.00 – 4.00'}
                          required={!isCuti}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>

              <div className="v8-onb-grid" style={{ marginTop: 16 }}>
                {needSem4 ? (
                  <>
                    <label className="v8-onb-field">
                      <span>IPK Semester 4 {!allCuti && <em className="red-text">*</em>}</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="4"
                        disabled={allCuti}
                        value={allCuti ? '' : form.ipk_sem4}
                        onChange={e => {
                          setIpkManual(true);
                          setVal('ipk_sem4', e.target.value);
                        }}
                        placeholder={avgInfo.avg || '0.00 – 4.00'}
                        required={!allCuti}
                      />
                      <small className="muted">
                        {avgInfo.min != null
                          ? `Rata-rata IPS aktif: ${avgInfo.avg} (rentang valid ${avgInfo.min.toFixed(2)} – ${avgInfo.max.toFixed(2)}).`
                          : 'Terisi otomatis saat Anda mengisi IPS semester aktif.'}
                      </small>
                    </label>
                    <label className="v8-onb-field">
                      <span>SKS Kumulatif s.d. Semester 4 {!allCuti && <em className="red-text">*</em>}</span>
                      <input
                        type="number"
                        min="0"
                        max="96"
                        disabled={allCuti}
                        value={allCuti ? '0' : form.sks_kumulatif_sem4}
                        onChange={e => setVal('sks_kumulatif_sem4', e.target.value)}
                        placeholder="Contoh: 84"
                        required={!allCuti}
                      />
                      <small className="muted">Total SKS lulus hingga akhir semester 4 (0 – 96 SKS).</small>
                    </label>
                    <label className="v8-onb-field">
                      <span>Jumlah Mata Kuliah Mengulang</span>
                      <input
                        type="number"
                        min="0"
                        max="33"
                        disabled={allCuti}
                        value={allCuti ? '0' : form.jml_mk_mengulang}
                        onChange={e => setVal('jml_mk_mengulang', e.target.value)}
                        placeholder="0"
                      />
                      <small className="muted">Isi 0 jika belum pernah mengulang mata kuliah.</small>
                    </label>
                  </>
                ) : (
                  <>
                    <label className="v8-onb-field">
                      <span>IPK Terkini (s.d. Semester {reqSems})</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="4"
                        disabled={allCuti}
                        value={allCuti ? '' : form.ipk_terakhir_tersedia}
                        onChange={e => {
                          setIpkManual(true);
                          setVal('ipk_terakhir_tersedia', e.target.value);
                        }}
                        placeholder={avgInfo.avg || '0.00 – 4.00'}
                      />
                      <small className="muted">
                        {avgInfo.avg
                          ? `Rata-rata otomatis: ${avgInfo.avg}.`
                          : `Terisi otomatis dari IPS semester ${reqSems > 1 ? `1–${reqSems}` : '1'}.`}
                      </small>
                    </label>
                    <label className="v8-onb-field">
                      <span>Jumlah Mata Kuliah Mengulang</span>
                      <input
                        type="number"
                        min="0"
                        max="33"
                        disabled={allCuti}
                        value={allCuti ? '0' : form.jml_mk_mengulang}
                        onChange={e => setVal('jml_mk_mengulang', e.target.value)}
                        placeholder="0"
                      />
                    </label>
                  </>
                )}
              </div>
            </>
          )}
        </Card>

        <Card
          title="3. Minat, Bakat & Pengalaman"
          sub="Data ini langsung terhubung ke modul Pemetaan Minat & Prestasi untuk rekomendasi lomba, UKM, organisasi, dan Penasihat Akademik."
        >
          <div className="v8-onb-chips-wrap">
            <small className="muted">Pilihan cepat (klik untuk menambahkan atau menghapus):</small>
            <div className="v8-onb-chips">
              {MINAT_CHIPS.map(chip => {
                const active = selectedChips.has(chip.toLowerCase());
                return (
                  <button
                    key={chip}
                    type="button"
                    className={'v8-onb-chip' + (active ? ' is-active' : '')}
                    onClick={() => toggleChip(chip)}
                  >
                    {active ? '✓ ' : '+ '}{chip}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="v8-onb-grid">
            <label className="v8-onb-field v8-onb-span2">
              <span>Minat, Bakat, Keahlian &amp; Hobi <em className="red-text">*</em></span>
              <textarea
                name="keyword_minat"
                rows={3}
                maxLength={3000}
                value={form.keyword_minat}
                onChange={e => setVal('keyword_minat', e.target.value)}
                placeholder="Tuliskan minat, keahlian, hobi, atau bidang yang diminati (mis. Python, Web Development, UI/UX, Machine Learning, Kewirausahaan, Fotografi)…"
                required
              />
            </label>

            <label className="v8-onb-field">
              <span>Minat / Ekstrakurikuler Saat SMA <small className="muted">(opsional)</small></span>
              <input
                name="minat_sma"
                value={form.minat_sma}
                onChange={e => setVal('minat_sma', e.target.value)}
                maxLength={1000}
                placeholder="Contoh: Olimpiade Komputer, OSIS, Paskibra, Desain"
              />
            </label>

            <label className="v8-onb-field">
              <span>Prestasi Saat SMA / Sebelumnya <small className="muted">(opsional)</small></span>
              <input
                name="prestasi_sma"
                value={form.prestasi_sma}
                onChange={e => setVal('prestasi_sma', e.target.value)}
                maxLength={2000}
                placeholder="Contoh: Juara 2 LKS Web Technology Provinsi (kosongkan jika belum ada)"
              />
            </label>

            {!isMaba && (
              <label className="v8-onb-field v8-onb-span2">
                <span>Pengalaman Organisasi / Proyek Selama Kuliah <small className="muted">(opsional)</small></span>
                <textarea
                  name="pengalaman_kuliah"
                  rows={2}
                  maxLength={2000}
                  value={form.pengalaman_kuliah}
                  onChange={e => setVal('pengalaman_kuliah', e.target.value)}
                  placeholder="Contoh: Anggota HMJ Teknik Informatika, Asisten Lab, Proyek Aplikasi Web…"
                />
              </label>
            )}
          </div>
        </Card>

        {errMsg && (
          <div ref={footerErrRef} className="error" role="alert">
            {errMsg}
          </div>
        )}
        <div className="v8-onb-footer">
          <small className="muted">
            Seluruh data yang Anda simpan otomatis menyelaraskan Profil Akademik, Prediksi Kelulusan, dan Pemetaan Minat &amp; Bakat.
          </small>
          <button type="submit" className="btn primary" disabled={Boolean(app?.state?.busy)}>
            <Icon name="check" /> {completedBefore ? 'Simpan Perubahan Data' : 'Simpan Data & Masuk ke Portal'}
          </button>
        </div>
      </form>
    </div>
  );

  if (standalone) {
    return <main className="v8-onb-shell">{formBody}</main>;
  }
  return formBody;
}
