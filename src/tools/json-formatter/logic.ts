import { formatJson, ok, type JsonStyle, type Result } from '@/kit'

export { formatJson, type JsonStyle } from '@/kit'

// Logs rarely nest stringified JSON deeper than this; it also bounds the work per keystroke.
const MAX_LAYERS = 3

/**
 * Decodes one layer of string escaping: the text is taken as a JSON string literal (with or
 * without its surrounding quotes). Only a string literal is ever passed to JSON.parse, so number
 * tokens in the decoded JSON stay exactly as written. Returns null unless the result looks like a
 * JSON object or array, or is itself a quoted string (a further layer).
 */
function unescapeOnce(text: string): string | null {
  const t = text.trim()
  const quoted = t.length >= 2 && t.startsWith('"') && t.endsWith('"')
  // Raw line breaks and tabs (escaped JSON copied across lines) are illegal inside a literal.
  const literal = (quoted ? t : `"${t}"`)
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
  let decoded: unknown
  try {
    decoded = JSON.parse(literal)
  } catch {
    return null
  }
  if (typeof decoded !== 'string') return null
  // A quoted result is another string layer (JSON stringified twice); keep peeling it.
  return /^\s*[[{"]/.test(decoded) ? decoded : null
}

const isContainer = (text: string) => /^\s*[[{]/.test(text)

type Attempt = { result: Result<string>; layers: number }

/**
 * Formats JSON as is, or after removing up to MAX_LAYERS layers of string escaping. A valid
 * top-level string that hides no JSON formats as is. Null when nothing formats.
 */
function tryStrict(input: string, style: JsonStyle): Attempt | null {
  const original = formatJson(input, style)
  if (original.ok && !input.trim().startsWith('"')) return { result: original, layers: 0 }
  let text = input
  for (let layer = 1; layer <= MAX_LAYERS; layer++) {
    const next = unescapeOnce(text)
    if (next === null) break
    text = next
    if (!isContainer(text)) continue
    const result = formatJson(text, style)
    if (result.ok) return { result, layers: layer }
  }
  return original.ok ? { result: original, layers: 0 } : null
}

export interface EscapedFormat {
  result: Result<string>
  /** String layers removed. */
  layers: number
  /** True when a dropped or extra backslash before a quote had to be repaired. */
  repaired: boolean
  /** Strings whose JSON content was expanded in place. */
  expanded: number
}

/**
 * Formats JSON, first unescaping JSON that was logged as a string (`{\"a\":1}`, `"{\"a\":1}"`,
 * or escaped several times). Only when that fails, retries with every `\\"` read as `\"`, then as
 * `\\\"` (a backslash lost when log text is copied). When nothing works, the original input's
 * result (and error position) is returned.
 */
export function formatEscapedJson(input: string, style: JsonStyle): EscapedFormat {
  const done = (a: Attempt, repaired: boolean): EscapedFormat => {
    if (!a.result.ok) return { ...a, repaired, expanded: 0 }
    const { text, expanded } = expandNested(a.result.value, style)
    return { result: ok(text), layers: a.layers, repaired, expanded }
  }
  const strict = tryStrict(input, style)
  if (strict) return done(strict, false)
  for (const fix of ['\\"', '\\\\\\"']) {
    const repaired = tryStrict(input.replaceAll('\\\\"', fix), style)
    if (repaired) return done(repaired, true)
  }
  return done({ result: formatJson(input, style), layers: 0 }, false)
}

// Expansion stops this many strings deep; it also bounds the work per keystroke.
const MAX_DEPTH = 3
// Matches formatJson's limit on added whitespace; an expansion past it is skipped.
const MAX_OUTPUT = 2 ** 26

/** The string token's JSON content formatted (and itself expanded), or null if it holds none. */
function expandString(token: string, style: JsonStyle, depth: number): { text: string; expanded: number } | null {
  let decoded: unknown
  try {
    // A single string literal: decoding it can't alter any number in the document.
    decoded = JSON.parse(token)
  } catch {
    return null
  }
  if (typeof decoded !== 'string' || !isContainer(decoded)) return null
  const formatted = formatJson(decoded.trim(), style)
  if (!formatted.ok) return null
  return depth < MAX_DEPTH ? expandNested(formatted.value, style, depth + 1) : { text: formatted.value, expanded: 0 }
}

/**
 * Replaces each string value (never a key) whose content is a JSON object or array with that JSON,
 * formatted in the same style and indented to the line it sits on. `expanded` counts every string
 * replaced, at any depth.
 */
export function expandNested(formatted: string, style: JsonStyle, depth = 1): { text: string; expanded: number } {
  const n = formatted.length
  let out = ''
  let copied = 0
  let expanded = 0
  // Start of the current line, tracked as we go (formatted output has no raw newline in a string).
  let lineStart = 0
  let i = 0
  while (i < n) {
    if (formatted[i] !== '"') {
      if (formatted[i] === '\n') lineStart = i + 1
      i++
      continue
    }
    const start = i
    i++
    while (i < n && formatted[i] !== '"') i += formatted[i] === '\\' ? 2 : 1
    i = Math.min(n, i + 1)
    let j = i
    while (j < n && ' \t\n\r'.includes(formatted[j] as string)) j++
    if (formatted[j] === ':') continue
    const inner = expandString(formatted.slice(start, i), style, depth)
    if (!inner) continue
    const indent = /^[\t ]*/.exec(formatted.slice(lineStart, start))?.[0] ?? ''
    // Check the size before re-indenting: building an oversized string would throw.
    const newlines = indent === '' ? 0 : inner.text.split('\n').length - 1
    if (out.length + inner.text.length + newlines * indent.length + (n - i) > MAX_OUTPUT) continue
    const text = indent === '' ? inner.text : inner.text.replace(/\n/g, `\n${indent}`)
    out += formatted.slice(copied, start) + text
    copied = i
    expanded += 1 + inner.expanded
  }
  return { text: out + formatted.slice(copied), expanded }
}
