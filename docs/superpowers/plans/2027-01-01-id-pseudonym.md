# ID Pseudonym Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a tool that encrypts UUIDs to 32-hex IDs with a shared secret, and decrypts them back, one per line.

**Architecture:** `logic.ts` converts a block of text into one `Result` per line using Web Crypto and never rejects. `Tool.tsx` runs it on every change and renders only results that belong to the current input, secret and mode.

**Tech Stack:** React 19, TypeScript strict, Web Crypto, `@/kit`, Vitest with Testing Library. No new dependency.

**Spec:** `docs/superpowers/specs/2027-01-01-id-pseudonym-design.md`

## Global Constraints

- All product code stays in `src/tools/id-pseudonym/`; import only from `@/kit`, `./…` and npm packages.
- The secret and IDs are never stored, logged or sent. Only `mode` is a stored preference.
- Never name the original backend's functions, environment variables or fields in code, tests, copy or commits.
- Colours come from theme tokens only.
- Key = SHA-256 of the secret's UTF-8 bytes, untrimmed. One raw AES-256 block: no IV, no padding.
- Work on branch `feat/id-pseudonym`, not `main`.

## Review Focus

- A list pasted with indentation, blank lines or Windows line endings: rows stay aligned (Task 1).
- Every line is bad: output is truly empty, so Copy is disabled rather than copying line breaks (Task 2).
- The secret changes while older work is still running: the older result never appears (Task 2).
- IDs pasted in the wrong mode, e.g. a hyphenated UUID while decrypting: a clear error, not a wrong value (Task 1).
- A corrupt stored mode: falls back to Encrypt (Task 2).

---

### Task 1: Conversion logic

**Files:**
- Create: `src/tools/id-pseudonym/logic.ts`
- Test: `src/tools/id-pseudonym/logic.test.ts`

**Interfaces:**
- Consumes: `ok`, `err`, `Result` from `@/kit`.
- Produces:
  - `type Mode = 'encrypt' | 'decrypt'`
  - `cryptoAvailable(): boolean` (true when `crypto.subtle` is usable)
  - `convertLines(input: string, secret: string, mode: Mode): Promise<Array<Result<string>>>`: exactly one entry per input line; a blank line is `ok('')`; never rejects.

- [ ] **Step 1: Create the branch and scaffold**

Run: `git switch -c feat/id-pseudonym && npm run new-tool id-pseudonym`

Commit the spec and this plan first: `git add docs/superpowers && git commit -m "docs: add ID pseudonym design and plan"`.

- [ ] **Step 2: Replace `logic.test.ts` with failing tests**

