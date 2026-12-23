"""V7.6 demonstration control card with internal, content-bound QR verification."""
import io, json, hashlib, hmac
from datetime import datetime, date
from html import escape
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, KeepTogether
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from PIL import Image as PILImage

KAJUR_NAME='Rizal Adi Saputra, S.T., M.Kom.'
KAJUR_NIP='199104062019031021'
# Matched V6 NIP alias with https://ti.eng.uho.ac.id/detail-dosen-rizal-adi-saputra/.
# Appointment as Kajur in this prototype is a user-provided role, not an official appointment claim.
MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember']

def id_date(text):
    d=date.fromisoformat(str(text)[:10]);return f'{d.day} {MONTHS[d.month-1]} {d.year}'

def period_label(meetings):
    dates=[date.fromisoformat(m['completed_date']) for m in meetings]
    def term(d):
        # Aug–Dec and Jan: odd semester; Feb–Jul: even semester.
        if d.month>=8:return ('GANJIL',d.year)
        if d.month==1:return ('GANJIL',d.year-1)
        return ('GENAP',d.year-1)
    terms={term(d) for d in dates}
    if len(terms)==1:
        sem,y=next(iter(terms));return f'SEMESTER {sem} T.A. {y}/{y+1}'
    return f'PERIODE {MONTHS[min(dates).month-1].upper()} {min(dates).year} – {MONTHS[max(dates).month-1].upper()} {max(dates).year} (LINTAS SEMESTER)'

def verification_token(key,r,meetings):
    material={'id':r['id'],'state':r['state'],'decided':r['decided'],'decision_by':r['decision_by'],
              'nim':r['nim'],'cycle':r['cycle'],'name':json.loads(r['data'])['nama_mahasiswa'],
              'sessions':[{k:m[k] for k in ('id','start_at','end_at','topic','advisor','completed_date','state')} for m in meetings]}
    return hmac.new(key.encode(),json.dumps(material,sort_keys=True,ensure_ascii=False).encode(),hashlib.sha256).hexdigest()[:40]

