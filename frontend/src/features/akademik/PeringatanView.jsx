import React from 'react';
import { STATES, fmt, monthName, pct, url, val } from '../../lib/formatters.js';
import { Card, Form, Icon, Info, MotionNumber, Paging, Pill, Select, Stat, Table } from '../../components/CommonUI.jsx';

export function Alerts({ app, d }) {
  const isFull = ['peringatan', 'notifikasi'].includes(d.page);
  const scope = d.query?.scope || '';
  const onlyUnread = d.query?.unread === '1';
  const rawList = d.alert_rows || d.alerts || [];
  const list = isFull ? rawList : rawList.filter(a => a.urgent !== false);
  const topicNames = { 1: 'Tugas Akhir', 2: 'Akademik', 3: 'Minat & Prestasi', 4: 'Kemiripan Judul', 5: 'EDOM' };
  return (
    <Card
      title={isFull ? 'Pusat Peringatan &amp; Tindak Lanjut' : 'Peringatan Butuh Tindakan'}
      action={
        <div className="inline-form">
          {isFull && d.unread > 0 && (
            <Form app={app} d={d} action="/read-notifications">
              <input type="hidden" name="next" value={'/' + d.page} />
              <button className="btn soft small">Tandai semua dibaca</button>
            </Form>
          )}
          {d.page === 'dashboard' && <a className="btn soft small" href="/peringatan?scope=action">Lihat semua</a>}
        </div>
      }
    >
      {isFull && (
        <div className="v6-tabs v8-subtabs" style={{ marginBottom: 12 }}>
          <a className={'btn ' + (!scope && !onlyUnread ? 'primary' : 'soft')} href={url('/' + d.page, { ...d.query, scope: '', unread: '', p: 1 })}>Semua ({(d.urgent_total ?? 0) + (d.info_total ?? 0)})</a>
          <a className={'btn ' + (scope === 'action' && !onlyUnread ? 'primary' : 'soft')} href={url('/' + d.page, { ...d.query, scope: 'action', unread: '', p: 1 })}>Perlu Tindakan ({d.urgent_total ?? 0})</a>
          <a className={'btn ' + (onlyUnread ? 'primary' : 'soft')} href={url('/' + d.page, { ...d.query, scope: 'action', unread: onlyUnread ? '' : '1', p: 1 })}>Belum Dibaca ({d.unread ?? 0})</a>
          <a className={'btn ' + (scope === 'info' ? 'primary' : 'soft')} href={url('/' + d.page, { ...d.query, scope: 'info', unread: '', p: 1 })}>Kelengkapan Data / Info ({d.info_total ?? 0})</a>
        </div>
      )}
      {isFull && (
        <Form app={app} d={d} method="get" action={'/' + d.page} cls="v8-filter-toolbar">
          <input type="hidden" name="scope" value={scope} />
          <input type="hidden" name="unread" value={onlyUnread ? '1' : ''} />
          <div className="v71-filters" style={{ margin: 0 }}>
            <label className="v71-search-field"><span>Cari nama / NIM</span><div className="v71-search-input"><Icon name="search" /><input name="q" defaultValue={d.query?.q || ''} placeholder="Cari nama atau NIM..." /></div></label>
            <label className="v71-filter-field"><span>Layanan</span><Select name="topic" options={[[1, 'Tugas Akhir'], [2, 'Akademik & Bimbingan'], [3, 'Minat & Prestasi'], [4, 'Kemiripan Judul'], [5, 'Evaluasi Dosen (EDOM)']]} value={d.query?.topic} all="Semua layanan" autoSubmit /></label>
            <label className="v71-filter-field"><span>Angkatan</span><Select name="cohort" options={d.years || []} value={d.query?.cohort} all="Semua angkatan" autoSubmit /></label>
            <label className="v71-filter-field"><span>Prioritas</span><Select name="priority" options={['Tinggi', 'Sedang', 'Rendah']} value={d.query?.priority} all="Semua prioritas" autoSubmit /></label>
            <label className="v71-filter-field"><span>Jenis peringatan</span><Select name="type" options={d.alert_types || []} value={d.query?.type} all="Semua jenis" autoSubmit /></label>
            <label className="v71-filter-field"><span>Status tindak lanjut</span><Select name="state" options={[...STATES, 'Telah Diajukan', 'Dikonfirmasi', 'Ditolak', 'Dibatalkan']} value={d.query?.state} all="Semua status" autoSubmit /></label>
            <div className="v8-filter-actions"><button className="btn primary">Terapkan</button></div>
          </div>
        </Form>
      )}
      {list.map(a => (
        <article className="alert-row alert-expanded portal-alert" key={a.id}>
          <span className={'stat-icon ' + (a.priority === 'Tinggi' ? 'red' : a.priority === 'Rendah' ? 'green' : 'blue')}><Icon name="alert" /></span>
          <div className="grow">
            <div className="portal-alert-tags">
              <span className="pill neutral">{topicNames[a.topic] || 'Layanan'}</span>
              <span className={'pill ' + (a.priority === 'Tinggi' ? 'danger' : 'pending')}>{a.priority}</span>
              <small>{a.type}</small>
            </div>
            <b>{a.name || a.nim}</b>
            <small>{[a.nim, a.advisor].filter(Boolean).join(' · ')}</small>
            <small>{a.reason}</small>
            <small>{a.status}</small>
          </div>
          {a.trackable && ['admin', 'dosen', 'kajur'].includes(d.u.role) && isFull && (
            <Form app={app} d={d} action={'/alert/' + a.id}>
              <Select name="status" options={STATES} value={a.status} />
              <button className="btn soft small">Simpan</button>
            </Form>
          )}
          <a className="btn primary small" href={a.target || ('/detail/' + a.nim + '#bimbingan')}>Detail</a>
        </article>
      ))}
      {!list.length && <p className="muted">Tidak ada peringatan pada kategori ini.</p>}
      {d.alert_pages > 1 && <Paging d={{ ...d, pg: d.ap, pages: d.alert_pages }} />}
    </Card>
  );
}

