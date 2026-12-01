import { describe, expect, it, vi } from 'vitest'
import {
  CHAR_SETS,
  clampCount,
  clampLength,
  entropyBits,
  generateSecrets,
  randomIndex,
  strengthLabel,
  type CharSet,
} from './logic'

const ALL: CharSet[] = ['upper', 'lower', 'digits', 'symbols']
const base = { sets: ALL, length: 32, excludeLookAlikes: false }

function keys(opts: Parameters<typeof generateSecrets>[0], count: number): string[] {
  const r = generateSecrets(opts, count)
  if (!r.ok) throw new Error(r.error.message)
  return r.value
}

describe('generateSecrets', () => {
  it('generates count keys of the requested length', () => {
    const ks = keys(base, 5)
    expect(ks).toHaveLength(5)
    for (const k of ks) expect(k).toHaveLength(32)
    expect(new Set(ks).size).toBe(5)
  })

  it('uses only characters from the selected sets', () => {
    for (const k of keys({ ...base, sets: ['digits'] }, 10)) expect(k).toMatch(/^[0-9]+$/)
  })

  it('contains one character of every selected set, even at length 8', () => {
    for (let i = 0; i < 200; i++) {
      const [k] = keys({ ...base, length: 8 }, 1)
      expect(k).toMatch(/[A-Z]/)
      expect(k).toMatch(/[a-z]/)
      expect(k).toMatch(/[0-9]/)
      expect([...k!].some((c) => CHAR_SETS.symbols.includes(c))).toBe(true)
    }
  })

  it('never emits quotes, backslash or whitespace', () => {
    for (const k of keys({ ...base, length: 256 }, 50)) expect(k).not.toMatch(/['"`\\\s]/)
  })

  it('drops look-alikes when asked', () => {
    for (const k of keys({ sets: ['digits'], length: 64, excludeLookAlikes: true }, 50)) {
      expect(k).not.toMatch(/[01]/)
    }
    for (const k of keys({ sets: ['upper', 'lower'], length: 64, excludeLookAlikes: true }, 50)) {
      expect(k).not.toMatch(/[OlI]/)
    }
  })

  it('errors when no set is selected', () => {
    expect(generateSecrets({ ...base, sets: [] }, 1)).toMatchObject({
      ok: false,
      error: { message: 'Select at least one character type.' },
    })
  })

  it('raises a too-short length to the minimum instead of erroring', () => {
    expect(keys({ ...base, length: 3 }, 1)[0]).toHaveLength(8)
  })

  it('clamps an out-of-range or invalid length instead of trusting the caller', () => {
    const big = generateSecrets({ ...base, length: 300 }, 1)
    expect(big.ok).toBe(true)
    if (big.ok) expect(big.value[0]).toHaveLength(256)
    expect(keys({ ...base, length: NaN }, 1)[0]).toHaveLength(32)
    expect(keys({ ...base, length: 32.5 }, 1)[0]).toHaveLength(32)
  })

  it('shuffles so the guaranteed upper-case character is not always first', () => {
    let nonUpperFirst = 0
    for (let i = 0; i < 200; i++) {
      const [k] = keys({ ...base, length: 8 }, 1)
      if (!/^[A-Z]/.test(k!)) nonUpperFirst++
    }
    expect(nonUpperFirst).toBeGreaterThan(0)
  })

  it('treats duplicate sets as one', () => {
    for (const k of keys({ sets: ['digits', 'digits'], length: 16, excludeLookAlikes: false }, 10)) {
      expect(k).toMatch(/^[0-9]+$/)
    }
    expect(entropyBits({ sets: ['digits', 'digits'], length: 8, excludeLookAlikes: false })).toBe(8 * Math.log2(10))
  })

  it('works without crypto.randomUUID', () => {
    const { getRandomValues } = crypto
    vi.stubGlobal('crypto', { getRandomValues: getRandomValues.bind(crypto) })
    try {
      expect(keys(base, 3)).toHaveLength(3)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('randomIndex', () => {
  it('rejects bytes that would bias the result', () => {
    const bytes = [255, 200, 5]
    let used = 0
    expect(randomIndex(89, () => bytes[used++]!)).toBe(5)
    expect(used).toBe(3)
    expect(randomIndex(89, () => 177)).toBe(88)
  })

  it('returns 0 for out-of-range n instead of looping', () => {
    expect(randomIndex(257, () => 0)).toBe(0)
    expect(randomIndex(0, () => 0)).toBe(0)
    expect(randomIndex(1.5, () => 0)).toBe(0)
  })
})

describe('entropyBits', () => {
  it('reports entropy as length × log2(alphabet)', () => {
    expect(Math.floor(entropyBits({ sets: ['upper', 'lower', 'digits'], length: 32, excludeLookAlikes: false }))).toBe(190)
    expect(Math.floor(entropyBits(base))).toBe(207)
    expect(entropyBits({ ...base, sets: [] })).toBe(0)
  })

  it('shrinks when look-alikes are excluded', () => {
    expect(entropyBits({ ...base, excludeLookAlikes: true })).toBeLessThan(entropyBits(base))
  })
})

describe('strengthLabel', () => {
  it('labels strength at 64 / 80 / 128', () => {
    expect(strengthLabel(63.9)).toBe('weak')
    expect(strengthLabel(64)).toBe('fair')
    expect(strengthLabel(79.9)).toBe('fair')
    expect(strengthLabel(80)).toBe('strong')
    expect(strengthLabel(127.9)).toBe('strong')
    expect(strengthLabel(128)).toBe('very strong')
  })
})

describe('clamps', () => {
  it('clamps length and count', () => {
    expect(clampLength(3)).toBe(8)
    expect(clampLength(999)).toBe(256)
    expect(clampLength(NaN)).toBe(32)
    expect(clampLength(40.7)).toBe(40)
    expect(clampCount(0)).toBe(1)
    expect(clampCount(50)).toBe(20)
    expect(clampCount(NaN)).toBe(1)
  })
})
