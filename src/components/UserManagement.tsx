import { useEffect, useState } from 'react'
import { ShieldCheck, Users, Save, RefreshCw } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Permission = { code: string; name: string }
type ManagedUser = { user_id: string; email: string | null; role_code: string | null; permissions: string[] }
type Payload = { users: ManagedUser[]; permission_catalog: Permission[] }

const roleNames: Record<string, string> = {
  department_manager: 'بەڕێوەبەری فەرمانگە',
  data_entry: 'تۆمارکەری داتا',
  viewer: 'بینەر'
}

export default function UserManagement() {
  const [payload, setPayload] = useState<Payload>({ users: [], permission_catalog: [] })
  const [selected, setSelected] = useState('')
  const [role, setRole] = useState('viewer')
  const [permissions, setPermissions] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load() {
    if (!supabase) return
    setLoading(true); setError('')
    const { data, error } = await supabase.rpc('milakat_admin_list_users')
    if (error) { setError('نەتوانرا لیستی بەکارهێنەران باربکرێت.'); setLoading(false); return }
    const next = data as Payload
    setPayload(next)
    const first = next.users.find(u => u.role_code !== 'system_admin')
    if (!selected && first) choose(first, next)
    else if (selected) {
      const current = next.users.find(u => u.user_id === selected)
      if (current) choose(current, next)
    }
    setLoading(false)
  }

  function choose(user: ManagedUser, source = payload) {
    setSelected(user.user_id)
    setRole(user.role_code && roleNames[user.role_code] ? user.role_code : 'viewer')
    setPermissions(user.permissions ?? [])
  }

  useEffect(() => { void load() }, [])

  async function save() {
    if (!supabase || !selected) return
    setSaving(true); setError(''); setNotice('')
    const { error } = await supabase.rpc('milakat_admin_set_user_access', {
      target_user_id: selected,
      new_role_code: role,
      new_permission_codes: permissions
    })
    if (error) setError('گۆڕانکارییەکان پاشەکەوت نەکران. تکایە دەسەڵاتەکان بپشکنە.')
    else { setNotice('دەسەڵاتەکان بە سەرکەوتوویی پاشەکەوت کران.'); await load() }
    setSaving(false)
  }

  const current = payload.users.find(u => u.user_id === selected)
  return <section className="panel user-management" dir="rtl">
    <div className="panel-head">
      <div><h2><Users size={19}/> بەڕێوەبردنی بەکارهێنەران و مۆڵەتەکان</h2><p className="muted">تەنها سەرپەرشتیاری میلاكات دەتوانێت دەسەڵاتەکان دیاری بکات.</p></div>
      <button className="secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> نوێکردنەوە</button>
    </div>
    {error && <p className="error">{error}</p>}
    {notice && <p className="success">{notice}</p>}
    {loading ? <p className="muted">چاوەڕێ بکە...</p> : <>
      <div className="admin-protected"><ShieldCheck size={18}/><span>هەژماری سەرپەرشتیاری میلاكات پارێزراوە و هیچ کەسێکی تر ناتوانێت ئەم ڕۆڵە وەربگرێت.</span></div>
      <div className="user-admin-grid">
        <div className="user-list">
          <h3>لیستی بەکارهێنەران ({payload.users.length})</h3>
          {payload.users.map(u => <button key={u.user_id} className={'user-choice '+(selected===u.user_id?'chosen':'')} disabled={u.role_code==='system_admin'} onClick={() => choose(u)}>
            <span><b>{u.email || 'بەکارهێنەری بێ ئیمەیڵ'}</b><small>{roleNames[u.role_code || ''] || (u.role_code==='system_admin'?'سەرپەرشتیاری میلاكات':'بێ ڕۆڵ')}</small></span>
            {u.role_code==='system_admin' && <ShieldCheck size={17}/>}
          </button>)}
          {!payload.users.length && <p className="muted">هێشتا بەکارهێنەرێک نییە.</p>}
        </div>
        <div className="user-access">
          <h3>ڕێکخستنی دەسەڵات</h3>
          {current ? <>
            <p className="selected-email">{current.email}</p>
            <label>ڕۆڵی بەکارهێنەر</label>
            <select value={role} onChange={e=>setRole(e.target.value)}>
              <option value="department_manager">بەڕێوەبەری فەرمانگە</option>
              <option value="data_entry">تۆمارکەری داتا</option>
              <option value="viewer">بینەر</option>
            </select>
            <h4>مۆڵەتەکان</h4>
            <div className="permission-list">
              {payload.permission_catalog.map(p => <label className="permission-option" key={p.code}>
                <input type="checkbox" checked={permissions.includes(p.code)} onChange={e=>setPermissions(old=>e.target.checked?[...old,p.code]:old.filter(x=>x!==p.code))}/>
                <span>{p.name}</span>
              </label>)}
            </div>
            <button className="primary save-access" onClick={() => void save()} disabled={saving}><Save size={16}/>{saving?'پاشەکەوت دەکرێت...':'پاشەکەوتکردنی دەسەڵاتەکان'}</button>
          </> : <p className="muted">بەکارهێنەرێک هەڵبژێرە بۆ دیاریکردنی دەسەڵاتەکانی.</p>}
        </div>
      </div>
    </>}
  </section>
}
