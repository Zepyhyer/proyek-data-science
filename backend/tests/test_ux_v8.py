"""Regression & UX flow tests for V8 improvements (invite flow, role previews, bulk EDOM, Topik 3 semester)."""
import os, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
os.environ['MONITOR_DB'] = str(Path(tempfile.mkdtemp()) / 'ux-v8.db')
os.environ.pop('DATABASE_URL', None)
os.environ.pop('MONITOR_TEST_FIXTURES', None)

from fastapi.testclient import TestClient
import app
from backend.app.core.database import connect

ROOT = Path(__file__).resolve().parents[2]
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

    # 3. Active invite allows unauthenticated Maba submission directly (no login redirect) while protecting existing student names/accounts
    unauth = anon.get('/api/maba-form?token=ti-uho-minat-2026', follow_redirects=False)
    assert unauth.status_code == 200
    maba_data = unauth.json()
    assert maba_data['page'] == 'maba-form' and maba_data['invite_invalid'] is False and maba_data['invite']['token'] == 'ti-uho-minat-2026'
    maba_csrf = maba_data['csrf']

    # Reject mismatched name for existing registered NIM
    bad_name = anon.post('/api/maba-form/submit', data={
        'csrf': maba_csrf,
        'token': 'ti-uho-minat-2026',
        'nim': 'E1E124001',
        'nama_lengkap': 'Nama Palsu Tidak Cocok',
        'angkatan': '2024',
        'minat': 'Python machine learning',
    }, follow_redirects=False)
    assert bad_name.status_code == 400

    # New/unregistered Maba can submit directly without logging in and sees instant recommendations
    ok_maba = anon.post('/api/maba-form/submit', data={
        'csrf': maba_csrf,
        'token': 'ti-uho-minat-2026',
        'nim': 'E1E126999',
        'nama_lengkap': 'Siti Maba Baru',
        'angkatan': '2026',
        'no_hp': '081234567890',
        'minat': 'Python machine learning dan UI/UX Figma',
        'prestasi_sma': 'Juara 1 Lomba Desain Pelajar',
    }, follow_redirects=True)
    assert ok_maba.status_code == 200
    res_json = ok_maba.json()
    assert res_json['maba_result']['nim'] == 'E1E126999' and res_json['maba_result']['recommendations']
    assert 'Siti Maba Baru' in str(admin.get('/api/minat-bakat?q=E1E126999').json()['topic3']['table_rows'])

    # Portal-logged-in student flow remains protected against anonymous overwrite after saving via Portal Mahasiswa
    student_cred = next(x for x in creds['mahasiswa'] if x[0] == 'E1E124001')
    after_login = login(st, 'mahasiswa', student_cred, next_url='/maba-form?token=ti-uho-minat-2026')
    assert after_login.json()['page'] == 'minat-saya'
    sc = after_login.json()['csrf']
    saved = st.post('/api/minat/save', data={'csrf': sc, 'minat': 'Python machine learning dan UI/UX'}, follow_redirects=True)
    assert saved.status_code == 200 and saved.json()['topic3']['minat']['sumber_input'] == 'Tautan Undangan Minat'
    saved_portal = st.post('/api/minat/save', data={'csrf': sc, 'minat': 'React TypeScript Web'}, follow_redirects=True)
    assert saved_portal.status_code == 200 and saved_portal.json()['topic3']['minat']['sumber_input'] == 'Portal Mahasiswa'
    blocked = anon.post('/api/maba-form/submit', data={
        'csrf': maba_csrf,
        'token': 'ti-uho-minat-2026',
        'nim': 'E1E124001',
        'nama_lengkap': saved_portal.json()['display_name'],
        'angkatan': '2024',
        'minat': 'Coba timpa akun portal',
    }, follow_redirects=False)
    assert blocked.status_code == 400
    print('PASS /maba-form direct no-login submit + name/portal protection')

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
    st_p2 = st.get('/api/prestasi').json()
    assert any(x['nama_kegiatan'] == 'GEMASTIK UX Test' for x in st_p2.get('topic3_prestasi_items', []))
    ad_p2 = admin.get('/api/prestasi').json()
    assert ad_p2.get('topic3_prestasi_pending', 0) >= 1
    rd = st.post('/api/read-notifications', data={'csrf': sc, 'next': '/peringatan'}, follow_redirects=True)
    assert rd.status_code == 200 and rd.json()['page'] == 'peringatan'
    print('PASS Topik 3 semester field & unified prestasi / notification flow')

    # 7. Kajur-only /audit-model, 360 student detail, and urgent vs info alerts split
    with TestClient(app.app, base_url='http://localhost') as kajur:
        login(kajur, 'kajur', creds['kajur'][0])
        assert kajur.get('/api/audit-model').status_code == 200
        assert admin.get('/api/audit-model').status_code in (403, 404)
        assert dosen.get('/api/audit-model').status_code in (403, 404)
        assert st.get('/api/audit-model').status_code in (403, 404)
        d360 = kajur.get('/api/detail/E1E124001').json().get('detail_360') or {}
        assert 'minat' in d360 and 'prestasi_berkas' in d360 and d360['minat'] is not None
        p_all = admin.get('/api/peringatan').json()
        p_action = admin.get('/api/peringatan?scope=action').json()
        p_info = admin.get('/api/peringatan?scope=info').json()
        assert p_all['unread'] == p_all['urgent_unread']
        assert all(x['urgent'] for x in p_action['alerts'])
        assert all(not x['urgent'] for x in p_info['alerts'])
        assert p_all['urgent_total'] < (p_all['urgent_total'] + p_all['info_total'])
        print('PASS Kajur-only audit-model, 360 detail, and urgent vs info notification split')

        # 8. University academic workflows: TA pending isolation, similarity metadata, duplicate guard, stage transition, semester limit, PA transfer
        # 8a. Future semester rejected for cohort 2024 on prestasi-bukti/lapor
        r_fut = st.post('/api/prestasi-bukti/lapor', data={
            'csrf': sc, 'semester': '18', 'no_hp': '085241001001',
            'jenjang_prestasi': 'Saat Kuliah', 'jenis_prestasi': 'Akademik', 'tingkat': 'Nasional',
            'nama_kegiatan': 'Future Sem Test', 'tempat_pelaksanaan': 'Kendari',
            'waktu_kegiatan': '2026-10-01', 'prestasi_diraih': 'Juara 1', 'nama_pembimbing': lect_name,
        })
        assert r_fut.status_code == 400
        # 8b. Admin prestasi-bukti verify marks 'Terverifikasi Admin Prodi' instead of Kajur
        r_ver_adm = admin.post(f"/api/prestasi-bukti/{row['id']}/verify", data={'csrf': ac, 'status': 'Terverifikasi Kajur', 'catatan': 'Berkas lengkap'}, follow_redirects=True)
        assert r_ver_adm.status_code == 200
        chk_row = next(x for x in admin.get('/api/prestasi-detail').json()['topic3_prestasi']['rows'] if x['id'] == row['id'])
        assert chk_row['status_verifikasi'] == 'Terverifikasi Admin Prodi'

        # 8c. TA submission (Opsi 1 two-stage SOP + optional PDF/DOCX uploads):
        # 1) Allow JSON submit without files -> cancel; valid PDF+DOCX submit -> status='Menunggu' with empty P1/P2/Penguji & similarity recorded; duplicate rejected.
        # 2) Admin selects P1+P2 using /api/topik1/rekomendasi -> status='Ditetapkan' (still NOT in exam_candidates because Penguji empty).
        # 3) Pembimbing (Kajur here as P1/P2) gives ACC Layak Ujian.
        # 4) Admin assigns Penguji -> enters exam_candidates for Friday scheduling!
        r_no_file = st.post('/api/topik1/pengajuan', headers={'x-csrf-token': sc}, json={'judul': 'Judul Tanpa Berkas', 'abstrak': '', 'kbk': 'KCV'})
        assert r_no_file.status_code == 200 and not r_no_file.json()['item'].get('has_surat_pa')
        assert st.post(f"/api/topik1/pengajuan/{r_no_file.json()['item']['id']}/batal", headers={'x-csrf-token': sc}, json={}).status_code == 200
        import io as _io, zipfile as _zf
        _pdf = b'%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n'
        _buf = _io.BytesIO()
        with _zf.ZipFile(_buf, 'w', _zf.ZIP_DEFLATED) as _z:
            _z.writestr('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')
            _z.writestr('word/document.xml', '<w:document/>')
        _docx = _buf.getvalue()
        r_ta = st.post(
            '/api/topik1/pengajuan',
            headers={'x-csrf-token': sc},
            data={'judul': 'Sistem Deteksi Penyakit Daun Kakao Berbasis Deep Learning', 'abstrak': 'CNN untuk klasifikasi', 'kbk': 'KCV'},
            files={
                'surat_pa': ('pengajuan.pdf', _pdf, 'application/pdf'),
                'surat_kbk': ('bimbingan.docx', _docx, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
            },
        )
        assert r_ta.status_code == 200
        ta_item = r_ta.json()['item']
        assert ta_item['status'] == 'Otomatis' and ta_item['p1_key'] and ta_item['p2_key'] and ta_item['p1_key'] != ta_item['p2_key'] and not ta_item['penguji_keys_list']
        assert ta_item.get('has_surat_pa') and ta_item.get('has_surat_kbk')
        assert ta_item.get('kemiripan_skor') is not None
        assert st.get(ta_item['surat_pa_url']).status_code == 200
        assert admin.get(ta_item['surat_kbk_url']).status_code == 200
        assert st.post(
            '/api/topik1/pengajuan',
            headers={'x-csrf-token': sc},
            data={'judul': 'Judul Kedua Saat Masih Aktif', 'abstrak': '', 'kbk': 'KCV'},
            files={
                'surat_pa': ('pengajuan2.pdf', _pdf, 'application/pdf'),
                'surat_kbk': ('bimbingan2.docx', _docx, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
            },
        ).status_code == 400
        cands_before = [c['nim'] for c in admin.get('/api/topik1/jadwal').json()['exam_candidates']]
        assert 'E1E124001' not in cands_before
        rec_p1 = admin.post('/api/topik1/rekomendasi', headers={'x-csrf-token': ac}, json={'title': ta_item['judul'], 'abstract': ta_item['abstrak'], 'role': 'P1', 'kbk': 'KCV', 'top_k': 3}).json()['rows']
        p1_pick = rec_p1[0]['key']
        rec_p2 = admin.post('/api/topik1/rekomendasi', headers={'x-csrf-token': ac}, json={'title': ta_item['judul'], 'abstract': ta_item['abstrak'], 'role': 'P2', 'p1': p1_pick, 'kbk': 'KCV', 'top_k': 3}).json()['rows']
        p2_pick = next(x['key'] for x in rec_p2 if x['key'] != p1_pick)
        r_tetap = admin.post(f"/api/topik1/pengajuan/{ta_item['id']}/tetapkan", headers={'x-csrf-token': ac}, json={'p1': p1_pick, 'p2': p2_pick, 'catatan': 'Tahap 1: Pembimbing disahkan'})
        assert r_tetap.status_code == 200 and r_tetap.json()['item']['status'] == 'Ditetapkan' and not r_tetap.json()['item']['penguji_keys_list']
        cands_after_p = [c['nim'] for c in admin.get('/api/topik1/jadwal').json()['exam_candidates']]
        assert 'E1E124001' not in cands_after_p
        kc = kajur.get('/api/dashboard').json()['csrf']
        r_acc = kajur.post(f"/api/topik1/pengajuan/{ta_item['id']}/acc-pembimbing", headers={'x-csrf-token': kc}, json={})
        assert r_acc.status_code == 200 and r_acc.json()['item']['acc_pembimbing'] is True
        rec_u = admin.post('/api/topik1/rekomendasi', headers={'x-csrf-token': ac}, json={'title': ta_item['judul'], 'abstract': ta_item['abstrak'], 'role': 'Penguji', 'p1': p1_pick, 'p2': p2_pick, 'top_k': 3}).json()['rows']
        u_picks = [x['key'] for x in rec_u[:2] if x['key'] not in (p1_pick, p2_pick)]
        r_uji = admin.post(f"/api/topik1/pengajuan/{ta_item['id']}/tetapkan", headers={'x-csrf-token': ac}, json={'p1': p1_pick, 'p2': p2_pick, 'penguji': u_picks, 'catatan': 'Tahap 2: Tim Penguji ditetapkan'})
        assert r_uji.status_code == 200 and len(r_uji.json()['item']['penguji_keys_list']) == len(u_picks)
        cands_after = [c['nim'] for c in admin.get('/api/topik1/jadwal').json()['exam_candidates']]
        assert 'E1E124001' in cands_after

        # 8d. Monitoring stage transition (Proposal -> Skripsi -> Wisuda)
        mon_row = next(r for r in admin.get('/api/topik1/monitoring').json()['rows'] if r['tahap'] != 'Wisuda')
        r_stg = admin.post(f"/api/topik1/monitoring/{mon_row['nim']}/tahap", headers={'x-csrf-token': ac}, json={'tahap': 'Skripsi'})
        assert r_stg.status_code == 200 and r_stg.json()['result']['tahap'] == 'Skripsi'
        r_wis = admin.post(f"/api/topik1/monitoring/{mon_row['nim']}/tahap", headers={'x-csrf-token': ac}, json={'tahap': 'Wisuda'})
        assert r_wis.status_code == 200 and r_wis.json()['result']['tahap'] == 'Wisuda'

        # 8e. PA change request (student with PA -> Kajur approves transfer)
        pa_cur = st.get('/api/pa').json()['current']
        if pa_cur and pa_cur.get('pembimbing_akademik'):
            other_pa = next(x['name'] for x in st.get('/api/pa').json()['available'] if x['name'] != pa_cur['pembimbing_akademik'])
            r_tr = st.post('/api/pa/change-request', data={'csrf': sc, 'advisor': other_pa, 'reason': 'Pindah bidang riset'}, follow_redirects=True)
            assert r_tr.status_code == 200
            tr_id = st.get('/api/pa').json()['pa_requests'][0]['id']
            assert dosen.post(f'/api/pa/{tr_id}/decision', data={'csrf': dc, 'action': 'approve'}).status_code in (403, 404)
            assert kajur.post(f'/api/pa/{tr_id}/decision', data={'csrf': kc, 'action': 'approve', 'note': 'Disetujui Kajur'}, follow_redirects=True).status_code == 200
            assert st.get('/api/pa').json()['current']['pembimbing_akademik'] == other_pa

        # 8f. EDOM /edom/data includes live portal_aggregates / portal_periods and ranks lecturers by average meetings/class
        ed_json = admin.get('/api/edom/data').json()
        assert 'portal_aggregates' in ed_json and 'portal_periods' in ed_json
        perk_dosen = admin.get('/api/edom/data?semester=2026.1').json()['perkuliahan']['dosen']
        assert len(perk_dosen) >= 10
        assert perk_dosen[0]['rata_pertemuan_per_kelas'] >= perk_dosen[1]['rata_pertemuan_per_kelas']
        assert perk_dosen[0]['rata_pertemuan_per_kelas'] >= 8.0 and perk_dosen[0]['total_pertemuan'] < max(d['total_pertemuan'] for d in perk_dosen)
        print('PASS university academic workflow rules (TA pending/ACC/stages, semester guard, PA transfer, live EDOM)')

        # 9. Academic CRUD (create, edit + recalculate + audit, CSV import/template, Kajur-only delete) & enriched payloads
        assert st.post('/api/mahasiswa/create', data={'csrf': sc, 'nim': 'E1E126888', 'nama_mahasiswa': 'A', 'angkatan': '2026'}).status_code == 403
        assert dosen.post('/api/detail/E1E124001/academic', data={'csrf': dc, 'nama_mahasiswa': 'X', 'angkatan': '2024', 'reason': 'x'}).status_code == 403
        assert admin.post('/api/detail/E1E124001/delete', data={'csrf': ac, 'confirm_nim': 'E1E124001', 'reason': 'x'}).status_code == 403

        r_add = admin.post('/api/mahasiswa/create', data={
            'csrf': ac, 'nim': 'E1E124888', 'nama_mahasiswa': 'Mhs Uji Akademik 2024', 'angkatan': '2024',
            'status_mahasiswa': 'aktif', 'status_sem1': 'aktif', 'ips_sem1': '3.60', 'jml_mk_mengulang': '0',
        }, follow_redirects=True)
        assert r_add.status_code == 200 and r_add.json()['s']['NIM'] == 'E1E124888'

        # Consistency validation: reject IPS filled on a cuti semester
        r_bad_edit = admin.post('/api/detail/E1E124888/academic', data={
            'csrf': ac, 'nama_mahasiswa': 'Mhs Uji Akademik 2024', 'angkatan': '2024', 'status_mahasiswa': 'aktif',
            'status_sem1': 'cuti', 'ips_sem1': '3.50', 'reason': 'Uji validasi',
        }, follow_redirects=False)
        assert r_bad_edit.status_code == 400

        # Valid complete Sem 1-4 academic update triggers prediction recalculation and audit log
        r_ok_edit = admin.post('/api/detail/E1E124888/academic', data={
            'csrf': ac, 'nama_mahasiswa': 'Mhs Uji Akademik 2024', 'angkatan': '2024', 'status_mahasiswa': 'aktif',
            'status_sem1': 'aktif', 'ips_sem1': '3.50', 'status_sem2': 'aktif', 'ips_sem2': '3.55',
            'status_sem3': 'aktif', 'ips_sem3': '3.45', 'status_sem4': 'aktif', 'ips_sem4': '3.50',
            'ipk_sem4': '3.50', 'sks_kumulatif_sem4': '84', 'jml_mk_mengulang': '0',
            'reason': 'Sinkronisasi nilai KHS Sem 1-4',
        }, follow_redirects=True)
        assert r_ok_edit.status_code == 200
        d_edit = r_ok_edit.json()
        assert d_edit['s']['prediction']['lama_studi_perkiraan_bulan'] is not None
        assert d_edit['cohort_benchmark']['angkatan'] == 2024
        assert any(a['action'] == 'Perbarui data akademik' and a['target'] == 'E1E124888' for a in kajur.get('/api/audit?q=E1E124888').json()['audit_rows'])

        # CSV template & batch import
        tpl = admin.get('/api/mahasiswa/template-csv')
        assert tpl.status_code == 200 and 'sks_kumulatif_sem4' in tpl.text
        csv_body = (
            "nim,nama_mahasiswa,angkatan,status_mahasiswa,status_sem1,ips_sem1\n"
            "E1E126889,Maba Impor CSV,2026,aktif,aktif,3.75\n"
        ).encode('utf-8')
        r_imp = admin.post('/api/mahasiswa/import', data={'csrf': ac}, files={'file': ('maba.csv', csv_body, 'text/csv')}, follow_redirects=True)
        assert r_imp.status_code == 200 and '1 ditambah' in (r_imp.json()['flash'] or '')

        # Report & prediction enrichments + student_status filter
        lap = kajur.get('/api/laporan?student_status=aktif').json()
        assert lap['cohort_summary'] and 'safe_pct' in lap['cohort_summary'][0] and 'risk_breakdown' in lap
        assert all(row['status_mahasiswa'] == 'aktif' for row in lap['table_rows'])

        # Kajur-only safe delete: succeeds for brand-new unused student, blocked for active student with history/account
        assert kajur.post('/api/detail/E1E124001/delete', data={'csrf': kc, 'confirm_nim': 'E1E124001', 'reason': 'Uji blokir'}).status_code == 409
        r_del = kajur.post('/api/detail/E1E126889/delete', data={'csrf': kc, 'confirm_nim': 'E1E126889', 'reason': 'Hapus data uji CSV'}, follow_redirects=True)
        assert r_del.status_code == 200
        assert kajur.get('/api/detail/E1E126889').status_code == 404
        print('PASS Fase 1 Academic CRUD, CSV import, enriched reports, and safe Kajur delete')

        # 10. Role route guards & SPA navigation consistency checks
        assert st.get('/api/mahasiswa').status_code == 404
        assert st.get('/api/monitoring').status_code == 200 and all(k != 'mahasiswa' for k, _, _ in st.get('/api/monitoring').json()['nav'])
        assert st.get('/api/prediksi').status_code == 200 and all(k != 'mahasiswa' for k, _, _ in st.get('/api/prediksi').json()['nav'])
        assert admin.get('/api/audit').status_code == 403
        assert kajur.get('/api/audit').status_code == 200
        print('PASS Role route guards & navigation consistency')
