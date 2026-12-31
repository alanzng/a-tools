import { afterEach, describe, expect, it, vi } from 'vitest'
import { err, ok } from '@/kit'
import { convertLines, cryptoAvailable } from './logic'

const SECRET = 'example-secret'
const PAIRS = [
  ['00112233-4455-6677-8899-aabbccddeeff', 'f843a3f063fa118cb8d431858aafbb79'],
  ['123e4567-e89b-42d3-a456-426614174000', '4986fb00147036a805f4da96b74d6d53'],
] as const
const [UUID, TOKEN] = PAIRS[0]

afterEach(() => vi.unstubAllGlobals())

describe('convertLines', () => {
  it.each(PAIRS)('matches the OpenSSL vector for %s both ways', async (uuid, token) => {
    expect(await convertLines(uuid, SECRET, 'encrypt')).toEqual([ok(token)])
    expect(await convertLines(token, SECRET, 'decrypt')).toEqual([ok(uuid)])
  })

  it('uses the UTF-8 bytes of a non-ASCII secret', async () => {
    expect(await convertLines(UUID, 'bí mật 🔑', 'encrypt')).toEqual([ok('11f6a38a71d912f0e2a8ee91edd4fc5d')])
  })

  it('does not trim the secret', async () => {
    expect(await convertLines(UUID, `${SECRET} `, 'encrypt')).not.toEqual([ok(TOKEN)])
  })

  it.each([
    UUID.toUpperCase(),
    UUID.replaceAll('-', ''),
    `{${UUID}}`,
    `urn:uuid:${UUID}`,
    `URN:UUID:${UUID}`,
  ])('accepts the UUID form %s', async (form) => {
    expect(await convertLines(form, SECRET, 'encrypt')).toEqual([ok(TOKEN)])
  })

  it('accepts an uppercase encrypted ID', async () => {
    expect(await convertLines(TOKEN.toUpperCase(), SECRET, 'decrypt')).toEqual([ok(UUID)])
  })

  it('keeps one result per line, with positions on bad lines', async () => {
    expect(await convertLines(`  ${UUID}\t\r\n\r\n  nope\r\n${UUID}\n`, SECRET, 'encrypt')).toEqual([
      ok(TOKEN),
      ok(''),
      err('Not a valid UUID', { line: 3, column: 3 }),
      ok(TOKEN),
      ok(''),
    ])
  })

  it.each([UUID, TOKEN.slice(1), `${TOKEN}00`, 'z'.repeat(32), 'é'])('rejects %s when decrypting', async (bad) => {
    expect(await convertLines(bad, SECRET, 'decrypt')).toEqual([
      err('Not an encrypted ID (expected 32 hex characters)', { line: 1, column: 1 }),
    ])
  })

  it.each([`{${UUID}`, UUID.slice(1), `${UUID}0`, UUID.replace('-', '')])('rejects %s when encrypting', async (bad) => {
    expect(await convertLines(bad, SECRET, 'encrypt')).toEqual([err('Not a valid UUID', { line: 1, column: 1 })])
  })

  it('returns an error instead of rejecting when Web Crypto is missing', async () => {
    vi.stubGlobal('crypto', {})
    expect(cryptoAvailable()).toBe(false)
    expect(await convertLines(UUID, SECRET, 'encrypt')).toEqual([
      err('Conversion failed', { line: 1, column: 1 }),
    ])
  })
})
