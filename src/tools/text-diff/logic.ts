import { err, formatJson, ok, type Result } from '@/kit'

type Node =
  | { kind: 'scalar'; raw: string }
  | { kind: 'array'; items: Node[] }
  | { kind: 'object'; entries: Array<{ rawKey: string; key: string; value: Node }> }

/** Reads valid, minified JSON (no whitespace outside strings) into a tree of verbatim tokens. */
function parseMinified(text: string): Node {
  let i = 0
  const readString = (): string => {
    const start = i
    i++ // opening quote
    while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1
    i++ // closing quote
    return text.slice(start, i)
  }
  const readValue = (): Node => {
    const c = text[i]
    if (c === '{') {
      i++
      const entries: Array<{ rawKey: string; key: string; value: Node }> = []
      while (text[i] !== '}') {
        const rawKey = readString()
        i++ // colon
        entries.push({ rawKey, key: JSON.parse(rawKey) as string, value: readValue() })
        if (text[i] === ',') i++
      }
      i++
      return { kind: 'object', entries }
    }
    if (c === '[') {
      i++
      const items: Node[] = []
      while (text[i] !== ']') {
        items.push(readValue())
        if (text[i] === ',') i++
      }
      i++
      return { kind: 'array', items }
    }
    if (c === '"') return { kind: 'scalar', raw: readString() }
    const start = i
    while (i < text.length && !',]}'.includes(text[i] as string)) i++
    return { kind: 'scalar', raw: text.slice(start, i) }
  }
  return readValue()
}

function print(node: Node, depth: number): string {
  if (node.kind === 'scalar') return node.raw
  const pad = '  '.repeat(depth + 1)
  const end = '\n' + '  '.repeat(depth) + (node.kind === 'array' ? ']' : '}')
  if (node.kind === 'array') {
    if (node.items.length === 0) return '[]'
    return '[\n' + node.items.map((n) => pad + print(n, depth + 1)).join(',\n') + end
  }
  if (node.entries.length === 0) return '{}'
  // Array.prototype.sort is stable, so duplicate keys keep their original order.
  const sorted = [...node.entries].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  return '{\n' + sorted.map((e) => `${pad}${e.rawKey}: ${print(e.value, depth + 1)}`).join(',\n') + end
}

/** Sorts object keys at every level and prints with a 2-space indent; scalars stay verbatim. */
export function normalizeJson(text: string): Result<string> {
  if (text.trim() === '') return ok('')
  const minified = formatJson(text, 'minify')
  if (!minified.ok) return minified
  try {
    return ok(print(parseMinified(minified.value), 0))
  } catch (e) {
    if (e instanceof RangeError) return err('Too deeply nested to normalize')
    throw e
  }
}
