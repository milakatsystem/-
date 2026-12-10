import { useState } from 'react'
import { supabase } from './lib/supabase'

const API_URL = 'https://sidpokdtoxqmqgkamkdh.supabase.co/functions/v1/milakat-excel-export'
const toHex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
async function digest(value: string) {
  const bytes = new TextEncoder().encode(value)
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
}
function makeToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return 'mlkt_' + toHex(bytes)
}
export default function ExcelRefreshAccess() {
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  async function createToken() {
    if (!supabase) return
    setBusy(true); setMessage(''); setError(''); setToken('')
    try {
      const { data, error: authError } = await supabase.auth.getUser()
      if (authError || !data.user) throw new Error('پێویستە سەرەتا بچیتە ژوورەوە.')
      const secret = makeToken()
      const token_hash = await digest(secret)
      const { error: saveError } = await supabase.from('excel_refresh_tokens').insert({
        owner_id: data.user.id, token_hash, label: 'Excel Power Query'
      })
      if (saveError) throw saveError
      setToken(secret)
      setMessage('کلیلی Excel دروست کرا. ئەم کلیله تەنها یەک جار پیشان دەدرێت؛ لە شوێنێکی پارێزراودا هەڵیبگرە.')
    } catch (e: any) {
      setError(e?.message || 'دروستکردنی کلیلی Excel سەرکەوتوو نەبوو.')
    } finally { setBusy(false) }
  }
  async function revokeTokens() {
    if (!supabase) return
    setBusy(true); setMessage(''); setError('')
    try {
      const { data, error: authError } = await supabase.auth.getUser()
      if (authError || !data.user) throw new Error('پێویستە سەرەتا بچیتە ژوورەوە.')
      const { error: revokeError } = await supabase.from('excel_refresh_tokens')
        .update({ revoked_at: new Date().toISOString() }).eq('owner_id', data.user.id).is('revoked_at', null)
      if (revokeError) throw revokeError
      setToken('')
      setMessage('هەموو کلیلی Excel ـی ئەم هەژمارە هەڵوەشێنرانەوە.')
    } catch (e: any) { setError(e?.message || 'هەڵوەشاندنەوەی کلیلی Excel سەرکەوتوو نەبوو.') }
    finally { setBusy(false) }
  }
  const powerQuery = (kind: 'permanent' | 'contract' | 'daily_wage') => {
    const safeToken = token.replace(/"/g, '""')
    return 'let\\n    Token = "' + safeToken + '",\\n    Source = Json.Document(Web.Contents("' + API_URL + '", [Headers=[Authorization="Bearer " & Token, Accept="application/json"]])),\\n    Data = Source[' + kind + '],\\n    Result = Table.FromRecords(Data)\\nin\\n    Result'
  }
  return <section className="panel" dir="rtl">
    <div className="panel-head"><div><h2>پەیوەندی Excel و نوێکردنەوەی خۆکار</h2><p className="muted">دەرکردنی سێ جۆری فەرمانبەر بۆ Excel Power Query بە پاراستنی داتای هەر هەژمارێک.</p></div></div>
    <p className="notice">کلیلی تایبەتی Excel دروست بکە. ئەم کلیله تەنها بۆ خوێندنەوەی داتای هەژمارەکەتە؛ وشەی نهێنی و کلیلی سەرەکی Supabase لە Excel دانانرێت.</p>
    <div className="form-actions">
      <button type="button" className="primary" disabled={busy} onClick={() => void createToken()}>{busy ? 'تکایە چاوەڕێ بکە...' : 'دروستکردنی کلیلی Excel'}</button>
      <button type="button" className="secondary" disabled={busy} onClick={() => void revokeTokens()}>هەڵوەشاندنەوەی هەموو کلیلی پێشوو</button>
    </div>
    {message && <p className="success">{message}</p>}{error && <p className="error">{error}</p>}
    {token && <div className="panel" style={{marginTop:16}}>
      <label>کلیلی Excel ـت (تەنها ئەم جارە پیشان دەدرێت)</label>
      <textarea readOnly rows={3} dir="ltr" value={token}/>
      <button type="button" className="secondary" onClick={() => void navigator.clipboard.writeText(token)}>کۆپیکردنی کلیلی Excel</button>
    </div>}
    <p><b>ناونیشانی API</b></p><code dir="ltr">{API_URL}</code>
    <p>کلیلی Excel لە ناو کۆدی Power Query ـدا دادەنرێت؛ پێویست ناکات Named Range دروست بکەیت. دوای دروستکردنی کلیلی نوێ، کۆدی هەر جۆرێک کۆپی بکە.</p>
    {token && (['permanent','contract','daily_wage'] as const).map(kind => <details key={kind} style={{marginTop:10}}>
      <summary>{kind === 'permanent' ? 'فەرمانبەرانی هەمیشەیی' : kind === 'contract' ? 'فەرمانبەرانی گرێبەست' : 'فەرمانبەرانی کرێی ڕۆژانە'} — کۆدی Power Query</summary>
      <pre dir="ltr" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{powerQuery(kind)}</pre>
      <button type="button" className="secondary" onClick={() => void navigator.clipboard.writeText(powerQuery(kind))}>کۆپیکردنی کۆدی ئەم جۆرە</button>
    </details>)}
    <p className="muted">لە Excel: Data → Get Data → From Other Sources → Blank Query → Advanced Editor؛ کۆدی جۆری فەرمانبەری کۆپیکراو دابنێ. بۆ نوێکردنەوە Data → Refresh All. Word Mail Merge هەندێک جار پێویستی بە نوێکردنەوەی recipient list یان داخستن و کردنەوەی Word هەیە.</p>
  </section>
}
