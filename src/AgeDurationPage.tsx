import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Clock3 } from 'lucide-react'
import { toLatinDigits } from './lib/digits'

type Parts = { years: number; months: number; days: number; totalDays: number }

function normalizeDateInput(value: string): string | null {
  const raw = toLatinDigits(value).normalize('NFKC').trim().replace(/[.\-⁄／]/g, '/').replace(/\s+/g, '')
  const parts = raw.split('/')
  if (parts.length !== 3 || parts.some(part => !/^[0-9]+$/.test(part))) return null

  // Accept both YYYY/M/D (as in 1960/7/1) and D/M/YYYY.
  let yearText: string
  let monthText: string
  let dayText: string
  if (parts[0].length === 4) {
    ;[yearText, monthText, dayText] = parts
  } else if (parts[2].length === 4) {
    ;[dayText, monthText, yearText] = parts
  } else {
    return null
  }

  if (monthText.length > 2 || dayText.length > 2) return null
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null

  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return String(year).padStart(4, '0') + '/' + String(month).padStart(2, '0') + '/' + String(day).padStart(2, '0')
}

function parseDate(value: string): Date | null {
  const normalized = normalizeDateInput(value)
  if (!normalized) return null
  const [year, month, day] = normalized.split('/').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

function addMonthsClamped(date: Date, months: number) {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay))
  return target
}

function calculate(start: Date, end: Date): Parts {
  let years = end.getUTCFullYear() - start.getUTCFullYear()
  let cursor = addMonthsClamped(start, years * 12)
  if (cursor > end) {
    years -= 1
    cursor = addMonthsClamped(start, years * 12)
  }
  let months = (end.getUTCFullYear() - cursor.getUTCFullYear()) * 12 + end.getUTCMonth() - cursor.getUTCMonth()
  cursor = addMonthsClamped(cursor, months)
  if (cursor > end) {
    months -= 1
    cursor = addMonthsClamped(start, years * 12 + months)
  }
  const days = Math.round((end.getTime() - cursor.getTime()) / 86400000)
  const totalDays = Math.round((end.getTime() - start.getTime()) / 86400000)
  return { years, months, days, totalDays }
}

const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '13px 14px', borderRadius: 11,
  border: '1px solid var(--border, #d9e0e8)', background: 'var(--surface-secondary, rgba(120,130,150,.07))',
  color: 'var(--text, inherit)', fontSize: 16, fontWeight: 700, direction: 'ltr', textAlign: 'right'
}
const resultStyle: React.CSSProperties = {
  minWidth: 0, padding: '15px 16px', borderRadius: 12, border: '1px solid var(--border, #d9e0e8)',
  background: 'var(--surface-secondary, rgba(120,130,150,.07))', display: 'flex', flexDirection: 'column', gap: 8
}

function ResultField({ label, value }: { label: string; value: number | null }) {
  return <div style={resultStyle}>
    <div style={{fontSize:13, color:'var(--muted, #7b8492)', fontWeight:700}}>{label}</div>
    <div style={{fontSize:23, lineHeight:1.4, fontWeight:800, color:'var(--text, inherit)'}}>{value === null ? '—' : value.toLocaleString('en-US')}</div>
  </div>
}

