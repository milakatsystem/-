import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, X, Search, RefreshCw } from 'lucide-react'
import { supabase } from './lib/supabase'
import { toArabicDigits, toLatinDigits } from './lib/digits'

type Row = Record<string, any>
const fields: [string,string][] = [
 ['main_code','کۆدی سەرەکی'],['governorate','ناوی پارێزگا'],['district','ناوی قەزا'],['department_name','ناوی فەرمانگە'],['employee_no','ژمارە'],
 ['grade','پلە'],['stage','قۆناغ'],['first_name','ناوی یەکەم'],['second_name','ناوی دووەم'],['third_name','ناوی سێیەم'],['fourth_name','ناوی چوارەم'],
 ['gender','ڕەگەز'],['certificate','بڕوانامە'],['specialization','پسپۆڕی'],['certificate_year','ساڵی بڕوانامە'],['employee_address','ناونیشانی فەرمانبەری'],
 ['date_of_birth','بەرواری لەدایکبوون'],['milak_type','جۆری میلاک'],['employment_date','بەرواری دامەزراندن'],['salary_amount','بڕی مووچە'],['biometric_code','کۆدی بایۆمێتری'],['upn','کۆدی UPN'],['residence_address','ناونیشانی نیشتەجێ بون'],['notes','تێبینی']
]
const latin = (v:any) => toLatinDigits(String(v ?? '')).trim()
const normalizedDate = (v:any) => v ? toArabicDigits(String(v).slice(0,10).replace(/-/g,'/')) : ''
export default function PermanentEmployeeRegisterPage(){
 const [code,setCode]=useState(''),[draft,setDraft]=useState(''),[rows,setRows]=useState<Row[]>([]),[index,setIndex]=useState(0)
 const [loading,setLoading]=useState(false),[error,setError]=useState(''),[modal,setModal]=useState(true)
 const current=rows[index] || null
 const merged=useMemo(()=>current?({...current,...(current.form_data||{}),...(current.permanent_details||{})}):{},[current])
 async function searchCode(value:string){
  const mainCode=latin(value)
  if(!mainCode){setError('کۆدی سەرەکی بنووسە.');return}
  if(!supabase){setError('پەیوەندی بە داتابەیس ئامادە نییە.');return}
  setLoading(true);setError('');setRows([]);setIndex(0)
  try{
   const dep=await supabase.from('departments').select('id,main_code,governorate,district,department_name').eq('main_code',mainCode).maybeSingle()
   if(dep.error) throw dep.error
   if(!dep.data){setError('هیچ فەرمانگەیەک بەو کۆدی سەرەکییە نەدۆزرایەوە.');return}
   const result=await supabase.from('employees').select('*').eq('employment_type','permanent').eq('department_id',dep.data.id).neq('status','inactive').order('employee_no',{ascending:true})
   if(result.error) throw result.error
   const employees=result.data||[]
   if(!employees.length){setError('هیچ فەرمانبەرێکی هەمیشەیی بۆ ئەم کۆدە تۆمار نەکراوە.');return}
   const ids=employees.map((r:any)=>r.id)
   const detail=await supabase.from('permanent_employee_details').select('employee_id,grade,stage,grade_year').in('employee_id',ids)
   if(detail.error) throw detail.error
   const byId=new Map((detail.data||[]).map((r:any)=>[r.employee_id,r]))
   const joined=employees.map((r:any)=>({...r,governorate:dep.data.governorate,district:dep.data.district,department_name:dep.data.department_name,main_code:dep.data.main_code,permanent_details:byId.get(r.id)||{}}))
   joined.sort((a:any,b:any)=>Number(latin(a.employee_no))-Number(latin(b.employee_no)))
   setRows(joined);setCode(mainCode);setDraft(mainCode);setModal(false)
  }catch(e:any){setError('بارکردنی زانیارییەکان سەرکەوتوو نەبوو. تکایە دووبارە هەوڵ بدە.')}
  finally{setLoading(false)}
 }
 useEffect(()=>{setModal(true)},[])
 const display=(key:string,value:any)=>{
  if(value===null||value===undefined||value==='')return '—'
  if(['date_of_birth','employment_date'].includes(key))return normalizedDate(value)
  if(key==='salary_amount')return toArabicDigits(Number(value).toLocaleString('en-US'))+' دینار'
  return toArabicDigits(String(value))
 }
 const move=(n:number)=>setIndex(v=>Math.max(0,Math.min(rows.length-1,v+n)))
 return <section className="panel data-module" dir="rtl">
  <div className="panel-head"><div><h2>تۆماری فەرمانبەرانی هەمیشەیی</h2><p className="muted">پیشاندانی تەنهاخوێندنەوەی زانیاری فەرمانبەرانی تۆمارکراو بە کۆدی سەرەکی</p></div>
   <button type="button" className="secondary" onClick={()=>{setDraft(code);setModal(true);setError('')}}><Search size={15}/> گۆڕینی کۆدی سەرەکی</button>
  </div>
  {loading&&<p className="muted">چاوەڕێ بکە...</p>}
  {error&&!modal&&<p className="error">{error}</p>}
  {current&&<><div className="panel-head"><strong>{toArabicDigits(current.full_name||[current.first_name,current.second_name,current.third_name,current.fourth_name].filter(Boolean).join(' '))}</strong><span className="muted">فەرمانبەر {toArabicDigits(String(index+1))} لە {toArabicDigits(String(rows.length))}</span></div>
   <div className="record-grid">{fields.map(([key,label])=><label key={key} className={key==='notes'?'wide':''}><span>{label}</span><input value={display(key,merged[key])} readOnly aria-readonly="true"/></label>)}</div>
   <div className="form-actions" style={{display:'flex',flexWrap:'wrap',gap:8,justifyContent:'center',marginTop:20}}>
    <button type="button" className="secondary" disabled={index===0} onClick={()=>setIndex(0)}><ChevronsRight size={16}/> یەکەم فەرمانبەر</button>
    <button type="button" className="secondary" disabled={index===0} onClick={()=>move(-1)}><ChevronRight size={16}/> فەرمانبەری پێشوو</button>
    <button type="button" className="secondary" disabled={index>=rows.length-1} onClick={()=>move(1)}>فەرمانبەری دواتر <ChevronLeft size={16}/></button>
    <button type="button" className="secondary" disabled={index>=rows.length-1} onClick={()=>setIndex(rows.length-1)}>دوایین فەرمانبەر <ChevronsLeft size={16}/></button>
   </div>
  </>}
  {!current&&!loading&&!error&&<p className="muted">کۆدی سەرەکی بنووسە بۆ پیشاندانی فەرمانبەرەکان.</p>}
  {modal&&<div className="milakat-warning-backdrop" role="dialog" aria-modal="true" aria-labelledby="permanent-register-title"><div className="milakat-warning-card" style={{maxWidth:460,width:'min(92vw,460px)'}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><h3 id="permanent-register-title">تۆماری فەرمانبەرانی هەمیشەیی</h3><button type="button" className="icon-btn" aria-label="داخستن" onClick={()=>{setModal(false);setError('')}}><X size={18}/></button></div><p>کۆدی سەرەکی فەرمانگە بنووسە.</p><form onSubmit={e=>{e.preventDefault();void searchCode(draft)}}><input autoFocus value={toArabicDigits(draft)} onChange={e=>setDraft(latin(e.target.value))} placeholder="کۆدی سەرەکی" autoComplete="off"/><div className="form-actions"><button className="primary" type="submit" disabled={loading||!draft.trim()}>{loading?'چاوەڕێ بکە...':'پیشاندانی فەرمانبەران'}</button><button type="button" className="secondary" onClick={()=>setModal(false)}>داخستن</button></div></form>{error&&<p className="error">{error}</p>}</div></div>}
 </section>
}
