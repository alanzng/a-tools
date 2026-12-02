import { formatJson, type JsonStyle, type Result } from '@/kit'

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

/**
 * Formats JSON, first unescaping JSON that was logged as a string (`{\"a\":1}`, `"{\"a\":1}"`,
 * or escaped several times). `layers` is how many string layers were removed. When no layer
 * yields valid JSON, the original input's result (and error position) is returned.
 */
export function formatEscapedJson(
  input: string,
  style: JsonStyle,
): { result: Result<string>; layers: number } {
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
  return { result: original, layers: 0 }
}
