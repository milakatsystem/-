import { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import type { FormEvent } from 'react'
import { supabase } from './lib/supabase'

type Permission = { code: string; name: string }
type AdminUser = { user_id: string; username: string | null; email?: string | null; display_name?: string | null; role_code: string | null; permissions: string[] }
type Payload = { users: AdminUser[]; permission_catalog: Permission[] }

const roleNames: Record<string, string> = {
  department_manager: 'بەڕێوەبەری فەرمانگە',
  data_entry: 'تۆمارکاری داتا',
  viewer: 'بینەر',
}

export default function AdminUsers() {
  const [payload, setPayload] = useState<Payload>({ users: [], permission_catalog: [] })
  const [selectedId, setSelectedId] = useState('')
  const [role, setRole] = useState('viewer')
  const [permissions, setPermissions] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [newUsername, setNewUsername] = useState('')
  const [newDisplayName, setNewDisplayName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [creating, setCreating] = useState(false)
  const [editDisplayName, setEditDisplayName] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [showEditPassword, setShowEditPassword] = useState(false)
  const [updatingUser, setUpdatingUser] = useState(false)

  async function load() {
    if (!supabase) return
    setLoading(true)
    setError('')
    const { data, error: rpcError } = await supabase.rpc('milakat_admin_list_users')
    if (rpcError) setError('نەتوانرا لیستی بەکارهێنەران بهێنرێت. دەسەڵاتی سەرپەرشتیار بپشکنە.')
    else {
      const result = data as Payload
      setPayload(result)
      const current = result.users.find(u => u.user_id === selectedId)
      const first = current ?? result.users.find(u => u.role_code !== 'system_admin')
      if (first) choose(first)
    }
    setLoading(false)
  }

  function choose(user: AdminUser) {
    setSelectedId(user.user_id)
    setRole(user.role_code && user.role_code !== 'system_admin' ? user.role_code : 'viewer')
    setPermissions(user.permissions ?? [])
    setEditDisplayName(user.display_name ?? '')
    setEditPassword('')
    setShowEditPassword(false)
    setMessage('')
  }

  useEffect(() => { void load() }, [])

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setCreating(true)
    setError('')
    setMessage('')
    const { data, error: createError } = await supabase.functions.invoke('milakat-admin-create-user', { body: { username: newUsername.replace(/[٠-٩۰-۹]/g, d => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10)), display_name: newDisplayName.trim(), password: newPassword } })
    if (createError || data?.error) setError(data?.error || 'دروستکردنی هەژمار سەرکەوتوو نەبوو.')
    else {
      setMessage('هەژماری نوێ بە سەرکەوتوویی دروست کرا؛ ڕۆڵی سەرەتایی: بینەر.')
      setNewUsername('')
      setNewDisplayName('')
      setNewPassword('')
      await load()
    }
    setCreating(false)
  }

  async function updateSelectedUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !selectedId) return
    setUpdatingUser(true)
    setError('')
    setMessage('')
    const { data, error: updateError } = await supabase.functions.invoke('milakat-admin-update-user', {
      body: { user_id: selectedId, display_name: editDisplayName.trim(), password: editPassword }
    })
    if (updateError || data?.error) setError(data?.error || 'نوێکردنەوەی زانیاری بەکارهێنەر سەرکەوتوو نەبوو.')
    else {
      setMessage(editPassword ? 'ناوی خوازراو و وشەی نهێنی بە سەرکەوتوویی نوێکرانەوە.' : 'ناوی خوازراو بە سەرکەوتوویی نوێکرایەوە.')
      setEditPassword('')
      await load()
    }
    setUpdatingUser(false)
  }

  async function save() {
    if (!supabase || !selectedId) return
    setSaving(true)
    setError('')
    setMessage('')
    const { error: saveError } = await supabase.rpc('milakat_admin_set_user_access', {
      target_user_id: selectedId,
      new_role_code: role,
      new_permission_codes: permissions,
    })
    if (saveError) setError('پاشەکەوتکردن سەرکەوتوو نەبوو. تکایە جارێکی تر هەوڵ بدە.')
    else {
      setMessage('دەسەڵاتەکان بە سەرکەوتوویی پاشەکەوت کران.')
      await load()
      const updated = payload.users.find(u => u.user_id === selectedId)
      if (updated) choose({ ...updated, role_code: role, permissions })
    }
    setSaving(false)
  }

  const selected = payload.users.find(u => u.user_id === selectedId)
  if (loading) return <section className="panel module-panel"><span className="spinner" /><p className="muted">چاوەڕێ بکە...</p></section>

  return <section className="panel admin-users" dir="rtl">
    <div className="panel-head">
      <div><h2>بەڕێوەبردنی بەکارهێنەران</h2><p className="muted">تەنها سەرپەرشتیاری میلاكات دەتوانێت دەسەڵاتەکان دیاری بکات.</p></div>
      <button className="secondary" onClick={() => void load()}>نوێکردنەوە</button>
    </div>
    {error && <p className="error">{error}</p>}
    <form className="create-user-form" onSubmit={createUser}>
      <div className="create-user-heading"><h3>زیادکردنی بەکارهێنەری نوێ</h3><p className="muted">هەژماری نوێ بە ناوی بەکارهێنەر و ڕۆڵی سەرەتایی «بینەر» دروست دەکرێت.</p></div>
      <label><span>ناوی بەکارهێنەر</span><input type="text" value={newUsername} onChange={e=>setNewUsername(e.target.value)} placeholder="ناوی بەکارهێنەر" required /></label>
      <label><span>ناوی خوازراو</span><input type="text" value={newDisplayName} onChange={e=>setNewDisplayName(e.target.value)} placeholder="ناوی خوازراو" required /></label>
      <label><span>وشەی نهێنی</span><div className="password-field"><input dir="ltr" style={{textAlign:"left"}} type={showNewPassword ? "text" : "password"} value={newPassword} onChange={e=>setNewPassword(e.target.value)} required /><button className="password-toggle" type="button" onClick={()=>setShowNewPassword(v=>!v)} aria-label={showNewPassword ? "شاردنەوەی وشەی نهێنی" : "نیشاندانی وشەی نهێنی"} title={showNewPassword ? "شاردنەوە" : "نیشاندان"}>{showNewPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div></label>
      <button className="primary" disabled={creating}>{creating ? "هەژمار دروست دەکرێت..." : "دروستکردنی هەژمار"}</button>
    </form>
    <div className="admin-layout">
      <div className="user-list">
        <h3>لیستی بەکارهێنەران</h3>
        {payload.users.map(u => <button key={u.user_id} type="button" className={'user-row '+(selectedId===u.user_id?'chosen':'')} onClick={() => choose(u)}>
          <span className="user-row-email">{u.email || u.username || 'ناوی بەکارهێنەر نییە'}</span>
          {u.display_name && <span className="user-row-display-name">{u.display_name}</span>}
          <small>{u.role_code === 'system_admin' ? 'سەرپەرشتیاری میلاكات' : roleNames[u.role_code || ''] || 'بێ ڕۆڵ'}</small>
        </button>)}
        {!payload.users.length && <p className="muted">هیچ بەکارهێنەرێک نییە.</p>}
      </div>
      <div className="access-editor">
        {selected ? <>
          <div className="selected-user"><span className="online-dot" />{selected.email || selected.username || selected.user_id}</div>
          <form className="edit-user-form" onSubmit={updateSelectedUser}>
            <h3>دەستکاریکردنی زانیاری بەکارهێنەر</h3>
            <label className="field-label">ناوی خوازراو</label>
            <input type="text" value={editDisplayName} onChange={e=>setEditDisplayName(e.target.value)} placeholder="ناوی خوازراو" maxLength={100} required />
            <label className="field-label">وشەی نهێنی نوێ</label>
            <div className="password-field"><input dir="ltr" style={{textAlign:"left"}} type={showEditPassword ? "text" : "password"} value={editPassword} onChange={e=>setEditPassword(e.target.value)} placeholder="ئەگەر ناتەوێت بیگۆڕیت بەتاڵی بهێڵە" autoComplete="new-password" /><button className="password-toggle" type="button" onClick={()=>setShowEditPassword(v=>!v)} aria-label={showEditPassword ? "شاردنەوەی وشەی نهێنی" : "نیشاندانی وشەی نهێنی"} title={showEditPassword ? "شاردنەوە" : "نیشاندان"}>{showEditPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div>
            <button className="primary" type="submit" disabled={updatingUser}>{updatingUser ? 'نوێکردنەوە دەکرێت...' : 'پاشەکەوتکردنی زانیاری'}</button>
          </form>
          <label className="field-label">ڕۆڵی بەکارهێنەر</label>
          <select value={role} onChange={e => setRole(e.target.value)}>
            <option value="department_manager">بەڕێوەبەری فەرمانگە</option>
            <option value="data_entry">تۆمارکاری داتا</option>
            <option value="viewer">بینەر</option>
          </select>
          <h3>مۆڵەتەکان</h3>
          <div className="permission-list">
            {payload.permission_catalog.map(p => <label className="permission-row" key={p.code}>
              <input type="checkbox" checked={permissions.includes(p.code)} onChange={e => setPermissions(current => e.target.checked ? [...current, p.code] : current.filter(code => code !== p.code))}/>
              <span>{p.name}</span><small>{p.code}</small>
            </label>)}
          </div>
          <button className="primary save-access" disabled={saving} onClick={() => void save()}>{saving ? 'پاشەکەوت دەکرێت...' : 'پاشەکەوتکردنی دەسەڵاتەکان'}</button>
          {message && <p className="success">{message}</p>}
        </> : null}
      </div>
    </div>
    <div className="notice"><span>تێبینی: ڕۆڵی سەرپەرشتیاری میلاكات پارێزراوە و لەم بەشەدا ناتوانرێت بگۆڕدرێت یان بە کەسێکی تر بدرێت.</span></div>
  </section>
}
