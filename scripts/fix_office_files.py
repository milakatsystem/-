from pathlib import Path
from io import BytesIO
import re, json, zipfile, shutil
from openpyxl import load_workbook
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from docx import Document
from docx.shared import Inches, Pt, Mm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
import qrcode
from barcode import Code128
from barcode.writer import ImageWriter

ROOT=Path('.')
OUT=Path('output')
ASSETS=OUT/'assets'
QR=ASSETS/'QR'
BARS=ASSETS/'Barcodes'
for p in (OUT,QR,BARS):
    p.mkdir(parents=True,exist_ok=True)
for p in OUT.iterdir():
    if p.is_file(): p.unlink()
    elif p.is_dir() and p.name!='assets': shutil.rmtree(p)

source=ROOT/'PermanentEmployees.xlsx'
wb=load_workbook(source)
ws=wb[wb.sheetnames[0]]
headers=[ws.cell(1,c).value for c in range(1,ws.max_column+1)]
idx={str(v):i+1 for i,v in enumerate(headers) if v is not None}
required=['ناوی یەکەم','ناوی دووەم','ناوی سێیەم','ناوی چوارەم','ژمارە','کۆدی بایۆمێتری','کۆدی UPN']
for h in required:
    if h not in idx: raise ValueError('Missing Excel column: '+h)
def val(row,label):
    c=idx.get(label)
    return '' if not c or ws.cell(row,c).value is None else str(ws.cell(row,c).value).strip()
def safe(s):
    return re.sub(r'[^\w\-]+','_',s,flags=re.UNICODE).strip('_')[:80] or 'employee'
def qr_text(row):
    keys=['کۆدی سەرەکی','ناوی پارێزگا','ناوی قەزا','ناوی فەرمانگە','ژمارە','پلە','قۆناغ','ناوی یەکەم','ناوی دووەم','ناوی سێیەم','ناوی چوارەم','ڕەگەز','بڕوانامە','پسپۆڕی','ساڵی بڕوانامە','ناونیشانی فەرمانبەری','بەرواری لەدایکبوون','جۆری میلاک','بەرواری دامەزراندن','بڕی مووچە','کۆدی بایۆمێتری','کۆدی UPN','ناونیشانی نیشتەجێبوون']
    return json.dumps({k:val(row,k) for k in keys},ensure_ascii=False)
data_rows=[]
for r in range(2,ws.max_row+1):
    if not any(ws.cell(r,c).value not in (None,'') for c in range(1,25)): continue
    data_rows.append(r)
for c in (25,26,27):
    ws.column_dimensions[get_column_letter(c)].width=23
for r in data_rows:
    for c in (25,26,27):
        ws.cell(r,c).value=''
    full=' '.join(val(r,k) for k in ['ناوی یەکەم','ناوی دووەم','ناوی سێیەم','ناوی چوارەم']).strip()
    base=safe(val(r,'ژمارە')+'_'+full)
    qr_path=QR/(base+'.png')
    qrcode.make(qr_text(r)).save(qr_path)
    ws.cell(r,25).value='assets/QR/'+qr_path.name
    image=XLImage(str(qr_path)); image.width=72; image.height=72
    ws.add_image(image, f'Y{r}')
    bio=val(r,'کۆدی بایۆمێتری')
    if bio:
        bp=BARS/(base+'_biometric.png')
        Code128(bio,writer=ImageWriter()).save(str(bp.with_suffix('')))
        ws.cell(r,26).value='assets/Barcodes/'+bp.name
        im=XLImage(str(bp)); im.width=118; im.height=42; ws.add_image(im,f'Z{r}')
    upn=val(r,'کۆدی UPN')
    if upn:
        up=BARS/(base+'_upn.png')
        Code128(upn,writer=ImageWriter()).save(str(up.with_suffix('')))
        ws.cell(r,27).value='assets/Barcodes/'+up.name
        im=XLImage(str(up)); im.width=118; im.height=42; ws.add_image(im,f'AA{r}')
    ws.row_dimensions[r].height=60
# Grand total is the employee count, shown once only.
total_col=idx.get('كۆی گشتی') or idx.get('کۆی گشتی') or 28
for r in range(2,ws.max_row+1):
    ws.cell(r,total_col).value=None
