import { err, ok, type Result } from '@/kit'

/**
 * A small subset of Go's reference-time layouts (time.Format / time.Parse), enough for Go's named
 * format constants. Precision is milliseconds: JavaScript dates go no finer.
 */

/** A fixed zone: offset east of UTC, and its abbreviation ('' when the zone has none). */
export type GoZone = { offsetMinutes: number; name: string }

export type GoFormat = { name: string; layout: string; parseable: boolean }

/** Go's named layout constants, in the order Go's docs list them. Dateless ones are output-only. */
export const GO_FORMATS: readonly GoFormat[] = [
  { name: 'Layout', layout: "01/02 03:04:05PM '06 -0700", parseable: true },
  { name: 'ANSIC', layout: 'Mon Jan _2 15:04:05 2006', parseable: true },
  { name: 'UnixDate', layout: 'Mon Jan _2 15:04:05 MST 2006', parseable: true },
  { name: 'RubyDate', layout: 'Mon Jan 02 15:04:05 -0700 2006', parseable: true },
  { name: 'RFC822', layout: '02 Jan 06 15:04 MST', parseable: true },
  { name: 'RFC822Z', layout: '02 Jan 06 15:04 -0700', parseable: true },
  { name: 'RFC850', layout: 'Monday, 02-Jan-06 15:04:05 MST', parseable: true },
  { name: 'RFC1123', layout: 'Mon, 02 Jan 2006 15:04:05 MST', parseable: true },
  { name: 'RFC1123Z', layout: 'Mon, 02 Jan 2006 15:04:05 -0700', parseable: true },
  { name: 'RFC3339', layout: '2006-01-02T15:04:05Z07:00', parseable: true },
  { name: 'RFC3339Nano', layout: '2006-01-02T15:04:05.999999999Z07:00', parseable: true },
  { name: 'Kitchen', layout: '3:04PM', parseable: false },
  { name: 'Stamp', layout: 'Jan _2 15:04:05', parseable: false },
  { name: 'StampMilli', layout: 'Jan _2 15:04:05.000', parseable: false },
  { name: 'StampMicro', layout: 'Jan _2 15:04:05.000000', parseable: false },
  { name: 'StampNano', layout: 'Jan _2 15:04:05.000000000', parseable: false },
  { name: 'DateTime', layout: '2006-01-02 15:04:05', parseable: true },
  { name: 'DateOnly', layout: '2006-01-02', parseable: true },
  { name: 'TimeOnly', layout: '15:04:05', parseable: false },
]

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December']
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const FIELDS = ['January', 'Jan', 'Monday', 'Mon', 'MST', 'PM', '2006', '06', '01', '02', '03', '04', '05', '15',
  '_2', '1', '2', '3', '.000000000', '.000000', '.000', '.999999999', '-0700', 'Z07:00'] as const
export type Field = (typeof FIELDS)[number]
export type LayoutToken = { lit: string } | { field: Field }

// Longest first, so "2006" wins over "2" and "Monday" over "Mon".
const BY_LENGTH = [...FIELDS].sort((a, b) => b.length - a.length)

export function tokenizeLayout(layout: string): LayoutToken[] {
  const tokens: LayoutToken[] = []
  let lit = ''
  for (let i = 0; i < layout.length; ) {
    const field = BY_LENGTH.find((f) => layout.startsWith(f, i))
    if (field) {
      if (lit) tokens.push({ lit })
      lit = ''
      tokens.push({ field })
      i += field.length
    } else {
      lit += layout[i]
      i++
    }
  }
  if (lit) tokens.push({ lit })
  return tokens
}

const pad = (n: number, width: number) => String(n).padStart(width, '0')

/** Signed offset as ±hh + sep + mm. */
function offset(minutes: number, sep: string): string {
  const abs = Math.abs(minutes)
  return `${minutes < 0 ? '-' : '+'}${pad(Math.floor(abs / 60), 2)}${sep}${pad(abs % 60, 2)}`
}

