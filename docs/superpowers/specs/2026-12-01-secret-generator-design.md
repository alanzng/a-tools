# Secret Generator — design

## Intent

A tool that generates strong random API keys and secrets in the browser. "Strong" means two things the user controls: which character types are mixed into the key, and how long it is (typed in). Generated keys are copied into `.env` files, configs and services.

## Goals

- Character-type toggles: `A-Z`, `a-z`, `0-9`, symbols. Any combination.
- Length typed in by the user.
- Every selected type appears at least once in each key.
- Uniform randomness from `crypto.getRandomValues` (works on non-secure origins, unlike `crypto.randomUUID`).
- A strength line showing the real entropy in bits.

## Non-goals

- Format presets (hex, base64url, `sk_` prefixes). This was approach B, which was not chosen. Presets can be added later inside the same folder.
- Strength checking of user-supplied passwords.

## Anti-goals

- Modulo bias, or any non-crypto randomness (`Math.random`).
- Persisting or logging generated secrets. Only the options are saved, through `useToolOption`.

## Approaches

- **A. Character toggles + length (chosen).** This is exactly what was asked for, with the smallest UI.
- **B. A plus format presets (hex / base64url / prefix).** Useful for fixed-format signing secrets, but it adds a second row of options nobody asked for. Not chosen; it can be added later.

## Design

- Folder `src/tools/secret-generator/`, category `generators`, scaffolded with `npm run new-tool secret-generator`. No edits outside the folder and no new dependencies.
- `logic.ts` (pure):
  - It builds the alphabet from the selected sets. With "exclude look-alikes" on, it drops `0 O 1 l I`.
  - It picks characters with rejection sampling over random bytes, so there is no modulo bias.
  - It guarantees one character from each selected set. It places one random character from each set, fills the rest from the full alphabet, and then does a Fisher–Yates shuffle with the same unbiased random source.
  - It returns `Result`. An error says no character type is selected, or that the length is shorter than the number of selected types.
  - Entropy is reported as `length × log2(alphabet size)`. A label is attached: < 64 weak, < 80 fair, < 128 strong, ≥ 128 very strong.
- `Tool.tsx`: one options row (four toggles, exclude look-alikes, Length, Count, Regenerate with `autoFocus`), the strength line, and a `TextOutput` with one key per line. Any option change regenerates immediately, the same way the UUID generator does.

## Calls I made (correct any)

- Length can be 8–256, default 32. Count can be 1–20, default 1.
- All four sets are on by default. Exclude look-alikes is off by default.
- The symbol set is ``!@#$%^&*()-_=+[]{};:,.<>?/~`` (no quotes, backslash or space, so keys survive shells and `.env` files).
- The tool is named "Secret Generator", with keywords such as api key, secret, password, token and random.