if data_rows:
    ws.cell(2,total_col).value=f'=COUNTA(E2:E{max(data_rows)})'
    ws.cell(2,total_col).number_format='0'
    ws.cell(2,total_col).font=Font(name='Noto Naskh Arabic',bold=True,color='17364D')
ws.column_dimensions[get_column_letter(total_col)].width=15
# Readability and recalc
for c in range(1,ws.max_column+1):
    cell=ws.cell(1,c)
    cell.font=Font(name='Noto Naskh Arabic',bold=True,color='FFFFFF',size=10)
    cell.fill=PatternFill('solid',fgColor='17364D')
    cell.alignment=Alignment(horizontal='center',vertical='center',wrap_text=True)
for row in ws.iter_rows(min_row=2):
    for cell in row:
        cell.alignment=Alignment(horizontal='center',vertical='center',wrap_text=True)
        if cell.value is not None and cell.column==20:
            cell.number_format='#,##0 "دینار"'
ws.row_dimensions[1].height=34
try:
    wb.calculation.fullCalcOnLoad=True
    wb.calculation.forceFullCalc=True
    wb.calculation.calcMode='auto'
except Exception: pass
xlsx_out=OUT/'PermanentEmployees.xlsx'
wb.save(xlsx_out)

# Build the A4 Word mail-merge form using the exact field sequence used by the system print view.
doc=Document()
sec=doc.sections[0]
sec.page_width=Mm(210); sec.page_height=Mm(297)
sec.top_margin=Mm(9); sec.bottom_margin=Mm(9); sec.left_margin=Mm(10); sec.right_margin=Mm(10)
sec.header_distance=Mm(4); sec.footer_distance=Mm(4)
styles=doc.styles
styles['Normal'].font.name='Noto Naskh Arabic'
styles['Normal']._element.rPr.rFonts.set(qn('w:eastAsia'),'Noto Naskh Arabic')
styles['Normal'].font.size=Pt(9)
def set_rtl(p):
    pPr=p._p.get_or_add_pPr()
    bidi=OxmlElement('w:bidi'); pPr.append(bidi)
    p.alignment=WD_ALIGN_PARAGRAPH.CENTER
def set_cell_shading(cell,fill):
    tcPr=cell._tc.get_or_add_tcPr(); shd=OxmlElement('w:shd'); shd.set(qn('w:fill'),fill); tcPr.append(shd)
def set_cell_borders(cell,color='9AAAB8',sz='6'):
    tc=cell._tc; tcPr=tc.get_or_add_tcPr(); borders=tcPr.first_child_found_in('w:tcBorders')
    if borders is None: borders=OxmlElement('w:tcBorders'); tcPr.append(borders)
    for edge in ('top','left','bottom','right','insideH','insideV'):
        tag='w:'+edge; el=borders.find(qn(tag))
        if el is None: el=OxmlElement(tag); borders.append(el)
        el.set(qn('w:val'),'single'); el.set(qn('w:sz'),sz); el.set(qn('w:color'),color)
def font_run(run,size=9,bold=False,color='172B3A'):
    run.font.name='Noto Naskh Arabic'; run._element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'),'Noto Naskh Arabic')
    run.font.size=Pt(size); run.bold=bold; run.font.color.rgb=RGBColor.from_string(color)
def add_field(p,name):
    r=p.add_run(); font_run(r,9)
    b=OxmlElement('w:fldChar'); b.set(qn('w:fldCharType'),'begin'); r._r.append(b)
    r=p.add_run(); font_run(r,9)
    it=OxmlElement('w:instrText'); it.set(qn('xml:space'),'preserve'); it.text=f' MERGEFIELD "{name}" '; r._r.append(it)
    r=p.add_run(); font_run(r,9)
    sp=OxmlElement('w:fldChar'); sp.set(qn('w:fldCharType'),'separate'); r._r.append(sp)
    r=p.add_run('«'+name+'»'); font_run(r,9,False,'172B3A')
    r=p.add_run(); font_run(r,9)
    en=OxmlElement('w:fldChar'); en.set(qn('w:fldCharType'),'end'); r._r.append(en)
