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

/** Field cycle lengths; a star step only repeats evenly when N divides the cycle. */
const CYCLE: Partial<Record<FieldName, number>> = { minute: 60, hour: 24, month: 12 }

function evenStep(name: FieldName, n: number): boolean {
  const cycle = CYCLE[name]
  return cycle !== undefined && n > 1 && cycle % n === 0 && cycle / n >= 2
}

function itemMeaning(name: FieldName, item: CronItem): string {
  const label = (n: number) => shortName(name, n)
  if (item.kind === 'all') {
    if (item.step === 1) return 'every'
    if (evenStep(name, item.step)) return `every ${item.step}`
    const values: string[] = []
    for (let v = item.start; v <= item.end; v += item.step) values.push(label(v))
    return values.join(', ')
  }
  if (item.kind === 'value') return label(item.start)
  if (item.step === 1) return item.start === item.end ? label(item.start) : `${label(item.start)}–${label(item.end)}`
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

const starStepEven = (name: FieldName, f: CronField) => isStarStep(f) && evenStep(name, stepOf(f))

function ordinal(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`
}

/** The values of a field as prose; ranges stay compact, steps are expanded to the real values. */
function listText(name: FieldName, f: CronField): string {
  const plain = f.items.every((i) => i.kind === 'value' || (i.kind === 'range' && i.step === 1))
  if (allValues(f)) return joinAnd(f.values.map(String))
  if (plain || f.values.length > 12) return fieldMeaning(name, f)
  return joinAnd(f.values.map(String))
}

function hourPhrase(hour: CronField): string {
  const n = stepOf(hour)
  if (starStepEven('hour', hour)) return `every ${ordinal(n)} hour`
  return `${hour.values.length === 1 ? 'hour' : 'hours'} ${listText('hour', hour)}`
}

function timePart(s: CronSchedule): string {
  const { minute, hour } = s
  const minuteStar = isStarStep(minute)
  const hourStar = isStarStep(hour) && stepOf(hour) === 1
  const minuteEvery = minuteStar && (stepOf(minute) === 1 || starStepEven('minute', minute))
  if (hourStar && minuteEvery) {
    const n = stepOf(minute)
    return n === 1 ? 'Every minute' : `Every ${n} minutes`
  }
  if (hourStar && minute.values.length === 1) return `Every hour at minute ${minute.values[0]}`
  if (starStepEven('hour', hour) && minute.values.length === 1) {
    return `Every ${stepOf(hour)} hours at minute ${minute.values[0]}`
  }
  if (allValues(minute) && allValues(hour) && minute.values.length * hour.values.length <= 4) {
    const times = hour.values.flatMap((h) => minute.values.map((m) => `${pad(h)}:${pad(m)}`))
    return `At ${joinAnd(times)}`
  }
  if (minuteEvery) {
    const n = stepOf(minute)
    return `${n === 1 ? 'Every minute' : `Every ${n} minutes`}, during ${hourPhrase(hour)}`
  }
  const noun = minute.values.length === 1 ? 'minute' : 'minutes'
  const text = `at ${noun} ${listText('minute', minute)} ${hourStar ? 'past every hour' : `past ${hourPhrase(hour)}`}`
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
  return `on ${joinAnd(f.values.map((v) => fullName('dayOfWeek', v)))}`
}

function dayOfMonthPart(f: CronField): string {
  const item = f.items[0]
  if (isPlainRange(f) && item && item.start !== item.end) return `on days ${item.start} through ${item.end} of the month`
  const noun = f.values.length === 1 ? 'day' : 'days'
  return `on ${noun} ${joinAnd(f.values.map(String))} of the month`
}

function monthPart(f: CronField): string {
  const item = f.items[0]
  if (starStepEven('month', f)) return `every ${stepOf(f)} months`
  if (isPlainRange(f) && item && item.start !== item.end) return `${fullName('month', item.start)} through ${fullName('month', item.end)}`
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
