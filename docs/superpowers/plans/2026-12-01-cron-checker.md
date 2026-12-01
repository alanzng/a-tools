# Cron Checker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `cron-checker` tool. It takes a 5-field cron expression, explains it in English and field by field, and lists the next 5 runs in UTC and local time. A UTC/Local option sets which clock the schedule is evaluated against.

**Architecture:** There are three pure modules in the tool folder:
- `parse.ts`: text → `CronSchedule`
- `runs.ts`: schedule + time zone → instants
- `describe.ts`: schedule → English

`Tool.tsx` wires them together. Time-zone maths uses `Intl.DateTimeFormat` with an explicit `timeZone`. Logic is therefore deterministic in tests: pass `'UTC'`, `'Asia/Ho_Chi_Minh'` or `'America/New_York'`. The UI passes `'UTC'` or the browser's resolved zone.

**Tech Stack:** React 19, TypeScript strict (`noUncheckedIndexedAccess`), Vitest + Testing Library, `@/kit`. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-01-cron-checker-design.md` (parent: `docs/superpowers/specs/2026-12-01-a-tools-design.md`). Also read `AGENTS.md`.

## Global Constraints

- All files are in `src/tools/cron-checker/`. No edits elsewhere: no new category, no kit changes, no dependency.
- Tool imports are limited to `@/kit`, `./…`, `react` and `lucide-react`. Logic files never import React.
- Logic never throws. It returns `Result<T>` via `ok` / `err(message, { line: 1, column })`, with 1-based columns.
- Descriptor: slug `cron-checker`, name `Cron Checker`, category `converters`, description `Explain a cron expression and list its next runs in UTC and local time.`, keywords `['cron', 'crontab', 'schedule', 'expression', 'next run', 'utc', 'timezone', 'kubernetes', 'github actions']`, icon `CalendarClock`.
- Supported syntax: 5 fields; `*`, values, `a-b`, lists, `*/n`, `a-b/n`, `a/n`; `JAN`–`DEC` and `SUN`–`SAT` in any case; day-of-week `0`–`7` (7 = Sunday); `@yearly @annually @monthly @weekly @daily @midnight @hourly`.
- Day rule (Vixie): a field is a "star" field when its source starts with `*`. If neither day-of-month nor day-of-week is a star field, a day matches if either matches. Otherwise both must match.
- Runs are strictly after `from`, at whole minutes. The search horizon is 8 years. Local DST gap: skip. Overlap: first occurrence only.
- UI: output updates live; empty input → no output and no error; errors are inline via `TextInput`'s `error`; the input has `autoFocus`; colours are tokens only.
- Done means `npm run verify` passes, plus a look in both themes with `npm run build && npm run preview`.

## Review Focus

1. **A whole crontab line pasted** (`0 3 * * * /usr/bin/backup.sh`). This should give a 6+-field error that suggests removing the command, not only a Quartz hint. Tested in Task 1.
2. **Quotes copied from YAML** (`'0 3 * * *'` or `"*/5 * * * *"`). One pair of matching surrounding quotes is stripped (my call, beyond the spec). Tested in Task 1.
3. **Lower-case and wrap-to-7 day names** (`mon-fri`, `5-7`, `0-7`, `SUN,7`). These are accepted, with 7 folded to 0. Tested in Task 1.
4. **Oversized steps** (`*/90 * * * *`). Accepted as minute 0 only, as Vixie cron does. Tested in Task 1.
5. **Sparse or impossible expressions re-run on every keystroke** (`0 0 30 2 *`). The 8-year search must return in well under a frame budget. Tested in Task 2.

---

### Task 1: Scaffold and parser

**Files:**
- Create (via generator, then edit): `src/tools/cron-checker/index.ts`, `Tool.tsx`, `Tool.test.tsx`
- Create: `src/tools/cron-checker/parse.ts`, `src/tools/cron-checker/parse.test.ts`
- Delete: the generated `logic.ts`, `logic.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type FieldName = 'minute' | 'hour' | 'dayOfMonth' | 'month' | 'dayOfWeek'
  export interface CronItem { start: number; end: number; step: number; kind: 'all' | 'value' | 'range' }
  export interface CronField { source: string; star: boolean; items: CronItem[]; values: number[] } // values sorted, unique; dayOfWeek uses 0–6
  export interface CronSchedule { minute: CronField; hour: CronField; dayOfMonth: CronField; month: CronField; dayOfWeek: CronField }
  export const FIELD_LABELS: Record<FieldName, string> // 'minute','hour','day of month','month','day of week'
  export function parseCron(input: string): Result<CronSchedule>
  ```
  `a/n` is stored as `{ kind: 'range', start: a, end: max, step: n }`. A plain value is `{ kind: 'value', start: v, end: v, step: 1 }`. A range is `{ kind: 'range', start: a, end: b, step }`. `*` and `*/n` are `{ kind: 'all', start: min, end: max, step }`.

- [ ] **Step 1: Scaffold.** Run `npm run new-tool cron-checker`. Set the descriptor values from Global Constraints. Delete `logic.ts` and `logic.test.ts`. Leave `Tool.tsx` as generated for now. Remove the `MemoryRouter` wrapper from `Tool.test.tsx`.

- [ ] **Step 2: Write the failing tests in `parse.test.ts`.**

  ```ts
  const values = (s: string) => { const r = parseCron(s); if (!r.ok) throw new Error(r.error.message); return r.value }
  it('parses a plain expression', () => {
    const s = values('0 3 * * 1-5')
    expect(s.minute.values).toEqual([0]); expect(s.hour.values).toEqual([3])
    expect(s.dayOfMonth.values).toHaveLength(31); expect(s.dayOfMonth.star).toBe(true)
    expect(s.dayOfWeek.values).toEqual([1, 2, 3, 4, 5]); expect(s.dayOfWeek.star).toBe(false)
  })
  it.each([
    ['*/15 * * * *', 'minute', [0, 15, 30, 45]],
    ['10-20/5 * * * *', 'minute', [10, 15, 20]],
    ['50/5 * * * *', 'minute', [50, 55]],
    ['*/90 * * * *', 'minute', [0]],
    ['0 9,17 * * *', 'hour', [9, 17]],
    ['0 0 * jan,Mar-may *', 'month', [1, 3, 4, 5]],
    ['0 0 * * mon-fri', 'dayOfWeek', [1, 2, 3, 4, 5]],
    ['0 0 * * 5-7', 'dayOfWeek', [0, 5, 6]],
    ['0 0 * * 0-7', 'dayOfWeek', [0, 1, 2, 3, 4, 5, 6]],
    ['0 0 * * SUN,7', 'dayOfWeek', [0]],
  ])('%s → %s %j', (src, field, expected) => expect(values(src)[field as FieldName].values).toEqual(expected))
  it('treats */2 day-of-month as a star field', () => expect(values('0 0 */2 * 1').dayOfMonth.star).toBe(true))
  it.each([['@yearly', '0 0 1 1 *'], ['@annually', '0 0 1 1 *'], ['@monthly', '0 0 1 * *'], ['@weekly', '0 0 * * 0'],
           ['@daily', '0 0 * * *'], ['@midnight', '0 0 * * *'], ['@hourly', '0 * * * *'], ['@DAILY', '0 0 * * *']])(
    'expands %s', (short, long) => expect(values(short)).toEqual(values(long)))
  it('ignores surrounding whitespace and one pair of quotes', () => {
    expect(values("  '0 3 * * *'\n")).toEqual(values('0 3 * * *'))
    expect(values('"*/5\t* * * *"')).toEqual(values('*/5 * * * *'))
  })
  it.each([
    ['0 25 * * *', 'hour: 25 is out of range 0–23', 3],
    ['60 * * * *', 'minute: 60 is out of range 0–59', 1],
    ['0 0 0 * *', 'day of month: 0 is out of range 1–31', 5],
    ['0 0 * 13 *', 'month: 13 is out of range 1–12', 7],
    ['0 0 * * 8', 'day of week: 8 is out of range 0–7', 9],
    ['5-1 * * * *', 'minute: range 5-1 goes backwards', 1],
    ['*/0 * * * *', 'minute: step must be at least 1', 1],
    ['0 0 * * FOO', 'day of week: "FOO" is not a valid value', 9],
    ['1,,2 * * * *', 'minute: empty item in list', 1],
    ['0 0 ? * *', 'day of month: "?" is not supported (Quartz syntax)', 5],
    ['0 0 L * *', 'day of month: "L" is not supported (Quartz syntax)', 5],
    ['0 0 * * 1#2', 'day of week: "#" is not supported (Quartz syntax)', 9],
  ])('rejects %j', (src, message, column) => expect(parseCron(src)).toEqual(err(message, { line: 1, column })))
  it('explains the field count, with hints for crontab lines and Quartz', () => {
    const four = parseCron('0 3 * *'); expect(!four.ok && four.error.message).toBe('Expected 5 fields (minute hour day-of-month month day-of-week), found 4.')
    for (const src of ['0 3 * * * /usr/bin/backup.sh', '0 0 3 * * ?', '0 0 3 * * ? 2027']) {
      const r = parseCron(src)
      expect(!r.ok && r.error.message).toMatch(/found [67]\. If this is a crontab line, remove the command; seconds and year fields \(Quartz\) are not supported\.$/)
    }
  })
  it('rejects @reboot and unknown shortcuts', () => {
    expect(parseCron('@reboot')).toEqual(err('@reboot runs once at startup, so it has no schedule to show.'))
    expect(parseCron('@often')).toEqual(err('Unknown shortcut "@often". Use @yearly, @annually, @monthly, @weekly, @daily, @midnight or @hourly.'))
  })
  it('rejects empty input without throwing', () => expect(parseCron('   ').ok).toBe(false))
  ```
  The column is the 1-based offset of the field's first character in the original input. Error results carry `{ line: 1, column }` only for per-field errors.

- [ ] **Step 3: Run `npx vitest run src/tools/cron-checker/parse.test.ts`.** Expected: FAIL (`parseCron` not defined).

- [ ] **Step 4: Implement `parseCron(input: string): Result<CronSchedule>` in `parse.ts`.**
  - Field ranges: minute 0–59, hour 0–23, day of month 1–31, month 1–12, day of week 0–7.
  - Check for Quartz characters (`?`, `L`, `W`, `#`) before the generic "not a valid value" error. Report the offending character, not the whole token.
  - Name lookup only applies to the month and day-of-week fields.
  - Fold 7 into 0 when building `values`.
  - Strip quotes only when the first and last characters are the same `'` or `"`.

