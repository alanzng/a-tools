# Timestamp Go Formats Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Unix Timestamp Converter shows an instant in every Go named time format and accepts dates written in any of them.

**Architecture:** A small Go-style layout engine (`goLayout.ts`) formats and parses using Go reference layouts. `logic.ts` gains `parseAnyDate` (Go layouts first, then the existing ISO parser) and `describeGo` (all formats in a UTC or local zone), sharing one calendar/zone validation path with the existing `parseDate`. `Tool.tsx` adds a UTC/Local switch and the format list.

**Tech Stack:** React 19, TypeScript strict (`noUncheckedIndexedAccess`), Vitest + Testing Library. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-05-timestamp-go-formats-design.md`

## Global Constraints

- All changes stay in `src/tools/unix-timestamp/`. Imports only from `@/kit`, `./…`, npm packages.
- `goLayout.ts` and `logic.ts` are pure: no React, never throw, return `Result` (`ok` / `err` from `@/kit`).
- Existing tests in `logic.test.ts` and `Tool.test.tsx` pass **unchanged**; `parseDate`'s signature and behaviour do not change.
- No new dependencies. Never `console.log` input.
- Precision is milliseconds: finer input is truncated (not rounded) to ms; micro/nano output pads ms with zeros.
- Tests must not depend on the machine's time zone (vitest pins no `TZ`): test formatting with explicit `GoZone` values; compare local results against `new Date(y, m-1, d, …)`.
- Accepted zone abbreviations: `UTC`, `GMT`, `Z` (0), `EST` −5, `EDT` −4, `CST` −6, `CDT` −5, `MST` −7, `MDT` −6, `PST` −8, `PDT` −7.
- Two-digit years: 69–99 → 19xx, 00–68 → 20xx.
- UI: tokens only, dense terminal style; check both themes in a real browser. Invoke the `ui-ux-pro-max` skill before UI work (user's global rule).
- `npm run verify` green before done.

## Review Focus

1. **Case and whitespace:** `"  tue, 01 dec 2026 10:30:00 gmt "` is accepted (Go matches names case-insensitively). → Task 2 test.
2. **Round trip:** every parseable format's own output, in UTC and in a numeric-offset zone, parses back to the same instant (to the precision the format carries). → Task 3 test.
3. **Fraction on a format without one:** `"Tue, 01 Dec 2026 10:30:00.250 GMT"` → +250 ms, as Go accepts. → Task 2 test.
4. **12-hour clock edges:** `12:00:00AM` is midnight, `12:00:00PM` is noon, `13:00:00PM` does not match. → Task 2 test.
5. **Pre-1970 and two-digit boundary:** `"01 Jan 69 00:00 UTC"` → 1969 (negative seconds), `"01 Jan 68 00:00 UTC"` → 2068. → Task 3 test.

---

### Task 1: Go layout formatter

**Files:**
- Create: `src/tools/unix-timestamp/goLayout.ts`
- Test: `src/tools/unix-timestamp/goLayout.test.ts`

**Interfaces:**
- Produces:
  - `export type GoZone = { offsetMinutes: number; name: string }` (`name` is an abbreviation like `UTC`/`JST`, or `''` when the zone has none)
  - `export type GoFormat = { name: string; layout: string; parseable: boolean }`
  - `export const GO_FORMATS: readonly GoFormat[]`
  - `export function formatGo(ms: number, layout: string, zone: GoZone): string`

- [ ] **Step 1: Write the failing tests.** Fixed instant `T = 1796121000123` (Tue 2026-12-01 10:30:00.123 UTC). `UTC = { offsetMinutes: 0, name: 'UTC' }`.

```ts
const expected: Record<string, string> = {
  Layout: "12/01 10:30:00AM '26 +0000",
  ANSIC: 'Tue Dec  1 10:30:00 2026',
  UnixDate: 'Tue Dec  1 10:30:00 UTC 2026',
  RubyDate: 'Tue Dec 01 10:30:00 +0000 2026',
  RFC822: '01 Dec 26 10:30 UTC',
  RFC822Z: '01 Dec 26 10:30 +0000',
  RFC850: 'Tuesday, 01-Dec-26 10:30:00 UTC',
  RFC1123: 'Tue, 01 Dec 2026 10:30:00 UTC',
  RFC1123Z: 'Tue, 01 Dec 2026 10:30:00 +0000',
  RFC3339: '2026-12-01T10:30:00Z',
  RFC3339Nano: '2026-12-01T10:30:00.123Z',
  Kitchen: '10:30AM',
  Stamp: 'Dec  1 10:30:00',
  StampMilli: 'Dec  1 10:30:00.123',
  StampMicro: 'Dec  1 10:30:00.123000',
  StampNano: 'Dec  1 10:30:00.123000000',
  DateTime: '2026-12-01 10:30:00',
  DateOnly: '2026-12-01',
  TimeOnly: '10:30:00',
}
it.each(GO_FORMATS.map((f) => [f.name, f.layout] as const))('formats %s like Go', (name, layout) =>
  expect(formatGo(T, layout, UTC)).toBe(expected[name]))
