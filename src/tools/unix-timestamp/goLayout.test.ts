import { describe, expect, it } from 'vitest'
import { ok } from '@/kit'
import { GO_FORMATS, formatGo, parseGo, type DateParts, type GoZone } from './goLayout'

const T = 1796121000123 // Tue 2026-12-01 10:30:00.123 UTC
const UTC: GoZone = { offsetMinutes: 0, name: 'UTC' }
const JST: GoZone = { offsetMinutes: 540, name: 'JST' }
const layout = (n: string) => GO_FORMATS.find((f) => f.name === n)!.layout

describe('formatGo', () => {
  const expected: Record<string, string> = {
    Layout: "12/01 10:30:00AM '26 +0000",
    ANSIC: 'Tue Dec  1 10:30:00 2026',
    UnixDate: 'Tue Dec  1 10:30:00 UTC 2026',
    RubyDate: 'Tue Dec 01 10:30:00 +0000 2026',
    RFC822: '01 Dec 26 10:30 UTC',
    RFC822Z: '01 Dec 26 10:30 +0000',
    RFC850: 'Tuesday, 01-Dec-26 10:30:00 UTC',
    RFC1123: 'Tue, 01 Dec 2026 10:30:00 UTC',
    RFC1123Z: 'Tue, 01 Dec 2026 10:30:00 +0000',
    RFC3339: '2026-12-01T10:30:00Z',
    RFC3339Nano: '2026-12-01T10:30:00.123Z',
    Kitchen: '10:30AM',
    Stamp: 'Dec  1 10:30:00',
    StampMilli: 'Dec  1 10:30:00.123',
    StampMicro: 'Dec  1 10:30:00.123000',
    StampNano: 'Dec  1 10:30:00.123000000',
    DateTime: '2026-12-01 10:30:00',
    DateOnly: '2026-12-01',
    TimeOnly: '10:30:00',
  }

  it.each(GO_FORMATS.map((f) => [f.name, f.layout] as const))('formats %s like Go', (name, l) =>
    expect(formatGo(T, l, UTC)).toBe(expected[name]))
  it('lists the formats in spec order', () => expect(GO_FORMATS.map((f) => f.name)).toEqual(Object.keys(expected)))
  it('marks dateless formats output-only', () =>
    expect(GO_FORMATS.filter((f) => !f.parseable).map((f) => f.name)).toEqual(
      ['Kitchen', 'Stamp', 'StampMilli', 'StampMicro', 'StampNano', 'TimeOnly']))

  it('applies a named zone', () => {
    expect(formatGo(T, layout('RFC3339'), JST)).toBe('2026-12-01T19:30:00+09:00')
    expect(formatGo(T, layout('RFC1123Z'), JST)).toBe('Tue, 01 Dec 2026 19:30:00 +0900')
    expect(formatGo(T, layout('UnixDate'), JST)).toBe('Tue Dec  1 19:30:00 JST 2026')
    expect(formatGo(T, layout('Kitchen'), JST)).toBe('7:30PM')
  })
  it('prints an unnamed zone as a numeric offset, like Go', () => {
    expect(formatGo(T, layout('UnixDate'), { offsetMinutes: 420, name: '' })).toBe('Tue Dec  1 17:30:00 +07 2026')
    const nfld = { offsetMinutes: -210, name: '' }
    expect(formatGo(T, layout('RFC822'), nfld)).toBe('01 Dec 26 07:00 -0330')
    expect(formatGo(T, layout('RFC3339'), nfld)).toBe('2026-12-01T07:00:00-03:30')
  })
  it('trims the optional fraction', () => {
    expect(formatGo(1796121000000, layout('RFC3339Nano'), UTC)).toBe('2026-12-01T10:30:00Z')
    expect(formatGo(1796121000500, layout('RFC3339Nano'), UTC)).toBe('2026-12-01T10:30:00.5Z')
  })
  it('prints 12 for midnight and noon on a 12-hour clock', () => {
    expect(formatGo(Date.UTC(2026, 11, 1, 0, 5), layout('Kitchen'), UTC)).toBe('12:05AM')
    expect(formatGo(Date.UTC(2026, 11, 1, 12, 5), layout('Kitchen'), UTC)).toBe('12:05PM')
  })
})