- [ ] **Step 5: Run the same command.** Expected: PASS.

- [ ] **Step 6: Commit.** `git add src/tools/cron-checker && git commit -m "feat(cron-checker): scaffold and parse cron expressions"`

---

### Task 2: Next runs and time formatting

**Files:**
- Create: `src/tools/cron-checker/runs.ts`, `src/tools/cron-checker/runs.test.ts`

**Interfaces:**
- Consumes: `parseCron`, `CronSchedule` (Task 1).
- Produces:
  ```ts
  export const HORIZON_YEARS = 8
  export function nextRuns(schedule: CronSchedule, from: Date, count: number, timeZone: string): Result<Date[]>
  export function formatRun(at: Date, timeZone: string): { text: string; offset: string } // 'Wed 2026-12-02 10:00', 'UTC+07:00'
  ```

- [ ] **Step 1: Write the failing tests in `runs.test.ts`.**

  ```ts
  const runs = (src: string, from: string, tz = 'UTC', count = 5) => {
    const p = parseCron(src); if (!p.ok) throw new Error(p.error.message)
    const r = nextRuns(p.value, new Date(from), count, tz); if (!r.ok) throw new Error(r.error.message)
    return r.value.map((d) => d.toISOString())
  }
  it('lists weekday runs', () => expect(runs('0 3 * * 1-5', '2026-12-01T12:00:00Z')).toEqual([
    '2026-12-02T03:00:00.000Z', '2026-12-03T03:00:00.000Z', '2026-12-04T03:00:00.000Z',
    '2026-12-07T03:00:00.000Z', '2026-12-08T03:00:00.000Z']))
  it('is strictly after from, at whole minutes', () => {
    expect(runs('* * * * *', '2026-12-01T10:30:15Z', 'UTC', 1)).toEqual(['2026-12-01T10:31:00.000Z'])
    expect(runs('* * * * *', '2026-12-01T10:30:00Z', 'UTC', 1)).toEqual(['2026-12-01T10:31:00.000Z'])
  })
  it('ORs restricted day fields', () => expect(runs('0 0 13 * 5', '2026-12-01T00:00:00Z')).toEqual([
    '2026-12-04T00:00:00.000Z', '2026-12-11T00:00:00.000Z', '2026-12-13T00:00:00.000Z',
    '2026-12-18T00:00:00.000Z', '2026-12-25T00:00:00.000Z']))
  it('ANDs when day of month is a star field', () =>
    expect(runs('0 0 */2 * 1', '2026-12-01T00:00:00Z', 'UTC', 2)).toEqual(['2027-01-11T00:00:00.000Z', '2027-01-25T00:00:00.000Z']))
  it('finds leap days', () => expect(runs('0 0 29 2 *', '2026-12-01T00:00:00Z', 'UTC', 1)).toEqual(['2028-02-29T00:00:00.000Z']))
  it('evaluates in the given zone', () =>
    expect(runs('0 3 * * *', '2026-12-01T00:00:00Z', 'Asia/Ho_Chi_Minh', 1)).toEqual(['2026-12-01T20:00:00.000Z']))
  it('skips a wall time lost to spring-forward', () =>
    expect(runs('30 2 * * *', '2027-03-13T12:00:00Z', 'America/New_York', 1)).toEqual(['2027-03-15T06:30:00.000Z']))
  it('fires once in a fall-back overlap, at the first occurrence', () =>
    expect(runs('30 1 * * *', '2027-11-06T12:00:00Z', 'America/New_York', 2)).toEqual(['2027-11-07T05:30:00.000Z', '2027-11-08T06:30:00.000Z']))
  it('reports a schedule that never runs, quickly', () => {
    const p = parseCron('0 0 30 2 *'); if (!p.ok) throw new Error()
    const t = performance.now()
    expect(nextRuns(p.value, new Date('2026-12-01T00:00:00Z'), 5, 'UTC')).toEqual(err('This schedule never runs (checked 8 years ahead).'))
    expect(performance.now() - t).toBeLessThan(200)
  })
  it.each([
    ['2026-12-02T03:00:00Z', 'Asia/Ho_Chi_Minh', 'Wed 2026-12-02 10:00', 'UTC+07:00'],
    ['2026-12-02T03:00:00Z', 'UTC', 'Wed 2026-12-02 03:00', 'UTC+00:00'],
    ['2026-12-02T03:00:00Z', 'Asia/Kolkata', 'Wed 2026-12-02 08:30', 'UTC+05:30'],
    ['2026-12-02T03:00:00Z', 'America/New_York', 'Tue 2026-12-01 22:00', 'UTC-05:00'],
  ])('formats %s in %s', (iso, tz, text, offset) => expect(formatRun(new Date(iso), tz)).toEqual({ text, offset }))
  ```
  If `nextRuns` finds fewer than `count` but at least one run within the horizon, it returns what it found. It returns the "never runs" error only when it finds zero.

