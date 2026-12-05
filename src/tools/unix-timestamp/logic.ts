import { err, ok, type Result } from '@/kit'
import { GO_FORMATS, WEEKDAYS, formatGo, isKnownZone, parseGo, type DateParts, type GoZone } from './goLayout'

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
  const zone = m[8]
  let offsetMinutes: number | null = null
  if (zone === 'Z' || zone === 'z') {
    offsetMinutes = 0
  } else if (zone !== undefined) {
    const oh = Number(zone.slice(1, 3))
    const om = Number(zone.slice(3).replace(':', '') || 0)
    if (oh > 23 || om > 59) return err('The UTC offset must be between -23:59 and +23:59.')
    offsetMinutes = (zone[0] === '-' ? -1 : 1) * (oh * 60 + om)
  }
  const ms = instantFromParts({
    year: n(1), month: n(2), day: n(3), hour: n(4), minute: n(5), second: n(6),
    millisecond: Number((m[7] ?? '').padEnd(3, '0').slice(0, 3)), offsetMinutes, weekday: null,
  })
  return ms.ok ? ok({ seconds: Math.floor(ms.value / 1000), milliseconds: ms.value }) : ms
}

/** Turns date fields into epoch ms, rejecting dates that do not exist (30 February, DST gaps). */
function instantFromParts(p: DateParts): Result<number> {
  const { year: y, month: mo, day: d, hour: h, minute: mi, second: s, millisecond: f } = p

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
  if (p.offsetMinutes === null) {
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
  } else {
    ms = probe.getTime() - p.offsetMinutes * 60000
  }

  if (!Number.isFinite(ms) || Math.abs(ms) > MAX_MS) return err('That date is outside the supported range.')
  return ok(ms)
}

const ANY_FORMAT_ERROR =
  'Use ISO 8601 or a Go time format, for example 2026-12-01T10:30:00Z or Tue, 01 Dec 2026 10:30:00 UTC (RFC1123).'

/** Reads a date in any parseable Go format or ISO 8601, and names the format it matched. */
export function parseAnyDate(input: string): Result<{ seconds: number; milliseconds: number; format: string }> {
  // A strict pass first, so the reported name is the format the text has exactly; then Go's leniency.
  const attempts = [true, false].flatMap((strict) => GO_FORMATS.filter((f) => f.parseable).map((f) => ({ f, strict })))
  for (const { f, strict } of attempts) {
    const parsed = parseGo(input, f.layout, strict)
    if (parsed === null) continue
    if (!parsed.ok) return parsed
    const ms = instantFromParts(parsed.value)
    if (!ms.ok) return ms
    const { year, month, day, weekday } = parsed.value
    const actual = new Date(Date.UTC(2000, month - 1, day)).setUTCFullYear(year)
    const actualDay = new Date(actual).getUTCDay()
    if (weekday !== null && weekday !== actualDay) {
      return err(`That date falls on a ${WEEKDAYS[actualDay]}, not a ${WEEKDAYS[weekday]}.`)
    }
    return ok({ seconds: Math.floor(ms.value / 1000), milliseconds: ms.value, format: f.name })
  }
  const iso = parseDate(input)
  if (iso.ok) return ok({ ...iso.value, format: 'ISO 8601' })
  return iso.error.message === FORMAT_ERROR ? err(ANY_FORMAT_ERROR) : iso
}

export type ZoneMode = 'utc' | 'local'

/** The zone Go formats are shown in: UTC, or this browser's zone at that instant. */
export function goZone(ms: number, mode: ZoneMode): GoZone {
  if (mode === 'utc') return { offsetMinutes: 0, name: 'UTC' }
  const date = new Date(ms)
  const short = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' })
    .formatToParts(date).find((p) => p.type === 'timeZoneName')?.value ?? ''
  // Use the name only if the date box can read it back; otherwise Go's numeric form (+07).
  return { offsetMinutes: -date.getTimezoneOffset(), name: isKnownZone(short) ? short : '' }
}

export function describeGo(ms: number, mode: ZoneMode): Array<{ name: string; value: string }> {
  const zone = goZone(ms, mode)
  return GO_FORMATS.map((f) => ({ name: f.name, value: formatGo(ms, f.layout, zone) }))
}
