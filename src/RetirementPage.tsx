import { useRef, useState } from 'react'
import { supabase } from './lib/supabase'

type Employee = Record<string, any>
type DateStep = 'first' | 'second'
const arabic = (v: unknown) => String(v ?? '').replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
const latin = (v: unknown) => String(v ?? '').replace(/[٠-٩۰-۹]/g, d => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10))
const numeric = (v: unknown) => { const n=Number(latin(v)); return Number.isFinite(n)?n:Number.MAX_SAFE_INTEGER }
const dateLabel = (v: unknown) => { if(!v)return ''; const p=String(v).slice(0,10).split(/[-/]/); return p.length===3?arabic(p.join('/')):arabic(v) }
const toISO = (value:string) => {
 const v=latin(value).trim().replace(/[.\-]/g,'/').replace(/\s+/g,'')
 const m=v.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/)
 if(!m)return null
 const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3])
 if(y<1||mo<1||mo>12||d<1||d>31)return null
 const dt=new Date(Date.UTC(y,mo-1,d))
 if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d)return null
 return m[1] + '-' + String(mo).padStart(2,'0') + '-' + String(d).padStart(2,'0')
}
const formatDate = (value:string) => { const iso=toISO(value); return iso?arabic(iso.replace(/-/g,'/')):arabic(value) }

function todayDate(){const now=new Date();return `${now.getFullYear()}/${String(now.getMonth()+1).padStart(2,'0')}/${String(now.getDate()).padStart(2,'0')}`}

