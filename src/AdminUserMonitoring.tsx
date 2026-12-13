import { useEffect, useMemo, useState } from 'react'
import { RefreshCw, ShieldCheck } from 'lucide-react'
import { supabase } from './lib/supabase'

type ManagedUser = {
  user_id: string
  username: string
  display_name: string
  created_at?: string | null
  updated_at?: string | null
  last_sign_in_at?: string | null
}
type Payload = { users: ManagedUser[] }

function formatDate(value?: string | null, withTime = false) {
  if (!value) return 'هێشتا چوونەژوورەوەی تۆمار نەکراوە'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('/')
  return withTime ? day + ' ' + [String(date.getHours()).padStart(2, '0'), String(date.getMinutes()).padStart(2, '0')].join(':') : day
}

export default function AdminUserMonitoring() {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')

  async function load() {
    if (!supabase) {
      setError('پەیوەندی بە داتابەیس ئامادە نییە.')
      setLoading(false)
      return
    }
    setLoading(true)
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

  const filteredUsers = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    if (!term) return users
    return users.filter(user => user.username.toLocaleLowerCase().includes(term) || user.display_name.toLocaleLowerCase().includes(term))
  }, [users, query])

  return <section className="panel admin-user-monitoring" dir="rtl">
    <div className="panel-head">
      <div><h2>چاودێری بەكارهێنەران</h2><p className="muted">زانیاریی هەژمارەکان و کاتی چالاکیی بەکارهێنەران.</p></div>
      <button className="secondary" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={16}/> {loading ? 'نوێ دەکرێتەوە...' : 'نوێکردنەوە'}</button>
    </div>
    <div className="admin-monitoring-security"><ShieldCheck size={19}/><span>ئەم بەشە تەنها بۆ سەرپەرشتیاری میلاكاتە. وشەی نهێنیی ڕەسەن بە شێوەی پارێزراو هەڵدەگیرێت و لێرە نیشان نادرێت؛ بۆ گۆڕینی وشەی نهێنی، بەشی بەڕێوەبردنی بەکارهێنەران بەکاربهێنە.</span></div>
    <div className="searchbox admin-monitoring-search"><input value={query} onChange={event => setQuery(event.target.value)} placeholder="گەڕان بە ناوی بەکارهێنەر یان ناوی خوازراو..." aria-label="گەڕان لە بەکارهێنەران"/></div>
    {error && <p className="error">{error}</p>}
    {loading ? <p className="muted">لیستی بەکارهێنەران بار دەکرێت...</p> : <div className="admin-monitoring-table-wrap">
      <table className="admin-monitoring-table">
        <thead><tr><th>ژمارە</th><th>ناوی بەکارهێنەر</th><th>ناوی خوازراو</th><th>بەرواری دروستکردنی هەژمار</th><th>دوایین نوێکردنەوەی هەژمار</th><th>دوایین چوونەژوورەوە</th></tr></thead>
        <tbody>
          {filteredUsers.map((user, index) => <tr key={user.user_id}>
            <td className="monitoring-number">{index + 1}</td>
            <td dir="ltr" style={{textAlign:'right'}}>{user.username}</td>
            <td>{user.display_name || '—'}</td>
            <td dir="ltr" style={{textAlign:'right'}}>{formatDate(user.created_at)}</td>
            <td dir="ltr" style={{textAlign:'right'}}>{formatDate(user.updated_at)}</td>
            <td dir="ltr" style={{textAlign:'right'}}>{formatDate(user.last_sign_in_at, true)}</td>
          </tr>)}
          {!filteredUsers.length && <tr><td colSpan={6} className="muted">{query.trim() ? 'هیچ ئەنجامێک نەدۆزرایەوە.' : 'هیچ بەکارهێنەرێک تۆمار نەکراوە.'}</td></tr>}
        </tbody>
      </table>
    </div>}
    <p className="muted admin-monitoring-count">ژمارەی بەکارهێنەرەکان: {filteredUsers.length}</p>
  </section>
}
