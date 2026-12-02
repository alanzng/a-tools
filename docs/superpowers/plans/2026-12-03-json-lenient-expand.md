# JSON Lenient Unescape and Nested Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The JSON Formatter repairs escaped JSON with a dropped backslash and always expands JSON stored in string values.

**Architecture:** Everything happens in `src/tools/json-formatter/logic.ts`. `formatEscapedJson` gains two repair passes after the existing strict attempts. A new `expandNested` scans the formatted text for string values and splices in their formatted content. `Tool.tsx` shows two new muted notes.

**Tech Stack:** TypeScript (strict, `noUncheckedIndexedAccess`), React 19, Vitest + Testing Library; `formatJson` from `@/kit`.

**Spec:** `docs/superpowers/specs/2026-12-03-json-lenient-expand-design.md`

## Global Constraints

- Edits only in `src/tools/json-formatter/` (`logic.ts`, `logic.test.ts`, `Tool.tsx`, `Tool.test.tsx`).
- `logic.ts` is pure and never throws. No `JSON.parse` on the document; `JSON.parse` only ever decodes a single string literal.
- Number tokens and string escapes stay exactly as written, in both the outer and the expanded JSON.
- The lenient repair never runs on input that formats as is or through strict unescaping.
- When nothing formats, the result is the original input's error and position.
- Note copy, exactly: `Unescaped from a JSON string` (existing), `Repaired escaping`, `Expanded JSON inside strings`.
- Expansion depth cap: 3. Repair order: `\\"` → `\"` first, then `\\"` → `\\\"`; every occurrence is rewritten.
- `npm run verify` must pass.

## Review Focus

1. **Big numbers inside expanded JSON** (`"{\"id\":12345678901234567890}"`) keep every digit. Test in Task 2.
2. **Input that no repair fixes** (`{"a":"x\\", }`) still reports the original error at the original position. Test in Task 1.
3. **Tab and 4-space styles**: expanded content is indented with the same characters as its line. Test in Task 2.
4. **A value string that merely starts with `{`** (`"{oops"`, `"[not json"`) is left alone, not mangled. Test in Task 2.
5. **Keys that hold JSON-like text** (`{"{\"k\":1}": 1}`) are never expanded. Test in Task 2.

---

### Task 1: Lenient repair in `formatEscapedJson`

**Files:**
- Modify: `src/tools/json-formatter/logic.ts`, `src/tools/json-formatter/logic.test.ts`

**Interfaces:**
- Produces:

```ts
export interface EscapedFormat { result: Result<string>; layers: number; repaired: boolean; expanded: number }
export function formatEscapedJson(input: string, style: JsonStyle): EscapedFormat
```

(`expanded` is always `0` until Task 2.)

- [ ] **Step 1: Update existing tests to the new shape and add failing repair tests**

The existing `formatEscapedJson` tests compare with `toEqual({ result, layers })`. Add `repaired: false, expanded: 0` to each. Then add:

```ts
it('repairs a dropped backslash inside escaped JSON', () =>
  expect(fmt('{\\"id\\": 101, \\"message\\": \\"Hello \\\\"World\\\\"\\\\nNew line\\"}')).toEqual({
    result: ok('{"id":101,"message":"Hello \\"World\\"\\nNew line"}'), layers: 1, repaired: true, expanded: 0,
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
  expect(r.result.ok).toBe(false)
  if (!r.result.ok) expect(r.result.error).toMatchObject({ line: 1, column: 12 })
})
```

The three inputs in the first two tests are the user's samples. Check that each test string decodes to exactly the sample text; the samples are in the spec's Intent section. If the column in the last test differs, use what `formatJson('{"a":"x\\", }', '2')` reports on its own, because the test pins "same as the original".

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run src/tools/json-formatter/logic.test.ts`
Expected: FAIL. The old-shape tests fail because `repaired` is missing, and the repair tests fail with `ok: false`.

- [ ] **Step 3: Implement**

Move the existing strict path (as is, then up to 3 unescape layers) into a private helper `tryStrict(text, style): { result: Result<string>; layers: number } | null`; it returns `null` when nothing formats. `formatEscapedJson`:
1. `tryStrict(input)`. On success, `repaired: false`.
2. Otherwise `tryStrict(input.replaceAll('\\\\"', '\\"'))`, which reads `\\"` as `\"`.
3. Otherwise `tryStrict(input.replaceAll('\\\\"', '\\\\\\"'))`, which reads `\\"` as `\\\"`.
4. Otherwise return `formatJson(input, style)` with `layers: 0, repaired: false`.

