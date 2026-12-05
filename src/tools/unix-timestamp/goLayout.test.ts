import { describe, expect, it } from 'vitest'
import { GO_FORMATS, formatGo, type GoZone } from './goLayout'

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
