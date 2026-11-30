import { createClient } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const supabaseReady = Boolean(url && key && key !== 'PUT_THE_NEW_MILAKAT_PROJECT_ANON_KEY_HERE')
export const supabase = supabaseReady ? createClient(url!, key!) : null