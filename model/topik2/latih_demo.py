"""Latihan ilustratif deterministik. Tidak mengakses data mahasiswa."""
from pathlib import Path
import csv,json
import numpy as np
from sklearn.linear_model import Ridge

root = Path(__file__).parent
keys = ['ips_sem1','ips_sem2','ips_sem3','ips_sem4','ipk_sem4','sks_kumulatif_sem4']
rng=np.random.default_rng(2026)
ips=np.round(rng.uniform(1.9,4,(400,4)),2)
sks=rng.integers(13,25,(400,4))
ipk=np.round((ips*sks).sum(axis=1)/sks.sum(axis=1),2)
x=np.column_stack((ips,ipk,sks.sum(axis=1)))
y=np.rint(49+(3.2-ipk)*7+(78-x[:,-1])*.5+rng.normal(0,1,len(x)))
with (root/'demo.csv').open('w',newline='') as f:
    w=csv.writer(f)
    w.writerow(keys+['bulan'])
    w.writerows(np.column_stack((x,y)))
r=Ridge(alpha=2).fit(x,y)
m=dict(kind='demo',version='Demo Ridge 6',unit='months',features=keys,means=x.mean(axis=0).tolist(),
       coefficients=r.coef_.tolist(),intercept=float(r.predict(x.mean(axis=0)[None,:])[0]))
(root/'demo.json').write_text(json.dumps(m,indent=2),'utf-8')
