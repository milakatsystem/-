import { useCallback, useEffect, useState } from 'react'
import { supabase } from './lib/supabase'

type AccessKey = {
  id: string
  label: string
  created_at: string
  revoked_at: string | null
  last_used_at: string | null
}
type KeyResponse = { tokens?: AccessKey[]; token?: string; error?: string }

export default function AccessTokenSettings() {
  const [keys, setKeys] = useState<AccessKey[]>([])
  const [newKey, setNewKey] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const callAdmin = useCallback(async (body: { action: 'create' | 'list' | 'revoke'; label?: string; token_id?: string }) => {
    if (!supabase) throw new Error('پەیوەندی بە داتابەیس ئامادە نییە.')
    const { data, error: invokeError } = await supabase.functions.invoke<KeyResponse>('milakat-access-token-admin', { body })
    if (invokeError) {
      let detail = invokeError.message
      try {
        const response = (invokeError as unknown as { context?: Response }).context
        const payload = response ? await response.clone().json() as { error?: string } : null
        detail = payload?.error || detail
      } catch { /* use the original error message */ }
      throw new Error(detail)
    }
    if (data?.error) throw new Error(data.error)
    return data ?? {}
  }, [])

  const loadKeys = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await callAdmin({ action: 'list' })
      setKeys(data.tokens ?? [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'خوێندنەوەی کلیلی Access سەرکەوتوو نەبوو.')
    } finally {
      setLoading(false)
    }
  }, [callAdmin])

  useEffect(() => { void loadKeys() }, [loadKeys])

  async function createKey() {
    setBusy(true); setError(''); setMessage(''); setNewKey('')
    try {
      const data = await callAdmin({ action: 'create', label: 'Access 2024' })
      if (!data.token) throw new Error('کلیل دروست بوو، بەڵام وەرگرتنی کلیلەکە پشتڕاست نەکرایەوە.')
      setNewKey(data.token)
      setMessage('کلیلی تایبەتی Access دروست کرا. تەنها ئەم جارە پیشان دەدرێت؛ کۆپیی بکە و لە شوێنێکی پارێزراودا هەڵیبگرە.')
      await loadKeys()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'دروستکردنی کلیلی Access سەرکەوتوو نەبوو.')
    } finally { setBusy(false) }
  }

  async function revokeKey(id: string) {
    if (!window.confirm('دڵنیایت لە هەڵوەشاندنەوەی ئەم کلیلی Access ـە؟ پەیوەندییەکەی Access بە یەکجاری دەوەستێت.')) return
    setBusy(true); setError(''); setMessage('')
    try {
      await callAdmin({ action: 'revoke', token_id: id })
      setMessage('کلیلەکە هەڵوەشێندرایەوە.')
      if (newKey) setNewKey('')
      await loadKeys()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'هەڵوەشاندنەوەی کلیل سەرکەوتوو نەبوو.')
    } finally { setBusy(false) }
  }

  return <section className="panel" dir="rtl">
    <div className="panel-head"><div><h2>پەیوەندی Microsoft Access 2024</h2><p className="muted">کلیلی تایبەتی خوێندنەوەی داتای هەژمارەکەت؛ بەبێ دەستکاری یان نووسینەوە لەسەر داتای میلاكات.</p></div></div>
    <div className="notice">ئەم کلیلە تەنها بۆ داتای فەرمانبەرانی هەمیشەیی هەژمارەکەتە، چالاک و ناچالاک. هیچ دەسەڵاتی زیادکردن، دەستکاریکردن یان سڕینەوەی داتا نییە.</div>
    <div className="form-actions"><button type="button" className="primary" disabled={busy} onClick={() => void createKey()}>{busy ? 'تکایە چاوەڕێ بکە...' : 'دروستکردنی کلیلی Access 2024'}</button><button type="button" className="secondary" disabled={busy} onClick={() => void loadKeys()}>نوێکردنەوەی لیست</button></div>
    {message && <p className="success">{message}</p>}{error && <p className="error">{error}</p>}
    {newKey && <div className="panel" style={{marginTop:14}}>
      <label>کلیلی Access ـەکەت — تەنها یەک جار پیشان دەدرێت</label>
      <textarea readOnly rows={3} dir="ltr" value={newKey}/>
      <button type="button" className="secondary" onClick={() => void navigator.clipboard.writeText(newKey)}>کۆپیکردنی کلیل</button>
    </div>}
    <h3 style={{marginTop:18}}>کلیلەکان</h3>
    {loading ? <p className="muted">لیستی کلیلەکان دەخوێندرێتەوە...</p> : keys.length === 0 ? <p className="muted">هیچ کلیلی Access ـێک دروست نەکراوە.</p> : <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',textAlign:'right'}}><thead><tr>{['ناوی کلیل','بەرواری دروستکردن','دوایین بەکارهێنان','دۆخ','کردار'].map(x=><th key={x} style={{padding:10,borderBottom:'1px solid var(--border, #344054)',whiteSpace:'nowrap'}}>{x}</th>)}</tr></thead><tbody>{keys.map(key=><tr key={key.id}><td style={{padding:10,borderBottom:'1px solid var(--border, #344054)'}}>{key.label}</td><td style={{padding:10,borderBottom:'1px solid var(--border, #344054)'}}>{new Date(key.created_at).toLocaleString('en-GB')}</td><td style={{padding:10,borderBottom:'1px solid var(--border, #344054)'}}>{key.last_used_at ? new Date(key.last_used_at).toLocaleString('en-GB') : 'هێشتا بەکارنەهاتووە'}</td><td style={{padding:10,borderBottom:'1px solid var(--border, #344054)'}}>{key.revoked_at ? 'هەڵوەشێندراوە' : 'چالاک'}</td><td style={{padding:10,borderBottom:'1px solid var(--border, #344054)'}}>{!key.revoked_at && <button type="button" className="danger-dashboard-button" disabled={busy} onClick={() => void revokeKey(key.id)}>هەڵوەشاندنەوە</button>}</td></tr>)}</tbody></table></div>}
    <p className="muted">کلیلی Access تەنها بە دەستی سەرپەرشتیار دروست دەکرێت. هەر کلیلێک بە تەنها دەتوانرێت هەڵبوەشێندرێتەوە؛ ئەمە کاریگەری لەسەر هەژمار، داتا و بەشەکانی تری سیستەم نییە.</p>
  </section>
}
