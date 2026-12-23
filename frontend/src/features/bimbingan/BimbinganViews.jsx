import React from 'react';
import { ROLE, dateTime } from '../../lib/formatters.js';
import { Card, Form, Icon, Paging, Pill, Select, Table } from '../../components/CommonUI.jsx';

export function Reminder({ d }) {
  const r = d.reminder;
  if (!r) return null;
  const done = Math.min(4, Number(r.completed || 0));
  return (
    <Card title="Pengingat Bimbingan" sub="Bimbingan setiap empat bulan · Syarat pengesahan Kajur: 4 sesi">
      <Pill s={r.label} />
      <div className="v8-milestones" aria-label={`Progres bimbingan ${done} dari 4 sesi`}>
        {[1, 2, 3, 4].map(n => (
          <div key={n} className={'v8-ms-step ' + (n <= done ? 'done' : '')}>
            <span>{n <= done ? '✓' : n}</span>
            <small>Sesi {n}</small>
          </div>
        ))}
      </div>
      <p><b>{r.completed || 0}/4</b> sesi bimbingan tercatat</p>
      <p>Jadwal berikutnya: <b>{r.deadline || 'Belum ditetapkan'}</b></p>
      {r.anchor && <small>Patokan terakhir: {r.anchor}</small>}
      <p>
        <a href="/bimbingan" className="btn soft">Buka bimbingan</a>
        {done >= 4 && <a href="/konfirmasi" className="btn primary">Kartu Kontrol Kajur →</a>}
        {d.s?.status_mahasiswa === 'aktif' && !d.s?.Dosen_PA && <a href="/pa" className="btn soft">Ajukan PA</a>}
      </p>
    </Card>
  );
}

