# Text diff

**Status:** approved 2026-12-02. Small change (one new tool folder, one new dependency).

## Intent

The user compares config files and API responses and wants to see what changed between two versions. Paste
the original and the changed text, then read a side-by-side diff with changed lines and the exact changed
words marked. For API responses, differences in key order and formatting should be ignorable so that only
real value changes show.

## Goals

- New tool `text-diff` ("Text Diff"), category `formatting`, icon `Diff` from lucide. Keywords such as
  `diff`, `compare`, `difference`, `changes`, `json`, `config`.
- Two inputs side by side (`Panels`): **Original** (with `autoFocus`) and **Changed**.
- A side-by-side diff below the inputs: line numbers, and removed/added lines with a tint plus a `−`/`+`
  marker. On lines that were edited, the changed words get a stronger highlight.
- Summary counts `+N −M` (added and removed lines).
- Options, persisted with `useToolOption`, both off by default:
  - **Ignore whitespace**: whitespace-only differences don't count. Lines are compared with all whitespace removed; each column still shows its own text.
  - **Normalize JSON**: both sides are parsed as JSON, object keys are sorted at every level, and the result
    is printed with a 2-space indent before diffing.
- Live update as you type. If either input is empty, show no diff and no error. If the texts are identical,
  say "No differences".

## Non-goals

- Opening or saving files, exporting a patch or unified diff, copying the diff.
- Comparing more than two texts, merging, or editing inside the diff view.
- Syntax highlighting.
- Normalizing anything other than JSON (YAML, TOML, …).

## Anti-goals

- Showing a difference that isn't in the text, or hiding one that is. In particular, Normalize JSON must
  never change a value: no `JSON.parse` round trip, so big numbers and string escapes are kept exactly.
- Quietly falling back to a plain-text diff when Normalize JSON can't read an input.
- Any edit outside `src/tools/text-diff/`, apart from `package.json`/lockfile and, if a new colour pair is
  used, `src/app/tokens.test.ts`.
- Persisting or logging the input.

## Approaches

- **A. jsdiff (`diff` on npm). Picked.** `diffLines` finds added, removed and kept lines, and
  `diffWordsWithSpace` finds the changed words inside edited lines. It's mature and handles edge cases
  well (final newline, CRLF, repeated lines). About 12 kB gzipped, loaded only with the tool.
- **B. Hand-written Myers diff in `logic.ts`.** No dependency, but about 150–200 lines of fiddly code plus
  word-level diffing, and long inputs need tuning. More to maintain for no visible gain.
- **C. Monaco or CodeMirror merge view.** The richest view, but hundreds of kB. It also clashes with the
  dense-terminal style and the kit's input components.

The user picked A.

## Design

```
┌ Original ──────────────────────┐ ┌ Changed ───────────────────────┐
│ port: 8080                     │ │ port: 9090                     │
│ host: localhost                │ │ host: localhost                │
│ debug: true                    │ │ timeout: 30                    │
└────────────────────────────────┘ └────────────────────────────────┘
 [ ] Normalize JSON   [ ] Ignore whitespace                     +2 −2
┌ Diff ───────────────────────────────────────────────────────────────┐
│ 1 − port: [8080]               │ 1 + port: [9090]                   │
│ 2   host: localhost            │ 2   host: localhost                │
│ 3 − debug: true                │                                    │
│                                │ 3 + timeout: 30                    │
└─────────────────────────────────────────────────────────────────────┘
```

**Logic (`logic.ts`, pure, never throws, returns `Result`):**

- `normalizeJson(text): Result<string>`. A small tokenizer and printer that keeps every scalar token
  verbatim (numbers, strings with their escapes, `true`/`false`/`null`). It sorts object keys and prints
  with a 2-space indent. Array order is kept. On invalid input it returns `err` with a 1-based
  `{ line, column }`. It lives in this tool's folder; only this tool needs it. The kit's `formatJson`
  can't be reused because it streams tokens and never builds a tree.
- `diffTexts(original, changed, { ignoreWhitespace }): DiffResult`. It produces aligned rows for the two
  columns, each side holding a line number and text, or nothing. Each row has a kind: `same`, `removed`,
  `added` or `changed`. `changed` rows carry word-level segments for both sides. It also returns the
  `added`/`removed` line counts.
- **Pairing:** within a block of removed lines followed by added lines, each removed line pairs as a
  `changed` row with the next added line at least 50% similar to it (characters kept by a word diff).
  Added lines skipped on the way become `added` rows (left side blank); removed lines with no match become
  `removed` rows (right side blank). Blocks needing more than 10 000 comparisons pair by position instead.
  *Revised during implementation:* pairing purely by position showed unrelated lines as edits.

**Time budget:** diffing never freezes the page. One diff gets 1 second in all, using jsdiff's `timeout`.
If the line diff runs out, the tool shows an inline error: "The texts are too different to compare quickly.
Try Normalize JSON, or compare smaller parts." If word detail runs out, paired lines are marked as changed
as a whole, and unpaired candidates aren't compared. *Added after the final review.*

**Normalize JSON errors** name the side and position, for example
`Changed: Unexpected token at line 3, column 5`. They show inline through the `error` prop, and no diff is
shown until the input is fixed. When this option is on, line numbers in the diff refer to the normalized
text.

**View:** a component in the tool folder, not `TextOutput`. Two columns in a grid, so each row stays
aligned. Removed lines use a `destructive` tint and added lines use a `success` tint. Changed words use a
stronger tint of the same token. Colour is never the only signal: the `−`/`+` markers are always shown.

## Calls I made (check these)

- **Duplicate keys** in one object are kept, in their original relative order, after sorting. Dropping one
  would hide data.
- **Key sort order** uses the decoded key string compared by UTF-16 code units, which is plain JavaScript
  `<` order.
- **Distinct spellings stay distinct** under Normalize JSON: `1.0` vs `1`, and `"é"` vs `"é"`, count
  as differences, because the text is different.
- **Long lines wrap** inside their column (`whitespace-pre-wrap`, `overflow-wrap: anywhere`) rather than
  scrolling sideways, so rows stay aligned. The diff stays two columns at every width.
- **Line endings:** CRLF and LF are treated as equal (input is normalized to LF before diffing), so a file
  copied from Windows doesn't show every line as changed.

## Left to the builder

- Exact tint strengths, as long as every text/background pair passes the AA contrast test in both themes
  (add new pairs to `src/app/tokens.test.ts`).
- How the summary and options are laid out on the options row.
- Whether long inputs need any memoization beyond `useMemo` on the inputs and options.

## Tests

- `logic.test.ts`:
  - `diffTexts`: normal, empty, identical, added/removed only, edited lines with word segments, uneven
    pairing, missing final newline, CRLF vs LF, Ignore whitespace, non-ASCII text.
  - `normalizeJson`: nested key sorting, arrays keep order, big numbers and escapes kept verbatim,
    duplicate keys kept, minified vs pretty input giving the same output, invalid JSON with its position,
    empty input.
- `Tool.test.tsx`: a `userEvent` smoke test. Type two texts and see a removed and an added marker. Turn on
  Normalize JSON with reordered keys and see "No differences". Type invalid JSON and see the side-named
  error.
