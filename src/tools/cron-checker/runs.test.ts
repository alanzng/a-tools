import { describe, expect, it } from 'vitest'
import { err } from '@/kit'
import { parseCron } from './parse'
import { formatRun, nextRuns } from './runs'

const runs = (src: string, from: string, tz = 'UTC', count = 5) => {
  const p = parseCron(src)
  if (!p.ok) throw new Error(p.error.message)
  const r = nextRuns(p.value, new Date(from), count, tz)
  if (!r.ok) throw new Error(r.error.message)
  return r.value.map((d) => d.toISOString())
}

describe('nextRuns', () => {
  it('lists weekday runs', () =>
    expect(runs('0 3 * * 1-5', '2026-12-01T12:00:00Z')).toEqual([
      '2026-12-02T03:00:00.000Z',
      '2026-12-03T03:00:00.000Z',
      '2026-12-04T03:00:00.000Z',
      '2026-12-07T03:00:00.000Z',
      '2026-12-08T03:00:00.000Z',
    ]))

  it('is strictly after from, at whole minutes', () => {
    expect(runs('* * * * *', '2026-12-01T10:30:15Z', 'UTC', 1)).toEqual(['2026-12-01T10:31:00.000Z'])
    expect(runs('* * * * *', '2026-12-01T10:30:00Z', 'UTC', 1)).toEqual(['2026-12-01T10:31:00.000Z'])
  })

  it('ORs restricted day fields', () =>
    expect(runs('0 0 13 * 5', '2026-12-01T00:00:00Z')).toEqual([
      '2026-12-04T00:00:00.000Z',
      '2026-12-11T00:00:00.000Z',
      '2026-12-13T00:00:00.000Z',
      '2026-12-18T00:00:00.000Z',
      '2026-12-25T00:00:00.000Z',
    ]))

  it('ANDs when day of month is a star field', () =>
    expect(runs('0 0 */2 * 1', '2026-12-01T00:00:00Z', 'UTC', 2)).toEqual([
      '2026-12-07T00:00:00.000Z',
      '2026-12-21T00:00:00.000Z',
    ]))

  it('finds leap days', () =>
    expect(runs('0 0 29 2 *', '2026-12-01T00:00:00Z', 'UTC', 1)).toEqual(['2028-02-29T00:00:00.000Z']))

  it('evaluates in the given zone', () =>
    expect(runs('0 3 * * *', '2026-12-01T00:00:00Z', 'Asia/Ho_Chi_Minh', 1)).toEqual([
      '2026-12-01T20:00:00.000Z',
    ]))

  it('skips a wall time lost to spring-forward', () =>
    expect(runs('30 2 * * *', '2027-03-13T12:00:00Z', 'America/New_York', 1)).toEqual([
      '2027-03-15T06:30:00.000Z',
    ]))

  it('fires once in a fall-back overlap, at the first occurrence', () =>
    expect(runs('30 1 * * *', '2027-11-06T12:00:00Z', 'America/New_York', 2)).toEqual([
      '2027-11-07T05:30:00.000Z',
      '2027-11-08T06:30:00.000Z',
    ]))

  it('reports a schedule that never runs, quickly', () => {
    const p = parseCron('0 0 30 2 *')
    if (!p.ok) throw new Error()
    const t = performance.now()
    expect(nextRuns(p.value, new Date('2026-12-01T00:00:00Z'), 5, 'UTC')).toEqual(
      err('This schedule never runs (checked 8 years ahead).'),
    )
    expect(performance.now() - t).toBeLessThan(200)
  })
})

describe('formatRun', () => {
  it.each([
    ['2026-12-02T03:00:00Z', 'Asia/Ho_Chi_Minh', 'Wed 2026-12-02 10:00', 'UTC+07:00'],
    ['2026-12-02T03:00:00Z', 'UTC', 'Wed 2026-12-02 03:00', 'UTC+00:00'],
    ['2026-12-02T03:00:00Z', 'Asia/Kolkata', 'Wed 2026-12-02 08:30', 'UTC+05:30'],
    ['2026-12-02T03:00:00Z', 'America/New_York', 'Tue 2026-12-01 22:00', 'UTC-05:00'],
  ])('formats %s in %s', (iso, tz, text, offset) =>
    expect(formatRun(new Date(iso), tz)).toEqual({ text, offset }),
  )
})
