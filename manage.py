import argparse,getpass
from db import init,connect,create_account
p=argparse.ArgumentParser();p.add_argument('role',choices=['admin','dosen','mahasiswa','list']);p.add_argument('ref',nargs='?');p.add_argument('--login');a=p.parse_args();init()
with connect() as c:
    if a.role=='list':
        for r in c.execute('SELECT advisor,count(*) n FROM students GROUP BY advisor ORDER BY advisor'):print(r['advisor'] or '(tanpa PA)',r['n'])
    else:
        if not a.ref and a.role!='admin':p.error('Masukkan NIM atau nama Dosen_PA persis dari dataset.')
        pw=getpass.getpass('Sandi baru (kosong = buat otomatis): ');login,password=create_account(c,a.role,a.ref or 'Administrator',a.login,pw or None);print('Login:',login,'\nSandi:',password)
