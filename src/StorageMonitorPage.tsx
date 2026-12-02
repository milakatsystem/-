import { useCallback, useEffect, useState } from 'react'
import { Activity, Database, HardDrive, RefreshCw, Server, Files, Layers3 } from 'lucide-react'
import { supabase } from './lib/supabase'

type Bucket = { id:string; name:string; is_public:boolean; file_count:number; file_bytes:number }
type TableInfo = { name:string; estimated_rows:number; size_bytes:number }
type Metrics = { database_bytes:number; table_count:number; estimated_rows:number; tables:TableInfo[]; file_count:number; file_bytes:number; buckets:Bucket[] }

function formatBytes(value:number) {
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  const units=['B','KB','MB','GB','TB']
  const index=Math.min(Math.floor(Math.log(value)/Math.log(1024)),units.length-1)
  return (value/Math.pow(1024,index)).toFixed(index===0?0:2)+' '+units[index]
}

export default function StorageMonitorPage() {
  const [metrics,setMetrics]=useState<Metrics|null>(null)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState('')
  const [updatedAt,setUpdatedAt]=useState('')

  const load=useCallback(async()=>{
    if(!supabase){setError('پەیوەندی بە داتابەیس ئامادە نییە.');setBusy(false);return}
    setBusy(true);setError('')
    const {data,error:rpcError}=await supabase.rpc('milakat_storage_monitor_stats')
    if(rpcError||!data){setError('نەتوانرا زانیارییەکانی داتابەیس و فایلەکان وەربگیرێت.');setMetrics(null)}
    else {setMetrics(data as unknown as Metrics);setUpdatedAt(new Date().toLocaleString('en-GB'))}
    setBusy(false)
  },[])

  useEffect(()=>{void load()},[load])

  if(error&&!metrics) return <section className="panel storage-monitor"><p className="error">{error}</p><button className="primary" onClick={()=>void load()}><RefreshCw size={16}/> دووبارە هەوڵدانەوە</button></section>

  return <div className="storage-monitor">
    <section className="panel">
      <div className="panel-head">
        <div><h2>چاودێری ڕاستەقینەی داتابەیس و فایلەکان</h2><p className="muted">زانیارییەکان ڕاستەوخۆ لە داتابەیسی گشتی و Supabase Storage وەردەگیرێن</p></div>
        <button className="primary storage-refresh" onClick={()=>void load()} disabled={busy}><RefreshCw size={16}/> نوێکردنەوە</button>
      </div>
      {error&&<p className="error">{error}</p>}
      <div className="stats-grid storage-stats">
        <article className="stat-card"><div className="stat-top"><span>قەبارەی داتابەیسی گشتی</span><Database size={19}/></div><strong>{busy&&!metrics?'...':formatBytes(metrics?.database_bytes||0)}</strong><small>قەبارەی ڕاستەقینەی PostgreSQL</small></article>
        <article className="stat-card"><div className="stat-top"><span>خشتەکانی داتابەیس</span><Layers3 size={19}/></div><strong>{busy&&!metrics?'...':metrics?.table_count??0}</strong><small>خشتەکانی Schema ـی گشتی</small></article>
        <article className="stat-card"><div className="stat-top"><span>ژمارەی فایلە بارکراوەکان</span><Files size={19}/></div><strong>{busy&&!metrics?'...':metrics?.file_count??0}</strong><small>هەموو فایلەکانی شوێنی پاشەکەوتکردن</small></article>
        <article className="stat-card"><div className="stat-top"><span>قەبارەی فایلەکان</span><HardDrive size={19}/></div><strong>{busy&&!metrics?'...':formatBytes(metrics?.file_bytes||0)}</strong><small>کۆی قەبارەی فایلە بارکراوەکان</small></article>
      </div>
      <div className="storage-updated"><Activity size={15}/><span>دوا نوێکردنەوە: {updatedAt||'چاوەڕێ بکە'}</span></div>
    </section>

    <section className="panel">
      <div className="panel-head"><div><h2>شوێنی پاشەکەوتکردنی فایلەکان</h2><p className="muted">Bucket ـە ڕاستەقینەکانی Supabase Storage</p></div><Server size={21}/></div>
      {!metrics?.buckets?.length?<p className="muted">هیچ شوێنێکی پاشەکەوتکردن نەدۆزرایەوە.</p>:<div className="storage-table-wrap"><table className="storage-table"><thead><tr><th>ناوی شوێن</th><th>جۆری دەستگەیشتن</th><th>ژمارەی فایل</th><th>قەبارەی فایلەکان</th></tr></thead><tbody>{metrics.buckets.map(bucket=><tr key={bucket.id}><td>{bucket.name}</td><td>{bucket.is_public?'گشتی':'پارێزراو'}</td><td>{bucket.file_count}</td><td>{formatBytes(bucket.file_bytes)}</td></tr>)}</tbody></table></div>}
    </section>

    <section className="panel">
      <div className="panel-head"><div><h2>قەبارەی خشتەکانی داتابەیس</h2><p className="muted">ژمارەی تۆمارەکان لە ئاماری PostgreSQL ـەوەیە و نزیکەییە</p></div></div>
      {!metrics?.tables?.length?<p className="muted">هیچ خشتەیەک نییە.</p>:<div className="storage-table-wrap"><table className="storage-table"><thead><tr><th>ناوی خشتە</th><th>ژمارەی تۆمار (نزیکەیی)</th><th>قەبارە</th></tr></thead><tbody>{metrics.tables.map(table=><tr key={table.name}><td>{table.name}</td><td>{table.estimated_rows.toLocaleString('en-US')}</td><td>{formatBytes(table.size_bytes)}</td></tr>)}</tbody></table></div>}
    </section>
  </div>
}
