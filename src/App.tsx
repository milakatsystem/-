import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, FocusEvent, ChangeEvent } from 'react'
import { Activity, Database, Archive, ArrowDownUp, BadgeCheck, Banknote, Bell, Eye, EyeOff, BookOpen, Building2, CalendarDays, ChevronDown, ClipboardList, FileBarChart, FileText, Fingerprint, Printer, FolderOpen, GraduationCap, LayoutDashboard, LogOut, Menu, Search, Settings, ShieldCheck, Trash2, UserCog, Users, X, Wifi, WifiOff } from 'lucide-react'
import { supabase, supabaseReady } from './lib/supabase'
import ModulePage from './ModulePage'
import PermanentEmployeeRegisterPage from './PermanentEmployeeRegisterPage'
import ContractEmployeeRegisterPage from './ContractEmployeeRegisterPage'
import DashboardDataTools from './DashboardDataTools'
import StorageMonitorPage from './StorageMonitorPage'
import DashboardDataGauge from './DashboardDataGauge'
import DashboardEmployeeCount from './DashboardEmployeeCount'
import AdminUserDataSummary from './AdminUserDataSummary'
import AccessTokenSettings from './AccessTokenSettings'
import { toArabicDigits, toLatinDigits } from './lib/digits'
import RetirementPage from './RetirementPage'
import ServiceDurationPage from './ServiceDurationPage'

const sections = [
  { id: 'permanent', title: 'فەرمانبەرانی هەمیشەیی', icon: Users, group: 'فەرمانبەران' },
  { id: 'permanent-print', title: 'چاپی زانیاری فەرمانبەری هەمیشەیی', icon: Printer, group: 'فەرمانبەران' },
  { id: 'permanent-register', title: 'تۆماری فەرمانبەرانی هەمیشەیی', icon: FileText, group: 'فەرمانبەران' },
  { id: 'contract', title: 'فەرمانبەرانی گرێبەست', icon: Users, group: 'فەرمانبەران' },
  { id: 'contract-print', title: 'چاپی زانیاری فەرمانبەری گرێبەست', icon: Printer, group: 'فەرمانبەران' },
  { id: 'contract-register', title: 'تۆماری فەرمانبەرانی گرێبەست', icon: FileText, group: 'فەرمانبەران' },
  { id: 'daily', title: 'فەرمانبەرانی کرێی ڕۆژانە', icon: Users, group: 'فەرمانبەران' },
  { id: 'add-permanent', title: 'زیادبوونی فەرمانبەرانی هەمیشەیی', icon: Activity, group: 'گۆڕانکارییەکانی فەرمانبەران' },
  { id: 'add-contract', title: 'زیادبوونی فەرمانبەرانی گرێبەست', icon: Activity, group: 'گۆڕانکارییەکانی فەرمانبەران' },
  { id: 'reduce-permanent', title: 'کەمبوونی فەرمانبەرانی هەمیشەیی', icon: Archive, group: 'گۆڕانکارییەکانی فەرمانبەران' },
  { id: 'reduce-contract', title: 'کەمبوونی فەرمانبەرانی گرێبەست', icon: Archive, group: 'گۆڕانکارییەکانی فەرمانبەران' },
  { id: 'permanent-info', title: 'زانیاری فەرمانبەری هەمیشەیی', icon: FileText, group: 'گۆڕانکارییەکانی فەرمانبەران' },
  { id: 'contract-info', title: 'زانیاری فەرمانبەری گرێبەست', icon: FileText, group: 'گۆڕانکارییەکانی فەرمانبەران' },
  { id: 'transfer-permanent', title: 'تەنسیبی فەرمانبەرانی هەمیشەیی', icon: ArrowDownUp, group: 'گۆڕانکارییەکانی فەرمانبەران' },
  { id: 'transfer-contract', title: 'تەنسیبی فەرمانبەرانی گرێبەست', icon: ArrowDownUp, group: 'گۆڕانکارییەکانی فەرمانبەران' },
  { id: 'hire-permanent', title: 'دامەزراندنی فەرمانبەری هەمیشەیی', icon: BadgeCheck, group: 'گۆڕانکارییەکانی فەرمانبەران' },
  { id: 'hire-contract', title: 'دامەزراندنی فەرمانبەری گرێبەست', icon: BadgeCheck, group: 'گۆڕانکارییەکانی فەرمانبەران' },
  { id: 'departments', title: 'کۆدی دامەزراوە و زانیاری فەرمانگەکان', icon: Building2, group: 'بەڕێوەبردنی دامەزراوەکان' },
  { id: 'responsibles', title: 'لێپرسراوی فەرمانگە', icon: UserCog, group: 'بەڕێوەبردنی دامەزراوەکان' },
    { id: 'salary', title: 'مووچە و پلە و قۆناغ', icon: Banknote, group: 'زانیاری و خزمەتگوزارییەکان' },
  { id: 'retirement-permanent', title: 'خانەنیشینی ساڵانە/هەمیشەیی', icon: Users, group: 'زانیاری و خزمەتگوزارییەکان' },
  { id: 'retirement-contract', title: 'خانەنیشینی/فەرمانبەری گرێبەست', icon: Users, group: 'زانیاری و خزمەتگوزارییەکان' },
  { id: 'unpaid', title: 'مۆڵەتی بێ مووچە', icon: CalendarDays, group: 'زانیاری و خزمەتگوزارییەکان' },
  { id: 'service-duration', title: 'هەژماری خزمەتی فەرمانبەران', icon: CalendarDays, group: 'زانیاری و خزمەتگوزارییەکان' },
  { id: 'addresses', title: 'ناونیشانی فەرمانبەرێتی بە کوردی و عەرەبی', icon: BookOpen, group: 'زانیاری و خزمەتگوزارییەکان' },
  { id: 'attachments', title: 'هاوپێچی فەرمانبەرانی هەمیشەیی', icon: FolderOpen, group: 'زانیاری و خزمەتگوزارییەکان' },
  { id: 'contract-attachments', title: 'هاوپێچی فەرمانبەرانی گرێبەست', icon: FolderOpen, group: 'زانیاری و خزمەتگوزارییەکان' },
  { id: 'qr', title: 'کۆدی QR ی فەرمانبەرانی هەمیشەیی', icon: Fingerprint, group: 'زانیاری و خزمەتگوزارییەکان' },
  { id: 'contract-qr', title: 'کۆدی QR ی فەرمانبەرانی گرێبەست', icon: Fingerprint, group: 'زانیاری و خزمەتگوزارییەکان' },
  { id: 'storage-monitor', title: 'چاودێری قەبارەی داتا و شوێنی پاشەکەوتکردن', icon: Database, group: 'زانیاری و خزمەتگوزارییەکان' },
]
const digits = toLatinDigits
const arabicDigits = (s: string) => toArabicDigits(s)

