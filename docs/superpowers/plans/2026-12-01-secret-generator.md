# Secret Generator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Secret Generator" tool that makes strong random API keys and secrets. The user picks which character types to mix and types the length.

**Architecture:** This is one new tool folder, `src/tools/secret-generator/`, scaffolded by `npm run new-tool`. `logic.ts` is pure. It builds the alphabet, picks each character with unbiased rejection sampling over `crypto.getRandomValues`, guarantees one character from each selected set, and reports entropy. `Tool.tsx` mirrors the UUID generator: an options row, a Regenerate button, and a `TextOutput`. Options persist through `useToolOption`. Secrets live only in `useState`.

**Tech Stack:** React 19, TypeScript (strict, `noUncheckedIndexedAccess`), Vitest + Testing Library, `@/kit`.

**Spec:** `docs/superpowers/specs/2026-12-01-secret-generator-design.md`

## Global Constraints

- No edits outside `src/tools/secret-generator/` except the spec and plan docs. No new dependencies.
- The tool imports only from `@/kit`, `./…` and `lucide-react`.
- Randomness comes only from `crypto.getRandomValues`. Never use `Math.random` or `crypto.randomUUID`.
- Generated secrets are never persisted or logged. Only options go through `useToolOption`.
- Length is 8–256, default 32. Count is 1–20, default 1.
- All four sets are on by default. Exclude look-alikes is off by default.
- Character sets:
  - upper: `ABCDEFGHIJKLMNOPQRSTUVWXYZ`
  - lower: `abcdefghijklmnopqrstuvwxyz`
  - digits: `0123456789`
  - symbols: ``!@#$%^&*()-_=+[]{};:,.<>?/~``
- Look-alikes are `0 O 1 l I`.
- Entropy is `length × log2(alphabet size)`. The labels are: < 64 `weak`, < 80 `fair`, < 128 `strong`, ≥ 128 `very strong`.
- The descriptor is slug `secret-generator`, name `Secret Generator`, category `generators`, icon `KeyRound`. Keywords: `secret`, `api key`, `key`, `password`, `token`, `random`, `generate`, `strong`.
- `npm run verify` passes before the work is called done.

## Review Focus

1. **Every character type unticked.** The user should see an inline error ("Select at least one character type."), an empty output and no crash. *(Task 1 logic test, Task 2 UI test)*
2. **Shortest key with every set ticked (length 8, 4 sets).** Every key must still contain one character from each set. *(Task 1: repeated-run test)*
3. **Exclude look-alikes with only digits ticked.** The alphabet shrinks to 8 digits, keys still generate, and none of `0 O 1 l I` appear. *(Task 1)*
4. **Output pasted into a shell or `.env`.** No key ever contains a quote, a backslash or whitespace. *(Task 1: charset test)*
5. **Corrupted saved options in localStorage** (for example `length: "abc"` or `upper: 5`). The tool should fall back to the defaults, not crash. *(Task 2)*

---

### Task 1: Branch, scaffold, and pure logic

**Files:**
- Create (via generator): `src/tools/secret-generator/{index.ts,Tool.tsx,logic.ts,logic.test.ts,Tool.test.tsx}`
- Commit: `docs/superpowers/specs/2026-12-01-secret-generator-design.md`, `docs/superpowers/plans/2026-12-01-secret-generator.md`

**Interfaces:**
- Produces (in `logic.ts`):
  - `export type CharSet = 'upper' | 'lower' | 'digits' | 'symbols'`
  - `export const CHAR_SETS: Record<CharSet, string>` holds the exact strings from Global Constraints.
  - `export interface SecretOptions { sets: CharSet[]; length: number; excludeLookAlikes: boolean }`
  - `export function clampLength(n: number): number`: range 8–256, floors the value, NaN → 32.
  - `export function clampCount(n: number): number`: range 1–20, floors the value, NaN → 1.
  - `export function randomIndex(n: number, nextByte: () => number): number`: unbiased, for 1 ≤ n ≤ 256.
  - `export function generateSecrets(opts: SecretOptions, count: number, nextByte?: () => number): Result<string[]>`
  - `export function entropyBits(opts: SecretOptions): number`: 0 when no set is selected.
  - `export function strengthLabel(bits: number): 'weak' | 'fair' | 'strong' | 'very strong'`

