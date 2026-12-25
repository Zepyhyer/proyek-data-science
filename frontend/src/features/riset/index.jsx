import React from 'react';
import { T4KemiripanPage, T4RoadmapPage, T4TrenPage } from './RisetAnalisisView.jsx';
import { T4ArsipPage, T4DosenPage } from './RisetDirektoriView.jsx';

export const TOPIC4_PAGES = ['tren-topik', 'cek-kemiripan', 'keselarasan-roadmap', 'dosen-penguji', 'arsip-ta'];

export function Topic4Pages({ d }) {
  const role = d.u?.role || '';
  const tabs = [
    ['cek-kemiripan', 'Cek Kemiripan Judul'],
    ['tren-topik', 'Tren Topik TA'],
    ['keselarasan-roadmap', 'Roadmap Penelitian'],
    ...(role !== 'mahasiswa'
      ? [
          ['dosen-penguji', 'Dosen & Penguji'],
          ['arsip-ta', 'Arsip Tugas Akhir'],
        ]
      : []),
  ];
  const bar = (
    <div className="v6-tabs v8-subtabs">
      {tabs.map(([k, lbl]) => (
        <a key={k} className={'btn ' + (d.page === k ? 'primary' : 'soft')} href={'/' + k}>
          {lbl}
        </a>
      ))}
    </div>
  );
  const page =
    d.page === 'tren-topik' ? <T4TrenPage /> :
    d.page === 'cek-kemiripan' ? <T4KemiripanPage initialTitle={d.query?.judul||""} csrf={d.csrf} role={role}/> :
    d.page === 'keselarasan-roadmap' ? <T4RoadmapPage role={role}/> :
    d.page === 'dosen-penguji' ? <T4DosenPage /> :
    d.page === 'arsip-ta' ? <T4ArsipPage /> : null;
  return page ? <>{bar}{page}</> : null;
}
