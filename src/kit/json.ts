import { err, ok, type Result } from './result'

export type JsonStyle = '2' | '4' | 'tab' | 'minify'

type Container = '{' | '['

const isDigit = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9'
const isHex = (c: string | undefined) => c !== undefined && /^[0-9a-fA-F]$/.test(c)
const SIMPLE_ESCAPES = '"\\/bfnrt'
// Cap on added whitespace: far more than a text area can usefully show, and well under every
// engine's maximum string length, so building the output never throws.
const MAX_ADDED = 2 ** 26
const TOO_LARGE = 'The formatted output is too large; try Minify'

/** 1-based line and column (in code points) of a UTF-16 offset. */
function position(input: string, offset: number) {
  let line = 1
  let lineStart = 0
  for (let k = input.indexOf('\n'); k !== -1 && k < offset; k = input.indexOf('\n', k + 1)) {
    line++
    lineStart = k + 1
  }
  return { line, column: Array.from(input.slice(lineStart, offset)).length + 1 }
}

/**
 * Re-indents JSON without parsing it into values: a strict RFC 8259 scanner that copies every
 * string and number token exactly as written and changes only the whitespace between tokens.
 * Iterative with an explicit stack, so deep nesting cannot overflow the call stack.
 */
export function formatJson(input: string, style: JsonStyle): Result<string> {
  const pretty = style !== 'minify'
  const indent = style === 'tab' ? '\t' : style === '4' ? '    ' : '  '
  const n = input.length
  const out: string[] = []
  const stack: Container[] = []
  let i = 0

  // Errors point at input[i], or one past the end when the input stops early.
  const failAt = (message: string) => err(message, position(input, i))
  const fail = (message: string) => failAt(i >= n ? 'Unexpected end of input' : message)
  const skipWhitespace = () => {
    while (i < n) {
      const c = input[i]
      if (c !== ' ' && c !== '\t' && c !== '\n' && c !== '\r') break
      i++
    }
  }
  // Whitespace the formatter adds; deep nesting makes indentation grow quadratically.
  let added = 0
  const tooLarge = () => added > MAX_ADDED
  const newline = () => {
    if (!pretty) return
    const line = '\n' + indent.repeat(stack.length)
    out.push(line)
    added += line.length
  }

  // Scans the string starting at input[i] === '"'; returns an error message or null.
  const scanString = (): string | null => {
    const start = i
    i++
    while (i < n) {
      const c = input.charAt(i)
      if (c === '"') {
        i++
        out.push(input.slice(start, i))
        return null
      }
      if (c === '\\') {
        i++
        if (i >= n) break
        if (input[i] === 'u') {
          for (let k = 0; k < 4; k++) {
            i++
            if (i >= n) return 'Unterminated string'
            if (!isHex(input[i])) return 'Expected four hex digits after \\u'
          }
        } else if (!SIMPLE_ESCAPES.includes(input.charAt(i))) {
          return 'Invalid escape sequence'
        }
      } else if (c < ' ') {
        return 'Control characters must be escaped in strings'
      }
      i++
    }
    return 'Unterminated string'
  }

  // Scans the number starting at input[i]; returns an error message or null.
  const scanNumber = (): string | null => {
    const start = i
    if (input[i] === '-') i++
    if (input[i] === '0') {
      i++
      if (isDigit(input[i])) return 'Leading zeros are not allowed'
    } else if (isDigit(input[i])) {
      while (isDigit(input[i])) i++
    } else {
      return 'Expected a digit'
    }
    if (input[i] === '.') {
      i++
      if (!isDigit(input[i])) return 'Expected a digit after the decimal point'
      while (isDigit(input[i])) i++
    }
    if (input[i] === 'e' || input[i] === 'E') {
      i++
      if (input[i] === '+' || input[i] === '-') i++
      if (!isDigit(input[i])) return 'Expected a digit in the exponent'
      while (isDigit(input[i])) i++
    }
    out.push(input.slice(start, i))
    return null
  }

  skipWhitespace()
  if (i >= n) return ok('')

  let expectKey = false
  for (;;) {
    if (tooLarge()) return err(TOO_LARGE)
    if (expectKey) {
      skipWhitespace()
      if (input[i] !== '"') return fail('Expected a property name in double quotes')
      const stringError = scanString()
      if (stringError) return failAt(stringError)
      skipWhitespace()
      if (input[i] !== ':') return fail("Expected ':'")
      i++
      out.push(pretty ? ': ' : ':')
      if (pretty) added++
    }

    // A value.
    skipWhitespace()
    const c = input[i]
    if (c === '{' || c === '[') {
      const close = c === '{' ? '}' : ']'
      i++
      skipWhitespace()
      if (input[i] === close) {
        i++
        out.push(c + close)
      } else {
        out.push(c)
        stack.push(c)
        newline()
        expectKey = c === '{'
        continue
      }
    } else if (c === '"') {
      const stringError = scanString()
      if (stringError) return failAt(stringError)
    } else if (c === '-' || isDigit(c)) {
      const numberError = scanNumber()
      if (numberError) return fail(numberError)
    } else {
      const literal = ['true', 'false', 'null'].find((w) => input.startsWith(w, i))
      if (!literal) return fail('Expected a value')
      i += literal.length
      out.push(literal)
    }

    // After a value: close finished containers, or move on to the next element.
    for (;;) {
      if (tooLarge()) return err(TOO_LARGE)
      skipWhitespace()
      const top = stack.at(-1)
      if (top === undefined) {
        if (i < n) return fail('Unexpected text after the JSON value')
        return ok(out.join(''))
      }
      const close = top === '{' ? '}' : ']'
      if (input[i] === ',') {
        i++
        out.push(',')
        newline()
        expectKey = top === '{'
        break
      }
      if (input[i] !== close) return fail(`Expected ',' or '${close}'`)
      i++
      stack.pop()
      newline()
      out.push(close)
    }
  }
}

export interface JsonSegment {
  text: string
  /** True for an object key (a string followed, after optional whitespace, by `:`). */
  key: boolean
}

/**
 * Splits JSON text into key and non-key segments for display. One linear pass that never
 * throws: malformed input just yields fewer keys. Joining every `text` gives back the input.
 */
export function jsonSegments(text: string): JsonSegment[] {
  const out: JsonSegment[] = []
  const n = text.length
  let plainStart = 0
  let i = 0
  while (i < n) {
    if (text[i] !== '"') {
      i++
      continue
    }
    const start = i
    i++
    while (i < n && text[i] !== '"') i += text[i] === '\\' ? 2 : 1
    i = Math.min(n, i + 1)
    let j = i
    while (j < n && (text[j] === ' ' || text[j] === '\t' || text[j] === '\n' || text[j] === '\r')) j++
    if (text[j] !== ':') continue
    if (start > plainStart) out.push({ text: text.slice(plainStart, start), key: false })
    out.push({ text: text.slice(start, i), key: true })
    plainStart = i
  }
  if (n > plainStart) out.push({ text: text.slice(plainStart), key: false })
  return out
}