- [ ] **Step 2: Run `npx vitest run src/tools/cron-checker/runs.test.ts`.** Expected: FAIL.

- [ ] **Step 3: Implement `nextRuns` and `formatRun` in `runs.ts`.** The tests don't fix the search algorithm, so use this one:
  ```
  wallParts(instant, tz) via a cached Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year/month/day/hour/minute numeric, weekday: 'short' }).formatToParts
  offsetMs(instant, tz) = Date.UTC(wallParts…) − instant floored to the minute
  toInstant(y, mo, d, h, mi, tz):
    w = Date.UTC(y, mo−1, d, h, mi)
    candidates = { w − offsetMs(w − 1 day), w − offsetMs(w + 1 day) }
    keep candidates whose wallParts round-trip to (y, mo, d, h, mi); return the smallest, or null (DST gap)
  search: start at the wall date of `from` in tz; for each calendar day up to HORIZON_YEARS × 366 days
    (step with Date.UTC arithmetic; weekday from new Date(Date.UTC(y,m-1,d)).getUTCDay()):
    skip unless month matches and the day passes the Vixie day rule;
    for each hour, then each minute in the sorted values: t = toInstant(...); if t && t > from, collect; stop at count
  ```
  Day-of-month values 29–31 simply never match in shorter months. `formatRun` builds `text` from `wallParts` (`ddd YYYY-MM-DD HH:mm`) and `offset` from `offsetMs`, as `UTC±HH:MM`.

