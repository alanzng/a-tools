import { afterEach, describe, expect, it, vi } from 'vitest'
import { ok } from '@/kit'
import { GO_FORMATS, formatGo } from './goLayout'
import { describeGo, describeInstant, goZone, parseAnyDate, parseDate, parseTimestamp } from './logic'

describe('parseTimestamp', () => {
  it('reads seconds', () => expect(parseTimestamp('1796121000')).toEqual(ok({ ms: 1796121000000, unit: 'seconds' })))
  it('reads milliseconds by magnitude', () => expect(parseTimestamp('1796121000000')).toEqual(ok({ ms: 1796121000000, unit: 'milliseconds' })))
  it.each([['0', 0, 'seconds'], ['-86400', -86400000, 'seconds'], ['1796121000.5', 1796121000500, 'seconds'],
           [' 1_796_121_000 ', 1796121000000, 'seconds'], ['1,796,121,000,000', 1796121000000, 'milliseconds'],
           ['99999999999', 99999999999000, 'seconds'], ['100000000000', 100000000000, 'milliseconds']])(
    'parses %j', (input, ms, unit) => expect(parseTimestamp(input)).toEqual(ok({ ms, unit })))
  it.each(['abc', '12ab', '1.2.3', '--5', '9'.repeat(20), '1e3', '0x10', 'Infinity', '', '   ', '-'])(
    'rejects %j', (input) => expect(parseTimestamp(input).ok).toBe(false))
})

describe('describeInstant', () => {
  it('describes an instant', () => {
    const d = describeInstant(1796121000000, 'Asia/Tokyo')
    expect(d.iso).toBe('2026-12-01T10:30:00.000Z')
    expect(d.utc).toBe('Tue, 01 Dec 2026 10:30:00 GMT')
    expect(d.local).toMatch(/1 December 2026/); expect(d.local).toMatch(/19:30:00/)
  })
})

describe('parseDate', () => {
  it('reads a date with an explicit offset', () => {
    expect(parseDate('2026-12-01T10:30:00Z')).toEqual(ok({ seconds: 1796121000, milliseconds: 1796121000000 }))
    expect(parseDate('2026-12-01 19:30:00+09:00')).toEqual(ok({ seconds: 1796121000, milliseconds: 1796121000000 }))
  })
  it('treats a date without an offset as local time, including date-only', () => {
    expect(parseDate('2026-12-01T10:30')).toEqual(ok({ seconds: new Date(2026, 11, 1, 10, 30).getTime() / 1000, milliseconds: new Date(2026, 11, 1, 10, 30).getTime() }))
    const r = parseDate('2026-12-01'); expect(r.ok && r.value.milliseconds).toBe(new Date(2026, 11, 1).getTime())
  })
  it('reads milliseconds and floors seconds', () => {
    expect(parseDate('2026-12-01T10:30:00.250Z')).toEqual(ok({ seconds: 1796121000, milliseconds: 1796121000250 }))
    expect(parseDate('1969-12-31T23:59:59.500Z')).toEqual(ok({ seconds: -1, milliseconds: -500 }))
  })
  it.each(['tomorrow', '12/01/2026', '2026-13-01', '2026-02-30', '2026-12-01T25:00', '1796121000',
          '2026-12-01T10:60', '2026-12-01T10:30:60Z', '2026-12-01T10:30+24:00', '2026-12-01T10:30+09:60',
          '2026-02-30T10:30:00Z', '2026-12-01Z', '+275760-09-13T00:00:00Z',
          '2026-12-01T10:30:00.Z', '2026-12-01T10:30:00.1234567890Z', '2026-12-01T10:30+2400'])(
    'rejects %j', (input) => expect(parseDate(input).ok).toBe(false))
  it.each([['2026-12-01T10:30:00.5Z', 1796121000500], ['2026-12-01T10:30:00.123456789Z', 1796121000123],
           ['2026-12-01T10:30:00.999999Z', 1796121000999], ['2026-12-01T19:30:00+0900', 1796121000000],
           ['2026-12-01T19:30:00+09', 1796121000000], ['2026-12-01T10:30:00z', 1796121000000]])(
    'accepts %j', (input, ms) => expect(parseDate(input)).toEqual(ok({ seconds: Math.floor(ms / 1000), milliseconds: ms })))
  it('accepts a leap day only in leap years', () => {
    expect(parseDate('2028-02-29T00:00:00Z').ok).toBe(true)
    expect(parseDate('2026-02-29T00:00:00Z').ok).toBe(false)
  })
})

