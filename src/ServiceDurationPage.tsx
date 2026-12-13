import { useEffect, useMemo, useState } from 'react'
import { Search, RefreshCw, CalendarDays } from 'lucide-react'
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
  if (start.getTime() > end.getTime()) return null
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
function ServiceDurationList({ employmentType, title }: { employmentType: 'permanent' | 'contract'; title: string }) {
  const [rows, setRows] = useState<Employee[]>([])
  const [departments, setDepartments] = useState<Employee[]>([])
  const [search, setSearch] = useState('')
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
      return { row, mainCode: String(mainCode), departmentName: String(departmentName), name, appointmentDate: String(appointmentDate || ''), duration: parsed ? calculateDuration(parsed, todayUtc) : null, hasDate: !!parsed }
    }).filter(item => !query || normalizeDigitText(toLatinDigits([item.mainCode, item.row.employee_no, item.name].join(' '))).toLocaleLowerCase().includes(query))
  }, [rows, departments, search, todayUtc.getTime()])
  return <section className="panel module-panel">
    <div className="panel-head"><div><h2>{title}</h2><p className="muted">هەژمارکردنی خودکاری ماوەی خزمەت تا ئەمڕۆ</p></div><button type="button" className="secondary" onClick={() => { setSearch(''); setError('') }}><RefreshCw size={16}/> پاککردنەوەی گەڕان</button></div>
    <div className="searchbox" style={{maxWidth:520, marginBottom:18}}><Search size={17}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="گەڕان بە کۆدی سەرەکی، ژمارە یان ناوی فەرمانبەر..."/></div>
    {error && <p className="error">{error}</p>}
    {loading ? <p className="muted">بارکردنی زانیارییەکان...</p> : <div className="table-wrap"><table><thead><tr><th>کۆدی سەرەکی</th><th>ناوی فەرمانگە</th><th>ناوی چواری فەرمانبەر</th><th>بەرواری دامەزراندن</th><th>ساڵ</th><th>مانگ</th><th>رۆژ</th></tr></thead><tbody>
      {visible.map((item, index) => <tr key={item.row.id || index}><td>{item.mainCode || '—'}</td><td>{item.departmentName || '—'}</td><td>{item.name || '—'}</td><td>{item.appointmentDate || '—'}</td><td>{item.duration ? item.duration.years : item.hasDate ? '—' : '—'}</td><td>{item.duration ? item.duration.months : '—'}</td><td>{item.duration ? item.duration.days : '—'}</td></tr>)}
      {!visible.length && <tr><td colSpan={7} className="muted">{search ? 'هیچ فەرمانبەرێک نەدۆزرایەوە.' : 'هیچ فەرمانبەرێک تۆمار نەکراوە.'}</td></tr>}
    </tbody></table></div>}
    <p className="muted" style={{marginTop:12}}>ژمارەی فەرمانبەران: {visible.length}</p>
  </section>
}
export default function ServiceDurationPage() {
  return <div className="module-page">
    <div className="module-heading"><div className="module-heading-icon"><CalendarDays size={22}/></div><div><h1>هەژماری خزمەتی فەرمانبەران</h1><p className="muted">ماوەی خزمەت لە بەرواری دامەزراندن تا ئەمڕۆ</p></div></div>
    <ServiceDurationList employmentType="permanent" title="فەرمانبەرانی هەمیشەیی"/>
    <ServiceDurationList employmentType="contract" title="فەرمانبەرانی گرێبەست"/>
  </div>
}
