import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, RefreshCw, CalendarDays, LockKeyhole, Users, Clock3, UserRound, Building2, Hash, CalendarCheck, ShieldCheck } from 'lucide-react'
import { supabase } from './lib/supabase'
import { toLatinDigits, normalizeDigitText } from './lib/digits'

type Employee = Record<string, any>
type Duration = { years: number; months: number; days: number }

function parseDate(value: unknown): Date | null {
  const raw = toLatinDigits(String(value ?? '').trim())
  if (!raw) return null
  const match = raw.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/)
  if (!match) return null
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return date
}
function addMonthsClamped(date: Date, months: number) {
  const year = date.getUTCFullYear(), month = date.getUTCMonth(), day = date.getUTCDate()
  const target = new Date(Date.UTC(year, month + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(day, lastDay))
  return target
}
function calculateDuration(start: Date, end: Date): Duration | null {
  if ( start.getTime() > end.getTime()) return null
  let years = end.getUTCFullYear() - start.getUTCFullYear()
  let cursor = addMonthsClamped(start, years * 12)
  if (cursor > end) { years--; cursor = addMonthsClamped(start, years * 12) }
  let months = (end.getUTCFullYear() - cursor.getUTCFullYear()) * 12 + end.getUTCMonth() - cursor.getUTCMonth()
  cursor = addMonthsClamped(cursor, months)
  if (cursor > end) { months--; cursor = addMonthsClamped(start, years * 12 + months) }
  const days = Math.round((end.getTime() - cursor.getTime()) / 86400000)
  return { years, months, days }
}
function employeeName(row: Employee) {
  const data = row.form_data || {}
  const direct = row.full_name || data.full_name
  if (direct) return String(direct)
  return ['first_name','second_name','third_name','fourth_name'].map(key => row[key] || data[key]).filter(Boolean).join(' ')
}
function formatAppointmentDate(value: unknown) {
  const parsed = parseDate(value)
  if (!parsed) return ''
  const year = String(parsed.getUTCFullYear()).padStart(4, '0')
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0')
  const day = String(parsed.getUTCDate()).padStart(2, '0')
  return `${year}/${month}/${day}`
}
function normalizeEmployeeSearchText(value: unknown) {
  return normalizeDigitText(toLatinDigits(value)).normalize('NFKC').replace(/\s+/g, ' ').trim()
}
function matchesEmployeeSearch(row: Employee, name: string, search: string, displayNumber: number) {
  const query = normalizeEmployeeSearchText(search)
  if (!query) return false
  const data = row.form_data || {}
  // Match the same displayed employee number used by the permanent/contract lists,
  // as well as the stored employee number in either data location.
  const employeeNumbers = [displayNumber, row.employee_no, data.employee_no]
    .filter(value => value !== null && value !== undefined && String(value).trim() !== '')
    .map(value => normalizeEmployeeSearchText(value).replace(/\s+/g, ''))
  const compactQuery = query.replace(/\s+/g, '')
  // The employee lists search the complete merged record, not just a subset
  // of name columns. Preserve that behavior while also normalizing digits.
  const searchableRecord = normalizeEmployeeSearchText(JSON.stringify({ ...row, ...data }))
  const nameValues = ['full_name', 'first_name', 'second_name', 'third_name', 'fourth_name']
    .flatMap(key => [row[key], data[key]])
    .filter(value => value !== null && value !== undefined && String(value).trim() !== '')
    .map(normalizeEmployeeSearchText)
  nameValues.push(normalizeEmployeeSearchText(name))
  if (/^\d+$/.test(compactQuery)) {
    return employeeNumbers.some(employeeNo => employeeNo.includes(compactQuery))
  }
  return searchableRecord.includes(query) || nameValues.some(value => value.includes(query))
}
const fieldStyle: React.CSSProperties = {
  minWidth: 0, padding: '13px 14px', borderRadius: 12, border: '1px solid var(--border, #d9e0e8)',
  background: 'var(--surface-secondary, rgba(120,130,150,.07))', display: 'flex', flexDirection: 'column',
  gap: 7, userSelect: 'none', WebkitUserSelect: 'none'
}
function InfoField({ label, value, icon }: { label: string; value: React.ReactNode; icon: React.ReactNode }) {
  return <div style={fieldStyle} aria-readonly="true">
    <div style={{display:'flex', alignItems:'center', gap:7, color:'var(--muted, #7b8492)', fontSize:12, fontWeight:600}}>
      <span style={{display:'inline-flex', opacity:.85}}>{icon}</span><span>{label}</span><LockKeyhole size={12} style={{marginInlineStart:'auto', opacity:.55}}/>
    </div>
    <div style={{fontSize:15, fontWeight:700, lineHeight:1.7, color:'var(--text, inherit)', overflowWrap:'anywhere'}}>{value || '—'}</div>
  </div>
}
function ServiceDurationList({ employmentType, title }: { employmentType: 'permanent' | 'contract'; title: string }) {
  const [rows, setRows] = useState<Employee[]>([])
  const [departments, setDepartments] = useState<Employee[]>([])
  const [search, setSearch] = useState('')
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const today = new Date()
  const todayUtc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) { setError('پەیوەندی بە داتابەیس ئامادە نییە.'); setLoading(false); return }
      setLoading(true); setError('')
      const [employeesResult, departmentsResult] = await Promise.all([
        supabase.from('employees').select('*').eq('employment_type', employmentType).neq('status', 'inactive').order('employee_no'),
        supabase.from('departments').select('id,main_code,department_name')
      ])
      if (!active) return
      if (employeesResult.error || departmentsResult.error) {
        setError('بارکردنی زانیاری فەرمانبەران سەرکەوتوو نەبوو.')
        setRows([]); setDepartments([])
      } else {
        setRows(employeesResult.data || [])
        setDepartments(departmentsResult.data || [])
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [employmentType])
  useEffect(() => {
    if (employmentType !== 'permanent') return
    const frame = window.requestAnimationFrame(() => searchInputRef.current?.focus())
    return () => window.cancelAnimationFrame(frame)
  }, [employmentType])
  const displayNumbers = useMemo(() => {
    const rankMap = new Map<string, number>()
    const sorted = rows.slice().sort((a, b) => {
      const getCode = (row: Employee) => {
        const data = row.form_data || {}
        const departmentId = row.department_id ?? data.department_id
        return departments.find(item => String(item.id) === String(departmentId))?.main_code ?? ''
      }
      const integer = (value: unknown) => {
        const raw = toLatinDigits(String(value ?? '').trim())
        if (!/^\d+$/.test(raw)) return null
        try { return BigInt(raw) } catch { return null }
      }
      const compareInteger = (left: unknown, right: unknown) => {
        const l = integer(left), r = integer(right)
        if (l === null && r !== null) return 1
        if (r === null && l !== null) return -1
        if (l !== null && r !== null && l !== r) return l < r ? -1 : 1
        return 0
      }
      const value = (row: Employee, key: string) => row[key] ?? row.form_data?.[key] ?? ''
      const codeA = String(value(a, 'main_code') || getCode(a)).trim()
      const codeB = String(value(b, 'main_code') || getCode(b)).trim()
      const certificateRank = (input: unknown) => {
        const raw = String(input ?? '').normalize('NFKC').toLocaleLowerCase().replace(/[\u064B-\u065F\u0670]/g, '').replace(/[\sـ]+/g, ' ').trim()
        const groups = [
          ['دکتۆرا','دکتۆرای','دكتوراه'], ['ماستەر','ماجستير'], ['دبلۆمی باڵا','دبلوم عالي','دبلۆمی بەرز'],
          ['بەکالۆریۆس','بكالوریوس','بكالوريوس'], ['دبلۆم','دبلوم'], ['ئامادەیی پیشەسازی','اعدادية صناعية','پیشەسازی'],
          ['ئامادەیی بازرگانی','اعدادية تجارية','بازرگانی'], ['ئامادەیی گشتی','اعدادية عامة','گشتی'],
          ['ئامادەیی کشتوکاڵی','اعدادية زراعية','کشتوکاڵی'], ['ئامادەیی خوێندنی ئیسلامی','اعدادية اسلامية','خوێندنی ئیسلامی'],
          ['ناوەندی','متوسطة'], ['سەرەتایی','ابتدائية'], ['بێ بڕوانامە','بدون شهادة']
        ]
        if (!raw) return 12
        const index = groups.findIndex(group => group.some(alias => raw === alias.normalize('NFKC').toLocaleLowerCase() || raw.includes(alias.normalize('NFKC').toLocaleLowerCase())))
        return index < 0 ? 13 : index
      }
      return compareInteger(codeA, codeB) ||
        certificateRank(value(a, 'certificate')) - certificateRank(value(b, 'certificate')) ||
        compareInteger(value(a, 'employee_no'), value(b, 'employee_no')) ||
        String(a.created_at || '').localeCompare(String(b.created_at || '')) ||
        String(a.id || '').localeCompare(String(b.id || ''))
    })
    sorted.forEach((row, index) => rankMap.set(String(row.id), index + 1))
    return rankMap
  }, [rows, departments])
  const visible = useMemo(() => {
    const query = normalizeDigitText(toLatinDigits(search.trim())).toLocaleLowerCase()
    return rows.map(row => {
      const data = row.form_data || {}
      const departmentId = row.department_id ?? data.department_id
      const department = departments.find(item => String(item.id) === String(departmentId))
      const mainCode = row.main_code ?? data.main_code ?? department?.main_code ?? ''
      const departmentName = row.department_name ?? data.department_name ?? department?.department_name ?? ''
      const name = employeeName(row)
      const appointmentDate = row.employment_date ?? data.employment_date
      const parsed = parseDate(appointmentDate)
      return { row, mainCode: String(mainCode), departmentName: String(departmentName), name, appointmentDate: formatAppointmentDate(appointmentDate), duration: parsed ? calculateDuration(parsed, todayUtc) : null, hasDate: !!parsed }
    }).filter(item => matchesEmployeeSearch(item.row, item.name, search, displayNumbers.get(String(item.row.id)) ?? 0))
  }, [rows, departments, search, displayNumbers, todayUtc.getTime()])
  const stopCopy = (event: React.ClipboardEvent | React.MouseEvent) => { event.preventDefault() }
  return <section className="panel module-panel" onCopy={stopCopy} onCut={stopCopy} onContextMenu={stopCopy} style={{padding:'clamp(16px, 2.4vw, 26px)', alignItems:'stretch', textAlign:'right', width:'100%'}}>
    <div style={{display:'flex', flexWrap:'wrap', alignItems:'center', justifyContent:'space-between', gap:14, marginBottom:20}}>
      <div style={{display:'flex', alignItems:'center', gap:12}}>
        <div style={{width:44, height:44, borderRadius:13, display:'grid', placeItems:'center', background:'var(--primary-soft, rgba(59,130,246,.12))', color:'var(--primary, #3977c8)'}}><Users size={22}/></div>
        <div><h2 style={{margin:0, fontSize:19}}>{title}</h2><p className="muted" style={{margin:'5px 0 0', fontSize:13}}>هەژمارکردنی خودکاری ماوەی خزمەت تا ئەمڕۆ</p></div>
      </div>
      <div style={{display:'flex', alignItems:'center', gap:8, border:'1px solid var(--border, #d9e0e8)', borderRadius:999, padding:'7px 12px', fontSize:12, color:'var(--muted, #7b8492)'}}><ShieldCheck size={15}/> تەنها بۆ بینین</div>
    </div>
    <div style={{display:'flex', flexWrap:'wrap', alignItems:'center', gap:12, marginBottom:20}}>
      <div className="searchbox" style={{flex:'1 1 300px', maxWidth:560, margin:0}}><Search size={17}/><input ref={searchInputRef} value={search} onChange={event => setSearch(event.target.value)} placeholder="گەڕان تەنها بە ژمارە یان ناوی فەرمانبەر..."/></div>
      <button type="button" className="secondary" onClick={() => setSearch('')}><RefreshCw size={16}/> پاککردنەوەی گەڕان</button>
      <div style={{display:'flex', alignItems:'center', gap:7, color:'var(--muted, #7b8492)', fontSize:13, marginInlineStart:'auto'}}><Users size={16}/> ژمارە: <strong style={{color:'var(--text, inherit)'}}>{loading ? '…' : visible.length}</strong></div>
    </div>
    {error && <p className="error">{error}</p>}
    {loading ? <div style={{padding:30, textAlign:'center'}} className="muted">بارکردنی زانیارییەکان...</div> : !search.trim() ? <div className="muted" style={{padding:'34px 20px', textAlign:'center', border:'1px dashed var(--border, #d9e0e8)', borderRadius:14, background:'var(--surface-secondary, rgba(120,130,150,.035))'}}><Search size={25} style={{marginBottom:9, opacity:.65}}/><div style={{fontWeight:700, marginBottom:5}}>زانیاری فەرمانبەران لێرە نیشان نادرێت</div><div style={{fontSize:13}}>بۆ بینینی کارتی فەرمانبەر، ژمارە یان ناوی فەرمانبەر بگەڕێ.</div></div> : <div style={{display:'grid', gridTemplateColumns:'minmax(0, 1fr)', gap:14, width:'100%', alignSelf:'stretch'}}>
      {visible.map((item, index) => <article key={item.row.id || index} style={{width:'100%', boxSizing:'border-box', border:'1px solid var(--border, #d9e0e8)', borderRadius:16, padding:'17px 19px', background:'var(--surface, transparent)', boxShadow:'0 5px 18px rgba(20,35,55,.045)', userSelect:'none', WebkitUserSelect:'none'}} onCopy={stopCopy} onCut={stopCopy} onContextMenu={stopCopy}>
        <div style={{display:'flex', alignItems:'center', gap:10, marginBottom:13, paddingBottom:12, borderBottom:'1px solid var(--border, #d9e0e8)'}}>
          <div style={{width:38, height:38, flex:'0 0 38px', borderRadius:12, display:'grid', placeItems:'center', background:'var(--primary-soft, rgba(59,130,246,.12))', color:'var(--primary, #3977c8)'}}><UserRound size={19}/></div>
          <div style={{minWidth:0, flex:1}}><div style={{fontWeight:800, fontSize:15, overflowWrap:'anywhere'}}>{item.name || 'ناوی فەرمانبەر تۆمار نەکراوە'}</div><div className="muted" style={{fontSize:12, marginTop:3}}>ژمارەی فەرمانبەر: {item.row.employee_no || '—'}</div></div>
          <span style={{display:'inline-flex', alignItems:'center', gap:5, color:'var(--muted, #7b8492)', fontSize:11, whiteSpace:'nowrap'}}><LockKeyhole size={13}/> قوفڵکراو</span>
        </div>
        <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 165px), 1fr))', gap:10}}>
          <InfoField label="کۆدی سەرەکی" value={item.mainCode} icon={<Hash size={14}/>}/>
          <InfoField label="ناوی فەرمانگە" value={item.departmentName} icon={<Building2 size={14}/>}/>
          <InfoField label="ناوی چواری فەرمانبەر" value={item.name} icon={<UserRound size={14}/>}/>
          <InfoField label="بەرواری دامەزراندن" value={item.appointmentDate} icon={<CalendarCheck size={14}/>}/>
          <InfoField label="ساڵ" value={item.duration ? item.duration.years : '—'} icon={<Clock3 size={14}/>}/>
          <InfoField label="مانگ" value={item.duration ? item.duration.months : '—'} icon={<Clock3 size={14}/>}/>
          <InfoField label="رۆژ" value={item.duration ? item.duration.days : '—'} icon={<Clock3 size={14}/>}/>
        </div>
      </article>)}
      {!visible.length && <div className="muted" style={{gridColumn:'1 / -1', padding:30, textAlign:'center', border:'1px dashed var(--border, #d9e0e8)', borderRadius:14}}>هیچ فەرمانبەرێک بەو زانیارییە نەدۆزرایەوە.</div>}
    </div>}
    <div style={{display:'flex', alignItems:'center', gap:7, marginTop:18, fontSize:12, color:'var(--muted, #7b8492)'}}><LockKeyhole size={14}/> خانەکانی زانیاری تەنها بۆ خوێندنەوەن؛ دەستکاری و کۆپییان ناكرێت.</div>
  </section>
}
export default function ServiceDurationPage() {
  return <div className="module-page">
    <div className="module-heading"><div className="module-heading-icon"><CalendarDays size={22}/></div><div><h1>هەژماری خزمەتی فەرمانبەران</h1><p className="muted">ماوەی خزمەت لە بەرواری دامەزراندن تا ئەمڕۆ</p></div></div>
    <ServiceDurationList employmentType="permanent" title="فەرمانبەرانی هەمیشەیی"/>
    <ServiceDurationList employmentType="contract" title="فەرمانبەرانی گرێبەست"/>
  </div>
}
