# JSON key highlighting: design

Date: 2026-12-02. Status: approved. Size: small change.

## Intent

In formatted JSON output, keys and values are the same colour, which makes the structure hard to read at a glance. Keys should stand out. This is the follow-up the main spec (section 9) already lists: "colouring keys in formatted output (JSON, JWT) with the accent".

## Goals

- In pretty-printed JSON output, keys are shown in the green accent (`text-primary`); every other token stays in the normal text colour.
- The same view is used by every tool that shows pretty JSON: json-formatter (Formatted), jwt-decoder (Header, Payload) and ip-lookup (Raw JSON).
- Copy, text selection and keyboard focus work as they do today.

## Non-goals

- Colouring the editable input.
- A full syntax palette (separate colours for strings, numbers, booleans). The owner chose keys only.
- Line numbers or folding.

## Anti-goals

- More than one accent colour. The "dense terminal" look keeps a single green accent.
- Typing or pasting large JSON that becomes noticeably slower because of highlighting.

## Constraints

- Colours come from tokens only. The key colour (`text-primary` on `bg-card`) gets a WCAG AA contrast check in both themes in `src/app/tokens.test.ts`.
- No new dependency. Highlighting reuses the kit's own JSON scanning.
- Tools import it from `@/kit` only.

## Approaches considered

1. **Read-only `<pre>` with a span per key (chosen).** Simple, works in every browser and is easy to test. Its cost, many DOM nodes for very large documents, is handled with a size limit.
2. CSS Custom Highlight API over a single text node. Fastest, but newer (Firefox since mid-2025) and hard to test in jsdom.
3. Coloured layer behind the existing textarea. Keeps textarea behaviour but breaks easily when scrolling, wrapping or fonts differ. Mainly useful for editable input, which is out of scope.

The owner chose 1.

## Design

- **Splitting the text:** a new pure function `jsonSegments(text)` in `src/kit/json.ts`. It takes already-formatted JSON and returns segments `{ text, key: boolean }`. A string token is a key when the next non-whitespace character is `:`. Escaped quotes inside strings are handled. Input that is not valid JSON never throws; it yields plain segments.
- **The view:** a new kit component `JsonOutput({ label, value, rows })`. It has the same frame as `TextOutput`: header label, copy button, the same growing size (min `rows`, max 75dvh, resizable), and no wrapping with sideways scroll. The body is a `<pre tabIndex={0}>` labelled by the header, with each key in a `<span className="text-primary">`.
- **Size limit (my call):** above 200,000 characters the view renders plain text with no spans, so huge outputs stay fast.
- **Minify (my call):** json-formatter keeps using the plain wrapping `TextOutput` when Minify is selected, since a single wrapped line gains little from colour.
- **Tool tests** that read `.value` from these outputs switch to `textContent`.
- **Spec:** update section 9 of the main spec to say keys in formatted JSON output use the accent.

## Left to the builder

- Exact ARIA wiring for the labelled `<pre>`.
- Whether `JsonOutput` and `TextOutput` share frame markup through a small internal helper.