- [ ] **Step 4: Run the same command.** Expected: PASS.

- [ ] **Step 5: Commit.** `git commit -am "feat(cron-checker): compute next runs in UTC or a local zone"` (add `runs*.ts` first).

---

### Task 3: English description and field breakdown

**Files:**
- Create: `src/tools/cron-checker/describe.ts`, `src/tools/cron-checker/describe.test.ts`

**Interfaces:**
- Consumes: `CronSchedule`, `CronItem`, `FIELD_LABELS`, `parseCron` (Task 1).
- Produces:
  ```ts
  export function describeCron(schedule: CronSchedule): string
  export function describeFields(schedule: CronSchedule): Array<{ label: string; source: string; meaning: string }>
  ```

- [ ] **Step 1: Write the failing tests in `describe.test.ts`.**

  ```ts
  const d = (s: string) => { const r = parseCron(s); if (!r.ok) throw new Error(r.error.message); return describeCron(r.value) }
  it.each([
    ['* * * * *', 'Every minute'],
    ['*/15 * * * *', 'Every 15 minutes'],
    ['0 * * * *', 'Every hour at minute 0'],
    ['@hourly', 'Every hour at minute 0'],
    ['@daily', 'At 00:00'],
    ['0 3 * * 1-5', 'At 03:00, Monday through Friday'],
    ['0 9,17 * * MON', 'At 09:00 and 17:00, on Monday'],
    ['0 0 * * 0,6', 'At 00:00, on Sunday and Saturday'],
    ['0 0 * * 7', 'At 00:00, on Sunday'],
    ['30 9 1 * *', 'At 09:30, on day 1 of the month'],
    ['@yearly', 'At 00:00, on day 1 of the month, in January'],
    ['0 0 1 jan-mar *', 'At 00:00, on day 1 of the month, January through March'],
    ['0 0 13 * 5', 'At 00:00, on day 13 of the month or on Friday'],
  ])('%s → %s', (src, text) => expect(d(src)).toBe(text))
  it('falls back to a per-field sentence for irregular times', () => {
    const text = d('5 */2 * * *')
    expect(text).toMatch(/minute 5/); expect(text).toMatch(/every 2/)
  })
  it('breaks down fields', () => {
    const r = parseCron('0 3 * * 1-5'); if (!r.ok) throw new Error()
    expect(describeFields(r.value)).toEqual([
      { label: 'minute', source: '0', meaning: '0' }, { label: 'hour', source: '3', meaning: '3' },
      { label: 'day of month', source: '*', meaning: 'every' }, { label: 'month', source: '*', meaning: 'every' },
      { label: 'day of week', source: '1-5', meaning: 'Mon–Fri' }])
  })
  it.each([['*/15', 'every 15'], ['10-20/5', 'every 5 from 10 to 20'], ['50/5', 'every 5 from 50'], ['1,3', '1, 3']])(
    'field meaning of minute %s', (src, meaning) => {
      const r = parseCron(`${src} * * * *`); if (!r.ok) throw new Error()
      expect(describeFields(r.value)[0]?.meaning).toBe(meaning)
    })
  ```
  For shortcuts, `source` is the expanded field text (`@daily` gives `'0'`, `'0'`, `'*'`, `'*'`, `'*'`).

