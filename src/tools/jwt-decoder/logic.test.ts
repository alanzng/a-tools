import { describe, expect, it } from 'vitest'
import { decodeJwt, subjectClaim, timeClaims, tokenStatus } from './logic'

const T =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'

describe('decodeJwt', () => {
  it('decodes header, payload and signature', () => {
    const r = decodeJwt(T)
    if (!r.ok) throw new Error(r.error.message)
    expect(r.value.header).toEqual({ alg: 'HS256', typ: 'JWT' })
    expect(r.value.payload).toEqual({ sub: '1234567890', name: 'John Doe', iat: 1516239022 })
    expect(r.value.signature).toBe('SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c')
    expect(r.value.payloadJson).toBe(
      '{\n  "sub": "1234567890",\n  "name": "John Doe",\n  "iat": 1516239022\n}',
    )
  })

  it.each([`Bearer ${T}`, `bearer  ${T}`, `"${T}"`, `'${T}'`, `  ${T}\n`, T.replace(/(.{40})/g, '$1\n')])(
    'ignores a Bearer prefix, quotes, whitespace and line wraps',
    (input) => expect(decodeJwt(input).ok).toBe(true),
  )

  const base64Url = (text: string) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(text)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

  it('decodes non-ASCII payload text as UTF-8', () => {
    const r = decodeJwt(`eyJhbGciOiJub25lIn0.${base64Url('{"name":"Nguyễn 🚀"}')}.`)
    expect(r.ok && r.value.payload).toEqual({ name: 'Nguyễn 🚀' })
  })

  it('shows numbers exactly as written in the token', () => {
    const r = decodeJwt(
      `eyJhbGciOiJub25lIn0.${base64Url('{"uid":9007199254740993,"big":12345678901234567890,"amount":1.10}')}.`,
    )
    if (!r.ok) throw new Error(r.error.message)
    expect(r.value.payloadJson).toBe(
      '{\n  "uid": 9007199254740993,\n  "big": 12345678901234567890,\n  "amount": 1.10\n}',
    )
  })

  it.each([
    ['abc', /three parts.*found 1/i],
    ['a.b.c.d', /three parts.*found 4/i],
    ['!!!.eyJhIjoxfQ.x', /header.*base64/i],
    ['bm90IGpzb24.eyJhIjoxfQ.x', /header.*json/i],
    ['eyJhbGciOiJub25lIn0.!!!.x', /payload.*base64/i],
    ['eyJhbGciOiJub25lIn0.bm90IGpzb24.x', /payload.*json/i],
  ])('explains what is wrong with %j', (input, pattern) => {
    const r = decodeJwt(input)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.message).toMatch(pattern)
  })
})

describe('timeClaims', () => {
  it('reads time claims and ignores non-numeric ones', () => {
    expect(
      timeClaims({ exp: 1516242622, iat: 1516239022, nbf: 'soon' }).map((c) => [
        c.name,
        c.date.toISOString(),
      ]),
    ).toEqual([
      ['exp', '2018-01-18T02:30:22.000Z'],
      ['iat', '2018-01-18T01:30:22.000Z'],
    ])
    expect(timeClaims('not an object')).toEqual([])
  })
})

describe('tokenStatus', () => {
  it('reports token status', () => {
    const now = new Date('2026-12-01T00:00:00Z')
    const s = now.getTime() / 1000
    expect(tokenStatus({ exp: s - 1 }, now)).toBe('expired')
    expect(tokenStatus({ exp: s + 60, nbf: s + 10 }, now)).toBe('not-yet-valid')
    expect(tokenStatus({ exp: s + 60 }, now)).toBe('active')
    expect(tokenStatus({ sub: 'x' }, now)).toBe('no-expiry')
  })

  it('lets expired win over not-yet-valid', () => {
    const now = new Date('2026-12-01T00:00:00Z')
    const s = now.getTime() / 1000
    expect(tokenStatus({ exp: s - 5, nbf: s + 10 }, now)).toBe('expired')
  })
})

describe('subjectClaim', () => {
  it.each([
    [{ sub: '19575434' }, '19575434'],
    [{ sub: 'user|abc' }, 'user|abc'],
    [{ sub: 'Nguyễn 東京' }, 'Nguyễn 東京'],
    [{ sub: 42 }, '42'],
  ])('returns %j as %s', (payload, expected) => expect(subjectClaim(payload)).toBe(expected))

  it.each([
    {},
    { sub: '' },
    { sub: null },
    { sub: true },
    { sub: ['a'] },
    { sub: { id: 1 } },
    JSON.parse('{"sub":12345678901234567890}') as unknown,
    { sub: 1.5 },
    null,
    'sub',
    ['sub'],
  ])('returns undefined for %j', (payload) => expect(subjectClaim(payload)).toBeUndefined())
})
