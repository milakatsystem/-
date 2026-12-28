import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Search, Printer, Eraser, RefreshCw, Scissors, Copy, ClipboardPaste, Bold, Italic, Underline } from 'lucide-react'
import JsBarcode from 'jsbarcode'
import QRCode from 'qrcode'
import { supabase } from './lib/supabase'

type Row = Record<string, any>
const latinDigits = (value: string) => String(value ?? '').replace(/[٠-٩۰-۹]/g, d => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10))
const arabicDigits = latinDigits
const normalizeDateValue = (value: any) => {
  const v = latinDigits(String(value || '')).trim()
  if (!v) return ''
  let match = v.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/)
  let year: number, month: number, day: number
  if (match) { year = Number(match[1]); month = Number(match[2]); day = Number(match[3]) }
  else {
    match = v.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/)
    if (!match) return v
    day = Number(match[1]); month = Number(match[2]); year = Number(match[3])
  }
  const date = new Date(Date.UTC(year, month - 1, day))
  if (year < 1 || year > 9999 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return v
  return String(year).padStart(4, '0') + '/' + String(month).padStart(2, '0') + '/' + String(day).padStart(2, '0')
}
const dateToUi = (value: any) => latinDigits(normalizeDateValue(String(value ?? '').slice(0, 10).replace(/-/g, '/')))
const currentDate = (date = new Date()) => `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`
const employeeName = (r: Row) => ['first_name', 'second_name', 'third_name', 'fourth_name'].map(key => r[key] || r.form_data?.[key] || '').filter(Boolean).join(' ') || r.full_name || r.form_data?.full_name || ''
const fieldValue = (r: Row | null, key: string) => r ? (r[key] || r.form_data?.[key] || (key === 'residence_address' ? r.residence_place || r.form_data?.residence_place : '') || '') : ''
const permanentPrintDigit = (value: any) => String(value ?? '').normalize('NFKC').replace(/[٠-٩۰-۹]/g, d => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10))
const permanentPrintInteger = (value: any): bigint | null => { const raw=permanentPrintDigit(value).trim(); if(!/^\d+$/.test(raw)) return null; try{return BigInt(raw)}catch{return null} }
const permanentPrintCertificateGroups = [
 ['پرۆفیسۆر','بروفيسور','أستاذ','استاذ'],
 ['بۆرد','بورد','Board'],
 ['دکتۆرا','دکتۆرای','دكتوراه'],
 ['ماستەر','ماجستير'],
 ['دبلۆمی باڵا','دبلوم عالي','دبلۆمی بەرز'],
 ['بەکالۆریۆس','بكالوریوس','بكالوريوس','بەکالۆریۆس'],
 ['دبلۆم','دبلوم'],
 ['ئامادەیی پیشەسازی','اعدادية صناعية','پیشەسازی'],
 ['ئامادەیی بازرگانی','اعدادية تجارية','بازرگانی'],
 ['ئامادەیی گشتی','اعدادية عامة','گشتی'],
 ['ئامادەیی کشتوکاڵی','اعدادية زراعية','کشتوکاڵی'],
 ['ئامادەیی خوێندنی ئیسلامی','اعدادية اسلامية','خوێندنی ئیسلامی'],
 ['ناوەندی','متوسطة'],
 ['سەرەتایی','ابتدائية'],
 ['بێ بڕوانامە','بدون شهادة']
]
const normalizePermanentPrintCertificate = (value: any) => String(value??'').normalize('NFKC').toLocaleLowerCase().replace(/[\\u064B-\\u065F\\u0670]/g,'').replace(/[\\sـ]+/g,' ').trim()
const permanentPrintCertificateRank = (value: any) => { const raw=normalizePermanentPrintCertificate(value); if(!raw)return 12; const index=permanentPrintCertificateGroups.findIndex(group=>group.some(alias=>{const normalized=normalizePermanentPrintCertificate(alias);return raw===normalized||raw.includes(normalized)})); return index<0?13:index }
const comparePermanentPrintRows = (a: Row, b: Row, departmentCode: (row: Row)=>any) => {
 const code=(row:Row)=>{const direct=row.main_code??row.form_data?.main_code;return String(direct??'').trim()!==''?direct:departmentCode(row)}
 const ac=permanentPrintInteger(code(a)),bc=permanentPrintInteger(code(b))
 if(ac===null&&bc!==null)return 1;if(bc===null&&ac!==null)return -1;if(ac!==null&&bc!==null&&ac!==bc)return ac<bc?-1:1
 const noteRank=(row:Row)=>{const note=normalizePermanentPrintCertificate(row.notes??row.form_data?.notes).replace(/\\s*\\/\\s*/g,'/');return note==='ل. فەرمانگە'||note==='ل. فەرمانگە/بەوەکالەت'?0:1}
 const specialNoteDiff=a.employment_type==='permanent'&&b.employment_type==='permanent'?noteRank(a)-noteRank(b):0
 if(specialNoteDiff)return specialNoteDiff
 const certificateDiff=permanentPrintCertificateRank(a.certificate??a.form_data?.certificate)-permanentPrintCertificateRank(b.certificate??b.form_data?.certificate)
 if(certificateDiff)return certificateDiff
 const an=permanentPrintInteger(a.employee_no??a.form_data?.employee_no),bn=permanentPrintInteger(b.employee_no??b.form_data?.employee_no)
 if(an===null&&bn!==null)return 1;if(bn===null&&an!==null)return -1;if(an!==null&&bn!==null&&an!==bn)return an<bn?-1:1
 return String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id||'').localeCompare(String(b.id||''))
}