- [ ] **Step 1: Branch from main and scaffold.** Leave the uncommitted ip-lookup files alone. They stay as untracked files and move with you.

```bash
git switch main && git pull --ff-only && git switch -c feat/secret-generator
npm run new-tool secret-generator
```
Expected: five files appear in `src/tools/secret-generator/`. Fill `index.ts` with the descriptor from Global Constraints. Add the description "Generate strong random API keys and secrets."

- [ ] **Step 2: Write failing tests in `logic.test.ts`**

```ts
const ALL: CharSet[] = ['upper', 'lower', 'digits', 'symbols']
const base = { sets: ALL, length: 32, excludeLookAlikes: false }

it('generates count keys of the requested length', ...)            // generateSecrets(base, 5) → ok, 5 keys, each length 32, all distinct
it('uses only characters from the selected sets', ...)             // sets ['digits'] → every key matches /^[0-9]+$/
it('contains one character of every selected set, even at length 8', ...)
  // loop 200×: generateSecrets({sets: ALL, length: 8, ...}, 1); key has [A-Z], [a-z], [0-9] and a CHAR_SETS.symbols char
it('never emits quotes, backslash or whitespace', ...)             // 50 keys of length 256: none match /['"`\\\s]/
it('drops look-alikes when asked', ...)                            // sets ['digits'], exclude on: 50 keys length 64 have no 0 or 1; sets ['upper','lower'] exclude on: no O, l, I
it('errors when no set is selected', ...)                          // sets [] → { ok: false, error: { message: 'Select at least one character type.' } }
it('errors when length is shorter than the number of sets', ...)   // length 3 with ALL → ok false, message 'Length must be at least 4.'
it('works without crypto.randomUUID', ...)                         // same stubGlobal pattern as uuid-generator/logic.test.ts
it('randomIndex rejects bytes that would bias the result', ...)
  // n = 89 → limit 178 (256 - 256 % 89). bytes [255, 200, 5] → returns 5 after consuming all three
  // bytes [177] → 177 % 89 = 88
it('reports entropy as length × log2(alphabet)', ...)
  // {sets:['upper','lower','digits'], length 32} → Math.floor(entropyBits(..)) === 190
  // ALL, length 32 → alphabet 89 → Math.floor(..) === 207
  // sets [] → 0