export function formatGo(ms: number, layout: string, zone: GoZone): string {
  const d = new Date(ms + zone.offsetMinutes * 60000)
  // Shifting an instant at the very edge of the Date range into a zone can leave the range.
  if (Number.isNaN(d.getTime())) return ''
  const year = d.getUTCFullYear(), month = d.getUTCMonth(), day = d.getUTCDate(), hour = d.getUTCHours()
  const milli = d.getUTCMilliseconds()
  const h12 = hour % 12 === 0 ? 12 : hour % 12
  const field = (f: Field): string => {
    switch (f) {
      case 'January': return MONTHS[month]!
      case 'Jan': return MONTHS[month]!.slice(0, 3)
      case 'Monday': return WEEKDAYS[d.getUTCDay()]!
      case 'Mon': return WEEKDAYS[d.getUTCDay()]!.slice(0, 3)
      case '2006': return pad(year, 4)
      case '06': return pad(((year % 100) + 100) % 100, 2)
      case '01': return pad(month + 1, 2)
      case '1': return String(month + 1)
      case '02': return pad(day, 2)
      case '_2': return String(day).padStart(2, ' ')
      case '2': return String(day)
      case '15': return pad(hour, 2)
      case '03': return pad(h12, 2)
      case '3': return String(h12)
      case '04': return pad(d.getUTCMinutes(), 2)
      case '05': return pad(d.getUTCSeconds(), 2)
      case 'PM': return hour < 12 ? 'AM' : 'PM'
      case '.000': return `.${pad(milli, 3)}`
      case '.000000': return `.${pad(milli, 3)}000`
      case '.000000000': return `.${pad(milli, 3)}000000`
      case '.999999999': return milli ? `.${pad(milli, 3).replace(/0+$/, '')}` : ''
      case 'MST':
        if (zone.name) return zone.name
        return zone.offsetMinutes % 60 === 0 ? offset(zone.offsetMinutes, '').slice(0, 3) : offset(zone.offsetMinutes, '')
      case '-0700': return offset(zone.offsetMinutes, '')
      case 'Z07:00': return zone.offsetMinutes === 0 ? 'Z' : offset(zone.offsetMinutes, ':')
    }
  }
  return tokenizeLayout(layout).map((t) => ('lit' in t ? t.lit : field(t.field))).join('')
}

/** Date and time fields read from text. offsetMinutes null = no zone given (local time). */
export type DateParts = {
  year: number
  month: number // 1-12
  day: number
  hour: number
  minute: number
  second: number
  millisecond: number
  offsetMinutes: number | null
  weekday: number | null // 0 = Sunday
}

/**
 * UTC, GMT, Z, the US zones RFC 822 defines, and Hawaii and Alaska (so a US browser's own local
 * names read back), in minutes east of UTC.
 */
const ZONES: Record<string, number> = {
  UTC: 0, GMT: 0, Z: 0, EST: -300, EDT: -240, CST: -360, CDT: -300, MST: -420, MDT: -360, PST: -480, PDT: -420,
  AKST: -540, AKDT: -480, HST: -600,
}

/** Whether parseGo can read this zone abbreviation back. */
export function isKnownZone(name: string): boolean {
  return Object.hasOwn(ZONES, name.toUpperCase())
}

const OFFSET_ERROR = 'The UTC offset must be between -23:59 and +23:59.'

/**
 * Reads `input` as `layout`. Returns null when the text does not have the layout's shape, or an
 * error when it does but a field is unusable. Calendar validity and the weekday are not checked.
 * Like Go, it also accepts a numeric zone where a zone name goes, and a fraction after the seconds;
 * `strict` turns both off, so the text must have exactly the layout's shape.
 */
