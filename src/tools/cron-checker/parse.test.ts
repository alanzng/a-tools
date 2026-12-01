import { describe, expect, it } from 'vitest'
import { err } from '@/kit'
import { parseCron, type FieldName } from './parse'

const values = (s: string) => {
  const r = parseCron(s)
  if (!r.ok) throw new Error(r.error.message)
  return r.value
}

describe('parseCron', () => {
  it('parses a plain expression', () => {
    const s = values('0 3 * * 1-5')
    expect(s.minute.values).toEqual([0])
    expect(s.hour.values).toEqual([3])
    expect(s.dayOfMonth.values).toHaveLength(31)
    expect(s.dayOfMonth.star).toBe(true)
    expect(s.dayOfWeek.values).toEqual([1, 2, 3, 4, 5])
    expect(s.dayOfWeek.star).toBe(false)
  })

  it.each([
    ['*/15 * * * *', 'minute', [0, 15, 30, 45]],
    ['10-20/5 * * * *', 'minute', [10, 15, 20]],
    ['50/5 * * * *', 'minute', [50, 55]],
    ['*/90 * * * *', 'minute', [0]],
    ['0 9,17 * * *', 'hour', [9, 17]],
    ['0 0 * jan,Mar-may *', 'month', [1, 3, 4, 5]],
    ['0 0 * * mon-fri', 'dayOfWeek', [1, 2, 3, 4, 5]],
    ['0 0 * * 5-7', 'dayOfWeek', [0, 5, 6]],
    ['0 0 * * 0-7', 'dayOfWeek', [0, 1, 2, 3, 4, 5, 6]],
    ['0 0 * * SUN,7', 'dayOfWeek', [0]],
  ])('%s → %s %j', (src, field, expected) =>
    expect(values(src)[field as FieldName].values).toEqual(expected),
  )

  it('stores items in the documented shapes', () => {
    const s = values('*/15 5 1-10/3 * 4')
    expect(s.minute.items).toEqual([
      { kind: 'all', start: 0, end: 59, step: 15 },
    ])
    expect(s.hour.items).toEqual([
      { kind: 'value', start: 5, end: 5, step: 1 },
    ])
    expect(s.dayOfMonth.items).toEqual([
      { kind: 'range', start: 1, end: 10, step: 3 },
    ])
    expect(values('50/5 * * * *').minute.items).toEqual([
      { kind: 'range', start: 50, end: 59, step: 5 },
    ])
  })

  it('treats */2 day-of-month as a star field', () =>
    expect(values('0 0 */2 * 1').dayOfMonth.star).toBe(true))

  it.each([
    ['@yearly', '0 0 1 1 *'],
    ['@annually', '0 0 1 1 *'],
    ['@monthly', '0 0 1 * *'],
    ['@weekly', '0 0 * * 0'],
    ['@daily', '0 0 * * *'],
    ['@midnight', '0 0 * * *'],
    ['@hourly', '0 * * * *'],
    ['@DAILY', '0 0 * * *'],
  ])('expands %s', (short, long) =>
    expect(values(short)).toEqual(values(long)),
  )

  it('ignores surrounding whitespace and one pair of quotes', () => {
    expect(values("  '0 3 * * *'\n")).toEqual(values('0 3 * * *'))
    expect(values('"*/5\t* * * *"')).toEqual(values('*/5 * * * *'))
  })

  it.each([
    ['0 25 * * *', 'hour: 25 is out of range 0–23', 3],
    ['60 * * * *', 'minute: 60 is out of range 0–59', 1],
    ['0 0 0 * *', 'day of month: 0 is out of range 1–31', 5],
    ['0 0 * 13 *', 'month: 13 is out of range 1–12', 7],
    ['0 0 * * 8', 'day of week: 8 is out of range 0–7', 9],
    ['5-1 * * * *', 'minute: range 5-1 goes backwards', 1],
    ['*/0 * * * *', 'minute: step must be at least 1', 1],
    ['0 0 * * FOO', 'day of week: "FOO" is not a valid value', 9],
    ['1,,2 * * * *', 'minute: empty item in list', 1],
    ['0 0 * * WEDNESDAY', 'day of week: "WEDNESDAY" is not a valid value', 9],
    ['0 0 1 JULY *', 'month: "JULY" is not a valid value', 7],
    ['0 -5 * * *', 'hour: "-5" is not a valid value', 3],
    ['0 5- * * *', 'hour: "5-" is not a valid value', 3],
    ['0 0 ? * *', 'day of month: "?" is not supported (Quartz syntax)', 5],
    ['0 0 L * *', 'day of month: "L" is not supported (Quartz syntax)', 5],
    ['0 0 * * 1#2', 'day of week: "#" is not supported (Quartz syntax)', 9],
  ])('rejects %j', (src, message, column) =>
    expect(parseCron(src)).toEqual(err(message, { line: 1, column })),
  )

  it('explains the field count, with hints for crontab lines and Quartz', () => {
    const four = parseCron('0 3 * *')
    expect(!four.ok && four.error.message).toBe(
      'Expected 5 fields (minute hour day-of-month month day-of-week), found 4.',
    )
    for (const src of [
      '0 3 * * * /usr/bin/backup.sh',
      '0 0 3 * * ?',
      '0 0 3 * * ? 2027',
    ]) {
      const r = parseCron(src)
      expect(!r.ok && r.error.message).toMatch(
        /found [67]\. If this is a crontab line, remove the command; seconds and year fields \(Quartz\) are not supported\.$/,
      )
    }
  })

  it('rejects @reboot and unknown shortcuts', () => {
    expect(parseCron('@reboot')).toEqual(
      err('@reboot runs once at startup, so it has no schedule to show.'),
    )
    expect(parseCron('@often')).toEqual(
      err(
        'Unknown shortcut "@often". Use @yearly, @annually, @monthly, @weekly, @daily, @midnight or @hourly.',
      ),
    )
  })

  it('rejects empty input without throwing', () =>
    expect(parseCron('   ').ok).toBe(false))
})
