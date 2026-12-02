# JSON Formatter Auto-Unescape Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The JSON Formatter formats stringified JSON pasted from logs (`{\"a\":1}`, `"{\"a\":1}"`, `{\\\"a\\\":1}`) and notes that it unescaped it.

**Architecture:** A pure wrapper `formatEscapedJson` in the tool's `logic.ts` peels up to 3 string-literal layers off the input, and only when the input isn't already formattable JSON (or is a top-level string). It then hands the result to the existing kit `formatJson`. `Tool.tsx` calls the wrapper and shows a muted note when layers were removed.

**Tech Stack:** TypeScript, React 19, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-02-json-unescape-design.md`

## Global Constraints

- Every change stays inside `src/tools/json-formatter/`. Nothing moves to the kit.
- Never `JSON.parse` the document. `JSON.parse` is used only on a string literal, to decode it.
- At most 3 layers are removed.
- A decoded layer is accepted only if, after trimming, it starts with `{` or `[`.
- If nothing works, report the original input's error and position, unchanged.
- Note text: `Unescaped from a JSON string`, using the token class `text-muted-foreground`. Hard-coded colours are not allowed.
- Never log or persist input.
- `npm run verify` must pass.

## Review Focus

1. Escaped JSON copied across several lines, with real newlines between tokens: `{\n  \"a\": 1\n}`. It should still unescape. A raw newline is illegal inside a string literal, so each raw `\n`, `\r` and `\t` must be escaped before decoding. (Test in Task 1.)
2. Leading or trailing whitespace, or a trailing newline from a log copy, around escaped input. It should still unescape. (Test in Task 1.)
3. A valid top-level string that isn't JSON (`"hello"`, `"42"`, `"{oops"`). The output should be the same as today and show no note. (Test in Task 1.)
4. Broken escaped input (`{\"a\":}`). The error should match today's error for that exact input: same message, same line and column. (Test in Task 1.)
5. Minify mode with escaped input. The output should be minified and the note should still show. (Test in Task 2.)

---

### Task 1: `formatEscapedJson` logic

**Files:**
- Modify: `src/tools/json-formatter/logic.ts` (currently only re-exports `formatJson` and `JsonStyle` from `@/kit`)
- Test: `src/tools/json-formatter/logic.test.ts` (append)

**Interfaces:**
- Consumes: `formatJson(input: string, style: JsonStyle): Result<string>` from `@/kit`
- Produces: `export function formatEscapedJson(input: string, style: JsonStyle): { result: Result<string>; layers: number }`. `layers` is the number of string layers removed (0 to 3).

- [ ] **Step 1: Write the failing tests** (append to `logic.test.ts`, import `formatEscapedJson` and `formatJson`)

```ts
const fmt = (s: string) => formatEscapedJson(s, 'minify')
it('unescapes bare escaped JSON', () =>
  expect(fmt('{\\"hello\\":[\\"world\\"]}')).toEqual({ result: ok('{"hello":["world"]}'), layers: 1 }))
it('unescapes a quoted JSON string', () =>
  expect(fmt('"{\\"a\\":1}"')).toEqual({ result: ok('{"a":1}'), layers: 1 }))
it('unescapes several layers', () =>
  expect(fmt('{\\\\\\"a\\\\\\":1}')).toEqual({ result: ok('{"a":1}'), layers: 2 }))
it('stops after 3 layers', () => {
  // 4 layers: escape {"a":1} four times
  let s = '{"a":1}'
  for (let k = 0; k < 4; k++) s = JSON.stringify(s).slice(1, -1)
  expect(fmt(s).layers).toBe(0)
  expect(fmt(s).result.ok).toBe(false)
})
it('decodes non-ASCII and \\u escapes, keeps big numbers', () =>
  expect(fmt('{\\"n\\":12345678901234567890,\\"s\\":\\"\\\\u00e9 🚀\\"}')).toEqual({
    result: ok('{"n":12345678901234567890,"s":"\\u00e9 🚀"}'),
    layers: 1,
  }))
it('handles surrounding whitespace and raw newlines between tokens', () => {
  expect(fmt('  {\\"a\\":1}\n')).toEqual({ result: ok('{"a":1}'), layers: 1 })
  expect(fmt('{\n  \\"a\\": 1\n}')).toEqual({ result: ok('{"a":1}'), layers: 1 })
})
it('leaves valid JSON and non-JSON strings alone', () => {
  for (const v of ['{"a":1}', '"hello"', '"42"', '"{oops"', '1'])
    expect(fmt(v)).toEqual({ result: formatJson(v, 'minify'), layers: 0 })
})
it('reports the original error for broken escaped input', () =>
  expect(fmt('{\\"a\\":}')).toEqual({ result: formatJson('{\\"a\\":}', 'minify'), layers: 0 }))
it('gives empty output for empty input', () =>
  expect(fmt('')).toEqual({ result: ok(''), layers: 0 }))
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `npx vitest run src/tools/json-formatter/logic.test.ts`
Expected: FAIL with "formatEscapedJson is not a function" (or a missing export).

- [ ] **Step 3: Implement `formatEscapedJson` in `logic.ts`**

Algorithm:
1. Compute `original = formatJson(input, style)`. If it's ok and `input.trim()` doesn't start with `"`, return `{ result: original, layers: 0 }`.
2. Loop over `layer` from 1 to 3. Each pass calls a private `unescapeOnce(text): string | null`:
   - `t = text.trim()`.
   - If `t` is at least 2 characters long, starts with `"` and ends with `"`, use `literal = t`. Otherwise use `literal = '"' + t + '"'`.
   - Replace raw `\n`, `\r` and `\t` in `literal` with `\\n`, `\\r` and `\\t`.
   - Run `JSON.parse(literal)` inside try/catch. Return `null` on throw or when the result isn't a string.
   - Return the decoded string only if `decoded.trimStart()` starts with `{` or `[`. Otherwise return `null`.
3. Stop the loop on `null`. If `formatJson(text, style)` is ok, return `{ result: that, layers: layer }`.
4. Fall through to `{ result: original, layers: 0 }`.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npx vitest run src/tools/json-formatter/logic.test.ts`
Expected: PASS, including the existing `formatJson` tests.

- [ ] **Step 5: Commit**

```bash
git add src/tools/json-formatter/logic.ts src/tools/json-formatter/logic.test.ts
git commit -m "feat(json-formatter): unescape stringified JSON from logs"
```

### Task 2: Use it in the tool and show the note

**Files:**
- Modify: `src/tools/json-formatter/Tool.tsx`
- Test: `src/tools/json-formatter/Tool.test.tsx` (append)

**Interfaces:**
- Consumes: `formatEscapedJson(input, style): { result: Result<string>; layers: number }` from `./logic`

- [ ] **Step 1: Write the failing test**

```ts
it('unescapes stringified JSON and says so', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('JSON'))
  await user.paste('{\\"hello\\":[\\"world\\"]}')
  expect(screen.getByRole('region', { name: 'Formatted' }).textContent).toBe(
    '{\n  "hello": [\n    "world"\n  ]\n}',
  )
  expect(screen.getByText('Unescaped from a JSON string')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
  await user.click(screen.getByRole('radio', { name: 'Minify' }))
  expect(screen.getByLabelText('Formatted')).toHaveValue('{"hello":["world"]}')
  expect(screen.getByText('Unescaped from a JSON string')).toBeInTheDocument()
  await user.clear(screen.getByLabelText('JSON'))
  await user.paste('{"a":1}')
  expect(screen.queryByText('Unescaped from a JSON string')).toBeNull()
})
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `npx vitest run src/tools/json-formatter/Tool.test.tsx`
Expected: FAIL (an error alert is shown and the note is missing).

- [ ] **Step 3: Update `Tool.tsx`**

- Replace `formatJson(deferred, style)` with `const { result, layers } = formatEscapedJson(deferred, style)`.
- Directly after `<OptionSelect …/>`, render `{layers > 0 && <p className="text-xs text-muted-foreground">Unescaped from a JSON string</p>}`.
- Drop the now-unused `formatJson` import. Keep the `JsonStyle` type import.

- [ ] **Step 4: Run the tests and full verify**

Run: `npm run verify`
Expected: lint, all tests, build and check-dist all pass.

- [ ] **Step 5: Check in the browser**

Run `npm run build && npm run preview`. Paste `{\"hello\":[\"world\"]}` and confirm the formatted output and the note in both the dark and light themes.

- [ ] **Step 6: Commit**

```bash
git add src/tools/json-formatter/Tool.tsx src/tools/json-formatter/Tool.test.tsx
git commit -m "feat(json-formatter): show note when input was unescaped"
```
