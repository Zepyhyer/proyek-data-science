"""EDOM dimension aggregation, question definitions, and lecturer key normalization."""
from __future__ import annotations

import json
import re
from collections import Counter, defaultdict

from .runtime_service import _predikat

QUESTIONS = [
    'Dosen menyampaikan tujuan/capaian pembelajaran mata kuliah',
    'Dosen menyampaikan ruang lingkup materi pembelajaran',
    'Dosen menyampaikan pentingnya mata kuliah terhadap kompetensi lulusan',
    'Dosen menyampaikan kegiatan yang harus dilakukan mahasiswa dalam proses pembelajaran',
    'Dosen menggunakan media pembelajaran selama perkuliahan',
    'Dosen menyampaikan sumber acuan yang dirujuk dalam perkuliahan (buku teks, buku elektronik, jurnal, dll.)',
    'Dosen menyampaikan tugas-tugas yang harus diselesaikan dalam perkuliahan',
    'Dosen menjelaskan tentang cara penilaian hasil pembelajaran',
    'Dosen menjelaskan aspek/komponen penilaian',
    'Dosen menjelaskan tata tertib (aturan kehadiran, etika, sanksi) dalam proses perkuliahan',
    'Dosen memberikan tanggapan terhadap pertanyaan dan pendapat mahasiswa dengan baik',
    'Dosen melakukan umpan balik terhadap hasil tugas dan nilai ujian mahasiswa',
    'Kesesuaian materi pembelajaran dan tugas dengan Rencana Pembelajaran Semester (RPS)',
    'Kesesuaian soal ujian dengan materi yang disampaikan dosen',
    'Kepedulian dosen terhadap kesulitan mahasiswa',
]

EDOM_DIMENSIONS = [
    ('Kejelasan tujuan dan kegiatan', 'Q1, Q2, Q3, Q4', [0, 1, 2, 3]),
    ('Media dan sumber belajar', 'Q5, Q6', [4, 5]),
    ('Tugas, penilaian, tata tertib', 'Q7, Q8, Q9, Q10', [6, 7, 8, 9]),
    ('Interaksi dan umpan balik', 'Q11, Q12, Q15', [10, 11, 14]),
    ('Kesesuaian RPS dan ujian', 'Q13, Q14', [12, 13]),
]


def lecturer_key(s: str) -> str:
    """Exact normalized full names, disregarding punctuation and common trailing degrees."""
    s = s.split(',')[0].casefold()
    s = re.sub(r'^(prof\.?|dr\.?|ir\.?)\s+', '', s)
    return re.sub(r'[^a-z0-9]', '', s)


def aggregates(c, lecturer=None):
    """Compute aggregated EDOM scores, dimensions, and comment themes for closed periods."""
    params = (lecturer,) if lecturer else ()
    where = ' AND r.lecturer=?' if lecturer else ''
    rows = c.execute(
        "SELECT r.code,r.course,r.lecturer,r.scores,r.comment,p.demo FROM edom_responses r JOIN edom_periods p ON p.code=r.code WHERE p.is_open=0"
        + where,
        params,
    )
    groups = defaultdict(list)
    themes = defaultdict(Counter)
    comments = defaultdict(list)
    keywords = {
        'Metode dan penyampaian': ['materi', 'metode', 'jelas', 'penjelasan'],
        'Jadwal dan kehadiran': ['jadwal', 'waktu', 'hadir', 'terlambat'],
        'Penugasan dan penilaian': ['tugas', 'nilai', 'ujian', 'penilaian'],
        'Media dan sarana': ['media', 'proyektor', 'internet', 'fasilitas'],
        'Interaksi dan umpan balik': ['tanya', 'respon', 'umpan balik', 'diskusi'],
    }
    for r in rows:
        key = (r['code'], r['course'], r['lecturer'], r['demo'])
        groups[key].append(json.loads(r['scores']))
        raw_c = (r['comment'] or '').strip()
        comment = raw_c.casefold()
        if lecturer and raw_c:
            comments[key].append(raw_c)
        for theme, terms in keywords.items():
            if any(t in comment for t in terms):
                themes[key][theme] += 1
    out = []
    for key, v in groups.items():
        if len(v) < 5:
            continue
        mean = round(sum(sum(x) for x in v) / (len(v) * len(QUESTIONS)), 2)
        non_unif = [x for x in v if len(set(x)) > 1]
        mean_nu = (
            round(sum(sum(x) for x in non_unif) / (len(non_unif) * len(QUESTIONS)), 2)
            if non_unif
            else None
        )
        unif_pct = round((1 - len(non_unif) / len(v)) * 100, 1)
        aspects = [round(sum(x[i] for x in v) / len(v), 2) for i in range(len(QUESTIONS))]
        dims = [
            {
                'dimensi': dname,
                'butir': butir,
                'rata_rata': round(sum(aspects[i] for i in idxs) / len(idxs), 2),
                'predikat': _predikat(sum(aspects[i] for i in idxs) / len(idxs)),
            }
            for dname, butir, idxs in EDOM_DIMENSIONS
        ]
        item = {
            'code': key[0],
            'course': key[1],
            'lecturer': key[2],
            'demo': bool(key[3]),
            'n': len(v),
            'mean': mean,
            'predikat': _predikat(mean),
            'mean_non_uniform': mean_nu,
            'uniform_pct': unif_pct,
            'aspects': aspects,
            'dimensions': dims,
            'themes': {t: n for t, n in themes[key].items() if n >= 5},
        }
        if lecturer:
            item['comments'] = sorted(comments[key])
        out.append(item)
    return out
