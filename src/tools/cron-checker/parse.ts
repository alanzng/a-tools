import { err, ok, type Result } from '@/kit'

export type FieldName =
  'minute' | 'hour' | 'dayOfMonth' | 'month' | 'dayOfWeek'

export interface CronItem {
  start: number
  end: number
  step: number
  kind: 'all' | 'value' | 'range'
}

export interface CronField {
  source: string
  star: boolean
  items: CronItem[]
  /** Sorted, unique. dayOfWeek uses 0-6 (7 is folded into 0). */
  values: number[]
}

export interface CronSchedule {
  minute: CronField
  hour: CronField
  dayOfMonth: CronField
  month: CronField
  dayOfWeek: CronField
}

export const FIELD_LABELS: Record<FieldName, string> = {
  minute: 'minute',
  hour: 'hour',
  dayOfMonth: 'day of month',
  month: 'month',
  dayOfWeek: 'day of week',
}

const FIELD_ORDER: FieldName[] = [
  'minute',
  'hour',
  'dayOfMonth',
  'month',
  'dayOfWeek',
]

const BOUNDS: Record<FieldName, [number, number]> = {
  minute: [0, 59],
  hour: [0, 23],
  dayOfMonth: [1, 31],
  month: [1, 12],
  dayOfWeek: [0, 7],
}

const MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
]
const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

const SHORTCUTS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
}

const QUARTZ = /[?LW#]/

function stripQuotes(
  text: string,
  offset: number,
): { text: string; offset: number } {
  const first = text[0]
  if (
    text.length >= 2 &&
    (first === "'" || first === '"') &&
    text.endsWith(first)
  ) {
    return { text: text.slice(1, -1), offset: offset + 1 }
  }
  return { text, offset }
}

function parseField(
  name: FieldName,
  source: string,
  column: number,
): Result<CronField> {
  const label = FIELD_LABELS[name]
  const [min, max] = BOUNDS[name]
  const fail = (message: string) =>
    err(`${label}: ${message}`, { line: 1, column })

  const atom = (text: string): number | string => {
    if (/^\d+$/.test(text)) {
      const n = Number(text)
      return n < min || n > max ? `${n} is out of range ${min}–${max}` : n
    }
    const upper = text.toUpperCase()
    const index =
      name === 'month'
        ? MONTHS.indexOf(upper)
        : name === 'dayOfWeek'
          ? WEEKDAYS.indexOf(upper)
          : -1
    if (index >= 0) return name === 'month' ? index + 1 : index
    if (/^[A-Z]{2,}$/.test(upper)) return `"${text}" is not a valid value`
    const q = QUARTZ.exec(upper)
    if (q) return `"${q[0]}" is not supported (Quartz syntax)`
    return `"${text}" is not a valid value`
  }

  const items: CronItem[] = []
  const set = new Set<number>()

  for (const part of source.split(',')) {
    if (part === '') return fail('empty item in list')
    const slash = part.indexOf('/')
    const rangeText = slash >= 0 ? part.slice(0, slash) : part
    let step = 1
    if (slash >= 0) {
      const stepText = part.slice(slash + 1)
      if (!/^\d+$/.test(stepText))
        return fail(`"${stepText}" is not a valid step`)
      step = Number(stepText)
      if (step < 1) return fail('step must be at least 1')
    }

    let item: CronItem
    if (rangeText === '*') {
      item = {
        kind: 'all',
        start: min,
        end: name === 'dayOfWeek' ? 6 : max,
        step,
      }
    } else {
      const dash = rangeText.indexOf('-')
      if (dash >= 0) {
        if (dash === 0 || dash === rangeText.length - 1) return fail(`"${rangeText}" is not a valid value`)
        const a = atom(rangeText.slice(0, dash))
        if (typeof a === 'string') return fail(a)
        const b = atom(rangeText.slice(dash + 1))
        if (typeof b === 'string') return fail(b)
        if (a > b) return fail(`range ${rangeText} goes backwards`)
        item = { kind: 'range', start: a, end: b, step }
      } else {
        const a = atom(rangeText)
        if (typeof a === 'string') return fail(a)
        item =
          slash >= 0
            ? { kind: 'range', start: a, end: max, step }
            : { kind: 'value', start: a, end: a, step: 1 }
      }
    }
    items.push(item)
    for (let v = item.start; v <= item.end; v += item.step)
      set.add(name === 'dayOfWeek' && v === 7 ? 0 : v)
  }

  return ok({
    source,
    star: source.startsWith('*'),
    items,
    values: [...set].sort((x, y) => x - y),
  })
}

export function parseCron(input: string): Result<CronSchedule> {
  const lead = input.length - input.trimStart().length
  let text = input.trim()
  let offset = lead + 1; // 1-based column of text[0]
  ({ text, offset } = stripQuotes(text, offset))
  if (text === '') return err('Enter a cron expression.')

  if (text.startsWith('@')) {
    const word = text.toLowerCase()
    if (word === '@reboot')
      return err(
        '@reboot runs once at startup, so it has no schedule to show.',
      )
    const long = SHORTCUTS[word]
    if (!long) {
      return err(
        `Unknown shortcut "${text}". Use @yearly, @annually, @monthly, @weekly, @daily, @midnight or @hourly.`,
      )
    }
    text = long
    offset = 1
  }

  const tokens = [...text.matchAll(/\S+/g)].map((m) => ({
    source: m[0],
    column: offset + m.index,
  }))
  if (tokens.length !== 5) {
    const base = `Expected 5 fields (minute hour day-of-month month day-of-week), found ${tokens.length}.`
    return err(
      tokens.length > 5
        ? `${base} If this is a crontab line, remove the command; seconds and year fields (Quartz) are not supported.`
        : base,
    )
  }

  const fields = {} as CronSchedule
  for (const [i, name] of FIELD_ORDER.entries()) {
    const token = tokens[i]
    if (!token) return err('Enter a cron expression.')
    const r = parseField(name, token.source, token.column)
    if (!r.ok) return r
    fields[name] = r.value
  }
  return ok(fields)
}
