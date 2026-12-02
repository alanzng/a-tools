# JWT `sub` Copy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the payload's `sub` as a plain value with a Copy button directly under the Status line of the JWT decoder.

**Architecture:** A pure `subjectClaim(payload)` in the tool's `logic.ts` picks the copyable value; `Tool.tsx` renders one row with the kit `CopyButton`. Nothing outside `src/tools/jwt-decoder/` changes.

**Tech Stack:** React 19, TypeScript (strict), Tailwind v4 tokens, Vitest + Testing Library + user-event.

**Spec:** `docs/superpowers/specs/2026-12-02-jwt-sub-copy-design.md`

## Global Constraints

- Only files in `src/tools/jwt-decoder/` change. Tool imports only from `@/kit`, `./…` and npm packages.
- Colours via tokens only (`text-muted-foreground`, `text-foreground`); no hard-coded colours.
- Copy writes the bare value: no surrounding quotes.
- No row when there is nothing sensible to copy.
- `npm run verify` passes before calling it done.

## Review Focus

1. Numeric `sub` beyond `Number.MAX_SAFE_INTEGER` (e.g. `12345678901234567890`): `JSON.parse` has already lost digits, so copying `String(n)` would copy a wrong ID. Expected: no row rather than a wrong value. (Task 1 test.)
2. Empty-string `sub`: nothing to copy; `CopyButton` would render disabled. Expected: no row. (Task 1 test.)
3. Very long `sub` (URL-like or a 200-char ID): must wrap, not push the Copy button off-screen. Expected: value wraps (`[overflow-wrap:anywhere]`, `min-w-0`). Checked in the browser (Task 2, Step 6).
4. Two "Copy" buttons with the same name confuse screen readers and tests. Expected: the row's button is reachable as "Copy sub". (Task 2 test.)
5. Token switched to one without `sub` after one with it: the row must disappear, not show the stale value. (Task 2 test.)

---

### Task 1: `subjectClaim` in logic

**Files:**
- Modify: `src/tools/jwt-decoder/logic.ts` (append export)
- Test: `src/tools/jwt-decoder/logic.test.ts` (new `describe('subjectClaim')`)

**Interfaces:**
- Produces: `export function subjectClaim(payload: unknown): string | undefined`

- [ ] **Step 1: Write the failing tests**

```ts
describe('subjectClaim', () => {
  it.each([
    [{ sub: '19575434' }, '19575434'],
    [{ sub: 'user|abc' }, 'user|abc'],
    [{ sub: 'Nguyễn 東京' }, 'Nguyễn 東京'],
    [{ sub: 42 }, '42'],
  ])('returns %j as %s', (payload, expected) => expect(subjectClaim(payload)).toBe(expected))

  it.each([
    {},
    { sub: '' },
    { sub: null },
    { sub: true },
    { sub: ['a'] },
    { sub: { id: 1 } },
    { sub: 12345678901234567890 },
    { sub: 1.5 },
    null,
    'sub',
    ['sub'],
  ])('returns undefined for %j', (payload) => expect(subjectClaim(payload)).toBeUndefined())
})
```

Add `subjectClaim` to the import from `./logic`.

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run src/tools/jwt-decoder/logic.test.ts`
Expected: FAIL, `subjectClaim` is not exported.

- [ ] **Step 3: Implement `subjectClaim(payload: unknown): string | undefined` in `logic.ts`**

Non-null, non-array object only. Non-empty string → as-is. Number → `String(n)` only when `Number.isSafeInteger(n)` (larger or fractional numbers may not round-trip, so no row). Everything else → `undefined`.

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run src/tools/jwt-decoder/logic.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/jwt-decoder/logic.ts src/tools/jwt-decoder/logic.test.ts
git commit -m "feat(jwt-decoder): subjectClaim picks a copyable sub"
```

### Task 2: `sub` row in the Tool

**Files:**
- Modify: `src/tools/jwt-decoder/Tool.tsx` (Status block, ~lines 33-38)
- Test: `src/tools/jwt-decoder/Tool.test.tsx`

**Interfaces:**
- Consumes: `subjectClaim(payload: unknown): string | undefined` from Task 1; `CopyButton({ value, label })` from `@/kit` (renders a `Button` whose text is `label`, flashes "Copied").

- [ ] **Step 1: Write the failing tests**

Existing `T` has `"sub":"1234567890"`.

```tsx
it('copies the bare sub with one click', async () => {
  const user = userEvent.setup()
  render(<Tool />)
  await user.click(screen.getByLabelText('Token'))
  await user.paste(T)
  await user.click(screen.getByRole('button', { name: 'Copy sub' }))
  expect(await navigator.clipboard.readText()).toBe('1234567890')
})

it('hides the sub row when the token has no sub', async () => {
  const user = userEvent.setup()
  const p = btoa('{"name":"x"}').replace(/=+$/, '')
  render(<Tool />)
  await user.click(screen.getByLabelText('Token'))
  await user.paste(T)
  expect(screen.getByRole('button', { name: 'Copy sub' })).toBeInTheDocument()
  await user.clear(screen.getByLabelText('Token'))
  await user.paste(`eyJhbGciOiJub25lIn0.${p}.`)
  expect(screen.queryByRole('button', { name: 'Copy sub' })).not.toBeInTheDocument()
})
```

- [ ] **Step 2: Run and see it fail**

Run: `npx vitest run src/tools/jwt-decoder/Tool.test.tsx`
Expected: the two new tests FAIL (no "Copy sub" button).

- [ ] **Step 3: Render the row in `Tool.tsx`**

`const sub = decoded ? subjectClaim(decoded.payload) : undefined`. Wrap the Status line and the new row in one `flex flex-col gap-1` so both sit above Header. Row: `flex items-center gap-2 text-sm`; label `sub` in `text-xs font-semibold text-muted-foreground` (matches "Status"); value in `min-w-0 font-mono text-foreground [overflow-wrap:anywhere]`; then `<CopyButton value={sub} label="Copy sub" />`. Render only when `sub !== undefined`.

(Visible text "Copy sub" is the accessible name; it is short and unambiguous next to the panel "Copy" buttons.)

- [ ] **Step 4: Run and see it pass**

Run: `npx vitest run src/tools/jwt-decoder/`
Expected: PASS, including the four existing Tool tests.

- [ ] **Step 5: Full verify**

Run: `npm run verify`
Expected: lint, tests, build and `check-dist` all pass.

- [ ] **Step 6: Look in a real browser, both themes**

Run: `npm run build && npm run preview`. Paste a token with a normal `sub`, one with a ~200-char `sub`, and one without `sub`. Check: row sits under Status, long value wraps with the button still visible, no row for the third, Copy flashes "Copied". Toggle light theme and repeat a glance.

- [ ] **Step 7: Commit**

```bash
git add src/tools/jwt-decoder/Tool.tsx src/tools/jwt-decoder/Tool.test.tsx
git commit -m "feat(jwt-decoder): one-click copy of sub under Status"
```
