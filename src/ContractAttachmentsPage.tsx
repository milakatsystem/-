import { useEffect, useMemo, useRef, useState } from 'react'
import { Archive, Download, FilePlus2, RefreshCw, Search, X, LockKeyhole } from 'lucide-react'
import { supabase } from './lib/supabase'
import { toArabicDigits, toLatinDigits, normalizeDigitText } from './lib/digits'

type Row = Record<string, any>
type Employee = Row & { department?: Row | null }

const digits = toLatinDigits
const employeeName = (employee: Employee) => [employee.first_name, employee.second_name, employee.third_name, employee.fourth_name].filter(Boolean).join(' ') || employee.full_name || ''
const dateLabel = (value: any) => value ? String(value).slice(0, 10).replace(/-/g, '/') : ''
const normalizeRegisterText = (value: any) => String(value ?? '').normalize('NFKC').replace(/[\u064B-\u065F\u0670]/g, '').replace(/\s+/g, '').replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک')
const firstFilled = (...values: any[]) => values.find(value => value !== null && value !== undefined && String(value).trim() !== '')
const certificateValue = (row: Row) => firstFilled(row.certificate, row.form_data?.certificate, row.education_level, row.qualification, row.registeredInfo?.certificate)
const certificateRank = (value: any) => {
  const c = normalizeRegisterText(value)
  const has = (...terms: string[]) => terms.some(term => c.includes(normalizeRegisterText(term)))
  if (has('دکتۆرا','دکتۆرای','دکتورا','دكتوراه','phd','ph.d')) return 0
  if (has('ماستەر','ماجستیر','ماجستير','master')) return 1
  if (has('بەکالۆریۆس','باکالۆریۆس','بكالوریوس','بكالوريوس','لیسانس','ليسانس','bachelor')) return 2
  if (has('دبلۆم','دیپلۆم','دبلوم','diploma')) return 3
  if (has('ئامادەیی','اعدادی','إعدادية','ثانوی','ثانوية','secondary')) return 4
  if (has('سەرەتایی','ابتدائی','ابتدائية','primary')) return 5
  return 6
}
const isOfficeDelegate = (row: Row) => {
  const info = row.registeredInfo || {}
  const form = row.form_data || {}
  const note = normalizeRegisterText(firstFilled(info.notes, row.notes, form.notes))
  return note === 'ل.فەرمانگە' || note === 'ل.فەرمانگە/بەوەکالەت'
}
const compareContractRegisterRows = (a: Row, b: Row) => {
  const officeOrder = Number(isOfficeDelegate(b)) - Number(isOfficeDelegate(a))
  if (officeOrder) return officeOrder
  const rank = certificateRank(certificateValue(a)) - certificateRank(certificateValue(b))
  if (rank) return rank
  return String(a.employee_no ?? '').localeCompare(String(b.employee_no ?? ''), 'en', { numeric: true })
}