Steps 2 and 3 set `repaired: true` only when they succeed. Keep the existing rule that a valid top-level string still goes through unescaping.

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run src/tools/json-formatter`
Expected: PASS. `Tool.test.tsx` still passes, because it reads only `result` and `layers`.

- [ ] **Step 5: Commit**

```bash
git add src/tools/json-formatter/logic.ts src/tools/json-formatter/logic.test.ts
git commit -m "feat(json-formatter): repair dropped backslashes in escaped JSON"
```

---

### Task 2: `expandNested` and wiring

**Files:**
- Modify: `src/tools/json-formatter/logic.ts`, `src/tools/json-formatter/logic.test.ts`

**Interfaces:**
- Consumes: `formatEscapedJson` / `EscapedFormat` from Task 1.
- Produces: `export function expandNested(formatted: string, style: JsonStyle, depth?: number): { text: string; expanded: number }`. `depth` defaults to 1. `formatEscapedJson` sets `expanded` from it on every successful result.

- [ ] **Step 1: Write failing tests (`describe('expandNested')`)**

Use `const ex = (s: string, style: JsonStyle = '2') => expandNested(formatJson(s, style).ok ? (formatJson(s, style) as { value: string }).value : '', style)`, or a clearer equivalent that formats first.

- `expands a string value in an object`: `ex('{"p":"{\\"a\\":1}"}')` gives `{ text: '{\n  "p": {\n    "a": 1\n  }\n}', expanded: 1 }`.
- `expands inside arrays`: `ex('["[1,2]"]')` gives text `'[\n  [\n    1,\n    2\n  ]\n]'`.
- `expands two levels deep`: build the input with `JSON.stringify` twice: `inner = JSON.stringify({b: 1})`, `mid = JSON.stringify({a: inner})`, `doc = JSON.stringify({p: mid})`. Expect minify text `{"p":{"a":{"b":1}}}` and `expanded: 2`.
- `stops at depth 3`: nest four levels; the innermost stays a string.
- `indents with tabs and 4 spaces` (Review Focus 3): `ex('{"p":"{\\"a\\":1}"}', 'tab').text === '{\n\t"p": {\n\t\t"a": 1\n\t}\n}'`, and the analogous check with 4 spaces.
- `minify stays on one line`: `ex('{"p":"{\\"a\\":1}"}', 'minify').text === '{"p":{"a":1}}'`.
- `keeps big numbers` (Review Focus 1): `ex('{"p":"{\\"id\\":12345678901234567890}"}', 'minify').text === '{"p":{"id":12345678901234567890}}'`.
- `leaves non-JSON strings alone` (Review Focus 4): `"{oops"`, `"[not json"`, `"42"`, `"hello"` as values are unchanged, with `expanded: 0`.
- `never expands keys` (Review Focus 5): `ex('{"{\\"k\\":1}":1}')` is unchanged.
- `formatEscapedJson reports expansions`: `formatEscapedJson('{"p":"{\\"a\\":1}"}', 'minify')` equals `{ result: ok('{"p":{"a":1}}'), layers: 0, repaired: false, expanded: 1 }`. The user's input 2 (Task 1 test) now also has `expanded: 1` and result `ok('{"payload":{"status":"active","role":"admin"}}')`; update that test to assert both.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run src/tools/json-formatter/logic.test.ts`
Expected: FAIL, `expandNested` is not exported.

- [ ] **Step 3: Implement `expandNested`**

Scan `formatted` left to right:
- Find string tokens with the same rule as kit `jsonSegments`: from `"`, skip `\x` pairs up to the closing `"`.
- A token followed (after optional whitespace) by `:` is a key; copy it unchanged.
- For a value token, decode it with `JSON.parse(token)` and then `trim()`. If the result starts with `{` or `[`, run `formatJson(decoded, style)`. If that succeeds and `depth < 3`, recurse with `depth + 1` on the formatted text, otherwise use the formatted text as is.
- Splice the result in. For non-minify styles, prefix every line after the first with the leading whitespace (`/^[\t ]*/`) of the output line the token starts on.
- Count each splice, plus the counts from recursion.
- Skip a splice that would make the text longer than `2 ** 26` characters.

Call it in `formatEscapedJson` on every successful result.

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run src/tools/json-formatter`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/json-formatter/logic.ts src/tools/json-formatter/logic.test.ts
git commit -m "feat(json-formatter): expand JSON stored in string values"
```

---

### Task 3: Notes in the UI and verification

**Files:**
- Modify: `src/tools/json-formatter/Tool.tsx`, `src/tools/json-formatter/Tool.test.tsx`

**Interfaces:**
- Consumes: `EscapedFormat` (`repaired`, `expanded`) from Tasks 1–2.

- [ ] **Step 1: Write the failing test**

```ts
it('repairs and expands log JSON and says so', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('JSON'))
  await user.paste('{"payload":"{\\\\"status\\\\":\\\\"active\\\\"}"}')
  expect(screen.getByRole('region', { name: 'Formatted' }).textContent).toBe(
    '{\n  "payload": {\n    "status": "active"\n  }\n}',
  )
  expect(screen.getByText('Repaired escaping')).toBeInTheDocument()
  expect(screen.getByText('Expanded JSON inside strings')).toBeInTheDocument()
  await user.clear(screen.getByLabelText('JSON'))
  await user.paste('{"a":1}')
  expect(screen.queryByText('Repaired escaping')).toBeNull()
  expect(screen.queryByText('Expanded JSON inside strings')).toBeNull()
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/tools/json-formatter/Tool.test.tsx`
Expected: FAIL, unable to find "Repaired escaping".

- [ ] **Step 3: Implement**

Show each note where the existing note is, using the same `text-xs text-muted-foreground` paragraph:
- `Unescaped from a JSON string` when `layers > 0`;
- `Repaired escaping` when `repaired`;
- `Expanded JSON inside strings` when `expanded > 0`.

When more than one applies, put them in one row (`flex flex-wrap gap-x-3`).

- [ ] **Step 4: Run to verify it passes, then the full check**

Run: `npx vitest run src/tools/json-formatter && npm run verify`
Expected: PASS; `check-dist: OK`.

- [ ] **Step 5: Commit**

```bash
git add src/tools/json-formatter/Tool.tsx src/tools/json-formatter/Tool.test.tsx
git commit -m "feat(json-formatter): note repaired escaping and expanded strings"
```