- [ ] **Step 2: Run `npx vitest run src/tools/cron-checker/describe.test.ts`.** Expected: FAIL.

- [ ] **Step 3: Implement `describeCron` and `describeFields` in `describe.ts`.** Build the sentence as time part + day part + month part, joined with `, `.
  - **Time part:**
    - both minute and hour star → `Every minute`;
    - minute `*/n` and hour star → `Every n minutes`;
    - single minute and hour star → `Every hour at minute M`;
    - minute and hour both made only of single values, with at most 4 combinations → `At HH:MM` joined by `, ` and a final ` and `;
    - anything else → a per-field fallback built from `describeFields` meanings.
  - **Day part** (empty when both day fields are stars):
    - a day-of-week range → `Monday through Friday`;
    - a day-of-week list → `on Sunday and Saturday`;
    - a day-of-month → `on day N of the month`;
    - when both day fields are restricted, join them with ` or `.
  - **Month part:** a single month → `in January`; a range → `January through March`.
  - Use full names in the sentence and short names (`Mon`, `Jan`) in field meanings.

- [ ] **Step 4: Run the same command.** Expected: PASS.

- [ ] **Step 5: Commit.** `git add src/tools/cron-checker/describe* && git commit -m "feat(cron-checker): describe expressions in English"`

---

