import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Printer, Eraser, RefreshCw } from 'lucide-react'
import JsBarcode from 'jsbarcode'
import QRCode from 'qrcode'
import { supabase } from './lib/supabase'

type Row = Record<string, any>
const arabicDigits = (value: any) => String(value ?? '').replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]).replace(/[٠-٩۰-۹]/g, d => d >= '۰' && d <= '۹' ? '٠١٢٣٤٥٦٧٨٩'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)] : d)
const latinDigits = (value: string) => String(value ?? '').replace(/[٠-٩۰-۹]/g, d => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10))
const dateToQr = (value: any) => {
  const raw = String(value ?? '').slice(0, 10).replace(/-/g, '/')
  const parts = raw.split('/')
  return parts.length === 3 ? parts[0] + '/' + parts[1].padStart(2, '0') + '/' + parts[2].padStart(2, '0') : raw
}
const dateToUi = (value: any) => {
  const raw = String(value ?? '').slice(0, 10).replace(/-/g, '/')
  const match = raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/)
  return match ? arabicDigits(match[1] + '/' + match[2].padStart(2, '0') + '/' + match[3].padStart(2, '0')) : arabicDigits(raw)
}
const employeeName = (r: Row) => [r.first_name, r.second_name, r.third_name, r.fourth_name].filter(Boolean).join(' ') || r.full_name || ''
const fieldValue = (r: Row | null, key: string) => r ? (r[key] ?? r.form_data?.[key] ?? '') : ''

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
      supabase.from('employees').select('*').eq('employment_type', 'permanent').neq('status', 'inactive').order('employee_no', { ascending: true }).limit(2000),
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
    const q = latinDigits(search.trim()).toLocaleLowerCase()
    if (!q) return []
    if (/^\d+$/.test(q)) return employees.filter(row => latinDigits(String(row.employee_no ?? '')).trim() === q)
    return employees.filter(row => employeeName(row).toLocaleLowerCase().includes(q))
  }, [employees, search])

  const selected = employees.find(row => row.id === selectedId) || null
  const department = selected ? departments.find(row => row.id === selected.department_id) : null
  const departmentName = selected ? (selected.department_name || department?.department_name || selected.form_data?.department_name || '') : ''
  const qrValues: [string, string][] = selected ? [
    ['ناوی چواری فەرمانبەر', employeeName(selected)],
    ['ناونیشانی فەرمانبەری', fieldValue(selected, 'employee_address')],
    ['ڕەگەز', fieldValue(selected, 'gender')],
    ['بەرواری لە دایکبوون', fieldValue(selected, 'date_of_birth') ? dateToQr(fieldValue(selected, 'date_of_birth')) : ''],
    ['بەرواری دامەزراندن', fieldValue(selected, 'employment_date') ? dateToQr(fieldValue(selected, 'employment_date')) : ''],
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
      QRCode.toCanvas(qrRef.current, qrPayload, { width: 300, margin: 2, errorCorrectionLevel: 'H', color: { dark: '#102536', light: '#ffffff' } })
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
      {searched && searchMatches.length > 1 && !selected && <div className="pef-results">{searchMatches.slice(0, 80).map(row => <button type="button" key={row.id} onClick={() => chooseEmployee(row.id)}>{arabicDigits(row.employee_no)} | {employeeName(row)}</button>)}</div>}
      {error && <p className="error">{error}</p>}
      {selected && <p className="pef-selected-employee">فەرمانبەری هەڵبژێردراو: <strong>{arabicDigits(selected.employee_no)} | {employeeName(selected)}</strong></p>}
    </div>

    {selected && <article className="pef-sheet" aria-label="فۆرمی چاپی فەرمانبەری هەمیشەیی">
      <iframe className="pef-pdf-background" title="فۆرمی بنەڕەتی فەرمانبەر" src={`${import.meta.env.BASE_URL}Hamishaiy_Info_Form.pdf#toolbar=0&navpanes=0&scrollbar=0`} />
      <h1>فۆرمی تایبەتمەند بە فەرمانبەرانی بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی - میلاکی هەمیشەیی</h1>
      <div className="pef-top">
        <div className="pef-empty-stamp" aria-label="چێوەی وێنە"></div>
        <div className="pef-main-code"><div className="pef-field"><span>کۆدی سەرەکی</span><b>{arabicDigits(mainCode) || '—'}</b></div></div>
      </div>
      <div className="pef-department-row">
        <div className="pef-field"><span>ناوی فەرمانگە</span><b>{displayDepartment}</b></div>
        <div className="pef-field"><span>ناوی قەزا</span><b>{displayDistrict}</b></div>
      </div>
      <div className="pef-grade-row">
        <div className="pef-field"><span>پلە</span><b>{display('grade')}</b></div>
        <div className="pef-field"><span>قۆناغ</span><b>{display('stage')}</b></div>
      </div>
      <div className="pef-certificate-row">
        <div className="pef-field"><span>ساڵی بەدەستهێنانی بڕوانامە</span><b>{display('certificate_year')}</b></div>
        <div className="pef-field"><span>پسپۆڕی</span><b>{display('specialization')}</b></div>
        <div className="pef-field"><span>بڕوانامە</span><b>{display('certificate')}</b></div>
      </div>
      <div className="pef-name-row">
        <div className="pef-field"><span>ژمارە:</span><b>{arabicDigits(selected.employee_no) || '—'}</b></div>
        <div className="pef-field"><span>ناوی یەکەم</span><b>{display('first_name')}</b></div>
        <div className="pef-field"><span>ناوی دووەم</span><b>{display('second_name')}</b></div>
        <div className="pef-field"><span>ناوی سێیەم</span><b>{display('third_name')}</b></div>
        <div className="pef-field"><span>ناوی چوارەم</span><b>{display('fourth_name')}</b></div>
      </div>
      <div className="pef-birth-row">
        <div className="pef-field"><span>بەرواری لەدایکبوون</span><b>{display('date_of_birth')}</b></div>
        <div className="pef-field"><span>ڕەگەز</span><b>{display('gender')}</b></div>
      </div>
      <div className="pef-address-row"><div className="pef-field"><span>ناونیشانی فەرمانبەرێتی</span><b>{display('employee_address')}</b></div></div>
      <div className="pef-employment-row">
        <div className="pef-field"><span>شوێنی نیشتەجێبوون</span><b>{display('residence_address')}</b></div>
        <div className="pef-field"><span>جۆری میلاک</span><b>{display('milak_type')}</b></div>
        <div className="pef-field"><span>بەرواری دامەزراندن</span><b>{display('employment_date')}</b></div>
      </div>
      <div className="pef-barcode-row">
        <div className="pef-barcode-block"><span>کۆدی UPN</span><div className="pef-barcode-frame"><svg ref={upnRef} aria-label="بارکۆدی UPN"/></div><b>{arabicDigits(upn) || '—'}</b></div>
        <div className="pef-barcode-block"><span>کۆدی بایۆمێتری</span><div className="pef-barcode-frame"><svg ref={biometricRef} aria-label="بارکۆدی بایۆمێتری"/></div><b>{arabicDigits(biometric) || '—'}</b></div>
      </div>
      <div className="pef-qr-notes-row">
        <div className="pef-qr-block"><canvas ref={qrRef} aria-label="کۆدی QR ی فەرمانبەر"/><strong>{employeeName(selected)}</strong></div>
        <div className="pef-notes-block"><span>تێبینی</span><div>{display('notes')}</div></div>
      </div>
      <p className="pef-fixed-note">* تێبینی: ئەم فۆرمە تەنها تایبەتمەندە بە فەرمانبەرانی بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی / میلاکی هەمیشەیی.</p>
      <footer className="pef-footer"><span>پەڕە ١ لە ١</span><strong>Kargery-Milakat-Supervisor-٢٠١٣</strong><span>{arabicDigits(new Date().toLocaleDateString('en-CA').replace(/-/g, '/'))}</span></footer>
    </article>}
    {!selected && !loading && !error && <p className="muted pef-empty-state">بۆ پیشاندانی فۆرم، ژمارەی فەرمانبەر یان ناوی چواری بنووسە و گەڕان بکە.</p>}
  </section>
}
