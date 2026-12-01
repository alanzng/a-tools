import { err, ok, type Result } from '@/kit'
import type { CronSchedule } from './parse'

export const HORIZON_YEARS = 8

const MINUTE = 60_000
const DAY = 86_400_000
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

interface Wall {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  weekday: string
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'short',
    })
    formatters.set(timeZone, f)
  }
  return f
}

function wallParts(instant: number, timeZone: string): Wall {
  const out: Record<string, string> = {}
  for (const p of formatterFor(timeZone).formatToParts(new Date(instant))) out[p.type] = p.value
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    // Some engines print midnight as "24" even with h23.
    hour: Number(out.hour) % 24,
    minute: Number(out.minute),
    weekday: out.weekday ?? '',
  }
}

function offsetMs(instant: number, timeZone: string): number {
  const w = wallParts(instant, timeZone)
  const floored = Math.floor(instant / MINUTE) * MINUTE
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute) - floored
}

/** The first instant whose wall time in `timeZone` is the given one, or null (DST gap). */
function toInstant(y: number, mo: number, d: number, h: number, mi: number, timeZone: string): number | null {
  const w = Date.UTC(y, mo - 1, d, h, mi)
  let best: number | null = null
  for (const c of [w - offsetMs(w - DAY, timeZone), w - offsetMs(w + DAY, timeZone)]) {
    const p = wallParts(c, timeZone)
    if (p.year === y && p.month === mo && p.day === d && p.hour === h && p.minute === mi) {
      if (best === null || c < best) best = c
    }
  }
  return best
}

export function nextRuns(schedule: CronSchedule, from: Date, count: number, timeZone: string): Result<Date[]> {
  try {
    const fromMs = from.getTime()
    const found: Date[] = []
    const start = wallParts(fromMs, timeZone)
    const { minute, hour, dayOfMonth, month, dayOfWeek } = schedule
    const orDays = !dayOfMonth.source.startsWith('*') && !dayOfWeek.source.startsWith('*')
    const days = HORIZON_YEARS * 366
    const day0 = Date.UTC(start.year, start.month - 1, start.day)

    for (let i = 0; i < days && found.length < count; i++) {
      const date = new Date(day0 + i * DAY)
      const y = date.getUTCFullYear()
      const mo = date.getUTCMonth() + 1
      const d = date.getUTCDate()
      if (!month.values.includes(mo)) continue
      const domOk = dayOfMonth.values.includes(d)
      const dowOk = dayOfWeek.values.includes(date.getUTCDay())
      if (!(orDays ? domOk || dowOk : domOk && dowOk)) continue
      for (const h of hour.values) {
        for (const mi of minute.values) {
          const t = toInstant(y, mo, d, h, mi, timeZone)
          if (t !== null && t > fromMs) {
            found.push(new Date(t))
            if (found.length >= count) return ok(found)
          }
        }
      }
    }
    if (found.length === 0) return err(`This schedule never runs (checked ${HORIZON_YEARS} years ahead).`)
    return ok(found)
  } catch {
    return err(`Unknown time zone: ${timeZone}`)
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

export function formatRun(at: Date, timeZone: string): { text: string; offset: string } {
  const t = at.getTime()
  const w = wallParts(t, timeZone)
  const off = Math.round(offsetMs(t, timeZone) / MINUTE)
  const abs = Math.abs(off)
  return {
    text: `${w.weekday || WEEKDAYS[0]} ${w.year}-${pad(w.month)}-${pad(w.day)} ${pad(w.hour)}:${pad(w.minute)}`,
    offset: `UTC${off < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`,
  }
}
