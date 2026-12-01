import { expect, it } from 'vitest'
import { ok } from '@/kit'
import { decodeUrl, encodeUrl } from './logic'

it('encodes reserved characters and spaces', () =>
  expect(encodeUrl('a b&c=d/e?f')).toEqual(ok('a%20b%26c%3Dd%2Fe%3Ff')))
it('encodes non-ASCII text as UTF-8', () =>
  expect(encodeUrl('Việt 🚀')).toEqual(ok('Vi%E1%BB%87t%20%F0%9F%9A%80')))
it('decodes', () =>
  expect(decodeUrl('Vi%E1%BB%87t%20%F0%9F%9A%80')).toEqual(ok('Việt 🚀')))
it('leaves a plus sign alone', () => expect(decodeUrl('a+b')).toEqual(ok('a+b')))
it('handles the empty string', () => {
  expect(encodeUrl('')).toEqual(ok(''))
  expect(decodeUrl('')).toEqual(ok(''))
})
it('rejects a lone surrogate when encoding', () => expect(encodeUrl('\uD800').ok).toBe(false))
it.each([
  ['100%', 1, 4],
  ['a%2', 1, 2],
  ['ok\n%zz', 2, 1],
])('points at the bad escape in %j', (input, line, column) => {
  const r = decodeUrl(input)
  expect(r.ok).toBe(false)
  if (!r.ok) {
    expect(r.error.message).toMatch(/percent/i)
    expect(r.error).toMatchObject({ line, column })
  }
})
it('rejects escapes that are not valid UTF-8', () => {
  const r = decodeUrl('%E1%BB')
  expect(r.ok).toBe(false)
  if (!r.ok) expect(r.error.message).toMatch(/UTF-8/i)
})