export default function RetirementPage({employmentType}:{employmentType:'permanent'|'contract'}) {
 const [from,setFrom]=useState(todayDate)
 const [to,setTo]=useState(todayDate)
 const [step,setStep]=useState<DateStep>('first')
 const [modalOpen,setModalOpen]=useState(true)
 const [rows,setRows]=useState<Employee[]>([])
 const [loading,setLoading]=useState(false)
 const [error,setError]=useState('')
 const [hasSearched,setHasSearched]=useState(false)
 const [dateEditing,setDateEditing]=useState(false)
 const dateInputRef=useRef<HTMLInputElement>(null)
 const title=employmentType==='permanent'?'خانەنیشینی ساڵانە/هەمیشەیی':'خانەنیشینی/فەرمانبەری گرێبەست'

 async function showResults(){
  const active=readCurrentISO()
  const start=step==='first'?active:toISO(from),end=step==='second'?active:toISO(to)
  if(start)setFrom(start.replace(/-/g,'/'))
  if(end)setTo(end.replace(/-/g,'/'))
  if(!start||!end||start>end){setError('تکایە دوو بەرواری دروست بە شێوازی ساڵ/مانگ/ڕۆژ بنووسە.');setStep(!start?'first':'second');setModalOpen(true);return}
  if(!supabase){setError('پەیوەندی بە داتابەیس ئامادە نییە.');return}
  setLoading(true);setError('');setModalOpen(false);setHasSearched(true)
  const {data,error:e}=await supabase.from('employees').select('*').eq('employment_type',employmentType).neq('status','inactive').gte('date_of_birth',start).lte('date_of_birth',end)
  if(e){setError('خوێندنەوەی زانیاری فەرمانبەران سەرکەوتوو نەبوو.');setRows([]);setLoading(false);return}
  const list=data||[]
  const depIds=Array.from(new Set(list.map((x:Employee)=>x.department_id).filter(Boolean)))
  const ids=list.map((x:Employee)=>x.id)
  const [deps,grades]=await Promise.all([
   depIds.length?supabase.from('departments').select('id,department_name').in('id',depIds):Promise.resolve({data:[],error:null} as any),
   employmentType==='permanent'&&ids.length?supabase.from('permanent_employee_details').select('employee_id,grade').in('employee_id',ids):Promise.resolve({data:[],error:null} as any)
  ])
  if(deps.error||grades.error)setError('هەندێک لە وردەکارییەکان نەخوێندرایەوە.')
  const dm=new Map((deps.data||[]).map((x:any)=>[x.id,x.department_name]))
  const gm=new Map((grades.data||[]).map((x:any)=>[x.employee_id,x.grade]))
  setRows(list.map((x:Employee)=>({...x,department_label:dm.get(x.department_id)||x.form_data?.department_name||'',grade_label:gm.get(x.id)||x.form_data?.grade||x.grade||''})).sort((a:Employee,b:Employee)=>numeric(a.employee_no)-numeric(b.employee_no)))
  setLoading(false)
 }
 function openStep(next:DateStep){setStep(next);setError('');setModalOpen(true)}
 const currentValue=step==='first'?from:to
 const setCurrentValue=step==='first'?setFrom:setTo
 const readCurrentISO=()=>toISO(dateInputRef.current?.value ?? currentValue)
 return <section className="panel module-panel retirement-page">
  <div className="panel-head"><div><h2>{title}</h2><p className="muted">فەرمانبەران بەپێی بەرواری لەدایکبوون لە نێوان دوو بەرواردا دەستنیشان دەکرێن</p></div><button className="primary compact" onClick={()=>openStep('first')}>دیاریکردنی بەروارەکان</button></div>
  {modalOpen&&<div className="retirement-date-backdrop" role="presentation"><div className="retirement-date-modal" role="dialog" aria-modal="true" aria-labelledby="retirement-date-title" dir="rtl">
   <div className="retirement-date-modal-head"><h2 id="retirement-date-title">{step==='first'?'بەرواری یەکەم':'بەرواری دووەم'}</h2><button type="button" className="retirement-date-close" onClick={()=>setModalOpen(false)} aria-label="داخستن">×</button></div>
   <p>{step==='first'?'تکایە بەرواری یەکەم بنووسە':'تکایە بەرواری دووەم بنووسە'}</p>
   <label className="retirement-date-label">{step==='first'?'بەرواری یەکەم':'بەرواری دووەم'}
    <input ref={dateInputRef} className="retirement-date-input" autoFocus type="text" inputMode="numeric" dir="ltr" placeholder="١٩٦٠/٠٧/٠١" value={dateEditing?latin(currentValue):formatDate(currentValue)} onFocus={()=>setDateEditing(true)} onChange={e=>{const raw=latin(e.target.value).replace(/[^0-9/.-]/g,'').replace(/[.-]/g,'/').slice(0,10);const normalized=toISO(raw);setCurrentValue(normalized?normalized.replace(/-/g,'/'):raw)}} onBlur={()=>{const raw=latin(dateInputRef.current?.value ?? currentValue);const normalized=toISO(raw);if(normalized)setCurrentValue(normalized.replace(/-/g,'/'));setDateEditing(false)}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();const normalized=readCurrentISO();if(normalized)setCurrentValue(normalized.replace(/-/g,'/'));if(step==='first'){if(normalized)openStep('second');else setError('بەرواری یەکەم بە شێوەی ١٩٦٠/٠٧/٠١ بنووسە.')}else if(normalized)void showResults()}}}/>
   </label>
   {error&&<p className="error retirement-date-error">{error}</p>}
   <div className="retirement-date-actions">
    {step==='first'?<button className="primary" type="button" onClick={()=>{const normalized=readCurrentISO();if(!normalized){setError('بەرواری یەکەم بە شێوەی ١٩٦٠/٠٧/٠١ بنووسە.');return}setFrom(normalized.replace(/-/g,'/'));openStep('second')}}>بەرواری دووەم</button>:<><button className="secondary" type="button" onClick={()=>openStep('first')}>گەڕانەوە بۆ بەرواری یەکەم</button><button className="primary" type="button" onClick={()=>void showResults()} disabled={loading}>{loading?'چاوەڕێ بکە...':'نیشاندان'}</button></>}
   </div>
  </div></div>}
  <div className="retirement-range-summary"><span>بەرواری یەکەم: <b>{formatDate(from)}</b></span><span>بەرواری دووەم: <b>{formatDate(to)}</b></span><button className="secondary" onClick={()=>openStep('first')}>گۆڕینی بەروارەکان</button></div>
  {error&&!modalOpen&&<p className="error">{error}</p>}
  <div className="stat-card retirement-total" style={{margin:'16px 0'}}><div className="stat-top"><span>کۆی گشتی فەرمانبەران</span></div><strong>{arabic(rows.length)}</strong></div>
  {loading&&<p className="muted">تکایە چاوەڕێ بکە...</p>}
  <div className="data-table-wrap"><table className="data-table"><thead><tr><th>ژمارە</th><th>ناوی فەرمانگە</th><th>پلە</th><th>ناوی چواری</th><th>بەرواری لەدایکبوون</th></tr></thead><tbody>
   {rows.map((x,i)=><tr key={x.id}><td>{arabic(i+1)}</td><td>{x.department_label}</td><td>{x.grade_label}</td><td>{x.full_name||[x.first_name,x.second_name,x.third_name,x.fourth_name].filter(Boolean).join(' ')||x.form_data?.full_name||''}</td><td>{dateLabel(x.date_of_birth||x.form_data?.date_of_birth)}</td></tr>)}
  </tbody></table></div>
  {hasSearched&&!loading&&!rows.length&&<p className="muted empty-result">هیچ فەرمانبەرێک لەم سنووری بەروارەدا نەدۆزرایەوە.</p>}
 </section>
}
