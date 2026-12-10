import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Search, Printer, Eraser, RefreshCw } from 'lucide-react'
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

export default function PermanentEmployeePrint() {
  const [employees, setEmployees] = useState<Row[]>([])
  const [departments, setDepartments] = useState<Row[]>([])
  const [search, setSearch] = useState('')
  const [searched, setSearched] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [designerOpen, setDesignerOpen] = useState(false)
  const [qrReady, setQrReady] = useState(false)
  const [qrSvg, setQrSvg] = useState('')
  const searchRef = useRef<HTMLInputElement | null>(null)
  const biometricRef = useRef<SVGSVGElement | null>(null)
  const upnRef = useRef<SVGSVGElement | null>(null)
  const qrSvgRef = useRef<HTMLDivElement | null>(null)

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
    const activeEmployees = employeeRows
      .filter((row: Row) => row.status !== 'inactive' && !String(row.employee_no ?? '').startsWith('__archived__') && !String(row.employee_no ?? '').startsWith('inactive-'))
      .map((row: Row) => ({ ...row, ...(gradeByEmployee.get(row.id) || {}) }))
    setEmployees(activeEmployees)
    setDepartments(departmentResult.data || [])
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

  const searchMatches = useMemo(() => {
    const q = latinDigits(search.trim()).replace(/\s+/g, '').toLocaleLowerCase()
    if (!q) return []
    if (/^\d+$/.test(q)) return employees.filter(row => latinDigits(String(row.employee_no ?? row.form_data?.employee_no ?? '')).replace(/\s+/g, '').trim() === q)
    return employees.filter(row => employeeName(row).toLocaleLowerCase().includes(q))
  }, [employees, search])

  const employeeNumber = (row: Row) => row.employee_no || row.form_data?.employee_no || ''
  const selected = employees.find(row => row.id === selectedId) || null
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
  const qrPayload = JSON.stringify(Object.fromEntries(qrValues))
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
      QRCode.toString(qrPayload, { type: 'svg',
        width: 420,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: { dark: '#102536', light: '#ffffff' }
      })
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
    const qrSvgElement = qrSvgRef.current?.querySelector('svg')
    if (!qrSvgElement || !qrSvgElement.querySelector('path, rect')) {
      setError('کۆدی QR لە فۆرمدا ئامادە نییە؛ تکایە فەرمانبەرەکە دووبارە هەڵبژێرە.')
      return
    }
    await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()))
    window.print()
  }

  function runSearch() {
    setSearched(true)
    setSelectedId('')
    const matches = searchMatches
    if (matches.length === 1) setSelectedId(matches[0].id)
    else if (matches.length === 0) setError('هیچ فەرمانبەرێک بەو ژمارە یان ناوە نەدۆزرایەوە.')
    else setError('')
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

  return <section className="panel data-module permanent-employee-print-page" dir="rtl">
    <div className="permanent-employee-print-controls">
      <div className="panel-head">
        <div><h2>چاپی فۆرمی فەرمانبەری هەمیشەیی</h2><p className="muted">فەرمانبەر هەڵبژێرە و فۆرمی زانیارییەکانی چاپ بکە.</p></div>
        <button type="button" className="secondary refresh-btn" onClick={() => void loadEmployees()}><RefreshCw size={15}/> نوێکردنەوە</button>
      </div>
      <div className="pef-search-row">
        <div className="searchbox"><Search size={18}/><input ref={searchRef} value={latinDigits(search)} onChange={event => { setSearch(latinDigits(event.target.value)); setSearched(false); setSelectedId(''); setError('') }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); runSearch() } }} placeholder="ژمارەی فەرمانبەر یان ناوی چواری بنووسە..." autoComplete="off"/></div>
        <button type="button" className="primary compact" onClick={runSearch}><Search size={16}/> گەڕان</button>
        <button type="button" className="secondary compact" onClick={clearSearch}><Eraser size={16}/> پاککردنەوە</button>
        <button type="button" className="secondary compact" onClick={() => setDesignerOpen(v => !v)} disabled={!selected}>{designerOpen ? "گەڕانەوە بۆ فۆرمی ئامادە" : "دیزاینکردنی فۆرم"}</button><button type="button" className="primary compact pef-print-button" onClick={() => void printSelectedForm()} disabled={!selected || !qrReady}><Printer size={16}/> چاپکردن</button>
      </div>
      {loading && <p className="muted">چاوەڕێ بکە...</p>}
      {searched && searchMatches.length > 1 && !selected && <div className="pef-results">{searchMatches.slice(0, 80).map(row => <button type="button" key={row.id} onClick={() => chooseEmployee(row.id)}>{arabicDigits(employeeNumber(row))} | {employeeName(row)}</button>)}</div>}
      {error && <p className="error">{error}</p>}
      {selected && <p className="pef-selected-employee">فەرمانبەری هەڵبژێردراو: <strong>{arabicDigits(employeeNumber(selected))} | {employeeName(selected)}</strong>{(!qrReady) && <span> — ئامادەکردنی فۆرمی چاپ...</span>}</p>}
    </div>

    {selected && designerOpen && <PermanentFormDesigner employee={selected} department={displayDepartment} display={display} qrSvg={qrSvg} biometric={biometric} upn={upn} />}
    {selected && !designerOpen && <article className="pef-modern-sheet" aria-label="فۆرمی زانیاریی فەرمانبەری هەمیشەیی">
      <header className="pef-official-header">
        <div className="pef-official-heading"><strong>حکومەتی هەرێمی کوردستان</strong><strong>بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی</strong><span>بەشی کارگێڕی و میلاكات</span></div>
        <div className="pef-official-title"><h1>فۆرمی زانیاریی فەرمانبەری هەمیشەیی</h1><p>تۆماری زانیاریی کەسی و پیشەیی</p></div>
        <div className="pef-official-meta"><div><span>ژمارەی فەرمانبەر</span><b>{latinDigits(employeeNumber(selected)) || '—'}</b></div><div><span>بەرواری چاپ</span><b>{currentDate()}</b></div></div>
      </header>
      <div className="pef-employee-summary">
        <div className="pef-photo">{employeePhoto ? <img src={employeePhoto} alt="وێنەی فەرمانبەر"/> : <span>وێنە</span>}</div>
        <div className="pef-summary-table">
          <div><label>ناوی تەواوی فەرمانبەر</label><b>{employeeName(selected) || '—'}</b></div><div><label>ناوی فەرمانگە</label><b>{displayDepartment}</b></div>
          <div><label>کۆدی سەرەکی</label><b>{latinDigits(mainCode || '—')}</b></div><div><label>ناوی پارێزگا</label><b>{displayGovernorate}</b></div><div><label>ناوی قەزا</label><b>{displayDistrict}</b></div>
        </div>
      </div>
      <section className="pef-form-section"><h2>یەکەم: زانیاریی کەسی</h2><div className="pef-form-grid three">
        <div><label>ناوی یەکەم</label><b>{display('first_name')}</b></div><div><label>ناوی دووەم</label><b>{display('second_name')}</b></div><div><label>ناوی سێیەم</label><b>{display('third_name')}</b></div>
        <div><label>ناوی چوارەم</label><b>{display('fourth_name')}</b></div><div><label>ڕەگەز</label><b>{display('gender')}</b></div><div><label>بەرواری لەدایکبوون</label><b>{latinDigits(display('date_of_birth'))}</b></div>
        <div className="wide"><label>ناونیشانی فەرمانبەری</label><b>{display('employee_address')}</b></div><div className="wide"><label>شوێنی نیشتەجێبوون</label><b>{display('residence_address')}</b></div>
      </div></section>
      <section className="pef-form-section"><h2>دووەم: زانیاریی دامەزراندن و خوێندن</h2><div className="pef-form-grid three">
        <div><label>بەرواری دامەزراندن</label><b>{latinDigits(display('employment_date'))}</b></div><div><label>جۆری میلاک</label><b>{display('milak_type')}</b></div><div><label>ناوی فەرمانگە</label><b>{displayDepartment}</b></div>
        <div><label>بڕوانامە</label><b>{display('certificate')}</b></div><div><label>پسپۆڕی</label><b>{display('specialization')}</b></div><div><label>ساڵی بەدەستهێنان</label><b>{latinDigits(display('certificate_year'))}</b></div>
        <div><label>پلە</label><b>{latinDigits(display('grade'))}</b></div><div><label>قۆناغ</label><b>{latinDigits(display('stage'))}</b></div><div><label>بڕی مووچە</label><b>{display('salary_amount') === '—' ? '—' : `${latinDigits(display('salary_amount'))} دینار`}</b></div>
      </div></section>
      <section className="pef-form-section pef-codes-section"><h2>سێیەم: کۆدە ناسێنەرەکان</h2><div className="pef-code-grid">
        <div className="pef-code-panel"><label>کۆدی بایۆمێتری</label><svg ref={biometricRef} aria-label="بارکۆدی بایۆمێتری"/><b>{latinDigits(biometric) || '—'}</b></div>
        <div className="pef-code-panel"><label>کۆدی UPN</label><svg ref={upnRef} aria-label="بارکۆدی UPN"/><b>{latinDigits(upn) || '—'}</b></div>
        <div className="pef-qr-panel">{qrSvg && <div ref={qrSvgRef} className="pef-qr-vector" role="img" aria-label="کۆدی QR ی فەرمانبەر" dangerouslySetInnerHTML={{ __html: qrSvg }}/>}<span>کۆدی QR</span></div>
      </div></section>
      <section className="pef-notes-section"><label>تێبینی</label><p>{display('notes')}</p></section>
      <footer className="pef-official-footer">
        <div><span>واژووی سەرپەرشتیاری میلاكات</span><i></i></div><div><span>مۆر</span><i></i></div><div><span>ژمارەی تۆمار</span><b>{latinDigits(String(employees.findIndex(row => row.id === selected.id) + 1))} / {latinDigits(String(employees.length))}</b></div>
      </footer>
    </article>}
    {!selected && !loading && !error && <p className="muted pef-empty-state">بۆ پیشاندانی فۆرم، ژمارەی فەرمانبەر یان ناوی چواری بنووسە و گەڕان بکە.</p>}
  </section>
}



