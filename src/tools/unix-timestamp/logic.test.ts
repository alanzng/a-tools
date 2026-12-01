import { describe, expect, it } from 'vitest'
import { ok } from '@/kit'
import { describeInstant, parseDate, parseTimestamp } from './logic'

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