export default function ContractAttachmentsPage() {
  const [departments, setDepartments] = useState<Row[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [attachments, setAttachments] = useState<Row[]>([])
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({})
  const [file, setFile] = useState<File | null>(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [employeePickerOpen, setEmployeePickerOpen] = useState(false)
  const [searchPerformed, setSearchPerformed] = useState(false)
  const employeeSearchRef = useRef<HTMLInputElement>(null)

  const selectedEmployee = employees.find(employee => employee.id === selectedEmployeeId) || null
  const department = selectedEmployee?.department || departments.find(item => item.id === selectedEmployee?.department_id) || null
  const visibleEmployees = employees

  async function loadEmployees(queryValue = search) {
    const query = normalizeDigitText(queryValue).trim()
    if (!query) {
      setEmployees([]); setDepartments([]); setSelectedEmployeeId(''); setAttachments([]); setAttachmentUrls({}); setEmployeePickerOpen(false); setSearchPerformed(false)
      return
    }
    if (!supabase) { setError('پەیوەندی بە داتابەیس ئامادە نییە.'); setLoading(false); return }
    const client = supabase
    setLoading(true); setError(''); setMessage(''); setSelectedEmployeeId(''); setAttachments([]); setAttachmentUrls({})
    const isNumericSearch = /^\d+$/.test(query)
    const employeeQuery = supabase.from('employees').select('id,employee_no,department_id,employment_type,first_name,second_name,third_name,fourth_name,full_name,gender,date_of_birth,milak_type,employee_address,upn,residence_address,form_data,status').eq('employment_type', 'contract').neq('status', 'inactive')
    const departmentResult = await supabase.from('departments').select('id,main_code,governorate,district,department_name').order('main_code')
    if (departmentResult.error) {
      setError('بارکردنی زانیاری فەرمانبەرانی گرێبەست سەرکەوتوو نەبوو. مۆڵەتی بینینی زانیارییەکان بپشکنە.')
      setLoading(false); setSearchPerformed(true); setEmployeePickerOpen(true); return
    }
    const deps = departmentResult.data || []
    let numberedEmployees: Employee[] = []
    if (isNumericSearch) {
      // Match the register page exactly: fetch employees per main code, join registered info
      // by UPN/employee_no, then apply the same certificate ordering and local sequence.
      const codes = [...new Set(deps.map((dep: Row) => String(dep.main_code ?? '')).filter(Boolean))]
      const infoResult = codes.length
        ? await supabase.from('contract_employee_information').select('*').in('main_code', codes)
        : { data: [], error: null }
      if (infoResult.error) {
        setError('بارکردنی زانیاریی ژمارەی فەرمانبەر سەرکەوتوو نەبوو. مۆڵەتی بینینی زانیارییەکان بپشکنە.')
        setLoading(false); setSearchPerformed(true); setEmployeePickerOpen(true); return
      }
      const infoRows = infoResult.data || []
      const normalizeKey = (value: any) => toLatinDigits(String(value ?? '')).trim().replace(/\s+/g, '')
      const employeeResults = await Promise.all(codes.map(async code => {
        const codeDepartments = deps.filter((dep: Row) => String(dep.main_code) === code)
        const departmentIds = codeDepartments.map((dep: Row) => dep.id)
        const result = await client.from('employees').select('*')
          .eq('employment_type', 'contract').neq('status', 'inactive')
          .in('department_id', departmentIds).order('employee_no')
        return { code, codeDepartments, result }
      }))
      if (employeeResults.some(item => item.result.error)) {
        setError('بارکردنی زانیاری فەرمانبەرانی گرێبەست سەرکەوتوو نەبوو. مۆڵەتی بینینی زانیارییەکان بپشکنە.')
        setLoading(false); setSearchPerformed(true); setEmployeePickerOpen(true); return
      }
      const requestedNumberText = toLatinDigits(String(queryValue ?? '')).trim()
      const requestedNumber = /^\d+$/.test(requestedNumberText) ? Number(requestedNumberText) : NaN
      for (const item of employeeResults) {
        const infoByUpn = new Map(infoRows.filter((row: Row) => String(row.main_code) === item.code && row.upn)
          .map((row: Row) => [normalizeKey(row.upn), row]))
        const infoByNo = new Map(infoRows.filter((row: Row) => String(row.main_code) === item.code && row.employee_no)
          .map((row: Row) => [normalizeKey(row.employee_no), row]))
        const ordered = (item.result.data || []).map((employee: Row) => {
          const dep = item.codeDepartments.find((department: Row) => String(department.id) === String(employee.department_id)) || null
          const registeredInfo = infoByUpn.get(normalizeKey(employee.upn))
            || infoByNo.get(normalizeKey(employee.employee_no)) || {}
          return { ...employee, registeredInfo, department: dep }
        }).sort(compareContractRegisterRows)
        ordered.forEach((employee: Employee, index: number) => {
          if (index + 1 === requestedNumber) numberedEmployees.push({ ...employee, display_employee_no: index + 1 })
        })
      }
    } else {
      const employeeResult = await employeeQuery.order('employee_no').limit(5000)
      if (employeeResult.error) {
        setError('بارکردنی زانیاری فەرمانبەرانی گرێبەست سەرکەوتوو نەبوو. مۆڵەتی بینینی زانیارییەکان بپشکنە.')
        setLoading(false); setSearchPerformed(true); setEmployeePickerOpen(true); return
      }
      numberedEmployees = (employeeResult.data || [])
        .filter((employee: Row) => normalizeDigitText(employeeName(employee)).includes(query))
        .map((employee: Row) => ({ ...employee, department: deps.find((dep: Row) => String(dep.id) === String(employee.department_id)) || null }))
    }
    setDepartments(deps)
    setEmployees(numberedEmployees)
    setSearchPerformed(true); setEmployeePickerOpen(true); setLoading(false)
  }

  async function loadAttachments(employeeId: string) {
    if (!supabase || !employeeId) { setAttachments([]); return }
    const result = await supabase.from('contract_employee_attachments').select('*').eq('employee_id', employeeId).order('uploaded_at', { ascending: false })
    if (result.error) { setError('بارکردنی هاوپێچەکان سەرکەوتوو نەبوو. مۆڵەتی هاوپێچکردن بپشکنە.'); return }
    const rows = result.data || []
    setAttachments(rows)
    const client = supabase
    const urlEntries = await Promise.all(rows.map(async (attachment: Row) => {
      if (!String(attachment.content_type || '').toLowerCase().startsWith('image/')) return [attachment.id, ''] as const
      const signed = await client.storage.from('contract-employee-attachments').createSignedUrl(attachment.storage_path, 3600)
      return [attachment.id, signed.data?.signedUrl || ''] as const
    }))
    setAttachmentUrls(Object.fromEntries(urlEntries))
  }

  useEffect(() => { if (!loading) employeeSearchRef.current?.focus() }, [loading])
  useEffect(() => { void loadAttachments(selectedEmployeeId) }, [selectedEmployeeId])
  const selectedFilePreview = useMemo(() => file && file.type.startsWith('image/') ? URL.createObjectURL(file) : '', [file])
  useEffect(() => () => { if (selectedFilePreview) URL.revokeObjectURL(selectedFilePreview) }, [selectedFilePreview])

  async function uploadAttachment(event: React.FormEvent) {
    event.preventDefault()
    if (!supabase || !selectedEmployee || !file) return
    setSaving(true); setError(''); setMessage('')
    const safeName = file.name.replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(-140) || 'document'
    const path = `${selectedEmployee.id}/${Date.now()}-${safeName}`
    const uploaded = await supabase.storage.from('contract-employee-attachments').upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' })
    if (uploaded.error) {
      setError('بارکردنی فایل سەرکەوتوو نەبوو. مۆڵەتی هاوپێچکردن و قەبارەی فایل بپشکنە.')
      setSaving(false); return
    }
    const saved = await supabase.from('contract_employee_attachments').insert({
      employee_id: selectedEmployee.id,
      
      storage_path: path,
      file_name: file.name,
      content_type: file.type || null
    }).select('*').single()
    if (saved.error) {
      await supabase.storage.from('contract-employee-attachments').remove([path])
      setError('فایلەکە بارکرا، بەڵام تۆمارکردنی زانیاریی هاوپێچەکە سەرکەوتوو نەبوو.')
      setSaving(false); return
    }
    setFile(null)
    const input = document.getElementById('contract-attachment-file') as HTMLInputElement | null
    if (input) input.value = ''
    setMessage('هاوپێچەکە بە سەرکەوتوویی بارکرا.')
    await loadAttachments(selectedEmployee.id)
    setSaving(false)
  }

  async function downloadAttachment(attachment: Row) {
    if (!supabase) return
    setError('')
    const result = await supabase.storage.from('contract-employee-attachments').createSignedUrl(attachment.storage_path, 60)
    if (result.error || !result.data?.signedUrl) { setError('کردنەوەی فایل سەرکەوتوو نەبوو. مۆڵەتی بینینی هاوپێچەکان بپشکنە.'); return }
    window.open(result.data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  async function deleteAttachment(attachment: Row) {
    if (!supabase || !window.confirm('دڵنیایت لە سڕینەوەی ئەم هاوپێچە؟')) return
    setError(''); setMessage('')
    const removed = await supabase.storage.from('contract-employee-attachments').remove([attachment.storage_path])
    if (removed.error) { setError('سڕینەوەی فایل سەرکەوتوو نەبوو.'); return }
    const record = await supabase.from('contract_employee_attachments').delete().eq('id', attachment.id)
    if (record.error) { setError('فایلەکە سڕایەوە، بەڵام سڕینەوەی تۆماری هاوپێچەکە تەواو نەبوو.'); return }
    setMessage('هاوپێچەکە سڕایەوە.')
    await loadAttachments(selectedEmployeeId)
  }

  const fullName = selectedEmployee ? employeeName(selectedEmployee) : ''
  const employeeData = selectedEmployee?.form_data || {}
  const residence = employeeData.residence_address || employeeData.residence_place || selectedEmployee?.residence_address || ''
  const fields = [
    ['کۆدی سەرەکی', department?.main_code || ''],
    ['ناوی پارێزگا', department?.governorate || ''],
    ['ناوی قەزا', department?.district || ''],
    ['ناوی فەرمانگە', department?.department_name || ''],
    ['ژمارە', selectedEmployee?.display_employee_no ?? selectedEmployee?.employee_no ?? ''],
    ['ناوی چواری فەرمانبەر', fullName],
    ['ناونیشانی فەرمانبەری', selectedEmployee?.employee_address || employeeData.employee_address || ''],
    ['ڕەگەز', selectedEmployee?.gender || employeeData.gender || ''],
    ['بەرواری لە دایکبون', dateLabel(selectedEmployee?.date_of_birth || employeeData.date_of_birth)],
    ['جۆری میلاک', selectedEmployee?.milak_type || employeeData.milak_type || ''],
    ['شوێنی نیشتەجێ بون', residence],
    ['کۆدی UPN', selectedEmployee?.upn || employeeData.upn || '']
  ]

  return <section className="panel data-module" dir="rtl">
    <div className="panel-head">
      <div><h2>هاوپێچی فەرمانبەرانی گرێبەست</h2><p className="muted">هەڵبژاردنی فەرمانبەر و بارکردن و بەڕێوەبردنی هاوپێچەکانی</p></div>
      <button className="secondary refresh-btn" type="button" onClick={() => void loadEmployees()}><RefreshCw size={14}/> نوێکردنەوە</button>
    </div>
    {error && <p className="error">{error}</p>}
    {message && <p className="success">{message}</p>}
    <div className="record-form">
      <div className="form-heading"><h3>هەڵبژاردنی فەرمانبەر</h3></div>
      <div className="record-grid">
        <label className="permanent-employee-picker"><span>فەرمانبەری گرێبەست (گەڕان بە ژمارە یان ناوی فەرمانبەر)</span><div className="permanent-employee-searchbar"><input className="permanent-employee-search-input" ref={employeeSearchRef} value={toArabicDigits(search)} onChange={event => { setSearch(digits(event.target.value)); setSelectedEmployeeId(''); setEmployees([]); setDepartments([]); setAttachments([]); setAttachmentUrls({}); setEmployeePickerOpen(false); setSearchPerformed(false) }} onKeyDown={event => { if (event.key === 'F2') { event.preventDefault(); void loadEmployees(); employeeSearchRef.current?.focus() } if (event.key === 'Escape') setEmployeePickerOpen(false); if (event.key === 'Enter') { event.preventDefault(); if (employeePickerOpen && visibleEmployees.length === 1) { setSelectedEmployeeId(visibleEmployees[0].id); setSearch(employeeName(visibleEmployees[0])); setEmployeePickerOpen(false) } else if (!employeePickerOpen) { void loadEmployees() } } }} placeholder="ژمارە یان ناوی فەرمانبەر بنووسە..." disabled={loading}/><button className="primary permanent-employee-search-button" type="button" disabled={loading} onClick={() => { void loadEmployees(); employeeSearchRef.current?.focus() }}><Search size={17}/> گەڕان</button><button className="secondary permanent-employee-clear-button" type="button" disabled={loading && !search} onClick={() => { setSearch(''); setSelectedEmployeeId(''); setEmployees([]); setDepartments([]); setAttachments([]); setAttachmentUrls({}); setEmployeePickerOpen(false); setSearchPerformed(false); setError(''); setMessage(''); employeeSearchRef.current?.focus() }}><X size={16}/> پاککردنەوە</button></div>
          {employeePickerOpen && !loading && <div className="permanent-employee-options" role="listbox">{visibleEmployees.slice(0,100).map(employee => <button type="button" role="option" aria-selected={selectedEmployeeId===employee.id} key={employee.id} onMouseDown={event => event.preventDefault()} onClick={() => { setSelectedEmployeeId(employee.id); setSearch(employeeName(employee)); setEmployeePickerOpen(false); }}>{employee.display_employee_no ?? employee.employee_no ?? '—'} | {employeeName(employee)} | {employee.department?.department_name || 'فەرمانگە دیاری نەکراوە'}</button>)}{visibleEmployees.length===0 && <p>هیچ فەرمانبەرێک بەو ژمارە یان ناوە نەدۆزرایەوە.</p>}{visibleEmployees.length>100 && <p>بۆ وردترکردنەوەی گەڕان، ژمارە یان ناوی فەرمانبەر تەواوتر بنووسە.</p>}</div>}
        </label>
      </div>
      {loading && <p className="muted">چاوەڕێ بکە...</p>}
      {!loading && searchPerformed && employees.length === 0 && <p className="muted">هیچ فەرمانبەرێکی گرێبەست بەو ژمارە یان ناوە نەدۆزرایەوە.</p>}
      {selectedEmployee && <div className="record-grid attachment-employee-details locked-employee-details" onCopy={event => event.preventDefault()} onCut={event => event.preventDefault()} onContextMenu={event => event.preventDefault()}>{fields.map(([label, value]) => <label key={label}><span>{label}</span><div className="locked-employee-value" aria-readonly="true" tabIndex={-1}><LockKeyhole size={14}/><span>{value || '—'}</span></div></label>)}</div>}
    </div>
    {selectedEmployee && <>
      <form className="record-form" onSubmit={uploadAttachment}>
        <div className="form-heading"><h3>زیادکردنی هاوپێچ</h3></div>
        <div className="record-grid">
          <label className="wide"><span>فایلی هاوپێچ</span><input id="contract-attachment-file" type="file" onChange={event => { setError(''); setFile(event.target.files?.[0] || null) }} required/></label>
        </div>
        {file && <div className="attachment-image-frame"><div className="form-heading"><h3>پێشبینینی وێنەی هاوپێچ</h3></div>{selectedFilePreview ? <img src={selectedFilePreview} alt="پێشبینینی وێنەی هاوپێچ" style={{display:'block',width:'100%',maxHeight:'70vh',objectFit:'contain',borderRadius:12,background:'#111827'}}/> : <p className="muted">ئەم فایلە وێنە نییە؛ بەڵام دەتوانیت باریکەیت. پێشبینین: {file.type || 'جۆری فایل دیاری نەکراوە'}</p>}<p className="muted">{file?.name}</p></div>}
        <div className="form-actions"><button className="primary compact" type="submit" disabled={!file || saving}><FilePlus2 size={15}/>{saving ? 'باردەکرێت...' : 'بارکردنی هاوپێچ'}</button><button className="secondary" type="button" onClick={() => { setFile(null); const input = document.getElementById('contract-attachment-file') as HTMLInputElement | null; if (input) input.value = '' }}><X size={14}/> پاککردنەوە</button></div>
      </form>
      <div className="data-table-wrap"><table className="data-table"><thead><tr><th>ناوی فایل</th><th>بەرواری بارکردن</th><th>کردار</th></tr></thead><tbody>
        {attachments.map(attachment => <tr key={attachment.id}><td>{attachment.file_name}</td><td>{dateLabel(attachment.uploaded_at)}</td><td><div className="row-actions"><button type="button" className="secondary" onClick={() => void downloadAttachment(attachment)}><Download size={13}/> کردنەوە</button><button type="button" className="danger-btn" onClick={() => void deleteAttachment(attachment)}><Archive size={13}/> سڕینەوە</button></div></td></tr>)}
        {attachments.length === 0 && <tr><td colSpan={3}>هیچ هاوپێچێک بۆ ئەم فەرمانبەرە تۆمار نەکراوە.</td></tr>}
      </tbody></table></div>
      {attachments.filter(attachment => attachmentUrls[attachment.id]).map(attachment => <div className="attachment-image-frame" key={attachment.id}><div className="form-heading"><h3>{attachment.file_name}</h3></div><img src={attachmentUrls[attachment.id]} alt={attachment.file_name} style={{display:'block',width:'100%',maxHeight:'75vh',objectFit:'contain',borderRadius:12,background:'#111827'}}/></div>)}
    </>}
  </section>
}
