"""Launcher Windows lokal, tanpa mengubah paket Python sistem."""
import sys, os, threading, time, webbrowser, urllib.request, zipfile, socket, json
from pathlib import Path
ROOT=Path(__file__).resolve().parent
os.chdir(ROOT)
if sys.version_info[:2]!=(3,12) or sys.maxsize < 2**32:
    sys.exit("Gunakan Python 3.12 x64.")
mode='operasional' if '--operasional' in sys.argv else 'demo'
db=ROOT/'instance'/mode/'portal.db'
os.environ.update(TI_MODE=mode,MONITOR_DB=str(db),MONITOR_LOCAL_ONLY="1",DATABASE_URL="")
sys.dont_write_bytecode=True
deps=ROOT/'runtime312'
if (ROOT/'runtime312.zip').exists():
    if not (deps/'.lengkap').exists():
        print('Menyiapkan dependensi lokal. Tunggu hingga selesai...',flush=True)
        with zipfile.ZipFile(ROOT/'runtime312.zip') as z:
            z.extractall(deps)
        (deps/'.lengkap').touch()
    sys.path.insert(0,str(deps))
sys.path.insert(0,str(ROOT))
if '--uji' in sys.argv:
    import runpy
    runpy.run_path('backend/tests/test_revisi_topik2_v10.py',run_name='__main__')
    sys.exit(0)
import uvicorn
from backend.app.main import app
port=8766 if mode=='operasional' else 8765
base=f'http://127.0.0.1:{port}'
server=uvicorn.Server(uvicorn.Config(app,host='127.0.0.1',port=port,access_log=False))
check='--cek' in sys.argv
success=threading.Event()
def ready():
    for _ in range(240):
        if server.started:
            try:
                with urllib.request.urlopen(base+'/api/',timeout=5) as resp:
                    assert json.load(resp)['csrf']
                with urllib.request.urlopen(base+'/',timeout=5) as resp:
                    assert b'id="root"' in resp.read()
                print('Portal',mode,base,flush=True)
                print('Login Kajur',base+'/kajur/login',flush=True)
                print('Daftar akun awal privat:',db.parent/'AKUN_LOKAL.txt',flush=True)
                success.set()
                if check:
                    print('PASS HTTP',mode,flush=True)
                    server.should_exit=True
                else:
                    webbrowser.open(base)
                return
            except Exception as exc:
                print(type(exc).__name__,flush=True)
        time.sleep(.5)
    server.should_exit=True
threading.Thread(target=ready,daemon=True).start()
server.run()
if not success.is_set():sys.exit('Portal tidak berhasil dimulai. Periksa port dan log di atas.')
