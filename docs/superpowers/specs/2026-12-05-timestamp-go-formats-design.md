# Unix Timestamp Converter: Go time formats

## Intent

Make the Unix Timestamp Converter speak the named time formats Go uses (`RFC3339`, `RFC3339Nano`, `ANSIC`, `RFC1123`, …), in both directions: show an instant in every format, and accept a date written in any of them.

## Goals

- Timestamp → date shows every Go named format, each copyable.
- Date → timestamp accepts every Go named format that identifies a single instant, and says which one it matched ("Read as RFC1123").
- Output matches what Go's `time.Format` prints for the same instant and zone.

## Non-goals

- Custom layout strings typed by the user (the engine makes this easy later; not now).
- Precision below milliseconds. JavaScript dates stop at ms: `RFC3339Nano` shows at most 3 fractional digits (trailing zeros trimmed, as Go does), and finer input is truncated to ms.
- Guessing arbitrary zone abbreviations.

## Anti-goals

- Breaking today's ISO 8601 input leniency (space separator, no seconds, offset without colon, no offset = local time, DST-gap and rollover rejection). Existing tests must pass unchanged.
- Any new dependency.

## Approaches

1. **Go-style layout engine (chosen).** One formatter and one parser in `logic.ts`, driven by Go reference-time layouts (`Mon Jan _2 15:04:05 2006`). Each named format is one table row; parsing tries each layout and reports the match. Go's layouts are the spec.
2. Per-format regex + formatter. ~18 hand-written pairs, heavy duplication, adding a format means new code.
3. Date library (date-fns/dayjs). None understand Go layouts, so each format still needs hand translation, plus a new dependency. Rejected.

## Design

**Formats** (Go's constants): `Layout`, `ANSIC`, `UnixDate`, `RubyDate`, `RFC822`, `RFC822Z`, `RFC850`, `RFC1123`, `RFC1123Z`, `RFC3339`, `RFC3339Nano`, `Kitchen`, `Stamp`, `StampMilli`, `StampMicro`, `StampNano`, `DateTime`, `DateOnly`, `TimeOnly`.

**Engine** supports the layout tokens those constants use: `2006 06 01 Jan January 1 02 _2 2 Mon Monday 15 03 3 04 05 PM .000 .000000 .000000000 .999999999 MST -0700 Z07:00`.

**Formatting**
- A UTC / Local toggle (persisted with `useToolOption`) applies to the whole format list.
- `MST` prints `UTC` in UTC mode; in Local mode, the short zone name from `Intl` if the date box accepts it (see Parsing), otherwise a numeric `+07` / `-0330` style as Go does for unnamed zones.
- Micro/nano fields pad the ms value with zeros (`.123000`, `.123000000`).

**Parsing**
- Try each Go layout first (a strict pass for exact shapes, then Go's lenient pass), then the existing ISO 8601 parser (unchanged behaviour). First match wins; report its name, so `2026-12-01` reads as DateOnly and anything only ISO accepts reads as "ISO 8601". Instants and errors are the same either order; only the label differs.
- Formats without a full date (`Kitchen`, `Stamp*`, `TimeOnly`) are output only, never parsed.
- `DateTime` / `DateOnly` and other layouts with no zone are read as local time, consistent with today's ISO behaviour.
- Zone abbreviations accepted: `UTC`, `GMT`, `Z`, the RFC 822 US zones `EST EDT CST CDT MST MDT PST PDT`, and `AKST AKDT HST` so US browsers' own local names read back. Local-mode output uses the browser's abbreviation only when it is in this list, otherwise Go's numeric form. Any other abbreviation gives a clear inline error naming the accepted ones.
- Weekday names, when present, must match the date; a mismatch is an error.
- Two-digit years (`RFC822`, `RFC850`) follow Go: 69–99 → 19xx, 00–68 → 20xx.
- Existing range, rollover and DST-gap checks apply to every format.
- `logic.ts` stays pure and never throws; returns `Result`.

**UI**
- Timestamp → date: keep Local / UTC / ISO 8601 rows; add the UTC/Local toggle and a compact list of the named formats, each with its own copy button.
- Date → timestamp: hint line shows the matched format, or when idle says ISO 8601 and Go formats are accepted; the error message names an RFC1123 example. The placeholder stays ISO.
- Follow the dense terminal style; check both themes in a real browser.

## Left to the builder

- Exact component for the format list (reuse `ValueOutput` vs. a tighter row) and toggle control from `@/kit` options.
- Whether to add `go`, `rfc3339`, `rfc1123` keywords to the descriptor (recommended).
- Test layout: table-driven tests checked against known Go output for a fixed instant.
