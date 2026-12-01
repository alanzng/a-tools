# IP Lookup: Verified Crawler Detection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The IP Lookup tool highlights addresses that appear in published crawler IP lists (Googlebot, GPTBot …). It checks offline, as you type.

**Architecture:**
- A dev-time Node script fetches the operators' published lists and writes a committed `bots.json`.
- The data holds no URLs, and only `bots.ts` imports it, so it stays in the tool's lazy chunk.
- `bots.ts` is a pure matcher (most specific prefix wins).
- `Tool.tsx` shows a badge or a muted "not in lists" line.
- No runtime network.

**Tech Stack:** Node 22 (`fetch`, `node:net`), TypeScript strict, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-01-ip-lookup-design.md`, the section "Addendum: verified crawler detection". The earlier sections describe the existing tool.

## Global Constraints

- **The source URLs and labels are the addendum's table, verbatim.** List order = table order, and it is the tie-break order.
- **Bot labels, exactly:**
  - `Googlebot`, `Google special crawler`, `Google user-triggered fetcher` (operator `Google`);
  - `Bingbot` (`Microsoft`);
  - `Applebot` (`Apple`);
  - `DuckDuckBot / DuckAssistBot` (`DuckDuckGo`);
  - `GPTBot`, `ChatGPT-User`, `OAI-SearchBot` (`OpenAI`);
  - `PerplexityBot`, `Perplexity-User` (`Perplexity`);
  - `CCBot` (`Common Crawl`).
- Where one label has two URLs (Google user-triggered fetcher, DuckDuckGo), it becomes one list, with its prefixes de-duplicated.
- **The URLs live only in `scripts/update-bot-ranges.mjs`.** They are never in `bots.json` or `src/`.
- **The script is run by hand only:** never in build, CI or `verify`.
- **The copy, exactly:**
  - the badge: `✓ Verified crawler: <bot> (<operator>)`, with the title `List updated <YYYY-MM-DD>`;
  - no match: `Not in known crawler lists (updated <YYYY-MM-DD>)`.
- **Badge colours:** the `bg-primary text-primary-foreground` tokens. That pair is already checked in `src/app/tokens.test.ts`.
- **No crawler line for non-public kinds** (`isLookupable(kind) === false`).
- `npm run verify` passes at the end of every task.

## Review Focus

1. **An upstream list is down or changed shape.** This covers a 404 HTML page, a missing `prefixes` array, an empty list or a malformed CIDR. Expect the script to exit 1, naming the URL, with `bots.json` left untouched. → Task 1 tests `rejects …`.
2. **A published prefix has host bits set** (`66.249.66.1/27`). Expect it to still match the whole /27. → Task 2 test `masks host bits`.
3. **IPv4-mapped input** (`::ffff:66.249.66.1`). Expect it to match the IPv4 list. → Task 2 test `matches IPv4-mapped by inner address`.
4. **Single-address and edge addresses:** a /32 or /128 prefix, and the first and last address of a range. Expect a match at both edges and none one step outside. → Task 2 test `prefix edges`.
5. **IPv4 and IPv6 never cross-match.** `::/0`-style v6 prefixes must not catch IPv4 addresses, and the reverse. → Task 2 test `versions never cross-match`.

---

### Task 1: Refresh script and generated `bots.json`

**Files:**
- Create:
  - `scripts/update-bot-ranges.mjs`;
  - `scripts/update-bot-ranges.d.mts`;
  - `scripts/update-bot-ranges.test.ts`;
  - `src/tools/ip-lookup/bots.json` (generated).
- Modify:
  - `package.json` (scripts);
  - `AGENTS.md` (the Commands block);
  - `README.md:25` (the "Also available" line).

**Interfaces:**
- Produces, for Task 2, `bots.json` in this shape:
  ```ts
  interface BotsData {
    updated: string // YYYY-MM-DD, the newest list date
    lists: { operator: string; bot: string; updated: string; v4: string[]; v6: string[] }[]
  }
  ```
  Each list's `updated` is the newest `creationTime` among its URLs, shown as `YYYY-MM-DD`. Prefixes are de-duplicated and sorted (lexical sort is fine; it is only there for stable diffs), and v4 and v6 are split by the key they came from (`ipv4Prefix` / `ipv6Prefix`).
- In the script:
  - `export const SOURCES: { operator: string; bot: string; urls: string[] }[]`;
  - `export function buildBots(fetched: { source: { operator: string; bot: string; urls: string[] }; bodies: unknown[] }[]): BotsData`. It is pure and throws `Error` with a message naming the URL on invalid input.
  - The main block runs only when the file is executed directly (same guard as `scripts/new-tool.mjs:101`).
- Main behaviour:
  1. fetch every URL;
  2. any non-2xx or non-JSON response → print the URL and exit 1;
  3. call `buildBots`;
  4. write `src/tools/ip-lookup/bots.json` (2-space JSON plus a trailing newline) only after everything has succeeded;
  5. print one line per list, `<bot>: <v4 count> v4, <v6 count> v6, updated <date>`.

- [ ] **Step 1: Write the failing tests.** Use `// @vitest-environment node`, following `scripts/new-tool.test.ts`. Write `buildBots` tests with inline bodies:
  - `builds lists in source order`:
    - two sources give `lists[i].bot` in the same order;
    - v4 and v6 are split correctly;
    - top-level `updated` is the max of the list dates, sliced to `YYYY-MM-DD`.
  - `merges and de-duplicates a label's URLs`: two identical bodies for one source give each prefix once, and `updated` is the newer of the two `creationTime`s.
  - `keeps host-bit prefixes as published`: `66.249.66.1/27` is kept verbatim. Masking happens in the matcher.
  - `rejects a body without prefixes`: `{}` throws, and the message contains the URL.
  - `rejects an empty list`: `{creationTime, prefixes: []}` throws.
  - `rejects malformed CIDRs`: each of `1.2.3.4/33`, `1.2.3/24`, `::1/129`, `zz::/16` and `1.2.3.4` (no length) throws.
  - `SOURCES matches the spec`:
    - there are 12 entries;
    - the bot labels are in the Global Constraints order;
    - the Google user-triggered fetcher and DuckDuckGo entries have 2 URLs each;
    - every URL starts with `https://`.

