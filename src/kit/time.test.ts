import { describe, expect, it } from 'vitest'
import { relativeTime } from './time'

describe('relativeTime', () => {
  const now = new Date('2026-12-01T12:00:00Z')
  it('picks the largest whole unit, past and future', () => {
    expect(relativeTime(new Date('2026-12-01T09:00:00Z'), now)).toBe('3 hours ago')
    expect(relativeTime(new Date('2026-12-03T12:00:00Z'), now)).toBe('in 2 days')
    expect(relativeTime(new Date('2026-12-01T12:00:45Z'), now)).toBe('in 45 seconds')
  })
  it('says now for the same instant', () => {
    expect(relativeTime(now, now)).toBe('now')
  })
})