it('lists the formats in spec order', () => expect(GO_FORMATS.map((f) => f.name)).toEqual(Object.keys(expected)))
it('marks dateless formats output-only', () =>
  expect(GO_FORMATS.filter((f) => !f.parseable).map((f) => f.name))
    .toEqual(['Kitchen', 'Stamp', 'StampMilli', 'StampMicro', 'StampNano', 'TimeOnly']))
```

Plus, with `JST = { offsetMinutes: 540, name: 'JST' }`: RFC3339 → `'2026-12-01T19:30:00+09:00'`, RFC1123Z → `'Tue, 01 Dec 2026 19:30:00 +0900'`, UnixDate → `'Tue Dec  1 19:30:00 JST 2026'`, Kitchen → `'7:30PM'`.
With unnamed zones: `{ offsetMinutes: 420, name: '' }` UnixDate → `'Tue Dec  1 17:30:00 +07 2026'`; `{ offsetMinutes: -210, name: '' }` RFC822 → `'01 Dec 26 07:00 -0330'`, RFC3339 → `'2026-12-01T07:00:00-03:30'`.
Whole second: `formatGo(1796121000000, RFC3339Nano layout, UTC)` → `'2026-12-01T10:30:00Z'`. Trimming: `1796121000500` → `'2026-12-01T10:30:00.5Z'`.
Midnight/noon: `Date.UTC(2026,11,1,0,5)` Kitchen → `'12:05AM'`; `Date.UTC(2026,11,1,12,5)` → `'12:05PM'`.

- [ ] **Step 2: Run** `npx vitest run src/tools/unix-timestamp/goLayout.test.ts` — expect FAIL (module missing).

- [ ] **Step 3: Implement.** `GO_FORMATS` holds Go's exact layout strings (copy from Go's `time` package docs: e.g. `Layout = "01/02 03:04:05PM '06 -0700"`, `RFC3339Nano = "2006-01-02T15:04:05.999999999Z07:00"`, `Stamp = "Jan _2 15:04:05"`). Tokenise the layout once into literal and field tokens, longest match first. Supported tokens: `January Jan Monday Mon 2006 06 01 1 02 _2 2 15 03 3 04 05 PM .000 .000000 .000000000 .999999999 MST -0700 Z07:00`. Shift `ms` by `offsetMinutes` and read fields with `getUTC*`. `MST` prints `zone.name`, or when empty the numeric form Go uses: `±hh` if minutes are 0, else `±hhmm`. `Z07:00` prints `Z` for offset 0. `.999999999` prints the ms digits with trailing zeros trimmed, nothing at all if 0. Export a `tokenize(layout)` helper only if Task 2 reuses it (it should).

- [ ] **Step 4: Run** the same command — expect PASS.

- [ ] **Step 5: Commit** `feat(unix-timestamp): format instants in Go time layouts`.

### Task 2: Go layout parser

**Files:**
- Modify: `src/tools/unix-timestamp/goLayout.ts`
- Test: `src/tools/unix-timestamp/goLayout.test.ts`

**Interfaces:**
- Consumes: `GO_FORMATS`, the layout tokeniser from Task 1.
- Produces:
  - `export type DateParts = { year: number; month: number /* 1-12 */; day: number; hour: number; minute: number; second: number; millisecond: number; offsetMinutes: number | null /* null = no zone, read as local */; weekday: number | null /* 0 = Sunday */ }`
  - `export function parseGo(input: string, layout: string): Result<DateParts> | null` — `null` means the input does not have this layout's shape; `err` means it has the shape but a field is unusable (unknown zone abbreviation, hour out of range). Calendar validity (30 February) and weekday agreement are **not** checked here; Task 3 does that.

- [ ] **Step 1: Write the failing tests** (layouts looked up from `GO_FORMATS` by name):

```ts
const layout = (n: string) => GO_FORMATS.find((f) => f.name === n)!.layout
const parts = (o: Partial<DateParts>): DateParts => ({ year: 2026, month: 12, day: 1, hour: 10, minute: 30, second: 0, millisecond: 0, offsetMinutes: 0, weekday: 2, ...o })