export default function PermanentEmployeePrint() {
  const [employees, setEmployees] = useState<Row[]>([])
  const [departments, setDepartments] = useState<Row[]>([])
  const [search, setSearch] = useState('')
  const [searched, setSearched] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [designerOpen, setDesignerOpen] = useState(false)
  const [currentTemplate, setCurrentTemplate] = useState<{fields:DesignerField[];footerOptions:{showDate:boolean;showEmployeeNumber:boolean}} | null>(()=>{try{const raw=JSON.parse(localStorage.getItem("milakat-permanent-form-layout-v3-committed")||localStorage.getItem("milakat-permanent-form-layout-v2")||"null");const savedFields=Array.isArray(raw)?raw:raw?.fields;if(!Array.isArray(savedFields))return null;return {fields:ensureCodeFields(savedFields as DesignerField[]),footerOptions:{showDate:true,showEmployeeNumber:true,...raw?.footerOptions}}}catch{return null}})
  const designerSnapshotRef = useRef<(() => {fields:DesignerField[];footerOptions:{showDate:boolean;showEmployeeNumber:boolean}}) | null>(null)
  const templateInteractionRef = useRef(false)
  const currentTemplateRef = useRef<{fields:DesignerField[];footerOptions:{showDate:boolean;showEmployeeNumber:boolean}} | null>(currentTemplate)
  function acceptSavedTemplate(template:{fields:DesignerField[];footerOptions:{showDate:boolean;showEmployeeNumber:boolean}}){const copy={fields:ensureCodeFields(template.fields.map(field=>({...field}))),footerOptions:Object.assign({showDate:true,showEmployeeNumber:true},template.footerOptions),savedAt:(template as any).savedAt||new Date().toISOString()};currentTemplateRef.current=copy;try{localStorage.setItem("milakat-permanent-form-layout-v2",JSON.stringify(copy));localStorage.setItem("milakat-permanent-form-layout-v3-committed",JSON.stringify(copy))}catch(error){console.error("Permanent form template cache write failed:",error)}setCurrentTemplate(copy)}
  useEffect(()=>{let active=true;(async()=>{try{if(supabase){const {data,error}=await supabase.from("permanent_employee_form_templates").select("fields,footer_options,updated_at").eq("id","milakat-permanent-form-layout-v2").maybeSingle();if(!active||templateInteractionRef.current)return;if(!error&&Array.isArray(data?.fields)){const dbTemplate={fields:ensureCodeFields(data.fields as DesignerField[]),footerOptions:Object.assign({showDate:true,showEmployeeNumber:true},data.footer_options||{}),savedAt:data.updated_at||new Date().toISOString()};acceptSavedTemplate(dbTemplate);return}}if(!active||templateInteractionRef.current)return;let committed:any=null;let legacy:any=null;try{committed=JSON.parse(localStorage.getItem("milakat-permanent-form-layout-v3-committed")||"null");legacy=JSON.parse(localStorage.getItem("milakat-permanent-form-layout-v2")||"null")}catch{}const fallback=Array.isArray(committed?.fields)?committed:Array.isArray(legacy?.fields)?legacy:null;if(fallback&&active)acceptSavedTemplate(fallback)}catch(error){console.error("Latest shared A4 template load failed:",error)}})();return()=>{active=false}},[])
  const [qrReady, setQrReady] = useState(false)
  const [qrSvg, setQrSvg] = useState('')
  const searchRef = useRef<HTMLInputElement | null>(null)
  const biometricRef = useRef<SVGSVGElement | null>(null)
  const upnRef = useRef<SVGSVGElement | null>(null)
  const printRootRef = useRef<HTMLElement | null>(null)

  async function loadEmployees() {
    const db = supabase
    if (!db) {
      setError('پەیوەندی بە داتابەیس ئامادە نییە.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    // Read the employee table in pages so records beyond the first 2,000 are not silently omitted.
    const employeeRows: Row[] = []
    const pageSize = 1000
    for (let offset = 0; offset < 10000; offset += pageSize) {
      const { data, error: employeeError } = await db
        .from('employees')
        .select('*')
        .eq('employment_type', 'permanent')
        .neq('status', 'inactive')
        .order('employee_no', { ascending: true })
        .range(offset, offset + pageSize - 1)
      if (employeeError) {
        setError('بارکردنی زانیاریی فەرمانبەرانی هەمیشەیی سەرکەوتوو نەبوو. تکایە پەیوەندی داتابەیس بپشکنە و دووبارە هەوڵ بدە.')
        setEmployees([])
        setDepartments([])
        setLoading(false)
        return
      }
      employeeRows.push(...(data || []))
      if (!data || data.length < pageSize) break
    }

    // Department names and grade/stage are supplementary. A missing optional table
    // must never prevent the employee's core information form from being printed.
    const departmentResult = await db.from('departments').select('id,main_code,governorate,district,department_name')
    // Fetch supplementary grade/stage records in bounded employee-ID batches.
    // This avoids Supabase's default row cap silently omitting details for larger workforces.
    const detailResults = await Promise.all(
      Array.from({ length: Math.ceil(employeeRows.length / 500) }, (_, index) =>
        db.from('permanent_employee_details')
          .select('employee_id,grade,stage')
          .in('employee_id', employeeRows.slice(index * 500, (index + 1) * 500).map(row => row.id))
      )
    )
    const detailError = detailResults.find(result => result.error)?.error
    const gradeRows = detailResults.flatMap(result => result.data || [])
    const gradeByEmployee = new Map(gradeRows.map((row: any) => [row.employee_id, row]))
    const departmentRows = departmentResult.data || []
    const departmentCodes = new Map(departmentRows.map((department: Row) => [String(department.id), department.main_code]))
    const activeEmployees = employeeRows
      .filter((row: Row) => row.status !== 'inactive' && !String(row.employee_no ?? '').startsWith('__archived__') && !String(row.employee_no ?? '').startsWith('inactive-'))
      .map((row: Row) => ({ ...row, ...(gradeByEmployee.get(row.id) || {}) }))
      .sort((a: Row, b: Row) => comparePermanentPrintRows(a, b, (row: Row) => departmentCodes.get(String(row.department_id ?? row.form_data?.department_id)) ?? ''))
    setEmployees(activeEmployees)
    setDepartments(departmentRows)
    if (departmentResult.error) {
      setError('زانیاریی فەرمانگەکان بارنەکرا؛ بەڵام زانیاریی سەرەکیی فەرمانبەرەکان ئامادەیە.')
    } else if (detailError) {
      setError('زانیاریی پلە و قۆناغ بارنەکرا؛ بەڵام دەتوانیت فۆرمی فەرمانبەر چاپ بکەیت.')
    }
    setLoading(false)
  }

  useEffect(() => {
    void loadEmployees()
    window.requestAnimationFrame(() => searchRef.current?.focus())
  }, [])

  const employeeRankById = useMemo(() => new Map(employees.map((row, index) => [String(row.id), index + 1])), [employees])
  const employeeNumber = (row: Row) => employeeRankById.get(String(row.id)) ?? ''
  const searchMatches = useMemo(() => {
    const q = latinDigits(search.trim()).replace(/\s+/g, '')
    if (!q || !/^\d+$/.test(q)) return []
    return employees.filter(row => String(employeeRankById.get(String(row.id)) ?? '') === q)
  }, [employees, employeeRankById, search])

  const selected = employees.find(row => row.id === selectedId) || null
  const designerEmployee: Row = selected ? { ...selected, employee_no: employeeNumber(selected), form_data: { ...(selected.form_data || {}), employee_no: employeeNumber(selected) } } : { id: '__permanent_form_template__', employee_no: '' }
  const department = selected ? departments.find(row => row.id === selected.department_id) : null
  const departmentName = selected ? (selected.department_name || department?.department_name || selected.form_data?.department_name || '') : ''
  const qrValues: [string, string][] = selected ? [
    ['ناوی چواری فەرمانبەر', employeeName(selected)],
    ['ناونیشانی فەرمانبەری', fieldValue(selected, 'employee_address')],
    ['ڕەگەز', fieldValue(selected, 'gender')],
    ['بەرواری لە دایکبوون', fieldValue(selected, 'date_of_birth') ? dateToUi(fieldValue(selected, 'date_of_birth')) : ''],
    ['بەرواری دامەزراندن', fieldValue(selected, 'employment_date') ? dateToUi(fieldValue(selected, 'employment_date')) : ''],
    ['کۆدی UPN', fieldValue(selected, 'upn')],
    ['جۆری میلاک', fieldValue(selected, 'milak_type')],
    ['ناوی فەرمانگە', departmentName]
  ] : []
  const qrPayload = selected ? [
    ['ژمارەی فەرمانبەر', employeeNumber(selected)],
    ...qrValues
  ].filter(([, value]) => String(value ?? '').trim() !== '')
    .map(([label, value]) => `${label}: ${String(value).trim()}`)
    .join('\n') : ''
  const biometric = String(fieldValue(selected, 'biometric_code') ?? '')
  const upn = String(fieldValue(selected, 'upn') ?? '')
  const displayDepartment = departmentName || '—'
  const displayGovernorate = department?.governorate || selected?.governorate || selected?.form_data?.governorate || '—'
  const displayDistrict = department?.district || selected?.district || selected?.form_data?.district || '—'
  const employeePhoto = selected ? (selected.photo_url || selected.employee_photo_url || selected.photo || selected.avatar_url || selected.profile_image || selected.form_data?.photo_url || selected.form_data?.employee_photo_url || selected.form_data?.photo || selected.form_data?.avatar_url || selected.form_data?.profile_image || '') : ''
  const mainCode = department?.main_code || selected?.main_code || selected?.form_data?.main_code || ''
  const display = (key: string) => {
    const value = fieldValue(selected, key)
    if (value === null || value === undefined || value === '') return '—'
    if (key === 'date_of_birth' || key === 'employment_date') return dateToUi(value)
    return String(value)
  }
  const overlayValue = (value: any, left: number, top: number, width: number, height: number) => <div className="pef-overlay-value" style={{ left: `${left + 0.55}mm`, top: `${top + 0.55}mm`, width: `${width - 1.1}mm`, height: `${height - 1.1}mm` }}>{arabicDigits(value || '—')}</div>

  useEffect(() => {
    let active = true
    if (!selected) { setQrReady(false); setQrSvg(''); return }
    setQrReady(false)
    setQrSvg('')
    if (biometricRef.current && biometric) {
      try { JsBarcode(biometricRef.current, biometric, { format: 'CODE128', displayValue: false, margin: 0, height: 48, width: 1.55, background: '#ffffff', lineColor: '#102536' }) }
      catch { if (biometricRef.current) biometricRef.current.innerHTML = '' }
    } else if (biometricRef.current) biometricRef.current.innerHTML = ''
    if (upnRef.current && upn) {
      try { JsBarcode(upnRef.current, upn, { format: 'CODE128', displayValue: false, margin: 0, height: 48, width: 1.55, background: '#ffffff', lineColor: '#102536' }) }
      catch { if (upnRef.current) upnRef.current.innerHTML = '' }
    } else if (upnRef.current) upnRef.current.innerHTML = ''
    if (qrPayload && qrValues.length > 0) {
      QRCode.toDataURL(qrPayload, { width: 1000, margin: 4, errorCorrectionLevel: 'L', color: { dark: '#000000', light: '#ffffff' } })
        .then(dataUrl => {
          if (!active) return
          setQrSvg(dataUrl)
          setQrReady(true)
          setError('')
        })
        .catch(() => {
          if (!active) return
          setQrSvg('')
          setQrReady(false)
          setError('دروستکردنی کۆدی QR سەرکەوتوو نەبوو؛ تکایە فەرمانبەرەکە دووبارە هەڵبژێرە.')
        })
    } else {
      setQrSvg('')
      setQrReady(false)
    }
    return () => { active = false }
  }, [selectedId, qrPayload, biometric, upn])

  async function printSelectedForm() {
    if (!selected || !qrReady || !qrSvg) {
      setError('کۆدی QR هێشتا ئامادە نییە؛ تکایە چاوەڕێ بکە.')
      return
    }

    await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()))
    const qrImage = printRootRef.current?.querySelector('.pfd-qr-content img') as HTMLImageElement | null
    const qrSvgElement = printRootRef.current?.querySelector('.pfd-qr-content svg') as SVGSVGElement | null
    const qrIsReady = qrImage ? qrImage.complete && qrImage.naturalWidth >= 300 : !!qrSvgElement && !!qrSvgElement.querySelector('path,rect')
    if (!qrIsReady) {
      setError('کۆدی QR لە فۆرمدا ئامادە نییە؛ تکایە فەرمانبەرەکە دووبارە هەڵبژێرە.')
      return
    }
    await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()))
    window.print()
  }

  function runSearch() {
    const q = latinDigits(search.trim()).replace(/\s+/g, '')
    const matches = q && /^\d+$/.test(q) ? employees.filter(row => String(employeeRankById.get(String(row.id)) ?? '') === q) : []
    setSearched(true)
    setSelectedId(matches.length === 1 ? matches[0].id : '')
    setError(matches.length === 0 ? 'هیچ فەرمانبەرێکی هەمیشەیی بەو ژمارەیە نەدۆزرایەوە.' : '')
    searchRef.current?.focus()
  }

  function clearSearch() {
    setSearch('')
    setSearched(false)
    setSelectedId('')
    setError('')
    searchRef.current?.focus()
  }

  function chooseEmployee(id: string) {
    setSelectedId(id)
    setError('')
    setSearched(true)
  }

  return <section ref={printRootRef} className="panel data-module permanent-employee-print-page" dir="rtl">
    <div className="permanent-employee-print-controls">
      <div className="panel-head">
        <div><h2>چاپی فۆرمی فەرمانبەری هەمیشەیی</h2><p className="muted">فەرمانبەر هەڵبژێرە و فۆرمی زانیارییەکانی چاپ بکە.</p></div>
        <button type="button" className="secondary refresh-btn" onClick={() => void loadEmployees()}><RefreshCw size={15}/> نوێکردنەوە</button>
      </div>
      <div className="pef-search-row">
        <div className="searchbox"><Search size={18}/><input ref={searchRef} value={latinDigits(search)} onChange={event => { setSearch(latinDigits(event.target.value)); setSelectedId(''); setSearched(false); setError('') }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); runSearch() } }} placeholder="ژمارەی فەرمانبەر بنووسە..." autoComplete="off"/></div>
        <button type="button" className="primary compact" onClick={runSearch}><Search size={16}/> گەڕان</button>
        <button type="button" className="secondary compact" onClick={clearSearch}><Eraser size={16}/> پاککردنەوە</button>
        {!designerOpen && <button type="button" className="secondary compact" onClick={() => {templateInteractionRef.current=true;if(currentTemplateRef.current){acceptSavedTemplate(currentTemplateRef.current);try{localStorage.setItem("milakat-permanent-form-layout-v2",JSON.stringify(currentTemplateRef.current))}catch(error){console.error("Saved designer template cache restore failed:",error)}}setDesignerOpen(true)}}>دیزاینکردنی فۆرم</button>}<button type="button" className="primary compact pef-print-button" onClick={() => void printSelectedForm()} disabled={!selected || !qrReady}><Printer size={16}/> چاپکردن</button>
      </div>
      {loading && <p className="muted">چاوەڕێ بکە...</p>}
      {searched && searchMatches.length > 1 && !selected && <div className="pef-results">{searchMatches.slice(0, 80).map(row => <button type="button" key={row.id} onClick={() => chooseEmployee(row.id)}>{arabicDigits(String(employeeNumber(row)))} | {employeeName(row)}</button>)}</div>}
      {error && <p className="error">{error}</p>}
      {selected && <p className="pef-selected-employee">فەرمانبەری هەڵبژێردراو: <strong>{arabicDigits(String(employeeNumber(selected)))} | {employeeName(selected)}</strong>{(!qrReady) && <span> — ئامادەکردنی فۆرمی چاپ...</span>}</p>}
    </div>

    {designerOpen ? <PermanentFormDesigner snapshotRef={designerSnapshotRef} initialTemplate={currentTemplate} onTemplateSaved={acceptSavedTemplate} onFinishSave={()=>setDesignerOpen(false)} readOnly={false} employee={designerEmployee} department={selected ? displayDepartment : '—'} display={display} qrSvg={selected ? qrSvg : ''} biometric={selected ? biometric : ''} upn={selected ? upn : ''} employeeIndex={selected ? Number(employeeNumber(selected)) : 0} totalEmployees={selected ? employees.length : 0} /> : <PermanentFormTemplateView key={`${selected?.id||"base-template"}-${(currentTemplate as any)?.savedAt||"default"}`} initialTemplate={currentTemplate} employee={designerEmployee} department={selected ? displayDepartment : '—'} display={display} biometric={selected ? biometric : ''} upn={selected ? upn : ''} qrSvg={selected ? qrSvg : ''} employeeIndex={selected ? employees.findIndex(row=>row.id===selected.id)+1 : 0} totalEmployees={selected ? employees.length : 0} />}
  </section>
}




