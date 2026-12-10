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
        owner_id: data.user.id, token_hash, label: 'ئێکسڵ - پرسیاری پاوەر'
      })
      if (saveError) throw saveError
      setToken(secret)
      setMessage('کلیلی ئێکسڵ دروست کرا. ئەم کلیلە تەنها یەک جار پیشان دەدرێت؛ لە شوێنێکی پارێزراودا هەڵیبگرە.')
    } catch (e: any) {
      setError(e?.message || 'دروستکردنی کلیلی ئێکسڵ سەرکەوتوو نەبوو.')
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
      setMessage('هەموو کلیلی ئێکسڵی ئەم هەژمارە هەڵوەشێنرانەوە.')
    } catch (e: any) { setError(e?.message || 'هەڵوەشاندنەوەی کلیلی ئێکسڵ سەرکەوتوو نەبوو.') }
    finally { setBusy(false) }
  }
  const powerQuery = (kind: 'permanent' | 'contract' | 'daily_wage') => {
    const safeToken = token.replace(/"/g, '""')
    return 'let\\n    Token = "' + safeToken + '",\\n    Source = Json.Document(Web.Contents("' + API_URL + '", [Headers=[Authorization="Bearer " & Token, Accept="application/json"]])),\\n    Data = Source[' + kind + '],\\n    Result = Table.FromRecords(Data)\\nin\\n    Result'
  }
  return <section className="panel" dir="rtl">
    <div className="panel-head"><div><h2>پەیوەندی ئێکسڵ و نوێکردنەوەی خۆکار</h2><p className="muted">دەرکردنی سێ جۆری فەرمانبەر بۆ ئامرازی پرسیار و نوێکردنەوەی ئێکسڵ، بە پاراستنی داتای هەر هەژمارێک.</p></div></div>
    <p className="notice">کلیلی تایبەتی ئێکسڵ دروست بکە. ئەم کلیلە تەنها بۆ خوێندنەوەی داتای هەژمارەکەتە؛ وشەی نهێنی و کلیلی سەرەکی داتابەیس لە فایلەکەدا دانانرێت.</p>
    <div className="form-actions">
      <button type="button" className="primary" disabled={busy} onClick={() => void createToken()}>{busy ? 'تکایە چاوەڕێ بکە...' : 'دروستکردنی کلیلی ئێکسڵ'}</button>
      <button type="button" className="secondary" disabled={busy} onClick={() => void revokeTokens()}>هەڵوەشاندنەوەی هەموو کلیلی پێشوو</button>
    </div>
    {message && <p className="success">{message}</p>}{error && <p className="error">{error}</p>}
    {token && <div className="panel" style={{marginTop:16}}>
      <label>کلیلی ئێکسڵت (تەنها ئەم جارە پیشان دەدرێت)</label>
      <textarea readOnly rows={3} dir="ltr" value={token}/>
      <button type="button" className="secondary" onClick={() => void navigator.clipboard.writeText(token)}>کۆپیکردنی کلیلی ئێکسڵ</button>
    </div>}
    <p><b>ناونیشانی API</b></p><code dir="ltr">{API_URL}</code>
    <p>کلیلی ئێکسڵ لە ناو کۆدی ئامرازی پرسیاردا دادەنرێت؛ پێویست ناکات ناوی تایبەت بۆ خانەیەک دابنێیت. دوای دروستکردنی کلیلی نوێ، کۆدی هەر جۆرێک کۆپی بکە.</p>
    {token && (['permanent','contract','daily_wage'] as const).map(kind => <details key={kind} style={{marginTop:10}}>
      <summary>{kind === 'permanent' ? 'فەرمانبەرانی هەمیشەیی' : kind === 'contract' ? 'فەرمانبەرانی گرێبەست' : 'فەرمانبەرانی کرێی ڕۆژانە'} — کۆدی پرسیار و نوێکردنەوە</summary>
      <pre dir="ltr" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{powerQuery(kind)}</pre>
      <button type="button" className="secondary" onClick={() => void navigator.clipboard.writeText(powerQuery(kind))}>کۆپیکردنی کۆدی ئەم جۆرە</button>
    </details>)}
    <p className="muted">لە بەرنامەی ئێکسڵ، لە بەشی داتا ئامرازی وەرگرتنی داتا و پاشان پرسیاری بەتاڵ هەڵبژێرە؛ کۆدی کۆپیکراو لە دەستکاریکەری پێشکەوتوودا دابنێ. بۆ نوێکردنەوەی زانیارییەکان، فەرمانی نوێکردنەوەی هەموو داتا بەکاربهێنە. لە بەرنامەی وۆرد، بۆ تێکەڵکردنی نامەکان پێویستە لیستی وەرگرەکان نوێ بکەیتەوە یان بەرنامەکە دابخەیت و دووبارە بیکەیتەوە.</p>
  </section>
}