export function PA({ app, d }) {
  const role = d.u.role;
  const c = d.current;
  const requests = d.pa_requests || [];
  const suggest = d.query?.suggest || '';

  if (role === 'mahasiswa' && c?.pembimbing_akademik) {
    return (
      <>
        <Card title="Penasihat Akademik Saya" sub="Anda dapat mengajukan permohonan pindah PA ke Ketua Jurusan bila diperlukan.">
          <p>PA saat ini: <b>{c.pembimbing_akademik}</b></p>
          {c.status_mahasiswa === 'aktif' && !d.pending_count && (
            <details className="v75-details" style={{ margin: '10px 0' }}>
              <summary className="btn soft small">Ajukan Pindah PA ke Ketua Jurusan</summary>
              <Form app={app} d={d} action="/pa/change-request" cls="form-stack" style={{ marginTop: 10 }}>
                <label>
                  Pilih Dosen PA Tujuan
                  <Select name="advisor" options={(d.available || []).filter(a => a.name !== c.pembimbing_akademik).map(a => a.name)} all="Pilih dosen tujuan" />
                </label>
                <label>
                  Alasan Pindah PA
                  <textarea name="reason" required maxLength={450} placeholder="Jelaskan alasan pengajuan pindah PA untuk ditinjau Ketua Jurusan..." />
                </label>
                <button className="btn primary">Kirim Permohonan Pindah PA</button>
              </Form>
            </details>
          )}
          <a className="btn soft" href="/profil">Kembali ke profil</a>
        </Card>
        {requests.length > 0 && (
          <Card title="Riwayat Pengajuan &amp; Pindah PA">
            <Table
              head={['Dosen PA', 'Status', 'Alasan / Catatan']}
              rows={requests.map(r => [r.advisor, <Pill s={r.state} />, <>{r.reason}{r.decision_note && <small>{r.decision_note}</small>}</>])}
            />
          </Card>
        )}
      </>
    );
  }

  return (
    <>
      {role === 'mahasiswa' && (
        <Card title="Penasihat Akademik Saya">
          <p>PA saat ini: <b>{c?.pembimbing_akademik || 'Belum ditetapkan'}</b></p>
          {c?.status_mahasiswa === 'aktif' && !c.pembimbing_akademik && !d.pending_count && (
            <>
              <div className="v71-guide-strip" style={{ marginBottom: 12 }}>
                <span><b>Tips:</b> Belum tahu ingin memilih dosen PA siapa? Pastikan Anda sudah mengisi <a href="/minat-saya">Minat &amp; Bakat Saya</a> agar bidang minat Anda terbaca oleh sistem rekomendasi PA.</span>
              </div>
              <Form app={app} d={d} action="/pa/request" cls="form-stack">
                <label>Pilih dosen PA<Select name="advisor" options={(d.available || []).map(a => a.name)} all="Pilih dosen" /></label>
                <label>Alasan pengajuan<textarea name="reason" maxLength={500} /></label>
                <button className="btn primary" disabled={!d.available?.length}>Kirim pengajuan</button>
              </Form>
            </>
          )}
          <small>PA baru ditetapkan setelah persetujuan pihak tujuan. Perubahan PA yang sudah ada melalui Kajur.</small>
        </Card>
      )}
      {['dosen', 'kajur'].includes(role) && (
        <Card
          title={role === 'kajur' ? 'Penetapan PA mahasiswa' : 'Cari calon mahasiswa bimbingan'}
          action={role === 'kajur' ? <a className="btn soft small" href={'/optimasi-pa' + (d.query?.q ? '?nim=' + encodeURIComponent(d.query.q) : '')}>Rekomendasi PA dari Minat →</a> : null}
        >
          {suggest && role === 'kajur' && (
            <div className="flash" role="status">Rekomendasi dosen terpilih sesuai minat mahasiswa: <b>{suggest}</b>. Isi alasan perubahan lalu klik <b>Simpan penetapan</b>.</div>
          )}
          <Form app={app} d={d} action="/pa" method="get" cls="filterbar">
            <input name="q" defaultValue={d.query?.q} required placeholder="Nama atau NIM" />
            <button className="btn primary">Cari mahasiswa</button>
          </Form>
          {d.query?.q && (
            <>
              <p>{d.candidate_count} hasil (maks. 30 ditampilkan)</p>
              <Table
                head={['Mahasiswa', 'PA saat ini', 'Status', 'Tindakan']}
                rows={(d.candidates || []).map(c => [
                  <>{c.name}<small>{c.nim}</small></>,
                  <>{c.pa || 'Belum ditetapkan'}</>,
                  c.status,
                  role === 'kajur' ? (
                    <Form app={app} d={d} action="/pa/assign" cls="form-stack" confirm="Tetapkan atau kosongkan PA?">
                      <input type="hidden" name="nim" value={c.nim} />
                      <input type="hidden" name="expected_pa" value={c.pa || ''} />
                      <Select name="advisor" options={(d.catalog || []).map(a => a.name)} all="Belum ditetapkan / kosongkan PA" value={suggest || c.pa || ''} />
                      <input required name="reason" defaultValue={suggest ? 'Penetapan sesuai kesesuaian minat mahasiswa' : ''} placeholder="Alasan perubahan" maxLength={500} />
                      <button className="btn primary small">Simpan penetapan</button>
                    </Form>
                  ) : c.pending ? 'Pengajuan menunggu' : !c.account ? 'Belum memiliki akun' : (
                    <Form app={app} d={d} action="/pa/request" cls="form-stack">
                      <input type="hidden" name="nim" value={c.nim} />
                      <input name="reason" placeholder="Alasan pengajuan" />
                      <button className="btn primary small">Ajukan sebagai bimbingan</button>
                    </Form>
                  ),
                ])}
              />
            </>
          )}
        </Card>
      )}
      <Card title="Riwayat Pengajuan PA" sub={d.pending_count + ' pengajuan menunggu'}>
        <Form app={app} d={d} action="/pa" method="get" cls="filterbar">
          <Select name="state" options={['Menunggu', 'Disetujui', 'Ditolak', 'Dibatalkan']} all="Semua status" value={d.query?.state} autoSubmit />
          <button className="btn primary">Filter</button>
        </Form>
        <Table
          head={['Mahasiswa', 'Dosen PA', 'Pengaju', 'Status', 'Keputusan']}
          rows={requests.map(r => {
            const sender = role === r.initiator;
            const actions = role === 'kajur'
              ? [['approve', 'Setujui'], ['reject', 'Tolak'], ['cancel', 'Batalkan']]
              : role === 'admin'
                ? []
                : sender
                  ? [['cancel', 'Batalkan']]
                  : [['approve', 'Setujui'], ['reject', 'Tolak']];
            return [
              <>{r.name}<small>{r.nim}</small></>,
              r.advisor,
              <>{ROLE[r.initiator]}<small>{r.reason}</small></>,
              <><Pill s={r.state} /><small>{r.decision_note}</small></>,
              r.state === 'Menunggu' && actions.length ? (
                <Form app={app} d={d} action={'/pa/' + r.id + '/decision'} cls="form-stack">
                  <Select name="action" options={actions} />
                  <input name="note" required={role === 'kajur'} placeholder="Alasan (wajib jika menolak)" maxLength={500} />
                  <button className="btn primary small">Simpan keputusan</button>
                </Form>
              ) : r.decision_by || '—',
            ];
          })}
        />
        <Paging d={d} />
      </Card>
    </>
  );
}