type DesignerKind = "data"|"text"|"qr"|"barcode"|"shape"|"line"
type DesignerField = {
 id:string;kind:DesignerKind;label:string;value:string;x:number;y:number;w:number;h:number;size:number;visible:boolean;
 color:string;background:string;borderColor:string;borderWidth:number;lineStyle:"solid"|"dashed"|"dotted"|"double"|"groove"|"ridge"|"inset"|"outset";bold:boolean;italic:boolean;underline:boolean;fontFamily:string;shapeStyle:"rectangle"|"rounded"|"ellipse";
 align:"right"|"center"|"left";verticalAlign?:"top"|"middle"|"bottom";showLabel:boolean;groupId?:string;noLine?:boolean;noFill?:boolean
}
const DESIGN_FIELDS = [
 ["full_name","ناوی تەواوی فەرمانبەر","full_name"],["main_code","کۆدی سەرەکی","main_code"],["governorate","پارێزگا","governorate"],["district","قەزا","district"],["department","ناوی فەرمانگە","department"],["employee_no","ژمارەی فەرمانبەر","employee_no"],
 ["first_name","ناوی یەکەم","first_name"],["second_name","ناوی دووەم","second_name"],["third_name","ناوی سێیەم","third_name"],["fourth_name","ناوی چوارەم","fourth_name"],["gender","ڕەگەز","gender"],["date_of_birth","بەرواری لەدایکبوون","date_of_birth"],
 ["employee_address","ناونیشانی فەرمانبەری","employee_address"],["residence_address","شوێنی نیشتەجێبوون","residence_address"],["employment_date","بەرواری دامەزراندن","employment_date"],["milak_type","جۆری میلاک","milak_type"],["certificate","بڕوانامە","certificate"],["specialization","پسپۆڕی","specialization"],["certificate_year","ساڵی بڕوانامە","certificate_year"],["grade","پلە","grade"],["stage","قۆناغ","stage"],["salary_amount","بڕی مووچە","salary_amount"],["biometric_code","کۆدی بایۆمێتری","biometric_code"],["upn","کۆدی UPN","upn"],["notes","تێبینی","notes"]
] as const
const DESIGN_FONTS=["Noto Naskh Arabic","Noto Sans Arabic","Amiri","Scheherazade New","Lateef","Rakkas","Cairo","Tajawal","Arial","Calibri","Tahoma","Times New Roman","Georgia","Verdana","Courier New","sans-serif"]
const DESIGN_COLORS=["#000000","#434343","#666666","#999999","#b7b7b7","#d9d9d9","#efefef","#ffffff","#7f1d1d","#c00000","#e06666","#f4cccc","#783f04","#e69138","#f9cb9c","#fce5cd","#7f6000","#bf9000","#ffd966","#fff2cc","#38761d","#6aa84f","#b6d7a8","#d9ead3","#134f5c","#45818e","#a2c4c9","#d0e0e3","#1c4587","#3c78d8","#a4c2f4","#cfe2f3","#351c75","#674ea7","#b4a7d6","#d9d2e9","#741b47","#a64d79","#d5a6bd","#ead1dc"]
function DesignerNumberInput({value,onChange}:{value:number;min?:number;max?:number;step?:number;onChange:(value:number)=>void}) {
 const [draft,setDraft]=useState(String(value))
 const editing=useRef(false)
 useEffect(()=>{if(!editing.current)setDraft(String(value))},[value])
 function parseValue(rawValue:string){const raw=latinDigits(rawValue).trim().replace(/٫/g,".").replace(/٬/g,"").replace(",", ".");if(raw==="")return null;const parsed=Number(raw);return Number.isFinite(parsed)?parsed:null}
 function commit(rawValue:string){const parsed=parseValue(rawValue);if(parsed===null)return false;setDraft(String(parsed));onChange(parsed);return true}
 return <input type="text" inputMode="decimal" autoComplete="off" spellCheck={false} value={draft}
  onChange={e=>{const next=e.target.value;setDraft(next);const parsed=parseValue(next);if(parsed!==null)onChange(parsed)}}
  onFocus={()=>{editing.current=true}}
  onBlur={e=>{if(editing.current){commit(e.currentTarget.value);editing.current=false}}}
  onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.stopPropagation();commit(e.currentTarget.value);editing.current=false;e.currentTarget.blur()}}} />
}
function makeCodeFields():DesignerField[]{return [
 {id:'employee_qr',kind:'qr',label:'کۆدی QR ـ زانیاری فەرمانبەر',value:'employee',x:164,y:250,w:36,h:36,size:10,visible:true,color:'#172b3d',background:'#ffffff',borderColor:'#234b6b',borderWidth:0,lineStyle:'solid',bold:true,italic:false,underline:false,fontFamily:'Noto Naskh Arabic',shapeStyle:'rectangle',align:'center',showLabel:false},
 {id:'biometric_barcode',kind:'barcode',label:'کۆدی بایۆمێتری',value:'biometric',x:12,y:258,w:70,h:20,size:10,visible:true,color:'#172b3d',background:'#ffffff',borderColor:'#234b6b',borderWidth:0,lineStyle:'solid',bold:true,italic:false,underline:false,fontFamily:'Noto Naskh Arabic',shapeStyle:'rectangle',align:'center',showLabel:false},
 {id:'upn_barcode',kind:'barcode',label:'کۆدی UPN',value:'upn',x:88,y:258,w:70,h:20,size:10,visible:true,color:'#172b3d',background:'#ffffff',borderColor:'#234b6b',borderWidth:0,lineStyle:'solid',bold:true,italic:false,underline:false,fontFamily:'Noto Naskh Arabic',shapeStyle:'rectangle',align:'center',showLabel:false}
]}
function makeFooterFields():DesignerField[]{return [
 {id:"footer_date",kind:"data",label:"بەرواری خوارەوە",value:"",x:12,y:286,w:75,h:7,size:9,visible:true,color:"#172b3d",background:"transparent",borderColor:"#ffffff",borderWidth:0,lineStyle:"solid",bold:false,italic:false,underline:false,fontFamily:"Noto Naskh Arabic",shapeStyle:"rectangle",align:"right",showLabel:false},
 {id:"footer_employee_number",kind:"data",label:"ژمارەی فەرمانبەر",value:"",x:125,y:286,w:73,h:7,size:9,visible:true,color:"#172b3d",background:"transparent",borderColor:"#ffffff",borderWidth:0,lineStyle:"solid",bold:false,italic:false,underline:false,fontFamily:"Noto Naskh Arabic",shapeStyle:"rectangle",align:"left",showLabel:false}
 ]}