type DesignerField = {
  id:string; kind:"data"|"text"|"qr"; label:string; value:string;
  x:number;y:number;w:number;h:number;size:number;visible:boolean;
  color:string;background:string;borderColor:string;bold:boolean;align:"right"|"center"|"left";showLabel:boolean
}
const DESIGN_FIELDS = [
  ["full_name","ناوی تەواوی فەرمانبەر","full_name"],["main_code","کۆدی سەرەکی","main_code"],["governorate","پارێزگا","governorate"],["district","قەزا","district"],["department","ناوی فەرمانگە","department"],["employee_no","ژمارەی فەرمانبەر","employee_no"],
  ["first_name","ناوی یەکەم","first_name"],["second_name","ناوی دووەم","second_name"],["third_name","ناوی سێیەم","third_name"],["fourth_name","ناوی چوارەم","fourth_name"],["gender","ڕەگەز","gender"],["date_of_birth","بەرواری لەدایکبوون","date_of_birth"],
  ["employee_address","ناونیشانی فەرمانبەری","employee_address"],["residence_address","شوێنی نیشتەجێبوون","residence_address"],["employment_date","بەرواری دامەزراندن","employment_date"],["milak_type","جۆری میلاک","milak_type"],["certificate","بڕوانامە","certificate"],["specialization","پسپۆڕی","specialization"],["certificate_year","ساڵی بڕوانامە","certificate_year"],["grade","پلە","grade"],["stage","قۆناغ","stage"],["salary_amount","بڕی مووچە","salary_amount"],["biometric_code","کۆدی بایۆمێتری","biometric_code"],["upn","کۆدی UPN","upn"],["notes","تێبینی","notes"]
] as const
function PermanentFormDesigner({employee,department,display,qrSvg,biometric,upn}:{employee:Row;department:string;display:(key:string)=>string;qrSvg:string;biometric:string;upn:string}) {
  const storageKey="milakat-permanent-form-layout-v2"
  const makeDefaults=():DesignerField[]=>DESIGN_FIELDS.map(([id,label,key],i)=>({
    id,kind:"data",label,value:id==="full_name"?employeeName(employee):id==="department"?department:id==="main_code"?String(employee.main_code||"—"):id==="employee_no"?String(employee.employee_no||"—"):id==="biometric_code"?biometric||"—":id==="upn"?upn||"—":display(key),
    x:8+(i%2)*96,y:26+Math.floor(i/2)*19,w:90,h:16,size:10,visible:i<16,color:"#172b3d",background:"#ffffff",borderColor:"#9aa9b5",bold:true,align:"right",showLabel:true
  }))
  const [fields,setFields]=useState<DesignerField[]>(()=>{try{const raw=localStorage.getItem(storageKey);if(!raw)return makeDefaults();const parsed=JSON.parse(raw);return Array.isArray(parsed)?parsed:(parsed.fields||makeDefaults())}catch{return makeDefaults()}})
  const [active,setActive]=useState("full_name")
  const [headerTitle,setHeaderTitle]=useState(()=>{try{return JSON.parse(localStorage.getItem(storageKey)||"{}").headerTitle||"فۆرمی زانیاریی فەرمانبەری هەمیشەیی"}catch{return "فۆرمی زانیاریی فەرمانبەری هەمیشەیی"}})
  const [headerOrg,setHeaderOrg]=useState(()=>{try{return JSON.parse(localStorage.getItem(storageKey)||"{}").headerOrg||"بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی"}catch{return "بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی"}})
  const [drag,setDrag]=useState<{id:string;ox:number;oy:number;resize:boolean}|null>(null)
  const current=fields.find(f=>f.id===active)
  useEffect(()=>{setFields(old=>old.map(f=>f.kind==="data"?({...f,value:f.id==="full_name"?employeeName(employee):f.id==="department"?department:f.id==="biometric_code"?biometric:f.id==="upn"?upn:f.id==="employee_no"?String(employee.employee_no||"—"):f.id==="main_code"?String(employee.main_code||"—"):display(f.id)}):f))},[employee.id,department,biometric,upn])
  function update(id:string,patch:Partial<DesignerField>){setFields(old=>old.map(f=>f.id===id?{...f,...patch}:f))}
  function addText(){const id="text_"+Date.now();setFields(old=>[...old,{id,kind:"text",label:"دەقی نوێ",value:"دەقی خۆت لێرە بنووسە",x:35,y:245,w:130,h:15,size:12,visible:true,color:"#172b3d",background:"#ffffff",borderColor:"#9aa9b5",bold:false,align:"center",showLabel:false}]);setActive(id)}
  function addQr(){if(fields.some(f=>f.kind==="qr")){setActive(fields.find(f=>f.kind==="qr")!.id);return}const id="qr_code";setFields(old=>[...old,{id,kind:"qr",label:"کۆدی QR",value:"",x:165,y:258,w:25,h:25,size:9,visible:true,color:"#172b3d",background:"#ffffff",borderColor:"#9aa9b5",bold:false,align:"center",showLabel:true}]);setActive(id)}
  function save(){localStorage.setItem(storageKey,JSON.stringify({fields,headerTitle,headerOrg}));}
  function reset(){localStorage.removeItem(storageKey);setFields(makeDefaults());setHeaderTitle("فۆرمی زانیاریی فەرمانبەری هەمیشەیی");setHeaderOrg("بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی");setActive("full_name")}
  function pointerDown(e:ReactPointerEvent<HTMLDivElement>,f:DesignerField){const sheet=e.currentTarget.parentElement?.getBoundingClientRect();const target=e.currentTarget.getBoundingClientRect();if(!sheet)return;setActive(f.id);setDrag({id:f.id,ox:e.clientX-target.left,oy:e.clientY-target.top,resize:(e.target as HTMLElement).dataset.resize==="yes"});e.currentTarget.setPointerCapture(e.pointerId)}
  function pointerMove(e:ReactPointerEvent<HTMLDivElement>){if(!drag)return;const sheet=e.currentTarget.getBoundingClientRect();const f=fields.find(item=>item.id===drag.id);if(!f)return;if(drag.resize){const w=Math.max(12,Math.min(210-f.x,(e.clientX-sheet.left)/3.7795-f.x));const h=Math.max(8,Math.min(297-f.y,(e.clientY-sheet.top)/3.7795-f.y));update(drag.id,{w,h})}else{const x=Math.max(0,Math.min(210-f.w,(e.clientX-sheet.left-drag.ox)/3.7795));const y=Math.max(0,Math.min(297-f.h,(e.clientY-sheet.top-drag.oy)/3.7795));update(drag.id,{x,y})}}
  function removeCurrent(){if(!current)return;if(current.kind==="data")update(current.id,{visible:false});else setFields(old=>old.filter(f=>f.id!==current.id));setActive("full_name")}
  function changeSavedLayout(){const raw=localStorage.getItem(storageKey);if(!raw)return;try{const parsed=JSON.parse(raw);if(Array.isArray(parsed))setFields(parsed);else{setFields(parsed.fields||makeDefaults());setHeaderTitle(parsed.headerTitle||headerTitle);setHeaderOrg(parsed.headerOrg||headerOrg)}}catch{}}
  return <div className="pfd-workspace" dir="rtl">
    <aside className="pfd-tools">
      <h3>دەستکاری تەواوی فۆرم</h3>
      <p>هەر خانەیەک لە پەڕەکە هەڵبژێرە، یان لە لیستەکەدا دەستکاریی بکە. گۆڕانکارییەکان لە پێشبینینەکەدا دەردەکەون.</p>
      <div className="pfd-tool-actions"><button onClick={addText}>＋ زیادکردنی دەق</button><button onClick={addQr}>＋ زیادکردنی QR</button><button onClick={changeSavedLayout}>بارکردنی دیزاینی پاشەکەوتکراو</button></div>
      <div className="pfd-palette">{fields.filter(f=>f.kind==="data").map(f=><button key={f.id} className={f.visible?"on":""} onClick={()=>{update(f.id,{visible:!f.visible});setActive(f.id)}}>{f.visible?"✓ ":"＋ "}{f.label}</button>)}</div>
      {current&&<div className="pfd-properties">
        <h4>دەستکاری: {current.label}</h4>
        <label>ناوی خانە / سەردێڕ</label><input value={current.label} onChange={e=>update(current.id,{label:e.target.value})}/>
        {current.kind==="text"&&<><label>ناوەڕۆکی دەق</label><textarea value={current.value} onChange={e=>update(current.id,{value:e.target.value})}/></>}
        {current.kind==="data"&&<label className="pfd-check"><input type="checkbox" checked={current.showLabel} onChange={e=>update(current.id,{showLabel:e.target.checked})}/> پیشاندانی سەردێڕ</label>}
        <label>شوێنی ئاسۆیی X: {current.x} mm</label><input type="range" min="0" max={210-current.w} value={current.x} onChange={e=>update(current.id,{x:Number(e.target.value)})}/>
        <label>شوێنی ستوونی Y: {current.y} mm</label><input type="range" min="0" max={297-current.h} value={current.y} onChange={e=>update(current.id,{y:Number(e.target.value)})}/>
        <label>پانی: {current.w} mm</label><input type="range" min="12" max={210-current.x} value={current.w} onChange={e=>update(current.id,{w:Number(e.target.value)})}/>
        <label>بەرزی: {current.h} mm</label><input type="range" min="8" max={297-current.y} value={current.h} onChange={e=>update(current.id,{h:Number(e.target.value)})}/>
        <label>قەبارەی فۆنت: {current.size} px</label><input type="range" min="7" max="30" value={current.size} onChange={e=>update(current.id,{size:Number(e.target.value)})}/>
        <label>ڕەنگی نووسین</label><input type="color" value={current.color} onChange={e=>update(current.id,{color:e.target.value})}/>
        <label>ڕەنگی پاشبنەما</label><input type="color" value={current.background} onChange={e=>update(current.id,{background:e.target.value})}/>
        <label>ڕەنگی چوارچێوە</label><input type="color" value={current.borderColor} onChange={e=>update(current.id,{borderColor:e.target.value})}/>
        <label>ڕێکخستنی نووسین</label><select value={current.align} onChange={e=>update(current.id,{align:e.target.value as DesignerField["align"]})}><option value="right">ڕاست</option><option value="center">ناوەڕاست</option><option value="left">چەپ</option></select>
        <label className="pfd-check"><input type="checkbox" checked={current.bold} onChange={e=>update(current.id,{bold:e.target.checked})}/> نووسینی ئەستوور</label>
        <button className="pfd-remove" onClick={removeCurrent}>{current.kind==="data"?"شاردنەوەی خانە":"سڕینەوەی بەش"}</button>
      </div>}
      <div className="pfd-properties"><h4>سەردێڕی فۆرم</h4><label>ناوی دامەزراوە</label><input value={headerOrg} onChange={e=>setHeaderOrg(e.target.value)}/><label>ناونیشانی فۆرم</label><input value={headerTitle} onChange={e=>setHeaderTitle(e.target.value)}/></div>
      <div className="pfd-actions"><button onClick={save}>پاشەکەوتکردنی دیزاین</button><button onClick={()=>window.print()}>چاپکردن / هەڵگرتن بە PDF</button><button onClick={reset}>گەڕاندنەوەی دیزاینی سەرەتایی</button></div>
    </aside>
    <div className="pfd-stage"><div className="pfd-sheet" onPointerMove={pointerMove} onPointerUp={()=>setDrag(null)} onPointerCancel={()=>setDrag(null)}>
      <header className="pfd-heading"><b>حکومەتی هەرێمی کوردستان</b><b>{headerOrg}</b><h2>{headerTitle}</h2></header>
      {fields.filter(f=>f.visible).map(f=><div key={f.id} onPointerDown={e=>pointerDown(e,f)} className={"pfd-field "+(active===f.id?"selected":"")} style={{left:f.x+"mm",top:f.y+"mm",width:f.w+"mm",height:f.h+"mm",fontSize:f.size+"px",color:f.color,background:f.background,borderColor:f.borderColor,textAlign:f.align,fontWeight:f.bold?800:400}}>
        {f.kind==="qr"?<>{qrSvg&&<span className="pfd-qr-content" dangerouslySetInnerHTML={{__html:qrSvg}}/>}<strong>{f.label}</strong></>:<>{f.showLabel&&f.kind==="data"&&<strong>{f.label}</strong>}<span>{f.kind==="text"?f.value:f.value||"—"}</span></>}
        <i data-resize="yes" title="گۆڕینی قەبارە"/>
      </div>)}
      <footer className="pfd-sign">واژووی سەرپەرشتیاری میلاكات: ____________________　　مۆر: __________</footer>
    </div></div>
  </div>
}
