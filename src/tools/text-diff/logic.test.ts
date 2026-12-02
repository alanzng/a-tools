import { describe, expect, it } from 'vitest'
import { ok } from '@/kit'
import { normalizeJson } from './logic'

describe('normalizeJson', () => {
  it('sorts keys at every level and indents by 2', () => {
    expect(normalizeJson('{"b":1,"a":{"d":2,"c":3}}')).toEqual(
      ok('{\n  "a": {\n    "c": 3,\n    "d": 2\n  },\n  "b": 1\n}'),
    )
  })

  it('keeps array order', () => {
    expect(normalizeJson('[3,1,2]')).toEqual(ok('[\n  3,\n  1,\n  2\n]'))
  })

  it('gives the same output for minified and pretty input', () => {
    expect(normalizeJson('{"b":[1,{"y":1,"x":2}],"a":null}')).toEqual(
      normalizeJson('{\n  "a": null,\n  "b": [ 1, { "x": 2, "y": 1 } ]\n}'),
    )
  })

  it('keeps numbers and string escapes verbatim', () => {
    expect(normalizeJson('{"n":12345678901234567890,"f":1.0,"s":"\\u00e9"}')).toEqual(
      ok('{\n  "f": 1.0,\n  "n": 12345678901234567890,\n  "s": "\\u00e9"\n}'),
    )
  })

  it('keeps duplicate keys in their original order', () => {
    expect(normalizeJson('{"b":1,"a":1,"b":2}')).toEqual(ok('{\n  "a": 1,\n  "b": 1,\n  "b": 2\n}'))
  })

  it('keeps empty containers on one line', () => {
    expect(normalizeJson('{"a":{},"b":[]}')).toEqual(ok('{\n  "a": {},\n  "b": []\n}'))
  })

  it('sorts by decoded key, code-unit order', () => {
    expect(normalizeJson('{"a":1,"B":2,"\\u0041":3}')).toEqual(
      ok('{\n  "\\u0041": 3,\n  "B": 2,\n  "a": 1\n}'),
    )
  })

  it('returns empty for empty or whitespace-only input', () => {
    expect(normalizeJson('')).toEqual(ok(''))
    expect(normalizeJson('  \n')).toEqual(ok(''))
  })

  it('reports invalid JSON with a 1-based position', () => {
    const r = normalizeJson('{\n  "a": }')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatchObject({ line: 2, column: 8 })
  })

  it('returns an error instead of throwing on very deep nesting', () => {
    const r = normalizeJson('['.repeat(100_000) + ']'.repeat(100_000))
    expect(r.ok).toBe(false)
  })
})
