import { useEffect, useMemo, useRef, useState } from 'react'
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
const kurdishMonths = ['کانوونی دووەم','شوبات','ئازار','نیسان','ئایار','حوزەیران','تەممووز','ئاب','ئەیلوول','تشرینی یەکەم','تشرینی دووەم','کانوونی یەکەم']
const kurdishDate = (date = new Date()) => latinDigits(`${date.getDate()}ی ${kurdishMonths[date.getMonth()]} ${date.getFullYear()}`)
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
  const [qrReady, setQrReady] = useState(false)
  const [qrSvg, setQrSvg] = useState('')
  const searchRef = useRef<HTMLInputElement | null>(null)
  const biometricRef = useRef<SVGSVGElement | null>(null)
  const upnRef = useRef<SVGSVGElement | null>(null)
  const qrSvgRef = useRef<HTMLDivElement | null>(null)

  async function loadEmployees() {
    if (!supabase) {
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
      const { data, error: employeeError } = await supabase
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
    const [departmentResult, detailResult] = await Promise.all([
      supabase.from('departments').select('id,main_code,governorate,district,department_name'),
      supabase.from('permanent_employee_details').select('employee_id,grade,stage')
    ])
    const gradeByEmployee = new Map((detailResult.data || []).map((row: any) => [row.employee_id, row]))
    const activeEmployees = employeeRows
      .filter((row: Row) => row.status !== 'inactive' && !String(row.employee_no ?? '').startsWith('__archived__') && !String(row.employee_no ?? '').startsWith('inactive-'))
      .map((row: Row) => ({ ...row, ...(gradeByEmployee.get(row.id) || {}) }))
    setEmployees(activeEmployees)
    setDepartments(departmentResult.data || [])
    if (departmentResult.error) {
      setError('زانیاریی فەرمانگەکان بارنەکرا؛ بەڵام زانیاریی سەرەکیی فەرمانبەرەکان ئامادەیە.')
    } else if (detailResult.error) {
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
        <div><h2>چاپی فۆرمی فەرمانبەری هەمیشەیی</h2><p className="muted">فەرمانبەر هەڵبژێرە؛ فۆرمی تایبەت بە زانیارییەکانی چاپ بکە.</p></div>
        <button type="button" className="secondary refresh-btn" onClick={() => void loadEmployees()}><RefreshCw size={15}/> نوێکردنەوە</button>
      </div>
      <div className="pef-search-row">
        <div className="searchbox"><Search size={18}/><input ref={searchRef} value={latinDigits(search)} onChange={event => { setSearch(latinDigits(event.target.value)); setSearched(false); setSelectedId(''); setError('') }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); runSearch() } }} placeholder="ژمارەی فەرمانبەر یان ناوی چواری بنووسە..." autoComplete="off"/></div>
        <button type="button" className="primary compact" onClick={runSearch}><Search size={16}/> گەڕان</button>
        <button type="button" className="secondary compact" onClick={clearSearch}><Eraser size={16}/> پاککردنەوە</button>
        <button type="button" className="primary compact pef-print-button" onClick={() => void printSelectedForm()} disabled={!selected || !qrReady}><Printer size={16}/> چاپکردن</button>
      </div>
      {loading && <p className="muted">چاوەڕێ بکە...</p>}
      {searched && searchMatches.length > 1 && !selected && <div className="pef-results">{searchMatches.slice(0, 80).map(row => <button type="button" key={row.id} onClick={() => chooseEmployee(row.id)}>{arabicDigits(employeeNumber(row))} | {employeeName(row)}</button>)}</div>}
      {error && <p className="error">{error}</p>}
      {selected && <p className="pef-selected-employee">فەرمانبەری هەڵبژێردراو: <strong>{arabicDigits(employeeNumber(selected))} | {employeeName(selected)}</strong>{(!qrReady) && <span> — ئامادەکردنی فۆرمی چاپ...</span>}</p>}
    </div>

    {selected && <article className="pef-modern-sheet" aria-label="فۆرمی چاپی فەرمانبەری هەمیشەیی">
      <header className="pef-document-head">
        <div className="pef-document-mark">م</div>
        <div className="pef-document-institution">
          <span>بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی</span>
          <strong>فۆرمی زانیاریی فەرمانبەری هەمیشەیی</strong>
          <small>بەشی کارگێڕی و میلاكات</small>
        </div>
        <div className="pef-document-number"><small>ژمارەی فەرمانبەر</small><b>{latinDigits(employeeNumber(selected)) || '—'}</b></div>
      </header>

      <section className="pef-identity-band">
        <div className="pef-photo">
          {employeePhoto ? <img src={employeePhoto} alt="وێنەی فەرمانبەر"/> : <span>وێنەی فەرمانبەر</span>}
        </div>
        <div className="pef-identity-main">
          <small>ناوی تەواوی فەرمانبەر</small>
          <strong>{employeeName(selected) || '—'}</strong>
          <div><span>کۆدی سەرەکی: <b>{latinDigits(mainCode || '—')}</b></span><span>فەرمانگە: <b>{displayDepartment}</b></span></div>
        </div>
        <div className="pef-identity-stamp"><span>جۆری میلاک</span><b>{display('milak_type')}</b></div>
      </section>

      <div className="pef-document-body">
        <section className="pef-info-section">
          <h3><i>01</i> زانیاریی کەسی</h3>
          <div className="pef-info-grid pef-info-3">
            <div className="pef-info-field"><label>ناوی یەکەم</label><b>{display('first_name')}</b></div>
            <div className="pef-info-field"><label>ناوی دووەم</label><b>{display('second_name')}</b></div>
            <div className="pef-info-field"><label>ناوی سێیەم</label><b>{display('third_name')}</b></div>
            <div className="pef-info-field"><label>ناوی چوارەم</label><b>{display('fourth_name')}</b></div>
            <div className="pef-info-field"><label>ڕەگەز</label><b>{display('gender')}</b></div>
            <div className="pef-info-field"><label>بەرواری لەدایکبوون</label><b>{latinDigits(display('date_of_birth'))}</b></div>
            <div className="pef-info-field pef-info-wide"><label>ناونیشانی فەرمانبەرێتی</label><b>{display('employee_address')}</b></div>
            <div className="pef-info-field pef-info-wide"><label>شوێنی نیشتەجێبوون</label><b>{display('residence_address')}</b></div>
          </div>
        </section>

        <section className="pef-info-section">
          <h3><i>02</i> زانیاریی دامەزراندن و خوێندن</h3>
          <div className="pef-info-grid pef-info-3">
            <div className="pef-info-field"><label>ناوی قەزا</label><b>{displayDistrict}</b></div>
            <div className="pef-info-field"><label>بەرواری دامەزراندن</label><b>{latinDigits(display('employment_date'))}</b></div>
            <div className="pef-info-field"><label>جۆری میلاک</label><b>{display('milak_type')}</b></div>
            <div className="pef-info-field"><label>بڕوانامە</label><b>{display('certificate')}</b></div>
            <div className="pef-info-field"><label>پسپۆڕی</label><b>{display('specialization')}</b></div>
            <div className="pef-info-field"><label>ساڵی بەدەستهێنان</label><b>{latinDigits(display('certificate_year'))}</b></div>
            <div className="pef-info-field"><label>پلە</label><b>{latinDigits(display('grade'))}</b></div>
            <div className="pef-info-field"><label>قۆناغ</label><b>{latinDigits(display('stage'))}</b></div>
            <div className="pef-info-field"><label>ناوی فەرمانگە</label><b>{displayDepartment}</b></div>
          </div>
        </section>

        <section className="pef-info-section pef-codes-section">
          <h3><i>03</i> ناسنامە و کۆدەکان</h3>
          <div className="pef-code-grid">
            <div className="pef-code-panel"><label>کۆدی بایۆمێتری</label><svg ref={biometricRef} aria-label="بارکۆدی بایۆمێتری"/><b>{latinDigits(biometric) || '—'}</b></div>
            <div className="pef-code-panel"><label>کۆدی UPN</label><svg ref={upnRef} aria-label="بارکۆدی UPN"/><b>{latinDigits(upn) || '—'}</b></div>
            <div className="pef-qr-panel">
              {qrSvg && <div ref={qrSvgRef} className="pef-qr-vector" role="img" aria-label="کۆدی QR ی فەرمانبەر" dangerouslySetInnerHTML={{ __html: qrSvg }}/>}
              <span>کۆدی QR ی زانیاریی فەرمانبەر</span>
            </div>
          </div>
        </section>

        <section className="pef-notes-section">
          <label>تێبینی</label><p>{display('notes')}</p>
        </section>
      </div>

      <footer className="pef-document-footer">
        <div><small>بەرواری چاپ</small><b>{kurdishDate()}</b></div>
        <div className="pef-signature"><small>واژووی سەرپەرشتیاری میلاكات</small><span></span></div>
        <div><small>ژمارەی تۆمار</small><b>{latinDigits(String(employees.findIndex(row => row.id === selected.id) + 1))} / {latinDigits(String(employees.length))}</b></div>
      </footer>
    </article>}
    {!selected && !loading && !error && <p className="muted pef-empty-state">بۆ پیشاندانی فۆرم، ژمارەی فەرمانبەر یان ناوی چواری بنووسە و گەڕان بکە.</p>}
  </section>
}
