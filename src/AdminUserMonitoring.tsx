import { useEffect, useState } from 'react'
import { Eye, EyeOff, Save } from 'lucide-react'
import { supabase } from './lib/supabase'

type ManagedUser = { user_id: string; username: string; display_name: string }
type Payload = { users: ManagedUser[] }

export default function AdminUserMonitoring() {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [passwords, setPasswords] = useState<Record<string, string>>({})
  const [visible, setVisible] = useState<Record<string, boolean>>({})
  const [saving, setSaving] = useState('')
  const [rowMessages, setRowMessages] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    if (!supabase) {
      setError('پەیوەندی بە داتابەیس ئامادە نییە.')
      setLoading(false)
      return
    }
    setError('')
    const { data, error: loadError } = await supabase.functions.invoke('milakat-admin-list-users', { body: {} })
    if (loadError || data?.error) {
      setError(data?.error || 'نەتوانرا لیستی بەکارهێنەران بهێنرێت.')
    } else {
      setUsers(((data as Payload)?.users || []))
    }
    setLoading(false)
  }

  useEffect(() => {
    void load()
    const refresh = () => { if (document.visibilityState === 'visible') void load() }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  async function savePassword(user: ManagedUser) {
    const password = passwords[user.user_id] || ''
    if (!supabase || !password) {
      setRowMessages(current => ({ ...current, [user.user_id]: 'تکایە وشەی نهێنیی نوێ بنووسە.' }))
      return
    }
    setSaving(user.user_id)
    setRowMessages(current => ({ ...current, [user.user_id]: '' }))
    const { data, error: updateError } = await supabase.functions.invoke('milakat-admin-update-user', {
      body: { user_id: user.user_id, password }
    })
    if (updateError || data?.error) {
      setRowMessages(current => ({ ...current, [user.user_id]: data?.error || updateError?.message || 'گۆڕینی وشەی نهێنی سەرکەوتوو نەبوو.' }))
    } else {
      setRowMessages(current => ({ ...current, [user.user_id]: 'وشەی نهێنیی نوێ بە سەرکەوتوویی دانرا.' }))
      setPasswords(current => ({ ...current, [user.user_id]: '' }))
      setVisible(current => ({ ...current, [user.user_id]: false }))
    }
    setSaving('')
  }

  return <section className="panel admin-user-monitoring" dir="rtl">
    <div className="panel-head"><div><h2>چاودێری بەكارهێنەران</h2></div></div>
    {error && <p className="error">{error}</p>}
    {loading ? <p className="muted">لیستی بەکارهێنەران بار دەکرێت...</p> : <div className="admin-monitoring-table-wrap">
      <table className="admin-monitoring-table">
        <thead><tr><th>ژمارە</th><th>ناوی بەکارهێنەر</th><th>ناوی خوازراو</th><th>وشەی نهێنی بەکارهێنەر</th><th>کردار</th></tr></thead>
        <tbody>
          {users.map((u, index) => <tr key={u.user_id}>
            <td className="monitoring-number">{index + 1}</td>
            <td>{u.username}</td>
            <td>{u.display_name || '—'}</td>
            <td><div className="password-field"><input data-password-field="true" dir="ltr" style={{textAlign:'left',minWidth:140}} type={visible[u.user_id] ? 'text' : 'password'} value={passwords[u.user_id] || ''} onChange={e=>setPasswords(current=>({...current,[u.user_id]:e.target.value}))} placeholder="وشەی نهێنیی نوێ" autoComplete="new-password" /><button className="password-toggle" type="button" onClick={()=>setVisible(current=>({...current,[u.user_id]:!current[u.user_id]}))} aria-label={visible[u.user_id] ? 'شاردنەوەی وشەی نهێنی' : 'نیشاندانی وشەی نهێنی'} title={visible[u.user_id] ? 'شاردنەوە' : 'نیشاندان'}>{visible[u.user_id] ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div></td>
            <td><button className="primary" type="button" disabled={saving===u.user_id || !(passwords[u.user_id] || '')} onClick={()=>void savePassword(u)}>{saving===u.user_id ? 'پاشەکەوت دەکرێت...' : <><Save size={15}/> پاشەکەوت</>}</button>{rowMessages[u.user_id] && <small className="muted" style={{display:'block',marginTop:5}}>{rowMessages[u.user_id]}</small>}</td>
          </tr>)}
          {!users.length && <tr><td colSpan={5} className="muted">هیچ بەکارهێنەرێک تۆمار نەکراوە.</td></tr>}
        </tbody>
      </table>
    </div>}
    <p className="muted">ئەم خانەیە بۆ دانانی وشەی نهێنیی نوێی هەر هەژمارێکە؛ دوگمەی چاوی تەنها ئەو وشە نوێیەی تۆ نووسیوتە نیشان دەدات. وشەی کۆن نیشان نادرێت.</p>
  </section>
}