export function parseGo(input: string, layout: string, strict = false): Result<DateParts> | null {
  const s = input.trim()
  const tokens = tokenizeLayout(layout)
  let pos = 0
  let year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0, millisecond = 0
  let hour12: number | null = null, pm: boolean | null = null
  let offsetMinutes: number | null = null, weekday: number | null = null

  const take = (re: RegExp): string | null => {
    const m = re.exec(s.slice(pos))
    if (!m) return null
    pos += m[0].length
    return m[0]
  }
  const num = (re: RegExp): number | null => {
    const t = take(re)
    return t === null ? null : Number(t)
  }
  const name = (names: string[], short: boolean): number | null => {
    const rest = s.slice(pos).toLowerCase()
    const i = names.findIndex((n) => rest.startsWith((short ? n.slice(0, 3) : n).toLowerCase()))
    if (i < 0) return null
    pos += short ? 3 : names[i]!.length
    return i
  }
  const fraction = (re: RegExp): number | null => {
    const t = take(re)
    return t === null ? null : Number(t.slice(1, 4).padEnd(3, '0'))
  }
  const signed = (sign: string, hh: string, mm: string): number | Error => {
    const h = Number(hh), m = Number(mm || 0)
    if (h > 23 || m > 59) return new Error(OFFSET_ERROR)
    return (sign === '-' ? -1 : 1) * (h * 60 + m)
  }

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!
    if ('lit' in t) {
      if (!s.startsWith(t.lit, pos)) return null
      pos += t.lit.length
      continue
    }
    let v: number | null
    switch (t.field) {
      case 'January': case 'Jan':
        if ((v = name(MONTHS, t.field === 'Jan')) === null) return null
        month = v + 1
        break
      case 'Monday': case 'Mon':
        if ((v = name(WEEKDAYS, t.field === 'Mon')) === null) return null
        weekday = v
        break
      case '2006': if ((v = num(/^\d{4}/)) === null) return null; year = v; break
      case '06':
        if ((v = num(/^\d{2}/)) === null) return null
        year = v >= 69 ? 1900 + v : 2000 + v
        break
      case '01': if ((v = num(/^\d{2}/)) === null) return null; month = v; break
      case '1': if ((v = num(/^\d{1,2}/)) === null) return null; month = v; break
      case '02': if ((v = num(/^\d{2}/)) === null) return null; day = v; break
      case '_2': if ((v = num(/^ ?\d{1,2}/)) === null) return null; day = v; break
      case '2': if ((v = num(/^\d{1,2}/)) === null) return null; day = v; break
      case '15': if ((v = num(/^\d{2}/)) === null) return null; hour = v; break
      case '03': case '3':
        if ((v = num(t.field === '03' ? /^\d{2}/ : /^\d{1,2}/)) === null || v < 1 || v > 12) return null
        hour12 = v
        break
      case '04': if ((v = num(/^\d{2}/)) === null) return null; minute = v; break
      case '05': {
        if ((v = num(/^\d{2}/)) === null) return null
        second = v
        // Like Go, accept a fraction after the seconds even when the layout has none.
        const next = tokens[i + 1]
        if (!strict && !(next && 'field' in next && next.field.startsWith('.'))) millisecond = fraction(/^\.\d{1,9}(?!\d)/) ?? 0
        break
      }
      case 'PM': {
        const ap = take(/^[AaPp][Mm]/)
        if (ap === null) return null
        pm = ap.toUpperCase() === 'PM'
        break
      }
      case '.000': if ((v = fraction(/^\.\d{3}(?!\d)/)) === null) return null; millisecond = v; break
      case '.000000': if ((v = fraction(/^\.\d{6}(?!\d)/)) === null) return null; millisecond = v; break
      case '.000000000': if ((v = fraction(/^\.\d{9}(?!\d)/)) === null) return null; millisecond = v; break
      case '.999999999': millisecond = fraction(/^\.\d{1,9}(?!\d)/) ?? 0; break
      case 'MST': {
        const letters = take(/^[A-Za-z]{1,5}/)
        if (letters !== null) {
          const zone = isKnownZone(letters) ? ZONES[letters.toUpperCase()] : undefined
          if (zone === undefined) {
            return err(`Unknown time zone "${letters}". Use a numeric offset, or one of ${Object.keys(ZONES).join(', ')}.`)
          }
          offsetMinutes = zone
          break
        }
        const m = /^([+-])(\d{2})(\d{2})?(?!\d)/.exec(s.slice(pos))
        if (!m || strict) return null
        pos += m[0].length
        const o = signed(m[1]!, m[2]!, m[3] ?? '')
        if (o instanceof Error) return err(o.message)
        offsetMinutes = o
        break
      }
      case '-0700': case 'Z07:00': {
        if (t.field === 'Z07:00' && take(/^[Zz]/) !== null) { offsetMinutes = 0; break }
        const m = (t.field === '-0700' ? /^([+-])(\d{2})(\d{2})/ : /^([+-])(\d{2}):(\d{2})/).exec(s.slice(pos))
        if (!m) return null
        pos += m[0].length
        const o = signed(m[1]!, m[2]!, m[3]!)
        if (o instanceof Error) return err(o.message)
        offsetMinutes = o
        break
      }
    }
  }
  if (pos !== s.length) return null
  if (hour12 !== null) hour = (hour12 % 12) + (pm ? 12 : 0)
  return ok({ year, month, day, hour, minute, second, millisecond, offsetMinutes, weekday })
}