describe('parseAnyDate', () => {
  const at = (ms: number, format: string) => ok({ seconds: Math.floor(ms / 1000), milliseconds: ms, format })
  const message = (r: ReturnType<typeof parseAnyDate>) => (r.ok ? '' : r.error.message)

  it.each([
    ['Tue, 01 Dec 2026 10:30:00 GMT', 'RFC1123'], ['Tue, 01 Dec 2026 19:30:00 +0900', 'RFC1123Z'],
    ['Tue Dec  1 10:30:00 UTC 2026', 'UnixDate'], ['Tue Dec 01 10:30:00 +0000 2026', 'RubyDate'],
    ['01 Dec 26 05:30 EST', 'RFC822'], ['Tuesday, 01-Dec-26 10:30:00 UTC', 'RFC850'],
    ['2026-12-01T10:30:00Z', 'RFC3339'], ['2026-12-01T10:30:00.000Z', 'RFC3339Nano'],
  ])('reads %j as %s', (input, format) => expect(parseAnyDate(input)).toEqual(at(1796121000000, format)))
  it('reads zoneless Go formats as local time', () => {
    expect(parseAnyDate('Tue Dec  1 10:30:00 2026')).toEqual(at(new Date(2026, 11, 1, 10, 30).getTime(), 'ANSIC'))
    expect(parseAnyDate('2026-12-01 10:30:00')).toEqual(at(new Date(2026, 11, 1, 10, 30).getTime(), 'DateTime'))
    expect(parseAnyDate('2026-12-01')).toEqual(at(new Date(2026, 11, 1).getTime(), 'DateOnly'))
  })
  it('falls back to the ISO parser', () => expect(parseAnyDate('2026-12-01T19:30+09:00')).toEqual(at(1796121000000, 'ISO 8601')))
  it('rejects a weekday that disagrees with the date', () =>
    expect(message(parseAnyDate('Mon, 01 Dec 2026 10:30:00 GMT'))).toMatch(/Tuesday/))
  it('rejects impossible dates in Go formats', () => expect(parseAnyDate('Mon, 30 Feb 2026 10:30:00 GMT').ok).toBe(false))
  it('passes the unknown-zone error through', () =>
    expect(message(parseAnyDate('Tue, 01 Dec 2026 10:30:00 CET'))).toMatch(/CET/))
  it('keeps the ISO parser\'s specific errors', () =>
    expect(message(parseAnyDate('2026-12-01T10:30+24:00'))).toMatch(/offset/))
  it('mentions Go formats when nothing matches', () => expect(message(parseAnyDate('tomorrow'))).toMatch(/RFC1123/))
  it('does not read output-only formats', () => expect(parseAnyDate('10:30AM').ok).toBe(false))
  it.each([['01 Jan 69 00:00 UTC', Date.UTC(1969, 0, 1)], ['01 Jan 68 00:00 UTC', Date.UTC(2068, 0, 1)]])(
    'two-digit year %j', (input, ms) => expect(parseAnyDate(input)).toEqual(at(ms, 'RFC822')))

  const ZONELESS = ['ANSIC', 'DateTime', 'DateOnly']
  const precision = (name: string) => (name === 'RFC3339Nano' ? 1 : name.startsWith('RFC822') ? 60000 : 1000)
  it.each([{ offsetMinutes: 0, name: 'UTC' }, { offsetMinutes: 540, name: '' }, { offsetMinutes: -210, name: '' }])(
    'round-trips every parseable format in %j', (zone) => {
      const T = 1796121000123
      for (const f of GO_FORMATS.filter((g) => g.parseable)) {
        const r = parseAnyDate(formatGo(T, f.layout, zone))
        expect(r.ok, f.name).toBe(true)
        if (r.ok && !ZONELESS.includes(f.name)) {
          const p = precision(f.name)
          expect(r.value.milliseconds, f.name).toBe(Math.floor(T / p) * p)
        }
      }
    })
})

describe('describeGo', () => {
  it('describes every format', () => {
    const rows = describeGo(1796121000123, 'utc')
    expect(rows.map((r) => r.name)).toEqual(GO_FORMATS.map((f) => f.name))
    expect(rows.find((r) => r.name === 'RFC3339Nano')?.value).toBe('2026-12-01T10:30:00.123Z')
  })
  it('uses the local offset in local mode', () =>
    expect(goZone(1796121000000, 'local').offsetMinutes).toBe(-new Date(1796121000000).getTimezoneOffset()))
  it('uses UTC in utc mode', () => expect(goZone(0, 'utc')).toEqual({ offsetMinutes: 0, name: 'UTC' }))
})

describe('local zone names round-trip', () => {
  afterEach(() => vi.restoreAllMocks())
  const fakeZoneName = (name: string) =>
    vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts').mockReturnValue([{ type: 'timeZoneName', value: name }])

  it('reads Hawaii and Alaska abbreviations', () => {
    expect(parseAnyDate('Tue, 01 Dec 2026 00:30:00 HST')).toEqual(ok({ seconds: 1796121000, milliseconds: 1796121000000, format: 'RFC1123' }))
    expect(parseAnyDate('Tue, 01 Dec 2026 01:30:00 AKST').ok).toBe(true)
  })
  it('falls back to a numeric zone when the date box could not read the name back', () => {
    fakeZoneName('WAT')
    expect(goZone(1796121000000, 'local').name).toBe('')
  })
  it('keeps a name the date box can read back', () => {
    fakeZoneName('PST')
    expect(goZone(1796121000000, 'local').name).toBe('PST')
  })
})

describe('describeGo at the edges of the Date range', () => {
  it('never throws in local mode', () => {
    vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-60)
    expect(() => describeGo(8.64e15, 'local')).not.toThrow()
    vi.restoreAllMocks()
  })
})
