# JSON Formatter: auto-unescape stringified JSON

## Why

Logs often contain JSON that was serialised as a string, so every quote is escaped:
`{\"hello\":[\"world\"]}`. Pasting that into the JSON Formatter fails with
"Expected a property name in double quotes" at column 2. The user wants to paste log output as is
and get formatted JSON.

## Goals

- Format these inputs with no extra step:
  - bare escaped text: `{\"a\":1}`
  - quoted escaped text: `"{\"a\":1}"` (this is already valid JSON, a top-level string)
  - multiply escaped text: `{\\\"a\\\":1}`
- Say when it happened: a muted note, "Unescaped from a JSON string", shown near the input.

## Non-goals / anti-goals

- No toggle or new option. (Approach B, an "Unescape" toggle, was rejected: the user would have to
  notice the error and flip it each time.)
- Valid JSON must never be changed or reinterpreted, except a top-level string whose content is
  itself a JSON object or array. A top-level string holding anything else, such as `"hello"` or
  `"42"`, formats as it does today.
- Never use `JSON.parse` on the document itself, because the big-number guarantee still holds.
  Decoding a string literal is safe, because it only turns escapes such as `\"`, `\\` and `\n`
  back into characters. Number tokens stay as written.
- Must not log or persist input (unchanged rule).

## Design

`unescapeJson(input)` in `src/tools/json-formatter/logic.ts` is pure and never throws. It returns
the text to format and how many times it was unescaped:

1. If `formatJson(input)` succeeds and the top-level value is not a string, use the input as is.
2. Otherwise, take one layer off:
   - if the trimmed input is a valid JSON string literal (starts and ends with `"`), decode it;
   - otherwise, treat the trimmed input as the contents of a string literal and decode
     `'"' + trimmed + '"'`.

   Decoding uses `JSON.parse` on the string literal only. A decoded layer that starts with `"`
   (JSON stringified twice) goes on to the next layer. The result is accepted only when it
   starts with `{` or `[` after trimming and formats successfully.
3. Repeat step 2 while the result is still not valid JSON, at most 3 layers in total.
4. If no layer gives valid JSON, report the **original** input's error and position, exactly as
   today. "Go to error" still points into what the user pasted.

`Tool.tsx` formats the unescaped text and, when at least one layer was removed, shows the note
(token colour `text-muted-foreground`, no new kit prop). The change stays inside
`src/tools/json-formatter/`. Other tools do not need it, so nothing moves to the kit.

## Tests

- `logic.test.ts`:
  - the three input forms above;
  - non-ASCII and `\uXXXX` content;
  - a big number survives (`12345678901234567890`);
  - `"hello"` is unchanged;
  - plain valid JSON is unchanged and has no note;
  - malformed escaped input reports the original error position;
  - empty input gives empty output and no error.
- `Tool.test.tsx`: typing the screenshot's input shows formatted output and the note.

## Left to the builder

- Exactly where the note sits (under the input panel, or beside the Style options).
- Its exact wording, if something shorter fits better.