it('parses RFC1123', () => expect(parseGo('Tue, 01 Dec 2026 10:30:00 GMT', layout('RFC1123'))).toEqual(ok(parts({}))))
it('parses ANSIC with a space-padded day, no zone', () =>
  expect(parseGo('Tue Dec  1 10:30:00 2026', layout('ANSIC'))).toEqual(ok(parts({ offsetMinutes: null }))))
it('parses RFC3339 offsets', () => expect(parseGo('2026-12-01T19:30:00+09:00', layout('RFC3339'))).toEqual(ok(parts({ hour: 19, offsetMinutes: 540, weekday: null }))))
it('parses RFC3339Nano and truncates to ms', () =>
  expect(parseGo('2026-12-01T10:30:00.123987654Z', layout('RFC3339Nano'))).toEqual(ok(parts({ millisecond: 123, weekday: null }))))
it('maps RFC 822 zones', () => expect(parseGo('01 Dec 26 05:30 EST', layout('RFC822'))).toEqual(ok(parts({ hour: 5, offsetMinutes: -300, weekday: null }))))
it('accepts a numeric zone where MST goes', () =>
  expect(parseGo('Tue Dec  1 17:30:00 +07 2026', layout('UnixDate'))).toEqual(ok(parts({ hour: 17, offsetMinutes: 420 }))))
it('rejects an unknown abbreviation with a clear message', () => {
  const r = parseGo('Tue, 01 Dec 2026 10:30:00 CET', layout('RFC1123'))
  expect(r && !r.ok && r.error).toMatch(/CET/)
})
it('returns null when the shape does not match', () => expect(parseGo('2026-12-01', layout('RFC1123'))).toBeNull())
// Review Focus 1
it('ignores case and surrounding whitespace', () =>
  expect(parseGo('  tue, 01 dec 2026 10:30:00 gmt ', layout('RFC1123'))).toEqual(ok(parts({}))))
// Review Focus 3
it('accepts a fraction after seconds even when the layout has none', () =>
  expect(parseGo('Tue, 01 Dec 2026 10:30:00.250 GMT', layout('RFC1123'))).toEqual(ok(parts({ millisecond: 250 }))))
// Review Focus 4
it.each([['12/01 12:00:00AM \'26 +0000', 0], ['12/01 12:00:00PM \'26 +0000', 12], ['12/01 01:00:00PM \'26 +0000', 13]])(
  '12-hour clock %j', (input, hour) => expect(parseGo(input, layout('Layout'))).toEqual(ok(parts({ hour, minute: 0, weekday: null }))))
