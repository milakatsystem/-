import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Search, Plus, Save, RefreshCw, Archive, X } from 'lucide-react'
import { supabase } from './lib/supabase'

type Field = { key:string; label:string; type?:'text'|'date'|'number'|'select'|'textarea'; options?:string[]; required?:boolean; wide?:boolean }
type Row = Record<string, any>
const f=(key:string,label:string,type:Field['type']='text',required=false):Field=>({key,label,type,required})
const common=[
 f('main_code','کۆدی سەرەکی', 'text',true),f('governorate','ناوی پارێزگا'),f('district','ناوی قەزا'),f('department_name','ناوی فەرمانگە'),
 f('employee_no','ژمارە','text',true)
]
const names=[f('first_name','ناوی یەکەم','text',true),f('second_name','ناوی دووەم'),f('third_name','ناوی سێیەم'),f('fourth_name','ناوی چوارەم')]
const identity=[
 {...f('gender','ڕەگەز','select'),options:['نێر','مێ']},f('certificate','بڕوانامە'),f('specialization','پسپۆڕی'),
 f('certificate_year','ساڵی بڕوانامە'),f('employee_address','ناونیشانی فەرمانبەری'),f('date_of_birth','بەرواری لەدایکبوون','date'),
 f('milak_type','جۆری میلاک'),f('employment_date','بەرواری دامەزراندن','date'),f('salary_amount','بڕی مووچە','number'),
 f('biometric_code','کۆدی بایۆمێتری'),f('upn','کۆدی UPN')
]
const grade=[f('grade','پلە'),f('stage','قۆناغ')]
const note=f('notes','تێبینی','textarea')
const permanentFields:Field[]=[...common,...grade,...names,...identity,note]

const permanentInfoFields:Field[]=[
 f('main_code','کۆدی سەرەکی'),f('department_name','ناوی فەرمانگە'),
 f('full_name','ناوی چواری'),{...f('gender','ڕەگەز','select'),options:['نێر','مێ']},
 f('date_of_birth','بەرواری لە دایکبون'),f('certificate','بڕوانامە'),f('specialization','پسپۆڕی'),
 f('certificate_year','ساڵی بڕوانامە'),f('grade','پلە'),f('stage','قۆناغ'),
 f('employee_address','ناونیشانی فەرمانبەری'),f('employment_date','بەرواری دامەزراندن'),
 f('salary_amount','بڕی مووچە','number'),f('biometric_code','کۆدی بایۆمێتری'),
 f('upn','کۆدی UPN'),f('milak_change','گۆڕانکاری میلاكات'),
 f('effective_date','بەرواری دەستبەكاربون'),f('institution_name','ناوی دامەزراوە'),
 f('residence_address','شوێنی نیشتەجێ بون'),f('notes','تێبینی','textarea')
]

