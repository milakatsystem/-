import { useEffect, useState } from 'react'
import { AlertTriangle, Database, X } from 'lucide-react'
import { supabase } from './lib/supabase'

const QUOTA=500*1024*1024
function formatBytes(value:number){if(!Number.isFinite(value)||value<=0)return '0 B';const u=['B','KB','MB','GB','TB'];const i=Math.min(Math.floor(Math.log(value)/Math.log(1024)),u.length-1);return (value/Math.pow(1024,i)).toFixed(i===0?0:2)+' '+u[i]}
export default function DashboardDataGauge(){
 const [bytes,setBytes]=useState<number|null>(null)
 const [alertOpen,setAlertOpen]=useState(false)
 const [error,setError]=useState(false)
 useEffect(()=>{let active=true;const load=async()=>{if(!supabase){if(active)setError(true);return}const {data,error}=await supabase.rpc('milakat_storage_monitor_stats');if(!active)return;if(error||!data){setError(true);return}setBytes(Number(data.database_bytes)||0);setError(false)};void load();return()=>{active=false}},[])
 const percent=bytes===null?0:Math.min(100,bytes/QUOTA*100)
 const level=percent>=95?'critical':percent>=75?'high':percent>=50?'medium':percent>=25?'low':'safe'
 useEffect(()=>{setAlertOpen(bytes!==null&&percent>=95)},[bytes,percent])
 return <><section className="dashboard-data-gauge" aria-label="قەبارەی داتا">
  <div className="dashboard-data-gauge-head"><div className="dashboard-data-gauge-title"><Database size={22}/><strong>قەبارەی داتا</strong></div><strong className={'dashboard-data-gauge-percent '+level}>{bytes===null?(error?'نەزانراو':'...'):percent.toFixed(1)+'٪'}</strong></div>
  <div className="dashboard-data-gauge-track" role="progressbar" aria-label="ڕێژەی بەکارهێنانی داتابەیس" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(percent.toFixed(1))}>
   <div className={'dashboard-data-gauge-fill '+level} style={{width:bytes===null?'0%':percent+'%'}}/>
   {[25,50,75,95].map(n=><i key={n} style={{left:n+'%'}}/>)}
  </div>
  <div className="dashboard-data-gauge-meta"><span>قەبارەی بەکارهاتوو: <b>{bytes===null?'—':formatBytes(bytes)}</b></span><span>سنووری پلانی Free: <b>{formatBytes(QUOTA)}</b></span></div>
 </section>
 {alertOpen&&<div className="storage-alert-backdrop" role="presentation"><section className="storage-alert" role="alertdialog" aria-modal="true" aria-labelledby="dashboard-storage-alert-title"><button className="storage-alert-close" onClick={()=>setAlertOpen(false)} aria-label="داخستن"><X size={20}/></button><div className="storage-alert-icon"><AlertTriangle size={30}/></div><h2 id="dashboard-storage-alert-title">سەرپەرشتیاری میلاكات</h2><p>ئاگاداربە! قەبارەی گشتی داتابەیسەكە لە لێواری پڕ بونە و پێویستە چارەسەری بكەیت.</p><small>ئاستی بەکارهێنان: {percent.toFixed(1)}٪ لە 100٪</small><button className="storage-alert-confirm" onClick={()=>setAlertOpen(false)}>باشە</button></section></div>}
 </>
}
