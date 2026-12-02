import { expect, it } from 'vitest'
import { ok } from '@/kit'
import { formatEscapedJson, formatJson } from './logic'

const src = '{"a":[1,2,{"b":null}],"c":"x","d":{},"e":[]}'
it('formats with 2 spaces', () =>
  expect(formatJson(src, '2')).toEqual(
    ok(
      '{\n  "a": [\n    1,\n    2,\n    {\n      "b": null\n    }\n  ],\n  "c": "x",\n  "d": {},\n  "e": []\n}',
    ),
  ))
it('formats with 4 spaces and with tabs', () => {
  expect(formatJson('{"a":1}', '4')).toEqual(ok('{\n    "a": 1\n}'))
  expect(formatJson('{"a":1}', 'tab')).toEqual(ok('{\n\t"a": 1\n}'))
})
it('minifies', () =>
  expect(formatJson('{ "a" : [ 1 , 2 ] ,\n "b" : "x y" }', 'minify')).toEqual(
    ok('{"a":[1,2],"b":"x y"}'),
  ))
it('accepts any top-level value', () => {
  for (const v of ['1', '"s"', 'true', 'null', '[]']) expect(formatJson(v, '2')).toEqual(ok(v))
})
it('returns empty output for blank input', () => expect(formatJson('  \n ', '2')).toEqual(ok('')))
it('never alters number digits', () =>
  expect(
    formatJson('{"id":12345678901234567890,"x":0.1000000000000000055,"e":1E400,"z":-0}', 'minify'),
  ).toEqual(ok('{"id":12345678901234567890,"x":0.1000000000000000055,"e":1E400,"z":-0}')))
it('keeps string escapes and duplicate keys exactly as written', () =>
  expect(formatJson('{"a":"\\u00e9\\n\\/","a":"🚀"}', 'minify')).toEqual(
    ok('{"a":"\\u00e9\\n\\/","a":"🚀"}'),
  ))
it.each([
  ['{"a": }', 1, 7],
  ['{"a":1,}', 1, 8],
  ['[1,2', 1, 5],
  ['{\n  "a": 1\n  "b": 2\n}', 3, 3],
  ["{'a':1}", 1, 2],
  ['{"a":01}', 1, 7],
  ['{"a":1} x', 1, 9],
  ['"tab\there"', 1, 5],
  ['// c\n{}', 1, 1],
  ['[NaN]', 1, 2],
])('reports the position of the error in %j', (input, line, column) => {
  const r = formatJson(input, '2')
  expect(r.ok).toBe(false)
  if (!r.ok) {
    expect(r.error.message.length).toBeGreaterThan(0)
    expect(r.error).toMatchObject({ line, column })
  }
})
it('handles deep nesting without overflowing the stack', () => {
  const deep = '['.repeat(20000) + ']'.repeat(20000)
  expect(formatJson(deep, 'minify')).toEqual(ok(deep))
})
it('reports an error instead of throwing when indentation would make the output too large', () => {
  const r = formatJson('['.repeat(20000) + ']'.repeat(20000), '2')
  expect(r.ok).toBe(false)
  if (!r.ok) expect(r.error.message).toMatch(/too large/)
})

const fmt = (s: string) => formatEscapedJson(s, 'minify')
it('unescapes bare escaped JSON', () =>
  expect(fmt('{\\"hello\\":[\\"world\\"]}')).toEqual({ result: ok('{"hello":["world"]}'), layers: 1, repaired: false, expanded: 0 }))
it('unescapes a quoted JSON string', () =>
  expect(fmt('"{\\"a\\":1}"')).toEqual({ result: ok('{"a":1}'), layers: 1, repaired: false, expanded: 0 }))
it('unescapes several layers', () =>
  expect(fmt('{\\\\\\"a\\\\\\":1}')).toEqual({ result: ok('{"a":1}'), layers: 2, repaired: false, expanded: 0 }))
it('stops after 3 layers', () => {
  let s = '{"a":1}'
  for (let k = 0; k < 4; k++) s = JSON.stringify(s).slice(1, -1)
  expect(fmt(s).layers).toBe(0)
  expect(fmt(s).result.ok).toBe(false)
})
it('decodes non-ASCII and \\u escapes, keeps big numbers', () =>
  expect(fmt('{\\"n\\":12345678901234567890,\\"s\\":\\"\\\\u00e9 🚀\\"}')).toEqual({
    result: ok('{"n":12345678901234567890,"s":"\\u00e9 🚀"}'),
    layers: 1,
    repaired: false,
    expanded: 0,
  }))
it('handles surrounding whitespace and raw newlines between tokens', () => {
  expect(fmt('  {\\"a\\":1}\n')).toEqual({ result: ok('{"a":1}'), layers: 1, repaired: false, expanded: 0 })
  expect(fmt('{\n  \\"a\\": 1\n}')).toEqual({ result: ok('{"a":1}'), layers: 1, repaired: false, expanded: 0 })
})
it('leaves valid JSON and non-JSON strings alone', () => {
  for (const v of ['{"a":1}', '"hello"', '"42"', '"{oops"', '1'])
    expect(fmt(v)).toEqual({ result: formatJson(v, 'minify'), layers: 0, repaired: false, expanded: 0 })
})
it('reports the original error for broken escaped input', () =>
  expect(fmt('{\\"a\\":}')).toEqual({ result: formatJson('{\\"a\\":}', 'minify'), layers: 0, repaired: false, expanded: 0 }))
it('gives empty output for empty input', () => expect(fmt('')).toEqual({ result: ok(''), layers: 0, repaired: false, expanded: 0 }))
it('unescapes JSON stringified twice, with or without its outer quotes', () => {
  const twice = JSON.stringify(JSON.stringify('{"a":1}'))
  expect(fmt(twice)).toEqual({ result: ok('{"a":1}'), layers: 2, repaired: false, expanded: 0 })
  expect(fmt(twice.slice(1, -1))).toEqual({ result: ok('{"a":1}'), layers: 2, repaired: false, expanded: 0 })
  expect(fmt(JSON.stringify('"hello"'))).toEqual({
    result: formatJson(JSON.stringify('"hello"'), 'minify'),
    layers: 0,
    repaired: false,
    expanded: 0,
  })
})

it('repairs a dropped backslash inside escaped JSON', () =>
  expect(fmt('{\\"id\\": 101, \\"message\\": \\"Hello \\\\"World\\\\"\\\\nNew line\\"}')).toEqual({
    result: ok('{"id":101,"message":"Hello \\"World\\"\\nNew line"}'),
    layers: 1,
    repaired: true,
    expanded: 0,
  }))
it('repairs over-escaped quotes inside a string value', () => {
  const r = fmt('{"payload":"{\\\\"status\\\\":\\\\"active\\\\",\\\\"role\\\\":\\\\"admin\\\\"}"}')
  expect(r.result.ok).toBe(true)
  expect(r.repaired).toBe(true)
  expect(r.layers).toBe(0)
})
it('never repairs input that already formats', () =>
  expect(fmt('{"p":"a\\\\"}')).toEqual({ result: ok('{"p":"a\\\\"}'), layers: 0, repaired: false, expanded: 0 }))
it('keeps the original error when no repair helps', () => {
  const r = fmt('{"a":"x\\\\", }')
  expect(r.repaired).toBe(false)
  expect(r.result).toEqual(formatJson('{"a":"x\\\\", }', 'minify'))
  expect(r.result.ok).toBe(false)
})
