import { describe, expect, it } from 'vitest'
import { describeCron, describeFields } from './describe'
import { parseCron } from './parse'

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
  ])('%s → %s', (src, text) => expect(d(src)).toBe(text))

  it('falls back to a per-field sentence for irregular times', () => {
    const text = d('5 */2 * * *')
    expect(text).toMatch(/minute 5/)
    expect(text).toMatch(/every 2/)
  })

  it('handles dow 5-7 and many combinations without throwing', () => {
    expect(d('0 0 * * 5-7')).toBe('At 00:00, Friday through Sunday')
    expect(d('*/5 9 * * *')).toBe('Every 5 minutes, during hour 9')
    expect(d('*/5 9-17 * * 1-5')).toBe('Every 5 minutes, during hours 9–17, Monday through Friday')
    expect(d('0 0 * * 0-7')).toBe('At 00:00')
    expect(d('0 0 1 * 0-7')).toBe('At 00:00')
    expect(d('0 0 1-31 * 1')).toBe('At 00:00')
    expect(d('0 0 */2 * 0-7')).toBe('At 00:00, every 2 days of the month')
    expect(d('0 0 13 * 5')).toBe('At 00:00, on day 13 of the month or on Friday')
    expect(d('0 0 * * 7-7')).toBe('At 00:00, on Sunday')
    expect(d('0 0,6,12,18,20 * * *')).toMatch(/hour/)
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