const contractFields:Field[]=[...common,...names,...identity,note]
const dailyFields:Field[]=[
 f('main_code','کۆدی سەرەکی','text',true),f('full_name','ناوی چواری','text',true),f('mother_three_name','ناوی سیانی دایک'),
 {...f('gender','ڕەگەز','select'),options:['نێر','مێ']},f('date_of_birth','بەرواری لەدایکبوون','date'),
 f('job_address','ناونیشانی کار'),f('family_status','باری خێزانی'),f('certificate','بڕوانامە'),
 f('residence_address','ناونیشانی نیشتەجێبوون'),f('driver_license_type','جۆری مۆڵەتی شۆفێری'),
 f('appointment_order_no','ژمارەی فەرمانی دامەزراندن'),f('appointment_order_date','بەرواری فەرمانی دامەزراندن','date'),
 f('department_name','ناوی فەرمانگە'),f('national_card_no','ژمارەی کارتی نیشتمانی'),f('family_card_no','ژمارەی خێزانی'),
 f('upn','کۆدی UPN'),f('first_start_date','ڕێکەوتی یەکەم دەستبەکاربوون','date')
]
const movementFields:Record<string,Field[]>={
 'add-permanent':[...common,...grade,...names,...identity,f('milak_change','گۆڕانکاری میلاكات'),f('institution_name','ناوی دامەزراوە'),f('effective_date','بەرواری دەستبەکاربوون','date'),f('related_party','لایەنی پەیوەندیدار'),note],
 'add-contract':[...common,...names,...identity,f('milak_change','گۆڕانکاری میلاكات'),f('institution_name','ناوی دامەزراوە'),f('effective_date','بەرواری دەستبەکاربوون','date'),f('related_party','لایەنی پەیوەندیدار'),note],
 'reduce-permanent':[...common,...grade,...names,...identity,f('milak_change','گۆڕانکاری میلاكات'),f('institution_name','ناوی دامەزراوە'),f('effective_date','بەرواری دەست لەکار هەڵگرتن','date'),f('related_party','لایەنی پەیوەندیدار'),note],
 'reduce-contract':[...common,...names,...identity,f('milak_change','گۆڕانکاری میلاكات'),f('institution_name','ناوی دامەزراوە'),f('effective_date','بەرواری دەست لەکار هەڵگرتن','date'),f('related_party','لایەنی پەیوەندیدار'),note],
 'hire-permanent':[f('certificate','بڕوانامە'),f('grade','پلە'),f('stage','قۆناغ'),f('salary_amount','بڕی مووچە','number')],
 'hire-contract':[f('certificate','بڕوانامە'),f('salary_amount','بڕی مووچە','number')],
 'transfer-permanent':[...common,...grade,...names,...identity,f('milak_change','گۆڕانکاری میلاكات'),f('institution_name','ناوی دامەزراوە'),f('effective_date','بەرواری دەستبەکاربوون','date'),f('order_number','ژمارەی نووسراو'),f('order_date','بەرواری نووسراو','date'),f('related_party','لایەنی پەیوەندیدار'),note],
 'transfer-contract':[...common,...names,...identity,f('milak_change','گۆڕانکاری میلاكات'),f('institution_name','ناوی دامەزراوە'),f('effective_date','بەرواری دەستبەکاربوون','date'),f('order_number','ژمارەی نووسراو'),f('order_date','بەرواری نووسراو','date'),f('related_party','لایەنی پەیوەندیدار'),note]
}
const configs:Record<string,{table:string;title:string;fields:Field[]}> = {
 departments:{table:'departments',title:'کۆدی دامەزراوە',fields:[f('main_code','کۆدی سەرەکی','text',true),f('governorate','ناوی پارێزگا'),f('district','ناوی قەزا'),f('department_name','ناوی فەرمانگە')]},
 responsibles:{table:'department_responsibles',title:'لێپرسراوی فەرمانگە',fields:[f('main_code','کۆدی سەرەکی'),f('governorate','ناوی پارێزگا'),f('district','ناوی قەزا'),f('department_name','ناوی فەرمانگە'),f('responsible_name','ناوی لێپرسراو'),f('employee_address','ناونیشانی فەرمانبەری'),f('certificate','بڕوانامە'),f('responsibility_title','لێپرسارێتی'),f('mobile_number','ژمارەی مۆبایل'),note]},
 salary:{table:'pay_grades',title:'مووچە و پلە و قۆناغ',fields:[f('grade','پلە'),f('stage','قۆناغ'),f('salary_amount','بڕی مووچە','number'),f('salary_increment','بڕی سەرمووچە','number'),f('grade_year','ساڵی پلەبەرزی')]},
 unpaid:{table:'unpaid_leaves',title:'مۆڵەتی بێ مووچە',fields:[f('employee_no','ژمارە'),f('upn','کۆدی UPN'),f('full_name','ناوی چواری'),f('employee_address','ناونیشانی فەرمانبەری'),f('grade','پلە'),f('stage','قۆناغ'),f('base_salary','مووچەی بنەڕەتی','number'),f('total_allowances','کۆی دەرماڵەکان','number'),f('total_salary','کۆی مووچە','number'),f('start_date','ڕێکەوتی دەست لەکار هەڵگرتن','date'),f('return_date','ڕێکەوتی دەست بەکاربوونەوە','date'),f('leave_duration','ماوەی مۆڵەت'),f('accounting_unit_name','ناوی فەرمانگە/یەکەی ژمێریاری'),f('governorate','پارێزگا')]},
 addresses:{table:'employee_addresses',title:'ناونیشانی فەرمانبەرێتی',fields:[{...f('language_code','زمان','select',true),options:['کوردی','عەرەبی']},f('address_code','کۆدی ناونیشان','text',true),f('address_title','ناونیشانی فەرمانبەرێتی','text',true)]}
}
const titles:Record<string,string>={
 permanent:'فەرمانبەرانی هەمیشەیی',contract:'فەرمانبەرانی گرێبەست',daily:'فەرمانبەرانی کرێی ڕۆژانە',
 'add-permanent':'زیادبوونی فەرمانبەرانی هەمیشەیی','add-contract':'زیادبوونی فەرمانبەرانی گرێبەست',
 'reduce-permanent':'کەمبوونی فەرمانبەرانی هەمیشەیی','reduce-contract':'کەمبوونی فەرمانبەرانی گرێبەست',
 'hire-permanent':'دامەزراندنی فەرمانبەری هەمیشەیی','hire-contract':'دامەزراندنی فەرمانبەری گرێبەست',
 'transfer-permanent':'تەنسیبی فەرمانبەرانی هەمیشەیی','transfer-contract':'تەنسیبی فەرمانبەرانی گرێبەست',
 'permanent-info':'زانیاری فەرمانبەری هەمیشەیی','contract-info':'زانیاری فەرمانبەری گرێبەست',
 attachments:'هاوپێچی فەرمانبەران',qr:'کۆدی QR و بارکۆدی فەرمانبەران'
}
const movementTypes:Record<string,string>={'add-permanent':'addition_permanent','add-contract':'addition_contract','reduce-permanent':'departure_permanent','reduce-contract':'departure_contract','hire-permanent':'appointment_permanent','hire-contract':'appointment_contract','transfer-permanent':'secondment_permanent','transfer-contract':'secondment_contract'}
const blank=(fields:Field[])=>Object.fromEntries(fields.map(x=>[x.key,'']))
export default function ModulePage({moduleId}:{moduleId:string}){
 const [rows,setRows]=useState<Row[]>([]),[departments,setDepartments]=useState<Row[]>([]),[employees,setEmployees]=useState<Row[]>([])
 const [form,setForm]=useState<Row>({}),[editing,setEditing]=useState<string|null>(null),[search,setSearch]=useState('')
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('')
 const employeeType=moduleId==='permanent'?'permanent':moduleId==='contract'?'contract':moduleId==='daily'?'daily_wage':null
 const isMovement=Boolean(movementTypes[moduleId]),config=configs[moduleId]
 const isInfo=moduleId==='permanent-info'||moduleId==='contract-info'||moduleId==='qr'||moduleId==='attachments'
 const isPermanentInfo=moduleId==='permanent-info'
 const fields=useMemo(()=>isPermanentInfo?permanentInfoFields:employeeType==='permanent'?permanentFields:employeeType==='contract'?contractFields:employeeType==='daily_wage'?dailyFields:isMovement?movementFields[moduleId]||[]:config?.fields||[],[employeeType,isMovement,moduleId,config,isPermanentInfo])
 const title=titles[moduleId]||config?.title||'بەش'
 async function load(){
  if(!supabase){setError('پەیوەندی بە داتابەیس ئامادە نییە.');setLoading(false);return}
  setLoading(true);setError('')
  let data:Row[]|null=null,err:any=null
  if(employeeType||isInfo){let q=supabase.from('employees').select('*').order('created_at',{ascending:false}).limit(500);if(employeeType)q=q.eq('employment_type',employeeType);if(moduleId==='permanent-info')q=q.eq('employment_type','permanent');if(moduleId==='contract-info')q=q.eq('employment_type','contract');const x=await q;data=x.data;err=x.error}
  else if(isMovement){const x=await supabase.from('employee_movements').select('*').eq('movement_type',movementTypes[moduleId]).order('created_at',{ascending:false}).limit(300);data=x.data;err=x.error}
  else if(config){const x=await supabase.from(config.table as any).select('*').order('created_at',{ascending:false}).limit(300);data=x.data;err=x.error}
  if(err)setError(err.message);setRows(data||[])
  const [d,e]=await Promise.all([supabase.from('departments').select('*').order('department_name'),supabase.from('employees').select('id,employee_no,full_name,upn').order('employee_no').limit(2000)])
  setDepartments(d.data||[]);setEmployees(e.data||[]);setLoading(false)
 }
 useEffect(()=>{void load()},[moduleId])
 const visible=rows.filter(r=>JSON.stringify({...r,...(r.form_data||{})}).toLowerCase().includes(search.toLowerCase()))
 function startNew(){setEditing(null);setForm(blank(fields));setError('');setMessage('')}
 function editPermanentInfo(r:Row){const dep=departments.find(d=>d.id===r.department_id);setEditing(r.id);setForm({...blank(permanentInfoFields),...(r.form_data||{}),main_code:r.form_data?.main_code||dep?.main_code||'',department_name:r.form_data?.department_name||dep?.department_name||'',full_name:r.form_data?.full_name||r.full_name||'',gender:r.form_data?.gender||r.gender||'',date_of_birth:r.form_data?.date_of_birth||r.date_of_birth||'',certificate:r.form_data?.certificate||r.certificate||'',specialization:r.form_data?.specialization||r.specialization||'',certificate_year:r.form_data?.certificate_year||r.certificate_year||'',employee_address:r.form_data?.employee_address||r.employee_address||'',employment_date:r.form_data?.employment_date||r.employment_date||'',salary_amount:r.form_data?.salary_amount??r.salary_amount??'',biometric_code:r.form_data?.biometric_code||r.biometric_code||'',upn:r.form_data?.upn||r.upn||'',institution_name:r.form_data?.institution_name||r.institution_name||'',residence_address:r.form_data?.residence_address||r.residence_address||'',notes:r.form_data?.notes||r.notes||''});setError('');setMessage('')}
 function editRow(r:Row){setEditing(r.id);setForm({...blank(fields),...(r.form_data||{}),...r.form_data,...r});setError('');setMessage('')}
 async function save(e:FormEvent){
  e.preventDefault();if(!supabase)return
  if(form.upn&&!/^[0-9]{13}$/.test(String(form.upn))){setError('سەرپەرشتیاری میلاكات: تكایە ئاگاداربە! ئەم خانەیە سنوردارە و هیچ جۆرە هەڵەیەك وەرناگرێت، تكایە هەڵكەت راست بكەرەوە.');return}
  setSaving(true);setError('');setMessage('')
  const data:Row={};for(const field of fields){const v=form[field.key];if(v!==''&&v!==undefined&&v!==null)data[field.key]=field.type==='number'?Number(v):v}
  const payload:Row={form_data:data}
  let result:any
  if(isPermanentInfo){
   const dep=departments.find(x=>String(x.main_code)===String(form.main_code));
   if(!dep){setError('کۆدی سەرەکی لە بەشی کۆدی دامەزراوە نەدۆزرایەوە.');setSaving(false);return}
   const fullName=String(form.full_name||'');
   const data:Row={...form};delete data.id;
   const update={department_id:dep.id,full_name:fullName,first_name:fullName.split(/\\s+/)[0]||'',gender:data.gender||null,certificate:data.certificate||null,specialization:data.specialization||null,certificate_year:data.certificate_year||null,employee_address:data.employee_address||null,date_of_birth:data.date_of_birth||null,employment_date:data.employment_date||null,salary_amount:data.salary_amount===''?null:Number(data.salary_amount),biometric_code:data.biometric_code||null,upn:data.upn||null,notes:data.notes||null,institution_name:data.institution_name||null,residence_address:data.residence_address||null,form_data:data};
   result=await supabase.from('employees').update(update).eq('id',editing).select('id').single();
  }else if(employeeType){
   const fullName=employeeType==='daily_wage'?String(data.full_name||''):[data.first_name,data.second_name,data.third_name,data.fourth_name].filter(Boolean).join(' ')
   const dep=departments.find(x=>String(x.main_code)===String(data.main_code))
   let departmentId=dep?.id
   if(!departmentId&&data.main_code){const created=await supabase.from('departments').insert({main_code:data.main_code,governorate:data.governorate||'',district:data.district||'',department_name:data.department_name||''}).select('id').single();if(created.error){setError(created.error.message);setSaving(false);return}departmentId=created.data.id}
   Object.assign(payload,{employee_no:data.employee_no||'',employment_type:employeeType,first_name:data.first_name||fullName.split(' ')[0]||'',second_name:data.second_name||null,third_name:data.third_name||null,fourth_name:data.fourth_name||null,full_name:fullName,department_id:departmentId||null,gender:data.gender||null,certificate:data.certificate||null,specialization:data.specialization||null,certificate_year:data.certificate_year||null,employee_address:data.employee_address||null,date_of_birth:data.date_of_birth||null,employment_date:data.employment_date||null,milak_type:data.milak_type||null,salary_amount:data.salary_amount??null,biometric_code:data.biometric_code||null,upn:data.upn||null,notes:data.notes||null,institution_name:data.institution_name||null,residence_address:data.residence_address||null})
   result=editing?await supabase.from('employees').update(payload).eq('id',editing).select('id').single():await supabase.from('employees').insert(payload).select('id').single()
   if(!result.error){const employeeId=result.data.id;if(employeeType==='permanent'){const detail={employee_id:employeeId,grade:data.grade||null,stage:data.stage||null};const child=await supabase.from('permanent_employee_details').upsert(detail,{onConflict:'employee_id'});if(child.error)result={error:child.error}}else if(employeeType==='daily_wage'){const keys=['mother_three_name','job_address','family_status','driver_license_type','appointment_order_no','appointment_order_date','national_card_no','family_card_no','first_start_date'];const detail:Row={employee_id:employeeId};for(const k of keys)detail[k]=data[k]||null;const child=await supabase.from('daily_wage_employee_details').upsert(detail,{onConflict:'employee_id'});if(child.error)result={error:child.error}}}
  }else if(isMovement){
   const emp=employees.find(x=>String(x.employee_no)===String(data.employee_no)||String(x.upn)===String(data.upn))
   if(!emp&&moduleId!=='hire-permanent'&&moduleId!=='hire-contract'){setError('فەرمانبەر بەو ژمارە یان کۆدی UPN ـە نەدۆزرایەوە.');setSaving(false);return}
   const movementPayload:Row={movement_type:movementTypes[moduleId],form_data:data,employee_id:emp?.id||null,institution_name:data.institution_name||null,effective_date:data.effective_date||null,order_number:data.order_number||null,order_date:data.order_date||null,related_party:data.related_party||null,notes:data.notes||null}
   result=editing?await supabase.from('employee_movements').update(movementPayload).eq('id',editing):await supabase.from('employee_movements').insert(movementPayload)
  }else if(config){
   if(moduleId==='departments'){result=editing?await supabase.from('departments').update(data).eq('id',editing):await supabase.from('departments').insert(data)}
   else if(moduleId==='responsibles'){
    const dep=departments.find(x=>String(x.main_code)===String(data.main_code))
    if(!dep){setError('سەرەتا دەبێت کۆدی دامەزراوە لە بەشی کۆدی دامەزراوە تۆمار بکرێت.');setSaving(false);return}
    const v={department_id:dep.id,responsible_name:data.responsible_name||'',employee_address:data.employee_address||null,certificate:data.certificate||null,responsibility_title:data.responsibility_title||null,mobile_number:data.mobile_number||null,notes:data.notes||null,form_data:data}
    result=editing?await supabase.from(config.table as any).update(v).eq('id',editing):await supabase.from(config.table as any).upsert(v,{onConflict:'department_id'})
   }else if(moduleId==='unpaid'){
    const emp=employees.find(x=>String(x.employee_no)===String(data.employee_no)||String(x.upn)===String(data.upn))
    if(!emp){setError('فەرمانبەر بە ژمارە یان کۆدی UPN نەدۆزرایەوە.');setSaving(false);return}
    const v={employee_id:emp.id,start_date:data.start_date||null,return_date:data.return_date||null,base_salary:data.base_salary??null,total_allowances:data.total_allowances??null,accounting_unit_name:data.accounting_unit_name||null,governorate:data.governorate||null,form_data:data}
    result=editing?await supabase.from(config.table as any).update(v).eq('id',editing):await supabase.from(config.table as any).insert(v)
   }else if(moduleId==='salary'){
    result=editing?await supabase.from(config.table as any).update({...data,salary_amount:data.salary_amount||0}).eq('id',editing):await supabase.from(config.table as any).insert({...data,salary_amount:data.salary_amount||0})
   }else{
    const lang=data.language_code==='کوردی'?'ku':'ar'
    const v={language_code:lang,address_code:data.address_code,address_title:data.address_title,sort_order:null}
    result=editing?await supabase.from(config.table as any).update(v).eq('id',editing):await supabase.from(config.table as any).insert(v)
   }
  }
  if(result?.error)setError('پاشەکەوتکردن سەرکەوتوو نەبوو: '+result.error.message)
  else{setMessage('زانیارییەکان پاشەکەوت کران.');startNew();await load()}
  setSaving(false)
 }
 async function remove(id:string){if(!supabase||!confirm('دڵنیایت لە سڕینەوەی ئەم تۆمارە؟'))return;const q=employeeType?supabase.from('employees').update({status:'inactive'}).eq('id',id):isMovement?supabase.from('employee_movements').delete().eq('id',id):supabase.from(config!.table as any).delete().eq('id',id);const r=await q;if(r.error)setError(r.error.message);else await load()}
 const display=(r:Row,k:string)=>{const x=r.form_data?.[k]??r[k];if(k==='department_id')return departments.find(d=>d.id===x)?.department_name||'—';if(k==='employee_id')return employees.find(d=>d.id===x)?.full_name||'—';return x??'—'}
 if(isInfo&&isPermanentInfo)return <section className="panel data-module" dir="rtl">
  <ModuleHeader title={title} onRefresh={load}/>
  <div className="searchbox"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="گەڕان بە کۆدی سەرەکی یان ناوی چواری"/></div>
  {error&&<p className="error">{error}</p>}{message&&<p className="success">{message}</p>}
  {Object.keys(form).length>0&&<form className="record-form" onSubmit={save}><div className="form-heading"><h3>دەستکاریکردنی زانیاری فەرمانبەر</h3><button type="button" className="icon-btn" onClick={()=>setForm({})}><X size={18}/></button></div>
   <div className="record-grid">{permanentInfoFields.map(field=><label key={field.key} className={field.key==='notes'?'wide':''}><span>{field.label}{field.key==='salary_amount'?' — دینار':''}</span>
    {field.type==='textarea'?<textarea value={form[field.key]||''} onChange={e=>setForm((v:Row)=>({...v,[field.key]:e.target.value}))}/>:field.type==='select'?<select value={form[field.key]||''} onChange={e=>setForm((v:Row)=>({...v,[field.key]:e.target.value}))}><option value="">هەڵبژێرە</option>{(field.options||[]).map(o=><option key={o} value={o}>{o}</option>)}</select>:<input type={field.type==='number'?'number':'text'} placeholder={field.key.includes('date')||field.key==='effective_date'?'YYYY/MM/DD':field.key==='certificate_year'?'2025-2026':undefined} value={form[field.key]??''} onChange={e=>setForm((v:Row)=>({...v,[field.key]:e.target.value}))}/>}
    {['biometric_code','upn'].includes(field.key)&&form[field.key]&&<div className="barcode-preview" aria-label={field.label}><div className="barcode-bars">{Array.from({length:48},(_,i)=><i key={i} style={{width:(i%4===0||i%7===0)?'3px':'1px',opacity:((String(form[field.key]).charCodeAt(i%String(form[field.key]).length)||i)*i)%5===0?.55:1}}/>)}</div><small>{form[field.key]}</small></div>}
   </label>)}</div>
   <div className="form-actions"><button className="primary compact" disabled={saving}><Save size={15}/>{saving?'پاشەکەوت دەکرێت...':'پاشەکەوتکردن'}</button><button type="button" className="secondary" onClick={()=>setForm({})}>داخستن</button></div>
  </form>}
  {loading?<p className="muted">چاوەڕێ بکە...</p>:<div className="data-table-wrap"><table className="data-table"><thead><tr>{permanentInfoFields.map(f=><th key={f.key}>{f.label}</th>)}<th>کردار</th></tr></thead><tbody>{visible.map(r=><tr key={r.id}>{permanentInfoFields.map(f=><td key={f.key}>{f.key==='main_code'?(r.form_data?.main_code||departments.find(d=>d.id===r.department_id)?.main_code||'—'):f.key==='department_name'?(r.form_data?.department_name||departments.find(d=>d.id===r.department_id)?.department_name||'—'):f.key==='full_name'?(r.form_data?.full_name||r.full_name||'—'):f.key==='grade'||f.key==='stage'?(r.form_data?.[f.key]||'—'):(r.form_data?.[f.key]??r[f.key]??'—')}</td>)}<td><button className="secondary" onClick={()=>editPermanentInfo(r)}>دەستکاری</button></td></tr>)}</tbody></table></div>}
  {!loading&&visible.length===0&&<p className="muted empty-result">هیچ تۆمارێک نەدۆزرایەوە.</p>}
 </section>
 if(isInfo)return <section className="panel data-module" dir="rtl"><ModuleHeader title={title} onRefresh={load}/><div className="searchbox"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="گەڕان بە ژمارە یان ناوی فەرمانبەر"/></div>{loading?<p className="muted">چاوەڕێ بکە...</p>:<div className="data-table-wrap"><table className="data-table"><thead><tr>{['employee_no','full_name','department_id','biometric_code','upn'].map((k,i)=><th key={k}>{['ژمارە','ناوی چواری','ناوی فەرمانگە','کۆدی بایۆمێتری','کۆدی UPN'][i]}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.id}>{['employee_no','full_name','department_id','biometric_code','upn'].map(k=><td key={k}>{display(r,k)}</td>)}</tr>)}</tbody></table></div>}{error&&<p className="error">{error}</p>}</section>
 return <section className="panel data-module" dir="rtl">
  <ModuleHeader title={title} onRefresh={load}/>
  <div className="module-toolbar"><div className="searchbox"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="گەڕان لە تۆمارەکان..."/></div><button className="primary compact" onClick={startNew}><Plus size={15}/> تۆماری نوێ</button></div>
  {error&&<p className="error">{error}</p>}{message&&<p className="success">{message}</p>}
  {Object.keys(form).length>0&&<form className="record-form" onSubmit={save}><div className="form-heading"><h3>{editing?'دەستکاریکردنی تۆمار':'تۆماری نوێ'}</h3><button type="button" className="icon-btn" onClick={()=>setForm({})}><X size={18}/></button></div>
   <div className="record-grid">{fields.map(field=><label key={field.key} className={field.wide?'wide':''}><span>{field.label}{field.required?' *':''}{['salary_amount','salary_increment','base_salary','total_allowances','total_salary'].includes(field.key)?' — دینار':''}</span>
    {field.type==='textarea'?<textarea value={form[field.key]||''} required={field.required} onChange={e=>setForm((v:Row)=>({...v,[field.key]:e.target.value}))}/>:field.type==='select'?<select value={form[field.key]||''} required={field.required} onChange={e=>setForm((v:Row)=>({...v,[field.key]:e.target.value}))}><option value="">هەڵبژێرە</option>{(field.options||[]).map(o=><option key={o} value={o}>{o}</option>)}</select>:<input type={field.key==='upn'?'text':field.type||'text'} inputMode={field.key==='upn'?'numeric':undefined} maxLength={field.key==='upn'?13:undefined} placeholder={field.key==='upn'?'13 ژمارەی لاتینی':field.type==='date'?'YYYY/MM/DD':undefined} value={form[field.key]||''} required={field.required} onChange={e=>setForm((v:Row)=>({...v,[field.key]:field.key==='upn'?e.target.value.replace(/[^0-9]/g,'').slice(0,13):e.target.value}))}/>}</label>)}</div>
   <div className="form-actions"><button className="primary compact" disabled={saving}><Save size={15}/>{saving?'پاشەکەوت دەکرێت...':'پاشەکەوتکردن'}</button><button type="button" className="secondary" onClick={startNew}>پاککردنەوە</button></div>
  </form>}
  <div className="data-table-wrap">{loading?<p className="muted">چاوەڕێ بکە...</p>:<table className="data-table"><thead><tr>{(employeeType?['employee_no','full_name','department_id','employment_date']:isMovement?['employee_id','movement_type','institution_name','effective_date']:fields.map(x=>x.key)).map(k=><th key={k}>{fields.find(x=>x.key===k)?.label||({employee_no:'ژمارە',full_name:'ناوی چواری',department_id:'ناوی فەرمانگە',employee_id:'فەرمانبەر',movement_type:'جۆری گۆڕانکاری',effective_date:'بەروار'} as any)[k]||k}</th>)}<th>کردار</th></tr></thead><tbody>{visible.map(r=><tr key={r.id}>{(employeeType?['employee_no','full_name','department_id','employment_date']:isMovement?['employee_id','movement_type','institution_name','effective_date']:fields.map(x=>x.key)).map(k=><td key={k}>{display(r,k)}</td>)}<td><div className="row-actions"><button className="secondary" onClick={()=>editRow(r)}>دەستکاری</button><button className="danger-btn" onClick={()=>void remove(r.id)}><Archive size={13}/></button></div></td></tr>)}</tbody></table>}</div>
  {!loading&&visible.length===0&&<p className="muted empty-result">هیچ تۆمارێک نەدۆزرایەوە.</p>}
 </section>
}
function ModuleHeader({title,onRefresh}:{title:string;onRefresh:()=>void}){return <div className="panel-head"><div><h2>{title}</h2><p className="muted">تۆمار و بەڕێوەبردنی زانیاریی ئەم بەشە بە جیاوازی</p></div><button className="secondary refresh-btn" onClick={onRefresh}><RefreshCw size={14}/> نوێکردنەوە</button></div>}