function ensureCodeFields(input:DesignerField[]):DesignerField[]{
 const result:DesignerField[]=[]
 const seenCodes=new Set<string>()
 for(const field of input){
  if(field.kind==="qr"){
   if(seenCodes.has("qr"))continue
   seenCodes.add("qr")
  }else if(field.kind==="barcode"){
   const source=field.value==="upn"?"upn":"biometric"
   if(seenCodes.has("barcode:"+source))continue
   seenCodes.add("barcode:"+source)
  }
  if(!result.some(existing=>existing.id===field.id))result.push(field)
 }
 for(const required of makeCodeFields()){
  const role=required.kind==="qr"?"qr":required.kind==="barcode"?"barcode:"+(required.value==="upn"?"upn":"biometric"):""
  if(!seenCodes.has(role)){
   result.push(required)
   seenCodes.add(role)
  }
 }
 for(const required of makeFooterFields()){
  if(!result.some(field=>field.id===required.id))result.push(required)
 }
 return result
}
function KurdishPrintDate(){const now=new Date();const months=['كانونی دووەم','شوبات','ئازار','نیسان','ئایار','حوزەیران','تەممووز','ئاب','ئەیلوول','تشرینی یەکەم','تشرینی دووەم','كانونی یەكەم'];return `${now.getDate()} / ${months[now.getMonth()]} / ${now.getFullYear()}`}
function PermanentFormDesigner({snapshotRef,initialTemplate,onTemplateSaved,onFinishSave,readOnly,employee,department,display,qrSvg,biometric,upn,employeeIndex,totalEmployees}:{snapshotRef:React.MutableRefObject<(() => {fields:DesignerField[];footerOptions:{showDate:boolean;showEmployeeNumber:boolean}}) | null>;initialTemplate:{fields:DesignerField[];footerOptions:{showDate:boolean;showEmployeeNumber:boolean}}|null;onTemplateSaved:(template:{fields:DesignerField[];footerOptions:{showDate:boolean;showEmployeeNumber:boolean}})=>void;onFinishSave:()=>void;readOnly:boolean;employee:Row;department:string;display:(key:string)=>string;qrSvg:string;biometric:string;upn:string;employeeIndex:number;totalEmployees:number}) {
 const storageKey="milakat-permanent-form-layout-v2"
 const defaults=():DesignerField[]=>ensureCodeFields(DESIGN_FIELDS.map(([id,label,key],i)=>({id,kind:"data",label,value:id==="full_name"?employeeName(employee):id==="department"?department:id==="main_code"?String(employee.main_code||"—"):id==="employee_no"?String(employee.employee_no||"—"):id==="biometric_code"?biometric||"—":id==="upn"?upn||"—":display(key),x:8+(i%2)*96,y:26+Math.floor(i/2)*19,w:90,h:16,size:10,visible:i<16,color:"#172b3d",background:"#ffffff",borderColor:"#9aa9b5",borderWidth:1,lineStyle:"solid",bold:true,italic:false,underline:false,fontFamily:"Noto Naskh Arabic",shapeStyle:"rectangle",align:"right",showLabel:true})))
 const [fields,setFields]=useState<DesignerField[]>(()=>{if(initialTemplate?.fields)return ensureCodeFields(initialTemplate.fields);try{const p=JSON.parse(localStorage.getItem(storageKey)||"{}");return ensureCodeFields(Array.isArray(p)?p:(p.fields||defaults()))}catch{return defaults()}})
 const lastSavedTemplateRef=useRef<{fields:DesignerField[];footerOptions:{showDate:boolean;showEmployeeNumber:boolean}}|null>(initialTemplate?{fields:ensureCodeFields(initialTemplate.fields.map(field=>({...field}))),footerOptions:{...{showDate:true,showEmployeeNumber:true},...(initialTemplate.footerOptions||{})}}:null)
 const initialLocalTemplateRef=useRef(localStorage.getItem(storageKey))
 const userEditedRef=useRef(false)
 const [active,setActive]=useState("")
 const [selectedIds,setSelectedIds]=useState<string[]>([])
 const [clipboard,setClipboard]=useState<DesignerField[]>([])
 const [selectionBox,setSelectionBox]=useState<{left:number;top:number;width:number;height:number}|null>(null)
 const selectionRef=useRef<{pointerId:number;startX:number;startY:number;sheet:HTMLDivElement;rect:DOMRect}|null>(null)
 const stageScrollRef=useRef<HTMLDivElement|null>(null)
 const topScrollRef=useRef<HTMLDivElement|null>(null)
 function syncTopScroll(){if(stageScrollRef.current&&topScrollRef.current)topScrollRef.current.scrollLeft=stageScrollRef.current.scrollLeft}
 function syncStageScroll(){if(stageScrollRef.current&&topScrollRef.current)stageScrollRef.current.scrollLeft=topScrollRef.current.scrollLeft}
 const [templateStatus,setTemplateStatus]=useState("قاڵبی هاوبەش بار دەکرێت...")
 const persistQueueRef=useRef<Promise<boolean>>(Promise.resolve(false))
 const [isSavingAll,setIsSavingAll]=useState(false)
 const [footerOptions,setFooterOptions]=useState({...{showDate:true,showEmployeeNumber:true},...(initialTemplate?.footerOptions||{})})
 useEffect(()=>{if(!initialTemplate)return;const nextFields=ensureCodeFields(initialTemplate.fields.map(field=>({...field})));const nextOptions={...{showDate:true,showEmployeeNumber:true},...initialTemplate.footerOptions};lastSavedTemplateRef.current={fields:nextFields.map(field=>({...field})),footerOptions:{...nextOptions}};setFields(nextFields);setFooterOptions(nextOptions);snapshotRef.current=()=>({fields:nextFields.map(field=>({...field})),footerOptions:{...nextOptions}})},[initialTemplate])
 const dragRef=useRef<{id:string;resize:string;pointerId:number;startX:number;startY:number;x:number;y:number;w:number;h:number;members:{id:string;x:number;y:number}[]}|null>(null)
 snapshotRef.current=()=>({fields:fields.map(field=>({...field})),footerOptions:{...footerOptions}})
 const current=fields.find(f=>f.id===active)
 useEffect(()=>{document.querySelectorAll<SVGSVGElement>(".pfd-barcode").forEach(svg=>{const value=svg.dataset.barcodeValue||"";svg.innerHTML="";if(!value.trim())return;try{JsBarcode(svg,value,{format:"CODE128",displayValue:true,fontSize:11,textMargin:2,margin:3,height:48,width:1.8,background:"#ffffff",lineColor:"#102536"})}catch{svg.innerHTML=""}})},[fields,biometric,upn])
 useEffect(()=>{let mounted=true;if(initialTemplate){setTemplateStatus("دواین قاڵبی پاشەکەوتکراو بارکرا.");return()=>{mounted=false}};let localTemplateExists=false;try{const cached=JSON.parse(localStorage.getItem(storageKey)||"null");localTemplateExists=Array.isArray(cached)||Array.isArray(cached?.fields)}catch{}if(localTemplateExists){setTemplateStatus("قاڵبی نوێی ناوخۆیی پارێزرا و بەکاردێت؛ قاڵبی کۆنی هاوبەش جێگای ناگرێتەوە.");return()=>{mounted=false}};(async()=>{if(!supabase){if(mounted)setTemplateStatus("پەیوەندی بە داتابەیس نییە؛ قاڵبی ناوخۆیی بەکاردێت.");return}const {data,error}=await supabase.from("permanent_employee_form_templates").select("fields,footer_options").eq("id",storageKey).maybeSingle();if(!mounted)return;if(error){setTemplateStatus("بارکردنی قاڵبی هاوبەش سەرکەوتوو نەبوو؛ قاڵبی ناوخۆیی بەکاردێت.");return}if(userEditedRef.current||localStorage.getItem(storageKey)!==initialLocalTemplateRef.current){setTemplateStatus("قاڵبی نوێی دەستکاری‌کراو پارێزرا؛ بارکردنی قاڵبی کۆنی هاوبەش ڕاگیرا.");return}if(data?.fields){const savedFields=data.fields as DesignerField[];const normalized=ensureCodeFields(Array.isArray(savedFields)?savedFields:defaults());const options=(data as any).footer_options&&typeof (data as any).footer_options==="object"?(data as any).footer_options:{showDate:true,showEmployeeNumber:true};setFields(normalized);setFooterOptions({...{showDate:true,showEmployeeNumber:true},...options});localStorage.setItem(storageKey,JSON.stringify({fields:normalized,footerOptions:options}));setTemplateStatus("قاڵبی هاوبەش بارکرا.")}else{setTemplateStatus("هیچ قاڵبێکی هاوبەش نییە؛ قاڵبی سەرەتایی ئامادەیە.")}})();return()=>{mounted=false}},[])
 useEffect(()=>{setFields(old=>old.map(f=>f.kind==="data"?({...f,value:f.id==="full_name"?employeeName(employee):f.id==="department"?department:f.id==="biometric_code"?biometric:f.id==="upn"?upn:f.id==="employee_no"?String(employee.employee_no||"—"):f.id==="main_code"?String(employee.main_code||"—"):f.id==="footer_date"?KurdishPrintDate():f.id==="footer_employee_number"?`فەرمانبەری ژمارە: ${employeeIndex} لە کۆی ${totalEmployees}`:display(f.id)}):f))},[employee.id,department,biometric,upn,employeeIndex,totalEmployees])
 function markEdited(){userEditedRef.current=true;setTemplateStatus("گۆڕانکاری نوێ هەیە؛ هێشتا پاشەکەوت نەکراوە. دوگمەی پاشەکەوتی گشتی دابگرە.")}
 function update(id:string,patch:Partial<DesignerField>){markEdited();setFields(old=>old.map(f=>f.id===id?{...f,...patch}:f))}
 function addElement(kind:DesignerKind){markEdited();const id=kind+"_"+Date.now();const base:DesignerField={id,kind,label:kind==="text"?"دەقی نوێ":kind==="line"?"هێڵ":kind==="shape"?"شێوە":kind==="qr"?"کۆدی QR":kind==="barcode"?"بارکۆد":"",value:kind==="text"?"دەقی خۆت لێرە بنووسە":kind==="barcode"?"biometric":"",x:kind==="qr"||kind==="barcode"?165:35,y:kind==="qr"||kind==="barcode"?258:kind==="line"?230:210,w:kind==="qr"?25:kind==="barcode"?70:kind==="line"?130:kind==="shape"?45:100,h:kind==="qr"?25:kind==="barcode"?18:kind==="line"?1:kind==="shape"?28:18,size:12,visible:true,color:"#172b3d",background:"#ffffff",borderColor:"#234b6b",borderWidth:1,lineStyle:"solid",bold:false,italic:false,underline:false,fontFamily:"Noto Naskh Arabic",shapeStyle:"rectangle",align:"center",showLabel:false};setFields(old=>[...old,base]);setActive(id);setSelectedIds([id])}
 async function persistTemplate(template:{fields:DesignerField[];footerOptions:{showDate:boolean;showEmployeeNumber:boolean}}):Promise<boolean>{
  const run=async():Promise<boolean>=>{
   setTemplateStatus("پاشەکەوتکردنی تەواوی فۆرم لە داتابەیسی هاوبەش...")
   const next=template.fields
   const savedAt=(template as any).savedAt||new Date().toISOString()
   if(!supabase){setTemplateStatus("پاشەکەوتی گشتی ئەنجام نەدرا؛ پەیوەندی بە داتابەیسی هاوبەش نییە.");return false}
   try{
    const {data:sessionData,error:sessionError}=await supabase.auth.getSession()
    if(sessionError||!sessionData.session){setTemplateStatus("پاشەکەوتی گشتی ئەنجام نەدرا؛ دەبێت بە هەژماری سیستەم چووبیتە ژوورەوە.");return false}
    const options={showDate:!!template.footerOptions.showDate,showEmployeeNumber:!!template.footerOptions.showEmployeeNumber}
    const {error:writeError}=await supabase.from("permanent_employee_form_templates").upsert({id:storageKey,fields:next,footer_options:options,updated_by:sessionData.session.user.id,updated_at:savedAt},{onConflict:"id"})
    if(writeError){console.error("Permanent form template save failed:",writeError);setTemplateStatus("پاشەکەوتی گشتی سەرکەوتوو نەبوو؛ هەڵەی داتابەیس ڕوویدا.");return false}
    const {data:verified,error:verifyError}=await supabase.from("permanent_employee_form_templates").select("fields,footer_options").eq("id",storageKey).maybeSingle()
    if(verifyError||!verified||JSON.stringify(verified.fields)!==JSON.stringify(next)||JSON.stringify(verified.footer_options)!==JSON.stringify(options)){console.error("Permanent form template verification failed:",verifyError||"Saved template did not match submitted template");setTemplateStatus("پاشەکەوتکردنی گشتی پشتڕاست نەکرایەوە؛ ئامرازەکانی دیزاین داخراونە.");return false}
    const savedTemplate={fields:next,footerOptions:options,savedAt}
    try{localStorage.setItem(storageKey,JSON.stringify(savedTemplate));localStorage.setItem("milakat-permanent-form-layout-v3-committed",JSON.stringify(savedTemplate))}catch(localError){console.error("Permanent form local cache update failed:",localError)}
    setTemplateStatus("تەواوی دیزاینی فۆرم لە داتابەیسی هاوبەش پاشەکەوت و پشتڕاست کرایەوە.")
    return true
   }catch(error){console.error("Permanent form template save exception:",error);setTemplateStatus("پاشەکەوتکردنی گشتی سەرکەوتوو نەبوو؛ هەڵەیەکی نەچاوەڕوانکراو ڕوویدا.");return false}
  }
  persistQueueRef.current=persistQueueRef.current.catch(()=>false).then(run)
  return persistQueueRef.current
 }
 async function saveAndClose(){
  if(isSavingAll)return
  setIsSavingAll(true)
  markEdited()
  const latest=snapshotRef.current?.()
  const template={fields:ensureCodeFields((latest?.fields||fields).map(field=>field.kind==="data"?({...field,value:""}):({...field}))),footerOptions:Object.assign({showDate:true,showEmployeeNumber:true},latest?.footerOptions||footerOptions),savedAt:new Date().toISOString()}
  lastSavedTemplateRef.current={fields:template.fields.map(field=>({...field})),footerOptions:{...template.footerOptions}}
  snapshotRef.current=()=>({fields:template.fields.map(field=>({...field})),footerOptions:{...template.footerOptions}})
  try{
   const saved=await persistTemplate(template)
   if(saved){onTemplateSaved(template);onFinishSave()}
  }finally{setIsSavingAll(false)}
 }
 function reset(){markEdited();const next=defaults();setFields(next);setActive("");setSelectedIds([])}
 function pointerDown(e:ReactPointerEvent<HTMLElement>,f:DesignerField,resize=""){const field=e.currentTarget.closest<HTMLElement>(".pfd-field");const sheet=field?.parentElement as HTMLDivElement|null;if(!field||!sheet)return;e.preventDefault();e.stopPropagation();sheet.focus();let ids=selectedIds;if(e.ctrlKey||e.metaKey||e.shiftKey){ids=ids.includes(f.id)?ids.filter(id=>id!==f.id):[...ids,f.id];setSelectedIds(ids);setActive(f.id);return}if(f.groupId&&!resize){ids=fields.filter(item=>item.groupId===f.groupId).map(item=>item.id);setSelectedIds(ids)}else if(!ids.includes(f.id)){ids=[f.id];setSelectedIds(ids)}setActive(f.id);const members=resize?[{id:f.id,x:f.x,y:f.y}]:fields.filter(item=>ids.includes(item.id)).map(item=>({id:item.id,x:item.x,y:item.y}));dragRef.current={id:f.id,resize,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,x:f.x,y:f.y,w:f.w,h:f.h,members};try{sheet.setPointerCapture(e.pointerId)}catch{}}
 function pointerMove(e:ReactPointerEvent<HTMLDivElement>){const selection=selectionRef.current;if(selection&&selection.pointerId===e.pointerId){const left=Math.min(selection.startX,e.clientX),top=Math.min(selection.startY,e.clientY),right=Math.max(selection.startX,e.clientX),bottom=Math.max(selection.startY,e.clientY);const rect=selection.rect;setSelectionBox({left:(left-rect.left)/rect.width*210,top:(top-rect.top)/rect.height*297,width:(right-left)/rect.width*210,height:(bottom-top)/rect.height*297});return}const drag=dragRef.current;if(!drag||drag.pointerId!==e.pointerId)return;const dx=(e.clientX-drag.startX)/3.7795,dy=(e.clientY-drag.startY)/3.7795;if(drag.resize){let left=drag.x,top=drag.y,right=drag.x+drag.w,bottom=drag.y+drag.h;const d=drag.resize;if(d==="e")right=drag.x+drag.w+dx;if(d==="w")left=drag.x+dx;if(d==="s")bottom=drag.y+drag.h+dy;if(d==="n")top=drag.y+dy;update(drag.id,{x:left,y:top,w:right-left,h:bottom-top})}else {markEdited();setFields(old=>old.map(f=>{const member=drag.members.find(m=>m.id===f.id);return member?{...f,x:member.x+dx,y:member.y+dy}:f}))}}
 function pointerEnd(e:ReactPointerEvent<HTMLDivElement>){const selection=selectionRef.current;if(selection&&selection.pointerId===e.pointerId){const dx=Math.abs(e.clientX-selection.startX),dy=Math.abs(e.clientY-selection.startY);if(dx>4||dy>4){const left=Math.min(selection.startX,e.clientX),right=Math.max(selection.startX,e.clientX),top=Math.min(selection.startY,e.clientY),bottom=Math.max(selection.startY,e.clientY);const ids=Array.from(selection.sheet.querySelectorAll<HTMLElement>(".pfd-field")).filter(el=>{const r=el.getBoundingClientRect();return r.right>=left&&r.left<=right&&r.bottom>=top&&r.top<=bottom}).map(el=>el.dataset.fieldId||"").filter(Boolean);setSelectedIds(ids);setActive(ids[0]||"")}else{setSelectedIds([]);setActive("")}selectionRef.current=null;setSelectionBox(null);return}if(dragRef.current?.pointerId===e.pointerId)dragRef.current=null}
 function clearSelection(e:ReactPointerEvent<HTMLDivElement>){if(e.target===e.currentTarget){e.preventDefault();dragRef.current=null;const rect=e.currentTarget.getBoundingClientRect();selectionRef.current={pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,sheet:e.currentTarget,rect};setSelectionBox({left:(e.clientX-rect.left)/rect.width*210,top:(e.clientY-rect.top)/rect.height*297,width:0,height:0});try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}}}
 function groupSelection(){if(selectedIds.length<2)return;markEdited();const groupId="group_"+Date.now();setFields(old=>old.map(f=>selectedIds.includes(f.id)?{...f,groupId}:f))}
 function ungroupSelection(){markEdited();const groups=new Set(fields.filter(f=>selectedIds.includes(f.id)&&f.groupId).map(f=>f.groupId));if(!groups.size)return;setFields(old=>old.map(f=>groups.has(f.groupId)?({...f,groupId:undefined}):f))}
 function arrangeSelection(toFront:boolean){if(!selectedIds.length)return;markEdited();const groups=new Set(fields.filter(f=>selectedIds.includes(f.id)&&f.groupId).map(f=>f.groupId));const ids=new Set(fields.filter(f=>selectedIds.includes(f.id)||!!f.groupId&&groups.has(f.groupId)).map(f=>f.id));setFields(old=>{const picked=old.filter(f=>ids.has(f.id));const rest=old.filter(f=>!ids.has(f.id));return toFront?[...rest,...picked]:[...picked,...rest]})}
 function copySelection(){const picked=fields.filter(f=>selectedIds.includes(f.id));if(picked.length)setClipboard(picked.map(f=>({...f})))}
 function cutSelection(){const picked=fields.filter(f=>selectedIds.includes(f.id));if(!picked.length)return;markEdited();setClipboard(picked.map(f=>({...f})));setFields(old=>old.flatMap(f=>selectedIds.includes(f.id)?(f.kind==="data"?[{...f,visible:false}]:[]):[f]));setSelectedIds([]);setActive("")}
 function pasteSelection(){const source=clipboard;if(!source.length)return;markEdited();const stamp=Date.now();const groupMap=new Map<string,string>();const pasted=source.map((f,i)=>{const id=f.id+"_"+stamp+"_"+i;let groupId=f.groupId;if(groupId){if(!groupMap.has(groupId))groupMap.set(groupId,groupId+"_"+stamp);groupId=groupMap.get(groupId)}return {...f,id,groupId,x:f.x+5,y:f.y+5}});setFields(old=>[...old,...pasted]);const ids=pasted.map(f=>f.id);setSelectedIds(ids);setActive(ids[0]||"")}
 function keyMove(e:React.KeyboardEvent<HTMLDivElement>){if(!current||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;e.preventDefault();e.stopPropagation();const step=e.ctrlKey||e.metaKey?0.1:e.shiftKey?5:1;const dx=e.key==="ArrowRight"?step:e.key==="ArrowLeft"?-step:0;const dy=e.key==="ArrowDown"?step:e.key==="ArrowUp"?-step:0;const ids=new Set(selectedIds.includes(current.id)?selectedIds:current.groupId?fields.filter(f=>f.groupId===current.groupId).map(f=>f.id):[current.id]);markEdited();setFields(old=>old.map(f=>ids.has(f.id)?({...f,x:Math.round((f.x+dx)*100)/100,y:Math.round((f.y+dy)*100)/100}):f))}
 function removeCurrent(){if(!current)return;if(current.kind==="data")update(current.id,{visible:false});else {markEdited();setFields(old=>old.filter(f=>f.id!==current.id))};setActive("");setSelectedIds([])}
 function selectField(id:string){setActive(id);const el=document.querySelector<HTMLElement>(".pfd-field.selected");if(el){const handles=el.querySelectorAll<HTMLElement>(".pfd-handle");handles.forEach(h=>h.style.display="block")}}
 function copyColor(v:string){void navigator.clipboard?.writeText(v)}
 function applyToSelection(patch:Partial<DesignerField>){const ids=new Set(selectedIds.length?selectedIds:current?[current.id]:[]);if(!ids.size)return;markEdited();setFields(old=>old.map(f=>ids.has(f.id)?({...f,...patch}):f))}
  function applyFormatting(patch:Partial<DesignerField>){applyToSelection(patch)}
 function colorPicker(label:string,key:"color"|"background"|"borderColor"){return <div className="pfd-color-group"><label>{label}</label><div className="pfd-color-grid">{DESIGN_COLORS.map(c=><button type="button" key={c} title={c} aria-label={c} style={{background:c}} onClick={()=>applyFormatting({[key]:c})}/>)}</div><div className="pfd-color-code"><input value={current?.[key]||"#000000"} onChange={e=>applyFormatting({[key]:e.target.value})}/><button type="button" onClick={()=>current&&copyColor(current[key])}>کۆپی کۆد</button><input aria-label="هەڵبژاردنی وردی ڕەنگ" type="color" value={current?.[key]||"#000000"} onChange={e=>applyFormatting({[key]:e.target.value})}/></div></div>}
 return <div className={"pfd-workspace "+(readOnly?"pfd-readonly-workspace":"")} dir="rtl">
  {!readOnly && <aside className="pfd-tools">
   <h3>ئامرازەکانی دیزاین (وەک Word)</h3><p>یەک جار قاڵبەکە دیزاین بکە؛ هەمان قاڵب بۆ هەموو فەرمانبەران بەکاردێت.</p>
   <div className="pfd-tool-actions"><div className="pfd-arrange-actions"><div className="pfd-edit-actions"><button type="button" title="Cut" aria-label="Cut" disabled={!selectedIds.length} onClick={cutSelection}><Scissors size={18}/></button><button type="button" title="Copy" aria-label="Copy" disabled={!selectedIds.length} onClick={copySelection}><Copy size={18}/></button><button type="button" title="Paste" aria-label="Paste" disabled={!clipboard.length} onClick={pasteSelection}><ClipboardPaste size={18}/></button></div><button type="button" disabled={selectedIds.length<2} onClick={groupSelection}>Group</button><button type="button" disabled={!fields.some(f=>selectedIds.includes(f.id)&&f.groupId)} onClick={ungroupSelection}>Ungroup</button><button type="button" disabled={selectedIds.length===0} onClick={()=>arrangeSelection(true)}>Bring to front</button><button type="button" disabled={selectedIds.length===0} onClick={()=>arrangeSelection(false)}>Send to back</button></div>
    <button onClick={()=>addElement("text")}>＋ خانەی دەق</button><button onClick={()=>addElement("shape")}>＋ شێوە</button><button onClick={()=>addElement("line")}>＋ هێڵ</button><button onClick={()=>addElement("qr")}>＋ کۆدی QR</button><button onClick={()=>addElement("barcode")}>＋ بارکۆد</button>
   </div>
   <div className="pfd-palette">{fields.filter(f=>f.kind==="data").map(f=><button type="button" key={f.id} className={f.visible?"on":""} onClick={()=>{if(!f.visible)update(f.id,{visible:true});setActive(f.id)}}>{f.visible?"✓ ":"＋ "}{f.label}</button>)}</div>
   {current&&<div className="pfd-properties">
    <h4>دەستکاری: {current.label}</h4>
    <label>ناوی خانە / سەردێڕ</label><input value={current.label} onChange={e=>update(current.id,{label:e.target.value})}/>
    {(current.kind==="text")&&<><label>دەقی ناو خانە</label><textarea value={current.value} onChange={e=>update(current.id,{value:e.target.value})}/></>}{current.kind==="barcode"&&<><label>سەرچاوەی بارکۆد</label><select value={current.value||"biometric"} onChange={e=>update(current.id,{value:e.target.value})}><option value="biometric">کۆدی بایۆمێتری</option><option value="upn">کۆدی UPN</option></select></>}
    {current.kind==="data"&&<label className="pfd-check"><input type="checkbox" checked={current.showLabel} onChange={e=>update(current.id,{showLabel:e.target.checked})}/> پیشاندانی سەردێڕ</label>}
    <label>شوێنی X (mm)</label><DesignerNumberInput value={current.x} step={0.1} onChange={x=>update(current.id,{x})}/>
    <label>شوێنی Y (mm)</label><DesignerNumberInput value={current.y} step={0.1} onChange={y=>update(current.id,{y})}/>
    <label>پانی (mm)</label><DesignerNumberInput value={current.w} step={0.1} onChange={w=>update(current.id,{w})}/>
    <label>بەرزی (mm)</label><DesignerNumberInput value={current.h} step={0.1} onChange={h=>update(current.id,{h})}/>
    <label>قەبارەی فۆنت (px)</label><DesignerNumberInput value={current.size} step={0.5} onChange={size=>applyFormatting({size})}/>
    <label>جۆری فۆنت</label><select value={current.fontFamily} onChange={e=>applyFormatting({fontFamily:e.target.value})}>{DESIGN_FONTS.map(font=><option key={font} value={font}>{font}</option>)}</select>
    <div className="pfd-format-tools" role="group" aria-label="Formatting"><button type="button" title="Bold" aria-label="Bold" className={current.bold?"active":""} aria-pressed={current.bold} onClick={()=>applyFormatting({bold:!current.bold})}><Bold size={18}/></button><button type="button" title="Italic" aria-label="Italic" className={current.italic?"active":""} aria-pressed={current.italic} onClick={()=>applyFormatting({italic:!current.italic})}><Italic size={18}/></button><button type="button" title="Underline" aria-label="Underline" className={current.underline?"active":""} aria-pressed={current.underline} onClick={()=>applyFormatting({underline:!current.underline})}><Underline size={18}/></button></div>
    <label>ئاراستەی نووسین</label><select value={current.verticalAlign==="top"||current.verticalAlign==="bottom"?current.verticalAlign:current.align} onChange={e=>{const value=e.target.value;if(value==="top"||value==="bottom")applyFormatting({verticalAlign:value});else applyFormatting({align:value as DesignerField["align"],verticalAlign:"middle"})}}><option value="right">ڕاست</option><option value="center">ناوەڕاست</option><option value="left">چەپ</option><option value="top">سەرەوە</option><option value="bottom">خوارەوە</option></select>
    <div className="pfd-line-fill-tools" role="group" aria-label="No Line and No Fill"><button type="button" className={current.noLine?"active":""} aria-pressed={!!current.noLine} onClick={()=>applyToSelection({noLine:!current.noLine})}>No Line</button><button type="button" className={current.noFill?"active":""} aria-pressed={!!current.noFill} onClick={()=>applyToSelection({noFill:!current.noFill})}>No Fill</button></div>{colorPicker("ڕەنگی پاشبنەما","background")}
    {colorPicker("ڕەنگی هێڵ","borderColor")}{(current.kind==="shape"||current.kind==="text")&&<><label>جۆری شێوە</label><select value={current.shapeStyle} onChange={e=>applyFormatting({shapeStyle:e.target.value as DesignerField["shapeStyle"]})}><option value="rectangle">چوارگۆشە</option><option value="rounded">چوارگۆشەی گۆشەخڕ</option><option value="ellipse">بازنە / هێلکەیی</option></select></>}<label>پانی هێڵ / چوارچێوە (px)</label><DesignerNumberInput value={current.borderWidth} step={0.25} onChange={borderWidth=>applyFormatting({borderWidth})}/>{(current.kind==="line"||current.kind==="shape"||current.kind==="text")&&<><label>شێوازی چوارچێوە / هێڵ</label><select value={current.lineStyle} onChange={e=>applyFormatting({lineStyle:e.target.value as DesignerField["lineStyle"]})}><option value="solid">هێڵی بەردەوام ــــــــــــــ</option><option value="dashed">هێڵی پچڕپچڕ -------</option><option value="dotted">هێڵی خاڵی ............</option><option value="double">هێڵی دووانە ═══════</option><option value="groove">هێڵی شیاراو (Groove)</option><option value="ridge">هێڵی بەرزکراو (Ridge)</option><option value="inset">چوارچێوەی ناوچوو (Inset)</option><option value="outset">چوارچێوەی دەرچوو (Outset)</option></select></>}
    {colorPicker("ڕەنگی نووسین","color")}
    <button className="pfd-remove" onClick={removeCurrent}>{current.kind==="data"?"شاردنەوەی خانە":"سڕینەوەی بەش"}</button>
   </div>}
   <div className="pfd-save-dock">
    <div className="pfd-properties pfd-footer-options"><h4>ڕێکخستنی ژمارە و بەرواری خوارەوە</h4><label className="pfd-check"><input type="checkbox" checked={footerOptions.showDate} onChange={e=>{markEdited();setFooterOptions(old=>({...old,showDate:e.target.checked}))}}/> نیشاندانی بەروار</label><label className="pfd-check"><input type="checkbox" checked={footerOptions.showEmployeeNumber} onChange={e=>{markEdited();setFooterOptions(old=>({...old,showEmployeeNumber:e.target.checked}))}}/> نیشاندانی ژمارەی فەرمانبەر</label></div>
    <div className="pfd-actions"><button className="pfd-save-all" onClick={()=>void saveAndClose()} disabled={isSavingAll}>{isSavingAll?"تکایە چاوەڕێ بکە، فۆرمەکە پاشەکەوت دەکرێت...":"✓ پاشەکەوتی گشتی و کردنە فۆرمەکە بە قاڵبی بنەڕەتی"}</button><button onClick={()=>window.print()}>چاپکردن / PDF</button><button onClick={reset}>گەڕاندنەوەی قاڵبی سەرەتایی</button><p className="pfd-template-status" role="status">{templateStatus}</p></div>
   </div>
  </aside>}
  <div className="pfd-canvas">
  {!readOnly && <div className="pfd-top-scroll" ref={topScrollRef} onScroll={syncStageScroll} aria-label="سکرۆڵی ئاسۆیی سەرەوە"><div className="pfd-top-scroll-inner"/></div>}
  <div className="pfd-stage" ref={stageScrollRef} onScroll={syncTopScroll}><div className="pfd-sheet" tabIndex={readOnly?-1:0} onPointerDown={readOnly?undefined:clearSelection} onKeyDown={readOnly?undefined:keyMove} onPointerMove={readOnly?undefined:pointerMove} onPointerUp={readOnly?undefined:pointerEnd} onPointerCancel={readOnly?undefined:pointerEnd}>
   {!readOnly&&selectionBox&&<div className="pfd-selection-box" style={{left:selectionBox.left+"mm",top:selectionBox.top+"mm",width:selectionBox.width+"mm",height:selectionBox.height+"mm"}}/>}
   
   {fields.filter(f=>f.visible).map(f=><div key={f.id} data-kind={f.kind} onPointerDown={readOnly?undefined:e=>{if(!(e.target as HTMLElement).closest("[data-resize]"))pointerDown(e,f)}} data-field-id={f.id} className={"pfd-field "+(!readOnly&&selectedIds.includes(f.id)?"selected":"")+(f.groupId?" grouped":"")} style={{left:f.x+"mm",top:f.y+"mm",width:f.w+"mm",height:f.h+"mm",fontSize:f.size+"px",fontFamily:f.fontFamily,color:f.color,background:f.kind==="line"||f.noFill?"transparent":f.background,borderColor:f.borderColor,borderWidth:f.kind==="line"||f.noLine?"0":f.borderWidth+"px",border:f.noLine?"none":undefined,borderTop:f.noLine?"none":f.kind==="line"?Math.max(f.borderWidth,f.lineStyle==="double"?3:f.borderWidth)+"px "+f.lineStyle+" "+f.borderColor:undefined,borderStyle:f.noLine?"none":f.lineStyle,boxShadow:"none",textAlign:f.align,justifyContent:f.verticalAlign==="top"?"flex-start":f.verticalAlign==="bottom"?"flex-end":"center",fontWeight:f.bold?800:400,fontStyle:f.italic?"italic":"normal",textDecoration:f.underline?"underline":"none",borderRadius:f.kind==="shape"?(f.shapeStyle==="ellipse"?"50%":f.shapeStyle==="rounded"?"12px":"0"):"0"}}>
    {f.kind==="qr"?<>{qrSvg&&<span className="pfd-qr-content"><img src={qrSvg} alt="کۆدی QR ـ زانیاری فەرمانبەر"/></span>}<strong>{f.label}</strong></>:f.kind==="barcode"?<><svg className="pfd-barcode" data-barcode-value={f.value==="upn"?upn:biometric} aria-label={f.label}/><strong>{f.label}</strong></>:f.kind==="line"?null:f.kind==="shape"?null:<>{f.showLabel&&f.kind==="data"&&<strong>{f.label}</strong>}<span>{f.kind==="text"?f.value:f.value||"—"}</span></>}
    {!readOnly&&(["n","e","s","w"] as const).map(direction=><i key={direction} data-resize={direction} onPointerDown={e=>pointerDown(e,f,direction)} className={"pfd-handle pfd-handle-"+direction} title="گۆڕینی قەبارە"/>)}
   </div>)}

  </div></div>
  </div>
 </div>
}

