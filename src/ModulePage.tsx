import { useEffect, useId, useMemo, useRef, useState } from 'react'
import JsBarcode from 'jsbarcode'
import type { FormEvent, KeyboardEvent, ChangeEvent } from 'react'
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
 f('main_code','کۆدی سەرەکی','text',true),f('department_name','ناوی فەرمانگە','text',true),
 f('full_name','ناوی چواری','text',true),{...f('gender','ڕەگەز','select'),options:['نێر','مێ']},
 f('date_of_birth','بەرواری لە دایکبون','date'),f('certificate','بڕوانامە'),f('specialization','پسپۆڕی'),
 f('certificate_year','ساڵی بڕوانامە'),f('grade','پلە'),f('stage','قۆناغ'),
 f('employee_address','ناونیشانی فەرمانبەری'),f('employment_date','بەرواری دامەزراندن','date'),
 f('salary_amount','بڕی مووچە','number'),f('biometric_code','کۆدی بایۆمێتری'),
 f('upn','کۆدی UPN'),f('milak_change','گۆڕانکاری میلاكات'),
 f('effective_date','بەرواری دەستبەكاربون','date'),f('institution_name','ناوی دامەزراوە'),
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
const latinDigits=(value:string)=>value.replace(/[٠-٩]/g,ch=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch))).replace(/[۰-۹]/g,ch=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)))
const todaySlash=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('/')}
const dateToDb=(value:string)=>{const v=String(value||'').trim();if(!v)return null;const m=v.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);return m?m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'):v}
const dateToUi=(value:string)=>String(value||'').slice(0,10).replace(/-/g,'/')
const moneyToNumber=(value:string)=>{const v=latinDigits(String(value||'')).replace(/[.\s,]/g,'');return v===''?null:Number(v)}
const moneyToUi=(value:string)=>{const v=latinDigits(String(value||'')).replace(/[^0-9]/g,'');return v?Number(v).toLocaleString('en-US').replace(/,/g,'.'):''}
function EditableCombo({value,options,onChange,placeholder}:{value:string;options:string[];onChange:(v:string)=>void;placeholder?:string}){const id='combo-'+useId();const [open,setOpen]=useState(false);const [active,setActive]=useState(0);const input=useRef<HTMLInputElement|null>(null);const filtered=Array.from(new Set(options.filter(Boolean))).filter(o=>o.toLocaleLowerCase().includes(value.toLocaleLowerCase()));function choose(v:string){onChange(v);setOpen(false);input.current?.focus()}return <div className="editable-combo"><div className="editable-combo-control"><input ref={input} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={id} value={value} placeholder={placeholder||'بنووسە یان لە لیستەکە هەڵیبژێرە'} onFocus={()=>{setOpen(true);setActive(0)}} onChange={e=>{onChange(e.target.value);setOpen(true);setActive(0)}} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setOpen(true);setActive(v=>Math.min(v+1,Math.max(filtered.length-1,0)))}else if(e.key==='ArrowUp'){e.preventDefault();setActive(v=>Math.max(v-1,0))}else if(e.key==='Escape'){setOpen(false)}else if(e.key==='Enter'&&open&&filtered.length){e.preventDefault();e.stopPropagation();choose(filtered[active]||filtered[0])}}} onBlur={()=>window.setTimeout(()=>setOpen(false),140)}/><button type="button" tabIndex={-1} aria-label="پاککردنەوە" title="پاککردنەوە" onMouseDown={e=>e.preventDefault()} onClick={()=>{onChange('');setOpen(true);input.current?.focus()}}>×</button></div>{open&&<div className="editable-combo-menu" id={id} role="listbox">{filtered.length?filtered.map((o,i)=><button type="button" role="option" aria-selected={i===active} className={i===active?'editable-combo-option active':'editable-combo-option'} key={o} onMouseDown={e=>e.preventDefault()} onMouseEnter={()=>setActive(i)} onClick={()=>choose(o)}>{o}</button>):<div className="editable-combo-empty">هیچ هەڵبژاردەیەک نەدۆزرایەوە؛ دەتوانیت دەقی خۆت بنووسیت.</div>}</div>}</div>}
export default function ModulePage({moduleId}:{moduleId:string}){
 const [rows,setRows]=useState<Row[]>([]),[departments,setDepartments]=useState<Row[]>([]),[employees,setEmployees]=useState<Row[]>([]),[addressOptions,setAddressOptions]=useState<Row[]>([]),[gradeOptions,setGradeOptions]=useState<Row[]>([])
 const [form,setForm]=useState<Row>({}),[editing,setEditing]=useState<string|null>(null),[search,setSearch]=useState('')
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[focusMainCode,setFocusMainCode]=useState(false),[upnWarning,setUpnWarning]=useState(false),[duplicateUpnWarning,setDuplicateUpnWarning]=useState(false)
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
  if(isPermanentInfo){const x=await supabase.from('permanent_employee_information').select('*').order('created_at',{ascending:false}).limit(500);data=x.data;err=x.error}
  else if(employeeType||isInfo){let q=supabase.from('employees').select('*').order('created_at',{ascending:false}).limit(2000);if(employeeType)q=q.eq('employment_type',employeeType);if(employeeType==='permanent')q=q.neq('status','inactive');if(moduleId==='contract-info')q=q.eq('employment_type','contract');const x=await q;data=x.data;err=x.error}
  else if(isMovement){const x=await supabase.from('employee_movements').select('*').eq('movement_type',movementTypes[moduleId]).order('created_at',{ascending:false}).limit(300);data=x.data;err=x.error}
  else if(config){const x=await supabase.from(config.table as any).select('*').order('created_at',{ascending:false}).limit(300);data=x.data;err=x.error}
  if(err)setError(err.message);setRows(data||[])
  const [d,e,a,g]=await Promise.all([supabase.from('departments').select('*').order('department_name'),supabase.from('employees').select('id,employee_no,full_name,upn,department_id,status,employment_type,gender,certificate,milak_type').order('employee_no').limit(5000),supabase.from('employee_addresses').select('address_code,address_title,language_code').order('sort_order'),supabase.from('pay_grades').select('grade').order('grade')])
  setDepartments(d.data||[]);setEmployees(e.data||[]);setAddressOptions(a.data||[]);setGradeOptions(g.data||[]);setLoading(false)
 }
 useEffect(()=>{void load();if(moduleId==='permanent'){const next:Row=blank(permanentFields);for(const field of permanentFields)if(field.type==='date')next[field.key]=todaySlash();setForm(next);setEditing(null);setFocusMainCode(true)}else{setForm({});setEditing(null)}},[moduleId])
 useEffect(()=>{if(focusMainCode){document.getElementById('permanent-main-code')?.focus();setFocusMainCode(false)}},[focusMainCode])
 const visible=rows.filter(r=>(isPermanentInfo?`${r.main_code||''} ${r.full_name||''}`:JSON.stringify({...r,...(r.form_data||{})})).toLowerCase().includes(search.toLowerCase())).sort((a,b)=>employeeType==='permanent'?Number(latinDigits(String(a.employee_no||0)))-Number(latinDigits(String(b.employee_no||0))):0)
 function startNew(){setEditing(null);const next:Row=blank(fields);if(employeeType==='permanent'){for(const field of fields)if(field.type==='date')next[field.key]=todaySlash()}setForm(next);setError('');setMessage('');if(employeeType==='permanent')setFocusMainCode(true)}
 function editPermanentInfo(r:Row){setEditing(r.id);const values:Row={...blank(permanentInfoFields),...r,salary_amount:r.salary_amount??''};for(const field of permanentInfoFields){if(field.type==='date'&&values[field.key])values[field.key]=String(values[field.key]).slice(0,10).replace(/-/g,'/')}setForm(values);setError('');setMessage('')}
 function editRow(r:Row){setEditing(r.id);const values:Row={...blank(fields),...(r.form_data||{}),...r.form_data,...r};if(employeeType==='permanent'){for(const field of fields){if(field.type==='date'&&values[field.key])values[field.key]=dateToUi(values[field.key]);if(field.key==='salary_amount')values[field.key]=moneyToUi(values[field.key])}}setForm(values);setError('');setMessage('')}
 function updatePermanentField(key:string,value:string){setForm((old:Row)=>{const next={...old,[key]:value};if(key==='main_code'||key==='department_name'){const dep=key==='main_code'?departments.find(d=>String(d.main_code)===String(value)):departments.find(d=>String(d.department_name)===String(value)&&(!old.governorate||String(d.governorate)===String(old.governorate))&&(!old.district||String(d.district)===String(old.district)));if(dep){next.main_code=String(dep.main_code);next.governorate=dep.governorate||'';next.district=dep.district||'';next.department_name=dep.department_name||'';const active=employees.filter(e=>e.department_id===dep.id&&e.status!=='inactive').map(e=>Number(latinDigits(String(e.employee_no)))).filter(Number.isFinite);next.employee_no=String(Math.max(0,...active)+1)}else if(key==='main_code'){next.governorate='';next.district='';next.department_name='';next.employee_no='1'}}if(key==='governorate'){next.district='';next.department_name=''}if(key==='district')next.department_name='';if(key==='salary_amount')next.salary_amount=moneyToUi(value);if(key==='upn')next.upn=value.replace(/[^0-9٠-٩۰-۹]/g,'').slice(0,13);return next})}
 function permanentOptions(key:string):string[]{if(key==='governorate')return Array.from(new Set(departments.map(d=>d.governorate).filter(Boolean)));if(key==='district')return Array.from(new Set(departments.filter(d=>!form.governorate||d.governorate===form.governorate).map(d=>d.district).filter(Boolean)));if(key==='department_name')return Array.from(new Set(departments.filter(d=>(!form.governorate||d.governorate===form.governorate)&&(!form.district||d.district===form.district)).map(d=>d.department_name).filter(Boolean)));if(key==='grade')return gradeOptions.map(g=>g.grade);if(key==='employee_address')return addressOptions.map(a=>a.address_code+' — '+a.address_title);if(key==='gender')return Array.from(new Set(['نێر','مێ',...employees.map(e=>e.gender)].filter(Boolean)));if(key==='certificate')return Array.from(new Set(employees.map(e=>e.certificate).filter(Boolean)));if(key==='milak_type')return Array.from(new Set(employees.map(e=>e.milak_type).filter(Boolean)));return []}
 function focusNextPermanentField(current:HTMLElement){const formEl=current.closest('form');if(!formEl)return;const nodes=Array.from(formEl.querySelectorAll<HTMLElement>('input:not([type=hidden]),select,textarea,button[type=submit]')).filter(el=>!el.hasAttribute('disabled')&&el.tabIndex!==-1);const index=nodes.indexOf(current);if(index>=0&&index<nodes.length-1)nodes[index+1].focus()}
 function showUpnWarning(){setUpnWarning(true)}
 async function hasDuplicateUpn(value:string){if(!supabase||!value)return false;let query=supabase.from('employees').select('id').eq('upn',latinDigits(value));if(editing)query=query.neq('id',editing);const found=await query.limit(1).maybeSingle();if(found.error){setError('نەتوانرا یەکتایی کۆدی UPN پشکنرێت: '+found.error.message);return false}return Boolean(found.data)}
 async function checkUpnAndAdvance(value:string,input:HTMLElement){if(await hasDuplicateUpn(value)){setDuplicateUpnWarning(true);window.setTimeout(()=>input.focus(),0);return}window.setTimeout(()=>focusNextPermanentField(input),0)}
 function handleUpnChange(e:ChangeEvent<HTMLInputElement>){const input=e.currentTarget;const value=latinDigits(input.value).replace(/[^0-9]/g,'').slice(0,13);setForm((v:Row)=>({...v,upn:value}));setDuplicateUpnWarning(false);if(value.length===13)void checkUpnAndAdvance(value,input)}
 function validateUpnField(){const value=String(form.upn||'');if(value&&(!/^[0-9]{13}$/.test(latinDigits(value))))showUpnWarning();else if(value.length===13)void hasDuplicateUpn(value).then(duplicate=>{if(duplicate)setDuplicateUpnWarning(true)})}
 function handlePermanentKeyDown(e:KeyboardEvent<HTMLFormElement>){if(!['Enter','Tab'].includes(e.key)||!['INPUT','SELECT'].includes((e.target as HTMLElement).tagName)||e.shiftKey)return;const target=e.target as HTMLElement;if(target.id==='permanent-upn'){const value=String(form.upn||'');if(value&&(!/^[0-9]{13}$/.test(latinDigits(value)))){e.preventDefault();showUpnWarning();return}if(value&&value.length===13){e.preventDefault();void checkUpnAndAdvance(value,target);return}}if(e.key==='Enter'){e.preventDefault();const formEl=target.closest('form');const nodes=formEl?Array.from(formEl.querySelectorAll<HTMLElement>('input:not([type=hidden]),select,textarea,button[type=submit]')).filter(el=>!el.hasAttribute('disabled')&&el.tabIndex!==-1):[];const index=nodes.indexOf(target);if(index>=0&&index===nodes.length-1)formEl?.requestSubmit();else focusNextPermanentField(target)}else if(target.id!=='permanent-upn'){e.preventDefault();focusNextPermanentField(target)}}
 
 async function save(e:FormEvent){
  e.preventDefault();if(!supabase)return
  if(form.upn&&!/^[0-9]{13}$/.test(latinDigits(String(form.upn)))){setUpnWarning(true);setSaving(false);return}
  if(employeeType==='permanent'){const invalid=fields.find(field=>field.type==='date'&&form[field.key]&&!/^\d{4}\/\d{2}\/\d{2}$/.test(String(form[field.key])));if(invalid){setError('بەروار دەبێت بەم شێوەیە بێت: 2026/11/30');return}}
  setSaving(true);setError('');setMessage('')
  const data:Row={};for(const field of fields){const v=form[field.key];if(v!==''&&v!==undefined&&v!==null)data[field.key]=field.key==='upn'?latinDigits(String(v)):field.key==='salary_amount'&&employeeType==='permanent'?moneyToNumber(String(v)):field.type==='date'&&employeeType==='permanent'?dateToDb(String(v)):field.type==='number'?Number(v):v}
  if(employeeType==='permanent'&&data.upn&&await hasDuplicateUpn(String(data.upn))){setDuplicateUpnWarning(true);setSaving(false);window.setTimeout(()=>document.getElementById('permanent-upn')?.focus(),0);return}
  const payload:Row={form_data:data}
  let result:any
  if(isPermanentInfo){
   const standalone:Row={};
   for(const field of permanentInfoFields){const value=form[field.key];standalone[field.key]=value===''||value===undefined?null:field.key==='salary_amount'?Number(value):field.type==='date'?String(value).replace(/\//g,'-'):value}
   standalone.department_name=standalone.department_name||'';
   standalone.full_name=standalone.full_name||'';
   standalone.updated_at=new Date().toISOString();
   result=editing
    ?await supabase.from('permanent_employee_information').update(standalone).eq('id',editing).select('id').single()
    :await supabase.from('permanent_employee_information').insert(standalone).select('id').single();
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
  if(result?.error){if(result.error.code==='23505'&&String(result.error.message||'').toLowerCase().includes('upn'))setDuplicateUpnWarning(true);else setError('پاشەکەوتکردن سەرکەوتوو نەبوو: '+result.error.message)}
  else{setMessage('زانیارییەکان پاشەکەوت کران.');startNew();await load()}
  setSaving(false)
 }
 async function renumberDepartment(departmentId:string){if(!supabase)return;const result=await supabase.from('employees').select('id,employee_no').eq('department_id',departmentId).neq('status','inactive');if(result.error)throw result.error;const ordered=(result.data||[]).sort((a:any,b:any)=>{const an=Number(latinDigits(String(a.employee_no))),bn=Number(latinDigits(String(b.employee_no)));return (Number.isFinite(an)?an:999999)-(Number.isFinite(bn)?bn:999999)||String(a.employee_no).localeCompare(String(b.employee_no))});for(const row of ordered){const tmp=await supabase.from('employees').update({employee_no:'__tmp__'+row.id}).eq('id',row.id);if(tmp.error)throw tmp.error}for(let i=0;i<ordered.length;i++){const upd=await supabase.from('employees').update({employee_no:String(i+1)}).eq('id',ordered[i].id);if(upd.error)throw upd.error}}
 async function remove(id:string){if(!supabase||!confirm('دڵنیایت لە سڕینەوەی ئەم تۆمارە؟'))return;let result:any;if(isPermanentInfo)result=await supabase.from('permanent_employee_information').delete().eq('id',id);else if(employeeType){const target=rows.find(r=>r.id===id);result=await supabase.from('employees').update(employeeType==='permanent'?{status:'inactive',employee_no:'inactive-'+id.slice(0,8)}:{status:'inactive'}).eq('id',id);if(!result.error&&employeeType==='permanent'&&target?.department_id){try{await renumberDepartment(target.department_id)}catch(e:any){result={error:e}}}}else if(isMovement)result=await supabase.from('employee_movements').delete().eq('id',id);else result=await supabase.from(config!.table as any).delete().eq('id',id);if(result.error)setError(result.error.message);else await load()}
 const display=(r:Row,k:string)=>{const x=r.form_data?.[k]??r[k];if(k==='department_id')return (employeeType==='permanent'?r.form_data?.department_name:null)||departments.find(d=>d.id===x)?.department_name||'—';if(k==='employee_id')return employees.find(d=>d.id===x)?.full_name||'—';if(employeeType==='permanent'&&['date_of_birth','employment_date'].includes(k))return x?dateToUi(x):'—';if(employeeType==='permanent'&&k==='salary_amount')return x==null?'—':moneyToUi(String(x))+' دینار';return x??'—'}
 if(isInfo&&isPermanentInfo)return <section className="panel data-module" dir="rtl">
  <ModuleHeader title={title} onRefresh={load}/>
  <div className="module-toolbar"><div className="searchbox"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="گەڕان بە کۆدی سەرەکی یان ناوی چواری"/></div><button className="primary compact" onClick={startNew}><Plus size={15}/> تۆماری نوێ</button></div>
  {error&&<p className="error">{error}</p>}{message&&<p className="success">{message}</p>}
  {duplicateUpnWarning&&<div className="milakat-warning-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="duplicate-upn-title"><div className="milakat-warning-card"><h3 id="duplicate-upn-title">سەرپەرشتیاری میلاكات</h3><p>ئاگاداربە! ئەم كۆدی UPNەی تۆمارت كردووە دووبارەیە و كۆدی UPNی فەرمانبەرێكی دیكەیە، تكایە بگەڕێرەوە بۆ خانەی كۆدی UPN و هەڵكەت چارەسەر بكە.</p><button type="button" className="primary compact" onClick={()=>{setDuplicateUpnWarning(false);window.setTimeout(()=>document.getElementById('permanent-upn')?.focus(),0)}}>باشە</button></div></div>}
  {upnWarning&&<div className="milakat-warning-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="upn-warning-title"><div className="milakat-warning-card"><h3 id="upn-warning-title">سەرپەرشتیاری میلاكات</h3><p>ئاگاداربە! ئەم خانەیە تایبەت كراوە بۆ (13 ) ژمارە و بەهیچ جۆرێك كەمتر یاخود بۆشایی نێوان ژمارەكان قبوڵ ناكات، تكایە بگەڕێرەوە بۆ خانەی UPN و هەڵەكەت چارەسەر بكە.</p><button type="button" className="primary compact" onClick={()=>{setUpnWarning(false);window.setTimeout(()=>document.getElementById('permanent-upn')?.focus(),0)}}>باشە</button></div></div>}
  {Object.keys(form).length>0&&<form className="record-form" onSubmit={save} onKeyDown={employeeType==='permanent'?handlePermanentKeyDown:undefined}><div className="form-heading"><h3>{editing?'دەستکاریکردنی زانیاری فەرمانبەر':'تۆماری نوێی زانیاری فەرمانبەری هەمیشەیی'}</h3><button type="button" className="icon-btn" onClick={()=>{setForm({});setEditing(null)}}><X size={18}/></button></div>
   <div className="record-grid">{permanentInfoFields.map(field=><label key={field.key} className={field.key==='notes'?'wide':''}><span>{field.label}{field.key==='salary_amount'?' — دینار':''}</span>
    {field.type==='textarea'?<textarea value={form[field.key]||''} onChange={e=>setForm((v:Row)=>({...v,[field.key]:e.target.value}))}/>:field.key==='employee_address'?<EditableCombo value={form.employee_address||''} options={permanentOptions('employee_address')} onChange={v=>updatePermanentField('employee_address',addressOptions.find(a=>a.address_code+' — '+a.address_title===v)?.address_title||v)}/>:field.type==='select'?<select value={form[field.key]||''} onChange={e=>setForm((v:Row)=>({...v,[field.key]:e.target.value}))}><option value="">هەڵبژێرە</option>{(field.options||[]).map(o=><option key={o} value={o}>{o}</option>)}</select>:<input type={field.type==='number'?'number':'text'} inputMode={field.key==='upn'?'numeric':undefined} maxLength={field.key==='upn'?13:undefined} placeholder={field.key.includes('date')||field.key==='effective_date'?'YYYY/MM/DD':field.key==='certificate_year'?'2025-2026':undefined} value={form[field.key]??''} onChange={e=>setForm((v:Row)=>({...v,[field.key]:field.key==='upn'?e.target.value.replace(/[^0-9]/g,'').slice(0,13):e.target.value}))}/>}
    {['biometric_code','upn'].includes(field.key)&&form[field.key]&&<Barcode value={String(form[field.key])} label={field.label}/>}
   </label>)}</div>
   <div className="form-actions"><button className="primary compact" disabled={saving}><Save size={15}/>{saving?'پاشەکەوت دەکرێت...':'پاشەکەوتکردن'}</button><button type="button" className="secondary" onClick={()=>{setForm({});setEditing(null)}}>داخستن</button></div>
  </form>}
  {loading?<p className="muted">چاوەڕێ بکە...</p>:<div className="data-table-wrap"><table className="data-table"><thead><tr>{permanentInfoFields.map(f=><th key={f.key}>{f.label}</th>)}<th>کردار</th></tr></thead><tbody>{visible.map(r=><tr key={r.id}>{permanentInfoFields.map(f=><td key={f.key}>{['biometric_code','upn'].includes(f.key)&&r[f.key]?<Barcode value={String(r[f.key])} label={f.label}/>:f.key==='salary_amount'&&r[f.key]!=null?Number(r[f.key]).toLocaleString('en-US')+' دینار':(r[f.key]??'—')}</td>)}<td><div className="row-actions"><button className="secondary" onClick={()=>editPermanentInfo(r)}>دەستکاری</button><button className="danger-btn" onClick={()=>void remove(r.id)}><Archive size={13}/></button></div></td></tr>)}</tbody></table></div>}
  {!loading&&visible.length===0&&<p className="muted empty-result">هیچ تۆمارێک نەدۆزرایەوە.</p>}
 </section>
 if(isInfo)return <section className="panel data-module" dir="rtl"><ModuleHeader title={title} onRefresh={load}/><div className="searchbox"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="گەڕان بە ژمارە یان ناوی فەرمانبەر"/></div>{loading?<p className="muted">چاوەڕێ بکە...</p>:<div className="data-table-wrap"><table className="data-table"><thead><tr>{['employee_no','full_name','department_id','biometric_code','upn'].map((k,i)=><th key={k}>{['ژمارە','ناوی چواری','ناوی فەرمانگە','کۆدی بایۆمێتری','کۆدی UPN'][i]}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.id}>{['employee_no','full_name','department_id','biometric_code','upn'].map(k=><td key={k}>{display(r,k)}</td>)}</tr>)}</tbody></table></div>}{error&&<p className="error">{error}</p>}</section>
 return <section className="panel data-module" dir="rtl">
  <ModuleHeader title={title} onRefresh={load}/>
  <div className="module-toolbar"><div className="searchbox"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="گەڕان لە تۆمارەکان..."/></div><button className="primary compact" onClick={startNew}><Plus size={15}/> تۆماری نوێ</button></div>
  {error&&<p className="error">{error}</p>}{message&&<p className="success">{message}</p>}
  {duplicateUpnWarning&&<div className="milakat-warning-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="duplicate-upn-title"><div className="milakat-warning-card"><h3 id="duplicate-upn-title">سەرپەرشتیاری میلاكات</h3><p>ئاگاداربە! ئەم كۆدی UPNەی تۆمارت كردووە دووبارەیە و كۆدی UPNی فەرمانبەرێكی دیكەیە، تكایە بگەڕێرەوە بۆ خانەی كۆدی UPN و هەڵكەت چارەسەر بكە.</p><button type="button" className="primary compact" onClick={()=>{setDuplicateUpnWarning(false);window.setTimeout(()=>document.getElementById("permanent-upn")?.focus(),0)}}>باشە</button></div></div>}
  {upnWarning&&<div className="milakat-warning-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="upn-warning-title"><div className="milakat-warning-card"><h3 id="upn-warning-title">سەرپەرشتیاری میلاكات</h3><p>ئاگاداربە! ئەم خانەیە تایبەت كراوە بۆ (13 ) ژمارە و بەهیچ جۆرێك كەمتر یاخود بۆشایی نێوان ژمارەكان قبوڵ ناكات، تكایە بگەڕێرەوە بۆ خانەی UPN و هەڵەكەت چارەسەر بكە.</p><button type="button" className="primary compact" onClick={()=>{setUpnWarning(false);window.setTimeout(()=>document.getElementById('permanent-upn')?.focus(),0)}}>باشە</button></div></div>}
  {Object.keys(form).length>0&&<form className="record-form" onSubmit={save} onKeyDown={employeeType==='permanent'?handlePermanentKeyDown:undefined}><div className="form-heading"><h3>{editing?'دەستکاریکردنی تۆمار':'تۆماری نوێ'}</h3><button type="button" tabIndex={-1} className="icon-btn" onClick={()=>setForm({})}><X size={18}/></button></div>
   <div className="record-grid">{fields.map(field=><label key={field.key} className={field.wide?'wide':''}><span>{field.label}{field.required?' *':''}{['salary_amount','salary_increment','base_salary','total_allowances','total_salary'].includes(field.key)?' — دینار':''}</span>
    {field.type==='textarea'?<textarea value={form[field.key]||''} required={field.required} onChange={e=>setForm((v:Row)=>({...v,[field.key]:e.target.value}))}/>:employeeType==='permanent'&&['governorate','district','department_name','grade','gender','certificate','employee_address','milak_type'].includes(field.key)?<EditableCombo value={form[field.key]||''} options={permanentOptions(field.key)} onChange={v=>updatePermanentField(field.key,v)}/>:employeeType==='permanent'&&field.key==='salary_amount'?<input type="text" inputMode="numeric" placeholder="250.000" value={form[field.key]||''} onChange={e=>updatePermanentField(field.key,e.target.value)}/>:<input id={employeeType==='permanent'&&field.key==='main_code'?'permanent-main-code':employeeType==='permanent'&&field.key==='upn'?'permanent-upn':undefined} type={employeeType==='permanent'&&field.type==='date'?'text':field.key==='upn'?'text':field.type||'text'} inputMode={field.key==='upn'?'numeric':undefined} maxLength={field.key==='upn'?13:undefined} placeholder={employeeType==='permanent'&&field.type==='date'?'2026/11/30':field.key==='upn'?undefined:field.type==='date'?'YYYY/MM/DD':undefined} value={form[field.key]||''} required={field.required} onBlur={employeeType==='permanent'&&field.key==='upn'?validateUpnField:undefined} onChange={e=>employeeType==='permanent'&&field.key==='upn'?handleUpnChange(e):employeeType==='permanent'?updatePermanentField(field.key,e.target.value):setForm((v:Row)=>({...v,[field.key]:field.key==='upn'?e.target.value.replace(/[^0-9٠-٩۰-۹]/g,'').slice(0,13):e.target.value}))}/>}</label>)}</div>
   <div className="form-actions"><button className="primary compact" disabled={saving}><Save size={15}/>{saving?'پاشەکەوت دەکرێت...':'پاشەکەوتکردن'}</button><button type="button" className="secondary" onClick={startNew}>پاککردنەوە</button></div>
  </form>}
  <div className="data-table-wrap">{loading?<p className="muted">چاوەڕێ بکە...</p>:<table className="data-table"><thead><tr>{(employeeType?['employee_no','full_name','department_id','employment_date']:isMovement?['employee_id','movement_type','institution_name','effective_date']:fields.map(x=>x.key)).map(k=><th key={k}>{fields.find(x=>x.key===k)?.label||({employee_no:'ژمارە',full_name:'ناوی چواری',department_id:'ناوی فەرمانگە',employee_id:'فەرمانبەر',movement_type:'جۆری گۆڕانکاری',effective_date:'بەروار'} as any)[k]||k}</th>)}<th>کردار</th></tr></thead><tbody>{visible.map(r=><tr key={r.id}>{(employeeType?['employee_no','full_name','department_id','employment_date']:isMovement?['employee_id','movement_type','institution_name','effective_date']:fields.map(x=>x.key)).map(k=><td key={k}>{display(r,k)}</td>)}<td><div className="row-actions"><button className="secondary" onClick={()=>editRow(r)}>دەستکاری</button><button className="danger-btn" onClick={()=>void remove(r.id)}><Archive size={13}/></button></div></td></tr>)}</tbody></table>}</div>
  {!loading&&visible.length===0&&<p className="muted empty-result">هیچ تۆمارێک نەدۆزرایەوە.</p>}
 </section>
}
function Barcode({value,label}:{value:string;label:string}){const svg=useRef<SVGSVGElement|null>(null);useEffect(()=>{if(!svg.current)return;try{JsBarcode(svg.current,value,{format:'CODE128',displayValue:false,margin:0,height:42,width:1.6,background:'#ffffff',lineColor:'#102536'});}catch{svg.current.innerHTML=''}},[value]);return <div className="barcode-preview" aria-label={label}><svg ref={svg} role="img" aria-label={label}/><small>{value}</small></div>}
function ModuleHeader({title,onRefresh}:{title:string;onRefresh:()=>void}){return <div className="panel-head"><div><h2>{title}</h2><p className="muted">تۆمار و بەڕێوەبردنی زانیاریی ئەم بەشە بە جیاوازی</p></div><button className="secondary refresh-btn" onClick={onRefresh}><RefreshCw size={14}/> نوێکردنەوە</button></div>}