def add_picture_merge(p,path_field,width_inches,height_inches):
    # Word INCLUDEPICTURE with a nested MERGEFIELD path; refresh with Ctrl+A, F9 after merge.
    r=p.add_run(); font_run(r,8)
    b=OxmlElement('w:fldChar'); b.set(qn('w:fldCharType'),'begin'); r._r.append(b)
    r=p.add_run(); it=OxmlElement('w:instrText'); it.set(qn('xml:space'),'preserve'); it.text=' INCLUDEPICTURE "'; r._r.append(it)
    r=p.add_run(); b2=OxmlElement('w:fldChar'); b2.set(qn('w:fldCharType'),'begin'); r._r.append(b2)
    r=p.add_run(); it=OxmlElement('w:instrText'); it.set(qn('xml:space'),'preserve'); it.text=f' MERGEFIELD "{path_field}" '; r._r.append(it)
    r=p.add_run(); sp=OxmlElement('w:fldChar'); sp.set(qn('w:fldCharType'),'separate'); r._r.append(sp)
    r=p.add_run('«'+path_field+'»'); r._r.append(OxmlElement('w:fldChar'))
    r=p.add_run(); e=OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'),'end'); r._r.append(e)
    r=p.add_run(); it=OxmlElement('w:instrText'); it.set(qn('xml:space'),'preserve'); it.text='" \\d '; r._r.append(it)
    r=p.add_run(); sp=OxmlElement('w:fldChar'); sp.set(qn('w:fldCharType'),'separate'); r._r.append(sp)
    r=p.add_run('[وێنە دوای تێکەڵکردن نوێ دەبێتەوە]'); font_run(r,7,False,'6B7785')
    r=p.add_run(); e=OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'),'end'); r._r.append(e)
def add_title(text,size=14):
    p=doc.add_paragraph(); set_rtl(p); p.paragraph_format.space_after=Pt(2); p.paragraph_format.space_before=Pt(0)
    font_run(p.add_run(text),size,True,'17364D')
    return p
def add_cell(cell,label,field=None,small=8):
    cell.text=''; cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_borders(cell)
    p=cell.paragraphs[0]; set_rtl(p); p.paragraph_format.space_after=Pt(1)
    font_run(p.add_run(label),small,True,'FFFFFF')
    set_cell_shading(cell,'17364D')
    p=cell.add_paragraph(); set_rtl(p); p.paragraph_format.space_after=Pt(0)
    if field: add_field(p,field)
    return p
def add_grid(items,widths=None):
    table=doc.add_table(rows=1,cols=len(items)); table.alignment=WD_TABLE_ALIGNMENT.CENTER; table.autofit=False
    for i,(label,field) in enumerate(items):
        cell=table.rows[0].cells[i]
        if widths: cell.width=Inches(widths[i])
        add_cell(cell,label,field)
    table.rows[0].height=Mm(12)
    doc.add_paragraph().paragraph_format.space_after=Pt(0)
    return table
add_title('بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی',12)
add_title('فۆرمی تایبەتمەند بە فەرمانبەرانی میلاکی هەمیشەیی',14)
add_title('زانیاریی فەرمانبەر',10)
add_grid([('کۆدی سەرەکی','کۆدی سەرەکی'),('ناوی قەزا','ناوی قەزا'),('ناوی فەرمانگە','ناوی فەرمانگە')],[2.0,2.0,3.6])
add_grid([('پلە','پلە'),('قۆناغ','قۆناغ')],[3.8,3.8])
add_grid([('بڕوانامە','بڕوانامە'),('پسپۆڕی','پسپۆڕی'),('ساڵی بەدەستهێنان','ساڵی بڕوانامە')],[2.4,2.8,2.4])
add_grid([('ژمارەی فەرمانبەر','ژمارە'),('ناوی یەکەم','ناوی یەکەم'),('ناوی دووەم','ناوی دووەم'),('ناوی سێیەم','ناوی سێیەم'),('ناوی چوارەم','ناوی چوارەم')],[1.3,1.8,1.8,1.8,1.8])
add_grid([('ڕەگەز','ڕەگەز'),('بەرواری لەدایکبوون','بەرواری لەدایکبوون')],[3.8,3.8])
add_grid([('ناونیشانی فەرمانبەرێتی','ناونیشانی فەرمانبەری')],[7.6])
add_grid([('بەرواری دامەزراندن','بەرواری دامەزراندن'),('جۆری میلاک','جۆری میلاک'),('شوێنی نیشتەجێبوون','ناونیشانی نیشتەجێبوون')],[2.4,2.2,3.0])
add_title('کۆدە ناسێنەرەکان',10)
t=doc.add_table(rows=1,cols=2); t.alignment=WD_TABLE_ALIGNMENT.CENTER; t.autofit=False
for i,(label,path_field,code_field) in enumerate([
 ('کۆدی بایۆمێتری','بارکۆدی بایۆمێتری (ناونیشان)','کۆدی بایۆمێتری'),
 ('کۆدی UPN','بارکۆدی UPN (ناونیشان)','کۆدی UPN')]):
    c=t.rows[0].cells[i]; c.width=Inches(3.8); c.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER; set_cell_borders(c)
    p=c.paragraphs[0]; set_rtl(p); font_run(p.add_run(label),9,True,'FFFFFF'); set_cell_shading(c,'17364D')
    p=c.add_paragraph(); set_rtl(p); add_picture_merge(p,path_field,1.7,.55)
    p=c.add_paragraph(); set_rtl(p); add_field(p,code_field)
