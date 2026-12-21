"""Export the fitted, trusted Colab artifact (no training), ideally with sklearn 1.6.1."""
import hashlib,json,sys
from pathlib import Path
import joblib

def convert(source,manifest):
    meta=json.loads(Path(manifest).read_text());digest=hashlib.sha256(Path(source).read_bytes()).hexdigest()
    if digest!=meta['sha256']:raise ValueError('SHA-256 tidak cocok')
    b=joblib.load(source);m=b['model'];assert m.method=='sigmoid' and list(m.classes_)==[0,1]
    folds=[]
    for c in m.calibrated_classifiers_:
        p=c.estimator.named_steps; prep=p['prep']; num,bin=prep.transformers_[:2]; n=num[1].named_steps;lr=p['model'];cal=c.calibrators[0]
        assert num[0]=='num' and bin[0]=='bin' and prep.remainder=='drop' and list(lr.classes_)==[0,1]
        folds.append(dict(features=list(num[2])+list(bin[2]),fill=n['imputer'].statistics_.tolist()+bin[1].statistics_.tolist(),center=n['scale'].mean_.tolist()+[0]*len(bin[2]),scale=n['scale'].scale_.tolist()+[1]*len(bin[2]),coef=lr.coef_[0].tolist(),intercept=float(lr.intercept_[0]),a=float(cal.a_),b=float(cal.b_)))
    return dict(id=digest,version='LogisticRegression|D_inti|sigmoid|sklearn 1.6.1',kind='final_colab',train_end=2022,folds=folds,capacity=float(b['kapasitas_pa']),groups=b['grup_faktor'],names=b['nama_faktor'],reference={k:float(b['referensi'][k]) for ks in b['grup_faktor'].values() for k in ks},metadata=meta)
if __name__=='__main__':
    model=convert(sys.argv[1],sys.argv[2]);Path(sys.argv[3]).write_text(json.dumps(model,indent=2,allow_nan=False))