- [ ] **Step 2: Run the tests and see them fail.** Run `npx vitest run scripts/update-bot-ranges.test.ts`. Expected: FAIL (the module is missing).

- [ ] **Step 3: Implement `scripts/update-bot-ranges.mjs` and its `.d.mts`.**
  - Validate addresses with `node:net` `isIPv4` / `isIPv6`.
  - The prefix length must be an integer: 0–32 for v4, 0–128 for v6.

- [ ] **Step 4: Run the tests and see them pass.** Run `npx vitest run scripts/update-bot-ranges.test.ts`. Expected: PASS.

- [ ] **Step 5: Add the command and generate the data.**
  - Add the script `"update-bot-ranges": "node scripts/update-bot-ranges.mjs"`.
  - Add `npm run update-bot-ranges  # refresh ip-lookup crawler ranges (manual, needs network)` to the AGENTS.md Commands block, and mention it in the README "Also available" line.
  - Run `npm run update-bot-ranges`. Expected:
    - 12 lines of counts, with roughly Googlebot ~300, Bingbot ~29, GPTBot ~18 and CCBot ~5 prefixes;
    - `bots.json` written at about 60 KB;
    - `grep -c "http" src/tools/ip-lookup/bots.json` gives `0`.

- [ ] **Step 6: Run `npm run verify`.** Expected: pass. `bots.json` is not imported yet, so the bundle is unchanged.

- [ ] **Step 7: Commit.**
  ```bash
  git add scripts/update-bot-ranges.mjs scripts/update-bot-ranges.d.mts scripts/update-bot-ranges.test.ts src/tools/ip-lookup/bots.json package.json AGENTS.md README.md
  git commit -m "feat(ip-lookup): crawler range refresh script and data"
  ```

### Task 2: `bots.ts` matcher

**Files:**
- Create: `src/tools/ip-lookup/bots.ts`, `src/tools/ip-lookup/bots.test.ts`
- Modify: `src/tools/ip-lookup/logic.ts` (one new export, reusing its existing parsers)

**Interfaces:**
- Consumes:
  - `ParsedIp` and `parseIp` from `./logic`;
  - the `BotsData` shape from Task 1.
- Produces:
  ```ts
  // logic.ts
  export function addressValue(address: string): { version: 4 | 6; value: bigint } | null
  // bots.ts
  export type BotsData = { updated: string; lists: { operator: string; bot: string; updated: string; v4: string[]; v6: string[] }[] }
  export interface CrawlerMatch { operator: string; bot: string; updated: string }
  export const BOTS: BotsData            // the imported ./bots.json
  export function matchCrawler(ip: ParsedIp, data?: BotsData): CrawlerMatch | null  // default data = BOTS
  ```
  - `addressValue` takes a plain address (no `/len`). It returns `null` for anything `parseIp` rejects.
  - `matchCrawler` matches on `ip.lookupAddress`, so a mapped address is matched as IPv4.
  - Ranges are parsed once per `data` object and cached (e.g. in a `WeakMap`).
  - The base is masked with the prefix length.
  - The match is the candidate with the largest prefix length. On a tie, the lowest list index wins.
  - Invalid prefixes in `data` are skipped and never thrown.

