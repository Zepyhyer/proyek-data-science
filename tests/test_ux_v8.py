"""Regression & UX flow tests for V8 improvements (invite flow, role previews, bulk EDOM, Topik 3 semester)."""
import os, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['MONITOR_DB'] = str(Path(tempfile.mkdtemp()) / 'ux-v8.db')
os.environ.pop('DATABASE_URL', None)
os.environ.pop('MONITOR_TEST_FIXTURES', None)

from fastapi.testclient import TestClient
import app
from db import connect

ROOT = Path(__file__).resolve().parents[1]
creds = {}
for line in (ROOT / 'AKUN_UJI_LOKAL.txt').read_text().splitlines():
    parts = [x.strip() for x in line.split('|')]
    if len(parts) >= 4 and parts[0].lower() in ('mahasiswa', 'admin', 'kajur', 'dosen'):
        creds.setdefault(parts[0].lower(), []).append((parts[1], parts[2]))


def login(client, role, identity, next_url=''):
    path = '/kajur/login' if role == 'kajur' else '/login'
    q = f'?next={next_url}' if next_url else ''
    t = client.get('/api' + path + q).json()['csrf']
    r = client.post(
        '/api' + path,
        data={'role': role, 'identity': identity[0], 'password': identity[1], 'csrf': t, 'next': next_url},
        follow_redirects=True,
    )
    assert r.status_code == 200, (role, r.status_code, r.text[:200])
    return r


with TestClient(app.app, base_url='http://localhost') as anon, \
     TestClient(app.app, base_url='http://localhost') as st, \
     TestClient(app.app, base_url='http://localhost') as admin, \
     TestClient(app.app, base_url='http://localhost') as dosen:

    # 1. Invalid or closed token renders friendly maba-form state instead of 500/404
    bad = anon.get('/api/maba-form?token=tidak-ada')
    assert bad.status_code == 200 and bad.json()['page'] == 'maba-form' and bad.json()['invite_invalid'] is True and bad.json()['invite_closed'] is False
    closed = anon.get('/api/maba-form?token=ti-uho-minat-2026')
    assert closed.status_code == 200 and closed.json()['invite_invalid'] is True and closed.json()['invite_closed'] is True

    # 2. Admin & Dosen opening active /maba-form get friendly preview (no 403)
    ac = login(admin, 'admin', creds['admin'][0]).json()['csrf']
    dc = login(dosen, 'dosen', creds['dosen'][0]).json()['csrf']
    assert admin.post('/api/minat/invite/toggle', data={'csrf': ac, 'token': 'ti-uho-minat-2026', 'is_active': '1'}, follow_redirects=True).status_code == 200
    prev_admin = admin.get('/api/maba-form?token=ti-uho-minat-2026')
    assert prev_admin.status_code == 200 and prev_admin.json()['invite_preview'] is True
    prev_dosen = dosen.get('/api/maba-form?token=ti-uho-minat-2026')
    assert prev_dosen.status_code == 200 and prev_dosen.json()['invite_preview'] is True
    print('PASS /maba-form admin & dosen friendly preview')

    # 3. Active invite while unauthenticated redirects to /login?next=... and after student login lands on /minat-saya
    unauth = anon.get('/api/maba-form?token=ti-uho-minat-2026', follow_redirects=False)
    assert unauth.status_code == 303 and '/login?next=' in unauth.headers['location']

    student_cred = next(x for x in creds['mahasiswa'] if x[0] == 'E1E124001')
    after_login = login(st, 'mahasiswa', student_cred, next_url='/maba-form?token=ti-uho-minat-2026')
    assert after_login.json()['page'] == 'minat-saya'
    sc = after_login.json()['csrf']
    saved = st.post('/api/minat/save', data={'csrf': sc, 'minat': 'Python machine learning dan UI/UX'}, follow_redirects=True)
    assert saved.status_code == 200 and saved.json()['topic3']['minat']['sumber_input'] == 'Tautan Undangan Minat'
    print('PASS /maba-form invite redirect -> student login -> minat-saya')

    # 4. Dosen minat-bimbingan & Admin optimasi-pa enriched payloads
    mb = dosen.get('/api/minat-bimbingan').json()
    assert 'interest_years' in mb and mb['interest_rows']
    op = admin.get('/api/optimasi-pa?nim=E1E124001').json()
    assert op['pa_minat'] is not None and op['pa_options']
    print('PASS enriched minat-bimbingan and optimasi-pa payloads')

    # 5. Bulk EDOM cohort assignment (admin only, period must be closed)
    assert st.post('/api/edom/assign-cohort', data={'csrf': sc, 'code': 'uji-edom-2024', 'cohort': '2024', 'course': 'Tes', 'lecturer': creds['dosen'][0][0]}).status_code == 403
    r_p = admin.post('/api/edom/period', data={'csrf': ac, 'code': '2026.1', 'label': 'EDOM Test 2026.1'}, follow_redirects=True)
    assert r_p.status_code == 200
    lect_name = admin.get('/api/edom-kelola').json()['edom_lecturers'][0]
    r_bulk = admin.post('/api/edom/assign-cohort', data={'csrf': ac, 'code': '2026.1', 'cohort': '2024', 'course': 'Data Mining', 'lecturer': lect_name}, follow_redirects=True)
    assert r_bulk.status_code == 200 and 'angkatan 2024' in (r_bulk.json().get('flash') or '').lower()
    print('PASS bulk EDOM cohort assignment')

    # 6. Topik 3 prestasi report exposes semester field for student edit and kajur review
    r_rep = st.post(
        '/api/prestasi-bukti/lapor',
        data={
            'csrf': sc,
            'semester': '3',
            'no_hp': '085241001001',
            'jenjang_prestasi': 'Saat Kuliah',
            'jenis_prestasi': 'Akademik',
            'tingkat': 'Nasional',
            'nama_kegiatan': 'GEMASTIK UX Test',
            'tempat_pelaksanaan': 'Kendari',
            'waktu_kegiatan': '2026-10-01',
            'prestasi_diraih': 'Finalis',
            'nama_pembimbing': lect_name,
        },
        follow_redirects=True,
    )
    assert r_rep.status_code == 200
    row = next(x for x in r_rep.json()['topic3']['prestasi'] if x['nama_kegiatan'] == 'GEMASTIK UX Test')
    assert row['semester'] == 3
    admin_row = next(x for x in admin.get('/api/prestasi-detail').json()['topic3_prestasi']['rows'] if x['nama_kegiatan'] == 'GEMASTIK UX Test')
    assert admin_row['semester'] == 3
    print('PASS Topik 3 semester field exposed for student & admin/kajur')
