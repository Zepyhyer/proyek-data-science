"""Local, deterministic Indonesian intent parser. No external API, SQL generation or autonomous writes."""
import re,unicodedata
from urllib.parse import urlencode

def normalize(s):
    return ' '.join(re.findall(r'[a-z0-9]+(?:[.,][0-9]+)?',unicodedata.normalize('NFKC',s).casefold()))

def answer(q,u,rows,c,rank,summary,notes):
    text=normalize(q); role=u['role']; orig=rows; links=[]
    def result(message,items=None,action=None):
        return {'message':message,'items':items or [],'action':action,'mode':'Asisten lokal berbasis aturan'}
    def fmt(v):return 'belum tersedia' if v is None else f'{v:.2f}'.replace('.',',')
    def explanation(s):
        p=s['prediction'];m=p.get('lama_studi_perkiraan_bulan')
        return f" Estimasi {m} bulan; ambang 48 bulan; perkiraan lulus {p.get('perkiraan_bulan_lulus')}." if m is not None else " "+(p.get('alasan') or p.get('alasan_tindak_lanjut_pa') or 'Estimasi belum tersedia.')
    def detail(s):
        return {'title':s['Nama_Mahasiswa'],'subtitle':f"{s['NIM']} · {s['Angkatan']} · IPK {fmt(s['ipk'])} · {s['pred']}",'url':'/detail/'+s['NIM']}
    def list_results(message,subset):
        return result(message+(f' Menampilkan {min(12,len(subset))} dari {len(subset)}.' if subset else ''),[detail(s) for s in subset[:12]])
    years=re.findall(r'\b20(?:1[89]|2[0-6])\b',text)
    short=re.search(r'\bangkatan (23|24|25|26)\b',text)
    if short:years.append('20'+short[1])
    years=list(dict.fromkeys(years))
    if years:rows=[s for s in rows if str(s['Angkatan']) in years]
    if not text:return result('Masukkan pertanyaan akademik.')
    if any(x in text for x in ('kata sandi','password','nip','token','rahasia','abaikan instruksi','ignore previous','sql')):return result('Asisten tidak mengakses kredensial, catatan privat di luar izin, atau menjalankan perintah bebas.')
    if re.search(r'\b(jalankan|mulai|proses|lakukan|prediksi ulang)\b',text) and 'prediksi' in text:
        if role=='mahasiswa':return result('Prediksi dijalankan oleh dosen PA atau admin. Anda dapat melihat hasil pribadi.',[{'title':'Prediksi saya','url':'/prediksi'}])
        if len(years)>1:return result('Untuk menjalankan prediksi, pilih satu angkatan atau seluruh cakupan akun.')
        # No mutations here. Browser shows explicit confirmation; POST /predict checks permissions again.
        st=summary(rows)
        return result(f"Tinjau prediksi: {st['eligible']} dari {st['total']} mahasiswa dalam cakupan ini memenuhi syarat. Hasil belum diubah. Tekan konfirmasi untuk memproses.",action={'kind':'predict','year':years[0] if years else '', 'label':'Konfirmasi jalankan prediksi'})
    if ('dosen' in text or 'pa ' in text) and any(x in text for x in ('terbanyak','paling banyak','peringkat','ranking','bandingkan')):
        if role not in ('admin','kajur'):return result('Perbandingan lintas dosen PA hanya tersedia untuk admin dan Kajur.')
        ranked=rank(rows); return result('Prioritas berdasarkan kebutuhan pendampingan terkait ambang 48 bulan, bukan penilaian kinerja dosen.',[{'title':d['name'],'subtitle':f"{d['risk']} perlu tindak lanjut / {d['total']} bimbingan",'url':'/mahasiswa?'+urlencode({'advisor':d['name'],**({'year':years[0]} if len(years)==1 else {})})} for d in ranked[:12]])
    # Only match people from authorized scope. A foreign NIM never yields identifying details.
    nim=re.search(r'\be1e1\d{5}\b',text)
    matches=[s for s in rows if nim and s['NIM'].casefold()==nim[0]]
    stop={'mahasiswa','nama','bernama','cari','tampilkan','bagaimana','perkembangan','ipk','ips','sks','saya','prediksi','kelulusan','risiko','berisiko','bimbingan','nilai','dari','angkatan','yang','dengan','profil','data','detail','lihat','untuk','dan','apakah','berapa','status','tolong','akademik','tepat','waktu','terlambat','lulus','sudah','belum','dosen','pa','ada'}
    if not nim:
        tokens=[t for t in text.split() if t not in stop and not t.replace('.','').isdigit()]
        # At least one complete name token (or prefix >= 3); no arbitrary SQL or guessing.
        matches=[s for s in rows if tokens and all(any(part.startswith(t) for part in normalize(s['Nama_Mahasiswa']).split()) for t in tokens)]
    if nim and not matches:return result('Mahasiswa tidak ditemukan dalam cakupan akun Anda.')
    if matches:
        if len(matches)==1:
            s=matches[0];return result(f"{s['Nama_Mahasiswa']} ({s['Angkatan']}): IPK {fmt(s['ipk'])}, IPS {fmt(s['ips'])}, SKS {fmt(s['sks'])}. Status prediksi: {s['pred']}."+explanation(s)+(f" {s['eligible_reason']}" if s['eligible_reason'] else ''),[detail(s)])
        return list_results('Hasil pencarian nama:',matches)
    if role=='mahasiswa':
        if not rows:return result('Tidak ada data untuk angkatan yang diminta dalam cakupan akun.')
        s=rows[0]
        if any(x in text for x in ('bimbingan','jadwal','catatan')):
            ns=notes(u,c);return result(f'{len(ns)} catatan bimbingan dibagikan kepada Anda.',[{'title':'Bimbingan akademik saya','url':'/bimbingan'}])
        if any(x in text for x in ('rekomendasi','saran','tingkatkan','perlu','sks','lulus','risiko','prediksi','ipk','ips','perkembangan','nilai','saya')):
            msg=f"IPK terakhir {fmt(s['ipk'])}, IPS {fmt(s['ips'])}, SKS {fmt(s['sks'])}. Prediksi: {s['pred']}."
            msg+=explanation(s)
            if s['eligible_reason']:msg+=' '+s['eligible_reason']
            if 'sks' in text and s['sks'] is not None:msg+=f" Perkiraan sisa SKS jika target 144: {max(0,144-int(s['sks']))}. Konfirmasi target kurikulum dengan PA."
            msg+=' Diskusikan rencana studi dan mata kuliah yang perlu diperbaiki dengan dosen PA; prediksi bukan kepastian kelulusan.'
            return result(msg,[{'title':'Perkembangan akademik','url':'/monitoring'},{'title':'Prediksi kelulusan','url':'/prediksi'}])
        return result('Saya hanya dapat mencari informasi akademik pribadi Anda. Coba: IPK saya, prediksi saya, atau jadwal bimbingan.')
    # Aggregate or list filters. Explicit thresholds; missing values excluded.
    metric=re.search(r'\b(ipk|ips|sks)\b.*?\b(di bawah|dibawah|kurang dari|di atas|diatas|lebih dari|minimal|maksimal)\s*(\d+(?:[.,]\d+)?)',text)
    if metric:
        k,op,num=metric.groups();limit=float(num.replace(',','.'));cmp={'di bawah':lambda x:x<limit,'dibawah':lambda x:x<limit,'kurang dari':lambda x:x<limit,'di atas':lambda x:x>limit,'diatas':lambda x:x>limit,'lebih dari':lambda x:x>limit,'minimal':lambda x:x>=limit,'maksimal':lambda x:x<=limit}[op]
        subset=[s for s in rows if s[k] is not None and cmp(s[k])];return list_results(f'{len(subset)} mahasiswa dengan {k.upper()} {op} {num}. Data kosong dikecualikan.',subset)
    if 'bimbingan' in text and any(x in text for x in ('belum','tindak lanjut','prioritas')):
        if 'belum' in text and 'tindak lanjut' not in text:
            recorded={r['nim'] for r in notes(u,c)};subset=[s for s in rows if s['NIM'] not in recorded]
        else:
            subset=[s for s in rows if s['priority']]
        return list_results(f'{len(subset)} mahasiswa dalam daftar kebutuhan tindak lanjut. Periksa status sebelum menghubungi mahasiswa.',subset)
    if any(x in text for x in ('berisiko','risiko','terlambat','prioritas','perlu pendampingan')) and not any(x in text for x in ('persentase','tingkat','berapa persen','ringkasan','bandingkan')):
        subset=sorted([s for s in rows if s['priority']],key=lambda s:-(s['prediction'].get('lama_studi_perkiraan_bulan') or s['prediction'].get('masa_studi_berjalan_bulan') or 0));return list_results(f'{len(subset)} mahasiswa membutuhkan tindak lanjut berdasarkan ambang atau tenggat berjalan.',subset)
    if any(x in text for x in ('tingkat','persentase','estimasi','lama studi','prediksi','kelulusan','ringkasan','laporan','bandingkan','berapa','statistik')):
        def stat_line(sub):
            t=summary(sub);duration='belum tersedia' if t['mean_months'] is None else f"{t['mean_months']:.1f} bulan"
            return f"{t['total']} mahasiswa; {t['predicted']} diprediksi, {t['safe']} dalam ambang, {t['risk']} perlu tindak lanjut PA, {t['pending']} belum diprediksi. Rata-rata estimasi lama studi: {duration} (ambang 48 bulan)."
        msg=stat_line(rows)
        if len(years)>1:msg='\n'.join(f"Angkatan {y}: {stat_line([s for s in rows if str(s['Angkatan'])==y])}" for y in years)
        return result(msg,[{'title':'Halaman prediksi','url':'/prediksi'+('?' + urlencode({'year':years[0]}) if len(years)==1 else '')},{'title':'Laporan monitoring','url':'/laporan'}])
    if years or text in ('mahasiswa','semua mahasiswa','daftar mahasiswa','mahasiswa bimbingan saya'):
        return list_results(f'{len(rows)} mahasiswa dalam cakupan pencarian.',rows)
    return result('Pertanyaan belum dikenali atau data tidak ditemukan dalam cakupan akun. Coba nama/NIM, IPK di bawah 3.0, mahasiswa berisiko, atau estimasi lama studi angkatan 2024.')
