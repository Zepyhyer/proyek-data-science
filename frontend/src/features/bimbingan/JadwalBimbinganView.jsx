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
        {d.page !== 'bimbingan' && <a href="/bimbingan" className="btn soft">Buka bimbingan</a>}
        {done >= 4 && d.page !== 'bimbingan' && <a href="/konfirmasi" className="btn primary">Kartu Kontrol Kajur →</a>}

      </p>
    </Card>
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
          {s?.status_mahasiswa === 'aktif' && !s?.Dosen_PA && <p>Menunggu penetapan PA oleh Ketua Jurusan.</p>}
        </Card>
      )}
      {role === 'mahasiswa' && compact && (
        <div style={{ marginBottom: 12 }}>
          <a className="btn primary small" href="/bimbingan">Ajukan Jadwal Bimbingan Baru →</a>
        </div>
      )}
      <div id="jadwal-bimbingan">
        <Card title="Jadwal Bimbingan Akademik" sub="Empat sesi selesai diteruskan kepada Kajur." action={d.page !== 'bimbingan' ? <a href="/konfirmasi" className="btn soft">Konfirmasi &amp; PDF</a> : null}>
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
            rows={[...shownApps].sort((a,b)=>Number(b.id===d.query?.sesi)-Number(a.id===d.query?.sesi)).map(m => {
              const a = [];
              if (manage) {
                if (m.state === 'Menunggu PA') a.push(['approve', 'Konfirmasi'], ['reject', 'Tolak']);
                if (m.state === 'Disetujui') a.push(['complete', 'Tandai selesai']);
              }
              if (manage && ['Menunggu PA', 'Disetujui'].includes(m.state)) a.push(['cancel', 'Batalkan']);
              return [
                <>{m.name}<small>{m.nim}</small></>,
                d.pa_names?.[m.advisor]||m.advisor,
                <>{dateTime(m.start_at)}<small>{m.topic}</small></>,
                <>
                  <Pill s={({ ['Menunggu PA']: 'Telah Diajukan', Disetujui: 'Dikonfirmasi' })[m.state] || m.state} />
                  {m.messages&&<details className="t2-chat" key={m.id} open={d.query?.sesi===m.id || undefined}>
                    <summary>Catatan sesi ({m.messages.length})</summary>
                    {m.messages.map((msg,i)=><p key={i} className={msg.author===role?'mine':''}>
                      <small>{msg.author===role?'Anda':({dosen:'Dosen PA',mahasiswa:'Mahasiswa',kajur:'Kajur'})[msg.author]} · {msg.created.slice(0,16).replace('T',' ')}</small>{msg.body}</p>)}
                    <Form key={m.messages.length} app={app} d={d} action={'/bimbingan/'+m.id+'/catatan'} cls="form-stack">
                      <textarea name="body" required maxLength={1200} placeholder="Tulis catatan atau balasan" aria-label="Catatan sesi"/>
                      <button className="btn primary small">Kirim catatan</button>
                    </Form>
                  </details>}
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

