import React from 'react';
import { Card, Form, Icon, Pill, Table } from '../../components/CommonUI.jsx';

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
  const isStaff = ['admin', 'kajur'].includes(role);
  const [cfFilter, setCfFilter] = React.useState('');
  const [selectedIds, setSelectedIds] = React.useState([]);
  const [bulkMode, setBulkMode] = React.useState('');
  const allCf = d.confirm || [];
  const waitingCf = allCf.filter(c => c.state === 'Menunggu Kajur');
  const shownCf = cfFilter ? allCf.filter(c => c.state === cfFilter) : allCf;
  const shownWaitingIds = shownCf.filter(c => c.state === 'Menunggu Kajur').map(c => c.id);
  const allShownSelected = shownWaitingIds.length > 0 && shownWaitingIds.every(id => selectedIds.includes(id));

  const toggleId = id => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };
  const toggleAllShown = () => {
    if (allShownSelected) {
      setSelectedIds(prev => prev.filter(id => !shownWaitingIds.includes(id)));
    } else {
      setSelectedIds(prev => [...new Set([...prev, ...shownWaitingIds])]);
    }
  };

  const head = [
    ...(isStaff
      ? [
          <input
            key="sel-all"
            type="checkbox"
            aria-label="Pilih semua kartu menunggu pengesahan"
            checked={allShownSelected}
            disabled={shownWaitingIds.length === 0}
            onChange={toggleAllShown}
          />,
        ]
      : []),
    'Mahasiswa',
    'Dosen PA',
    'Siklus / 4 Sesi',
    'Status',
    'Tindakan',
  ];

  return (
    <Card
      title="Pengesahan Kartu Kontrol Bimbingan (4 Sesi)"
      sub="Kartu kontrol PDF resmi format TI UHO tersedia setelah pengesahan Ketua Jurusan / Admin Prodi."
      action={
        isStaff && waitingCf.length > 0 ? (
          <div className="inline-form" style={{ flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn soft small"
              disabled={selectedIds.length === 0}
              onClick={() => setBulkMode(bulkMode === 'selected' ? '' : 'selected')}
            >
              Setujui terpilih ({selectedIds.length})
            </button>
            <button
              type="button"
              className="btn primary small"
              onClick={() => setBulkMode(bulkMode === 'all' ? '' : 'all')}
            >
              Setujui semua ({waitingCf.length})
            </button>
          </div>
        ) : null
      }
    >
      {isStaff && bulkMode && (
        <div className="v10-bulk-confirm" role="region" aria-label="Konfirmasi pengesahan massal">
          <div className="v10-bulk-head">
            <b>
              {bulkMode === 'all'
                ? `Konfirmasi Setujui Semua — ${waitingCf.length} kartu 4 sesi akan disahkan`
                : `Konfirmasi Pengesahan Terpilih — ${selectedIds.length} kartu 4 sesi akan disahkan`}
            </b>
            <small>Setiap mahasiswa akan menerima notifikasi dan dicatat per-mahasiswa pada Riwayat Audit sistem.</small>
          </div>
          <Form app={app} d={d} action="/konfirmasi/bulk-decision" cls="inline-form" style={{ flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            <input type="hidden" name="mode" value={bulkMode} />
            {bulkMode === 'selected' && <input type="hidden" name="ids" value={selectedIds.join(',')} />}
            <input name="note" maxLength={400} placeholder="Catatan pengesahan (opsional)" style={{ flex: '1 1 220px' }} />
            <button className="btn primary small" disabled={app.state.busy}>Ya, Sahkan Sekarang</button>
            <button type="button" className="btn soft small" onClick={() => setBulkMode('')}>Batal</button>
          </Form>
        </div>
      )}

      <div className="v71-chip-list" style={{ marginBottom: 12 }}>
        {[
          ['', 'Semua (' + allCf.length + ')'],
          ['Menunggu Kajur', 'Menunggu Kajur (' + waitingCf.length + ')'],
          ['Perlu perbaikan', 'Perlu perbaikan (' + allCf.filter(c => c.state === 'Perlu perbaikan').length + ')'],
          ['Disetujui Kajur', 'Disetujui Kajur (' + allCf.filter(c => c.state === 'Disetujui Kajur').length + ')'],
        ].map(([k, lbl]) => (
          <button key={k || 'all'} type="button" className={'v71-chip-btn ' + (cfFilter === k ? 'active' : '')} onClick={() => setCfFilter(k)}>
            {lbl}
          </button>
        ))}
      </div>
      <Table
        head={head}
        rows={shownCf.map(c => [
          ...(isStaff
            ? [
                c.state === 'Menunggu Kajur' ? (
                  <input
                    type="checkbox"
                    aria-label={'Pilih kartu ' + c.nim}
                    checked={selectedIds.includes(c.id)}
                    onChange={() => toggleId(c.id)}
                  />
                ) : (
                  '—'
                ),
              ]
            : []),
          <>{c.name}<small>{c.nim}{c.angkatan ? ' · ' + c.angkatan : ''}</small></>,
          c.advisor,
          <>{c.cycle}{(c.sessions || []).map((s, i) => <small key={i}>{i + 1}. {s.completed_date} · {s.advisor}</small>)}</>,
          <><Pill s={c.state} />{c.state === 'Perlu perbaikan' && c.note && <small>{c.note}</small>}</>,
          c.state === 'Disetujui Kajur'
            ? <a className="btn primary small" href={'/konfirmasi/' + c.id + '/pdf'} download><Icon name="download" /> Cetak Kartu Kontrol</a>
            : c.state === 'Menunggu Kajur' && isStaff
              ? <KajurDecision app={app} d={d} c={c} />
              : c.state === 'Perlu perbaikan' && ['dosen', 'admin', 'kajur'].includes(role)
                ? <Form app={app} d={d} action={'/konfirmasi/' + c.id + '/resubmit'} cls="form-stack"><input name="note" required placeholder="Tanggapan perbaikan" /><button className="btn primary small">Ajukan ulang</button></Form>
                : 'Menunggu keputusan',
        ])}
      />
    </Card>
  );
}
