"""Uji perhitungan IPK dan batas prediksi tanpa mengakses basis data pengguna."""
import json
import os
from pathlib import Path
import sqlite3
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
os.environ['TI_MODE'] = 'demo'
os.environ.pop('DATABASE_URL', None)
from backend.app.modules.akademik.service import save_mandiri_draft, is_risky_student


class Mandiri(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        self.db.execute("CREATE TABLE students (nim TEXT PRIMARY KEY, advisor TEXT, cohort INTEGER, data TEXT, prediction TEXT)")
        self.db.execute("INSERT INTO students VALUES ('TEST', '', 2023, '{}', '{}')")
        self.recalculated = []
        self.fields = {'khs': '1'}
        for i, (ips, sks) in enumerate([(3, 12), (3.5, 20), (4, 24), (3, 12)], 1):
            self.fields[f'ips_sem{i}'] = str(ips)
            self.fields[f'sks_sem{i}'] = str(sks)

    def save(self, **updates):
        complete, _ = save_mandiri_draft(
            self.db, {}, 'TEST', {**self.fields, **updates},
            lock_fn=lambda *args: None, audit_fn=lambda *args: None,
            recalculate_fn=lambda db, ids: self.recalculated.extend(ids))
        row = self.db.execute("SELECT * FROM students").fetchone()
        return complete, json.loads(row['data']), json.loads(row['prediction'])

    def test_weighted(self):
        ok, data, _ = self.save()
        self.assertTrue(ok)
        self.assertEqual(data['ipk_sem4'], 3.5)
        self.assertEqual(data['sks_kumulatif_sem4'], 68)
        self.assertEqual(self.recalculated, ['TEST'])

    def test_ignore_client_totals(self):
        _, data, _ = self.save(ipk_sem4='4', sks_kumulatif_sem4='96')
        self.assertEqual((data['ipk_sem4'], data['sks_kumulatif_sem4']), (3.5, 68))

    def test_lock_until_confirmed(self):
        ok, data, pred = self.save(khs='')
        self.assertFalse(ok)
        self.assertFalse(data['mandiri_complete'])
        self.assertIsNone(pred['lama_studi_perkiraan_bulan'])
        self.assertFalse(self.recalculated)

    def test_draft_clears_prediction(self):
        self.db.execute('UPDATE students SET prediction=?', (json.dumps({'lama_studi_perkiraan_bulan': 54}),))
        ok, data, pred = self.save(ips_sem4='')
        self.assertFalse(ok)
        self.assertIsNone(data['ipk_sem4'])
        self.assertIsNone(data['ips_sem4'])
        self.assertIsNone(pred['lama_studi_perkiraan_bulan'])
        self.assertFalse(self.recalculated)

    def test_invalid(self):
        for key, value in [('ips_sem1','4.01'), ('sks_sem4','25'), ('sks_sem3','0'), ('ips_sem2','-1')]:
            with self.subTest(field=key), self.assertRaises(ValueError):
                self.save(**{key:value})

    def test_risk_cutoff(self):
        for status, duration, expected in [('aktif', None, False), ('aktif', 48, False), ('aktif', 49, True), ('lulus', 55, False)]:
            self.assertEqual(is_risky_student({'status_mahasiswa':status, 'prediction':{'lama_studi_perkiraan_bulan': duration}}), expected)


if __name__ == '__main__':
    unittest.main()
