"""Provision approved demo accounts once; private configuration stays in instance/."""
import json, os
from db import DB, hash_password
from pathlib import Path

CONFIG = DB.parent / 'demo_accounts.local.json'
# Short IDs and exact dataset advisor names; NIP values live only in local config.
ADVISORS = {
    'ISNA':'Isnawaty, S.Si., MT.', 'ADHA':'Adha Mashur Sajiah, M.Eng.',
    'RIZAL':'Rizal Adi Saputra, S.T., M.Kom.', 'ASA':'Asa Hari Wibowo',
    'FID':'L.M. Fid Aksara, S.Kom., M.Kom.', 'IHSAN':'Dr. Ir. Muhammad Ihsan Sarita, M.Kom.',
    'STATIS':'Statiswaty, ST., MM.Si.'}

def provision(c):
    if not CONFIG.is_file(): return
    if c.execute("SELECT 1 FROM local_migrations WHERE name='demo_v5'").fetchone(): return
    local=json.loads(CONFIG.read_text(encoding='utf-8'));config=local['nip'];special=local['priority_students']
    if set(special)!= {'RIZAL','IHSAN','STATIS'} or len(set(special.values()))!=3:raise ValueError('Konfigurasi mahasiswa prioritas tidak valid.')
    if set(config)!=set(ADVISORS) or len(set(config.values()))!=7 or not all(isinstance(v,str) and v.isdigit() and len(v)==18 for v in config.values()):
        raise ValueError('Konfigurasi NIP lokal tidak valid.')
    accounts=[('admin','admin','Administrator','admin',None)]
    for short,advisor in ADVISORS.items():
        accounts.append(('dosen',short,advisor,'12345',config[short]))
        chosen=[]
        if short in special:
            x=c.execute('SELECT nim FROM students WHERE nim=? AND advisor=? AND cohort=2024',(special[short],advisor)).fetchone()
            if not x: raise ValueError('Mahasiswa pilihan tidak cocok dengan PA asal: '+special[short])
            chosen.append(x['nim'])
        if short not in ('IHSAN','STATIS'):
            for year,n in ((2024,3),(2023,2)):
                # Deterministic NIM selection, mandatory student first.
                pool=[r['nim'] for r in c.execute('SELECT nim FROM students WHERE advisor=? AND cohort=? ORDER BY nim',(advisor,year)) if r['nim'] not in chosen]
                need=n-(1 if year==2024 and short in special else 0)
                if len(pool)<need:raise ValueError('Mahasiswa bimbingan tidak cukup: '+advisor)
                chosen.extend(pool[:need])
        if 'student_accounts' in local:
            chosen=local['student_accounts'][short]
            years=[]
            for nim in chosen:
                r=c.execute('SELECT cohort FROM students WHERE nim=? AND advisor=?',(nim,advisor)).fetchone()
                if not r:raise ValueError('Akun mahasiswa V5 tidak cocok dengan PA: '+nim)
                years.append(r[0])
            if sorted(years)!=([2024] if short in ('IHSAN','STATIS') else [2023,2023,2024,2024,2024]) or len(set(chosen))!=len(chosen) or (short in special and special[short] not in chosen):raise ValueError('Komposisi akun V5 tidak sesuai: '+short)
        accounts.extend(('mahasiswa',nim,nim,nim,None) for nim in chosen)
    lines=['AKUN V6 — SIMULASI LOKAL. Jangan unggah atau bagikan ke umum.', 'Sandi awal dapat digunakan di localhost atau mode demo online khusus. Akun lama tidak direset.']
    for role,login,ref,pw,nip in accounts:
        existing=c.execute('SELECT * FROM users WHERE role=? AND login=? COLLATE NOCASE',(role,login)).fetchone()
        if existing and existing['ref']!=ref:raise ValueError('Konflik login: '+login)
        if existing:uid=existing['id']; label='(sandi lama tetap)'
        else:
            uid=c.execute('INSERT INTO users(role,login,ref,password,must_change,local_initial) VALUES(?,?,?,?,1,1)',(role,login,ref,hash_password(pw))).lastrowid;label=pw
        if nip:
            owner=c.execute('SELECT user_id FROM login_aliases WHERE role=? AND alias=? COLLATE NOCASE',(role,nip)).fetchone()
            if owner and owner[0]!=uid:raise ValueError('Konflik alias NIP.')
            c.execute('INSERT OR IGNORE INTO login_aliases(role,alias,user_id) VALUES(?,?,?)',(role,nip,uid))
        name=ref
        if role=='mahasiswa':name=json.loads(c.execute('SELECT data FROM students WHERE nim=?',(ref,)).fetchone()[0])['Nama_Mahasiswa']
        lines.append(f'{role} | {login} | {label} | {name}'+(f' | NIP {nip}' if nip else ''))
    out=DB.parent/'AKUN_LOGIN_V6.txt';out.write_text('\n'.join(lines)+'\n',encoding='utf-8');os.chmod(out,0o600)
    c.execute("INSERT INTO local_migrations VALUES('demo_v5')")
    print('Akun V6 disiapkan:',out)
