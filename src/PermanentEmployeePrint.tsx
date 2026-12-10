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
  const [qrDataUrl, setQrDataUrl] = useState('')
  const searchRef = useRef<HTMLInputElement | null>(null)
  const biometricRef = useRef<SVGSVGElement | null>(null)
  const upnRef = useRef<SVGSVGElement | null>(null)
  const qrImageRef = useRef<HTMLImageElement | null>(null)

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
    if (!selected) { setQrReady(false); setQrDataUrl(''); return }
    setQrReady(false)
    setQrDataUrl('')
    if (biometricRef.current && biometric) {
      try { JsBarcode(biometricRef.current, biometric, { format: 'CODE128', displayValue: false, margin: 0, height: 48, width: 1.55, background: '#ffffff', lineColor: '#102536' }) }
      catch { if (biometricRef.current) biometricRef.current.innerHTML = '' }
    } else if (biometricRef.current) biometricRef.current.innerHTML = ''
    if (upnRef.current && upn) {
      try { JsBarcode(upnRef.current, upn, { format: 'CODE128', displayValue: false, margin: 0, height: 48, width: 1.55, background: '#ffffff', lineColor: '#102536' }) }
      catch { if (upnRef.current) upnRef.current.innerHTML = '' }
    } else if (upnRef.current) upnRef.current.innerHTML = ''
    if (qrPayload && qrValues.length > 0) {
      QRCode.toDataURL(qrPayload, {
        width: 420,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: { dark: '#102536', light: '#ffffff' }
      })
        .then(dataUrl => {
          if (!active) return
          setQrDataUrl(dataUrl)
          setQrReady(true)
          setError('')
        })
        .catch(() => {
          if (!active) return
          setQrDataUrl('')
          setQrReady(false)
          setError('دروستکردنی کۆدی QR سەرکەوتوو نەبوو؛ تکایە فەرمانبەرەکە دووبارە هەڵبژێرە.')
        })
    } else {
      setQrDataUrl('')
      setQrReady(false)
    }
    return () => { active = false }
  }, [selectedId, qrPayload, biometric, upn])

  async function printSelectedForm() {
    if (!selected || !qrReady || !qrDataUrl) {
      setError('کۆدی QR هێشتا ئامادە نییە؛ تکایە چاوەڕێ بکە.')
      return
    }

    // React may have updated qrReady before the new <img> ref is attached.
    // Wait for the browser to commit the image before opening the print dialog.
    await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()))
    const qrImage = qrImageRef.current
    if (!qrImage) {
      setError('وێنەی QR لە فۆرمدا نەدۆزرایەوە؛ فەرمانبەرەکە دووبارە هەڵبژێرە.')
      return
    }

    try {
      if (!qrImage.complete || qrImage.naturalWidth === 0) {
        await new Promise<void>((resolve, reject) => {
          qrImage.onload = () => resolve()
          qrImage.onerror = () => reject(new Error('QR image load failed'))
        })
      }
      if (typeof qrImage.decode === 'function') await qrImage.decode()
      if (qrImage.naturalWidth === 0 || qrImage.naturalHeight === 0) {
        throw new Error('QR image has no decoded pixels')
      }
    } catch {
      setError('وێنەی QR ئامادە نییە؛ تکایە دووبارە هەوڵ بدە.')
      return
    }

    // Allow layout and print styles to settle after image decoding.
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
        <div><h2>چاپی فۆرمی فەرمانبەری هەمیشەیی</h2><p className="muted">فەرمانبەر هەڵبژێرە؛ تەنها فۆرمی ئەو فەرمانبەرە چاپ دەکرێت.</p></div>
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
      <header className="pef-modern-header">
        <h1><span>فۆرمی تایبەتمەند بە فەرمانبەرانی</span><span>بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی — میلاکی هەمیشەیی</span></h1>
      </header>

      <div className="pef-modern-content">
      <div className="pef-modern-grid pef-row-3">
        <div className="pef-modern-field"><span>کۆدی سەرەکی</span><b>{latinDigits(mainCode || '—')}</b></div>
        <div className="pef-modern-field pef-district-field">
          <span>ناوی قەزا</span>
          <div className="pef-district-value">
            <b>{displayDistrict}</b>
            <div className="pef-employee-photo-frame">
              {employeePhoto ? <img src={employeePhoto} alt="وێنەی فەرمانبەر"/> : <span>وێنەی فەرمانبەر</span>}
            </div>
          </div>
        </div>
        <div className="pef-modern-field"><span>ناوی فەرمانگە</span><b>{displayDepartment}</b></div>
      </div>

      <div className="pef-modern-grid pef-row-2 pef-row-spaced">
        <div className="pef-modern-field"><span>پلە</span><b>{latinDigits(display('grade'))}</b></div>
        <div className="pef-modern-field"><span>قۆناغ</span><b>{latinDigits(display('stage'))}</b></div>
      </div>

      <div className="pef-modern-grid pef-row-3 pef-row-spaced">
        <div className="pef-modern-field"><span>بڕوانامە</span><b>{display('certificate')}</b></div>
        <div className="pef-modern-field"><span>پسپۆڕی</span><b>{display('specialization')}</b></div>
        <div className="pef-modern-field"><span>ساڵی بەدەستهێنان</span><b>{latinDigits(display('certificate_year'))}</b></div>
      </div>

      <div className="pef-modern-grid pef-row-5 pef-row-spaced">
        <div className="pef-modern-field"><span>ژمارەی فەرمانبەر</span><b>{latinDigits(employeeNumber(selected))}</b></div>
        <div className="pef-modern-field"><span>ناوی یەکەم</span><b>{display('first_name')}</b></div>
        <div className="pef-modern-field"><span>ناوی دووەم</span><b>{display('second_name')}</b></div>
        <div className="pef-modern-field"><span>ناوی سێیەم</span><b>{display('third_name')}</b></div>
        <div className="pef-modern-field"><span>ناوی چوارەم</span><b>{display('fourth_name')}</b></div>
      </div>

      <div className="pef-modern-grid pef-row-2 pef-row-spaced">
        <div className="pef-modern-field"><span>ڕەگەز</span><b>{display('gender')}</b></div>
        <div className="pef-modern-field"><span>بەرواری لەدایکبوون</span><b>{latinDigits(display('date_of_birth'))}</b></div>
      </div>

      <div className="pef-modern-grid pef-row-1 pef-row-spaced">
        <div className="pef-modern-field"><span>ناونیشانی فەرمانبەرێتی</span><b>{display('employee_address')}</b></div>
      </div>

      <div className="pef-modern-grid pef-row-3 pef-row-spaced">
        <div className="pef-modern-field"><span>بەرواری دامەزراندن</span><b>{latinDigits(display('employment_date'))}</b></div>
        <div className="pef-modern-field"><span>جۆری میلاک</span><b>{display('milak_type')}</b></div>
        <div className="pef-modern-field"><span>شوێنی نیشتەجێبوون</span><b>{display('residence_address')}</b></div>
      </div>

      <div className="pef-modern-identifiers pef-row-spaced">
        <div className="pef-modern-barcode-card">
          <span>کۆدی بایۆمێتری</span>
          <svg ref={biometricRef} aria-label="بارکۆدی بایۆمێتری"/>
          <b>{latinDigits(biometric) || '—'}</b>
        </div>
        <div className="pef-modern-barcode-card">
          <span>کۆدی UPN</span>
          <svg ref={upnRef} aria-label="بارکۆدی UPN"/>
          <b>{latinDigits(upn) || '—'}</b>
        </div>
      </div>

      <div className="pef-modern-bottom-row pef-row-spaced">
        <div className="pef-modern-notes">
          <strong>تێبینی</strong>
          <p>{display('notes') === '—' ? '—' : display('notes')}</p>
          <div className="pef-modern-disclaimer">تێبینی: ئەم فۆرمە تەنها تایبەتمەندە بە فەرمانبەرانی بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی / میلاکی هەمیشەیی.</div>
        </div>
        <div className="pef-modern-qr-card">
          {qrDataUrl && <img ref={qrImageRef} src={qrDataUrl} alt="کۆدی QR ی فەرمانبەر"/>}
          <strong>{employeeName(selected)}</strong>
        </div>
      </div>

      </div>

      <footer className="pef-modern-footer">
        <div className="pef-footer-date">{kurdishDate()}</div>
        <div className="pef-footer-signature">*سەرپەرشتیاری میلاكات</div>
        <div className="pef-footer-count">ئەم فەرمانبەرە ژمارە {latinDigits(String(employees.findIndex(row => row.id === selected.id) + 1))} ـە لە کۆی {latinDigits(String(employees.length))} ژمارەی فەرمانبەر</div>
      </footer>
    </article>}
    {!selected && !loading && !error && <p className="muted pef-empty-state">بۆ پیشاندانی فۆرم، ژمارەی فەرمانبەر یان ناوی چواری بنووسە و گەڕان بکە.</p>}
  </section>
}
