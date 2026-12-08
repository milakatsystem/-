import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import { supabase } from './lib/supabase'

const kurdishDigits = (value: number) => String(value).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)])

export default function DashboardEmployeeCount() {
  const [count, setCount] = useState<number | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    async function loadCount() {
      if (!supabase) { if (active) setError(true); return }
      const { count: total, error: queryError } = await supabase
        .from('employees')
        .select('id', { count: 'exact', head: true })
      if (!active) return
      if (queryError || total === null) { setError(true); return }
      setCount(total)
      setError(false)
    }
    void loadCount()
    return () => { active = false }
  }, [])

  return <article className="stat-card">
    <div className="stat-top"><span>کۆی فەرمانبەران</span><span className="stat-icon"><Users size={19}/></span></div>
    <strong>{count === null ? (error ? '—' : '...') : kurdishDigits(count)}</strong>
    <small>{count === null ? (error ? 'نەتوانرا ژمارەی فەرمانبەران بخوێندرێتەوە' : 'تکایە چاوەڕێ بکە...') : count === 1 ? 'یەک فەرمانبەر تۆمار کراوە' : 'فەرمانبەر تۆمار کراون'}</small>
  </article>
}
