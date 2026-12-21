"""Optimasi query notifikasi V7.1 tanpa mengganti seluruh app.py."""
from pathlib import Path
from datetime import datetime
import ast
import sys

path = Path('app.py')
if not path.is_file():
    sys.exit('GAGAL: jalankan dari folder monitoring-ti-uho yang berisi app.py.')
source = path.read_text(encoding='utf-8')
old_render = """    if u:
        with connect() as c:
            if u['role']=='dosen': context['unread']=sum(a['read_at'] is None for a in active_alerts(u,c));context['display_name']=u['ref']
            elif u['role']=='admin':context['unread']=0;context['display_name']='Administrator'
            else:context['unread']=sum(n['read_at'] is None for n in notes(u,c));context['display_name']=json.loads(owned(u,c,u['ref'])['data'])['Nama_Mahasiswa']
"""
new_render = """    if u:
        if u['role']=='dosen':
            if 'unread' not in context:
                with connect() as c:
                    context['unread']=sum(a['read_at'] is None for a in active_alerts(u,c))
            context['display_name']=u['ref']
        elif u['role']=='admin':
            context['unread']=0;context['display_name']='Administrator'
        else:
            with connect() as c:
                context['unread']=sum(n['read_at'] is None for n in notes(u,c));context['display_name']=json.loads(owned(u,c,u['ref'])['data'])['Nama_Mahasiswa']
"""
old_detail = """    with connect() as c:s=sanitize(decode(owned(u,c,nim)));ns=notes(u,c,nim);alerts=[a for a in active_alerts(u,c) if a['nim']==nim] if u['role']=='dosen' else []
    return render(req,'page.html',u=u,page='detail',title='Detail Akademik Mahasiswa',s=s,history=ns,alerts=alerts,course=COURSES,chart=chart([s]))
"""
new_detail = """    with connect() as c:
        s=sanitize(decode(owned(u,c,nim)));ns=notes(u,c,nim)
        all_alerts=active_alerts(u,c) if u['role']=='dosen' else []
    unread=sum(a['read_at'] is None for a in all_alerts)
    alerts=[a for a in all_alerts if a['nim']==nim]
    return render(req,'page.html',u=u,page='detail',title='Detail Akademik Mahasiswa',s=s,history=ns,alerts=alerts,course=COURSES,chart=chart([s]),unread=unread)
"""
old_page = "    for a in alerts:a['name']=json.loads(a['data'])['Nama_Mahasiswa']\n    try:sem=max(1,min(4,int(req.query_params.get('sem','4'))))"
new_page = "    unread=sum(a['read_at'] is None for a in alerts)\n" + old_page
old_call = "return render(req,'page.html',u=u,page=page,title=allowed[page],rows=rows,"
new_call = "return render(req,'page.html',u=u,page=page,title=allowed[page],unread=unread,rows=rows,"
replacements = [(old_render,new_render),(old_detail,new_detail),(old_page,new_page),(old_call,new_call)]
if all(new in source for _,new in replacements):
    sys.exit('Optimasi ini sudah diterapkan. Tidak ada perubahan.')
updated=source
for old,new in replacements:
    if updated.count(old)!=1:
        sys.exit('GAGAL: struktur app.py berbeda dari versi V7.1. Tidak ada file yang diubah.')
    updated=updated.replace(old,new,1)
try:
    ast.parse(updated, filename='app.py')
    compile(updated,'app.py','exec')
except SyntaxError as exc:
    sys.exit(f'GAGAL: pemeriksaan sintaks: {exc}. Tidak ada file yang diubah.')
backup=path.with_name('app.before-loading-'+datetime.now().strftime('%Y%m%d-%H%M%S')+'.py')
if backup.exists():
    sys.exit('GAGAL: nama backup sudah ada. Tidak ada file yang diubah.')
backup.write_bytes(path.read_bytes())
path.write_text(updated,encoding='utf-8')
print('OPTIMASI LOADING BERHASIL')
print('Backup:',backup.name)
print('Animasi, autentikasi, dataset, dan storage.py tidak diubah.')
