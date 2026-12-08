import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Printer, Eraser, RefreshCw } from 'lucide-react'
import JsBarcode from 'jsbarcode'
import QRCode from 'qrcode'
import { PDFDocument } from 'pdf-lib'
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
  const [qrReady, setQrReady] = useState(false)
  const [pdfReady, setPdfReady] = useState(false)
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
    if (!selected) { setQrReady(false); setPdfReady(false); return }
    setQrReady(false)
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
        .then(() => setQrReady(true))
        .catch(() => setError('دروستکردنی کۆدی QR سەرکەوتوو نەبوو.'))
    }
  }, [selectedId, qrPayload, biometric, upn])

  async function printSelectedForm() {
    if (!selected || !qrReady || !pdfReady) return
    try {
      await document.fonts.ready
      const pdfResponse = await fetch(`${import.meta.env.BASE_URL}Hamishaiy_Info_Form.pdf`)
      if (!pdfResponse.ok) throw new Error('PDF')
      const pdfDoc = await PDFDocument.load(await pdfResponse.arrayBuffer())
      const page = pdfDoc.getPages()[0]
      const pageSize = page.getSize()
      const scale = 8
      const canvas = document.createElement('canvas')
      canvas.width = 210 * scale
      canvas.height = 297 * scale
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas')
      ctx.scale(scale, scale)
      ctx.textBaseline = 'middle'
      ctx.direction = 'rtl'
      ctx.fillStyle = '#111'
      ctx.textAlign = 'center'
      const drawText = (value: any, left: number, top: number, width: number, height: number, fontPx = 3.15 * scale) => {
        ctx.fillStyle = '#fff'
        ctx.fillRect(left, top, width, height)
        const text = arabicDigits(value || '—')
        let size = fontPx
        ctx.font = `700 ${size}px "Noto Naskh Arabic", "Noto Sans Arabic", Tahoma, sans-serif`
        while (size > 12 && ctx.measureText(text).width > width * scale - 10) {
          size -= 1
          ctx.font = `700 ${size}px "Noto Naskh Arabic", "Noto Sans Arabic", Tahoma, sans-serif`
        }
        ctx.fillStyle = '#111'
        ctx.fillText(text, left + width / 2, top + height / 2, width * scale - 8)
      }
      const mm = (x: number, y: number, w: number, h: number, v: any, fs?: number) =>
        drawText(v, x, y, w, h, fs)
      mm(132.6,21.78,24.32,8.88,mainCode)
      mm(51.39,44.62,74.23,9.73,displayDepartment)
      mm(126.89,44.62,55.83,9.73,displayDistrict)
      mm(143.6,67.46,17.34,9.52,display('stage'))
      mm(163.9,67.46,17.76,9.52,display('grade'))
      mm(9.52,88.61,48.01,10.36,display('certificate_year'))
      mm(62.6,88.61,63.44,10.36,display('specialization'))
      mm(127.73,88.61,53.5,10.36,display('certificate'))
      mm(5.92,114.62,37.85,11,display('fourth_name'))
      mm(44.62,114.62,37.64,11,display('third_name'))
      mm(82.9,114.62,36.16,11,display('second_name'))
      mm(120.12,114.62,38.7,11,display('first_name'))
      mm(160.73,114.62,21.57,11,employeeNumber(selected))
      mm(97.92,136.4,54.56,10.36,display('date_of_birth'))
      mm(156.92,136.4,23.69,10.36,display('gender'))
      mm(72.75,159.67,107.85,10.15,display('employee_address'))
      mm(27.92,181.87,63.87,10.36,display('residence_address'))
      mm(94.32,181.87,39.55,10.36,display('milak_type'))
      mm(135.98,181.87,44.62,10.36,display('employment_date'))
      const drawBarcode = async (svg: SVGSVGElement | null, left: number, top: number, width: number, value: string) => {
        ctx.fillStyle = '#fff'
        ctx.fillRect(left, top, width, 20.8)
        if (svg && svg.innerHTML && value) {
          const markup = new XMLSerializer().serializeToString(svg)
          const bitmap = await createImageBitmap(new Blob([markup], { type: 'image/svg+xml' }))
          ctx.drawImage(bitmap, left + 1, top + 1, width - 2, 15)
          bitmap.close()
        }
        ctx.font = `900 ${2.9 * scale}px Arial, sans-serif`
        ctx.fillStyle = '#111'
        ctx.textAlign = 'center'
        ctx.fillText(arabicDigits(value || '—'), left + width / 2, top + 18.1, width * scale - 8)
      }
      await drawBarcode(upnRef.current, 6.5, 204.2, 99.5, upn)
      await drawBarcode(biometricRef.current, 110.9, 204.2, 68, biometric)
      if (qrRef.current) {
        ctx.fillStyle = '#fff'
        ctx.fillRect(18.5, 228, 38, 38)
        ctx.drawImage(qrRef.current, 18.5 * scale, 228 * scale, 38 * scale, 38 * scale)
      }
      mm(6.2,268.8,68,5.8,employeeName(selected),2.5 * scale)
      const notes = display('notes') === '—' ? '' : display('notes')
      ctx.fillStyle = '#fff'
      ctx.fillRect(68,228.1,89,18.8)
      ctx.font = `700 ${2.7 * scale}px "Noto Naskh Arabic", "Noto Sans Arabic", Tahoma, sans-serif`
      ctx.textAlign = 'right'
      ctx.direction = 'rtl'
      const noteWords = arabicDigits(notes).split(/\\s+/)
      let line = ''
      let y = 231
      for (const word of noteWords) {
        const test = line ? line + ' ' + word : word
        if (ctx.measureText(test).width > 86 * scale && line) {
          ctx.fillStyle = '#111'; ctx.fillText(line, 155, y, 86 * scale); line = word; y += 4
        } else line = test
      }
      if (line && y < 247) { ctx.fillStyle = '#111'; ctx.fillText(line, 155, y, 86 * scale) }
      const png = await canvas.toDataURL('image/png')
      const overlay = await pdfDoc.embedPng(png)
      page.drawImage(overlay, { x: 0, y: 0, width: pageSize.width, height: pageSize.height })
      const bytes = await pdfDoc.save()
      const blob = new Blob([bytes], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const opened = window.open(url, '_blank', 'noopener,noreferrer')
      if (!opened) {
        const link = document.createElement('a')
        link.href = url
        link.download = `فۆرمی-فەرمانبەر-${arabicDigits(employeeNumber(selected))}.pdf`
        link.click()
      }
    } catch {
      setError('دروستکردنی فۆرمی PDF سەرکەوتوو نەبوو. تکایە دووبارە هەوڵ بدە.')
    }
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
        <button type="button" className="primary compact pef-print-button" onClick={() => void printSelectedForm()} disabled={!selected || !qrReady || !pdfReady}><Printer size={16}/> چاپکردن</button>
      </div>
      {loading && <p className="muted">چاوەڕێ بکە...</p>}
      {searched && searchMatches.length > 1 && !selected && <div className="pef-results">{searchMatches.slice(0, 80).map(row => <button type="button" key={row.id} onClick={() => chooseEmployee(row.id)}>{arabicDigits(employeeNumber(row))} | {employeeName(row)}</button>)}</div>}
      {error && <p className="error">{error}</p>}
      {selected && <p className="pef-selected-employee">فەرمانبەری هەڵبژێردراو: <strong>{arabicDigits(employeeNumber(selected))} | {employeeName(selected)}</strong>{(!qrReady || !pdfReady) && <span> — ئامادەکردنی فۆرمی چاپ...</span>}</p>}
    </div>

    {selected && <article className="pef-sheet" aria-label="فۆرمی چاپی فەرمانبەری هەمیشەیی">
      <iframe className="pef-pdf-background" title="فۆرمی بنەڕەتی فەرمانبەر" onLoad={() => setPdfReady(true)} src={`${import.meta.env.BASE_URL}Hamishaiy_Info_Form.pdf#toolbar=0&navpanes=0&scrollbar=0`} />
      <div className="pef-overlay" dir="rtl">
         
        {overlayValue(mainCode, 132.6, 21.78, 24.32, 8.88)}
        {overlayValue(displayDepartment, 51.39, 44.62, 74.23, 9.73)}
        {overlayValue(displayDistrict, 126.89, 44.62, 55.83, 9.73)}
        {overlayValue(display('stage'), 143.6, 67.46, 17.34, 9.52)}
        {overlayValue(display('grade'), 163.9, 67.46, 17.76, 9.52)}
        {overlayValue(display('certificate_year'), 9.52, 88.61, 48.01, 10.36)}
        {overlayValue(display('specialization'), 62.6, 88.61, 63.44, 10.36)}
        {overlayValue(display('certificate'), 127.73, 88.61, 53.5, 10.36)}
        {overlayValue(display('fourth_name'), 5.92, 114.62, 37.85, 11)}
        {overlayValue(display('third_name'), 44.62, 114.62, 37.64, 11)}
        {overlayValue(display('second_name'), 82.9, 114.62, 36.16, 11)}
        {overlayValue(display('first_name'), 120.12, 114.62, 38.7, 11)}
        {overlayValue(employeeNumber(selected), 160.73, 114.62, 21.57, 11)}
        {overlayValue(display('date_of_birth'), 97.92, 136.4, 54.56, 10.36)}
        {overlayValue(display('gender'), 156.92, 136.4, 23.69, 10.36)}
        {overlayValue(display('employee_address'), 72.75, 159.67, 107.85, 10.15)}
        {overlayValue(display('residence_address'), 27.92, 181.87, 63.87, 10.36)}
        {overlayValue(display('milak_type'), 94.32, 181.87, 39.55, 10.36)}
        {overlayValue(display('employment_date'), 135.98, 181.87, 44.62, 10.36)}
        <div className="pef-overlay-barcode" style={{left:'6.5mm',top:'204.2mm',width:'99.5mm',height:'20.8mm'}}>
          <svg ref={upnRef} aria-label="بارکۆدی UPN"/>
          <b>{arabicDigits(upn) || '—'}</b>
        </div>
        <div className="pef-overlay-barcode" style={{left:'110.9mm',top:'204.2mm',width:'68mm',height:'20.8mm'}}>
          <svg ref={biometricRef} aria-label="بارکۆدی بایۆمێتری"/>
          <b>{arabicDigits(biometric) || '—'}</b>
        </div>
        <div className="pef-overlay-qr"><canvas ref={qrRef} aria-label="کۆدی QR ی فەرمانبەر"/></div>
        <div className="pef-overlay-qrname">{arabicDigits(employeeName(selected))}</div>
        <div className="pef-overlay-notes">{arabicDigits(display('notes') === '—' ? '' : display('notes'))}</div>
      </div>
    </article>}
    {!selected && !loading && !error && <p className="muted pef-empty-state">بۆ پیشاندانی فۆرم، ژمارەی فەرمانبەر یان ناوی چواری بنووسە و گەڕان بکە.</p>}
  </section>
}
