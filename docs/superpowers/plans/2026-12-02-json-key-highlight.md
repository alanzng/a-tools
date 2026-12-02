# JSON Key Highlighting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show keys in pretty-printed JSON output in the green accent, in json-formatter, jwt-decoder and ip-lookup.

**Architecture:** A pure `jsonSegments(text)` in `src/kit/json.ts` splits formatted JSON into key and non-key segments. A new kit component `JsonOutput` renders them in a read-only `<pre>` with the same frame, sizing and copy button as `TextOutput`. Tools swap `TextOutput` for `JsonOutput` where they show pretty JSON.

**Tech Stack:** React 19, TypeScript (strict), Tailwind v4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-02-json-key-highlight-design.md`

## Global Constraints

- Keys use `text-primary`; every other token keeps the inherited text colour. One accent only.
- Colours from tokens only. `--primary` on `--card` is already in `PAIRS` in `src/app/tokens.test.ts` (both themes), so no new contrast pair is needed. Confirm it is still there.
- No new dependency. Tools import only from `@/kit`.
- Above 200,000 characters `JsonOutput` renders plain text (no spans).
- Minified output in json-formatter stays a plain, wrapping `TextOutput`.
- `npm run verify` must pass before the work is called done.

## Review Focus

- Strings containing escaped quotes (`"a\"b": 1`): the key must stay one segment and the value must not be coloured. Covered in Task 1.
- A string value followed by `:` inside another string (`{"a": "x:y"}`): only `"a"` is a key. Covered in Task 1.
- Non-ASCII keys (`{"名前": 1}`, emoji): segments rebuild the exact text. Covered in Task 1.
- Empty value: `JsonOutput` with `value=""` renders an empty, still-labelled box and a disabled Copy. Covered in Task 2.
- Output over the 200,000-character limit: no spans, exact text. Covered in Task 2.

---

### Task 1: `jsonSegments`

**Files:**
- Modify: `src/kit/json.ts` (append)
- Test: `src/kit/json.test.ts` (append a `describe('jsonSegments')`)

**Interfaces:**
- Produces: `export interface JsonSegment { text: string; key: boolean }` and `export function jsonSegments(text: string): JsonSegment[]`. Joining all `text` fields always equals the input. Never throws.

- [ ] **Step 1: Write the failing tests**

```ts
describe('jsonSegments', () => {
  const keys = (t: string) => jsonSegments(t).filter((s) => s.key).map((s) => s.text)
  const joined = (t: string) => jsonSegments(t).map((s) => s.text).join('')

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
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run src/kit/json.test.ts`
Expected: FAIL, `jsonSegments` is not exported.

- [ ] **Step 3: Implement `jsonSegments(text: string): JsonSegment[]`**

A single linear scan. On `"`, find the closing quote while skipping `\`-escaped characters (an unterminated string runs to the end of the input). Then look past whitespace: if the next character is `:`, the string is a key. Merge adjacent non-key text into one segment, and emit no empty segments.

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run src/kit/json.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/kit/json.ts src/kit/json.test.ts
git commit -m "feat(kit): jsonSegments marks keys in formatted JSON"
```

### Task 2: `JsonOutput` component

**Files:**
- Modify: `src/kit/TextOutput.tsx` (add `JsonOutput` beside `TextOutput`)
- Test: `src/kit/kit.test.tsx` (append tests, add `JsonOutput` to the import)

**Interfaces:**
- Consumes: `jsonSegments` from Task 1 (`./json`); `multiLineField`, `rowsHeight`, `fieldText` from `./TextInput`; `CopyButton`.
- Produces: `export function JsonOutput(props: { label: string; value: string; rows?: number }): JSX.Element`, with `rows` defaulting to 10. It is exported through the existing `export * from './TextOutput'`.

Markup: the same outer frame and header as `TextOutput`, but the header label is a `<span id={labelId}>` because `<label>` can't point at a `<pre>`. The body is `<pre tabIndex={0} role="textbox" aria-readonly="true" aria-multiline="true" aria-labelledby={labelId}>`. Its styling: the `multiLineField` sizing/padding classes (min `rows` via `rowsHeight`, max 75dvh, `resize-y`, `flex-1`), plus `overflow-auto whitespace-pre`, and a focus-visible outline using `ring` tokens so keyboard focus shows. Keys render as `<span className="text-primary">`. When `value.length > 200_000`, render `value` as plain text.

- [ ] **Step 1: Write the failing tests**

```tsx
it('JsonOutput colours keys only and keeps the exact text', () => {
  const value = '{\n  "name": "Alice"\n}'
  render(<JsonOutput label="Formatted" value={value} />)
  const box = screen.getByRole('textbox', { name: 'Formatted' })
  expect(box).toHaveAttribute('aria-readonly', 'true')
  expect(box.textContent).toBe(value)
  expect([...box.querySelectorAll('.text-primary')].map((e) => e.textContent)).toEqual(['"name"'])
})

it('JsonOutput renders plain text above 200,000 characters', () => {
  const value = `{"k": "${'x'.repeat(200_000)}"}`
  render(<JsonOutput label="Big" value={value} />)
  const box = screen.getByRole('textbox', { name: 'Big' })
  expect(box.querySelector('.text-primary')).toBeNull()
  expect(box.textContent).toBe(value)
})

it('JsonOutput with empty value is labelled and Copy is disabled', () => {
  render(<JsonOutput label="Empty" value="" />)
  expect(screen.getByRole('textbox', { name: 'Empty' }).textContent).toBe('')
  expect(screen.getByRole('button', { name: /copy/i })).toBeDisabled()
})
```

(`CopyButton` already disables itself when `value === ''`.)

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run src/kit/kit.test.tsx`
Expected: FAIL, `JsonOutput` is not exported.

- [ ] **Step 3: Implement `JsonOutput` in `src/kit/TextOutput.tsx` as specified above**

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run src/kit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/kit/TextOutput.tsx src/kit/kit.test.tsx
git commit -m "feat(kit): JsonOutput shows formatted JSON with keys in the accent"
```

### Task 3: Use `JsonOutput` in the tools, update spec, verify

**Files:**
- Modify: `src/tools/json-formatter/Tool.tsx`, `src/tools/json-formatter/Tool.test.tsx`
- Modify: `src/tools/jwt-decoder/Tool.tsx` (Header, Payload), `src/tools/jwt-decoder/Tool.test.tsx:15-16`
- Modify: `src/tools/ip-lookup/Tool.tsx` (Raw JSON), `src/tools/ip-lookup/Tool.test.tsx:89`
- Modify: `docs/superpowers/specs/2026-12-01-a-tools-design.md:214`

**Interfaces:**
- Consumes: `JsonOutput` from Task 2 via `@/kit`.

- [ ] **Step 1: Update the tool tests first**

- json-formatter: the pretty case reads `screen.getByRole('textbox', { name: 'Formatted' }).textContent` and expects `'{\n  "a": 1\n}'`. The Minify case keeps `toHaveValue('{"a":1}')` (still a textarea). The error case expects `textContent` `''`.
- jwt-decoder and ip-lookup: replace the `as HTMLTextAreaElement).value` reads with `.textContent` on the same labels.

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run src/tools/json-formatter src/tools/jwt-decoder src/tools/ip-lookup`
Expected: FAIL (the outputs are still textareas).

- [ ] **Step 3: Swap the components**

- json-formatter: render `<TextOutput label="Formatted" … wrap />` when `style === 'minify'`, otherwise `<JsonOutput label="Formatted" value=… />`.
- jwt-decoder: Header (`rows={5}`) and Payload (`rows={8}`) become `JsonOutput`. Signature stays `TextOutput`.
- ip-lookup: Raw JSON (`rows={12}`) becomes `JsonOutput`.
- Drop the now-unused `wrap={false}` props and any unused imports.

- [ ] **Step 4: Update spec section 9, line 214**

Replace the "Follow-up, not v1" bullet with: "**Formatted JSON output** (json-formatter, jwt-decoder, ip-lookup) shows keys in the accent; other tokens use the normal text colour. See `2026-12-02-json-key-highlight-design.md`."

- [ ] **Step 5: Verify**

Run: `npm run verify`
Expected: lint and tests pass, the build succeeds, and `check-dist: OK`.

Then run `npm run build && npx vite preview`, open `/tools/json-formatter`, paste `{"name":"Alice","age":28,"skills":["SQL"]}`, and check both themes. Keys should be green and values default. Tab focuses the output with a visible ring. Copy copies the exact text.

- [ ] **Step 6: Commit**

```bash
git add src/tools docs/superpowers/specs/2026-12-01-a-tools-design.md
git commit -m "feat(tools): highlight JSON keys in formatter, JWT and IP lookup output"
```