function PermanentFormTemplateView({initialTemplate,employee,department,display,biometric,upn,qrSvg,employeeIndex,totalEmployees}:{initialTemplate:{fields:DesignerField[];footerOptions:{showDate:boolean;showEmployeeNumber:boolean}}|null;employee:Row;department:string;display:(key:string)=>string;biometric:string;upn:string;qrSvg:string;employeeIndex:number;totalEmployees:number}) {
 const storageKey="milakat-permanent-form-layout-v2"
 const [fields,setFields]=useState<DesignerField[]|null>(()=>initialTemplate?ensureCodeFields(initialTemplate.fields):null)
  const [footerOptions,setFooterOptions]=useState({showDate:true,showEmployeeNumber:true})
 const barcodeRoot=useRef<HTMLDivElement|null>(null)
 useEffect(()=>{
  let mounted=true
  if(initialTemplate){setFields(ensureCodeFields(initialTemplate.fields));setFooterOptions({...{showDate:true,showEmployeeNumber:true},...initialTemplate.footerOptions});return()=>{mounted=false}}
   let localFields:DesignerField[]|null=null
  let localOptions:any=null
  try{const raw=JSON.parse(localStorage.getItem(storageKey)||"null");const candidate=Array.isArray(raw)?raw:raw?.fields;if(Array.isArray(candidate))localFields=candidate as DesignerField[];if(raw?.footerOptions)localOptions=raw.footerOptions}catch{}
  ;(async()=>{
   if(supabase){
    const {data,error}=await supabase.from("permanent_employee_form_templates").select("fields,footer_options").eq("id",storageKey).maybeSingle()
    if(!mounted)return
    if(!error&&Array.isArray(data?.fields)){
     const normalized=ensureCodeFields(data.fields as DesignerField[])
     setFields(normalized)
     const options=(data as any).footer_options||{showDate:true,showEmployeeNumber:true}
     setFooterOptions({...{showDate:true,showEmployeeNumber:true},...options})
     try{localStorage.setItem(storageKey,JSON.stringify({fields:normalized,footerOptions:options}))}catch{}
     return
    }
   }
   if(!mounted)return
   if(localFields){setFields(ensureCodeFields(localFields));if(localOptions)setFooterOptions({...{showDate:true,showEmployeeNumber:true},...localOptions});return}
   setFields(ensureCodeFields(DESIGN_FIELDS.map(([id,label,key],i)=>({id,kind:"data" as const,label,value:"",x:8+(i%2)*96,y:26+Math.floor(i/2)*19,w:90,h:16,size:10,visible:i<16,color:"#172b3d",background:"#ffffff",borderColor:"#9aa9b5",borderWidth:1,lineStyle:"solid" as const,bold:true,italic:false,underline:false,fontFamily:"Noto Naskh Arabic",shapeStyle:"rectangle" as const,align:"right" as const,showLabel:true}))))
  })()
  return()=>{mounted=false}
 },[initialTemplate])
 useEffect(()=>{
  if(!barcodeRoot.current)return
  barcodeRoot.current.querySelectorAll<SVGSVGElement>(".pfd-barcode").forEach(svg=>{
   const source=svg.dataset.barcodeSource||"biometric"
   const value=source==="upn"?upn:biometric
   svg.innerHTML=""
   if(!value.trim())return
   try{JsBarcode(svg,value,{format:"CODE128",displayValue:true,fontSize:11,textMargin:2,margin:3,height:48,width:1.8,background:"#ffffff",lineColor:"#102536"})}catch{svg.innerHTML=""}
  })
 },[fields,biometric,upn])
 const valueFor=(f:DesignerField)=>{
  if(f.kind!=="data")return f.value
  if(f.id==="full_name")return employeeName(employee)
  if(f.id==="department")return department
  if(f.id==="employee_no")return String(employee.employee_no||employee.form_data?.employee_no||"")
  if(f.id==="main_code")return String(employee.main_code||employee.form_data?.main_code||"")
  if(f.id==="biometric_code")return biometric
  if(f.id==="upn")return upn
  if(f.id==="footer_date")return KurdishPrintDate()
  if(f.id==="footer_employee_number")return employeeIndex>0?`فەرمانبەری ژمارە: ${employeeIndex} لە کۆی ${totalEmployees}`:"قاڵبی بنەڕەتی"
  return display(f.id)
 }
 if(!fields)return <div className="pfd-readonly-loading">قاڵبی پاشەکەوتکراو بار دەکرێت...</div>
 return <div className="pfd-workspace pfd-readonly-workspace" dir="rtl" ref={barcodeRoot}>
  <div className="pfd-stage"><div className="pfd-sheet">
   {fields.filter(f=>f.visible).map(f=><div key={f.id} data-kind={f.kind} className="pfd-field" style={{position:"absolute",left:f.x+"mm",top:f.y+"mm",width:f.w+"mm",height:f.h+"mm",fontSize:f.size+"px",fontFamily:f.fontFamily,color:f.color,background:f.kind==="line"||f.noFill?"transparent":f.background,borderColor:f.borderColor,borderWidth:f.kind==="line"||f.noLine?"0":f.borderWidth+"px",border:f.noLine?"none":undefined,borderTop:f.noLine?"none":f.kind==="line"?Math.max(f.borderWidth,f.lineStyle==="double"?3:f.borderWidth)+"px "+f.lineStyle+" "+f.borderColor:undefined,borderStyle:f.noLine?"none":f.lineStyle,textAlign:f.align,justifyContent:f.verticalAlign==="top"?"flex-start":f.verticalAlign==="bottom"?"flex-end":"center",fontWeight:f.bold?800:400,fontStyle:f.italic?"italic":"normal",textDecoration:f.underline?"underline":"none",borderRadius:f.kind==="shape"?(f.shapeStyle==="ellipse"?"50%":f.shapeStyle==="rounded"?"12px":"0"):"0"}}>
    {f.kind==="qr"?<>{qrSvg&&<span className="pfd-qr-content"><img src={qrSvg} alt="کۆدی QR ـ زانیاری فەرمانبەر"/></span>}<strong>{f.label}</strong></>:f.kind==="barcode"?<><svg className="pfd-barcode" data-barcode-source={f.value==="upn"?"upn":"biometric"} aria-label={f.label}/><strong>{f.label}</strong></>:f.kind==="line"||f.kind==="shape"?null:<>{f.showLabel&&f.kind==="data"&&<strong>{f.label}</strong>}<span>{f.kind==="text"?f.value:valueFor(f)||"—"}</span></>}
   </div>)}

  </div></div>
 </div>
}

