import { useEffect, useMemo, useRef, useState } from 'react'
import { Archive, Download, FilePlus2, RefreshCw, Search, X, LockKeyhole } from 'lucide-react'
import { supabase } from './lib/supabase'
import { toArabicDigits, toLatinDigits, normalizeDigitText } from './lib/digits'
import { getPermanentEmployeeDisplayRanks } from './lib/permanentEmployeeOrdering'

type Row = Record<string, any>
type Employee = Row & { department?: Row | null }

const digits = toLatinDigits
const employeeName = (employee: Employee) => [employee.first_name, employee.second_name, employee.third_name, employee.fourth_name].filter(Boolean).join(' ') || employee.full_name || ''
const dateLabel = (value: any) => value ? String(value).slice(0, 10).replace(/-/g, '/') : ''

export default function PermanentAttachmentsPage() {
  const [departments, setDepartments] = useState<Row[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [attachments, setAttachments] = useState<Row[]>([])
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({})
  const [file, setFile] = useState<File | null>(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [employeePickerOpen, setEmployeePickerOpen] = useState(false)
  const [employeeSearchSubmitted, setEmployeeSearchSubmitted] = useState(false)
  const employeeSearchRef = useRef<HTMLInputElement>(null)

  const selectedEmployee = employees.find(employee => employee.id === selectedEmployeeId) || null
  const department = selectedEmployee?.department || departments.find(item => item.id === selectedEmployee?.department_id) || null
  const visibleEmployees = useMemo(() => {
    const rawQuery = digits(search).normalize('NFKC').trim()
    if (!rawQuery) return []
    // The number shown in the main permanent-employee list is its display rank,
    // not the raw employees.employee_no value. Use the same ranking algorithm here.
    const getDepartmentCode = (employee: Employee) =>
      employee.department?.main_code ??
      departments.find(item => String(item.id) === String(employee.department_id))?.main_code ??
      employee.form_data?.main_code ?? ''
    const displayRanks = getPermanentEmployeeDisplayRanks(employees, getDepartmentCode, 'permanent')
    if (/^\d+$/.test(rawQuery)) {
      const queryNumber = rawQuery.replace(/^0+(?=\d)/, '')
      return employees.filter(employee => {
        const displayNumber = String(displayRanks.get(String(employee.id)) ?? '')
        return displayNumber === queryNumber
      })
    }
    const nameQuery = normalizeDigitText(rawQuery)
    return employees.filter(employee => normalizeDigitText(employeeName(employee)).includes(nameQuery))
  }, [employees, departments, search])

  async function loadEmployees() {
    if (!supabase) { setError('پەیوەندی بە داتابەیس ئامادە نییە.'); setLoading(false); return }
    setLoading(true); setError('')
    const [departmentResult, employeeResult] = await Promise.all([
      supabase.from('departments').select('id,main_code,governorate,district,department_name').order('main_code'),
      supabase.from('employees').select('id,employee_no,department_id,employment_type,first_name,second_name,third_name,fourth_name,full_name,gender,date_of_birth,milak_type,employee_address,upn,residence_address,form_data,status,certificate,notes').eq('employment_type', 'permanent').neq('status', 'inactive').order('employee_no').limit(5000)
    ])
    if (departmentResult.error || employeeResult.error) {
      // Keep the user-facing message generic; retain the exact PostgREST error for diagnosis.
      console.error('Permanent attachments employee loading failed', {
        departments: departmentResult.error,
        employees: employeeResult.error
      })
      setError('بارکردنی زانیاری فەرمانبەرانی هەمیشەیی سەرکەوتوو نەبوو. مۆڵەتی بینینی زانیارییەکان بپشکنە.')
      setLoading(false); return
    }
    const deps = departmentResult.data || []
    setDepartments(deps)
    setEmployees((employeeResult.data || []).map((employee: Row) => ({ ...employee, department: deps.find((dep: Row) => dep.id === employee.department_id) || null })))
    setLoading(false)
  }

  async function loadAttachments(employeeId: string) {
    if (!supabase || !employeeId) { setAttachments([]); return }
    const result = await supabase.from('employee_attachments').select('*').eq('employee_id', employeeId).eq('attachment_type', 'permanent').order('uploaded_at', { ascending: false })
    if (result.error) { setError('بارکردنی هاوپێچەکان سەرکەوتوو نەبوو. مۆڵەتی هاوپێچکردن بپشکنە.'); return }
    const rows = result.data || []
    setAttachments(rows)
    const client = supabase
    const urlEntries = await Promise.all(rows.map(async (attachment: Row) => {
      if (!String(attachment.content_type || '').toLowerCase().startsWith('image/')) return [attachment.id, ''] as const
      const signed = await client.storage.from('employee-attachments').createSignedUrl(attachment.storage_path, 3600)
      return [attachment.id, signed.data?.signedUrl || ''] as const
    }))
    setAttachmentUrls(Object.fromEntries(urlEntries))
  }

  useEffect(() => { void loadEmployees() }, [])
  // Focus the search box as soon as this section finishes loading.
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
    const uploaded = await supabase.storage.from('employee-attachments').upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' })
    if (uploaded.error) {
      setError('بارکردنی فایل سەرکەوتوو نەبوو. مۆڵەتی هاوپێچکردن و قەبارەی فایل بپشکنە.')
      setSaving(false); return
    }
    const saved = await supabase.from('employee_attachments').insert({
      employee_id: selectedEmployee.id,
      attachment_type: 'permanent',
      storage_path: path,
      file_name: file.name,
      content_type: file.type || null
    }).select('*').single()
    if (saved.error) {
      await supabase.storage.from('employee-attachments').remove([path])
      setError('فایلەکە بارکرا، بەڵام تۆمارکردنی زانیاریی هاوپێچەکە سەرکەوتوو نەبوو.')
      setSaving(false); return
    }
    setFile(null)
    const input = document.getElementById('permanent-attachment-file') as HTMLInputElement | null
    if (input) input.value = ''
    setMessage('هاوپێچەکە بە سەرکەوتوویی بارکرا.')
    await loadAttachments(selectedEmployee.id)
    setSaving(false)
  }

  async function downloadAttachment(attachment: Row) {
    if (!supabase) return
    setError('')
    const result = await supabase.storage.from('employee-attachments').createSignedUrl(attachment.storage_path, 60)
    if (result.error || !result.data?.signedUrl) { setError('کردنەوەی فایل سەرکەوتوو نەبوو. مۆڵەتی بینینی هاوپێچەکان بپشکنە.'); return }
    window.open(result.data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  async function deleteAttachment(attachment: Row) {
    if (!supabase || !window.confirm('دڵنیایت لە سڕینەوەی ئەم هاوپێچە؟')) return
    setError(''); setMessage('')
    const removed = await supabase.storage.from('employee-attachments').remove([attachment.storage_path])
    if (removed.error) { setError('سڕینەوەی فایل سەرکەوتوو نەبوو.'); return }
    const record = await supabase.from('employee_attachments').delete().eq('id', attachment.id)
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
    ['ژمارە', selectedEmployee?.employee_no || ''],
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
      <div><h2>هاوپێچی فەرمانبەرانی هەمیشەیی</h2><p className="muted">هەڵبژاردنی فەرمانبەر و بارکردن و بەڕێوەبردنی هاوپێچەکانی</p></div>
      <button className="secondary refresh-btn" type="button" onClick={() => void loadEmployees()}><RefreshCw size={14}/> نوێکردنەوە</button>
    </div>
    {error && <p className="error">{error}</p>}
    {message && <p className="success">{message}</p>}
    <div className="record-form">
      <div className="form-heading"><h3>هەڵبژاردنی فەرمانبەر</h3></div>
      <div className="record-grid">
        <label className="permanent-employee-picker"><span>فەرمانبەری هەمیشەیی (گەڕان بە ژمارە یان ناوی فەرمانبەر)</span><div className="permanent-employee-searchbar"><input className="permanent-employee-search-input" ref={employeeSearchRef} value={toArabicDigits(search)} onChange={event => { setSearch(digits(event.target.value)); setSelectedEmployeeId(''); setEmployeeSearchSubmitted(false); setEmployeePickerOpen(false) }} onKeyDown={event => { if (event.key === 'F2') { event.preventDefault(); employeeSearchRef.current?.focus() } if (event.key === 'Escape') setEmployeePickerOpen(false); if (event.key === 'Enter') { event.preventDefault(); setEmployeeSearchSubmitted(Boolean(search.trim())); setEmployeePickerOpen(Boolean(search.trim())) } }} placeholder="ژمارە یان ناوی فەرمانبەر بنووسە..." disabled={loading}/><button className="primary permanent-employee-search-button" type="button" disabled={loading || !search.trim()} onClick={() => { setEmployeeSearchSubmitted(true); setEmployeePickerOpen(true); employeeSearchRef.current?.focus() }}><Search size={17}/> گەڕان</button><button className="secondary permanent-employee-clear-button" type="button" disabled={loading && !search} onClick={() => { setSearch(''); setSelectedEmployeeId(''); setEmployeeSearchSubmitted(false); setEmployeePickerOpen(false); employeeSearchRef.current?.focus() }}><X size={16}/> پاککردنەوە</button></div>
          {employeePickerOpen && employeeSearchSubmitted && !loading && <div className="permanent-employee-options" role="listbox">{visibleEmployees.slice(0,100).map(employee => <button type="button" role="option" aria-selected={selectedEmployeeId===employee.id} key={employee.id} onMouseDown={event => event.preventDefault()} onClick={() => { setSelectedEmployeeId(employee.id); setSearch(employeeName(employee)); setEmployeePickerOpen(false); setEmployeeSearchSubmitted(false) }}>{employee.employee_no || '—'} | {employeeName(employee)}</button>)}{visibleEmployees.length===0 && <p>هیچ فەرمانبەرێک بەو ژمارە یان ناوە نەدۆزرایەوە.</p>}</div>}
        </label>
      </div>
      {loading && <p className="muted">چاوەڕێ بکە...</p>}

      {selectedEmployee && <div className="record-grid attachment-employee-details locked-employee-details" onCopy={event => event.preventDefault()} onCut={event => event.preventDefault()} onContextMenu={event => event.preventDefault()}>{fields.map(([label, value]) => <label key={label}><span>{label}</span><div className="locked-employee-value" aria-readonly="true" tabIndex={-1}><LockKeyhole size={14}/><span>{value || '—'}</span></div></label>)}</div>}
    </div>
    {selectedEmployee && <>
      <form className="record-form" onSubmit={uploadAttachment}>
        <div className="form-heading"><h3>زیادکردنی هاوپێچ</h3></div>
        <div className="record-grid">
          <label className="wide"><span>فایلی هاوپێچ</span><input id="permanent-attachment-file" type="file" onChange={event => { setError(''); setFile(event.target.files?.[0] || null) }} required/></label>
        </div>
        {file && <div className="attachment-image-frame"><div className="form-heading"><h3>پێشبینینی وێنەی هاوپێچ</h3></div>{selectedFilePreview ? <img src={selectedFilePreview} alt="پێشبینینی وێنەی هاوپێچ" style={{display:'block',width:'100%',maxHeight:'70vh',objectFit:'contain',borderRadius:12,background:'#111827'}}/> : <p className="muted">ئەم فایلە وێنە نییە؛ بەڵام دەتوانیت باریکەیت. پێشبینین: {file.type || 'جۆری فایل دیاری نەکراوە'}</p>}<p className="muted">{file?.name}</p></div>}
        <div className="form-actions"><button className="primary compact" type="submit" disabled={!file || saving}><FilePlus2 size={15}/>{saving ? 'باردەکرێت...' : 'بارکردنی هاوپێچ'}</button><button className="secondary" type="button" onClick={() => { setFile(null); const input = document.getElementById('permanent-attachment-file') as HTMLInputElement | null; if (input) input.value = '' }}><X size={14}/> پاککردنەوە</button></div>
      </form>
      <div className="data-table-wrap"><table className="data-table"><thead><tr><th>ناوی فایل</th><th>بەرواری بارکردن</th><th>کردار</th></tr></thead><tbody>
        {attachments.map(attachment => <tr key={attachment.id}><td>{attachment.file_name}</td><td>{dateLabel(attachment.uploaded_at)}</td><td><div className="row-actions"><button type="button" className="secondary" onClick={() => void downloadAttachment(attachment)}><Download size={13}/> کردنەوە</button><button type="button" className="danger-btn" onClick={() => void deleteAttachment(attachment)}><Archive size={13}/> سڕینەوە</button></div></td></tr>)}
        {attachments.length === 0 && <tr><td colSpan={3}>هیچ هاوپێچێک بۆ ئەم فەرمانبەرە تۆمار نەکراوە.</td></tr>}
      </tbody></table></div>
      {attachments.filter(attachment => attachmentUrls[attachment.id]).map(attachment => <div className="attachment-image-frame" key={attachment.id}><div className="form-heading"><h3>{attachment.file_name}</h3></div><img src={attachmentUrls[attachment.id]} alt={attachment.file_name} style={{display:'block',width:'100%',maxHeight:'75vh',objectFit:'contain',borderRadius:12,background:'#111827'}}/></div>)}
    </>}
  </section>
}
