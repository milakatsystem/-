import { useRef, useState } from 'react'
import { Download, Upload, Trash2, ShieldAlert, Database } from 'lucide-react'
import { supabase } from './lib/supabase'

type EmployeeKind = 'permanent' | 'contract' | 'daily_wage'
type BackupData = {
  format: 'milakat-employee-backup'
  version: 1 | 2
  owner_user_id?: string
  owner_username?: string
  employment_type: EmployeeKind
  created_at: string
  tables: Record<string, any[]>
  attachment_files: { bucket: string; path: string; file_name: string; content_type: string; base64: string }[]
}
const configs: Record<EmployeeKind, { label: string; infoTable?: string; detailsTable: string; attachmentTable?: string; bucket?: string }> = {
  permanent: { label: 'فەرمانبەرانی هەمیشەیی', infoTable: 'permanent_employee_information', detailsTable: 'permanent_employee_details', attachmentTable: 'employee_attachments', bucket: 'employee-attachments' },
  contract: { label: 'فەرمانبەرانی گرێبەست', infoTable: 'contract_employee_information', detailsTable: 'contract_employee_details', attachmentTable: 'contract_employee_attachments', bucket: 'contract-employee-attachments' },
  daily_wage: { label: 'فەرمانبەرانی کرێی ڕۆژانە', detailsTable: 'daily_wage_employee_details' }
}
const relatedTables = ['employee_movements', 'unpaid_leaves']
const chunk = <T,>(items: T[], size = 100) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size))
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.onerror = () => reject(new Error('خوێندنەوەی هاوپێچ سەرکەوتوو نەبوو.'))
    reader.readAsDataURL(blob)
  })
}
function base64ToBlob(value: string, type: string) {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: type || 'application/octet-stream' })
}
async function fetchAll(table: string, query: any) {
  const all: any[] = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await query.range(offset, offset + 999)
    if (error) throw error
    all.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return all
}
async function insertBatches(table: string, rows: any[], ownerId: string, preserveOwnership = false) {
  for (const batch of chunk(rows.map(row => ({ ...row, owner_id: preserveOwnership && row.owner_id ? row.owner_id : ownerId })))) {
    const { error } = await supabase!.from(table).upsert(batch)
    if (error) throw error
  }
}
export default function DashboardDataTools({ isEnabled, isSystemAdmin, username }: { isEnabled: boolean; isSystemAdmin: boolean; username?: string }) {
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [deleteKind, setDeleteKind] = useState<EmployeeKind | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const permanentFile = useRef<HTMLInputElement>(null)
  const contractFile = useRef<HTMLInputElement>(null)
  const dailyWageFile = useRef<HTMLInputElement>(null)

  async function exportBackup(kind: EmployeeKind) {
    if (!isEnabled || !supabase) return
    const cfg = configs[kind]
    const safeUsername = String(username || 'بەکارهێنەر').replace(/[^\\p{L}\\p{N}_.-]+/gu, '-')
    const filename = `milakat-${safeUsername}-${kind}-backup-${new Date().toISOString().slice(0, 10)}.json`
    let saveHandlePromise: Promise<any> | null = null
    try {
      const picker = (window as any).showSaveFilePicker
      if (typeof picker === 'function') {
        saveHandlePromise = picker({
          suggestedName: filename,
          types: [{ description: 'فایلی باکەئەپ JSON', accept: { 'application/json': ['.json'] } }]
        })
      }
    } catch (pickerError: any) {
      if (pickerError?.name === 'AbortError') return
      throw pickerError
    }
    setBusy('backup-' + kind); setMessage(''); setError('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData.user) throw new Error('هەژماری بەکارهێنەر پشتڕاست نەکرایەوە.')
      const ownerUsername = String(authData.user.user_metadata?.username || username || authData.user.email?.split('@')[0] || 'بەکارهێنەر')
      const employees = await fetchAll('employees', supabase.from('employees').select('*').eq('employment_type', kind).order('created_at', { ascending: true }))
      const ids = employees.map((r: any) => r.id).filter(Boolean)
      const tables: Record<string, any[]> = { employees }
      const tablesToFetch = [cfg.detailsTable, ...relatedTables, ...(cfg.attachmentTable ? [cfg.attachmentTable] : [])]
      for (const table of tablesToFetch) {
        let rows: any[] = []
        for (const idsPart of chunk(ids)) {
          if (idsPart.length) rows.push(...await fetchAll(table, supabase.from(table).select('*').in('employee_id', idsPart)))
        }
        tables[table] = rows
      }
      const movementTypes = kind === 'permanent'
        ? ['addition_permanent', 'departure_permanent', 'appointment_permanent', 'secondment_permanent']
        : ['addition_contract', 'departure_contract', 'appointment_contract', 'secondment_contract']
      let movementQuery = supabase.from('employee_movements').select('*').in('movement_type', movementTypes).order('created_at', { ascending: true })
      let unlinkedUnpaidQuery = supabase.from('unpaid_leaves').select('*').is('employee_id', null)
      if (!isSystemAdmin) {
        movementQuery = movementQuery.eq('owner_id', authData.user.id) as typeof movementQuery
        unlinkedUnpaidQuery = unlinkedUnpaidQuery.eq('owner_id', authData.user.id) as typeof unlinkedUnpaidQuery
      }
      tables.employee_movements = await fetchAll('employee_movements', movementQuery)
      if (cfg.infoTable) tables[cfg.infoTable] = await fetchAll(cfg.infoTable, supabase.from(cfg.infoTable).select('*').order('created_at', { ascending: true }))
      const attachmentFiles: BackupData['attachment_files'] = []
      for (const attachment of (cfg.attachmentTable ? tables[cfg.attachmentTable] : []) || []) {
        if (!attachment.storage_path) continue
        if (!cfg.bucket) continue
        const { data, error: downloadError } = await supabase.storage.from(cfg.bucket).download(attachment.storage_path)
        if (downloadError) throw downloadError
        if (data) attachmentFiles.push({ bucket: cfg.bucket, path: attachment.storage_path, file_name: attachment.file_name || attachment.storage_path.split('/').pop() || 'attachment', content_type: attachment.content_type || data.type, base64: await blobToBase64(data) })
      }
      const backup: BackupData = { format: 'milakat-employee-backup', version: 2, owner_user_id: authData.user.id, owner_username: ownerUsername, employment_type: kind, created_at: new Date().toISOString(), tables, attachment_files: attachmentFiles }
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' })
      if (saveHandlePromise) {
        const saveHandle = await saveHandlePromise
        const writable = await saveHandle.createWritable()
        await writable.write(blob)
        await writable.close()
      } else {
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        document.body.appendChild(link); link.click(); link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      setMessage(`باکەئەپی ${cfg.label} بە ناوی ${ownerUsername} خەزن کرا.`)
    } catch (e: any) { setError(e?.message || 'دروستکردنی باکەئەپی JSON سەرکەوتوو نەبوو.') }
    finally { setBusy('') }
  }

  async function restoreBackup(kind: EmployeeKind, file?: File) {
    if (!isEnabled || !supabase || !file) return
    const cfg = configs[kind]
    setBusy('restore-' + kind); setMessage(''); setError('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData.user) throw new Error('هەژماری بەکارهێنەر پشتڕاست نەکرایەوە.')
      const backup = JSON.parse(await file.text()) as BackupData
      if (backup.format !== 'milakat-employee-backup' || ![1, 2].includes(backup.version) || backup.employment_type !== kind || !backup.tables || !Array.isArray(backup.tables.employees)) throw new Error('ئەم فایلە باکەئەپی دروستی ئەم جۆرە فەرمانبەرە نییە.')
      if (backup.version === 2 && (!backup.owner_user_id || (backup.owner_user_id !== authData.user.id && !isSystemAdmin))) throw new Error('ئەم باکەئەپە هی هەژمارێکی ترە؛ تەنها سەرپەرشتیاری میلاكات دەتوانێت باکەئەپەکانی هەژمارەکانی تر بگەڕێنێتەوە.')
      if (backup.version === 1 && !isSystemAdmin) throw new Error('باکەئەپی کۆن تەنها سەرپەرشتیاری میلاكات دەتوانێت بگەڕێنێتەوە.')
      const restoreOwnerId = backup.version === 2 ? (backup.owner_user_id as string) : authData.user.id
      const employees = backup.tables.employees
      if (employees.some((r: any) => r.employment_type !== kind || !r.id)) throw new Error('ناوەڕۆکی فایلەکە پشتڕاست نەکرایەوە.')
      await insertBatches('employees', employees, restoreOwnerId, isSystemAdmin)
      for (const table of [cfg.detailsTable, ...relatedTables, ...(cfg.attachmentTable ? [cfg.attachmentTable] : []), ...(cfg.infoTable ? [cfg.infoTable] : [])]) {
        const rows = backup.tables[table] || []
        if (rows.length) await insertBatches(table, rows, restoreOwnerId, isSystemAdmin)
      }
      for (const item of backup.attachment_files || []) {
        if (!cfg.bucket || item.bucket !== cfg.bucket || !item.path || !item.base64) continue
        const { error: uploadError } = await supabase.storage.from(cfg.bucket).upload(item.path, base64ToBlob(item.base64, item.content_type), { upsert: true, contentType: item.content_type || 'application/octet-stream' })
        if (uploadError) throw uploadError
      }
      setMessage(`گەڕاندنەوەی باکەئەپی ${cfg.label} تەواو بوو. ژمارەی فەرمانبەران: ${employees.length}`)
    } catch (e: any) { setError(e?.message || 'گەڕاندنەوەی باکەئەپی JSON سەرکەوتوو نەبوو.') }
    finally { setBusy(''); if (kind === 'permanent' && permanentFile.current) permanentFile.current.value = ''; if (kind === 'contract' && contractFile.current) contractFile.current.value = ''; if (kind === 'daily_wage' && dailyWageFile.current) dailyWageFile.current.value = '' }
  }

  async function deleteAll(kind: EmployeeKind) {
    if (!isEnabled || !supabase || confirmation !== 'سڕینەوەی گشتی') return
    const cfg = configs[kind]
    setBusy('delete-' + kind); setMessage(''); setError('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData.user) throw new Error('هەژماری بەکارهێنەر پشتڕاست نەکرایەوە.')
      let employeeQuery = supabase.from('employees').select('id').eq('employment_type', kind)
      if (!isSystemAdmin) employeeQuery = employeeQuery.eq('owner_id', authData.user.id) as typeof employeeQuery
      const employees = await fetchAll('employees', employeeQuery)
      const ids = employees.map((r: any) => r.id).filter(Boolean)
      if (cfg.attachmentTable && cfg.bucket) {
        const attachmentRows: any[] = []
        for (const part of chunk(ids)) {
          if (!part.length) continue
          const { data, error: readError } = await supabase.from(cfg.attachmentTable).select('storage_path').in('employee_id', part)
          if (readError) throw readError
          attachmentRows.push(...(data || []))
        }
        const paths = attachmentRows.map(r => r.storage_path).filter(Boolean)
        for (const part of chunk(paths, 1000)) {
          const { error: storageError } = await supabase.storage.from(cfg.bucket).remove(part)
          if (storageError) throw storageError
        }
      }
      for (const table of [...(cfg.attachmentTable ? [cfg.attachmentTable] : []), ...relatedTables, cfg.detailsTable]) {
        for (const part of chunk(ids)) {
          if (!part.length) continue
          let childDelete = supabase.from(table).delete().in('employee_id', part)
          if (!isSystemAdmin) childDelete = childDelete.eq('owner_id', authData.user.id) as typeof childDelete
          const { error: deleteError } = await childDelete
          if (deleteError) throw deleteError
        }
      }
      const movementTypes = kind === 'permanent'
        ? ['addition_permanent', 'departure_permanent', 'appointment_permanent', 'secondment_permanent']
        : ['addition_contract', 'departure_contract', 'appointment_contract', 'secondment_contract']
      let movementDelete = supabase.from('employee_movements').delete().in('movement_type', movementTypes)
      let employeeDelete = supabase.from('employees').delete().eq('employment_type', kind)
      if (!isSystemAdmin) {
        movementDelete = movementDelete.eq('owner_id', authData.user.id) as typeof movementDelete
        employeeDelete = employeeDelete.eq('owner_id', authData.user.id) as typeof employeeDelete
      }
      const { error: movementDeleteError } = await movementDelete
      if (movementDeleteError) throw movementDeleteError
      const { error: employeeDeleteError } = await employeeDelete
      if (employeeDeleteError) throw employeeDeleteError
      if (cfg.infoTable) {
        let infoDelete = supabase.from(cfg.infoTable).delete()
        if (!isSystemAdmin) infoDelete = infoDelete.eq('owner_id', authData.user.id) as typeof infoDelete
        const { error: infoError } = await infoDelete
        if (infoError) throw infoError
      }
      setMessage(`سڕینەوەی زانیاری ${cfg.label} تەواو بوو. ژمارەی فەرمانبەرە سڕاوەکان: ${ids.length}`)
      setDeleteKind(null); setConfirmation('')
    } catch (e: any) { setError(e?.message || 'سڕینەوەی گشتی تەواو نەبوو. تکایە داتاکان بپشکنە.') }
    finally { setBusy('') }
  }

  const actions: { kind: EmployeeKind; title: string; fileRef: typeof permanentFile }[] = [
    { kind: 'permanent', title: configs.permanent.label, fileRef: permanentFile },
    { kind: 'contract', title: configs.contract.label, fileRef: contractFile },
    { kind: 'daily_wage', title: configs.daily_wage.label, fileRef: dailyWageFile }
  ]
  return <section className="panel dashboard-data-tools" dir="rtl">
    <div className="panel-head"><div><h2><Database size={19}/> بەڕێوەبردنی باکەئەپی زانیاری فەرمانبەران</h2><p className="muted">باکەئەپی JSON، گەڕاندنەوەی زانیاری و سڕینەوەی گشتی بە جیاوازی</p></div></div>
    {!isEnabled && <p className="error dashboard-data-message">ئەم ئامرازانە تەنها بۆ بەکارهێنەرانی چوونەژوورەوە چالاکن.</p>}
    <div className="dashboard-data-grid">
      {actions.map(({kind,title,fileRef}) => <article className="dashboard-data-card" key={kind}>
        <h3>{title}</h3>
        <div className="dashboard-data-buttons">
          <button type="button" className="secondary" disabled={!isEnabled || !!busy} onClick={() => void exportBackup(kind)}><Download size={16}/>{busy === 'backup-' + kind ? 'باکەئەپی JSON ئامادە دەکرێت...' : 'دروستکردنی باکەئەپی JSON'}</button>
          <button type="button" className="secondary" disabled={!isEnabled || !!busy} onClick={() => fileRef.current?.click()}><Upload size={16}/>گەڕاندنەوەی باکەئەپی JSON</button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={e => void restoreBackup(kind, e.target.files?.[0])}/>
          <button type="button" className="danger-dashboard-button" disabled={!isEnabled || !!busy} onClick={() => { setDeleteKind(kind); setConfirmation(''); setError('') }}><Trash2 size={16}/>سڕینەوەی گشتی</button>
        </div>
      </article>)}
    </div>
    {message && <p className="success dashboard-data-message">{message}</p>}
    {error && <p className="error dashboard-data-message">{error}</p>}
    <p className="dashboard-data-note">فایلی باکەئەپ بە ناوی هەژمارەکەت لە کۆمپیوتەرەکەت خەزن دەکرێت و دەتوانیت دواتر هەمان فایل بۆ گەڕاندنەوە هەڵبژێریت. فایلەکانی هاوپێچیش لە ناو JSON ـدا دەخرێن.</p>
    {deleteKind && <div className="milakat-warning-backdrop" role="alertdialog" aria-modal="true"><div className="milakat-warning-card dashboard-delete-card"><h3><ShieldAlert size={21}/> ئاگاداری سڕینەوەی گشتی</h3><p>ئایا دڵنیایت لە سڕینەوەی هەموو زانیاری و هاوپێچەکانی خۆت لە بەشی {configs[deleteKind].label}؟ ئەم کردارە ناگەڕێتەوە.</p><label>بۆ پشتڕاستکردنەوە، ئەم دەقە بنووسە: <b>سڕینەوەی گشتی</b></label><input value={confirmation} onChange={e => setConfirmation(e.target.value)} autoComplete="off" placeholder="سڕینەوەی گشتی"/><div className="form-actions"><button type="button" className="danger-dashboard-button" disabled={!isEnabled || confirmation !== 'سڕینەوەی گشتی' || !!busy} onClick={() => void deleteAll(deleteKind)}>{busy === 'delete-' + deleteKind ? 'سڕینەوە دەکرێت...' : 'پشتڕاستکردنەوەی سڕینەوە'}</button><button type="button" className="secondary" disabled={!!busy} onClick={() => {setDeleteKind(null);setConfirmation('')}}>پاشگەزبوونەوە</button></div></div></div>}
  </section>
}
