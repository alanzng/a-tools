import { describe, expect, it } from 'vitest'
import { err, ok } from './result'
import { formatJson } from './json'
import { jsonSegments } from './jsonSegments'

// The formatter's main cases live beside the JSON formatter tool; these pin the scanner's edge cases.
describe('formatJson edge cases', () => {
  it.each([
    ['"\\x"', 'Invalid escape sequence', 1, 3],
    ['"\\u12"', 'Expected four hex digits after \\u', 1, 6],
    ['"a\u0001b"', 'Control characters must be escaped in strings', 1, 3],
    ['"abc', 'Unterminated string', 1, 5],
    ['1.', 'Unexpected end of input', 1, 3],
    ['1e', 'Unexpected end of input', 1, 3],
    ['1e+', 'Unexpected end of input', 1, 4],
    ['-', 'Unexpected end of input', 1, 2],
    ['.5', 'Expected a value', 1, 1],
    ['+1', 'Expected a value', 1, 1],
    ['-01', 'Leading zeros are not allowed', 1, 3],
    ['nulls', 'Unexpected text after the JSON value', 1, 5],
    ['true false', 'Unexpected text after the JSON value', 1, 6],
    ['\uFEFF{}', 'Expected a value', 1, 1],
  ])('rejects %j with "%s" at %i:%i', (input, message, line, column) =>
    expect(formatJson(input, '2')).toEqual(err(message, { line, column })),
  )

  it.each([
    ['[[]]', '[\n  []\n]'],
    ['{"a":{}}', '{\n  "a": {}\n}'],
  ])('keeps empty containers on one line in %j', (input, output) =>
    expect(formatJson(input, '2')).toEqual(ok(output)),
  )
})

describe('jsonSegments', () => {
  const keys = (t: string) =>
    jsonSegments(t)
      .filter((s) => s.key)
      .map((s) => s.text)
  const joined = (t: string) =>
    jsonSegments(t)
      .map((s) => s.text)
      .join('')

  it('marks object keys only', () => {
    const t = '{\n  "name": "Alice",\n  "skills": [\n    "SQL"\n  ]\n}'
    expect(keys(t)).toEqual(['"name"', '"skills"'])
    expect(joined(t)).toBe(t)
  })

  it('handles escaped quotes and colons inside strings', () => {
    expect(keys('{"a\\"b": "x:y", "c": "d\\\\"}')).toEqual(['"a\\"b"', '"c"'])
  })

  it('handles non-ASCII keys', () => {
    const t = '{"名前": 1, "🙂": true}'
    expect(keys(t)).toEqual(['"名前"', '"🙂"'])
    expect(joined(t)).toBe(t)
  })

  it('allows whitespace between key and colon', () => {
    expect(keys('{"a" \n : 1}')).toEqual(['"a"'])
  })

  it('returns [] for empty input and never throws on malformed input', () => {
    expect(jsonSegments('')).toEqual([])
    expect(joined('{"a": "unterminated')).toBe('{"a": "unterminated')
  })
})
