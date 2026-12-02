import { describe, expect, it } from 'vitest'
import { ok } from '@/kit'
import { diffTexts, normalizeJson } from './logic'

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

describe('diffTexts', () => {
  const d = (a: string, b: string, ignoreWhitespace = false) => {
    const r = diffTexts(a, b, { ignoreWhitespace })
    if (!r.ok) throw new Error(r.error.message)
    return r.value
  }
  const kinds = (a: string, b: string, ignoreWhitespace = false) =>
    d(a, b, ignoreWhitespace).rows.map((r) => r.kind)
  const joined = (side: { segments?: Array<{ text: string }> } | null) =>
    side?.segments?.map((s) => s.text).join('')

  it('marks identical texts as all same', () => {
    expect(d('a\nb', 'a\nb')).toEqual({
      rows: [
        { kind: 'same', left: { line: 1, text: 'a' }, right: { line: 1, text: 'a' } },
        { kind: 'same', left: { line: 2, text: 'b' }, right: { line: 2, text: 'b' } },
      ],
      added: 0,
      removed: 0,
      newline: null,
    })
  })

  it('returns no rows for two empty texts', () => {
    expect(d('', '').rows).toEqual([])
  })

  it('shows added lines with an empty left side', () => {
    const r = d('a', 'a\nb')
    expect(r.rows[1]).toEqual({ kind: 'added', left: null, right: { line: 2, text: 'b' } })
    expect(r.added).toBe(1)
    expect(r.removed).toBe(0)
  })

  it('shows removed lines with an empty right side', () => {
    const r = d('a\nb', 'b')
    expect(r.rows).toEqual([
      { kind: 'removed', left: { line: 1, text: 'a' }, right: null },
      { kind: 'same', left: { line: 2, text: 'b' }, right: { line: 1, text: 'b' } },
    ])
    expect(r.removed).toBe(1)
  })

  it('pairs an edited line and marks the changed words', () => {
    const r = d('port: 8080', 'port: 9090')
    expect(r.rows).toHaveLength(1)
    const row = r.rows[0]
    expect(row?.kind).toBe('changed')
    expect(row?.left?.segments).toEqual([
      { text: 'port: ', changed: false },
      { text: '8080', changed: true },
    ])
    expect(row?.right?.segments?.at(-1)).toEqual({ text: '9090', changed: true })
    expect(r.added).toBe(1)
    expect(r.removed).toBe(1)
  })

  it('pairs line by line and leaves extras unpaired', () => {
    expect(kinds('a\nport: 1\nhost: h\nb', 'a\nport: 2\nb')).toEqual(['same', 'changed', 'removed', 'same'])
  })

  it('pairs an edited line with its similar counterpart, not the next line', () => {
    const r = d('a\nnote: one two three four\nz', 'a\n- import\nnote: one two three five\nz')
    expect(r.rows.map((x) => x.kind)).toEqual(['same', 'added', 'changed', 'same'])
    expect(r.rows[1]?.right?.text).toBe('- import')
    expect(r.rows[2]?.left?.text).toBe('note: one two three four')
  })

  it('does not pair unrelated lines', () => {
    const r = d('debug: true\nlog_level: info', 'log_level: warn\ntimeout: 30')
    expect(r.rows.map((x) => x.kind)).toEqual(['removed', 'changed', 'added'])
    expect(r.added).toBe(2)
    expect(r.removed).toBe(2)
  })

  it('treats CRLF and LF as equal', () => {
    const r = d('a\r\nb\r\n', 'a\nb\n')
    expect(r.rows.map((x) => x.kind)).toEqual(['same', 'same'])
    expect(r.newline).toBeNull()
  })

  it('reports when only one side ends with a newline', () => {
    const r = d('a\nb\n', 'a\nb')
    expect(r.rows.map((x) => x.kind)).toEqual(['same', 'same'])
    expect(r.newline).toBe('original-only')
    expect(d('a\nb', 'a\nb\n').newline).toBe('changed-only')
  })

  it('keeps each side’s own text when ignoring whitespace', () => {
    const r = d('a:\n  b: 1', 'a:\n    b: 1', true)
    expect(r.rows.map((x) => x.kind)).toEqual(['same', 'same'])
    expect(r.rows[1]?.left?.text).toBe('  b: 1')
    expect(r.rows[1]?.right?.text).toBe('    b: 1')
    expect(kinds('a:\n  b: 1', 'a:\n    b: 1')).toEqual(['same', 'changed'])
  })

  it('ignores whitespace inside lines too when asked', () => {
    expect(kinds('a b\nk  = v\nx', 'a  b\nk\t= v\nx', true)).toEqual(['same', 'same', 'same'])
    expect(kinds('ab', 'a b', true)).toEqual(['same'])
    expect(kinds('x', '   ', true)).toEqual(['removed', 'added'])
  })

  it('rebuilds each non-ASCII line exactly from its segments', () => {
    const row = d('名前: café 🎉', '名前: cafè 🎉').rows[0]
    expect(row?.kind).toBe('changed')
    expect(joined(row?.left ?? null)).toBe('名前: café 🎉')
    expect(joined(row?.right ?? null)).toBe('名前: cafè 🎉')
  })

  it('handles 5 000-line inputs', () => {
    const a = Array.from({ length: 5000 }, (_, i) => `line ${i}`)
    const b = a.map((l, i) => (i % 100 === 0 ? `${l} changed` : l))
    const r = d(a.join('\n'), b.join('\n'))
    expect(r.added).toBe(50)
    expect(r.removed).toBe(50)
  })

  it('gives up with an error, quickly, on huge texts that differ everywhere', () => {
    const a = Array.from({ length: 20_000 }, (_, i) => `alpha ${i}`).join('\n')
    const b = Array.from({ length: 20_000 }, (_, i) => `beta ${i * 7}`).join('\n')
    const start = performance.now()
    const r = diffTexts(a, b, { ignoreWhitespace: false })
    expect(performance.now() - start).toBeLessThan(5000)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.message).toMatch(/too different/i)
  })

  it('stays quick on two long, different single-line JSON texts', () => {
    const json = (seed: number) =>
      JSON.stringify(Array.from({ length: 3000 }, (_, i) => ({ id: i, name: `n${(i * seed) % 1000}` })))
    const start = performance.now()
    const r = d(json(3), json(7))
    expect(performance.now() - start).toBeLessThan(5000)
    expect(r.added).toBe(1)
    expect(r.removed).toBe(1)
  })
})