export default function AgeDurationPage() {
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const fromDateInputRef = useRef<HTMLInputElement | null>(null)
  const toDateInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const input = fromDateInputRef.current
    input?.focus()
    input?.select()
  }, [])

  const focusNextDateInput = () => {
    window.requestAnimationFrame(() => {
      const nextInput = toDateInputRef.current
      nextInput?.focus()
      nextInput?.select()
    })
  }
  const handleFromDateChange = (value: string) => {
    const normalized = normalizeDateInput(value)
    setFromDate(normalized ?? value)
    if (normalized) focusNextDateInput()
  }
  const handleToDateChange = (value: string) => {
    const normalized = normalizeDateInput(value)
    setToDate(normalized ?? value)
  }
  const handleFromDateBlur = (value: string) => {
    const normalized = normalizeDateInput(value)
    if (normalized) setFromDate(normalized)
  }
  const handleToDateBlur = (value: string) => {
    const normalized = normalizeDateInput(value)
    if (normalized) setToDate(normalized)
  }
  const handleDateKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
    setValue: (value: string) => void,
    next?: HTMLInputElement | null
  ) => {
    if (event.key !== 'Enter' && event.key !== 'Tab') return
    if (event.key === 'Enter') event.preventDefault()
    const normalized = normalizeDateInput(event.currentTarget.value)
    if (normalized) setValue(normalized)
    if (next) {
      window.requestAnimationFrame(() => {
        next.focus()
        next.select()
      })
    }
  }
  const result = useMemo(() => {
    if (!fromDate.trim() || !toDate.trim()) return { value: null as Parts | null, error: '' }
    const start = parseDate(fromDate), end = parseDate(toDate)
    if (!start || !end) return { value: null, error: 'تکایە هەردوو بەروارەکە بە شێوەی 2026/12/14 و بەرواری دروست بنووسە.' }
    if (start > end) return { value: null, error: 'بەرواری دووەم دەبێت یەکسان یان دوای بەرواری یەکەم بێت.' }
    return { value: calculate(start, end), error: '' }
  }, [fromDate, toDate])

  return <div className="module-page">
    <div className="module-heading">
      <div className="module-heading-icon"><CalendarDays size={22}/></div>
      <div><h1>دەرهاتەی تەمەن</h1><p className="muted">دیاریکردنی ماوەی نێوان دوو بەروار بە ساڵ و مانگ و ڕۆژ</p></div>
    </div>
    <section className="panel module-panel" style={{padding:'clamp(18px, 2.5vw, 28px)', alignItems:'stretch', textAlign:'right'}}>
      <div style={{display:'flex', alignItems:'center', gap:9, marginBottom:20}}>
        <Clock3 size={20}/>
        <h2 style={{margin:0, fontSize:18}}>هەژمارکردنی ماوەی دوو بەروار</h2>
      </div>
      <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap:15}}>
        <label style={{display:'flex', flexDirection:'column', gap:8, fontWeight:700}}>
          <span>لە ڕێکەوتی</span>
          <input ref={fromDateInputRef} type="text" inputMode="numeric" autoComplete="off" placeholder="2026/12/14" aria-label="لە ڕێکەوتی" value={fromDate} onChange={event=>handleFromDateChange(event.target.value)} onBlur={event=>handleFromDateBlur(event.currentTarget.value)} onKeyDown={event=>handleDateKeyDown(event,setFromDate,toDateInputRef.current)} style={inputStyle}/>
        </label>
        <label style={{display:'flex', flexDirection:'column', gap:8, fontWeight:700}}>
          <span>بۆ ڕێکەوتی</span>
          <input ref={toDateInputRef} type="text" inputMode="numeric" autoComplete="off" placeholder="2026/12/14" aria-label="بۆ ڕێکەوتی" value={toDate} onChange={event=>handleToDateChange(event.target.value)} onBlur={event=>handleToDateBlur(event.currentTarget.value)} onKeyDown={event=>handleDateKeyDown(event,setToDate)} style={inputStyle}/>
        </label>
      </div>
      {result.error && <p className="error" role="alert" style={{marginTop:15}}>{result.error}</p>}
      <div style={{marginTop:22}}>
        <h3 style={{fontSize:15, margin:'0 0 12px'}}>ئەنجامی هەژمار</h3>
        <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 145px), 1fr))', gap:12}}>
          <ResultField label="ساڵ" value={result.value?.years ?? null}/>
          <ResultField label="مانگ" value={result.value?.months ?? null}/>
          <ResultField label="ڕۆژ" value={result.value?.days ?? null}/>
          <ResultField label="کۆی تەمەن بە ڕۆژ" value={result.value?.totalDays ?? null}/>
        </div>
      </div>
      <div style={{display:'flex', justifyContent:'flex-start', marginTop:18}}>
        <button type="button" className="secondary" onClick={()=>{setFromDate('');setToDate('');fromDateInputRef.current?.focus()}}>پاککردنەوەی بەروارەکان</button>
      </div>
    </section>
  </div>
}
