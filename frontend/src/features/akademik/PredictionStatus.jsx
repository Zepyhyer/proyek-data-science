import React from 'react';
import {monthName} from '../../lib/formatters.js';

export function duration(months) {
  const years=Math.floor(months/12), rest=months%12;
  return [years && years+' tahun', rest && rest+' bulan'].filter(Boolean).join(' ');
}

export function PredictionStatus({s}) {
  if(s.status_mahasiswa==='lulus')return <span className="pill success">Lulus</span>;
  if(s.status_mahasiswa==='do')return <span className="pill">DO</span>;
  const p=s.prediction||{}, m=p.lama_studi_perkiraan_bulan;
  if(m==null)return <span className="t2status">
    <span className="pill warning">Belum tersedia</span>
    <small>{s.is_complete_sem4?(p.alasan||'Siap diprediksi'):s.completed_semesters===4?'Menunggu konfirmasi KHS':'Data akademik belum lengkap'}</small>
  </span>;
  return <span className="t2status">
    <span className={'pill '+(m>48?'danger':'success')}>{m>48?'Diprediksi terlambat':'Diprediksi tepat waktu'}</span>
    {p.perkiraan_bulan_lulus && <small>Perkiraan lulus {monthName(p.perkiraan_bulan_lulus)}</small>}
    <small>Masa studi {duration(m)}</small>
    {m>48 && <small className="red-text">Terlambat sekitar {m-48} bulan</small>}
  </span>;
}
