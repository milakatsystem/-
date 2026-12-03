import { useCallback, useEffect, useState } from 'react'
import { Activity, Database, HardDrive, RefreshCw, Files, Layers3 } from 'lucide-react'
import { supabase } from './lib/supabase'

type Metrics = { database_bytes:number; table_count:number; estimated_rows:number; file_count:number; file_bytes:number }
function formatBytes(value:number) {
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  const units=['B','KB','MB','GB','TB']
  const index=Math.min(Math.floor(Math.log(value)/Math.log(1024)),units.length-1)
  return (value/Math.pow(1024,index)).toFixed(index===0?0:2)+' '+units[index]
}
function LevelSignal({value,ceiling}:{value:number;ceiling:number}) {
  const ratio=value>0?Math.min(1,Math.log10(value+1)/Math.log10(ceiling+1)):0
  const level=value>0?Math.max(1,Math.ceil(ratio*5)):0
  return <div className="storage-level" role="img" aria-label={'ئاستی پێوانەیی: '+level+' لە 5'}>
    <div className="storage-level-bars">{[1,2,3,4,5].map(n=><i key={n} className={n<=level?'active':''}/>)}</div>
    <span>ئاست: {level}/5</span>
  </div>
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
  const cards=[
    {key:'database',label:'قەبارەی داتابەیسی گشتی',icon:Database,value:busy&&!metrics?'...':formatBytes(metrics?.database_bytes||0),hint:'قەبارەی ڕاستەقینەی PostgreSQL',level:metrics?.database_bytes||0,ceiling:1073741824},
    {key:'tables',label:'خشتەکانی داتابەیس',icon:Layers3,value:busy&&!metrics?'...':String(metrics?.table_count??0),hint:'خشتەکانی Schema ـی گشتی',level:metrics?.table_count||0,ceiling:100},
    {key:'files',label:'ژمارەی فایلە بارکراوەکان',icon:Files,value:busy&&!metrics?'...':String(metrics?.file_count??0),hint:'هەموو فایلەکانی شوێنی پاشەکەوتکردن',level:metrics?.file_count||0,ceiling:10000},
    {key:'file-size',label:'قەبارەی فایلەکان',icon:HardDrive,value:busy&&!metrics?'...':formatBytes(metrics?.file_bytes||0),hint:'کۆی قەبارەی فایلە بارکراوەکان',level:metrics?.file_bytes||0,ceiling:1073741824}
  ]
  return <div className="storage-monitor">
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
          <LevelSignal value={card.level} ceiling={card.ceiling}/>
        </article>)}
      </div>
      <div className="storage-updated"><Activity size={17}/><span>دوا نوێکردنەوە: {updatedAt||'چاوەڕێ بکە'}</span></div>
      <p className="storage-signal-note">نیشاندەری سیگناڵ ئاستی ژمارە و قەبارەکان بە پێوانەی بینراو پیشان دەدات؛ سنووری پلانی پاشەکەوتکردن نییە.</p>
    </section>
  </div>
}
