import { describe, expect, it } from 'vitest'
import { err, ok } from '@/kit'
import { decodeBase64, encodeBase64 } from './logic'

describe('encodeBase64', () => {
  it('encodes ASCII', () => expect(encodeBase64('hello', { urlSafe: false })).toBe('aGVsbG8='))
  it('encodes non-ASCII text as UTF-8', () =>
    expect(encodeBase64('Tiếng Việt 🚀', { urlSafe: false })).toBe('VGnhur9uZyBWaeG7h3Qg8J+agA=='))
  it('uses the URL-safe alphabet without padding', () =>
    expect(encodeBase64('Tiếng Việt 🚀', { urlSafe: true })).toBe('VGnhur9uZyBWaeG7h3Qg8J-agA'))
  it('encodes the empty string to the empty string', () =>
    expect(encodeBase64('', { urlSafe: false })).toBe(''))
})

describe('decodeBase64', () => {
  it.each([
    'VGnhur9uZyBWaeG7h3Qg8J+agA==',
    'VGnhur9uZyBWaeG7h3Qg8J-agA',
    'VGnhur9uZyBWaeG7h3Qg8J+agA',
    'VGnhur9uZyBW\naeG7h3Qg8J+agA==\r\n',
    '  VGnhur9uZyBWaeG7h3Qg8J+agA==  ',
  ])('decodes either alphabet, with or without padding or line breaks', (input) =>
    expect(decodeBase64(input)).toEqual(ok('Tiếng Việt 🚀')),
  )

  it('round-trips arbitrary text', () => {
    for (const s of ['', 'a', 'ab', 'abc', '日本語', '👨‍👩‍👧‍👦', 'line1\nline2\ttab'])
      for (const urlSafe of [true, false])
        expect(decodeBase64(encodeBase64(s, { urlSafe }))).toEqual(ok(s))
  })

  it.each([
    ['aGVsbG8*', /character/i],
    ['a', /length/i],
    ['/w==', /UTF-8/i],
    ['aG=VsbG8', /character/i],
  ])('rejects %j', (input, pattern) => {
    const r = decodeBase64(input)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.message).toMatch(pattern)
  })

  it('quotes a whole emoji, not half of it, as the invalid character', () =>
    expect(decodeBase64('aGVs🚀bG8=')).toEqual(err('Invalid Base64 character "🚀".')))
})
