import { describe, expect, it } from 'vitest'
import { describeCron, describeFields } from './describe'
import { parseCron } from './parse'
import { nextRuns } from './runs'

const d = (s: string) => {
  const r = parseCron(s)
  if (!r.ok) throw new Error(r.error.message)
  return describeCron(r.value)
}

describe('describeCron', () => {
  it.each([
    ['* * * * *', 'Every minute'],
    ['*/15 * * * *', 'Every 15 minutes'],
    ['0 * * * *', 'Every hour at minute 0'],
    ['@hourly', 'Every hour at minute 0'],
    ['@daily', 'At 00:00'],
    ['0 3 * * 1-5', 'At 03:00, Monday through Friday'],
    ['0 9,17 * * MON', 'At 09:00 and 17:00, on Monday'],
    ['0 0 * * 0,6', 'At 00:00, on Sunday and Saturday'],
    ['0 0 * * 7', 'At 00:00, on Sunday'],
    ['30 9 1 * *', 'At 09:30, on day 1 of the month'],
    ['@yearly', 'At 00:00, on day 1 of the month, in January'],
    ['0 0 1 jan-mar *', 'At 00:00, on day 1 of the month, January through March'],
    ['0 0 13 * 5', 'At 00:00, on day 13 of the month or on Friday'],
    ['*/90 * * * *', 'Every hour at minute 0'],
    ['*/45 * * * *', 'At minutes 0 and 45 past every hour'],
    ['*/7 * * * *', 'At minutes 0, 7, 14, 21, 28, 35, 42, 49 and 56 past every hour'],
    ['5/15 * * * *', 'At minutes 5, 20, 35 and 50 past every hour'],
    ['0 */5 * * *', 'At minute 0 past hours 0, 5, 10, 15 and 20'],
    ['0 */6 * * *', 'Every 6 hours at minute 0'],
    ['*/5 */2 * * *', 'Every 5 minutes, during every 2nd hour'],
    ['0 0 */40 * *', 'At 00:00, on day 1 of the month'],
    ['0 0 1 */5 *', 'At 00:00, on day 1 of the month, in January, June and November'],
    ['0 0 1 */3 *', 'At 00:00, on day 1 of the month, every 3 months'],
    ['0 0 * * */2', 'At 00:00, on Sunday, Tuesday, Thursday and Saturday'],
    ['0 0 3-3 * *', 'At 00:00, on day 3 of the month'],
    ['0 0 1 3-3 *', 'At 00:00, on day 1 of the month, in March'],
  ])('%s → %s', (src, text) => expect(d(src)).toBe(text))

  it('falls back to a per-field sentence for irregular times', () => {
    expect(d('5 */2 * * *')).toBe('Every 2 hours at minute 5')
    expect(d('5,35 9-17 * * *')).toBe('At minutes 5 and 35 past hours 9–17')
  })

  it('handles dow 5-7 and many combinations without throwing', () => {
    expect(d('0 0 * * 5-7')).toBe('At 00:00, Friday through Sunday')
    expect(d('*/5 9 * * *')).toBe('Every 5 minutes, during hour 9')
    expect(d('*/5 9-17 * * 1-5')).toBe('Every 5 minutes, during hours 9–17, Monday through Friday')
    expect(d('0 0 * * 0-7')).toBe('At 00:00')
    expect(d('0 0 1 * 0-7')).toBe('At 00:00')
    expect(d('0 0 1-31 * 1')).toBe('At 00:00')
    expect(d('0 0 */2 * 0-7')).toBe('At 00:00, on days 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29 and 31 of the month')
    expect(d('0 0 13 * 5')).toBe('At 00:00, on day 13 of the month or on Friday')
    expect(d('0 0 * * 7-7')).toBe('At 00:00, on Sunday')
    expect(d('0 0,6,12,18,20 * * *')).toMatch(/hour/)
  })
})

describe('"every N" wording', () => {
  const exprs = [
    '*/90 * * * *', '*/45 * * * *', '*/7 * * * *', '*/15 * * * *', '*/10 * * * *', '*/60 * * * *',
    '0 */5 * * *', '0 */6 * * *', '0 */7 * * *', '30 */8 * * *', '0 */24 * * *',
  ]
  it.each(exprs)('%s keeps a constant gap whenever it says "Every N"', (src) => {
    const r = parseCron(src)
    if (!r.ok) throw new Error(r.error.message)
    const text = describeCron(r.value)
    const m = /^Every (\d+) (minutes|hours)/.exec(text)
    if (!m) return
    const runs = nextRuns(r.value, new Date(Date.UTC(2026, 0, 1, 0, 0, 30)), 30, 'UTC')
    if (!runs.ok) throw new Error(runs.error.message)
    const unit = m[2] === 'minutes' ? 60_000 : 3_600_000
    const gaps = new Set(runs.value.slice(1).map((d, i) => d.getTime() - (runs.value[i]?.getTime() ?? 0)))
    expect([...gaps]).toEqual([Number(m[1]) * unit])
  })

  it('says "every N" for at least the dividing cases', () => {
    expect(d('*/10 * * * *')).toBe('Every 10 minutes')
    expect(d('*/60 * * * *')).toBe('Every hour at minute 0')
  })
})

describe('describeFields', () => {
  it('breaks down fields', () => {
    const r = parseCron('0 3 * * 1-5')
    if (!r.ok) throw new Error()
    expect(describeFields(r.value)).toEqual([
      { label: 'minute', source: '0', meaning: '0' },
      { label: 'hour', source: '3', meaning: '3' },
      { label: 'day of month', source: '*', meaning: 'every' },
      { label: 'month', source: '*', meaning: 'every' },
      { label: 'day of week', source: '1-5', meaning: 'Mon–Fri' },
    ])
  })

  it('uses expanded sources for shortcuts', () => {
    const r = parseCron('@daily')
    if (!r.ok) throw new Error()
    expect(describeFields(r.value).map((f) => f.source)).toEqual(['0', '0', '*', '*', '*'])
  })

  it.each([
    ['*/15', 'every 15'],
    ['10-20/5', 'every 5 from 10 to 20'],
    ['50/5', 'every 5 from 50'],
    ['*/45', '0, 45'],
    ['3-3', '3'],
    ['1,3', '1, 3'],
  ])('field meaning of minute %s', (src, meaning) => {
    const r = parseCron(`${src} * * * *`)
    if (!r.ok) throw new Error()
    expect(describeFields(r.value)[0]?.meaning).toBe(meaning)
  })

  it('names months and weekdays in short form', () => {
    const r = parseCron('0 0 * jan,mar 0,7')
    if (!r.ok) throw new Error()
    const f = describeFields(r.value)
    expect(f[3]?.meaning).toBe('Jan, Mar')
    expect(f[4]?.meaning).toBe('Sun, Sun')
  })
})
