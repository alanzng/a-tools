import { FIELD_LABELS, type CronField, type CronItem, type CronSchedule, type FieldName } from './parse'

const ORDER: FieldName[] = ['minute', 'hour', 'dayOfMonth', 'month', 'dayOfWeek']
const MAX: Record<FieldName, number> = { minute: 59, hour: 23, dayOfMonth: 31, month: 12, dayOfWeek: 7 }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Full name for a month (1-12) or weekday (0-7, 7 = Sunday). */
function fullName(name: FieldName, n: number): string {
  if (name === 'month') return MONTHS[n - 1] ?? String(n)
  if (name === 'dayOfWeek') return WEEKDAYS[n % 7] ?? String(n)
  return String(n)
}

function shortName(name: FieldName, n: number): string {
  return name === 'month' || name === 'dayOfWeek' ? fullName(name, n).slice(0, 3) : String(n)
}

function itemMeaning(name: FieldName, item: CronItem): string {
  const label = (n: number) => shortName(name, n)
  if (item.kind === 'all') return item.step > 1 ? `every ${item.step}` : 'every'
  if (item.kind === 'value') return label(item.start)
  if (item.step === 1) return `${label(item.start)}–${label(item.end)}`
  if (item.end >= MAX[name]) return `every ${item.step} from ${label(item.start)}`
  return `every ${item.step} from ${label(item.start)} to ${label(item.end)}`
}

function fieldMeaning(name: FieldName, field: CronField): string {
  return field.items.map((item) => itemMeaning(name, item)).join(', ')
}

export function describeFields(schedule: CronSchedule): Array<{ label: string; source: string; meaning: string }> {
  return ORDER.map((name) => ({
    label: FIELD_LABELS[name],
    source: schedule[name].source,
    meaning: fieldMeaning(name, schedule[name]),
  }))
}

function joinAnd(parts: string[]): string {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

const pad = (n: number) => String(n).padStart(2, '0')
const allValues = (f: CronField) => f.items.every((i) => i.kind === 'value')
const isStarStep = (f: CronField) => f.items.length === 1 && f.items[0]?.kind === 'all'
const stepOf = (f: CronField) => f.items[0]?.step ?? 1

function timePart(s: CronSchedule): string {
  const { minute, hour } = s
  const minuteStar = isStarStep(minute)
  const hourStar = isStarStep(hour) && stepOf(hour) === 1
  if (hourStar && minuteStar) {
    const n = stepOf(minute)
    return n === 1 ? 'Every minute' : `Every ${n} minutes`
  }
  if (hourStar && minute.items.length === 1 && allValues(minute)) {
    return `Every hour at minute ${minute.values[0]}`
  }
  if (allValues(minute) && allValues(hour) && minute.values.length * hour.values.length <= 4) {
    const times = hour.values.flatMap((h) => minute.values.map((m) => `${pad(h)}:${pad(m)}`))
    return `At ${joinAnd(times)}`
  }
  if (minuteStar) {
    const n = stepOf(minute)
    const noun = hour.values.length === 1 && allValues(hour) ? 'hour' : 'hours'
    return `${n === 1 ? 'Every minute' : `Every ${n} minutes`}, during ${noun} ${fieldMeaning('hour', hour)}`
  }
  const parts = [`at minute ${fieldMeaning('minute', minute)}`]
  if (!hourStar) parts.push(`past hour ${fieldMeaning('hour', hour)}`)
  const text = parts.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function isPlainRange(f: CronField): boolean {
  const item = f.items[0]
  return f.items.length === 1 && item?.kind === 'range' && item.step === 1
}

function dayOfWeekPart(f: CronField): string {
  const item = f.items[0]
  if (isPlainRange(f) && item && item.start % 7 !== item.end % 7) {
    return `${fullName('dayOfWeek', item.start)} through ${fullName('dayOfWeek', item.end)}`
  }
  if (isStarStep(f)) return `every ${stepOf(f)} days of the week`
  return `on ${joinAnd(f.values.map((v) => fullName('dayOfWeek', v)))}`
}

function dayOfMonthPart(f: CronField): string {
  const item = f.items[0]
  if (isStarStep(f)) return `every ${stepOf(f)} days of the month`
  if (isPlainRange(f) && item) return `on days ${item.start} through ${item.end} of the month`
  const noun = f.values.length === 1 ? 'day' : 'days'
  return `on ${noun} ${joinAnd(f.values.map(String))} of the month`
}

function monthPart(f: CronField): string {
  const item = f.items[0]
  if (isStarStep(f)) return `every ${stepOf(f)} months`
  if (isPlainRange(f) && item) return `${fullName('month', item.start)} through ${fullName('month', item.end)}`
  return `in ${joinAnd(f.values.map((v) => fullName('month', v)))}`
}

const restricted = (f: CronField) => !f.star || (isStarStep(f) && stepOf(f) > 1)
const restrictedDow = (f: CronField) => restricted(f) && f.values.length < 7

export function describeCron(schedule: CronSchedule): string {
  const { dayOfMonth, dayOfWeek, month } = schedule
  const parts = [timePart(schedule)]
  const days: string[] = []
  if (restricted(dayOfMonth)) days.push(dayOfMonthPart(dayOfMonth))
  if (restrictedDow(dayOfWeek)) days.push(dayOfWeekPart(dayOfWeek))
  const orRule = !dayOfMonth.star && !dayOfWeek.star
  const everyDay = dayOfMonth.values.length === 31 || dayOfWeek.values.length === 7
  if (orRule && everyDay) days.length = 0
  if (days.length > 0) parts.push(days.join(!dayOfMonth.star && !dayOfWeek.star && restrictedDow(dayOfWeek) ? ' or ' : ' and '))
  if (restricted(month)) parts.push(monthPart(month))
  return parts.join(', ')
}
