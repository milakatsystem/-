import { useEffect, useState } from 'react'
import { Users, UserRound, Building2 } from 'lucide-react'
import { supabase } from './lib/supabase'

type Counts = { user_accounts: number; employees: number; departments: number }
const arabic = (value: number) => String(value).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
export default function AdminUserDataSummary() {
  const [counts, setCounts] = useState<Counts | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) { if (active) setError(true); return }
      const { data, error } = await supabase.rpc('milakat_admin_user_data_counts')
      if (!active) return
      if (error || !data) { setError(true); return }
      setCounts({
        user_accounts: Number(data.user_accounts) || 0,
        employees: Number(data.employees) || 0,
        departments: Number(data.departments) || 0
      })
    }
    void load()
    return () => { active = false }
  }, [])
  const items = [
    { label: 'کۆی هەژمارەکانی بەکارهێنەران', value: counts?.user_accounts, icon: Users },
    { label: 'کۆی فەرمانبەرانی هەژمارەکان', value: counts?.employees, icon: UserRound },
    { label: 'کۆی فەرمانگەکانی هەژمارەکان', value: counts?.departments, icon: Building2 }
  ]
  return <section className="panel admin-user-data-summary" dir="rtl">
    <div className="panel-head"><div><h2>پوختەی ژمارەیی هەژمارەکان</h2><p className="muted">تەنها ژمارەی گشتی پیشان دەدرێت؛ هیچ ناو یان وردەکارییەک نیشان نادرێت.</p></div></div>
    <div className="stats-grid">{items.map(item => <article className="stat-card" key={item.label}><div className="stat-top"><span>{item.label}</span><item.icon size={18}/></div><strong>{counts ? arabic(item.value || 0) : error ? '—' : '...'}</strong></article>)}</div>
  </section>
}
