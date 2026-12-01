import { describe, expect, it, vi } from 'vitest'
import { clampCount, generateUuids } from './logic'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('generateUuids', () => {
  it('generates the requested number of distinct v4 UUIDs', () => {
    const ids = generateUuids('v4', 50)
    expect(ids).toHaveLength(50)
    expect(new Set(ids).size).toBe(50)
    for (const id of ids) expect(id).toMatch(V4)
  })

  it('generates v4 UUIDs without crypto.randomUUID, which only secure origins have', () => {
    const { getRandomValues } = crypto
    vi.stubGlobal('crypto', { getRandomValues: getRandomValues.bind(crypto) })
    try {
      for (const id of generateUuids('v4', 20)) expect(id).toMatch(V4)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('generates v7 UUIDs that start with the timestamp', () => {
    const ids = generateUuids('v7', 3, 0x018f_1234_5678)
    for (const id of ids) {
      expect(id).toMatch(V7)
      expect(id.slice(0, 13)).toBe('018f1234-5678')
    }
    expect(new Set(ids).size).toBe(3)
  })

  it('produces v7 UUIDs that sort by creation time', () => {
    const [a] = generateUuids('v7', 1, 1000)
    const [b] = generateUuids('v7', 1, 2000)
    expect(a! < b!).toBe(true)
  })
})

describe('clampCount', () => {
  it.each([
    [0, 1],
    [-5, 1],
    [1, 1],
    [2.9, 2],
    [100, 100],
    [101, 100],
    [NaN, 1],
    [Infinity, 100],
  ])('clamps a count of %s to %s', (input, expected) => {
    expect(clampCount(input)).toBe(expected)
  })
})
