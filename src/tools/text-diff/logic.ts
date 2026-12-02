import { diffLines, diffWordsWithSpace } from 'diff'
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

export interface Segment {
  text: string
  changed: boolean
}
/** One side of a row; `line` is 1-based. */
export interface Side {
  line: number
  text: string
  segments?: Segment[]
}
export type RowKind = 'same' | 'removed' | 'added' | 'changed'
export interface Row {
  kind: RowKind
  left: Side | null
  right: Side | null
}
/** Which side alone ends with a newline, if any. */
export type NewlineNote = 'original-only' | 'changed-only' | null
export interface DiffResult {
  rows: Row[]
  added: number
  removed: number
  newline: NewlineNote
}

function splitLines(text: string): { lines: string[]; finalNewline: boolean } {
  const lf = text.replace(/\r\n/g, '\n')
  const finalNewline = lf.endsWith('\n')
  const body = finalNewline ? lf.slice(0, -1) : lf
  return { lines: body === '' && !finalNewline ? [] : body.split('\n'), finalNewline }
}

/** Side-by-side rows: runs of removed lines directly followed by added lines pair up as `changed`. */
export function diffTexts(
  original: string,
  changed: string,
  opts: { ignoreWhitespace: boolean },
): DiffResult {
  const a = splitLines(original)
  const b = splitLines(changed)
  const newline: NewlineNote =
    a.finalNewline === b.finalNewline ? null : a.finalNewline ? 'original-only' : 'changed-only'
  const rows: Row[] = []
  let li = 0
  let ri = 0
  let removedRun: Side[] = []

  const side = (lines: string[], i: number): Side => ({ line: i + 1, text: lines[i] ?? '' })
  const flush = () => {
    for (const left of removedRun) rows.push({ kind: 'removed', left, right: null })
    removedRun = []
  }

  // Every line gets a terminator so jsdiff never sees "x" and "x\n" as different lines.
  const terminated = (lines: string[]) => lines.map((l) => l + '\n').join('')
  for (const part of diffLines(terminated(a.lines), terminated(b.lines), {
    ignoreWhitespace: opts.ignoreWhitespace,
  })) {
    const count = part.count
    if (part.removed) {
      for (let k = 0; k < count; k++) removedRun.push(side(a.lines, li++))
    } else if (part.added) {
      for (let k = 0; k < count; k++) {
        const right = side(b.lines, ri++)
        const left = removedRun.shift()
        if (left) rows.push(pairChanged(left, right))
        else rows.push({ kind: 'added', left: null, right })
      }
      flush()
    } else {
      flush()
      for (let k = 0; k < count; k++) {
        rows.push({ kind: 'same', left: side(a.lines, li++), right: side(b.lines, ri++) })
      }
    }
  }
  flush()

  let added = 0
  let removed = 0
  for (const r of rows) {
    if (r.kind === 'added' || r.kind === 'changed') added++
    if (r.kind === 'removed' || r.kind === 'changed') removed++
  }
  return { rows, added, removed, newline }
}

function pairChanged(left: Side, right: Side): Row {
  const parts = diffWordsWithSpace(left.text, right.text)
  return {
    kind: 'changed',
    left: { ...left, segments: parts.filter((p) => !p.added).map((p) => ({ text: p.value, changed: p.removed })) },
    right: { ...right, segments: parts.filter((p) => !p.removed).map((p) => ({ text: p.value, changed: p.added })) },
  }
}
