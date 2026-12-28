import React from 'react';

export const API_BASE = '/api/topik4';

export const pctFmt = (v) => (v == null || Number.isNaN(Number(v)) ? '—' : `${Number(v).toFixed(1)}%`);

export function T4Banner({ title, sub }) {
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

export function T4Stat({ label, value, color = 'blue', sub, onClick, active = false }) {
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

export function T4Card({ title, sub, action, children }) {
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

export function T4Table({ head, rows }) {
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

export function T4Error({ msg }) {
  return msg ? <div className="error" role="alert">{msg}</div> : null;
}