it('does not match hour 13 on a 12-hour clock', () => expect(parseGo('12/01 13:00:00PM \'26 +0000', layout('Layout'))?.ok ?? false).toBe(false))
```

(`parts` year for Layout/RFC822/RFC850 is already expanded: `'26` → 2026.)

- [ ] **Step 2: Run** `npx vitest run src/tools/unix-timestamp/goLayout.test.ts` — expect the new tests to FAIL.

- [ ] **Step 3: Implement `parseGo`.** Trim input; walk tokens left to right, consuming input. Literals match exactly, except a single layout space also matches the extra pad space of `_2`. Names (`Jan`, `January`, `Mon`, `Monday`, `PM`, zone letters) match ASCII case-insensitively. Numeric fields: `2006` = 4 digits, `06` = 2 digits (expand by the two-digit rule), `01`/`02`/`15`/`03`/`04`/`05` = 2 digits, `1`/`2`/`3` = 1–2 digits, `_2` = optional space then 1–2 digits. After `05`, if the layout's next token is not a fraction and the input continues with `.` + 1–9 digits, consume it as the fraction (Go behaviour). Fraction digits truncate to 3. `MST` slot: 1–5 letters looked up in the zone table (unknown → `err` naming the abbreviation and listing the accepted ones), or `±hh` / `±hhmm`. `-0700` = `±hhmm`; `Z07:00` = `Z`/`z` or `±hh:mm`. Range checks that make the shape unusable return `null` (hour 0 or >12 with `PM`, month name not found). Leftover input → `null`. A missing year can't happen for parseable formats. Default `offsetMinutes` is `null` if the layout has no zone token. `weekday` is the parsed day index, else `null`.

- [ ] **Step 4: Run** the same command — expect PASS.

- [ ] **Step 5: Commit** `feat(unix-timestamp): parse dates written in Go time layouts`.

### Task 3: `parseAnyDate` and `describeGo`

**Files:**
- Modify: `src/tools/unix-timestamp/logic.ts`
- Test: `src/tools/unix-timestamp/logic.test.ts` (append only; existing tests untouched)

**Interfaces:**
- Consumes: `GO_FORMATS`, `formatGo`, `parseGo`, `DateParts`, `GoZone` from `./goLayout`.
- Produces:
  - `export type ZoneMode = 'utc' | 'local'`
  - `export function parseAnyDate(input: string): Result<{ seconds: number; milliseconds: number; format: string }>`
  - `export function goZone(ms: number, mode: ZoneMode): GoZone`
  - `export function describeGo(ms: number, mode: ZoneMode): Array<{ name: string; value: string }>`

- [ ] **Step 1: Write the failing tests.**

