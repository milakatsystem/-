import { useState } from 'react'
import { Download } from 'lucide-react'
import JSZip from 'jszip'
import ExcelJS from 'exceljs'
import JsBarcode from 'jsbarcode'
import QRCode from 'qrcode'
import { supabase } from './lib/supabase'

type Row = Record<string, any>
const fields:[string,string][]=[
 ['main_code','کۆدی سەرەکی'],['governorate','ناوی پارێزگا'],['district','ناوی قەزا'],['department_name','ناوی فەرمانگە'],['employee_no','ژمارە'],
 ['grade','پلە'],['stage','قۆناغ'],['first_name','ناوی یەکەم'],['second_name','ناوی دووەم'],['third_name','ناوی سێیەم'],['fourth_name','ناوی چوارەم'],
 ['gender','ڕەگەز'],['certificate','بڕوانامە'],['specialization','پسپۆڕی'],['certificate_year','ساڵی بڕوانامە'],['employee_address','ناونیشانی فەرمانبەری'],
 ['date_of_birth','بەرواری لەدایکبوون'],['milak_type','جۆری میلاک'],['employment_date','بەرواری دامەزراندن'],['salary_amount','بڕی مووچە'],
 ['biometric_code','کۆدی بایۆمێتری'],['upn','کۆدی UPN'],['residence_address','ناونیشانی نیشتەجێبوون'],['notes','تێبینی']
]
const latin=(v:any)=>String(v??'').replace(/[٠-٩۰-۹]/g,d=>String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d)%10))
const salaryNumber=(value:any)=>{const raw=latin(value).replace(/[^0-9]/g,'');return raw?Number(raw):null}
const qrName=(r:Row)=>['first_name','second_name','third_name','fourth_name'].map(k=>r[k]||r.form_data?.[k]||'').filter(Boolean).join(' ')||r.full_name||r.form_data?.full_name||''
const qrDate=(v:any)=>{if(!v)return '';const raw=String(v).slice(0,10);const m=raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)||raw.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);return m?m[1]+'/'+m[2]+'/'+m[3]:raw.replace(/-/g,'/')}
const safeFile=(s:string)=>s.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001F]/g,'_').replace(/\s+/g,' ').trim().slice(0,100)||'employee'
function fieldValue(r:Row,k:string){return r[k]??r.form_data?.[k]??''}
async function barcodePng(value:string){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');JsBarcode(svg,value,{format:'CODE128',displayValue:false,margin:8,height:70,width:2,background:'#ffffff',lineColor:'#102536'});const xml=new XMLSerializer().serializeToString(svg);const url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml;charset=utf-8'}));try{const img=new Image();img.src=url;await img.decode();const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas');ctx.drawImage(img,0,0);return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>{if(b)resolve(b as Blob);else reject(new Error('PNG'))},'image/png'))}finally{URL.revokeObjectURL(url)}}
export default function PermanentWordExport(){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('')
 async function exportData(){
  if(!supabase){setMessage('پەیوەندی بە داتابەیس ئامادە نییە.');return}
  setBusy(true);setMessage('')
  try{
   const employees:Row[]=[];let start=0
   while(true){const q=await supabase.from('employees').select('*').eq('employment_type','permanent').neq('status','inactive').order('employee_no',{ascending:true}).range(start,start+999);if(q.error)throw q.error;const batch=q.data||[];employees.push(...batch.filter((r:Row)=>!String(r.employee_no||'').startsWith('__archived__')&&!String(r.employee_no||'').startsWith('inactive-')));if(batch.length<1000)break;start+=1000}
   const ids=employees.map(r=>r.id)
   const [deptRes,gradeRes]=await Promise.all([
    supabase.from('departments').select('id,main_code,governorate,district,department_name'),
    ids.length?supabase.from('permanent_employee_details').select('employee_id,grade,stage').in('employee_id',ids):Promise.resolve({data:[],error:null} as any)
   ])
   if(deptRes.error)throw deptRes.error;if(gradeRes.error)throw gradeRes.error
   const depts=new Map((deptRes.data||[]).map((d:Row)=>[d.id,d]));const grades=new Map((gradeRes.data||[]).map((d:Row)=>[d.employee_id,d]))
   const zip=new JSZip(),qrs=zip.folder('کۆدی-دووڕەهەندی')!,bars=zip.folder('بارکۆد')!,rows:Row[]=[];const imageAssets:{row:number;kind:'qr'|'barcode';blob:Blob}[]=[]
   for(let i=0;i<employees.length;i++){
    const r=employees[i],dep:any=depts.get(r.department_id)||{},gr:any=grades.get(r.id)||{}
    const full={...r,...gr,main_code:r.form_data?.main_code||dep.main_code||'',governorate:r.form_data?.governorate||dep.governorate||'',district:r.form_data?.district||dep.district||'',department_name:r.form_data?.department_name||dep.department_name||''}
    const name=qrName(full),base=safeFile((r.employee_no||String(i+1))+'_'+name)
    const qrValues=[
     ['ناوی چواری فەرمانبەر',name],['ناونیشانی فەرمانبەری',fieldValue(full,'employee_address')||''],
     ['ڕەگەز',fieldValue(full,'gender')||''],['بەرواری لە دایکبوون',qrDate(fieldValue(full,'date_of_birth'))],
     ['بەرواری دامەزراندن',qrDate(fieldValue(full,'employment_date'))],['کۆدی UPN',fieldValue(full,'upn')||''],
     ['جۆری میلاک',fieldValue(full,'milak_type')||''],['ناوی فەرمانگە',full.department_name||'']
    ] as [string,string][]
    const qrFile=base+'.png',bioFile=base+'_بایۆمێتری.png',upnFile=base+'_یوپیئێن.png'
    const qrDataUrl=await QRCode.toDataURL(JSON.stringify(Object.fromEntries(qrValues)),{width:420,margin:2,errorCorrectionLevel:'H',color:{dark:'#102536',light:'#ffffff'}});const qrBlob:Blob=await (await fetch(qrDataUrl)).blob();qrs.file(qrFile,qrBlob);imageAssets.push({row:i+2,kind:'qr',blob:qrBlob})
    const biometric=String(fieldValue(full,'biometric_code')||''),upn=String(fieldValue(full,'upn')||'')
    if(biometric){const b=await barcodePng(biometric);bars.file(bioFile,b);imageAssets.push({row:i+2,kind:'barcode',blob:b})}
    if(upn){const b=await barcodePng(upn);bars.file(upnFile,b);imageAssets.push({row:i+2,kind:'barcode',blob:b})}
    const out:Row={}
    for(const [key,label] of fields){let v=fieldValue(full,key);if(key==='salary_amount'&&v!==''&&v!==null)v=latin(v)+' دینار';if(/date/.test(key)&&v)v=qrDate(v);out[label]=latin(v)}
    out['وێنەی QR (ناونیشان)']='کۆدی-دووڕەهەندی/'+qrFile
    out['بارکۆدی بایۆمێتری (ناونیشان)']=biometric?'بارکۆد/'+bioFile:''
    out['بارکۆدی UPN (ناونیشان)']=upn?'بارکۆد/'+upnFile:''
    rows.push(out)
   }
   const book=new ExcelJS.Workbook();book.creator='سیستەمی میلاكات';book.created=new Date()
   const sheet=book.addWorksheet('فەرمانبەرانی هەمیشەیی',{views:[{rightToLeft:true,state:'frozen',ySplit:1}]})
   const headers=Object.keys(rows[0]||{})
   sheet.addRow(headers)
   sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'},name:'Noto Naskh Arabic',size:11}
   sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF17364D'}}
   sheet.getRow(1).alignment={vertical:'middle',horizontal:'center',wrapText:true}
   sheet.getRow(1).height=34
   sheet.columns=headers.map((_,i)=>({key:'c'+i,width:i>=24&&i<=26?19:i===27?15:22}))
   rows.forEach((item,index)=>{const values=headers.map(h=>h==='بڕی مووچە'?salaryNumber(item[h]):h==='كۆی گشتی'?'':item[h]??'');const row=sheet.addRow(values);row.height=58;row.alignment={vertical:'middle',horizontal:'center',wrapText:true};row.font={name:'Noto Naskh Arabic',size:10,color:{argb:'FF172B3A'}};row.eachCell(cell=>{cell.border={bottom:{style:'hair',color:{argb:'FFD5DEE5'}}}})})
   const qrCol=headers.indexOf('وێنەی QR (ناونیشان)'),bioCol=headers.indexOf('بارکۆدی بایۆمێتری (ناونیشان)'),upnCol=headers.indexOf('بارکۆدی UPN (ناونیشان)')
   for(const asset of imageAssets){const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(asset.blob)});const id=book.addImage({base64,extension:'png'});const col=asset.kind==='qr'?qrCol:(asset.row&&rows[asset.row-2]?.['بارکۆدی بایۆمێتری (ناونیشان)']?.includes('_بایۆمێتری')?bioCol:upnCol);sheet.addImage(id,{tl:{col,row:asset.row-1},ext:{width:asset.kind==='qr'?64:104,height:asset.kind==='qr'?64:54},editAs:'oneCell'})}
   const salaryCol=headers.indexOf('بڕی مووچە')+1;if(salaryCol>0)sheet.getColumn(salaryCol).numFmt='#,##0 "دینار"'
   const totalCol=headers.indexOf('كۆی گشتی')+1
   if(totalCol>0&&rows.length){sheet.getCell(2,totalCol).value={formula:`COUNTA(E2:E${rows.length+1})`};sheet.getCell(2,totalCol).font={bold:true,color:{argb:'FF17364D'}};sheet.getColumn(totalCol).width=16}
   const xlsx=await book.xlsx.writeBuffer()
   zip.file('فەرمانبەرانی-هەمیشەیی.xlsx',xlsx)
   zip.file('ڕێنمایی.txt','ڕێنمایی بەکارهێنان بۆ وۆرد\n\n1) فایلەکە لە ZIP دەربهێنە و PermanentEmployees.xlsx و بوخچەکانی QR و Barcodes لە هەمان بوخچە بهێڵەوە.\n2) لە Word بچۆ بۆ بەشی تێکەڵکردنی زانیاری > هەڵبژاردنی وەرگرەکان > بەکارهێنانی لیستی ئامادە و PermanentEmployees.xlsx هەڵبژێرە.\n3) لە زیادکردنی خانەی تێکەڵکردن خانەکانی پێویست بۆ فۆرمەکەت زیاد بکە.\n4) بۆ QR و بارکۆد، لە Word خانەی خانەی پیشاندانی وێنە بەکاربهێنە و ناونیشانی وێنەکە لە ستوونی ناونیشانەکانی وێنە لە Excel وەربگرە؛ کۆدی دووڕەهەندی لە ستوونی وێنەی کۆدی دووڕەهەندی، بارکۆدی بایۆمێتری لە ستوونی بارکۆدی بایۆمێتری، و بارکۆدی یوپیئێن لە ستوونی بارکۆدی یوپیئێن.\n5) Mailings > تەواوکردنی تێکەڵکردن > دەستکاریکردنی بەڵگەنامە تاکەکان هەڵبژێرە؛ لە دۆکیومێنتی دەرچوو Ctrl+A و پاشان F9 بکە بۆ نوێکردنەوەی وێنەکان.\n6) پێش چاپی هەموو فەرمانبەران، تەنها 2 یان 3 تۆمار تاقی بکەرەوە.\n\nئەم فایلە تۆمارە چالاکەکانی فەرمانبەرانی هەمیشەیی لە کاتی دەرکردندا لەخۆدەگرێت.')
   const blob=await zip.generateAsync({type:'blob'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='فەرمانبەرانی-هەمیشەیی.zip';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url)
   setMessage('دەرکردنی '+employees.length+' تۆمار تەواو بوو.')
  }catch(e:any){setMessage('دەرکردن سەرکەوتوو نەبوو: '+String(e?.message||'هەڵەی نەناسراو'))}
  finally{setBusy(false)}
 }
 return <div className="word-export-control"><button type="button" className="secondary compact" onClick={()=>void exportData()} disabled={busy}><Download size={15}/>{busy?'ئامادەکردنی فایل...':'دەرکردنی زانیاری بۆ Word Mailings'}</button>{message&&<p className="muted" role="status">{message}</p>}</div>
}