def draw_control_card(root,r,meetings,verify_url,contains_demo=False):
    """One-page A4 card, with the supplied UHO card's layout and blank wet-signature areas."""
    from reportlab.pdfgen.canvas import Canvas
    from reportlab.graphics import renderPDF
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    font_dir=Path(root)/'static/pdf-fonts'
    pdfmetrics.registerFont(TTFont('CardSerif',str(font_dir/'LiberationSerif-Regular.ttf')))
    pdfmetrics.registerFont(TTFont('CardSerifBold',str(font_dir/'LiberationSerif-Bold.ttf')))
    out=io.BytesIO();W,H=595.32,841.92
    cv=Canvas(out,pagesize=(W,H),pageCompression=1)
    cv.setTitle('Kartu Kontrol Bimbingan Akademik - Simulasi')
    def line(x,y,x2,y2):cv.line(x,H-y,x2,H-y2)
    def text(x,y,value,size=12,bold=True,center=False):
        cv.setFont('CardSerifBold' if bold else 'CardSerif',size)
        (cv.drawCentredString if center else cv.drawString)(x,H-y,str(value))
    def fitted(x,y,value,width,size=12,bold=True,center=False):
        font='CardSerifBold' if bold else 'CardSerif'
        while size>7.5 and cv.stringWidth(str(value),font,size)>width:size-=.25
        text(x,y,value,size,bold,center)
    def paragraph(x,top,w,h,value,size=10,bold=False,align=0):
        # Keep the reference geometry intact even for a long 500-character topic.
        raw=escape(str(value)).replace('\n','<br/>')
        for fs in (size,9,8,7.5):
            style=ParagraphStyle('cell',fontName='CardSerifBold' if bold else 'CardSerif',fontSize=fs,leading=fs+1.4,alignment=align)
            para=Paragraph(raw,style);_,ph=para.wrap(w,h)
            if ph<=h:
                para.drawOn(cv,x,H-top-ph);return
        short=str(value)
        while short:
            short=short[:-10]
            para=Paragraph(escape(short)+'… (lihat riwayat)',style);_,ph=para.wrap(w,h)
            if ph<=h:para.drawOn(cv,x,H-top-ph);return
    logo=Path(root)/'static/uho-control-card-logo.png'
    cv.drawImage(str(logo),42.55,H-149.02,59.25,59.25,mask='auto')
    for y,txt,fs,x in [
      (100.94,'KEMENTERIAN PENDIDIKAN, KEBUDAYAAN, RISET DAN TEKNOLOGI',12,334),
      (114.74,'UNIVERSITAS HALU OLEO',12,334),
      (128.54,'FAKULTAS TEKNIK',12,334),
      (142.34,'PROGRAM STUDI TEKNIK INFORMATIKA',12,334),
      (155.18,'Jln. H.E.A Mokodompit No. 8 Kampus Baru UHO Bumi Tridharma Anduonohu',11.04,334),
      (167.78,'Kendari,93232,Telp: +62 401 3196237, Fax: +62 401 3195287',11.04,298)]:
        fitted(x,y,txt,435 if x==334 else 510,fs,center=True)
    cv.setFillColor(colors.HexColor('#1C4F82'));text(298,180.5,'www.ti.eng.uho.ac.id',11.04,False,True)
    cv.setStrokeColor(colors.HexColor('#1C4F82'));line(250.5,182,345,182)
    cv.setFillColor(colors.black);cv.setStrokeColor(colors.black);cv.setLineWidth(.7)
    line(41.16,188.78,554.38,188.78);line(41.16,190.22,554.38,190.22)
    cv.setFillColor(colors.HexColor('#952c36'));text(298,203,'DOKUMEN SIMULASI PROYEK - BUKAN DOKUMEN RESMI',8,True,True);cv.setFillColor(colors.black)
    text(298,217.58,'KARTU KONTROL BIMBINGAN AKADEMIK',12,True,True)
    fitted(298,233.42,period_label(meetings),462,12,center=True)
    student=json.loads(r['data'])
    text(63.98,265.25,'Nama Mahasiswa');fitted(156.02,265.25,': '+student['nama_mahasiswa'],371)
    text(63.98,281.09,'NIM');text(156.02,281.09,': '+r['nim'])
    xs=(66.62,94.58,207.17,401.59,528.94);ys=(286.01,314.09,375.53,445.03,514.63,584.11)
    cv.setLineWidth(.48)
    for x in xs:line(x,ys[0],x,ys[-1])
    for y in ys:line(xs[0],y,xs[-1],y)
    for i,txt in enumerate(('No','Tanggal Bimbingan','Materi Bimbingan')):
        fitted((xs[i]+xs[i+1])/2,303.5,txt,xs[i+1]-xs[i]-4,12,center=True)
    text((xs[3]+xs[4])/2,297.4,'Nama dan Paraf',12,True,True);text((xs[3]+xs[4])/2,310.3,'Dosen PA',12,True,True)
    for i,m in enumerate(meetings):
        top,bot=ys[i+1],ys[i+2]
        text((xs[0]+xs[1])/2,(top+bot)/2+4,str(i+1),12,True,True)
        paragraph(xs[1]+5,top+6,xs[2]-xs[1]-10,bot-top-12,id_date(m['completed_date']),10)
        paragraph(xs[2]+5,top+6,xs[3]-xs[2]-10,bot-top-12,str(m['topic']).replace(' (contoh)',''),10)
        # Reserve clear space for a genuine handwritten signature; never forge a signature.
        paragraph(xs[3]+3,bot-29,xs[4]-xs[3]-6,27,'('+m['advisor'].upper()+')',9,True,1)
    text(340.39,623.14,'Kendari, '+id_date(r['decided']))
    text(340.39,636.94,'Ketua Program Studi,')
    fitted(340.39,692.14,KAJUR_NAME,188,12)
    cv.setLineWidth(.6);line(340.39,694.2,min(528.94,340.39+cv.stringWidth(KAJUR_NAME,'CardSerifBold',12)),694.2)
    text(340.39,705.94,'NIP : '+KAJUR_NIP,11.5)
    q=QrCodeWidget(verify_url);x0,y0,x1,y1=q.getBounds();side=78
    dr=Drawing(side,side,transform=[side/(x1-x0),0,0,side/(y1-y0),-x0*side/(x1-x0),-y0*side/(y1-y0)]);dr.add(q)
    renderPDF.draw(dr,cv,77,H-696)
    text(66.62,706,'QR verifikasi internal Kajur',9,True)
    paragraph(66.62,727,462,45,'Persetujuan simulasi melalui akun Kajur. QR bukan tanda tangan elektronik tersertifikasi. Paraf dosen PA diisi secara basah. '+('Kartu memuat riwayat bimbingan simulasi. ' if contains_demo else '')+'Verifikasi QR menggunakan server aplikasi yang sama.',9)
    cv.showPage();cv.save();return out.getvalue()
