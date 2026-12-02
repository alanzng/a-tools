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

/** Side-by-side rows; a removed line and a similar added line in the same block pair up as `changed`. */
export function diffTexts(
  original: string,
  changed: string,
  opts: { ignoreWhitespace: boolean },
): Result<DiffResult> {
  const deadline = performance.now() + TIME_BUDGET_MS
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

  // Lines are compared by key; each column still shows its own side's text. Every key gets a
  // terminator so jsdiff never sees "x" and "x\n" as different lines.
  const key = opts.ignoreWhitespace ? (l: string) => l.replace(/\s+/g, '') : (l: string) => l
  const keyed = (lines: string[]) => lines.map((l) => key(l) + '\n').join('')
  const parts = diffLines(keyed(a.lines), keyed(b.lines), { timeout: TIME_BUDGET_MS })
  if (!parts) return err(TOO_DIFFERENT)
  for (const part of parts) {
    const count = part.count
    if (part.removed) {
      for (let k = 0; k < count; k++) removedRun.push(side(a.lines, li++))
    } else if (part.added) {
      const addedRun: Side[] = []
      for (let k = 0; k < count; k++) addedRun.push(side(b.lines, ri++))
      rows.push(...alignBlock(removedRun, addedRun, deadline))
      removedRun = []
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
  return ok({ rows, added, removed, newline })
}

type WordParts = NonNullable<ReturnType<typeof diffWordsWithSpace>>

/** Diffing must never freeze the page: past this, give up (lines) or skip word detail (words). */
const TIME_BUDGET_MS = 1000
const TOO_DIFFERENT = 'The texts are too different to compare quickly. Try Normalize JSON, or compare smaller parts.'

/** Word diff within what is left of the time budget; undefined when out of time. */
function wordDiff(a: string, b: string, deadline: number): WordParts | undefined {
  const left = deadline - performance.now()
  if (left <= 0) return undefined
  return diffWordsWithSpace(a, b, { timeout: left })
}

/** Share of the two lines' characters left unchanged by a word diff, from 0 to 1. */
function similarity(parts: WordParts, a: string, b: string): number {
  if (a.length + b.length === 0) return 1
  const common = parts.reduce((n, p) => (p.added || p.removed ? n : n + p.value.length), 0)
  return (2 * common) / (a.length + b.length)
}

/** Lines at least this similar are shown as one edited line; others as a removal and an addition. */
const PAIR_THRESHOLD = 0.5
/** Above this many line comparisons per block, pair by position instead (keeps huge blocks fast). */
const MAX_COMPARISONS = 10_000

/**
 * Lines a block removed and lines it added. Each removed line pairs with the next added line
 * similar enough to it; added lines skipped on the way, and removed lines with no match, stand alone.
 */
function alignBlock(removed: Side[], added: Side[], deadline: number): Row[] {
  const rows: Row[] = []
  if (removed.length * added.length > MAX_COMPARISONS) {
    const n = Math.max(removed.length, added.length)
    for (let i = 0; i < n; i++) {
      const left = removed[i]
      const right = added[i]
      if (left && right) rows.push(pairChanged(left, right, wordDiff(left.text, right.text, deadline)))
      else if (left) rows.push({ kind: 'removed', left, right: null })
      else if (right) rows.push({ kind: 'added', left: null, right })
    }
    return rows
  }
  let next = 0
  for (const left of removed) {
    let match = -1
    let parts: WordParts = []
    for (let k = next; k < added.length; k++) {
      const right = added[k] as Side
      // Kept characters can't exceed the shorter line, so a much longer line can't be similar enough.
      const [short, long] = [left.text.length, right.text.length].sort((x, y) => x - y) as [number, number]
      if (long > 3 * short) continue
      const p = wordDiff(left.text, right.text, deadline)
      if (p && similarity(p, left.text, right.text) >= PAIR_THRESHOLD) {
        match = k
        parts = p
        break
      }
    }
    if (match === -1) {
      rows.push({ kind: 'removed', left, right: null })
      continue
    }
    for (; next < match; next++) rows.push({ kind: 'added', left: null, right: added[next] as Side })
    rows.push(pairChanged(left, added[match] as Side, parts))
    next = match + 1
  }
  for (; next < added.length; next++) rows.push({ kind: 'added', left: null, right: added[next] as Side })
  return rows
}

/** Without word detail (out of time), the whole line is marked as changed. */
function pairChanged(left: Side, right: Side, parts: WordParts | undefined): Row {
  if (!parts) {
    return {
      kind: 'changed',
      left: { ...left, segments: [{ text: left.text, changed: true }] },
      right: { ...right, segments: [{ text: right.text, changed: true }] },
    }
  }
  return {
    kind: 'changed',
    left: { ...left, segments: parts.filter((p) => !p.added).map((p) => ({ text: p.value, changed: p.removed })) },
    right: { ...right, segments: parts.filter((p) => !p.removed).map((p) => ({ text: p.value, changed: p.added })) },
  }
}
