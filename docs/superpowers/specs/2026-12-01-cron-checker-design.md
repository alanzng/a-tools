# Cron Checker — design

Date: 2026-12-01. Size: small change (one new tool folder). Binding parent spec: `2026-12-01-a-tools-design.md`.

## Intent

When the owner sees a cron expression in a crontab, a CI file or a Kubernetes manifest, they want to know quickly what it means and when it will fire. They also need to see that run time in UTC and in their local time, because the same expression fires at different moments depending on the machine's clock. This tool checks expressions; it doesn't build them.

## Goals

- Paste or type a cron expression and see three things, updating as you type:
  - a plain-English description;
  - a per-field breakdown;
  - the next 5 run times.
- An option, **Schedule runs in: UTC / Local**, that sets which clock the expression is evaluated against. UTC is the default because GitHub Actions and Kubernetes use it. The choice is saved with `useToolOption`.
- Each upcoming run is shown in both UTC and local time, side by side.
- Precise inline errors that name the field, e.g. `hour: 25 is out of range 0–23`.

## Non-goals

- Building expressions with pickers (an expression builder).
- Quartz or Spring syntax: a seconds field, year field, `?`, `L`, `W`, `#`. These get a clear error rather than partial support.
- Arbitrary IANA timezones (only UTC and the browser's local zone).
- `@reboot`, which has no run times. It gets an explanatory error.

## Anti-goals

- A description that disagrees with the run list. Both must come from the same parsed result.
- Any new dependency.

## Approaches considered

- **A. Hand-written `logic.ts` (picked).** Parser, next-run search and describer are all pure functions in the tool folder. There's no dependency and it fits the `Result<T>` and test-first style. One parse feeds both the description and the runs, so they can't drift apart.
- B. `cron-parser` + `cronstrue`. These are mature and give nicer wording. But `cron-parser` pulls in `luxon` (weight), their error messages don't match the kit style, and it adds two runtime dependencies.
- C. Own parser + `cronstrue` for the description only. The description and the run list could disagree on edge cases.

The owner picked A.

## Syntax supported

- 5 fields: `minute hour day-of-month month day-of-week`, separated by any whitespace. Leading and trailing whitespace is ignored.
- Each field accepts `*`, single values, ranges `a-b`, lists `a,b`, and steps `*/n` / `a-b/n` / `a/n`. `a/n` means from `a` to the field max.
- Month names `JAN`–`DEC` and weekday names `SUN`–`SAT`, case-insensitive. They work in ranges too.
- Day-of-week `0`–`7`, where both `0` and `7` mean Sunday.
- Shortcuts: `@yearly`/`@annually`, `@monthly`, `@weekly`, `@daily`/`@midnight`, `@hourly`.
- **Day rule (Vixie cron):** if both day-of-month and day-of-week are restricted (neither is `*`), a day matches when *either* matches. Otherwise both must match.

## Errors (logic never throws)

Each error is a `Result` error message. Where a position helps, it includes the 1-based column of the offending field.

- Wrong field count. 6 or 7 fields get a hint: "looks like Quartz/seconds syntax; only 5-field cron is supported".
- Out-of-range values, inverted ranges (`5-1`), a step of 0, unknown names, empty list items, unsupported characters (`?`, `L`, `W`, `#`).
- Unknown `@` shortcut. `@reboot` gets its own message.
- An expression that never fires, e.g. `0 0 30 2 *`: "never runs". The search horizon must cover leap days (`0 0 29 2 *`), so it's at least 8 years.

## Time semantics

- Logic functions take `now: Date` and `mode: 'utc' | 'local'` as arguments, so tests are deterministic.
- Runs are strictly after `now`, at minute resolution: seconds are dropped and the search starts at the next whole minute.
- In UTC mode, matching uses UTC calendar fields. In Local mode it uses the browser's local calendar fields.
- **DST, Local mode (my call):** a wall-clock time that doesn't exist (spring-forward gap) is skipped. A repeated wall-clock time (fall-back) fires once, at its first occurrence. This is documented in a test.

## UI

```
Cron expression            [autoFocus, single row]
  0 3 * * 1-5
Schedule runs in  (•) UTC  ( ) Local

Description
  At 03:00, Monday through Friday

Fields
  minute 0 · hour 3 · day of month every · month every · day of week Mon–Fri

Next 5 runs     UTC                       Local
  1             Wed 2026-12-02 03:00      Wed 2026-12-02 10:00 (UTC+07:00)
  …
```

- Uses `ToolPage`, `Stack`, `TextInput`, an `Option*` radio for the mode, and kit tokens only.
- The run list is a small table. Each local time shows its own offset, since DST can change the offset within the list.
- Empty input shows no output and no error.
- The description, fields and runs each have a copy affordance where `TextOutput` fits. A plain table is fine for runs.

## Placement (my calls)

- Slug: `cron-checker`. Name: "Cron Checker". Category: `converters`, the closest existing category, so the `Category` union doesn't change.
- Keywords: cron, crontab, schedule, expression, next run, utc, timezone, kubernetes, github actions.
- Everything lives in `src/tools/cron-checker/`. Nothing outside it changes.

## Left to the builder

- The exact wording of descriptions, as long as it's correct and consistent for common shapes: every N minutes, at HH:MM, ranges and lists of days and months. Odd combinations can fall back to a field-by-field sentence.
- Table markup and responsive layout within the kit's style.
- How the next-run search jumps forward (field-wise skipping is preferred to a minute-by-minute scan, but any approach that is fast for the 8-year horizon is fine).

## Addendum (2026-12-01): syntax hint

The owner asked for a hint that helps people *write* an expression. The tool still only checks expressions; it does not build them.

- **What:** a collapsible "Syntax" hint directly under the input, closed by default. Its open/closed state is saved with `useToolOption(slug, 'syntaxOpen', false)`.
- **Contents:**
  - field order and ranges: `minute 0-59`, `hour 0-23`, `day of month 1-31`, `month 1-12 or JAN-DEC`, `day of week 0-7 or SUN-SAT (0 and 7 = Sunday)`;
  - the operators `*` (any value), `,` (list, `1,15`), `-` (range, `1-5`), `/` (step, `*/15`);
  - the shortcuts `@yearly @monthly @weekly @daily @hourly`;
  - 4 clickable examples: `*/15 * * * *`, `0 9 * * 1-5`, `0 0 1 * *`, `30 2 * * 0`.
- **Behaviour:** clicking an example replaces the input with that expression, and the page updates as usual. Each example's caption is produced by `describeCron`, so captions cannot disagree with the rest of the page.
- **Approach (my call):** a native `<details>`/`<summary>` element. It's accessible and needs no new kit component. A placeholder-only hint was rejected as too thin. An always-open panel was rejected because it pushes the results down.
- Tokens only, nothing outside `src/tools/cron-checker/`.