- [ ] **Step 1: Write the failing tests** in `bots.test.ts`. Use an inline `FIX: BotsData` with three lists:
  - A: `Googlebot` (`Google`), updated `2026-12-01`, with v4 `['66.249.64.0/19']` and v6 `['2001:4860:4801:10::/64']`;
  - B: `GPTBot` (`OpenAI`), with v4 `['66.249.66.0/24', '20.15.240.64/28']`;
  - C: `Wide`, with v4 `['66.0.0.0/8']` and v6 `['::/0']`.

  Tests (with `p = (s) => parseIp(s).value`, asserting ok first):
  - `matches the most specific prefix`:
    - `66.249.66.1` → GPTBot (/24 beats /19 and /8);
    - `66.249.64.1` → Googlebot;
    - `66.1.1.1` → Wide.
  - `tie goes to the earlier list`: two lists with the same `/24` → the first list wins.
  - `prefix edges`:
    - `20.15.240.64` and `20.15.240.79` → GPTBot;
    - `20.15.240.80` → null;
    - a `/32` list matches only its exact address.
  - `masks host bits`: a list with `66.249.66.1/27` matches `66.249.66.0` and `66.249.66.31`, but not `66.249.66.32`.
  - `matches IPv6`: `2001:4860:4801:10::5` → Googlebot.
  - `matches IPv4-mapped by inner address`: `::ffff:66.249.66.1` → GPTBot.
  - `versions never cross-match`:
    - with a fixture of one list holding only v6 `::/0`, `8.8.8.8` → null;
    - with a fixture of one list holding only v4 `0.0.0.0/0`, `2001:db8::1` → null.
  - `skips invalid prefixes`: data with `['nonsense', '1.2.3.4/40', '66.249.66.0/24']` still matches `66.249.66.1`, without throwing.
  - `addressValue`:
    - `1.2.3.4` → `{version: 4, value: 16909060n}`;
    - `::1` → `{version: 6, value: 1n}`;
    - `nope` → null.
  - `real data smoke`:
    - `BOTS.lists[0].bot === 'Googlebot'`;
    - `BOTS.updated` matches `/^\d{4}-\d{2}-\d{2}$/`;
    - the first address of `BOTS.lists[0].v4[0]` (take the base before `/`) matches `Googlebot`.

- [ ] **Step 2: Run the tests and see them fail.** Run `npx vitest run src/tools/ip-lookup/bots.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement `addressValue` in `logic.ts` and `bots.ts`.** Do this as described above. `bots.ts` imports `./bots.json` (Vite JSON import) and casts it once to `BotsData`.

- [ ] **Step 4: Run the tests and see them pass.** Run `npx vitest run src/tools/ip-lookup`. Expected: PASS (the existing logic, api and Tool tests too).

- [ ] **Step 5: Run `npm run verify`.** Expected: pass. Nothing imports `bots.ts` yet.

- [ ] **Step 6: Commit.** Commit with `git commit -m "feat(ip-lookup): match addresses against crawler ranges"`.

### Task 3: Badge in `Tool.tsx`

**Files:**
- Modify: `src/tools/ip-lookup/Tool.tsx` (around the facts line, ~line 120), `src/tools/ip-lookup/Tool.test.tsx`

**Interfaces:**
- Consumes, from Task 2: `matchCrawler`, `BOTS`, `CrawlerMatch` from `./bots`.

**Behaviour:**
- Compute `const crawler = ip && isLookupable(ip.kind) ? matchCrawler(ip) : null` during render. There is no state, and it updates as you type.
- **On a match,** directly under the facts line, render `<span title={`List updated ${crawler.updated}`} className="… bg-primary text-primary-foreground …">✓ Verified crawler: {bot} ({operator})</span>`. Use the existing radius and spacing tokens and a semibold weight.
- **A valid public address with no match** shows a muted line (`text-muted-foreground`, `text-xs`): `Not in known crawler lists (updated ${BOTS.updated})`.
- **Non-public, invalid or empty input:** nothing is shown.

- [ ] **Step 1: Write the failing tests** in `Tool.test.tsx`, with no fetch involved.
  - `highlights a verified crawler`:
    - type the first address of `BOTS.lists[0].v4[0]`, imported from `./bots`;
    - the text `✓ Verified crawler: Googlebot (Google)` is shown;
    - its element has `title` matching `/^List updated \d{4}-\d{2}-\d{2}$/`;
    - `fetch` is not called.
  - `says not in lists for an ordinary public address`: typing `1.1.1.1` shows `Not in known crawler lists (updated ${BOTS.updated})`.
  - `no crawler line for private or invalid input`:
    - `192.168.1.1` shows neither text;
    - `1.2.3` shows neither text;
    - empty input shows neither text.

- [ ] **Step 2: Run the tests and see them fail.** Run `npx vitest run src/tools/ip-lookup/Tool.test.tsx`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement it** following the behaviour above.

- [ ] **Step 4: Run the tests and see them pass.** Run `npx vitest run src/tools/ip-lookup`. Expected: PASS.

- [ ] **Step 5: Verify the bundle.**
  - Run `npm run verify`. Expected: pass.
  - Then run `grep -l "Googlebot" dist/assets/*.js`. Expected: only the ip-lookup `Tool-*.js` chunk, not `index-*.js`.

- [ ] **Step 6: Commit.** Commit with `git commit -m "feat(ip-lookup): highlight verified crawlers"`.