describe('parseGo', () => {
  const parts = (o: Partial<DateParts>): DateParts => ({
    year: 2026, month: 12, day: 1, hour: 10, minute: 30, second: 0, millisecond: 0, offsetMinutes: 0, weekday: 2, ...o,
  })

  it('parses RFC1123', () => expect(parseGo('Tue, 01 Dec 2026 10:30:00 GMT', layout('RFC1123'))).toEqual(ok(parts({}))))
  it('parses ANSIC with a space-padded day, no zone', () =>
    expect(parseGo('Tue Dec  1 10:30:00 2026', layout('ANSIC'))).toEqual(ok(parts({ offsetMinutes: null }))))
  it('parses RFC3339 offsets', () =>
    expect(parseGo('2026-12-01T19:30:00+09:00', layout('RFC3339'))).toEqual(ok(parts({ hour: 19, offsetMinutes: 540, weekday: null }))))
  it('parses RFC3339Nano and truncates to ms', () =>
    expect(parseGo('2026-12-01T10:30:00.123987654Z', layout('RFC3339Nano'))).toEqual(ok(parts({ millisecond: 123, weekday: null }))))
  it('maps RFC 822 zones', () =>
    expect(parseGo('01 Dec 26 05:30 EST', layout('RFC822'))).toEqual(ok(parts({ hour: 5, offsetMinutes: -300, weekday: null }))))
  it('accepts a numeric zone where MST goes', () =>
    expect(parseGo('Tue Dec  1 17:30:00 +07 2026', layout('UnixDate'))).toEqual(ok(parts({ hour: 17, offsetMinutes: 420 }))))
  it('rejects an unknown abbreviation with a clear message', () => {
    const r = parseGo('Tue, 01 Dec 2026 10:30:00 CET', layout('RFC1123'))
    expect(r && !r.ok && r.error.message).toMatch(/CET/)
  })
  it('returns null when the shape does not match', () => expect(parseGo('2026-12-01', layout('RFC1123'))).toBeNull())
  it('ignores case and surrounding whitespace', () =>
    expect(parseGo('  tue, 01 dec 2026 10:30:00 gmt ', layout('RFC1123'))).toEqual(ok(parts({}))))
  it('accepts a fraction after seconds even when the layout has none', () =>
    expect(parseGo('Tue, 01 Dec 2026 10:30:00.250 GMT', layout('RFC1123'))).toEqual(ok(parts({ millisecond: 250 }))))
  it.each([["12/01 12:00:00AM '26 +0000", 0], ["12/01 12:00:00PM '26 +0000", 12], ["12/01 01:00:00PM '26 +0000", 13]])(
    '12-hour clock %j', (input, hour) =>
      expect(parseGo(input, layout('Layout'))).toEqual(ok(parts({ hour, minute: 0, weekday: null }))))
  it('does not match hour 13 on a 12-hour clock', () =>
    expect(parseGo("12/01 13:00:00PM '26 +0000", layout('Layout'))?.ok ?? false).toBe(false))
  it('expands two-digit years like Go', () => {
    expect(parseGo('01 Jan 69 00:00 UTC', layout('RFC822'))).toEqual(ok(parts({ year: 1969, month: 1, hour: 0, minute: 0, weekday: null })))
    expect(parseGo('01 Jan 68 00:00 UTC', layout('RFC822'))).toEqual(ok(parts({ year: 2068, month: 1, hour: 0, minute: 0, weekday: null })))
  })
  it('rejects leftover input', () => expect(parseGo('2026-12-01 junk', layout('DateOnly'))).toBeNull())
})

describe('formatGo at the edges of the Date range', () => {
  it.each([[8.64e15, 60], [-8.64e15, -480]])('returns empty instead of throwing for %d shifted %d minutes', (ms, off) =>
    expect(formatGo(ms, layout('RFC1123'), { offsetMinutes: off, name: '' })).toBe(''))
})