type User = { id?: string; email?: string; user_metadata?: { username?: string; display_name?: string } }
type ManagedUser = { user_id: string; username: string; display_name: string; status: 'چالاک' | 'ناچالاک' }
export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState('dashboard')
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' })
  }, [page])
  const [query, setQuery] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [registerOpen, setRegisterOpen] = useState(false)
  const [registerUsername, setRegisterUsername] = useState('')
  const [registerDisplayName, setRegisterDisplayName] = useState('')
  const [registerPassword, setRegisterPassword] = useState('')
  const [showRegisterPassword, setShowRegisterPassword] = useState(false)
  const [registerBusy, setRegisterBusy] = useState(false)
  const [registerNotice, setRegisterNotice] = useState<'success'|'failure'|''>('')
  const [registerErrorMessage, setRegisterErrorMessage] = useState('')
  const registerUsernameInputRef = useRef<HTMLInputElement>(null)
  const registerDisplayNameInputRef = useRef<HTMLInputElement>(null)
  const registerPasswordInputRef = useRef<HTMLInputElement>(null)
  const [recoveryOpen, setRecoveryOpen] = useState(false)
  const [recoveryStage, setRecoveryStage] = useState<'request'|'verify'>('request')
  const [recoveryDisplayName, setRecoveryDisplayName] = useState('')
  const [recoveryUsername, setRecoveryUsername] = useState('')
  const [recoveryToken, setRecoveryToken] = useState('')
  const [recoveryIssuedCode, setRecoveryIssuedCode] = useState('')
  const [recoveryMessage, setRecoveryMessage] = useState('')
  const [recoveryError, setRecoveryError] = useState('')
  const [recoveryCopyMessage, setRecoveryCopyMessage] = useState('')
  const [recoveryBusy, setRecoveryBusy] = useState(false)
  const recoveryDisplayNameInputRef = useRef<HTMLInputElement>(null)
  const recoveryUsernameInputRef = useRef<HTMLInputElement>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const usernameInputRef = useRef<HTMLInputElement>(null)
  const passwordInputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const input = registerOpen ? registerUsernameInputRef.current : usernameInputRef.current
    if (!input) return
    input.focus()
    if (!registerOpen) input.select()
  }, [registerOpen])
  useEffect(() => {
    if (!recoveryOpen) return
    const input = recoveryStage === 'request' ? recoveryDisplayNameInputRef.current : recoveryUsernameInputRef.current
    input?.focus()
    input?.select()
  }, [recoveryOpen, recoveryStage])
  const [newAccountPassword, setNewAccountPassword] = useState('')
  const newAccountPasswordInputRef = useRef<HTMLInputElement>(null)
  const [showAccountPassword, setShowAccountPassword] = useState(false)
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [preferredName, setPreferredName] = useState('')
  const [preferredNameSaving, setPreferredNameSaving] = useState(false)
  const [preferredNameMessage, setPreferredNameMessage] = useState('')
  const [preferredNameError, setPreferredNameError] = useState('')
  useEffect(() => { setPreferredName(String(user?.user_metadata?.display_name || '')); setPreferredNameMessage(''); setPreferredNameError('') }, [user?.id, user?.user_metadata?.display_name])
  const [isSystemAdmin, setIsSystemAdmin] = useState(false)
  const [userPermissions, setUserPermissions] = useState<string[]>([])
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([])
  const [managedUsersLoading, setManagedUsersLoading] = useState(false)
  const [managedUsersError, setManagedUsersError] = useState('')
  const [selectedDeleteUser, setSelectedDeleteUser] = useState('')
  const [userDeleteBusy, setUserDeleteBusy] = useState(false)
  const [userDeleteMessage, setUserDeleteMessage] = useState('')
  const [userDeleteError, setUserDeleteError] = useState('')
  const [isOnline, setIsOnline] = useState(() => typeof navigator === 'undefined' ? true : navigator.onLine)
  useEffect(() => { const updateNetwork = () => setIsOnline(navigator.onLine); window.addEventListener('online', updateNetwork); window.addEventListener('offline', updateNetwork); return () => { window.removeEventListener('online', updateNetwork); window.removeEventListener('offline', updateNetwork) } }, [])
  useEffect(() => { if (page === 'settings') { const timer = window.setTimeout(() => { newAccountPasswordInputRef.current?.focus() }, 80); return () => window.clearTimeout(timer) } }, [page])
  useEffect(() => {
    const root = document.body
    const convertNode = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const parent = node.parentElement
        if (parent && !parent.closest('script,style,textarea,code,pre,[contenteditable="true"]')) {
          const value = node.nodeValue || ''
          const converted = arabicDigits(value)
          if (converted !== value) node.nodeValue = converted
        }
        return
      }
      if (node.nodeType === Node.ELEMENT_NODE) {
        const element = node as HTMLElement
        if (element.matches('script,style,code,pre,[contenteditable="true"]')) return
        const descendants = [element, ...Array.from(element.querySelectorAll('*'))] as HTMLElement[]
        descendants.forEach(child => {
          if (child.matches('script,style,code,pre,[contenteditable="true"]') || child.closest('script,style,code,pre,[contenteditable="true"]')) return
          if (child instanceof HTMLInputElement && child.type !== 'password' && !child.hasAttribute('data-password-field') && !['date','time','datetime-local','month','week'].includes(child.type)) child.value = arabicDigits(child.value)
          if (child instanceof HTMLTextAreaElement) child.value = arabicDigits(child.value)
          for (const attr of ['placeholder','title','aria-label','alt']) {
            const value = child.getAttribute(attr)
            if (value && /[0-9۰-۹٠-٩]/.test(value)) {
              const converted = arabicDigits(value)
              if (converted !== value) child.setAttribute(attr, converted)
            }
          }
        })
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
        let child: Node | null
        while ((child = walker.nextNode())) convertNode(child)
      }
    }
    convertNode(root)
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData' && record.target.nodeType === Node.TEXT_NODE) convertNode(record.target)
        record.addedNodes.forEach(convertNode)
        if (record.type === 'attributes' && record.target instanceof Element) convertNode(record.target)
      }
    })
    observer.observe(root, {subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['placeholder','title','aria-label','alt']})
    return () => observer.disconnect()
  }, [])
  function focusNextField(target: HTMLElement) {
    const form = target.closest('form')
    if (!form) return
    const nodes = Array.from(form.querySelectorAll<HTMLElement>('input:not([type="hidden"]),select,textarea,button[type="submit"]'))
      .filter(el => !el.hasAttribute('disabled') && el.tabIndex !== -1 && !(el instanceof HTMLInputElement && el.type === 'password'))
    const index = nodes.indexOf(target)
    if (index >= 0 && index < nodes.length - 1) nodes[index + 1].focus()
    else if (index === nodes.length - 1) (form as HTMLFormElement).requestSubmit()
  }
  function handleGlobalKeyDown(event: KeyboardEvent<HTMLElement>) {
    const target = event.target as HTMLElement
    if (event.key === 'F2') {
      const field = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
        ? target
        : target.closest('label')?.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input,textarea,select')
      if (field) {
        event.preventDefault()
        field.focus()
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.setSelectionRange(field.value.length, field.value.length)
        else field.click()
      } else {
        const row = target.closest('tr')
        const edit = row?.querySelector<HTMLButtonElement>('.row-actions button.secondary')
        if (edit) { event.preventDefault(); edit.click() }
      }
      return
    }
    if (event.key !== 'Enter' || event.shiftKey || target instanceof HTMLTextAreaElement) return
    if (target.id === 'permanent-upn' || target.id === 'contract-upn') return
    // Registration form: Enter must behave exactly like Tab, moving focus into the next input.
    if (target.closest('.register-form') && target instanceof HTMLInputElement) {
      event.preventDefault()
      event.stopPropagation()
      const fields = Array.from(target.closest('form')!.querySelectorAll<HTMLInputElement>('input:not([disabled])')).filter(field => field.type !== 'hidden')
      const index = fields.indexOf(target)
      if (index >= 0 && index < fields.length - 1) fields[index + 1].focus()
      else if (index === fields.length - 1) target.closest('form')!.querySelector<HTMLButtonElement>('button[type="submit"]')?.focus()
      return
    }
    // Login username: handle Enter during capture, before the input's own key handler.
    if (target === usernameInputRef.current && target.closest('.login-form-area form')) {
      event.preventDefault()
      event.stopPropagation()
      passwordInputRef.current?.focus()
      return
    }
    if (target instanceof HTMLInputElement && target === passwordInputRef.current && target.closest('.login-form-area form')) {
      event.preventDefault()
      event.stopPropagation()
      ;(target.closest('form') as HTMLFormElement).requestSubmit()
      return
    }
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return
    if (target instanceof HTMLInputElement && target.type === 'password') return
    if (target.closest('.editable-combo,.managed-combo-editor')) return
    if (!target.closest('form')) return
    event.preventDefault()
    event.stopPropagation()
    focusNextField(target)
  }
  function handleInputFocus(event: FocusEvent<HTMLElement>) {
    const target = event.target
    if ((((target instanceof HTMLInputElement && !target.hasAttribute('data-password-field') && !['password','date','time','datetime-local','month','week'].includes(target.type)) || target instanceof HTMLTextAreaElement))) target.value = arabicDigits(target.value)
  }
  function handleDisplayedDigits(event: FormEvent<HTMLElement>) {
    const target = event.target
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) || (target instanceof HTMLInputElement && (target.hasAttribute('data-password-field') || ['password','date','time','datetime-local','month','week'].includes(target.type)))) return
    window.requestAnimationFrame(() => {
      if (!target.isConnected) return
      const value = arabicDigits(target.value)
      if (value !== target.value) {
        const start = target.selectionStart, end = target.selectionEnd
        target.value = value
        if (document.activeElement === target && start !== null && end !== null) target.setSelectionRange(start, end)
      }
    })
  }
  function handleInputBlur(event: FocusEvent<HTMLDivElement>) {
    const target = event.target
    if ((((target instanceof HTMLInputElement && !target.hasAttribute('data-password-field') && !['password','date','time','datetime-local','month','week'].includes(target.type)) || target instanceof HTMLTextAreaElement))) {
      window.requestAnimationFrame(() => { target.value = arabicDigits(target.value) })
    }
  }

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); setLoading(false) })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => { setUser(session?.user ?? null) })
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    let active = true
    async function refreshMyPermissions() {
      if (!supabase || !user?.id) { if (active) setUserPermissions([]); return }
      const { data, error } = await supabase.rpc('milakat_my_permissions')
      if (active) setUserPermissions(!error && Array.isArray(data) ? data : [])
    }
    if (page === 'settings') void refreshMyPermissions()
    return () => { active = false }
  }, [page, user?.id])
  useEffect(() => {
    let active = true
    async function checkRole() {
      if (!supabase || !user?.id) { if (active) setIsSystemAdmin(false); return }
      if (active) setIsSystemAdmin(false)
      const { data, error } = await supabase.rpc('milakat_is_system_admin')
      if (active) setIsSystemAdmin(!error && data === true)
      const { data: permissionData, error: permissionError } = await supabase.rpc('milakat_my_permissions')
      if (active) setUserPermissions(!permissionError && Array.isArray(permissionData) ? permissionData : [])
    }
    void checkRole()
    return () => { active = false }
  }, [user?.id])
  useEffect(() => {
    if (!loading && !user) usernameInputRef.current?.focus()
  }, [loading, user])
  const filtered = useMemo(() => sections.filter(s => s.title.includes(query.trim()) && (s.id !== 'storage-monitor' || isSystemAdmin)), [query, isSystemAdmin])
  async function login(e: FormEvent) {
    e.preventDefault(); setLoginError('')
    if (!supabase) { setLoginError('پەیوەندی بە داتابەیس ئامادە نییە. ڕێکخستنی ژینگە پێویستە.'); return }
    const loginIdentifier = username.trim()
    // Send the password exactly as typed. Never normalize or translate its digits.
    const { data: loginData, error } = await supabase.functions.invoke('milakat-username-login', {
      body: { username: loginIdentifier, password }
    })
    let loginFailureReason = typeof loginData?.error === 'string' ? loginData.error : ''
    const errorContext = (error as { context?: Response } | null)?.context
    if (!loginFailureReason && errorContext) {
      try {
        const responseBody = await errorContext.clone().json()
        if (typeof responseBody?.error === 'string') loginFailureReason = responseBody.error
      } catch { /* Keep the safe fallback below. */ }
    }
    if (error || loginData?.error || !loginData?.session) {
      setLoginError(loginFailureReason || 'چوونەژوورەوە سەرکەوتوو نەبوو. تکایە ناوی بەکارهێنەر و وشەی نهێنی بپشکنە.')
    } else {
      const { error: sessionError } = await supabase.auth.setSession(loginData.session)
      if (sessionError) setLoginError('نەتوانرا چوونەژوورەوە تەواو بکرێت. تکایە دووبارە هەوڵ بدە.')
    }
  }
  async function registerAccount(e: FormEvent) {
    e.preventDefault()
    if (!supabase || registerBusy) return
    setRegisterBusy(true)
    setRegisterNotice('')
    setRegisterErrorMessage('')
    const { data, error } = await supabase.functions.invoke('milakat-public-register', {
      body: { username: registerUsername.trim(), display_name: registerDisplayName.trim(), password: registerPassword }
    })
    if (error || data?.error || !data?.message) {
      let reason = (data?.error && String(data.error)) || ''
      const errorContext = (error as { context?: Response } | null)?.context
      if (!reason && errorContext) {
        try {
          const responseBody = await errorContext.clone().json()
          if (responseBody?.error) reason = String(responseBody.error)
        } catch { /* Use the safe fallback below. */ }
      }
      setRegisterErrorMessage(reason || 'پەیوەندی بە خزمەتگوزاری دروستکردنی هەژمار سەرکەوتوو نەبوو. تکایە دووبارە هەوڵ بدە.')
      setRegisterNotice('failure')
    } else setRegisterNotice('success')
    setRegisterBusy(false)
  }
  async function requestRecovery(e: FormEvent) {
    e.preventDefault()
    if (!supabase || recoveryBusy) return
    setRecoveryBusy(true); setRecoveryError(''); setRecoveryMessage(''); setRecoveryIssuedCode('')
    const { data, error } = await supabase.functions.invoke('milakat-recovery-request', { body: { display_name: recoveryDisplayName.trim() } })
    if (error || data?.error) setRecoveryError('ناردنی داواکاری سەرکەوتوو نەبوو. تکایە دووبارە هەوڵ بدە.')
    else {
      if (!data?.issued_code) setRecoveryError('کۆدی فریاکەوتن لە وەڵامی سیستەمدا نەگەڕایەوە.')
      else {
        setRecoveryIssuedCode(String(data.issued_code))
        setRecoveryToken('')
        setRecoveryUsername('')
        setRecoveryStage('verify')
        setRecoveryMessage('')
      }
    }
    setRecoveryBusy(false)
  }
  async function verifyRecovery(e: FormEvent) {
    e.preventDefault()
    if (!supabase || recoveryBusy) return
    setRecoveryBusy(true); setRecoveryError('')
    const { data, error } = await supabase.functions.invoke('milakat-recovery-verify', { body: { username: recoveryUsername.trim(), token: digits(recoveryToken) } })
    if (error || data?.error || !data?.session) {
      let responseError = (data?.error && String(data.error)) || 'پشتڕاستکردنەوەی کۆدی فریاکەوتن سەرکەوتوو نەبوو.'
      const errorContext = (error as { context?: Response } | null)?.context
      if (errorContext) {
        try {
          const errorBody = await errorContext.clone().json()
          if (errorBody?.error) responseError = String(errorBody.error)
        } catch { /* Keep the safe fallback message. */ }
      }
      setRecoveryError(responseError)
    } else {
      const { error: sessionError } = await supabase.auth.setSession(data.session)
      if (sessionError) setRecoveryError('نەتوانرا چوونەژوورەوە تەواو بکرێت.')
      else {
        setRecoveryOpen(false)
        setRecoveryStage('request')
        setRecoveryDisplayName(''); setRecoveryUsername(''); setRecoveryToken(''); setRecoveryIssuedCode('')
        setRecoveryMessage(''); setRecoveryError('')
        setPasswordMessage('پشتڕاستکردنەوە سەرکەوتوو بوو. تکایە لەم بەشەدا وشەی نهێنی نوێ دابنێ.')
        setPage('settings')
      }
    }
    setRecoveryBusy(false)
  }
  async function copyRecoveryCode() {
    if (!recoveryIssuedCode) return
    try {
      await navigator.clipboard.writeText(recoveryIssuedCode)
      setRecoveryCopyMessage('کۆپی كۆدی فریاكەوتن سەركەوتوو بوو.')
      setRecoveryError('')
    } catch {
      setRecoveryCopyMessage('')
      setRecoveryError('کۆپی کردنی کۆدی فریاکەوتن سەرکەوتوو نەبوو؛ تکایە بە دەستی کۆدەکە هەڵبژێرە و کۆپی بکە.')
    }
  }
  function closeRecovery() {
    setRecoveryOpen(false); setRecoveryStage('request')
    setRecoveryDisplayName(''); setRecoveryUsername(''); setRecoveryToken(''); setRecoveryIssuedCode('')
    setRecoveryMessage(''); setRecoveryError(''); setRecoveryCopyMessage('')
  }
  async function logout() {
    await supabase?.auth.signOut()
    setUsername('')
    setPassword('')
    setShowPassword(false)
    setLoginError('')
    setPage('dashboard')
    setSidebarOpen(false)
    usernameInputRef.current?.blur()
    passwordInputRef.current?.blur()
  }
  useEffect(() => {
    let active = true
    async function loadManagedUsers() {
      if (!supabase || page !== 'user-monitor' || !isSystemAdmin) return
      setManagedUsersLoading(true); setManagedUsersError('')
      const { data, error } = await supabase.functions.invoke('milakat-admin-list-users', { body: {} })
      if (!active) return
      if (error || data?.error) { setManagedUsersError('نەتوانرا لیستی بەکارهێنەران بخوێندرێتەوە.'); setManagedUsersLoading(false); return }
      setManagedUsers(Array.isArray(data?.users) ? data.users.map((item: ManagedUser) => item) : [])
      setManagedUsersLoading(false)
    }
    void loadManagedUsers()
    return () => { active = false }
  }, [page, isSystemAdmin, user?.id])
  async function deleteManagedUser() {
    if (!supabase || !isSystemAdmin || !selectedDeleteUser || userDeleteBusy) return
    if (!window.confirm('ئایا دڵنیایت لە سڕینەوەی هەژماری ' + selectedDeleteUser + '؟ ئەم کردارە ناگەڕێتەوە.')) return
    setUserDeleteBusy(true); setUserDeleteMessage(''); setUserDeleteError('')
    const { data, error } = await supabase.functions.invoke('milakat-admin-delete-user', { body: { username: selectedDeleteUser } })
    if (error || data?.error) setUserDeleteError(data?.error || 'سڕینەوەی بەکارهێنەر سەرکەوتوو نەبوو.')
    else {
      setUserDeleteMessage('هەژماری بەکارهێنەر بە سەرکەوتوویی سڕدرایەوە.')
      setManagedUsers(items => items.filter(item => item.username !== selectedDeleteUser))
      setSelectedDeleteUser('')
    }
    setUserDeleteBusy(false)
  }
  async function savePreferredName(e: FormEvent) {
    e.preventDefault()
    const cleanName = preferredName.trim()
    if (!supabase || !user || !cleanName) {
      setPreferredNameError('تکایە ناوی خوازراو بنووسە.')
      setPreferredNameMessage('')
      return
    }
    setPreferredNameSaving(true); setPreferredNameMessage(''); setPreferredNameError('')
    const { data, error } = await supabase.auth.updateUser({ data: { display_name: cleanName } })
    if (error) {
      setPreferredNameError('پەسەندکردنی ناوی خوازراو سەرکەوتوو نەبوو. تکایە دووبارە هەوڵ بدە.')
    } else {
      if (data.user) setUser(data.user as User)
      setPreferredName(cleanName)
      setPreferredNameMessage('ناوی خوازراو بە سەرکەوتوویی پەسەند کرا.')
    }
    setPreferredNameSaving(false)
  }
  async function changePassword(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !newAccountPassword) return
    setPasswordSaving(true); setPasswordMessage(''); setPasswordError('')
    try {
      // Passwords must use the same derived format as milakat-username-login.
      // Direct auth.updateUser({ password }) stores a raw password and breaks
      // the custom login flow, which always verifies the derived password.
      const { data, error } = await supabase.functions.invoke('milakat-admin-update-user', {
        body: { password: newAccountPassword }
      })
      if (error || data?.error) {
        const reason = String(data?.error || error?.message || '').toLowerCase()
        if (reason.includes('weak') || reason.includes('password')) {
          setPasswordError(data?.error || 'گۆڕینی وشەی نهێنی ئەنجام نەدرا. تکایە دووبارە هەوڵ بدە.')
        } else {
          setPasswordError(data?.error || 'گۆڕینی وشەی نهێنی ئەنجام نەدرا. تکایە پەیوەندی ئینتەرنێت و هەژمارەکەت بپشکنە و دووبارە هەوڵ بدە.')
        }
      } else {
        if (data?.session) {
          const { error: sessionError } = await supabase.auth.setSession(data.session)
          if (sessionError) {
            setPasswordError('وشەی نهێنی گۆڕدرا، بەڵام نوێکردنەوەی دانیشتن تەواو نەبوو. تکایە جارێکی تر بچۆرە ژوورەوە.')
            return
          }
        }
        setPasswordMessage('وشەی نهێنی بە سەرکەوتوویی گۆڕدرا.')
        setNewAccountPassword('')
        setShowAccountPassword(false)
      }
    } catch {
      setPasswordError('پەیوەندی بە خزمەتگوزاری گۆڕینی وشەی نهێنی نەکرا. تکایە دووبارە هەوڵ بدە.')
    } finally {
      setPasswordSaving(false)
    }
  }
  if (loading) return <div className="loading">سیستەمی میلاكات <span className="spinner" /></div>
  if (!user && recoveryOpen && recoveryStage === 'verify') return <main className="recovery-page-shell" dir="rtl" onKeyDownCapture={handleGlobalKeyDown} onFocusCapture={handleInputFocus} onBlurCapture={handleInputBlur} onChange={handleDisplayedDigits}>
    <section className="recovery-page-panel" aria-labelledby="recovery-page-title">
      <div className="recovery-admin-heading"><ShieldCheck size={25}/><h1 id="recovery-page-title">سەرپەرشتیاری میلاكات</h1></div>
      <div className="recovery-warning">ئاگاداربە! كۆدی فریاكەوتن، تەنها بۆ یەكجار بەكاردێت و بەكارهێنەر بۆ جارێكی تر دەبێت كۆدی فریاكەوتنی نوێ وەربگرێت، دوای چونەژوورەوە بۆ ناو سیستەمی میلاكات، تكایە سەردانی بەشی رێكخستنەكان بكە و پاشان وشەی نهێنی نوێ تۆمار بكە، تاكو توشی ئەم حاڵەتە نەبیتەوە.</div>
      <form onSubmit={verifyRecovery} className="recovery-page-form">
        <label>ناوی بەکارهێنەر</label>
        <input ref={recoveryUsernameInputRef} value={toArabicDigits(recoveryUsername)} onChange={e=>setRecoveryUsername(digits(e.target.value))} autoComplete="username" required/>
        <label>ناوی خوازراو</label>
        <input value={recoveryDisplayName} readOnly/>
        <label>کۆدی فریاکەوتن</label>
        <div className="recovery-code-row">
          <input className="recovery-code-input" dir="ltr" inputMode="numeric" maxLength={6} value={toArabicDigits(recoveryToken)} onChange={e=>setRecoveryToken(digits(e.target.value).replace(/[^0-9]/g,'').slice(0,6))} placeholder="000000" required/>
          <button className="recovery-copy recovery-paste" type="button" onClick={async()=>{try{const pasted=await navigator.clipboard.readText();const clean=digits(pasted).replace(/[^0-9]/g,'').slice(0,6);if(clean)setRecoveryToken(clean);else setRecoveryError('لە کلیپبۆرددا کۆدی ژمارەیی نەدۆزرایەوە.')}catch{setRecoveryError('دەستگەیشتن بە کلیپبۆرد ڕێگەپێدراو نییە؛ کۆدەکە بە دەستی دابنێ.')}}}>دانانەوەی کۆد</button>
        </div>
        <button className="primary full" type="submit" disabled={recoveryBusy}>{recoveryBusy ? 'تکایە چاوەڕێ بکە...' : 'چوونەژوورەوە'}</button>
      </form>
      <button type="button" className="secondary recovery-return" onClick={closeRecovery}>گەڕانەوە بۆ پەڕەی چوونەژوورەوە</button>
      <div className="recovery-issued-panel" dir="rtl">
        <label htmlFor="recovery-issued-code">کۆدی فریاکەوتن</label>
        <div className="recovery-code-row">
          <input id="recovery-issued-code" className="recovery-code-input" dir="ltr" readOnly value={toArabicDigits(recoveryIssuedCode)}/>
          <button className="recovery-copy" type="button" onClick={copyRecoveryCode}>کۆدپی کردن</button>
        </div>
        <small>کۆدی فریاکەوتن لە خوارەوە پیشان دراوە، تکایە کۆپی بکە و لە خانەی کۆدی فریاکەوتنی سەرووتر دای بنێرەوە.</small>
      </div>
      {recoveryCopyMessage && <div className="recovery-copy-success" role="status" aria-live="polite"><ShieldCheck size={21}/><span>{recoveryCopyMessage}</span></div>}
      {recoveryError && <p className="error">{recoveryError}</p>}
    </section>
    <footer className="login-copyright">سەرجەم مافەکان پارێزراوە بۆ (بەرێوەبەرایەتی ئاوی دەوروبەری سلێمانی/سەرپەرشتیاری میلاكات ساڵی 2026/2026)©</footer>
  </main>
  if (!user) return <main className="login-wrap" dir="rtl" onKeyDownCapture={handleGlobalKeyDown} onFocusCapture={handleInputFocus} onBlurCapture={handleInputBlur} onChange={handleDisplayedDigits}>
    <section className="login-card">
      <header className="login-institution">
        <div className="login-emblem-wrap">
          <img className="login-emblem" src="https://gov.krd/media/2893/krg_logo_2480x2056.png" alt="لۆگۆی حکومەتی هەرێمی کوردستان" />
        </div>
        <div className="login-institution-text">
          <p>حکومەتی هەرێمی کوردستان - عێراق</p>
          <p>سەرۆکایەتی ئەنجومەنی وەزیران</p>
          <p>وەزارەتی شارەوانی و گەشتوگوزار</p>
          <p>بەڕێوەبەرایەتی گشتی ئاو و ئاوەڕۆ</p>
          <p className="directorate-name">بەڕێوەبەرایەتی ئاوی دەوروبەری سلێمانی</p>
          <h1>سیستەمی میلاكات</h1>
        </div>
      </header>
      <div className="login-divider"><span></span></div>
      <div className="login-form-area">
        {registerOpen ? <>
          <div className="login-form-heading">
            <div className="login-lock-mark"><Users size={22}/></div>
            <h2>دروستکردنی هەژمار</h2>
            <p>زانیارییەکان پڕ بکەرەوە بۆ دروستکردنی هەژماری نوێ.</p>
          </div>
          <form onSubmit={registerAccount} className="register-form">
            <label>ناوی بەکارهێنەر</label>
            <input ref={registerUsernameInputRef} id="register-username" type="text" onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();registerDisplayNameInputRef.current?.focus()}}} value={toArabicDigits(registerUsername)} onChange={e=>setRegisterUsername(digits(e.target.value))} placeholder="ناوی بەکارهێنەر" autoComplete="username" required/>
            <label>ناوی خوازراو</label>
            <input ref={registerDisplayNameInputRef} id="register-display-name" type="text" onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();registerPasswordInputRef.current?.focus()}}} value={registerDisplayName} onChange={e=>setRegisterDisplayName(e.target.value)} placeholder="ناوی خوازراو" autoComplete="name" maxLength={100} required/>
            <label>وشەی نهێنی</label>
            <div className="password-field"><input data-password-field="true" ref={registerPasswordInputRef} dir="ltr" style={{textAlign:"left"}} type={showRegisterPassword ? "text" : "password"} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();registerPasswordInputRef.current?.focus()}}} value={registerPassword} onChange={e=>setRegisterPassword(e.target.value)} placeholder="وشەی نهێنی" autoComplete="new-password" required/><button className="password-toggle" type="button" onClick={()=>{setShowRegisterPassword(v=>!v);window.requestAnimationFrame(()=>{registerPasswordInputRef.current?.focus();registerPasswordInputRef.current?.setSelectionRange(0,0)})}} aria-label={showRegisterPassword ? "شاردنەوەی وشەی نهێنی" : "نیشاندانی وشەی نهێنی"}>{showRegisterPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>
            <button className="primary full login-submit" type="submit" disabled={registerBusy}>{registerBusy ? 'تکایە چاوەڕێ بکە...' : 'دروستکردنی هەژمار'}</button>
            <button className="secondary full register-return" type="button" onClick={()=>{setRegisterOpen(false);setRegisterNotice('');setRegisterUsername('');setRegisterDisplayName('');setRegisterPassword('');}}>گەڕانەوە بۆ پەڕەی چوونەژوورەوە</button>
          </form>
        </> : <>
          <div className="login-form-heading">
            <div className="login-lock-mark"><ShieldCheck size={22}/></div>
            <h2>چوونەژوورەوە</h2>
            <p>بۆ بەردەوامبوون، زانیاری هەژمارەکەت بنووسە.</p>
          </div>
          <form onSubmit={login}>
            <label>ناوی بەکارهێنەر</label>
            <input ref={usernameInputRef} autoFocus type="text" onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();passwordInputRef.current?.focus()}}} value={toArabicDigits(username)} onChange={e=>setUsername(digits(e.target.value))} placeholder="ناوی بەکارهێنەر" autoComplete="username" required/>
            <label>وشەی نهێنی</label>
            <div className="password-field"><input data-password-field="true" ref={passwordInputRef} dir="ltr" style={{textAlign:"left"}} type={showPassword ? "text" : "password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="وشەی نهێنی" autoComplete="current-password" inputMode="text" required/><button className="password-toggle" type="button" onClick={()=>{setShowPassword(v=>!v);passwordInputRef.current?.focus()}} aria-label={showPassword ? "شاردنەوەی وشەی نهێنی" : "نیشاندانی وشەی نهێنی"} title={showPassword ? "شاردنەوە" : "نیشاندان"}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>
            <button className="primary full login-submit" type="submit">چوونەژوورەوە</button>
            {loginError && <p className="error login-error">{loginError}</p>}
            <button className="register-link" type="button" onClick={()=>{setRegisterOpen(true);setLoginError('');setRegisterNotice('')}}>دروستکردنی هەژمار</button>
            <button className="recovery-link" type="button" onClick={()=>{setRecoveryOpen(true);setRecoveryStage('request');setRecoveryError('');setRecoveryMessage('')}}>وشەی نهێنیم لەبیرکردوە</button>
          </form>
        </>}
        <div className="login-foot">{supabaseReady ? 'پاراستنی هەژمار و دەسەڵاتەکان' : 'چاوەڕێی تەواوکردنی ڕێکخستنی پەیوەندی داتابەیس'}</div>
      </div>
    </section>
    {registerNotice && <div className="register-alert-backdrop" role="presentation">
      <section className="register-alert" role="alertdialog" aria-modal="true" dir="rtl">
        <div className={registerNotice === 'success' ? 'register-alert-icon success-icon' : 'register-alert-icon'}><ShieldCheck size={28}/></div>
        <h2>سەرپەرشتیاری میلاكات</h2>
        <p className={registerNotice === 'success' ? 'register-alert-success' : 'register-alert-error'}>{registerNotice === 'success' ? 'دروستکردنی هەژمار سەرکەوتوو بوو.' : (registerErrorMessage || 'هەژمار دروستکردن سەرکەوتوو نەبوو. تکایە دووبارە هەوڵ بدە.')}</p>
        <button type="button" className="primary full" onClick={()=>{const wasSuccess=registerNotice==='success';setRegisterNotice('');if(wasSuccess){setRegisterOpen(false);setUsername(registerUsername);setPassword('');setRegisterUsername('');setRegisterDisplayName('');setRegisterPassword('');}}}>باشە</button>
      </section>
    </div>}
    {recoveryOpen && recoveryStage === 'request' && <div className="recovery-backdrop" role="presentation">
      <section className="recovery-modal" role="dialog" aria-modal="true" aria-labelledby="recovery-title" dir="rtl">
        <button type="button" className="recovery-close" onClick={closeRecovery} aria-label="داخستن"><X/></button>
        <div className="recovery-admin-heading"><ShieldCheck size={22}/><h2 id="recovery-title">سەرپەرشتیاری میلاكات</h2></div>
        {recoveryStage === 'request' ? <form onSubmit={requestRecovery}>
          <p className="recovery-instruction">ناوی خوازراو بنووسە؛ دوای پشکنینی هەژمار، پەڕەی پێدانی کۆدی فریاکەوتن دەکرێتەوە.</p>
          <label>ناوی خوازراو</label>
          <input ref={recoveryDisplayNameInputRef} value={recoveryDisplayName} onChange={e=>setRecoveryDisplayName(e.target.value)} autoComplete="name" required/>
          <button className="primary full" type="submit" disabled={recoveryBusy}>{recoveryBusy ? 'تکایە چاوەڕێ بکە...' : 'پێدانی کۆدی فریاکەوتن'}</button>
        </form> : <>
          <form onSubmit={verifyRecovery}>
            <label>ناوی بەکارهێنەر</label>
            <input ref={recoveryUsernameInputRef} value={toArabicDigits(recoveryUsername)} onChange={e=>setRecoveryUsername(digits(e.target.value))} autoComplete="username" required/>
            <label>ناوی خوازراو</label>
            <input value={recoveryDisplayName} readOnly/>
            <label>کۆدی فریاکەوتن</label>
            <div className="recovery-code-row">
              <input className="recovery-code-input" dir="ltr" inputMode="numeric" maxLength={6} value={toArabicDigits(recoveryToken)} onChange={e=>setRecoveryToken(digits(e.target.value).replace(/[^0-9]/g,'').slice(0,6))} placeholder="000000" required/>
              <button className="recovery-copy recovery-paste" type="button" onClick={async()=>{try{const pasted=await navigator.clipboard.readText();const clean=digits(pasted).replace(/[^0-9]/g,'').slice(0,6);if(clean)setRecoveryToken(clean);else setRecoveryError('لە کلیپبۆرددا کۆدی ژمارەیی نەدۆزرایەوە.')}catch{setRecoveryError('دەستگەیشتن بە کلیپبۆرد ڕێگەپێدراو نییە؛ کۆدەکە بە دەستی دابنێ.')}}}>دانانەوەی کۆد</button>
            </div>
            <button className="primary full" type="submit" disabled={recoveryBusy}>{recoveryBusy ? 'تکایە چاوەڕێ بکە...' : 'چوونەژوورەوە'}</button>
          </form>
          <button type="button" className="secondary recovery-return" onClick={closeRecovery}>گەڕانەوە بۆ پەڕەی چوونەژوورەوە</button>
          <div className="recovery-issued-panel" dir="rtl">
            <label htmlFor="recovery-issued-code">کۆدی فریاکەوتن</label>
            <div className="recovery-code-row">
              <input id="recovery-issued-code" className="recovery-code-input" dir="ltr" readOnly value={toArabicDigits(recoveryIssuedCode)}/>
              <button className="recovery-copy" type="button" onClick={()=>void navigator.clipboard?.writeText(recoveryIssuedCode)}>کۆدپی کردن</button>
            </div>
            <small>کۆدی فریاکەوتن لە خوارەوە پیشان دراوە، تکایە کۆپی بکە و لە خانەی کۆدی فریاکەوتنی سەرووتر دای بنێرەوە.</small>
          </div>
        </>}
        {recoveryError && <p className="error">{recoveryError}</p>}
      </section>
    </div>}
    <footer className="login-copyright" onCopy={event=>event.preventDefault()} onCut={event=>event.preventDefault()} onContextMenu={event=>event.preventDefault()} onDragStart={event=>event.preventDefault()} onMouseDown={event=>event.preventDefault()} onSelect={event=>event.preventDefault()}>سەرجەم مافەکان پارێزراوە بۆ (بەرێوەبەرایەتی ئاوی دەوروبەری سلێمانی/سەرپەرشتیاری میلاكات ساڵی 2026/2026)©</footer>
  </main>
  const selected = sections.find(s => s.id === page)
  const grouped = ['فەرمانبەران','گۆڕانکارییەکانی فەرمانبەران','بەڕێوەبردنی دامەزراوەکان','زانیاری و خزمەتگوزارییەکان']
  return <div className="app-shell" onKeyDownCapture={handleGlobalKeyDown} onFocusCapture={handleInputFocus} onChangeCapture={handleDisplayedDigits} onBlur={handleInputBlur}>
    <aside className={sidebarOpen?'sidebar open':'sidebar'}><div className="side-brand"><div className="brand-mark small"><ShieldCheck size={23}/></div><div><b>سیستەمی میلاكات</b><small>بەڕێوەبردنی میلاكات</small></div><button className="icon-btn mobile-close" onClick={()=>setSidebarOpen(false)}><X/></button></div><button className={'nav-item dashboard-nav '+(page==='dashboard'?'active':'')} onClick={()=>{setPage('dashboard');setSidebarOpen(false)}}><LayoutDashboard size={18}/> پوختەی گشتی</button>{grouped.map(g=><div className="nav-group" key={g}><p>{g}</p>{filtered.filter(s=>s.group===g).map(s=><button key={s.id} className={'nav-item '+(page===s.id?'active':'')} onClick={()=>{setPage(s.id);setSidebarOpen(false)}}><s.icon size={17}/><span>{s.title}</span></button>)}</div>)}<div className="side-bottom">{isSystemAdmin && <button className={'nav-item user-monitor-nav '+(page==='user-monitor'?'active':'')} onClick={()=>{setPage('user-monitor');setSidebarOpen(false)}}><Users size={18}/><span>چاودێری بەکارهێنەران</span></button>}<button className="nav-item settings-nav" onClick={()=>setPage('settings')}><Settings size={18}/> ڕێکخستنەکان</button><button className="nav-item logout" onClick={logout}><LogOut size={18}/> چوونەدەرەوە</button></div></aside>
    {sidebarOpen && <div className="scrim" onClick={()=>setSidebarOpen(false)} />}
    <main className="main-area"><header className="topbar"><button className="icon-btn menu-btn" onClick={()=>setSidebarOpen(true)}><Menu/></button><div className="breadcrumb">سیستەمی میلاكات <span>/</span> {selected?.title ?? (page==='dashboard'?'پوختەی گشتی':page==='user-monitor'?'چاودێری بەکارهێنەران':'ڕێکخستنەکان')}</div><div className="top-actions"><div className="user-identity"><div className="user-identity-main"><strong>{isSystemAdmin ? 'سەرپەرشتیاری میلاكات' : (user.user_metadata?.username || user.email?.split('@')[0] || 'بەکارهێنەر')}</strong><span className="network-status" title={isOnline ? 'پەیوەندی بە شەبەکە هەیە' : 'پەیوەندی بە شەبەکە نییە'}>{isOnline ? <Wifi size={19}/> : <WifiOff size={19}/>}</span></div><span className="user-email">{user.email || ''}</span></div><button className="icon-btn" title="ئاگادارکردنەوە"><Bell size={18}/></button></div></header>
      <div className="content">{page==='dashboard' && <DashboardDataGauge/>}<div className="welcome-row"><div><p className="eyebrow">بەخێربێیتەوە</p><h1>{selected?.title ?? (page==='dashboard'?'پوختەی گشتی':page==='user-monitor'?'چاودێری بەکارهێنەران':page==='users'?'بەکارهێنەران و مۆڵەتەکان':'ڕێکخستنەکان')}</h1><p className="muted">بەڕێوەبردنی زانیاری و داتاکانی سیستەمی میلاكات</p></div><div className="today"><CalendarDays size={18}/>{toArabicDigits(new Date().toLocaleDateString('en-CA').replace(/-/g, '/'))}</div></div>
      {page==='user-monitor' && isSystemAdmin ? <><section className="panel admin-user-monitor" dir="rtl"><div className="panel-head"><div><h2>چاودێری بەکارهێنەران</h2><p className="muted">لیستی هەژمارەکانی بەکارهێنەران و دۆخی چالاکییان.</p></div></div>{managedUsersLoading ? <p className="muted">لیستی بەکارهێنەران دەخوێندرێتەوە...</p> : managedUsersError ? <p className="error">{managedUsersError}</p> : managedUsers.length === 0 ? <p className="muted">هیچ هەژمارێکی بەکارهێنەری تر نەدۆزرایەوە.</p> : <div style={{overflowX:'auto'}}><table style={{width:'100%',minWidth:620,borderCollapse:'collapse',textAlign:'right'}}><thead><tr>{['ژمارە','ناوی بەکارهێنەر','ناوی خوازراو','دۆخی هەژمار'].map(label=><th key={label} style={{padding:'13px 12px',borderBottom:'1px solid var(--border, #344054)',whiteSpace:'nowrap'}}>{label}</th>)}</tr></thead><tbody>{managedUsers.map((item,index)=><tr key={item.user_id}><td style={{padding:'12px',borderBottom:'1px solid var(--border, #344054)'}}>{index+1}</td><td style={{padding:'12px',borderBottom:'1px solid var(--border, #344054)',fontWeight:600}}>{item.username}</td><td style={{padding:'12px',borderBottom:'1px solid var(--border, #344054)'}}>{item.display_name || '—'}</td><td style={{padding:'12px',borderBottom:'1px solid var(--border, #344054)'}}><span style={{display:'inline-block',padding:'5px 12px',borderRadius:20,fontWeight:600,color:item.status==='چالاک'?'#16a34a':'#dc2626',background:item.status==='چالاک'?'rgba(22,163,74,.12)':'rgba(220,38,38,.12)'}}>{item.status}</span></td></tr>)}</tbody></table></div>}</section></> : page==='settings' ? <><section className="panel password-settings"><div className="panel-head"><div><h2>دانانی ناوی خوازراو و گۆڕینی وشەی نهێنی</h2><p className="muted">ناوی خوازراو و وشەی نهێنی هەر یەکە بە سەربەخۆیی پەسەند دەکرێن.</p></div></div><form onSubmit={savePreferredName} className="password-change-form"><label>ناوی خوازراو</label><input type="text" value={preferredName} onChange={e=>{setPreferredName(e.target.value);setPreferredNameMessage('');setPreferredNameError('')}} placeholder="ناوی خوازراوت بنووسە" autoComplete="nickname" required/><button className="primary" type="submit" disabled={preferredNameSaving}>{preferredNameSaving ? "تکایە چاوەڕێ بکە..." : "پەسەندی ناوی خوازراو"}</button>{preferredNameMessage && <p className="success">{preferredNameMessage}</p>}{preferredNameError && <p className="error">{preferredNameError}</p>}</form><form onSubmit={changePassword} className="password-change-form"><label>وشەی نهێنی نوێ</label><div className="password-field"><input data-password-field="true" ref={newAccountPasswordInputRef} type={showAccountPassword ? "text" : "password"} value={newAccountPassword} onChange={e=>setNewAccountPassword(e.target.value)} placeholder="وشەی نهێنی نوێ" required/><button className="password-toggle" type="button" onClick={()=>{setShowAccountPassword(v=>!v);window.requestAnimationFrame(()=>newAccountPasswordInputRef.current?.focus())}} aria-label={showAccountPassword ? "شاردنەوەی وشەی نهێنی" : "نیشاندانی وشەی نهێنی"} title={showAccountPassword ? "شاردنەوە" : "نیشاندان"}>{showAccountPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div><button className="primary password-save-button" type="submit" disabled={passwordSaving}>{passwordSaving ? "تکایە چاوەڕێ بکە..." : "گۆڕینی وشەی نهێنی"}</button>{passwordMessage && <p className="success">{passwordMessage}</p>}{passwordError && <p className="error">{passwordError}</p>}</form></section><DashboardDataTools isEnabled={!!user} isSystemAdmin={isSystemAdmin} username={String(user.user_metadata?.username || user.email?.split('@')[0] || 'بەکارهێنەر')}/>{isSystemAdmin && <AccessTokenSettings/>}{isSystemAdmin && <section className="panel user-delete-settings" dir="rtl"><div className="panel-head"><div><h2>سڕینەوەی هەژماری بەکارهێنەر</h2><p className="muted">هەژماری بەکارهێنەرێک هەڵبژێرە بۆ سڕینەوەی هەمیشەیی. ئەم کردارە ناگەڕێتەوە.</p></div></div><div className="user-delete-form"><label htmlFor="managed-user-delete-select">هەڵبژاردنی بەکارهێنەر</label><select id="managed-user-delete-select" value={selectedDeleteUser} onChange={e=>{setSelectedDeleteUser(e.target.value);setUserDeleteMessage('');setUserDeleteError('')}} disabled={userDeleteBusy || managedUsers.length===0}><option value="">هەژمارێک هەڵبژێرە</option>{managedUsers.map(item=><option key={item.user_id} value={item.username}>{item.username}</option>)}</select><button type="button" className="danger-dashboard-button" onClick={()=>void deleteManagedUser()} disabled={!selectedDeleteUser || userDeleteBusy}>{userDeleteBusy ? 'هەژمارەکە دەسڕدرێتەوە...' : 'سڕینەوەی هەژمار'}</button></div>{!managedUsers.length && !userDeleteError && <p className="muted">هیچ هەژمارێکی تر بۆ سڕینەوە نییە.</p>}{userDeleteError && <p className="error">{userDeleteError}</p>}{userDeleteMessage && <p className="success">{userDeleteMessage}</p>}</section>}</>  : page==='dashboard' ? <>{isSystemAdmin && <AdminUserDataSummary/>}<div className="stats-grid"><DashboardEmployeeCount/><Stat icon={Building2} label="کۆی دامەزراوەکان" value="—" hint="—"/><Stat icon={FileBarChart} label="ڕاپۆرتەکان" value="—" hint="تۆماری ڕاپۆرت لە سیستەمدا نییە"/><Stat icon={ShieldCheck} label="پاراستنی سیستەم" value="چالاک" hint="دەسەڵاتەکان لەسەر بنەمای ڕۆڵ و مۆڵەت"/></div><section className="panel"><div className="panel-head"><div><h2>بەشەکانی سیستەم</h2><p className="muted">بەشێک هەڵبژێرە بۆ چوونە ناوی</p></div><div className="searchbox"><Search size={17}/><input value={query} onChange={e=>setQuery(digits(e.target.value))} placeholder="گەڕان لە بەشەکان..."/></div></div><div className="module-grid">{filtered.map(s=><button className="module-card" key={s.id} onClick={()=>setPage(s.id)}><span className="module-icon"><s.icon size={20}/></span><b>{s.title}</b><ChevronDown className="module-arrow" size={16}/></button>)}</div></section></>  : page === 'storage-monitor' && isSystemAdmin ? <StorageMonitorPage/> : page === 'permanent-register' ? <PermanentEmployeeRegisterPage/> : page === 'contract-register' ? <ContractEmployeeRegisterPage/> : page === 'service-duration' ? <ServiceDurationPage/> : page === 'retirement-permanent' ? <RetirementPage employmentType="permanent"/> : page === 'retirement-contract' ? <RetirementPage employmentType="contract"/> : selected ? <ModulePage key={page} moduleId={page}/> : <section className="panel module-panel"><div className="empty-icon"><FolderOpen size={30}/></div><h2>ڕێکخستنەکان</h2><p className="muted">بەشی ڕێکخستنەکان</p></section>}
      <footer onCopy={(event) => event.preventDefault()} onCut={(event) => event.preventDefault()} onContextMenu={(event) => event.preventDefault()} onDragStart={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()} onSelect={(event) => event.preventDefault()}>سەرجەم مافەکان پارێزراوە بۆ (بەرێوەبەرایەتی ئاوی دەوروبەری سلێمانی/سەرپەرشتیاری میلاكات ساڵی 2026/2026)©</footer></div></main>
  </div>
}
function Stat({icon:Icon,label,value,hint}:{icon:typeof Users,label:string,value:string,hint:string}) { return <article className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-icon"><Icon size={19}/></span></div><strong>{value}</strong><small>{hint}</small></article> }