it('labels strength at 64 / 80 / 128', ...)  // 63.9 weak, 64 fair, 79.9 fair, 80 strong, 127.9 strong, 128 very strong
it('clamps length and count', ...)           // clampLength(3)=8, (999)=256, (NaN)=32, (40.7)=40; clampCount(0)=1, (50)=20, (NaN)=1
```

- [ ] **Step 3: Run the tests and confirm they fail**

Run: `npx vitest run src/tools/secret-generator/logic.test.ts`
Expected: FAIL, because the exports are missing.

- [ ] **Step 4: Implement `logic.ts`**

The default `nextByte` reads from a `Uint8Array` buffer that is refilled through `crypto.getRandomValues`. Do not use `crypto.randomUUID`.

`randomIndex`:
```ts
const limit = 256 - (256 % n)
let b: number
do b = nextByte() while (b >= limit)
return b % n
```

`generateSecrets`:
1. Clamp `count`, and dedupe `sets`.
2. If the clamped `sets` list is empty, return `err('Select at least one character type.')`.
3. If `length < sets.length`, return `err(\`Length must be at least ${sets.length}.\`)`.
4. Build each set's pool, removing `0O1lI` when `excludeLookAlikes` is on. The alphabet is the concatenation of the pools.
5. For each key, take one `randomIndex` character from each pool. Fill up to `length` from the alphabet. Then Fisher–Yates shuffle, with `j = randomIndex(i + 1, nextByte)` going from the end down.

`generateSecrets` does not clamp length. It trusts the caller. The UI clamps first.

`entropyBits` uses the same pool-building step, so look-alike exclusion lowers the bits.

- [ ] **Step 5: Run the tests and confirm they pass**

Run: `npx vitest run src/tools/secret-generator/logic.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add docs/superpowers/specs/2026-12-01-secret-generator-design.md docs/superpowers/plans/2026-12-01-secret-generator.md src/tools/secret-generator/index.ts src/tools/secret-generator/logic.ts src/tools/secret-generator/logic.test.ts
git commit -m "feat(secret-generator): unbiased secret generation logic"
```

---

### Task 2: Tool UI

**Files:**
- Modify: `src/tools/secret-generator/Tool.tsx`, `src/tools/secret-generator/Tool.test.tsx`

**Interfaces:**
- Consumes: `generateSecrets`, `entropyBits`, `strengthLabel`, `clampLength`, `clampCount` and `CharSet` from Task 1. From `@/kit`: `ToolPage`, `OptionToggle`, `OptionNumber`, `TextOutput`, `ErrorNote`, `Button`, `useToolOption`.

- [ ] **Step 1: Write a failing smoke test in `Tool.test.tsx`** using `userEvent`, following the pattern in `uuid-generator/Tool.test.tsx`:

```ts
it('generates on open, regenerates, and reacts to options', async () => {
  // out = (getByLabelText('Secrets') as HTMLTextAreaElement).value
  // on open: out has length 32; Regenerate button has focus
  // click Regenerate → out changes
  // click switch 'Symbols' off → out matches /^[A-Za-z0-9]+$/
  // clear 'Length', type '64' → out length 64
  // clear 'Count', type '3' → out.split('\n') length 3
  // text /\d+ bits · (weak|fair|strong|very strong)/ is visible
})
it('shows an error and empty output when every type is off', async () => {
  // turn off A-Z, a-z, 0-9, Symbols → getByRole('alert') has 'Select at least one character type.'; out === ''
})
it('falls back to defaults when saved options are corrupt', () => {
  // localStorage.setItem for the length and upper keys with bad values ("abc", 5), using the key format from src/kit/prefs.ts → render → out length 32, no crash
})
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `npx vitest run src/tools/secret-generator/Tool.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `Tool.tsx`**

- Options stored with `useToolOption<unknown>` (keys and defaults):
  - `upper`, `lower`, `digits`, `symbols`: default `true`
  - `lookAlikes`: default `false`
  - `length`: default `32`
  - `count`: default `1`
- Each stored value is validated the same way the UUID tool does it:
  - A boolean option uses the stored value only if `typeof === 'boolean'`, otherwise its default.
  - A number option goes through `clampLength` / `clampCount` if `typeof === 'number'`, otherwise its default.
- Toggle labels: `A-Z`, `a-z`, `0-9`, `Symbols`, `Exclude look-alikes`. Number labels: `Length` (min 8, max 256) and `Count` (min 1, max 20). A `Regenerate` button with `autoFocus`.
- Keep the `Result` in `useState`. Any option change regenerates immediately.
- Strength line: `` `${Math.floor(bits)} bits · ${label}` `` in `text-muted-foreground`. Hide it when no set is selected.
- Output: `<TextOutput label="Secrets" value={ok ? keys.join('\n') : ''} rows={...} />`, with rows computed the way the UUID tool does. Render `<ErrorNote error={...} />` when the result is not ok.

- [ ] **Step 4: Run the tests and the full verify**

Run: `npx vitest run src/tools/secret-generator && npm run verify`
Expected: all tests PASS. Lint, build and `check-dist` pass. Only the accepted >500 kB entry-chunk warning should appear.

- [ ] **Step 5: Check it in a browser.** Run `npm run build && npm run preview`, open `/secret-generator`, and check both themes. The options row should wrap cleanly at narrow widths.

- [ ] **Step 6: Commit**

```bash
git add src/tools/secret-generator/Tool.tsx src/tools/secret-generator/Tool.test.tsx
git commit -m "feat(secret-generator): tool UI with character toggles and strength"
```