```ts
const at = (ms: number, format: string) => ok({ seconds: Math.floor(ms / 1000), milliseconds: ms, format })
it.each([
  ['Tue, 01 Dec 2026 10:30:00 GMT', 'RFC1123'], ['Tue, 01 Dec 2026 19:30:00 +0900', 'RFC1123Z'],
  ['Tue Dec  1 10:30:00 UTC 2026', 'UnixDate'], ['Tue Dec 01 10:30:00 +0000 2026', 'RubyDate'],
  ['01 Dec 26 05:30 EST', 'RFC822'], ['Tuesday, 01-Dec-26 10:30:00 UTC', 'RFC850'],
  ['2026-12-01T10:30:00Z', 'RFC3339'], ['2026-12-01T10:30:00.000Z', 'RFC3339Nano'],
])('reads %j as %s', (input, format) => expect(parseAnyDate(input)).toEqual(at(1796121000000, format)))
it('reads zoneless Go formats as local time', () => {
  expect(parseAnyDate('Tue Dec  1 10:30:00 2026')).toEqual(at(new Date(2026, 11, 1, 10, 30).getTime(), 'ANSIC'))
  expect(parseAnyDate('2026-12-01 10:30:00')).toEqual(at(new Date(2026, 11, 1, 10, 30).getTime(), 'DateTime'))
  expect(parseAnyDate('2026-12-01')).toEqual(at(new Date(2026, 11, 1).getTime(), 'DateOnly'))
})
it('falls back to the ISO parser', () => expect(parseAnyDate('2026-12-01T19:30+09:00')).toEqual(at(1796121000000, 'ISO 8601')))
it('rejects a weekday that disagrees with the date', () => expect(parseAnyDate('Mon, 01 Dec 2026 10:30:00 GMT').ok).toBe(false))
it('rejects impossible dates in Go formats', () => expect(parseAnyDate('Mon, 30 Feb 2026 10:30:00 GMT').ok).toBe(false))
it('passes the unknown-zone error through', () => {
  const r = parseAnyDate('Tue, 01 Dec 2026 10:30:00 CET'); expect(!r.ok && r.error).toMatch(/CET/)
})
it('mentions Go formats when nothing matches', () => {
  const r = parseAnyDate('tomorrow'); expect(!r.ok && r.error).toMatch(/RFC1123/)
})
it('does not read output-only formats', () => expect(parseAnyDate('10:30AM').ok).toBe(false))
// Review Focus 5
it.each([['01 Jan 69 00:00 UTC', Date.UTC(1969, 0, 1)], ['01 Jan 68 00:00 UTC', Date.UTC(2068, 0, 1)]])(
  'two-digit year %j', (input, ms) => expect(parseAnyDate(input)).toEqual(at(ms, 'RFC822')))
// Review Focus 2
it.each([{ offsetMinutes: 0, name: 'UTC' }, { offsetMinutes: 540, name: '' }, { offsetMinutes: -210, name: '' }])(
  'round-trips every parseable format in %j', (zone) => {
    for (const f of GO_FORMATS.filter((g) => g.parseable)) {
      const r = parseAnyDate(formatGo(1796121000123, f.layout, zone))
      expect(r.ok, f.name).toBe(true)
      // zoneless layouts (ANSIC, DateTime, DateOnly) read back as local; only check zoned ones exactly
    }
  })
it('describes every format', () => {
  const rows = describeGo(1796121000123, 'utc')
  expect(rows.map((r) => r.name)).toEqual(GO_FORMATS.map((f) => f.name))
  expect(rows.find((r) => r.name === 'RFC3339Nano')?.value).toBe('2026-12-01T10:30:00.123Z')
})
it('uses the local offset in local mode', () =>
  expect(goZone(1796121000000, 'local').offsetMinutes).toBe(-new Date(1796121000000).getTimezoneOffset()))
it('uses UTC in utc mode', () => expect(goZone(0, 'utc')).toEqual({ offsetMinutes: 0, name: 'UTC' }))
```

In the round-trip test, for zoned formats also assert the instant: equal to `1796121000123` for formats carrying ms, else floored to the precision the layout keeps (seconds, or minutes for RFC822/RFC822Z).

- [ ] **Step 2: Run** `npx vitest run src/tools/unix-timestamp/logic.test.ts` — new tests FAIL, existing pass.

- [ ] **Step 3: Implement.**
  - Extract the tail of `parseDate` (component round-trip check, local DST-gap check, offset apply, range check) into a private `instantFromParts(p: DateParts): Result<number>`; `parseDate` builds `DateParts` from its regex and calls it. Existing error messages unchanged.
  - `parseAnyDate`: for each `parseable` format in `GO_FORMATS` order, `parseGo(input, layout)`; skip `null`; return an `err` as is; otherwise `instantFromParts`, then if `weekday !== null` check it against the date (`err('That date falls on a <Weekday>, not a <Weekday>.')`), and return with `format: f.name`. If no layout matched, use `parseDate`; on success `format: 'ISO 8601'`; on its specific errors (anything but its "Use ISO 8601…" message) return that error; otherwise return `err('Use ISO 8601 or a Go time format, for example 2026-12-01T10:30:00Z or Tue, 01 Dec 2026 10:30:00 UTC (RFC1123).')`.
  - `goZone`: `'utc'` → `{ offsetMinutes: 0, name: 'UTC' }`. `'local'` → offset `-new Date(ms).getTimezoneOffset()`; name from `Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts` part `timeZoneName`, kept only if it matches `/^[A-Z]{2,5}$/`, else `''`.
  - `describeGo`: map `GO_FORMATS` through `formatGo(ms, f.layout, goZone(ms, mode))`.

