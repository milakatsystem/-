import { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { supabase } from './lib/supabase'

type ManagedUser = { user_id: string; username: string; display_name: string }
type Payload = { users: ManagedUser[] }

export default function AdminUserMonitoring() {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({})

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

  return <section className="panel admin-user-monitoring" dir="rtl">
    <div className="panel-head"><div><h2>چاودێری بەكارهێنەران</h2></div></div>
    {error && <p className="error">{error}</p>}
    {loading ? <p className="muted">لیستی بەکارهێنەران بار دەکرێت...</p> : <div className="admin-monitoring-table-wrap">
      <table className="admin-monitoring-table">
        <thead><tr><th>ژمارە</th><th>ناوی بەکارهێنەر</th><th>ناوی خوازراو</th><th>وشەی نهێنی بەکارهێنەر</th></tr></thead>
        <tbody>
          {users.map((u, index) => <tr key={u.user_id}>
            <td className="monitoring-number">{index + 1}</td>
            <td>{u.username}</td>
            <td>{u.display_name || '—'}</td>
            <td>
              <div className="password-field" style={{minWidth:220}}>
                <input
                  data-password-field="true"
                  dir="ltr"
                  style={{textAlign:'left'}}
                  type={visiblePasswords[u.user_id] ? 'text' : 'password'}
                  value=""
                  placeholder="وشەی نهێنی لێرە پیشان نادرێت"
                  readOnly
                  aria-label={`وشەی نهێنی بەکارهێنەر ${u.username}`}
                />
                <button
                  className="password-toggle"
                  type="button"
                  onClick={() => setVisiblePasswords(current => ({...current, [u.user_id]: !current[u.user_id]}))}
                  aria-label={visiblePasswords[u.user_id] ? 'شاردنەوەی وشەی نهێنی' : 'نیشاندانی وشەی نهێنی'}
                  title={visiblePasswords[u.user_id] ? 'شاردنەوە' : 'نیشاندان'}
                >
                  {visiblePasswords[u.user_id] ? <EyeOff size={16}/> : <Eye size={16}/>}
                </button>
              </div>
              <small className="muted" style={{display:'block',marginTop:5}}>
                وشەی نهێنیی ڕەسەن لەم بەشەدا بەردەست نییە.
              </small>
            </td>
          </tr>)}
          {!users.length && <tr><td colSpan={4} className="muted">هیچ بەکارهێنەرێک تۆمار نەکراوە.</td></tr>}
        </tbody>
      </table>
    </div>}
  </section>
}
