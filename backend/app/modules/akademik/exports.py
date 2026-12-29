import io,csv
from fastapi import Response,HTTPException
from backend.app.core.config import DEMO
from .service import display_status,delay_months

def cohort_rows(rows):
    groups = {}
    for student in rows:
        if student['status_mahasiswa'] != 'aktif':
            continue
        year = student['angkatan']
        bucket = groups.setdefault(year, [0, 0, 0, 0])
        months = (student.get('prediction') or {}).get('lama_studi_perkiraan_bulan')
        bucket[0] += 1
        bucket[3 if months is None else 2 if months > 48 else 1] += 1
    total = [sum(row[i] for row in groups.values()) for i in range(4)]
    return [[year, *groups[year]] for year in sorted(groups, reverse=True)] + [['Total', *total]]

def export_file(rows,fmt,role,risk=False,*,rekap=False):
    name=('peringatan' if risk else 'prediksi')+('-demo' if DEMO else '')
    head=['NIM','Nama','Angkatan','Dosen PA','Status','Estimasi Studi (Bulan)','Selisih (bulan)','Prioritas']
    data=[]
    if rekap:
        name = 'rekap-angkatan' + ('-demo' if DEMO else '')
        head = ['Angkatan','Total','Tepat waktu','Terlambat','Belum diprediksi']
        data = cohort_rows(rows)
    for s in ([] if rekap else rows):
        d=delay_months(s)
        data.append([s['nim'],s['nama_mahasiswa'],s['angkatan'],s['pembimbing_akademik'] or 'Belum ditetapkan',
                     display_status(s),s['prediction'].get('lama_studi_perkiraan_bulan'),d or None,
                     'Tinggi' if d>12 else 'Sedang' if d>6 else 'Rendah' if d else ''])
    if fmt=='pdf':
        from reportlab.lib.pagesizes import landscape,A4
        from reportlab.lib import colors
        from reportlab.platypus import SimpleDocTemplate,Table,Paragraph,Spacer
        from reportlab.lib.styles import getSampleStyleSheet
        from xml.sax.saxutils import escape
        out=io.BytesIO()
        doc=SimpleDocTemplate(out,pagesize=landscape(A4),leftMargin=28,rightMargin=28,topMargin=34,bottomMargin=34)
        st=getSampleStyleSheet()
        st['Normal'].fontSize=8
        st['Normal'].leading=10
        table=Table([[Paragraph(escape(str(v if v is not None else '-')),st['Normal']) for v in r]
            for r in [head]+data],colWidths=[100,95,140,140,160] if rekap else [76,145,55,158,100,92,68,60],repeatRows=1,
            style=[('BACKGROUND',(0,0),(-1,0),colors.HexColor('#caddfa')),
                   ('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#f2f7fd')]),
                   ('VALIGN',(0,0),(-1,-1),'MIDDLE')])
        def footer(c,doc):
            c.setFont("Helvetica",8)
            c.drawString(44,17,('DEMO  |  ' if DEMO else '')+f'Teknik Informatika UHO   /   {doc.page}')
        doc.build([Paragraph('Ringkasan Prediksi per Angkatan' if rekap else 'Mahasiswa Berisiko' if risk else 'Prediksi Kelulusan',st['Heading1']),
            Paragraph(f'{data[-1][1] if rekap else len(data)} mahasiswa · Ambang tepat waktu 48 bulan',st['Normal']),Spacer(1,12),table],
            onFirstPage=footer,onLaterPages=footer)
        raw=out.getvalue()
        mime='application/pdf'
    else:
        safe=[[("'"+v if isinstance(v,str) and v.lstrip().startswith(('=','+','-','@')) else v) for v in r] for r in data]
        if fmt=='xlsx':
            from openpyxl import Workbook
            out=io.BytesIO()
            wb=Workbook()
            ws=wb.active
            ws.title=name
            ws.append(head)
            for r in safe:ws.append(r)
            ws.freeze_panes='A2'
            for col in ws.columns:ws.column_dimensions[col[0].column_letter].width=max(len(str(c.value)) for c in col)+3
            wb.save(out)
            raw=out.getvalue()
            mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        elif fmt=='csv':
            out=io.StringIO()
            csv.writer(out).writerows([head]+safe)
            raw=out.getvalue().encode('utf-8-sig')
            mime='text/csv'
        else:raise HTTPException(400,'Format ekspor tidak tersedia.')
    return Response(raw,media_type=mime,headers={'Content-Disposition':f'attachment; filename={name}.{fmt}','Cache-Control':'no-store'})
