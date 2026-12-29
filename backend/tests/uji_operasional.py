"""Uji SQLite operasional dengan database sementara. Wajib ada CSV lokal privat."""
import sys,os,tempfile,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
with tempfile.TemporaryDirectory() as t:
    os.environ.update(TI_MODE='operasional',MONITOR_DB=str(Path(t)/'uji.db'))
    os.environ.pop('TI_MODEL_FINAL',None)
    os.environ.pop('DATABASE_URL',None)
    from backend.app.core.database import init,connect,student_rows,recalculate
    from backend.app.core.integration_bridge import init_integration
    init()
    init_integration()
    init()
    with connect() as c:
        rows=student_rows(c)
        assert len(rows)==len({x['nim'] for x in rows})==874
        assert sum(bool(x['pembimbing_akademik']) for x in rows)==536
        assert not c.execute('SELECT COUNT(*) FROM mentoring').fetchone()[0]
        assert not c.execute('SELECT COUNT(*) FROM topik1_kelulusan').fetchone()[0]
        for x in rows:
            assert not x['mandiri_complete'] and x['prediction'].get('lama_studi_perkiraan_bulan') is None
            assert all(x.get(k) is None for k in ['ipk_sem4','sks_kumulatif_sem4']+[f'{p}_sem{i}' for i in range(1,5) for p in ['sks','ips']])
        names=set(x['pembimbing_akademik'] for x in rows if x['pembimbing_akademik'])
        print('PA unik',len(names),'tanpa gelar tercantum',sum(',' not in x for x in names))
        print('PASS 874 unik / 536 PA / 338 kosong / 0 nilai / 0 prediksi / 0 sesi demo')
        from backend.app.core.model6 import infer
        sample=dict(angkatan=2024,status_mahasiswa='aktif',ipk_sem4=3.25,sks_kumulatif_sem4=80,mandiri_complete=True)
        for i in range(1,5):
            sample['sks_sem'+str(i)]=20
            sample['ips_sem'+str(i)]=3.25
        assert infer(sample)['lama_studi_perkiraan_bulan'] is None
        from backend.app.core.model6 import load
        from backend.app.core.config import ROOT
        os.environ['TI_MODEL_FINAL']=str(ROOT/'model/topik2/demo.json')
        try:
            load(ROOT,False)
        except ValueError:
            print('PASS berkas demo ditolak sebagai model final')
        else:
            raise AssertionError('Model demo diterima dalam mode operasional')
        print('PASS data lengkap tetap terkunci tanpa model final')
