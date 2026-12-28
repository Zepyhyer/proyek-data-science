import React from 'react';
import { T4KemiripanPage, T4RoadmapPage, T4TrenPage } from './RisetAnalisisView.jsx';
import { T4ArsipPage, T4DosenPage } from './RisetDirektoriView.jsx';

export const TOPIC4_PAGES = ['tren-topik', 'cek-kemiripan', 'keselarasan-roadmap', 'dosen-penguji', 'arsip-ta'];

export function Topic4Pages({ d, app }) {
  const role = d.u?.role || '';
  const page =
    d.page === 'tren-topik' ? <T4TrenPage app={app} /> :
    d.page === 'cek-kemiripan' ? (
      <T4KemiripanPage
        initialTitle={d.query?.judul || ''}
        csrf={d.csrf}
        role={role}
        user={d.u}
        displayName={d.display_name}
        studentNim={d.s?.NIM || d.u?.ref || d.u?.login || ''}
      />
    ) :
    d.page === 'keselarasan-roadmap' ? <T4RoadmapPage role={role}/> :
    d.page === 'dosen-penguji' ? <T4DosenPage /> :
    d.page === 'arsip-ta' ? <T4ArsipPage /> : null;
  return page;
}