export function MentoringAction({ app, d, m, actions }) {
  const [action, setAction] = React.useState(actions[0][0]);
  const [showAlt, setShowAlt] = React.useState(false);
  const current = actions.some(x => x[0] === action) ? action : actions[0][0];
  const supervise = d.u.role === 'kajur';
  if (!supervise) {
    const mainActs = actions.filter(([k]) => k === 'approve' || k === 'complete');
    const altActs = actions.filter(([k]) => k === 'reject' || k === 'cancel');
    return (
      <div className="form-stack">
        <div className="inline-form" style={{ gap: 6, flexWrap: 'wrap' }}>
          {mainActs.map(([k, lbl]) => (
            <Form key={k} app={app} d={d} action={'/bimbingan/' + m.id + '/action'}>
              <input type="hidden" name="action" value={k} />
              <button className="btn primary small" disabled={app.state.busy}>{lbl}</button>
            </Form>
          ))}
          {altActs.length > 0 && (
            <button type="button" className="btn soft small" onClick={() => setShowAlt(v => !v)}>
              {showAlt ? 'Tutup' : 'Tolak / Batal'}
            </button>
          )}
        </div>
        {showAlt && (
          <Form app={app} d={d} action={'/bimbingan/' + m.id + '/action'} cls="form-stack">
            <Select name="action" options={altActs} value={altActs[0][0]} />
            <input name="response" placeholder="Alasan penolakan (opsional)" />
            <button className="btn soft small" disabled={app.state.busy}>Kirim</button>
          </Form>
        )}
        {app.state.actionError === '/bimbingan/' + m.id + '/action' && app.state.error && (
          <small className="red-text">{app.state.error}</small>
        )}
      </div>
    );
  }
  return (
    <Form app={app} d={d} action={'/bimbingan/' + m.id + '/action'} cls="form-stack">
      <select aria-label="Tindakan bimbingan" name="action" value={current} onChange={e => setAction(e.target.value)}>
        {actions.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
      {(supervise || current === 'reject') && (
        <input key={current} name="response" required={supervise} placeholder={supervise ? 'Alasan supervisi' : 'Alasan penolakan (opsional)'} />
      )}
      <button className="btn primary small" disabled={app.state.busy}>Simpan status</button>
      {app.state.actionError === '/bimbingan/' + m.id + '/action' && app.state.error && (
        <small className="red-text">{app.state.error}</small>
      )}
    </Form>
  );
}

export function Mentoring({ app, d, compact = false }) {
  const role = d.u.role;
  const s = d.s;
  const manage = ['dosen', 'kajur'].includes(role);
  const [stFilter, setStFilter] = React.useState('');
  const allApps = d.appointments || [];
  const shownApps = stFilter ? allApps.filter(m => m.state === stFilter) : allApps;
  const counts = {
    wait: allApps.filter(m => m.state === 'Menunggu PA').length,
    ok: allApps.filter(m => m.state === 'Disetujui').length,
    done: allApps.filter(m => m.state === 'Selesai').length,
  };
  return (
    <>
      <div className="v71-guide-strip">
        <span>
          <b>Alur Bimbingan:</b> 1. Mahasiswa ajukan jadwal → 2. Dosen PA konfirmasi &amp; tandai selesai → 3. Setelah <b>4 sesi selesai</b>, otomatis masuk ke Konfirmasi Kajur untuk cetak Kartu Kontrol PDF.
          {role === 'mahasiswa' ? ' Jika salah tanggal/topik saat masih Menunggu PA, hubungi Dosen PA Anda untuk membatalkan agar dapat mengajukan ulang.' : ''}
        </span>
      </div>
      <Reminder d={d} />
      {role === 'mahasiswa' && !compact && (
        <Card title="Ajukan Jadwal Bimbingan" sub="Pilih tanggal dan waktu (WITA).">
          <Form app={app} d={d} action="/bimbingan/request" cls="form-stack">
            <div className="v75-form-grid">
              <label>Tanggal<input type="date" name="date" required /></label>
              <label>Waktu<input type="time" name="time" required /></label>
            </div>
            <label>Topik bimbingan<textarea name="topic" required maxLength={500} /></label>
            {app.state.actionError === '/bimbingan/request' && app.state.error && <div className="error" role="alert">{app.state.error}</div>}
            <button className="btn primary" disabled={app.state.busy || !s?.Dosen_PA || s?.status_mahasiswa !== 'aktif'}>
              {app.state.pendingAction === '/bimbingan/request' ? 'Mengirim…' : 'Kirim permintaan'}
            </button>
          </Form>
          {s?.status_mahasiswa === 'aktif' && !s?.Dosen_PA && <p>Ajukan PA terlebih dahulu melalui <a href="/pa">Pengajuan PA</a>.</p>}
        </Card>
      )}
      {role === 'mahasiswa' && compact && (
        <div style={{ marginBottom: 12 }}>
          <a className="btn primary small" href="/bimbingan">Ajukan Jadwal Bimbingan Baru →</a>
        </div>
      )}
      <div id="jadwal-bimbingan">
        <Card title="Jadwal Bimbingan Akademik" sub="Empat sesi selesai diteruskan kepada Kajur." action={<a href="/konfirmasi" className="btn soft">Konfirmasi &amp; PDF</a>}>
          {d.flash && <div className="flash" role="status">{d.flash}</div>}
          {allApps.some(m => m.demo) && <p className="muted v76-data-note">Riwayat penelitian dapat memuat sesi demonstrasi.</p>}
          <div className="v71-chip-list" style={{ marginBottom: 10 }}>
            {[
              ['', 'Semua (' + allApps.length + ')'],
              ['Menunggu PA', 'Menunggu PA (' + counts.wait + ')'],
              ['Disetujui', 'Disetujui (' + counts.ok + ')'],
              ['Selesai', 'Selesai (' + counts.done + ')'],
            ].map(([k, lbl]) => (
              <button key={k || 'all'} type="button" className={'v71-chip-btn ' + (stFilter === k ? 'active' : '')} onClick={() => setStFilter(k)}>
                {lbl}
              </button>
            ))}
          </div>
          <Table
            head={['Mahasiswa', 'Dosen PA', 'Tanggal & waktu WITA', 'Status', ...(manage ? ['Tindakan'] : [])]}
            rows={shownApps.map(m => {
              const a = [];
              if (manage) {
                if (m.state === 'Menunggu PA') a.push(['approve', 'Konfirmasi'], ['reject', 'Tolak']);
                if (m.state === 'Disetujui') a.push(['complete', 'Tandai selesai']);
              }
              if (role === 'dosen' && ['Menunggu PA', 'Disetujui'].includes(m.state)) a.push(['cancel', 'Batalkan']);
              return [
                <>{m.name}<small>{m.nim}</small></>,
                m.advisor,
                <>{dateTime(m.start_at)}<small>{m.topic}</small></>,
                <>
                  <Pill s={({ ['Menunggu PA']: 'Telah Diajukan', Disetujui: 'Dikonfirmasi' })[m.state] || m.state} />
                  {m.state === 'Ditolak' && m.response && <small>{m.response}</small>}
                </>,
                ...(manage ? [a.length ? <MentoringAction key={m.id + '-' + m.state} app={app} d={d} m={m} actions={a} /> : '—'] : []),
              ];
            })}
          />
        </Card>
      </div>
    </>
  );
}

export function KajurDecision({ app, d, c }) {
  const [action, setAction] = React.useState('confirm');
  return (
    <Form app={app} d={d} action={'/konfirmasi/' + c.id + '/decision'} cls="form-stack">
      <select name="action" aria-label="Keputusan Kajur" value={action} onChange={e => setAction(e.target.value)}>
        <option value="confirm">Konfirmasi</option>
        <option value="reject">Minta perbaikan</option>
      </select>
      {action === 'reject' && <input name="note" required placeholder="Alasan penolakan" />}
      <button className="btn primary small">Simpan keputusan</button>
    </Form>
  );
}

export function Confirmations({ app, d }) {
  const role = d.u.role;
  const [cfFilter, setCfFilter] = React.useState('');
  const allCf = d.confirm || [];
  const shownCf = cfFilter ? allCf.filter(c => c.state === cfFilter) : allCf;
  return (
    <Card title="Konfirmasi Empat Sesi Bimbingan" sub="Kartu kontrol tersedia setelah persetujuan Kajur.">
      <div className="v71-chip-list" style={{ marginBottom: 12 }}>
        {[
          ['', 'Semua (' + allCf.length + ')'],
          ['Menunggu Kajur', 'Menunggu Kajur (' + allCf.filter(c => c.state === 'Menunggu Kajur').length + ')'],
          ['Perlu perbaikan', 'Perlu perbaikan (' + allCf.filter(c => c.state === 'Perlu perbaikan').length + ')'],
          ['Disetujui Kajur', 'Disetujui Kajur (' + allCf.filter(c => c.state === 'Disetujui Kajur').length + ')'],
        ].map(([k, lbl]) => (
          <button key={k || 'all'} type="button" className={'v71-chip-btn ' + (cfFilter === k ? 'active' : '')} onClick={() => setCfFilter(k)}>
            {lbl}
          </button>
        ))}
      </div>
      <Table
        head={['Mahasiswa', 'Dosen PA', 'Siklus / sesi', 'Status', 'Tindakan']}
        rows={shownCf.map(c => [
          <>{c.name}<small>{c.nim}</small></>,
          c.advisor,
          <>{c.cycle}{(c.sessions || []).map((s, i) => <small key={i}>{i + 1}. {s.completed_date} · {s.advisor}</small>)}</>,
          <><Pill s={c.state} />{c.state === 'Perlu perbaikan' && c.note && <small>{c.note}</small>}</>,
          c.state === 'Disetujui Kajur'
            ? <a className="btn primary small" href={'/konfirmasi/' + c.id + '/pdf'} download><Icon name="download" /> Cetak Kartu Kontrol</a>
            : c.state === 'Menunggu Kajur' && role === 'kajur'
              ? <KajurDecision app={app} d={d} c={c} />
              : c.state === 'Perlu perbaikan' && ['dosen', 'kajur'].includes(role)
                ? <Form app={app} d={d} action={'/konfirmasi/' + c.id + '/resubmit'} cls="form-stack"><input name="note" required placeholder="Tanggapan perbaikan" /><button className="btn primary small">Ajukan ulang</button></Form>
                : 'Menunggu keputusan',
        ])}
      />
    </Card>
  );
}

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
            <input type="search" value={paQ} onChange={e => setPaQ(e.target.value)} placeholder="Ketik NIM atau nama untuk menyaring daftar..." />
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
