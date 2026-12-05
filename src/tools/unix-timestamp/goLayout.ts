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
