import { toLatinDigits } from './digits'

type EmployeeRow = Record<string, any>

const integer = (value: unknown): bigint | null => {
  const raw = toLatinDigits(String(value ?? '').normalize('NFKC').trim())
  if (!/^\d+$/.test(raw)) return null
  try { return BigInt(raw) } catch { return null }
}

const certificateGroups = [
  ['پرۆفیسۆر','بروفيسور','أستاذ','استاذ'],
  ['بۆرد','بورد','Board'],
  ['دکتۆرا','دکتۆرای','دكتوراه'],
  ['ماستەر','ماجستير'],
  ['دبلۆمی باڵا','دبلوم عالي','دبلۆمی بەرز'],
  ['بەکالۆریۆس','بكالوریوس','بكالوريوس','بەکالۆریۆس'],
  ['دبلۆم','دبلوم'],
  ['ئامادەیی پیشەسازی','اعدادية صناعية','پیشەسازی'],
  ['ئامادەیی بازرگانی','اعدادية تجارية','بازرگانی'],
  ['ئامادەیی گشتی','اعدادية عامة','گشتی'],
  ['ئامادەیی کشتوکاڵی','اعدادية زراعية','کشتوکاڵی'],
  ['ئامادەیی خوێندنی ئیسلامی','اعدادية اسلامية','خوێندنی ئیسلامی'],
  ['ناوەندی','متوسطة'],
  ['سەرەتایی','ابتدائية'],
  ['بێ بڕوانامە','بدون شهادة']
]
const normalizeCertificate = (value: unknown) => String(value ?? '').normalize('NFKC').toLocaleLowerCase().replace(/[\u064B-\u065F\u0670]/g, '').replace(/[\sـ]+/g, ' ').trim()
export const permanentCertificateRank = (value: unknown) => {
  const raw = normalizeCertificate(value)
  if (!raw) return 12
  const index = certificateGroups.findIndex(group => group.some(alias => {
    const normalized = normalizeCertificate(alias)
    return raw === normalized || raw.includes(normalized)
  }))
  return index < 0 ? 13 : index
}
const rowValue = (row: EmployeeRow, key: string) => row?.[key] ?? row?.form_data?.[key] ?? ''

export const comparePermanentEmployeeRows = (
  a: EmployeeRow,
  b: EmployeeRow,
  getDepartmentCode: (row: EmployeeRow) => unknown,
  prioritizeNotes = true
) => {
  // Employee list must be grouped by the department's registered main code.
  // A main_code stored on an employee row must not override its department code.
  const code = (row: EmployeeRow) => {
    const departmentCode = getDepartmentCode(row)
    return String(departmentCode ?? '').trim() !== '' ? departmentCode : rowValue(row, 'main_code')
  }
  const compareInteger = (left: unknown, right: unknown) => {
    const l = integer(left), r = integer(right)
    if (l === null && r !== null) return 1
    if (r === null && l !== null) return -1
    if (l !== null && r !== null && l !== r) return l < r ? -1 : 1
    return 0
  }
  const specialNoteRank = (row: EmployeeRow) => {
    const note = normalizeCertificate(rowValue(row, 'notes'))
      .replace(/[كک]/g, 'ک')
      .replace(/[يى]/g, 'ی')
      .replace(/\s*\/\s*/g, '/')
      .replace(/\s+/g, ' ')
      .trim()
    return note === 'ل. فەرمانگە' || note === 'ل. فەرمانگە/بەوەکالەت' || note === 'ل. فەرمانگە/بەوەكالەت' ? 0 : 1
  }
  const specialNoteOrder = prioritizeNotes && a.employment_type === 'permanent' && b.employment_type === 'permanent'
    ? specialNoteRank(a) - specialNoteRank(b)
    : 0
  return compareInteger(code(a), code(b))
    || specialNoteOrder
    || permanentCertificateRank(rowValue(a, 'certificate')) - permanentCertificateRank(rowValue(b, 'certificate'))
    || compareInteger(rowValue(a, 'employee_no'), rowValue(b, 'employee_no'))
    || String(a.created_at || '').localeCompare(String(b.created_at || ''))
    || String(a.id || '').localeCompare(String(b.id || ''))
}

export const getPermanentEmployeeDisplayRanks = (
  rows: EmployeeRow[],
  getDepartmentCode: (row: EmployeeRow) => unknown,
  employeeType: 'permanent' | 'contract' = 'permanent'
) => {
  const sorted = rows.slice().sort((a, b) => comparePermanentEmployeeRows(a, b, getDepartmentCode))
  const ranks = new Map<string, number>()
  let zeroCodeRank = 0
  sorted.forEach((row, index) => {
    const departmentCode = getDepartmentCode(row)
    const directCode = rowValue(row, 'main_code')
    const code = String(departmentCode ?? '').trim() !== '' ? departmentCode : directCode
    const isZeroCode = employeeType === 'permanent' && integer(code) === 0n
    ranks.set(String(row.id), isZeroCode ? ++zeroCodeRank : index + 1)
  })
  return ranks
}
