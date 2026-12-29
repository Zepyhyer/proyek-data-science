import React from 'react';
import { ROLE, dateTime } from '../../lib/formatters.js';
import { Card, Form, Icon, Paging, Pill, Select, Table } from '../../components/CommonUI.jsx';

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

