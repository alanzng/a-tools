# JSON Formatter: lenient unescaping and nested JSON expansion

**Status:** draft, awaiting approval. Small change (inside `src/tools/json-formatter/` only).

## Intent

The user reads JSON copied from logs. Two cases still fail or stay hard to read:

1. Escaped JSON with a dropped backslash: `\\"` where `\\\"` belongs (`{\"msg\": \"Hi \\"x\\"\"}`), or `\\"`
   where `\"` belongs (`{"payload":"{\\"a\\":1}"}`). Today these give "Expected a property name in double
   quotes" or "Expected ',' or '}'".
2. Valid JSON whose string fields hold JSON (`{"payload":"{\"status\":\"active\"}"}`). Today the payload
   stays a single escaped string.

The output is only for reading, never copied back somewhere that needs the same meaning. So expanding
nested JSON is always on, with no toggle.

## Goals

- **Lenient repair.** When the input fails both as is and with the existing strict unescaping, retry with
  every `\\"` read as `\"`. If that fails too, retry with every `\\"` read as `\\\"`. The first one that
  formats wins. All three of the user's sample inputs format.
- **Nested expansion, always on.** Any string *value* (not a key) whose decoded content, after trimming,
  starts with `{` or `[` and formats cleanly is replaced in the output by that JSON, formatted in the same
  style and indented to its position. This repeats inside expanded content up to 3 levels deep.
- **Notes** (muted, where the current "Unescaped from a JSON string" note sits; several can show):
  - "Unescaped from a JSON string" (existing);
  - "Repaired escaping": the lenient retry was needed;
  - "Expanded JSON inside strings": at least one string was expanded.

## Non-goals

- A toggle for either behaviour.
- Expanding strings that hold other kinds of value (`"42"`, `"true"`, `"hello"`) or JSON-looking text that
  doesn't format.
- Expanding object keys.

## Anti-goals

- **Changing a value's text.** No `JSON.parse` on the document. Only string literals are decoded, so number
  tokens stay as written in both the outer and the expanded JSON.
- **Changing what valid JSON formats to, except by expansion.** The lenient repair never runs on input
  that already formats, either as is or through strict unescaping.
- **Moving the error position.** When nothing works, the error is the original input's error and position,
  exactly as today.
- Edits outside `src/tools/json-formatter/`, persisting the input, or logging it.

## Approaches

- **A. Patch the formatted text. Picked.** Format as today, scan the output for string value tokens, and
  splice in each expandable one, formatted with `formatJson` in the same style and indented by the
  leading whitespace of the line the token starts on (no indentation for Minify). It stays local to the
  tool, and every style works unchanged.
- **B. Build a token-verbatim tree and print it.** This means moving Text Diff's parser and printer into
  the kit and teaching the printer every style. It's a bigger change, and it touches another tool.
- **C. `JSON.parse` with a reviver.** Ruled out: it alters big numbers, which the project forbids.

## Design

`logic.ts` (pure, never throws):

- `formatEscapedJson(input, style)` returns
  `{ result, layers, repaired: boolean, expanded: number }`. Order of attempts:
  1. the input as is;
  2. strict unescaping (up to 3 layers, as today);
  3. the input with `\\"` → `\"`, first as is, then unescaped;
  4. the input with `\\"` → `\\\"`, first as is, then unescaped.

  `repaired` is true when step 3 or 4 succeeded. Expansion runs on whichever result succeeds.
- `expandNested(formatted, style, depth)` does the scan and splice:
  - it recognises a string value as a string token not followed by `:`, using the same scanning rule as
    the kit's `jsonSegments`;
  - it decodes the token with `JSON.parse` on that literal only;
  - it returns the new text and how many strings it expanded.

`Tool.tsx` shows the notes. `JsonOutput` key highlighting keeps working, because the result is still plain
JSON text.

## Calls I made (check these)

- **Repair order.** `\\"` → `\"` is tried before `\\"` → `\\\"`. Each sample input works with exactly one
  of them, so the order only matters for odd inputs where both would work.
- **Repair is all or nothing.** Every `\\"` in the input is rewritten, not chosen one by one.
- **Expansion depth** is capped at 3, matching the existing unescape cap. It bounds the work per keystroke.
- **Size limit.** An expansion that would push the output past `formatJson`'s size limit is skipped and the
  string is left as is.

## Tests

- `logic.test.ts`:
  - the user's three inputs format, with `repaired` set, and input 2's payload expanded;
  - expansion in an object, in an array, and two levels deep;
  - indentation is correct for 2 spaces, 4 spaces and tabs, and Minify stays on one line;
  - a big number inside expanded JSON is kept;
  - strings like `"42"` and `"{oops"` are left alone;
  - keys are never expanded;
  - valid JSON with no nested JSON is unchanged, with `expanded: 0` and `repaired: false`;
  - malformed input that no repair fixes still reports the original error position;
  - empty input gives empty output.
- `Tool.test.tsx`: pasting input 2 shows the expanded payload and both the "Repaired escaping" and
  "Expanded JSON inside strings" notes.
