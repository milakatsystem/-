import { useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'
type Employee = Record<string, any>
const arabic = (v: unknown) => String(v ?? '').replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
const latin = (v: unknown) => String(v ?? '').replace(/[٠-٩۰-۹]/g, d => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10))
const numeric = (v: unknown) => { const n=Number(latin(v)); return Number.isFinite(n)?n:Number.MAX_SAFE_INTEGER }
const dateLabel = (v: unknown) => { if(!v)return ''; const p=String(v).slice(0,10).split(/[-/]/); return p.length===3?arabic(p.join('/')):arabic(v) }
export default function RetirementPage({employmentType}:{employmentType:'permanent'|'contract'}) {
 const [from,setFrom]=useState('1960-01-01'),[to,setTo]=useState('1960-12-31'),[rows,setRows]=useState<Employee[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState('')
 const title=employmentType==='permanent'?'خانەنیشینی ساڵانە/هەمیشەیی':'خانەنیشینی/فەرمانبەری گرێبەست'
 async function search(){
  if(!supabase){setError('پەیوەندی بە داتابەیس ئامادە نییە.');return}
  if(!from||!to||from>to){setError('تکایە دوو بەرواری دروست هەڵبژێرە.');setRows([]);return}
  setLoading(true);setError('')
  const {data,error:e}=await supabase.from('employees').select('*').eq('employment_type',employmentType).neq('status','inactive').gte('date_of_birth',from).lte('date_of_birth',to).order('employee_no')
  if(e){setError('خوێندنەوەی زانیاری فەرمانبەران سەرکەوتوو نەبوو.');setRows([]);setLoading(false);return}
  const list=data||[],depIds=Array.from(new Set(list.map((x:Employee)=>x.department_id).filter(Boolean))),ids=list.map((x:Employee)=>x.id)
  const [deps,grades]=await Promise.all([
   depIds.length?supabase.from('departments').select('id,department_name').in('id',depIds):Promise.resolve({data:[],error:null} as any),
   employmentType==='permanent'&&ids.length?supabase.from('permanent_employee_details').select('employee_id,grade').in('employee_id',ids):Promise.resolve({data:[],error:null} as any)
  ])
  if(deps.error||grades.error)setError('هەندێک لە وردەکارییەکان نەخوێندرایەوە.')
  const dm=new Map((deps.data||[]).map((x:any)=>[x.id,x.department_name])),gm=new Map((grades.data||[]).map((x:any)=>[x.employee_id,x.grade]))
  setRows(list.map((x:Employee)=>({...x,department_label:dm.get(x.department_id)||x.form_data?.department_name||'',grade_label:gm.get(x.id)||x.form_data?.grade||x.grade||''})).sort((a:Employee,b:Employee)=>numeric(a.employee_no)-numeric(b.employee_no)))
  setLoading(false)
 }
 useEffect(()=>{void search()},[employmentType])
 return <section className="panel module-panel">
  <div className="panel-head"><div><h2>{title}</h2><p className="muted">فەرمانبەران بەپێی بەرواری لەدایکبوون لە نێوان دوو بەرواردا دەستنیشان دەکرێن</p></div></div>
  <div className="record-form"><div className="form-heading"><h3>دیاریکردنی سنووری بەروار</h3></div><div className="record-grid">
   <label><span>بەرواری یەکەم</span><input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
   <label><span>بەرواری دووەم</span><input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
  </div><div className="form-actions"><button className="primary compact" onClick={()=>void search()} disabled={loading}>{loading?'چاوەڕێ بکە...':'پیشاندانی فەرمانبەران'}</button></div></div>
  {error&&<p className="error">{error}</p>}
  <div className="stat-card" style={{margin:'16px 0'}}><div className="stat-top"><span>کۆی گشتی فەرمانبەران لە نێوان دوو بەروار</span></div><strong>{arabic(rows.length)}</strong></div>
  <div className="data-table-wrap"><table className="data-table"><thead><tr><th>ژمارە</th><th>ناوی فەرمانگە</th><th>پلە</th><th>ناوی چواری</th><th>بەرواری لەدایکبوون</th></tr></thead><tbody>
   {rows.map((x,i)=><tr key={x.id}><td>{arabic(i+1)}</td><td>{x.department_label}</td><td>{x.grade_label}</td><td>{x.full_name||x.form_data?.full_name||''}</td><td>{dateLabel(x.date_of_birth||x.form_data?.date_of_birth)}</td></tr>)}
  </tbody></table></div>
  {!loading&&!rows.length&&<p className="muted empty-result">هیچ فەرمانبەرێک لەم سنووری بەروارەدا نەدۆزرایەوە.</p>}
 </section>
}