import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import { supabase } from './lib/supabase'

export default function DashboardEmployeeCount() {
  const [count, setCount] = useState<number | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true

    async function loadCount() {
      if (!supabase) {
        if (active) setError(true)
        return
      }

      const { count: total, error: queryError } = await supabase
        .from('employees')
        .select('id', { count: 'exact', head: true })
        .neq('status', 'inactive')

      if (!active) return
      if (queryError || total === null) {
        setError(true)
        return
      }

      setCount(total)
      setError(false)
    }

    void loadCount()
    return () => { active = false }
  }, [])

  const value = count === null ? (error ? '—' : '...') : String(count)
  const hint = count === null
    ? (error ? 'نەتوانرا ژمارەی فەرمانبەران بخوێندرێتەوە' : 'تکایە چاوەڕێ بکە...')
    : count === 0
      ? 'هیچ فەرمانبەرێکی چالاک تۆمار نەکراوە'
      : count === 1
        ? 'یەک فەرمانبەر تۆمار کراوە'
        : 'فەرمانبەر تۆمار کراون'

  return <article className="stat-card">
    <div className="stat-top">
      <span>کۆی فەرمانبەران</span>
      <span className="stat-icon"><Users size={19}/></span>
    </div>
    <strong>{value}</strong>
    <small>{hint}</small>
  </article>
}