```ts
import { afterEach, describe, expect, it, vi } from 'vitest'
import { err, ok } from '@/kit'
import { convertLines, cryptoAvailable } from './logic'

const SECRET = 'example-secret'
const PAIRS = [
  ['00112233-4455-6677-8899-aabbccddeeff', 'f843a3f063fa118cb8d431858aafbb79'],
  ['123e4567-e89b-42d3-a456-426614174000', '4986fb00147036a805f4da96b74d6d53'],
] as const
const [UUID, TOKEN] = PAIRS[0]

afterEach(() => vi.unstubAllGlobals())

describe('convertLines', () => {
  it.each(PAIRS)('matches the OpenSSL vector for %s both ways', async (uuid, token) => {
    expect(await convertLines(uuid, SECRET, 'encrypt')).toEqual([ok(token)])
    expect(await convertLines(token, SECRET, 'decrypt')).toEqual([ok(uuid)])
  })

  it('uses the UTF-8 bytes of a non-ASCII secret', async () => {
    expect(await convertLines(UUID, 'bí mật 🔑', 'encrypt')).toEqual([ok('11f6a38a71d912f0e2a8ee91edd4fc5d')])
  })

  it('does not trim the secret', async () => {
    expect(await convertLines(UUID, `${SECRET} `, 'encrypt')).not.toEqual([ok(TOKEN)])
  })

  it.each([
    UUID.toUpperCase(),
    UUID.replaceAll('-', ''),
    `{${UUID}}`,
    `urn:uuid:${UUID}`,
    `URN:UUID:${UUID}`,
  ])('accepts the UUID form %s', async (form) => {
    expect(await convertLines(form, SECRET, 'encrypt')).toEqual([ok(TOKEN)])
  })

  it('accepts an uppercase encrypted ID', async () => {
    expect(await convertLines(TOKEN.toUpperCase(), SECRET, 'decrypt')).toEqual([ok(UUID)])
  })

  it('keeps one result per line, with positions on bad lines', async () => {
    expect(await convertLines(`  ${UUID}\t\r\n\r\n  nope\r\n${UUID}\n`, SECRET, 'encrypt')).toEqual([
      ok(TOKEN),
      ok(''),
      err('Not a valid UUID', { line: 3, column: 3 }),
      ok(TOKEN),
      ok(''),
    ])
  })

  it.each([UUID, TOKEN.slice(1), `${TOKEN}00`, 'z'.repeat(32), 'é'])('rejects %s when decrypting', async (bad) => {
    expect(await convertLines(bad, SECRET, 'decrypt')).toEqual([
      err('Not an encrypted ID (expected 32 hex characters)', { line: 1, column: 1 }),
    ])
  })

  it.each([`{${UUID}`, UUID.slice(1), `${UUID}0`, UUID.replace('-', '')])('rejects %s when encrypting', async (bad) => {
    expect(await convertLines(bad, SECRET, 'encrypt')).toEqual([err('Not a valid UUID', { line: 1, column: 1 })])
  })

  it('returns an error instead of rejecting when Web Crypto is missing', async () => {
    vi.stubGlobal('crypto', {})
    expect(cryptoAvailable()).toBe(false)
    expect(await convertLines(UUID, SECRET, 'encrypt')).toEqual([
      err('Conversion failed', { line: 1, column: 1 }),
    ])
  })
})
```

- [ ] **Step 3: Run it and see it fail**

Run: `npx vitest run src/tools/id-pseudonym/logic.test.ts`
Expected: FAIL, `convertLines` is not exported.

- [ ] **Step 4: Implement `logic.ts`**

Split on `/\r?\n/`; the error column is the first non-space character, 1-based. Import the key once per call, not once per line. If key import or a block operation fails, each non-blank line gets `Conversion failed`.

Web Crypto has no raw block mode. This is the method, already checked against the vectors:

```ts
const IV = new Uint8Array(16)

/** One raw AES block: with a zero IV, the first CBC block equals plain AES. */
async function encryptBlock(key: CryptoKey, block: Uint8Array<ArrayBuffer>) {
  const out = await crypto.subtle.encrypt({ name: 'AES-CBC', iv: IV }, key, block)
  return new Uint8Array(out).slice(0, 16)
}

/** Appends a block that decrypts to sixteen 0x10 bytes (a full PKCS#7 pad), leaving exactly D(block). */
async function decryptBlock(key: CryptoKey, block: Uint8Array<ArrayBuffer>) {
  const both = new Uint8Array(32)
  both.set(block)
  both.set(await encryptBlock(key, block.map((b) => b ^ 0x10)), 16)
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: IV }, key, both))
}
```

- [ ] **Step 5: Run it and see it pass**

Run: `npx vitest run src/tools/id-pseudonym/logic.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit the logic only**

The scaffolded `Tool.tsx` still imports `transform`, so leave the other generated files uncommitted until Task 2.

```bash
git add src/tools/id-pseudonym/logic.ts src/tools/id-pseudonym/logic.test.ts
git commit -m "feat(id-pseudonym): convert UUIDs to encrypted IDs and back"
```

### Task 2: Tool page

**Files:**
- Modify (scaffolded): `src/tools/id-pseudonym/index.ts`, `src/tools/id-pseudonym/Tool.tsx`
- Test: `src/tools/id-pseudonym/Tool.test.tsx`

**Interfaces:**
- Consumes: `Mode`, `cryptoAvailable`, `convertLines` from Task 1; `Button`, `ErrorNote`, `OptionSelect`, `Panels`, `TextInput`, `TextOutput`, `ToolPage`, `fieldText`, `noGrammarCheck`, `useToolOption` from `@/kit`.
- Produces: the default-exported descriptor and component the registry loads.

- [ ] **Step 1: Fill in `index.ts`**

Name `ID Pseudonym`; description `Encrypt UUIDs to opaque IDs with a secret, or decrypt them back.`; category `crypto`; keywords `uuid, id, pseudonym, encrypt, decrypt, aes, secret, user id, anonymize`; icon `VenetianMask` from `lucide-react`.

- [ ] **Step 2: Replace `Tool.test.tsx` with failing tests**

Wrap the real logic so single tests can override it:

```tsx
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { ok, type Result } from '@/kit'
import Tool from './Tool'
import { convertLines, cryptoAvailable } from './logic'

vi.mock('./logic', async (original) => {
  const real = await original<typeof import('./logic')>()
  return { ...real, convertLines: vi.fn(real.convertLines), cryptoAvailable: vi.fn(real.cryptoAvailable) }
})

const UUID = '00112233-4455-6677-8899-aabbccddeeff'
const TOKEN = 'f843a3f063fa118cb8d431858aafbb79'
const SECRET = 'example-secret'

const secret = () => screen.getByLabelText('Secret')
const uuids = () => screen.getByLabelText('UUIDs, one per line')
const encrypted = () => screen.getByLabelText('Encrypted IDs')
const swap = () => screen.getByRole('button', { name: 'Swap' })

async function fill(ids: string, key = SECRET) {
  const user = userEvent.setup()
  render(<Tool />)
  if (key) {
    await user.click(secret())
    await user.paste(key)
  }
  await user.click(uuids())
  await user.paste(ids)
  return user
}

afterEach(() => vi.clearAllMocks())

it('encrypts as you type and starts in the IDs field', async () => {
  render(<Tool />)
  expect(uuids()).toHaveFocus()
  const user = userEvent.setup()
  await user.type(uuids(), UUID)
  await user.type(secret(), SECRET)
  await waitFor(() => expect(encrypted()).toHaveValue(TOKEN))
})

it('asks for the secret instead of using an empty one', async () => {
  await fill(UUID, '')
  expect(screen.getByText('Enter the secret to see results.')).toBeInTheDocument()
  expect(encrypted()).toHaveValue('')
  expect(convertLines).not.toHaveBeenCalled()
})

it('leaves a blank row for a bad line, reports it and blocks Swap', async () => {
  await fill(`${UUID}\nnope\n${UUID}\nbad`)
  await waitFor(() => expect(encrypted()).toHaveValue(`${TOKEN}\n\n${TOKEN}\n`))
  expect(screen.getByRole('alert')).toHaveTextContent('Line 2, column 1: Not a valid UUID (1 more bad line)')
  expect(swap()).toBeDisabled()
})

it('keeps the output empty when every line is bad', async () => {
  await fill('nope\nbad')
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(encrypted()).toHaveValue('')
})

it('swaps the result into the input and flips the mode', async () => {
  const user = await fill(UUID)
  await waitFor(() => expect(swap()).toBeEnabled())
  expect(screen.queryByText(/wrong secret/i)).not.toBeInTheDocument()
  await user.click(swap())
  expect(screen.getByRole('radio', { name: 'Decrypt' })).toBeChecked()
  expect(screen.getByLabelText('Encrypted IDs, one per line')).toHaveValue(TOKEN)
  await waitFor(() => expect(screen.getByLabelText('UUIDs')).toHaveValue(UUID))
  expect(screen.getByText(/wrong secret/i)).toBeInTheDocument()
})

it('masks the secret until Show is pressed', async () => {
  const user = await fill('')
  expect(secret()).toHaveAttribute('type', 'password')
  expect(secret()).toHaveAttribute('autocomplete', 'off')
  await user.click(screen.getByRole('button', { name: 'Show secret' }))
  expect(secret()).toHaveAttribute('type', 'text')
  await user.click(screen.getByRole('button', { name: 'Hide secret' }))
  expect(secret()).toHaveAttribute('type', 'password')
})

it('stores the mode but never the secret or IDs', async () => {
  const user = await fill(UUID)
  await waitFor(() => expect(swap()).toBeEnabled())
  await user.click(swap())
  const stored = JSON.stringify({ ...localStorage })
  expect(stored).toContain('decrypt')
  for (const text of [SECRET, UUID, TOKEN]) expect(stored).not.toContain(text)
})

it('hides old results at once and ignores ones that arrive late', async () => {
  const user = await fill(UUID)
  await waitFor(() => expect(encrypted()).toHaveValue(TOKEN))
  const resolvers: Array<(r: Array<Result<string>>) => void> = []
  const slow = () => new Promise<Array<Result<string>>>((resolve) => resolvers.push(resolve))
  vi.mocked(convertLines).mockImplementationOnce(slow).mockImplementationOnce(slow)
  await user.type(secret(), 'ab')
  expect(encrypted()).toHaveValue('')
  await act(async () => resolvers[1]?.([ok('new')]))
  await act(async () => resolvers[0]?.([ok('old')]))
  expect(encrypted()).toHaveValue('new')
})

it('falls back to Encrypt when the stored mode is invalid', () => {
  localStorage.setItem('a-tools:tool:id-pseudonym:mode', '"nonsense"')
  render(<Tool />)
  expect(screen.getByRole('radio', { name: 'Encrypt' })).toBeChecked()
})

it('explains when the page is not secure', () => {
  vi.mocked(cryptoAvailable).mockReturnValueOnce(false)
  render(<Tool />)
  expect(screen.getByRole('alert')).toHaveTextContent('This tool needs a secure (HTTPS) page')
})
```

- [ ] **Step 3: Run it and see it fail**

Run: `npx vitest run src/tools/id-pseudonym/Tool.test.tsx`
Expected: FAIL (the scaffold has no Secret field).

- [ ] **Step 4: Implement `Tool.tsx`**

- **State:** `input`, `secret` and `show` in `useState`; `mode` through `useToolOption<unknown>`, narrowed to `Mode`.
- **Conversion:** an effect on `[input, secret, mode]` calls `convertLines` unless crypto is unavailable or the secret or trimmed input is empty. Its cleanup marks the run cancelled. Store the result with the `input`, `secret` and `mode` it came from, and render it only while all three still match.
- **Output:** one row per result, `''` for errors, joined with `\n`; the whole output is `''` when no row has a value.
- **Error:** pass the first failure to `TextInput`'s `error`, keeping its line and column. For others, append ` (1 more bad line)` or ` (N more bad lines)`.
- **Labels:** encrypt uses `UUIDs, one per line` → `Encrypted IDs`; decrypt uses `Encrypted IDs, one per line` → `UUIDs`.
- **Order:** secret row, then Mode and Swap (icon `ArrowLeftRight`, `outline`, `sm`, as in `base64/Tool.tsx`), then notes, then `Panels`.
- **Secret field:** a local `SecretField` in this file. Use the kit's `TextInput` single-line frame classes, `fieldText` and `noGrammarCheck`, `autoComplete="off"`, `spellCheck={false}`, and a ghost `xs` button with an `Eye`/`EyeOff` icon, visible text Show/Hide and `aria-label` `Show secret`/`Hide secret`.
- **Notes,** `text-xs text-muted-foreground`: `Enter the secret to see results.` when there are IDs but no secret; in decrypt mode always `A wrong secret gives a valid-looking but wrong UUID, not an error.`
- **No crypto:** `ErrorNote` with `This tool needs a secure (HTTPS) page`.

- [ ] **Step 5: Run the tool's tests and see them pass**

Run: `npx vitest run src/tools/id-pseudonym`
Expected: PASS.

- [ ] **Step 6: Full verify**

Run: `npm run verify`
Expected: lint, tests, build and `check-dist` all pass.

- [ ] **Step 7: Look in a real browser**

Run: `npm run build && npm run preview`. In both themes, at desktop width and 375px: encrypt both spec vectors, Swap back, add a bad line and click "Go to error", toggle Show. Check that nothing overflows sideways, focus rings are visible, and the Network tab shows no request while converting.

- [ ] **Step 8: Commit**

```bash
git add src/tools/id-pseudonym
git commit -m "feat(id-pseudonym): add tool to encrypt and decrypt UUIDs"
```

The README's opening list is a sample of tools, not a full index, so it stays unchanged.

## After the build

The user compares one real ID with their backend's output. That secret and ID never go into the repo.
