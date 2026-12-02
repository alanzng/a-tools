// Kept apart from json.ts: JsonOutput is shared by several tools, and importing the formatter
// from here would pull formatJson into the shared entry chunk (check-dist forbids that).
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