### Task 4: Tool UI

**Files:**
- Modify: `src/tools/cron-checker/Tool.tsx`, `src/tools/cron-checker/Tool.test.tsx`

**Interfaces:**
- Consumes: `parseCron` (Task 1), `nextRuns` and `formatRun` (Task 2), `describeCron` and `describeFields` (Task 3). From `@/kit`: `ToolPage`, `Stack`, `TextInput`, `TextOutput`, `OptionSelect`, `useToolOption`.

- [ ] **Step 1: Write the failing smoke tests in `Tool.test.tsx`** (`userEvent`, no router):
  - Typing `0 3 * * 1-5` into the field labelled `Cron expression` makes `getByLabelText('Description')` have the value `At 03:00, Monday through Friday`. The table named `Next 5 runs` (`getByRole('table', { name: 'Next 5 runs' })`) has 5 body rows. The column headers are `UTC` and `Local`.
  - Typing `0 25 * * *` shows `getByRole('alert')` with the text `hour: 25 is out of range 0–23`, and the description is `''`.
  - With empty input, `queryByRole('alert')` and `queryByRole('table')` are both null.
  - The radio `getByRole('radio', { name: 'UTC' })` is checked by default. After clicking `Local` it's checked, and it stays checked after unmount and a fresh render, because it's persisted.
  - The input has focus on render.

- [ ] **Step 2: Run `npx vitest run src/tools/cron-checker/Tool.test.tsx`.** Expected: FAIL.