t.rows[0].height=Mm(25)
doc.add_paragraph().paragraph_format.space_after=Pt(0)
# Notes and QR in a two-column lower panel.
t=doc.add_table(rows=1,cols=2); t.alignment=WD_TABLE_ALIGNMENT.CENTER; t.autofit=False
c=t.rows[0].cells[0]; c.width=Inches(5.3); c.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.TOP; set_cell_borders(c)
p=c.paragraphs[0]; set_rtl(p); font_run(p.add_run('تێبینی'),9,True,'FFFFFF'); set_cell_shading(c,'17364D')
p=c.add_paragraph(); set_rtl(p); add_field(p,'تێبینی')
p=c.add_paragraph(); set_rtl(p); font_run(p.add_run('تەنها بۆ بەکارهێنانی فەرمی بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی.'),7,False,'596775')
c=t.rows[0].cells[1]; c.width=Inches(2.3); c.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER; set_cell_borders(c)
p=c.paragraphs[0]; set_rtl(p); font_run(p.add_run('کۆدی QR'),9,True,'FFFFFF'); set_cell_shading(c,'17364D')
p=c.add_paragraph(); set_rtl(p); add_picture_merge(p,'وێنەی QR (ناونیشان)',1.15,1.15)
p=c.add_paragraph(); set_rtl(p); add_field(p,'ناوی یەکەم'); p.add_run(' '); add_field(p,'ناوی دووەم'); p.add_run(' '); add_field(p,'ناوی سێیەم'); p.add_run(' '); add_field(p,'ناوی چوارەم')
t.rows[0].height=Mm(37)
doc.add_paragraph()
footer=sec.footer.paragraphs[0]; set_rtl(footer)
font_run(footer.add_run('بەروار: '),8,True,'17364D'); add_field(footer,'بەرواری دامەزراندن')
footer.add_run('     ')
font_run(footer.add_run('سەرپەرشتیاری میلاكات'),9,True,'17364D')
# Document metadata and update fields on open.
settings=doc.settings._element
uf=OxmlElement('w:updateFields'); uf.set(qn('w:val'),'true'); settings.append(uf)
doc.core_properties.title='فۆرمی فەرمانبەری میلاکی هەمیشەیی'
doc.core_properties.subject='A4 mail merge form'
docx_out=OUT/'M_Hamishaiy_Form_Info.docx'
doc.save(docx_out)

# Package only the two requested Office files plus the assets required for Word image merge.
with zipfile.ZipFile(OUT/'PermanentEmployee_OfficeFiles.zip','w',zipfile.ZIP_DEFLATED) as z:
    z.write(xlsx_out,xlsx_out.name)
    z.write(docx_out,docx_out.name)
    for f in ASSETS.rglob('*'):
        if f.is_file(): z.write(f,f.relative_to(OUT).as_posix())
print('CREATED',xlsx_out.stat().st_size,docx_out.stat().st_size,'ROWS',len(data_rows))

# Re-trigger workflow after workflow file addition.
