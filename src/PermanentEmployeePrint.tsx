import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Printer, Eraser, RefreshCw } from 'lucide-react'
import JsBarcode from 'jsbarcode'
import QRCode from 'qrcode'
import { supabase } from './lib/supabase'

type Row = Record<string, any>
const arabicDigits = (value: any) => String(value ?? '').replace(/[٠-٩۰-۹]/g, d => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10))
const latinDigits = (value: string) => String(value ?? '').replace(/[٠-٩۰-۹]/g, d => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10))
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
const dateToUi = (value: any) => normalizeDateValue(String(value ?? '').slice(0, 10).replace(/-/g, '/'))
const employeeName = (r: Row) => ['first_name', 'second_name', 'third_name', 'fourth_name'].map(key => r[key] || r.form_data?.[key] || '').filter(Boolean).join(' ') || r.full_name || r.form_data?.full_name || ''
const fieldValue = (r: Row | null, key: string) => r ? (r[key] || r.form_data?.[key] || '') : ''

export default function PermanentEmployeePrint() {
  const [employees, setEmployees] = useState<Row[]>([])
  const [departments, setDepartments] = useState<Row[]>([])
  const [search, setSearch] = useState('')
  const [searched, setSearched] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const searchRef = useRef<HTMLInputElement | null>(null)
  const biometricRef = useRef<SVGSVGElement | null>(null)
  const upnRef = useRef<SVGSVGElement | null>(null)
  const qrRef = useRef<HTMLCanvasElement | null>(null)

  async function loadEmployees() {
    if (!supabase) {
      setError('پەیوەندی بە داتابەیس ئامادە نییە.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    const [employeeResult, departmentResult, detailResult] = await Promise.all([
      supabase.from('employees').select('*').eq('employment_type', 'permanent').eq('milak_type', 'هەمیشەیی').neq('status', 'inactive').order('employee_no', { ascending: true }).limit(2000),
      supabase.from('departments').select('id,main_code,governorate,district,department_name'),
      supabase.from('permanent_employee_details').select('employee_id,grade,stage')
    ])
    if (employeeResult.error || departmentResult.error || detailResult.error) {
      setError('بارکردنی زانیاریی فەرمانبەرانی هەمیشەیی سەرکەوتوو نەبوو. تکایە پەیوەندی داتابەیس بپشکنە و دووبارە هەوڵ بدە.')
      setEmployees([])
      setDepartments([])
      setLoading(false)
      return
    }
    const gradeByEmployee = new Map((detailResult.data || []).map((row: any) => [row.employee_id, row]))
    const activeEmployees = (employeeResult.data || [])
      .filter((row: Row) => !String(row.employee_no ?? '').startsWith('__archived__') && !String(row.employee_no ?? '').startsWith('inactive-'))
      .map((row: Row) => ({ ...row, ...(gradeByEmployee.get(row.id) || {}) }))
    setEmployees(activeEmployees)
    setDepartments(departmentResult.data || [])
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
  const displayDistrict = department?.district || selected?.district || selected?.form_data?.district || '—'
  const mainCode = department?.main_code || selected?.main_code || selected?.form_data?.main_code || ''
  const display = (key: string) => {
    const value = fieldValue(selected, key)
    if (value === null || value === undefined || value === '') return '—'
    if (key === 'date_of_birth' || key === 'employment_date') return dateToUi(value)
    return String(value)
  }
  const overlayValue = (value: any, left: number, top: number, width: number, height: number) => <div className="pef-overlay-value" style={{ left: `${left + 0.55}mm`, top: `${top + 0.55}mm`, width: `${width - 1.1}mm`, height: `${height - 1.1}mm` }}>{arabicDigits(value || '—')}</div>

  useEffect(() => {
    if (!selected) return
    if (biometricRef.current && biometric) {
      try { JsBarcode(biometricRef.current, biometric, { format: 'CODE128', displayValue: false, margin: 0, height: 48, width: 1.55, background: '#ffffff', lineColor: '#102536' }) }
      catch { if (biometricRef.current) biometricRef.current.innerHTML = '' }
    } else if (biometricRef.current) biometricRef.current.innerHTML = ''
    if (upnRef.current && upn) {
      try { JsBarcode(upnRef.current, upn, { format: 'CODE128', displayValue: false, margin: 0, height: 48, width: 1.55, background: '#ffffff', lineColor: '#102536' }) }
      catch { if (upnRef.current) upnRef.current.innerHTML = '' }
    } else if (upnRef.current) upnRef.current.innerHTML = ''
    if (qrRef.current && qrPayload) {
      QRCode.toCanvas(qrRef.current, qrPayload, { width: 280, margin: 2, errorCorrectionLevel: 'H', color: { dark: '#102536', light: '#ffffff' } })
        .catch(() => setError('دروستکردنی کۆدی QR سەرکەوتوو نەبوو.'))
    }
  }, [selectedId, qrPayload, biometric, upn])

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

  return <section className="panel data-module permanent-employee-print-page western-digits" dir="rtl">
    <div className="permanent-employee-print-controls">
      <div className="panel-head">
        <div><h2>چاپی فۆرمی فەرمانبەری هەمیشەیی</h2><p className="muted">فەرمانبەر هەڵبژێرە؛ تەنها فۆرمی ئەو فەرمانبەرە چاپ دەکرێت.</p></div>
        <button type="button" className="secondary refresh-btn" onClick={() => void loadEmployees()}><RefreshCw size={15}/> نوێکردنەوە</button>
      </div>
      <div className="pef-search-row">
        <div className="searchbox"><Search size={18}/><input ref={searchRef} data-western-digits="true" value={search} onChange={event => { setSearch(arabicDigits(event.target.value)); setSearched(false); setSelectedId(''); setError('') }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); runSearch() } }} placeholder="ژمارەی فەرمانبەر یان ناوی چواری بنووسە..." autoComplete="off"/></div>
        <button type="button" className="primary compact" onClick={runSearch}><Search size={16}/> گەڕان</button>
        <button type="button" className="secondary compact" onClick={clearSearch}><Eraser size={16}/> پاککردنەوە</button>
        <button type="button" className="primary compact pef-print-button" onClick={() => window.print()} disabled={!selected}><Printer size={16}/> چاپکردن</button>
      </div>
      {loading && <p className="muted">چاوەڕێ بکە...</p>}
      {searched && searchMatches.length > 1 && !selected && <div className="pef-results">{searchMatches.slice(0, 80).map(row => <button type="button" key={row.id} onClick={() => chooseEmployee(row.id)}>{arabicDigits(employeeNumber(row))} | {employeeName(row)}</button>)}</div>}
      {error && <p className="error">{error}</p>}
      {selected && <p className="pef-selected-employee">فەرمانبەری هەڵبژێردراو: <strong>{arabicDigits(employeeNumber(selected))} | {employeeName(selected)}</strong></p>}
    </div>

    {selected && <article className="pef-sheet" aria-label="فۆرمی چاپی فەرمانبەری هەمیشەیی">
      <iframe className="pef-pdf-background" title="فۆرمی بنەڕەتی فەرمانبەر" src={`${import.meta.env.BASE_URL}Hamishaiy_Info_Form.pdf#toolbar=0&navpanes=0&scrollbar=0`} />
      <div className="pef-overlay" dir="rtl">
         
        {overlayValue(mainCode, 114.1, 18.7, 21.0, 7.6)}
        {overlayValue(displayDepartment, 44.3, 38.1, 63.8, 8.6)}
        {overlayValue(displayDistrict, 109.2, 38.1, 48.0, 8.6)}
        {overlayValue(display('stage'), 123.5, 57.8, 15.0, 8.4)}
        {overlayValue(display('grade'), 141.1, 57.8, 15.4, 8.4)}
        {overlayValue(display('certificate_year'), 8.3, 76.1, 41.1, 8.5)}
        {overlayValue(display('specialization'), 53.8, 76.1, 54.7, 8.5)}
        {overlayValue(display('certificate'), 109.9, 76.1, 46.0, 8.5)}
        {overlayValue(display('fourth_name'), 5.1, 99.0, 32.6, 9.0)}
        {overlayValue(display('third_name'), 38.4, 99.0, 32.0, 9.0)}
        {overlayValue(display('second_name'), 70.9, 99.0, 32.1, 9.0)}
        {overlayValue(display('first_name'), 103.8, 99.0, 32.7, 9.0)}
        {overlayValue(employeeNumber(selected), 138.1, 99.0, 18.2, 9.0)}
        {overlayValue(display('date_of_birth'), 84.1, 117.3, 47.1, 8.8)}
        {overlayValue(display('gender'), 135.0, 117.3, 20.4, 8.8)}
        {overlayValue(display('employee_address'), 62.6, 137.4, 92.6, 8.7)}
        {overlayValue(display('residence_address'), 24.0, 156.4, 54.8, 8.7)}
        {overlayValue(display('milak_type'), 81.1, 156.4, 34.1, 8.7)}
        {overlayValue(display('employment_date'), 117.0, 156.4, 38.2, 8.7)}
        <div className="pef-overlay-barcode" style={{left:'5.1mm',top:'175.1mm',width:'86.5mm',height:'18.8mm'}}>
          <svg ref={upnRef} aria-label="بارکۆدی UPN"/>
          <b>{arabicDigits(upn) || '—'}</b>
        </div>
        <div className="pef-overlay-barcode" style={{left:'94.8mm',top:'175.1mm',width:'60mm',height:'18.8mm'}}>
          <svg ref={biometricRef} aria-label="بارکۆدی بایۆمێتری"/>
          <b>{arabicDigits(biometric) || '—'}</b>
        </div>
        <div className="pef-overlay-qr" style={{left:'15.7mm',top:'195.8mm',width:'34mm',height:'34mm'}}><canvas ref={qrRef} aria-label="کۆدی QR ی فەرمانبەر"/></div>
        <div className="pef-overlay-qrname" style={{left:'5.1mm',top:'231mm',width:'59.3mm',height:'5.4mm'}}>{arabicDigits(employeeName(selected))}</div>
        <div className="pef-overlay-notes" style={{left:'57.5mm',top:'195.6mm',width:'78mm',height:'17.3mm'}}>{arabicDigits(display('notes') === '—' ? '' : display('notes'))}</div>
      </div>
    </article>}
    {!selected && !loading && !error && <p className="muted pef-empty-state">بۆ پیشاندانی فۆرم، ژمارەی فەرمانبەر یان ناوی چواری بنووسە و گەڕان بکە.</p>}
  </section>
}
