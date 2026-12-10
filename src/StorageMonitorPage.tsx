import { useCallback, useEffect, useState } from 'react'
import { Activity, Database, HardDrive, RefreshCw, Files, Layers3, X, AlertTriangle } from 'lucide-react'
import { supabase } from './lib/supabase'
import { toArabicDigits } from './lib/digits'

type Metrics = { database_bytes:number; table_count:number; estimated_rows:number; file_count:number; file_bytes:number }
const DATABASE_QUOTA_BYTES=500*1024*1024
function formatBytes(value:number) {
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  const units=['B','KB','MB','GB','TB']
  const index=Math.min(Math.floor(Math.log(value)/Math.log(1024)),units.length-1)
  return (value/Math.pow(1024,index)).toFixed(index===0?0:2)+' '+units[index]
}
function QuotaSignal({used,quota}:{used:number;quota:number}) {
  const percent=quota>0?Math.min(100,(used/quota)*100):0
  const color=percent>=95?'critical':percent>=75?'high':percent>=50?'medium':percent>=25?'low':'safe'
  return <div className="quota-signal">
    <div className="quota-signal-head"><span>بەکارهاتوو لە سنووری پلانی ئێستا</span><strong className={'quota-percent '+color}>{percent.toFixed(1)}٪</strong></div>
    <div className="quota-track" role="progressbar" aria-label="بەکارهێنانی قەبارەی داتابەیس" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(percent.toFixed(1))}>
      <div className={'quota-fill '+color} style={{width:percent+'%'}}/>
      {[25,50,75,95].map(mark=><i key={mark} className="quota-mark" style={{left:mark+'%'}}/>)}
    </div>
    <div className="quota-values"><span>ئێستا: {formatBytes(used)}</span><span>سنووری پلانی Free: {formatBytes(quota)}</span></div>
    <div className="quota-legend">
      <span><i className="safe"/> 0–24٪</span><span><i className="low"/> 25٪</span><span><i className="medium"/> 50٪</span><span><i className="high"/> 75٪</span><span><i className="critical"/> 95٪</span>
    </div>
  </div>
}
export default function StorageMonitorPage() {
  const [metrics,setMetrics]=useState<Metrics|null>(null)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState('')
  const [updatedAt,setUpdatedAt]=useState('')
  const [alertOpen,setAlertOpen]=useState(false)
  const databasePercent=metrics?metrics.database_bytes/DATABASE_QUOTA_BYTES*100:0
  useEffect(()=>{if(databasePercent>=95)setAlertOpen(true);else setAlertOpen(false)},[databasePercent])
  const load=useCallback(async()=>{
    if(!supabase){setError('پەیوەندی بە داتابەیس ئامادە نییە.');setBusy(false);return}
    setBusy(true);setError('')
    const {data,error:rpcError}=await supabase.rpc('milakat_storage_monitor_stats')
    if(rpcError||!data){setError('نەتوانرا زانیارییەکانی داتابەیس و فایلەکان وەربگیرێت.');setMetrics(null)}
    else {setMetrics(data as unknown as Metrics);setUpdatedAt(toArabicDigits(new Date().toLocaleString('en-GB')))}
    setBusy(false)
  },[])
  useEffect(()=>{void load()},[load])
  if(error&&!metrics) return <section className="panel storage-monitor"><p className="error">{error}</p><button className="primary" onClick={()=>void load()}><RefreshCw size={16}/> دووبارە هەوڵدانەوە</button></section>
  const cards=[
    {key:'database',label:'قەبارەی داتابەیسی گشتی',icon:Database,value:busy&&!metrics?'...':formatBytes(metrics?.database_bytes||0),hint:'قەبارەی ڕاستەقینەی PostgreSQL'},
    {key:'tables',label:'خشتەکانی داتابەیس',icon:Layers3,value:busy&&!metrics?'...':String(metrics?.table_count??0),hint:'خشتەکانی Schema ـی گشتی'},
    {key:'files',label:'ژمارەی فایلە بارکراوەکان',icon:Files,value:busy&&!metrics?'...':String(metrics?.file_count??0),hint:'هەموو فایلەکانی شوێنی پاشەکەوتکردن'},
    {key:'file-size',label:'قەبارەی فایلەکان',icon:HardDrive,value:busy&&!metrics?'...':formatBytes(metrics?.file_bytes||0),hint:'کۆی قەبارەی فایلە بارکراوەکان'}
  ]
  return <div className="storage-monitor">
    {alertOpen&&<div className="storage-alert-backdrop" role="presentation">
      <section className="storage-alert" role="alertdialog" aria-modal="true" aria-labelledby="storage-alert-title">
        <button className="storage-alert-close" onClick={()=>setAlertOpen(false)} aria-label="داخستن"><X size={20}/></button>
        <div className="storage-alert-icon"><AlertTriangle size={30}/></div>
        <h2 id="storage-alert-title">سەرپەرشتیاری میلاكات</h2>
        <p>ئاگاداربە! قەبارەی گشتی داتابەیسەكە لە لێواری پڕ بونە و پێویستە چارەسەری بكەیت.</p>
        <small>ئاستی بەکارهێنان: {databasePercent.toFixed(1)}٪ لە 100٪</small>
        <button className="storage-alert-confirm" onClick={()=>setAlertOpen(false)}>باشە</button>
      </section>
    </div>}
    <section className="panel">
      <div className="panel-head">
        <div><h2>چاودێری ڕاستەقینەی داتابەیس و فایلەکان</h2><p className="muted">زانیارییەکان ڕاستەوخۆ لە داتابەیسی گشتی و Supabase Storage وەردەگیرێن</p></div>
        <button className="primary storage-refresh" onClick={()=>void load()} disabled={busy}><RefreshCw size={16}/> نوێکردنەوە</button>
      </div>
      {error&&<p className="error">{error}</p>}
      <div className="stats-grid storage-stats">
        {cards.map(card=><article className="stat-card storage-stat-card" key={card.key}>
          <div className="stat-top"><span>{card.label}</span><card.icon size={23}/></div>
          <strong>{card.value}</strong>
          <small>{card.hint}</small>
          {card.key==='database'&&metrics&&<QuotaSignal used={metrics.database_bytes} quota={DATABASE_QUOTA_BYTES}/>}
        </article>)}
      </div>
      <div className="storage-updated"><Activity size={17}/><span>دوا نوێکردنەوە: {updatedAt||'چاوەڕێ بکە'}</span></div>
      <p className="storage-signal-note">ڕەنگی سیگناڵ بە پێی ڕێژەی بەکارهێنانی سنووری 500 MB ـی پلانی Free دەگۆڕێت. لە 95٪ ئاگادارکردنەوە پیشان دەدرێت.</p>
    </section>
  </div>
}