- [ ] **Step 4: Run** `npx vitest run src/tools/unix-timestamp/` — expect all PASS.

- [ ] **Step 5: Commit** `feat(unix-timestamp): read any Go format and describe instants in all of them`.

### Task 4: UI

**Files:**
- Modify: `src/tools/unix-timestamp/Tool.tsx`, `src/tools/unix-timestamp/index.ts`
- Test: `src/tools/unix-timestamp/Tool.test.tsx` (append only)

**Interfaces:**
- Consumes: `parseAnyDate`, `describeGo`, `ZoneMode` from `./logic`; `OptionSelect`, `useToolOption`, `ValueOutput` from `@/kit`.

- [ ] **Step 1: Invoke the `ui-ux-pro-max` skill** for the list/toggle layout, then write the failing tests:

```ts
it('shows Go formats in UTC by default', async () => {
  const user = userEvent.setup(); render(<Tool />)
  await user.type(screen.getByLabelText('Timestamp'), '1796121000')
  expect(screen.getByLabelText('RFC3339')).toHaveValue('2026-12-01T10:30:00Z')
  expect(screen.getByLabelText('ANSIC')).toHaveValue('Tue Dec  1 10:30:00 2026')
})
it('switches the Go formats to local time', async () => {
  const user = userEvent.setup(); render(<Tool />)
  await user.type(screen.getByLabelText('Timestamp'), '1796121000')
  await user.click(screen.getByRole('radio', { name: 'Local' }))
  const off = -new Date(1796121000000).getTimezoneOffset()
  const value = (screen.getByLabelText('RFC3339') as HTMLTextAreaElement).value
  if (off === 0) expect(value).toBe('2026-12-01T10:30:00Z')
  else expect(value).not.toBe('2026-12-01T10:30:00Z')
})
it('reads a Go-format date and names the format', async () => {
  const user = userEvent.setup(); render(<Tool />)
  await user.type(screen.getByLabelText('Date'), 'Tue, 01 Dec 2026 10:30:00 GMT')
  expect(screen.getByLabelText('Seconds')).toHaveValue('1796121000')
  expect(screen.getByText('Read as RFC1123')).toBeInTheDocument()
})
```

- [ ] **Step 2: Run** `npx vitest run src/tools/unix-timestamp/Tool.test.tsx` — new tests FAIL.

- [ ] **Step 3: Implement.**
  - Timestamp side: under the existing Local / UTC / ISO 8601 rows, a small subheading `Go formats` with `OptionSelect` labelled `Zone`, options `[{ value: 'utc', label: 'UTC' }, { value: 'local', label: 'Local' }]`, state from `useToolOption<ZoneMode>('unix-timestamp', 'goZone', 'utc')`. Then one `ValueOutput` per `describeGo` row (label = format name, value `''` when no valid input).
  - Date side: switch to `parseAnyDate`. The hint line shows `Read as <format>` when parsed, else the current `No offset means your local time`. Placeholder stays `2026-12-01T10:30:00Z`.
  - `index.ts`: add keywords `go`, `golang`, `rfc3339`, `rfc1123`, `ansic`.

- [ ] **Step 4: Run** `npx vitest run src/tools/unix-timestamp/` — all PASS (old and new).

- [ ] **Step 5: Browser check.** `npm run build && npm run preview`; open the tool, check both themes, both zone modes, the narrow (<720px) layout, and that double spaces (`Dec  1`) render.

- [ ] **Step 6: Run** `npm run verify` — expect lint, tests, build, check-dist all green.

- [ ] **Step 7: Commit** `feat(unix-timestamp): show and accept Go time formats`.
