"""Explicit, non-destructive V5.4 SQLite -> V6 database migration.
The new dataset is authoritative; preserve only reconciled identities and guidance.
Never copy predictions/alerts from the previous model into the active queue.
"""
import argparse,json,sqlite3,unicodedata,re
from pathlib import Path
from db import init,connect,DB

def norm(s):return ' '.join(unicodedata.normalize('NFKC',s or '').casefold().split())
def migrate(source):
    source=Path(source).resolve()
    if not source.is_file() or source==DB.resolve():raise ValueError('Pilih file monitor.db V5.4 yang terpisah.')
    src=sqlite3.connect(source.as_uri()+'?mode=ro',uri=True);src.row_factory=sqlite3.Row
    try:
        legacy={r['nim']:json.loads(r['data']) for r in src.execute('SELECT nim,data FROM students')}
        old_users=list(src.execute('SELECT * FROM users'));old_notes=list(src.execute('SELECT * FROM notes'));old_aliases=list(src.execute('SELECT * FROM login_aliases'))
        init();report={'akun_dipertahankan':0,'catatan_dipertahankan':0,'akun_perlu_rekonsiliasi':[],'catatan_perlu_rekonsiliasi':[],'catatan':'Prediksi dan peringatan model lama tidak dipindahkan. Database V5.4 tetap utuh.'}
        with connect() as c:
            if c.execute("SELECT 1 FROM local_migrations WHERE name='migrate_v5_v6'").fetchone():raise RuntimeError('Migrasi sudah pernah dilakukan; tidak diulang.')
            current={r['nim']:json.loads(r['data']) for r in c.execute('SELECT nim,data FROM students')};advisors={s['Dosen_PA'] for s in current.values()}
            matched={nim for nim in legacy.keys()&current.keys() if norm(legacy[nim].get('Nama_Mahasiswa'))==norm(current[nim].get('Nama_Mahasiswa'))}
            id_map={}
            for u in old_users:
                role,login,ref=u['role'],u['login'],u['ref']
                if (role=='mahasiswa' and ref not in matched) or (role=='dosen' and ref not in advisors) or role not in ('mahasiswa','dosen','admin'):
                    report['akun_perlu_rekonsiliasi'].append({'role':role,'login':login,'ref':ref});continue
                new=c.execute('SELECT id,ref FROM users WHERE role=? AND login=? COLLATE NOCASE',(role,login)).fetchone()
                if new and new['ref']!=ref:
                    report['akun_perlu_rekonsiliasi'].append({'role':role,'login':login,'ref':ref,'alasan':'Konflik referensi akun'});continue
                data=(u['password'],u['must_change'],u['local_initial'],u['auth_version']+1)
                if new:
                    c.execute('UPDATE users SET password=?,must_change=?,local_initial=?,auth_version=? WHERE id=?',data+(new['id'],));uid=new['id']
                else:uid=c.execute('INSERT INTO users(role,login,ref,password,must_change,local_initial,auth_version) VALUES(?,?,?,?,?,?,?)',(role,login,ref)+data).lastrowid
                id_map[u['id']]=uid;report['akun_dipertahankan']+=1
            for a in old_aliases:
                if a['user_id'] not in id_map:continue
                owner=c.execute('SELECT user_id FROM login_aliases WHERE role=? AND alias=? COLLATE NOCASE',(a['role'],a['alias'])).fetchone()
                if owner and owner[0]!=id_map[a['user_id']]:raise RuntimeError('Konflik alias login; migrasi dibatalkan.')
                c.execute('INSERT OR IGNORE INTO login_aliases(role,alias,user_id) VALUES(?,?,?)',(a['role'],a['alias'],id_map[a['user_id']]))
            for n in old_notes:
                if n['nim'] not in matched or current[n['nim']]['Dosen_PA']!=n['advisor']:
                    report['catatan_perlu_rekonsiliasi'].append({'id':n['id'],'nim':n['nim'],'alasan':'Identitas atau PA berbeda; catatan tetap di DB lama'});continue
                c.execute('INSERT INTO notes(nim,advisor,body,scheduled,shared,created,read_at) VALUES(?,?,?,?,?,?,?)',tuple(n[k] for k in ('nim','advisor','body','scheduled','shared','created','read_at')));report['catatan_dipertahankan']+=1
            c.execute("INSERT INTO local_migrations VALUES('migrate_v5_v6')")
        out=DB.parent/'LAPORAN_MIGRASI_V6.local.json';out.write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf-8');print('Migrasi selesai. Periksa',out);return report
    finally:src.close()

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('database_v5');a=p.parse_args();migrate(a.database_v5)