- [ ] **Step 3: Implement `Tool.tsx`.**
  - State is `useState('')`. The option is `useToolOption<'utc' | 'local'>(tool.slug, 'zone', 'utc')`.
  - The zone is `'UTC'`, or `Intl.DateTimeFormat().resolvedOptions().timeZone` for Local.
  - When the input isn't blank, run `parseCron`, then `nextRuns(schedule, new Date(), 5, zone)`. The input's `error` is the first error of the two.
  - Layout, inside `<ToolPage tool={tool}><Stack>`:
    - `TextInput` (label `Cron expression`, `rows={1}`, `autoFocus`, placeholder `0 3 * * 1-5`);
    - `OptionSelect` (label `Schedule runs in`, options UTC / Local);
    - `TextOutput` (label `Description`, `rows={1}`);
    - a `<dl>` of `describeFields`, showing label, source and meaning;
    - a `<table>` with `<caption>Next 5 runs</caption>` and columns `#`, `UTC`, `Local`. The Local cell is `formatRun(at, localZone).text` followed by the offset in `text-muted-foreground`. Always use the browser zone for the Local column, whatever the option says.
  - Use token classes only (`border-border`, `text-muted-foreground`, `tabular-nums`). Render the fields list and table only when there is a successful result.

- [ ] **Step 4: Run the same command.** Expected: PASS.

- [ ] **Step 5: Verify everything.** Run `npm run verify`. Expected: lint, tests, build and check-dist all pass. The build log shows a separate `assets/Tool-*.js` chunk count of 8.

- [ ] **Step 6: Check in a browser.** Run `npm run build && npm run preview` and open `/cron-checker`. In both the dark and light themes, check that:
  - the table reads cleanly at widths under and over 720px;
  - the offsets are muted but legible;
  - an error appears inline;
  - switching UTC/Local changes the runs for an expression like `0 3 * * *`.

- [ ] **Step 7: Commit.** `git add src/tools/cron-checker && git commit -m "feat(cron-checker): tool page with description, fields and next runs"`

---

### Task 5: Syntax hint (spec addendum)

**Files:**
- Create: `src/tools/cron-checker/SyntaxHint.tsx`
- Modify: `src/tools/cron-checker/Tool.tsx`, `src/tools/cron-checker/Tool.test.tsx`

**Interfaces:**
- Consumes: `parseCron` (parse.ts), `describeCron` (describe.ts), `useToolOption` from `@/kit`.
- Produces: `export const EXAMPLES = ['*/15 * * * *', '0 9 * * 1-5', '0 0 1 * *', '30 2 * * 0'] as const` and `export function SyntaxHint({ onPick }: { onPick(expression: string): void })` in `SyntaxHint.tsx`.

- [ ] **Step 1: Write the failing tests in `Tool.test.tsx`.**
  - `getByText('Syntax')` is present. The `<details>` element (`closest('details')`) is not `open` by default.
  - After clicking `Syntax`, the details element is `open`, and it is still open after unmount and a fresh render (persisted).
  - Once open, there's a button named `Use 0 9 * * 1-5` (accessible name). Clicking it sets the input `.value` to `'0 9 * * 1-5'`. The Description has the value `'At 09:00, Monday through Friday (UTC)'`.
  - Each example's caption equals `describeCron` of that example (check one: `getByText('Every 15 minutes')` is inside the hint).
  - The hint shows the text `0 and 7 = Sunday`, `*/15`, and `@daily`.
- [ ] **Step 2: Run `npx vitest run src/tools/cron-checker/Tool.test.tsx`.** Expected: FAIL.
- [ ] **Step 3: Implement `SyntaxHint.tsx` and place it directly under the `TextInput` in `Tool.tsx`.**
  - Use `<details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>` with `<summary>Syntax</summary>`. The option is `useToolOption(tool.slug, 'syntaxOpen', false)`. `tool` comes from `./index`.
  - Inside: a compact grid of the five fields with their ranges, an operator list, and a shortcuts line, with copy as in the spec addendum. Then the examples as kit `Button`s (`variant` ghost or outline, `aria-label={'Use ' + expr}`), each showing the expression in mono and its `describeCron` caption in `text-muted-foreground`.
  - `onPick` calls the tool's `setInput`. Tokens only, matching the dense terminal look.
- [ ] **Step 4: Run the same command, then `npm run verify`.** Expected: PASS; verify exits 0.
- [ ] **Step 5: Commit.** `git add src/tools/cron-checker && git commit -m "feat(cron-checker): collapsible syntax hint with clickable examples"`
