import { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import type { FormEvent } from 'react'
import { supabase } from './lib/supabase'

type ManagedUser = { user_id: string; username: string; display_name: string }
type Payload = { users: ManagedUser[] }

export default function AdminUserMonitoring() {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [passwords, setPasswords] = useState<Record<string, string>>({})
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({})
  const [savingUserId, setSavingUserId] = useState('')
  const [message, setMessage] = useState('')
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

  async function saveNewPassword(userId: string) {
    const password = passwords[userId] || ''
    if (!supabase || !password || savingUserId) return
    setSavingUserId(userId)
    setError('')
    setMessage('')
    const { data, error: updateError } = await supabase.functions.invoke('milakat-admin-update-user', {
      body: { user_id: userId, password }
    })
    let failure = data?.error || ''
    if (updateError) {
      try {
        const response = (updateError as unknown as { context?: Response }).context
        const body = response ? await response.clone().json() as { error?: string } : null
        failure = body?.error || updateError.message
      } catch {
        failure = updateError.message
      }
    }
    if (failure) {
      setError(failure)
    } else {
      setMessage('وشەی نهێنی بە سەرکەوتوویی نوێکرایەوە.')
      setPasswords(current => ({ ...current, [userId]: '' }))
      setVisiblePasswords(current => ({ ...current, [userId]: false }))
    }
    setSavingUserId('')
  }

  function submitPassword(event: FormEvent<HTMLFormElement>, userId: string) {
    event.preventDefault()
    void saveNewPassword(userId)
  }

  return <section className="panel admin-user-monitoring" dir="rtl">
    <div className="panel-head"><div><h2>چاودێری بەكارهێنەران</h2></div></div>
    {error && <p className="error">{error}</p>}
    {message && <p className="success">{message}</p>}
    {loading ? <p className="muted">لیستی بەکارهێنەران بار دەکرێت...</p> : <div className="admin-monitoring-table-wrap">
      <table className="admin-monitoring-table">
        <thead><tr><th>ژمارە</th><th>ناوی بەکارهێنەر</th><th>ناوی خوازراو</th><th>وشەی نهێنی</th></tr></thead>
        <tbody>
          {users.map((u, index) => <tr key={u.user_id}>
            <td className="monitoring-number">{index + 1}</td>
            <td>{u.username}</td>
            <td>{u.display_name || '—'}</td>
            <td>
              <form onSubmit={event => submitPassword(event, u.user_id)} style={{ minWidth: 220 }}>
                <div className="password-field">
                  <input
                    data-password-field="true"
                    dir="ltr"
                    style={{ textAlign: 'left', width: '100%' }}
                    type={visiblePasswords[u.user_id] ? 'text' : 'password'}
                    value={passwords[u.user_id] || ''}
                    onChange={event => setPasswords(current => ({ ...current, [u.user_id]: event.target.value }))}
                    placeholder="وشەی نهێنیی نوێ بنووسە"
                    autoComplete="new-password"
                    aria-label={`وشەی نهێنی بۆ ${u.username}`}
                    disabled={!!savingUserId}
                  />
                  <button
                    className="password-toggle"
                    type="button"
                    onClick={() => setVisiblePasswords(current => ({ ...current, [u.user_id]: !current[u.user_id] }))}
                    aria-label={visiblePasswords[u.user_id] ? 'شاردنەوەی وشەی نهێنی' : 'نیشاندانی وشەی نهێنی'}
                    title={visiblePasswords[u.user_id] ? 'شاردنەوە' : 'نیشاندان'}
                  >
                    {visiblePasswords[u.user_id] ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <button type="submit" disabled={!passwords[u.user_id] || !!savingUserId} style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap', border: 0 }}>
                  پاشەکەوتکردنی وشەی نهێنی
                </button>
                {savingUserId === u.user_id && <small className="muted">پاشەکەوت دەکرێت...</small>}
              </form>
            </td>
          </tr>)}
          {!users.length && <tr><td colSpan={4} className="muted">هیچ بەکارهێنەرێک تۆمار نەکراوە.</td></tr>}
        </tbody>
      </table>
    </div>}
  </section>
}
