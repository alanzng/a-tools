import { err, ok, type Result } from '@/kit'

export type CharSet = 'upper' | 'lower' | 'digits' | 'symbols'

export const CHAR_SETS: Record<CharSet, string> = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.<>?/~',
}

export interface SecretOptions {
  sets: CharSet[]
  length: number
  excludeLookAlikes: boolean
}

const LOOK_ALIKES = /[0O1lI]/g

export function clampLength(n: number): number {
  if (Number.isNaN(n)) return 32
  return Math.min(256, Math.max(8, Math.floor(n)))
}

export function clampCount(n: number): number {
  if (Number.isNaN(n)) return 1
  return Math.min(20, Math.max(1, Math.floor(n)))
}

// Built from getRandomValues, not crypto.randomUUID, which exists only on secure origins.
function defaultNextByte(): () => number {
  const buf = new Uint8Array(256)
  let pos = buf.length
  return () => {
    if (pos >= buf.length) {
      crypto.getRandomValues(buf)
      pos = 0
    }
    return buf[pos++]!
  }
}

// Rejection sampling: bytes at or above the largest multiple of n are discarded, so every index is equally likely.
export function randomIndex(n: number, nextByte: () => number): number {
  if (!Number.isInteger(n) || n < 1 || n > 256) return 0
  const limit = 256 - (256 % n)
  let b: number
  do b = nextByte()
  while (b >= limit)
  return b % n
}

function buildPools(opts: SecretOptions): string[] {
  const sets = [...new Set(opts.sets)]
  return sets.map((s) => (opts.excludeLookAlikes ? CHAR_SETS[s].replace(LOOK_ALIKES, '') : CHAR_SETS[s]))
}

export function generateSecrets(
  opts: SecretOptions,
  count: number,
  nextByte: () => number = defaultNextByte(),
): Result<string[]> {
  const n = clampCount(count)
  const pools = buildPools(opts)
  if (pools.length === 0) return err('Select at least one character type.')
  const len = clampLength(opts.length)
  if (len < pools.length) return err(`Length must be at least ${pools.length}.`)
  const alphabet = pools.join('')
  const pick = (chars: string) => chars[randomIndex(chars.length, nextByte)]!

  const keys = Array.from({ length: n }, () => {
    const chars = pools.map(pick)
    while (chars.length < len) chars.push(pick(alphabet))
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomIndex(i + 1, nextByte)
      ;[chars[i], chars[j]] = [chars[j]!, chars[i]!]
    }
    return chars.join('')
  })
  return ok(keys)
}

export function entropyBits(opts: SecretOptions): number {
  const size = buildPools(opts).join('').length
  return size === 0 ? 0 : opts.length * Math.log2(size)
}

export function strengthLabel(bits: number): 'weak' | 'fair' | 'strong' | 'very strong' {
  if (bits < 64) return 'weak'
  if (bits < 80) return 'fair'
  if (bits < 128) return 'strong'
  return 'very strong'
}
