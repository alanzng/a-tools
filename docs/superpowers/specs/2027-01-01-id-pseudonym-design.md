# ID pseudonym: encrypt UUIDs to opaque IDs and back

**Status:** approved 2027-01-01. Small change.

## Intent

Convert a UUID to its encrypted 32-hex form, or back, with a shared secret. Replaces a standalone HTML page. Results
must match an existing Go implementation byte for byte. Assumed use: mostly one quick lookup, sometimes a pasted list.

## Goals

- Encrypt and decrypt, one ID per line, live as you type.
- Output rows line up with input rows, and errors never get into the copied text.

## Non-goals

- General AES settings (mode, IV, key format), files, CSV columns.
- Detecting a wrong secret. The scheme has no integrity check, so this is impossible.

## Anti-goals

- The secret or any ID being stored, logged or sent.
- Naming the backend's functions, environment variables or fields. This repo and site are public.
- Any product code outside `src/tools/id-pseudonym/`, or a new dependency.

## Approaches

- **A. Dedicated tool on Web Crypto** (picked). No dependency and nothing to configure. Needs a small CBC trick.
- **B. Dedicated tool with a bundled AES library.** Simpler code, but a dependency for one 16-byte block.
- **C. General AES tool with a UUID preset.** Broader, but slower to use, easier to misconfigure and more to build.

## Design

```
Secret  [••••••••••••••••••••]  [Show]
Mode    [Encrypt | Decrypt]     [Swap]

┌ UUIDs, one per line    ┐ ┌ Encrypted IDs   Copy ┐
│ 00112233-4455-6677-…   │ │ f843a3f063fa118c…    │
│ not-a-uuid             │ │                      │
│ 123e4567-e89b-42d3-…   │ │ 4986fb00147036a8…    │
└────────────────────────┘ └──────────────────────┘
Line 2: not a valid UUID
```

Descriptor: slug `id-pseudonym`, name "ID Pseudonym", category `crypto`.

**Algorithm.** Key = SHA-256 of the secret's UTF-8 bytes, untrimmed. Each ID is one raw AES-256 block, no IV, no
padding. Web Crypto has no raw block mode, so:

- encrypt: AES-CBC with a zero IV, keep the first 16 bytes;
- decrypt: append `E(C xor 0x10 repeated 16 times)` so the padding check passes and exactly `D(C)` remains.

**Input.** Lines are trimmed; blank lines stay blank.

- Encrypt accepts a UUID that is plain, 32 hex characters, `{braced}` or prefixed `urn:uuid:`, in any case.
- Decrypt accepts exactly 32 hex characters, in any case.
- Output is lowercase; decrypted IDs are hyphenated.

**Errors.** `logic.ts` never throws and returns a result per line. A bad line gives a blank output row. Below the
input, a note names the first bad line and how many others there are.

**Behaviour.**

- Empty secret with IDs present: no output, and a hint asking for the secret.
- Decrypt mode shows a permanent note: a wrong secret gives a valid-looking but wrong UUID, not an error.
- Swap moves the output to the input and flips the mode. It is disabled when there is no output or any line has an
  error, so a bad line is never silently lost.
- Results from an older secret, mode or input never replace newer ones, and are never shown beside changed input.
- Mode is remembered as a preference. The secret, its Show state and the IDs are plain `useState`.
- The secret is a labelled `type="password"` field with autocomplete off, outside any form. The IDs field has
  `autoFocus`, per the project rule for main inputs.
- Without Web Crypto (a non-HTTPS page), an error explains why the tool can't run.

## Tests

- `logic.test.ts`: vectors below in both directions, round trip, every accepted UUID form, bad and blank lines, CRLF,
  non-ASCII secret.
- `Tool.test.tsx`: live output, missing secret, bad line leaves a blank row, Swap, show/hide, and `localStorage` never
  containing the secret or IDs.

Vectors computed independently with OpenSSL (`aes-256-ecb -nopad`), secret `example-secret`:

| UUID | Encrypted |
|---|---|
| `00112233-4455-6677-8899-aabbccddeeff` | `f843a3f063fa118cb8d431858aafbb79` |
| `123e4567-e89b-42d3-a456-426614174000` | `4986fb00147036a805f4da96b74d6d53` |

`npm run verify`, then a look in a real browser in both themes.

## Builder's calls

Icon, keywords, exact wording, and whether adding the tool needs the README's tool list updated.
