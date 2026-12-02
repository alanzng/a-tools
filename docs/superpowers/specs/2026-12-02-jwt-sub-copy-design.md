# JWT decoder: one-click copy of `sub`

**Status:** approved 2026-12-02. Small change.

## Intent

When the user decodes a token, the value they usually want is the payload's `sub`. Today they must find it in the
Payload box and hand-select it without the quotes; the box's Copy button copies the whole payload. Make `sub` a
one-click copy.

## Goals

- Show `sub` as plain text in a fixed spot near the top of the results, with a Copy button.
- Copy puts exactly the value on the clipboard (no quotes).

## Non-goals

- Copy buttons for other claims.
- Clickable values inside the Payload `JsonOutput` (shared kit component).

## Anti-goals

- Any change outside `src/tools/jwt-decoder/`.
- A row that shows when there is nothing sensible to copy.

## Approaches

- **A. Pinned `sub` row** (picked). One click, fixed position next to Status, smallest change. Only covers `sub`.
- **B. Copy button per top-level claim.** General, but duplicates the payload, lengthens the page and puts `sub` at
  the bottom of an alphabetical list.

The user usually copies `sub`, so A. B can be added later if other claims become common.

## Design

```
Status  Active
sub     19575434                    [Copy]
Header  ...
```

- `logic.ts`: pure `subjectClaim(payload: unknown): string | undefined`. Returns the string as-is for a string `sub`;
  for a finite number, its text as written in the token is preferred, `String(n)` acceptable (builder's call; JWT `sub`
  is a string per RFC 7519, numbers are a courtesy). Anything else (missing, empty string, object, array, boolean,
  null, non-object payload) returns `undefined`.
- `Tool.tsx`: below the Status line, same styling (muted `text-xs font-semibold` label, value in `text-foreground`,
  wraps with `overflow-wrap: anywhere`), followed by the kit `CopyButton` with `value={sub}`. Not rendered when
  `subjectClaim` returns `undefined`.

## Tests

- `logic.test.ts`: string, number, missing, empty string, non-string types, non-object payload, non-ASCII value.
- `Tool.test.tsx`: paste a token with `sub`, click the row's Copy, assert the clipboard holds the bare value; a token
  without `sub` shows no row.

## Left to the builder

Exact markup and the accessible name of the Copy button (must be distinguishable from the panel Copy buttons, e.g.
`label="Copy"` inside a labelled group, or `aria-label="Copy sub"`).
