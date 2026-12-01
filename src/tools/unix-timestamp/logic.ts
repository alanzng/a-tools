import { err, ok, type Result } from '@/kit'

export type TimestampUnit = 'seconds' | 'milliseconds'

const MAX_MS = 8.64e15
const SECONDS_BELOW = 1e11

export function parseTimestamp(input: string): Result<{ ms: number; unit: TimestampUnit }> {
  const text = input.trim().replace(/[_,]/g, '')
  if (!/^-?\d+(\.\d+)?$/.test(text)) {
    return err('Enter a number of seconds or milliseconds since 1 January 1970.')
  }
  const n = Number(text)
  const unit: TimestampUnit = Math.abs(n) < SECONDS_BELOW ? 'seconds' : 'milliseconds'
  const ms = (Math.round(unit === 'seconds' ? n * 1000 : n)) || 0
  if (!Number.isFinite(ms) || Math.abs(ms) > MAX_MS) {
    return err('That timestamp is outside the range of dates JavaScript can represent.')
  }
  return ok({ ms, unit })
}

export function describeInstant(ms: number, timeZone?: string): { iso: string; utc: string; local: string } {
  const date = new Date(ms)
  return {
    iso: date.toISOString(),
    utc: date.toUTCString(),
    local: new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'long', timeZone }).format(date),
  }
}

const DATE_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?([Zz]|[+-]\d{2}(?::?\d{2})?)?)?$/

const FORMAT_ERROR = 'Use ISO 8601, for example 2026-12-01T10:30:00Z or 2026-12-01 19:30+09:00.'

export function parseDate(input: string): Result<{ seconds: number; milliseconds: number }> {
  const m = DATE_RE.exec(input.trim())
  if (!m) return err(FORMAT_ERROR)
  const n = (i: number) => Number(m[i] ?? 0)
  const y = n(1), mo = n(2), d = n(3), h = n(4), mi = n(5), s = n(6), f = Number((m[7] ?? '').padEnd(3, '0').slice(0, 3))
  const zone = m[8]

  // Validate the components with a UTC round trip, so rollover (30 February) is rejected.
  const probe = new Date(0)
  probe.setUTCFullYear(y, mo - 1, d)
  probe.setUTCHours(h, mi, s, f)
  if (
    probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d ||
    probe.getUTCHours() !== h || probe.getUTCMinutes() !== mi || probe.getUTCSeconds() !== s ||
    probe.getUTCMilliseconds() !== f
  ) {
    return err('That date or time does not exist.')
  }

  let ms: number
  if (zone === undefined) {
    // Local time. A time skipped by a daylight saving change does not round-trip and is rejected.
    const local = new Date(0)
    local.setFullYear(y, mo - 1, d)
    local.setHours(h, mi, s, f)
    if (
      local.getFullYear() !== y || local.getMonth() !== mo - 1 || local.getDate() !== d ||
      local.getHours() !== h || local.getMinutes() !== mi || local.getSeconds() !== s
    ) {
      return err('That local time does not exist (it falls in a daylight saving gap).')
    }
    ms = local.getTime()
  } else if (zone === 'Z' || zone === 'z') {
    ms = probe.getTime()
  } else {
    const oh = Number(zone.slice(1, 3))
    const om = Number(zone.slice(3).replace(':', '') || 0)
    if (oh > 23 || om > 59) return err('The UTC offset must be between -23:59 and +23:59.')
    const sign = zone[0] === '-' ? -1 : 1
    ms = probe.getTime() - sign * (oh * 60 + om) * 60000
  }

  if (!Number.isFinite(ms) || Math.abs(ms) > MAX_MS) return err('That date is outside the supported range.')
  return ok({ seconds: Math.floor(ms / 1000), milliseconds: ms })
}
