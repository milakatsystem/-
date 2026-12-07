import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { RefreshCw, Trash2, Eye, EyeOff, Save, Users, ShieldCheck } from 'lucide-react'
import { supabase } from './lib/supabase'

type ManagedUser = { user_id: string; username: string; display_name: string }
type Payload = { users: ManagedUser[] }

export default function AdminUserMonitoring() {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load() {
    if (!supabase) { setError('پەیوەندی بە داتابەیس ئامادە نییە.'); setLoading(false); return }
    setLoading(true); setError('')
    const { data, error: loadError } = await supabase.functions.invoke('milakat-admin-list-users', { body: {} })
    if (loadError || data?.error) {
      setError(data?.error || 'نەتوانرا لیستی بەکارهێنەران بهێنرێت.')
      setLoading(false); return
    }
    const next = (data as Payload)?.users || []
    setUsers(next)
    const current = next.find(u => u.user_id === selectedId) || next[0]
    setSelectedId(current?.user_id || '')
    setDisplayName(current?.display_name || '')
    setNewPassword('')
    setShowPassword(false)
    setLoading(false)
  }

  useEffect(() => { void load() }, [])
  const selected = users.find(u => u.user_id === selectedId)

  function choose(u: ManagedUser) {
    setSelectedId(u.user_id); setDisplayName(u.display_name || '')
    setNewPassword(''); setShowPassword(false); setNotice(''); setError('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !selected) return
    setSaving(true); setError(''); setNotice('')
    const { data, error: saveError } = await supabase.functions.invoke('milakat-admin-update-user', {
      body: { user_id: selected.user_id, display_name: displayName.trim(), ...(newPassword ? { password: newPassword } : {}) }
    })
    if (saveError || data?.error) setError(data?.error || 'پاشەکەوتکردنی زانیاری سەرکەوتوو نەبوو.')
    else {
      setNotice(newPassword ? 'ناوی خوازراو و وشەی نهێنی نوێ بە سەرکەوتوویی پاشەکەوت کران.' : 'ناوی خوازراو بە سەرکەوتوویی نوێکرایەوە.')
      setNewPassword('')
      await load()
    }
    setSaving(false)
  }

  async function remove(u: ManagedUser) {
    if (!supabase || deletingId) return
    if (!window.confirm('دڵنیایت لە سڕینەوەی هەژماری «' + u.username + '»؟ ئەم کردارە ناگەڕێتەوە.')) return
    setDeletingId(u.user_id); setError(''); setNotice('')
    const { data, error: deleteError } = await supabase.functions.invoke('milakat-admin-delete-user', { body: { username: u.username } })
    if (deleteError || data?.error) setError(data?.error || 'سڕینەوەی هەژمار سەرکەوتوو نەبوو.')
    else {
      setNotice('هەژماری بەکارهێنەر بە سەرکەوتوویی سڕدرایەوە و ژمارەکان نوێکرانەوە.')
      if (selectedId === u.user_id) setSelectedId('')
      await load()
    }
    setDeletingId('')
  }

  return <section className="panel admin-user-monitoring" dir="rtl">
    <div className="panel-head"><div><h2><Users size={20}/> چاودێری بەكارهێنەران</h2><p className="muted">لیست، زانیاری و بەڕێوەبردنی هەژمارەکانی بەکارهێنەران.</p></div>
      <button className="secondary" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={16}/> نوێکردنەوە</button></div>
    <div className="admin-monitoring-security"><ShieldCheck size={18}/><span>وشەی نهێنیی کۆنی بەکارهێنەران لە سیستەمدا بە شێوەی پارێزراو هەڵگیراوە و ناتوانرێت پیشان بدرێت؛ بەڵام دەتوانیت وشەی نهێنیی نوێیان بۆ دابنێیت.</span></div>
    {error && <p className="error">{error}</p>}{notice && <p className="success">{notice}</p>}
    {loading ? <p className="muted">لیستی بەکارهێنەران بار دەکرێت...</p> : <>
      <div className="admin-monitoring-list"><h3>لیستی بەکارهێنەران ({users.length})</h3><div className="admin-monitoring-table-wrap">
        <table className="admin-monitoring-table"><thead><tr><th>ژمارە</th><th>ناوی بەکارهێنەر</th><th>ناوی خوازراو</th><th>کردار</th></tr></thead><tbody>
          {users.map((u,index)=><tr key={u.user_id} className={selectedId===u.user_id?'selected':''}>
            <td className="monitoring-number">{index+1}</td><td><button type="button" className="monitoring-user-select" onClick={()=>choose(u)}>{u.username}</button></td><td>{u.display_name || '—'}</td>
            <td className="monitoring-actions"><button type="button" className="secondary" onClick={()=>choose(u)}>دەستکاریکردن</button><button type="button" className="danger" disabled={!!deletingId} onClick={()=>void remove(u)}><Trash2 size={15}/>{deletingId===u.user_id?'دەسڕدرێتەوە...':'سڕینەوە'}</button></td>
          </tr>)}
          {!users.length && <tr><td colSpan={4} className="muted">هیچ بەکارهێنەرێک تۆمار نەکراوە.</td></tr>}
        </tbody></table></div></div>
      {selected && <form className="admin-monitoring-editor" onSubmit={save}><h3>زانیاری بەکارهێنەر</h3>
        <label>ناوی بەکارهێنەر</label><input value={selected.username} readOnly/>
        <label>ناوی خوازراو</label><input value={displayName} onChange={e=>setDisplayName(e.target.value)} maxLength={100}/>
        <label>وشەی نهێنی نوێ</label><div className="password-field"><input dir="ltr" style={{textAlign:'left'}} type={showPassword?'text':'password'} value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="بۆ دانانی وشەی نهێنیی نوێ بنووسە" autoComplete="new-password"/><button className="password-toggle" type="button" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'شاردنەوەی وشەی نهێنی':'نیشاندانی وشەی نهێنی'}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></div>
        <button className="primary" type="submit" disabled={saving}>{saving?'پاشەکەوت دەکرێت...':<><Save size={16}/> پاشەکەوتکردن</>}</button>
      </form>}
    </>}
  </section>
}