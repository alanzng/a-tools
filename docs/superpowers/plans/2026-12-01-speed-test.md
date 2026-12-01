# Speed Test Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `speed-test` tool that, on click, measures latency, download and upload against speed.cloudflare.com and shows a live Mbps number like fast.com.

**Architecture:** One tool folder.
- `logic.ts` is pure: stats, formatting, `server-timing` parsing, and the step-up planner.
- `engine.ts` is the only network code. It runs the three phases with `fetch`, the clock and Resource Timing injected, so it can be tested without a network.
- `Tool.tsx` drives the engine and renders its progress.

Outside the folder, the spec, AGENTS.md and the `check-dist` allowlist gain a second, named network exception.

**Tech Stack:** React 19, TypeScript strict, Vitest + Testing Library, `@/kit` components, lucide `Gauge` icon. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-01-speed-test-design.md`. Read it alongside this plan. Its "Measurement" and "Caps, deadlines and failures" sections are binding.

## Global Constraints

- **Descriptor:**
  - slug `speed-test`;
  - name `Speed Test`;
  - category `web`;
  - icon `Gauge`;
  - keywords `speed, internet, bandwidth, download, upload, latency, ping, mbps, fast`;
  - description `Measure your download, upload and latency against Cloudflare.`
- **Origin constant:** `https://speed.cloudflare.com`, which lives only in `engine.ts`.
  - Download and latency use `GET /__down?bytes=N&r=<n>`.
  - Upload uses `POST /__up?r=<n>`.
- **Every request** sets `cache: 'no-store'` and adds a unique `r` counter.
- **Click to start.** No request runs on mount or app load; only a click on **Start** / **Run again** starts one.
- **Results are never persisted or logged.** They live in `useState` only.
- **Imports** come only from `@/kit`, `./…` and npm (enforced by ESLint).
- **`logic.ts`** is pure and never throws.
- **Units:**
  - Mbps is decimal (10⁶ bit/s), shown to 3 significant figures; from 1000 Mbps it's shown in Gbps, also to 3 significant figures;
  - latency and jitter are whole ms;
  - Data used is MB (10⁶ bytes), rounded to an integer.
  - Any missing value shows `—`.
- **Copy, exactly:**
  - the note: `Sends test data to speed.cloudflare.com (Cloudflare sees your IP). Uses up to ~350 MB.`
  - the phase lines: `Measuring latency…`, `Download…`, `Upload…`
  - the buttons: `Start`, `Stop`, `Run again`
  - the errors:
    - `Speed test needs a network connection`
    - `speed.cloudflare.com did not respond as expected (<phase>)`
    - `Speed test timed out (<phase>)`

    where `<phase>` is `latency`, `download` or `upload`.
- **Colours:** tokens only. The big number uses `text-primary`.

## Review Focus

1. **Leaving the page mid-test.** Everything aborts, no state updates after unmount, and nothing keeps downloading. Pinned in Task 3: `aborts the run on unmount`.
2. **A very slow link (~1 Mbps).** The test finishes within the caps with a sensible sub-1 Mbps or ~1 Mbps result. It must not hang on a 100 MB request. Pinned in Task 2: `slow link stays within the caps`.
3. **Resource Timing missing or zeroed.** This happens when the browser hides timings (`responseStart === 0`) or there's no entry. The engine falls back to wall-clock time and never reports `Infinity` or `NaN`. Pinned in Task 2: `falls back to wall clock when timing is zeroed`.
4. **Run again after a finished or failed run.** Old results and the old error clear immediately, and a late progress event from the previous run can't overwrite the new one. Pinned in Task 3: `run again clears old results`.
5. **The service worker or HTTP cache answering test requests.** That would report a fake speed. Pinned in Task 3, Step 7: a check of the built `sw.js` plus a network-panel check in preview.

---

### Task 1: Scaffold and pure logic

**Files:**
- Create (via generator): `src/tools/speed-test/{index.ts,Tool.tsx,logic.ts,logic.test.ts,Tool.test.tsx}`
- Modify: `src/tools/speed-test/index.ts` (the descriptor per Global Constraints)
- Replace: `src/tools/speed-test/logic.ts`, `src/tools/speed-test/logic.test.ts`

**Interfaces — Produces:**

```ts
export type Phase = 'latency' | 'download' | 'upload'

export interface SpeedResult {
  downloadMbps: number | null
  uploadMbps: number | null
  latencyMs: number | null
  jitterMs: number | null
  colo: string | null
  bytesUsed: number
}
export const EMPTY_RESULT: SpeedResult // all null, bytesUsed 0

export interface PhasePlan {
  sizes: readonly (readonly [bytes: number, count: number])[]
  phaseMs: number
  maxBytes: number
}
export const PLAN: {
  latencyCount: 20
  download: PhasePlan // sizes [1e5,8],[1e6,6],[1e7,4],[2.5e7,2],[1e8,1]; phaseMs 10_000; maxBytes 250e6
  upload: PhasePlan   // sizes [1e5,8],[1e6,6],[1e7,4],[2.5e7,2],[5e7,1]; phaseMs 10_000; maxBytes 100e6
  stepUpBelowMs: 1000
  minSampleMs: 10
  stallMs: 15_000
  overallMs: 30_000
  percentile: 0.9
  liveWindowMs: 500
}

export function median(xs: readonly number[]): number | null
export function percentile(xs: readonly number[], p: number): number | null // linear interpolation
export function jitter(xs: readonly number[]): number | null // mean |x[i]-x[i-1]|, null if < 2 samples
export function speedMbps(bytes: number, ms: number): number | null // null if ms <= 0 or not finite
export function formatSpeed(mbps: number | null): { value: string; unit: 'Mbps' | 'Gbps' } | null
export function formatMs(ms: number | null): string   // '12 ms' or '—'
export function formatMB(bytes: number): string       // '212 MB'
export function parseServerTiming(header: string | null): number | null // sum of every dur=, null if none

export interface StepState { step: number; doneInStep: number; elapsedMs: number; bytes: number; stopped: boolean }
export const START_STEP: StepState // { step: 0, doneInStep: 0, elapsedMs: 0, bytes: 0, stopped: false }
export function nextSize(plan: PhasePlan, s: StepState): number | 'done'
export function afterSample(
  plan: PhasePlan,
  s: StepState,
  sample: { bytes: number; ms: number; failed: boolean },
): StepState
```

**Planner rules.** `nextSize` returns `'done'` when any of these is true:
- `stopped`;
- `elapsedMs >= phaseMs`;
- `bytes >= maxBytes`;
- the size it would return would push `bytes` past `maxBytes`.

It returns the current step's size while `doneInStep < count`.

`afterSample` does three things:
- It adds `bytes` and `ms`, and increments `doneInStep`.
- When a step's count is reached, it moves to the next step only if that last sample was not failed and `ms < PLAN.stepUpBelowMs` and a next step exists. Otherwise it sets `stopped`.
- A failed sample at any step above 0 sets `stopped`; this covers the 413 case.

- [ ] **Step 1: Scaffold.** Run `npm run new-tool speed-test`, then set the descriptor in `index.ts` per Global Constraints.

- [ ] **Step 2: Write the failing tests in `logic.test.ts`.**

```ts
describe('stats', () => {
  it('median: empty → null, odd, even', () => {
    expect(median([])).toBeNull(); expect(median([3, 1, 2])).toBe(2); expect(median([1, 2, 3, 4])).toBe(2.5)
  })
  it('percentile: p90 of 1..10 interpolates', () => expect(percentile([1,2,3,4,5,6,7,8,9,10], 0.9)).toBeCloseTo(9.1))
  it('percentile: single sample and empty', () => { expect(percentile([5], 0.9)).toBe(5); expect(percentile([], 0.9)).toBeNull() })
  it('jitter: mean consecutive diff', () => { expect(jitter([10, 12, 11, 15])).toBeCloseTo(7 / 3); expect(jitter([10])).toBeNull() })
  it('speedMbps: 1 MB in 80 ms is 100 Mbps; ms <= 0 is null', () => {
    expect(speedMbps(1e6, 80)).toBeCloseTo(100); expect(speedMbps(1e6, 0)).toBeNull(); expect(speedMbps(1e6, -1)).toBeNull()
  })
})

describe('format', () => {
  it('formatSpeed', () => {
    expect(formatSpeed(null)).toBeNull()
    expect(formatSpeed(0)).toEqual({ value: '0', unit: 'Mbps' })
    expect(formatSpeed(0.8512)).toEqual({ value: '0.851', unit: 'Mbps' })
    expect(formatSpeed(487.26)).toEqual({ value: '487', unit: 'Mbps' })
    expect(formatSpeed(999.6)).toEqual({ value: '1.00', unit: 'Gbps' })
    expect(formatSpeed(1234)).toEqual({ value: '1.23', unit: 'Gbps' })
  })
  it('formatMs / formatMB', () => {
    expect(formatMs(12.4)).toBe('12 ms'); expect(formatMs(null)).toBe('—'); expect(formatMB(212_400_000)).toBe('212 MB')
  })
})

describe('parseServerTiming', () => {
  it('missing or malformed → null', () => { expect(parseServerTiming(null)).toBeNull(); expect(parseServerTiming('cfL4;desc="x"')).toBeNull() })
  it('sums every dur', () => expect(parseServerTiming('cfSpeedEdge;dur=4, cfSpeedWorker;dur=23')).toBe(27))
})

describe('planner', () => {
  const plan = { sizes: [[100, 2], [1000, 1]] as const, phaseMs: 10_000, maxBytes: 10_000 }
  const step = (s: StepState, ms: number, failed = false) => afterSample(plan, s, { bytes: nextSize(plan, s) as number, ms, failed })
  it('repeats a size, then steps up when fast', () => {
    let s = START_STEP
    expect(nextSize(plan, s)).toBe(100); s = step(s, 50)
    expect(nextSize(plan, s)).toBe(100); s = step(s, 50)
    expect(nextSize(plan, s)).toBe(1000)
  })
  it('stops instead of stepping up when the last request was slow', () => {
    let s = step(START_STEP, 50); s = step(s, 1500)
    expect(nextSize(plan, s)).toBe('done')
  })
  it('stops at the time cap', () => expect(nextSize(plan, { ...START_STEP, elapsedMs: 10_000 })).toBe('done'))
  it('stops when the next size would pass the byte cap', () => expect(nextSize(plan, { ...START_STEP, bytes: 9_950 })).toBe('done'))
  it('a failed sample above step 0 stops the phase; at step 0 it is skipped', () => {
    expect(nextSize(plan, step(START_STEP, 5, true))).toBe(100)
    expect(nextSize(plan, afterSample(plan, { ...START_STEP, step: 1 }, { bytes: 0, ms: 5, failed: true }))).toBe('done')
  })
})
```

- [ ] **Step 3: Run `npx vitest run src/tools/speed-test/logic.test.ts`.** Expected: FAIL (the exports aren't defined yet).

- [ ] **Step 4: Implement `logic.ts` per the Interfaces block.** Notes:
  - `formatSpeed` decides between Mbps and Gbps **after** rounding, so 999.6 → `1.00 Gbps`.
  - It uses `toPrecision(3)` and strips the exponent form: `0` → `'0'`.
  - `percentile` sorts a copy.

- [ ] **Step 5: Run the same test, then `npm run lint`.** Expected: PASS, and lint is clean.

- [ ] **Step 6: Commit.** `git add src/tools/speed-test && git commit -m "feat(speed-test): scaffold and pure measurement logic"`

---

### Task 2: Measurement engine

**Files:**
- Create: `src/tools/speed-test/engine.ts`, `src/tools/speed-test/engine.test.ts`

**Interfaces:**
- Consumes: everything in Task 1's Produces block.
- Produces:

```ts
export const ORIGIN = 'https://speed.cloudflare.com'

export interface Timing { requestStart: number; responseStart: number; responseEnd: number }
export interface Progress { phase: Phase; liveMbps: number | null; result: SpeedResult }

export interface EngineDeps {
  fetch: typeof fetch
  now: () => number                         // ms
  timing: (url: string) => Timing | null    // Resource Timing for that exact URL
  signal: AbortSignal
  onProgress: (p: Progress) => void
}
export interface RunOutcome { result: SpeedResult; error: ToolError | null }

export function runSpeedTest(deps: EngineDeps): Promise<RunOutcome>
export function browserDeps(signal: AbortSignal, onProgress: (p: Progress) => void): EngineDeps
```

**Behaviour.** The spec's "Measurement" and "Caps, deadlines and failures" sections are binding. The decisions to pin:

- **One internal `AbortController`.**
  - It's linked to `deps.signal`.
  - A `setTimeout(PLAN.overallMs)` aborts it with reason `'cap'`.
  - Each request has its own stall `setTimeout(PLAN.stallMs)`. For download, every chunk read resets it.
  - The phase cap is checked with `deps.now()` before each request and on each download chunk. When it's hit, the engine aborts that request only (a per-request controller) and keeps the bytes read so far.
- **Aborts:**
  - an abort from `deps.signal` (the user's Stop) or from the overall cap ends the run with `error: null`;
  - a phase-cap abort ends only that phase.
- **Timing per sample.**
  - It uses `timing(url)`, but only if `responseStart > 0` and `responseEnd > responseStart`. Otherwise it falls back to wall-clock time from `deps.now()`.
  - Latency is (TTFB from either source) − `parseServerTiming(server-timing)` (or 0), floored at 0.
  - Download is `responseEnd − responseStart`, or the wall clock from headers received to the last chunk.
  - Upload is the wall clock from send to response, minus the server `dur`.
- **Latency and Server.**
  - Drop sample 0.
  - `colo` comes from the first response's `cf-meta-colo`.
- **Live number.**
  - During download, bytes per `PLAN.liveWindowMs` sliding window, reported through `onProgress` at most once per chunk.
  - During upload, the per-request speed.
- **Results.**
  - `downloadMbps` / `uploadMbps` are `percentile(samples ≥ minSampleMs, PLAN.percentile)`.
  - A download cut off by a cap counts as a sample if it ran ≥ `minSampleMs`. A cut-off upload never counts.
- **`bytesUsed`** counts download bytes as they're read, plus each upload body once its request is sent, including one cut off by a cap.
- **Failures.**
  - The first latency request rejecting with a non-abort error returns `Speed test needs a network connection` at once.
  - A phase where every sample failed records `did not respond as expected (<phase>)`, or `timed out (<phase>)` if they all stalled, and the run continues.
  - Only the first error is kept.
- **`browserDeps`:**
  - `fetch` is `globalThis.fetch`;
  - `now` is `performance.now`;
  - `timing` reads `performance.getEntriesByName(url, 'resource').at(-1)` and then calls `performance.clearResourceTimings()`.
- **Upload bodies** are `new Uint8Array(size)`, cached per size.

**Test harness (in `engine.test.ts`).** `fakeNet({ downMbps, upMbps, rttMs, fail? })` returns `{ deps, calls }`:
- It keeps a virtual clock `t`.
- `fetch` advances `t` by `rttMs` and resolves a `Response`:
  - for `__down` with `bytes=N`, it's a `ReadableStream` of 64 kB chunks, each `pull` advancing `t` by `chunkBytes*8/(downMbps*1e3)`;
  - for `__up`, it advances by `size*8/(upMbps*1e3)` before resolving.
- It sets the `cf-meta-colo: SIN` and `server-timing: cfSpeedWorker;dur=2` headers.
- `fail(url, n)` can return a status code or `'reject'` for the nth call.
- It honours `init.signal`.
- `timing` returns `null` unless a test overrides it.
- Tests that need the stall or overall timers use `vi.useFakeTimers()` and drive them with `vi.advanceTimersByTimeAsync`.

- [ ] **Step 1: Write the failing tests.**

```ts
it('happy path: measures all three and reports colo', async () => {
  const { deps } = fakeNet({ downMbps: 100, upMbps: 20, rttMs: 12 })
  const { result, error } = await runSpeedTest(deps)
  expect(error).toBeNull()
  expect(result.downloadMbps!).toBeGreaterThan(90); expect(result.downloadMbps!).toBeLessThan(110)
  expect(result.uploadMbps!).toBeGreaterThan(17); expect(result.uploadMbps!).toBeLessThan(23)
  expect(result.latencyMs!).toBeGreaterThanOrEqual(9); expect(result.latencyMs!).toBeLessThanOrEqual(12)
  expect(result.colo).toBe('SIN')
  expect(result.bytesUsed).toBeLessThanOrEqual(350e6)
})
it('every request is no-store with a unique r, GET for down, POST for up', async () => {
  const { deps, calls } = fakeNet({ downMbps: 100, upMbps: 20, rttMs: 5 })
  await runSpeedTest(deps)
  expect(new Set(calls.map((c) => c.url)).size).toBe(calls.length)
  expect(calls.every((c) => c.init?.cache === 'no-store' && c.url.startsWith(ORIGIN))).toBe(true)
  expect(calls.filter((c) => c.url.includes('/__up')).every((c) => c.init?.method === 'POST')).toBe(true)
})
it('reports download progress with a live number', async () => { /* onProgress spy: some call has phase 'download' and liveMbps > 0 */ })
it('offline: first request rejects → network error, nothing else fetched', async () => {
  const { deps, calls } = fakeNet({ downMbps: 100, upMbps: 20, rttMs: 5, fail: () => 'reject' })
  const { error } = await runSpeedTest(deps)
  expect(error?.message).toBe('Speed test needs a network connection'); expect(calls).toHaveLength(1)
})
it('a single 500 is skipped', async () => { /* fail the 3rd download call with 500 → error null, downloadMbps not null */ })
it('upload all failing keeps download and reports the phase', async () => {
  // fail every __up with 500
  // → downloadMbps not null, uploadMbps null,
  //   error 'speed.cloudflare.com did not respond as expected (upload)'
})
it('stop mid-download: no error, latency kept, upload null', async () => { /* abort deps.signal from onProgress on first download progress */ })
it('phase cap ends download normally and counts cut-off bytes', async () => {
  // downMbps 10: the time cap hits inside a big request
  // → error null, downloadMbps not null,
  //   and bytesUsed > the sum of completed download sizes
})
it('slow link stays within the caps', async () => {
  // downMbps 1, upMbps 0.5 → error null, downloadMbps ≈ 1 (0.8–1.2),
  // and the virtual clock advanced < PLAN.overallMs + PLAN.stallMs
})
it('falls back to wall clock when timing is zeroed', async () => {
  // timing returns { requestStart: 0, responseStart: 0, responseEnd: 0 }
  // → all results finite and not null
})
it('a stalled phase reports timed out', async () => {
  // fake timers; every __up fetch never resolves
  // → error 'Speed test timed out (upload)', downloadMbps not null
})
```

The bodies in comments are exact: write each as code using `fakeNet`.

- [ ] **Step 2: Run `npx vitest run src/tools/speed-test/engine.test.ts`.** Expected: FAIL (`runSpeedTest` isn't defined).

- [ ] **Step 3: Implement `engine.ts` per Interfaces and Behaviour.** Split it into one function per phase (`measureLatency`, `measureTransfer(kind)`) sharing a `request(url, init, phase)` helper. The helper owns the per-request controller, the stall timer and the classification: ok / failed / stalled / cut / aborted.

- [ ] **Step 4: Run the engine tests, the logic tests and `npm run lint`.** Expected: all PASS, and lint is clean.

- [ ] **Step 5: Commit.** `git add src/tools/speed-test && git commit -m "feat(speed-test): measurement engine against speed.cloudflare.com"`

---

### Task 3: Tool UI, the rule exception, and verification

**Files:**
- Replace: `src/tools/speed-test/Tool.tsx`, `src/tools/speed-test/Tool.test.tsx`
- Modify:
  - `docs/superpowers/specs/2026-12-01-a-tools-design.md` (the anti-goals line on network, and the section 3 constraint);
  - `AGENTS.md` ("Nothing leaves the browser" bullet);
  - `scripts/check-dist.mjs` (`URL_ALLOWLIST`).

**Interfaces — Consumes:** `runSpeedTest`, `browserDeps`, `Progress`, `RunOutcome` from `./engine`; `formatSpeed`, `formatMs`, `formatMB`, `EMPTY_RESULT`, `SpeedResult`, `Phase` from `./logic`.

**UI.**
- **The page:** `ToolPage` + `Stack`, then the note (muted), the big number block, the button, an `ErrorNote` when there's an error, and a results `<dl>`.
- **The results `<dl>`:** a 2-column grid, as in ip-lookup's rows, with rows `Download`, `Upload`, `Latency`, `Jitter`, `Server`, `Data used`. Any missing value shows `—`.
- **The big number:**
  - `text-5xl font-semibold text-primary` plus the unit in `text-muted-foreground`;
  - it sits in `aria-live="polite"`, with the phase line beneath it in `role="status"`.
- **State:** `status: 'idle' | 'running' | 'done'`, plus `phase`, `live`, `result` and `error`, all in `useState`.
- **The button:**
  - **Start** when idle, with `autoFocus`;
  - **Stop** while running;
  - **Run again** when done.
- **What the big number shows:**
  - while running, `live`;
  - when done, `result.downloadMbps`, or `—` if there is none;
  - when idle, nothing.
- **Each run:**
  - creates a new `AbortController` and stores it in a ref;
  - resets `result` / `error` / `live`;
  - ignores `onProgress` and the outcome if its controller is no longer the current one.
- **Stop** aborts, and the outcome then lands as done with partial results. **Unmount** aborts.

- [ ] **Step 1: Write the failing tests in `Tool.test.tsx`.** Use `vi.mock('./engine', …)` to replace `runSpeedTest` with a controllable fake that captures `deps` and returns a deferred promise. Keep the real `ORIGIN`. Use `userEvent`.

```ts
it('fetches nothing on mount and focuses Start', () => {
  const f = vi.fn(); vi.stubGlobal('fetch', f)
  render(<Tool />)
  expect(screen.getByRole('button', { name: 'Start' })).toHaveFocus()
  expect(screen.getByText(/Sends test data to speed\.cloudflare\.com/)).toBeInTheDocument()
  expect(f).not.toHaveBeenCalled(); expect(runSpeedTest).not.toHaveBeenCalled()
})
it('start → live number → done with results', async () => {
  // click Start → button 'Stop'
  // emit onProgress({ phase: 'download', liveMbps: 487.2, ... }) → '487' and 'Download…' shown
  // resolve outcome { result: { downloadMbps: 480, uploadMbps: 41, latencyMs: 12, jitterMs: 2, colo: 'SIN', bytesUsed: 212e6 }, error: null }
  // → '480' big, rows show '41', '12 ms', '2 ms', 'SIN', '212 MB', and the button 'Run again'
})
it('stop aborts and shows partial results with dashes', async () => {
  // click Start, then Stop → captured deps.signal.aborted === true
  // resolve with uploadMbps null → Upload row '—', button 'Run again', no alert
})
it('shows the error with partial results', async () => {
  // resolve with error 'speed.cloudflare.com did not respond as expected (upload)'
  // and downloadMbps 100 → role alert has that text, '100' still shown
})
it('run again clears old results', async () => {
  // finish run 1 (downloadMbps 480), click 'Run again' → '480' gone immediately
  // a late onProgress from run 1's deps is ignored
})
it('aborts the run on unmount', async () => {
  // click Start, unmount() → captured deps.signal.aborted === true
})
```

- [ ] **Step 2: Run `npx vitest run src/tools/speed-test/Tool.test.tsx`.** Expected: FAIL.

- [ ] **Step 3: Implement `Tool.tsx` per UI.**

- [ ] **Step 4: Run `npx vitest run src/tools/speed-test`.** Expected: all PASS.

- [ ] **Step 5: Add the rule exception.**
  - **The parent spec:** the anti-goal and the section 3 constraint become two named exceptions. The ipwho.is one stays as is; add: "`speed-test` sends generated test data to and from `https://speed.cloudflare.com`, only after the user clicks Start; this reveals the user's IP to Cloudflare (see `2026-12-01-speed-test-design.md`)."
  - **AGENTS.md:** replace "**One exception:** … No other tool may make network requests; adding another exception is a deliberate spec change." with a two-item list (ip-lookup → ipwho.is on Look up / My IP; speed-test → speed.cloudflare.com on Start). Keep the closing sentence, with "another" in place of "one more".
  - **`check-dist.mjs`:**
    - add `'https://speed.cloudflare.com', // speed-test: user-triggered runtime requests, only after Start (see AGENTS.md)`;
    - change the ipwho.is comment from "the ONE runtime request" to "user-triggered runtime request";
    - change the header comment from "the one user-triggered exception" to "the user-triggered exceptions".

- [ ] **Step 6: Run `npm run verify` and `A_TOOLS_BASE=/a-tools/ npm run build && A_TOOLS_BASE=/a-tools/ npm run check-dist`.** Expected:
  - lint is clean;
  - all tests pass;
  - the build succeeds (the 500 kB entry warning is accepted);
  - `check-dist` reports no failures, and the speed-test code sits in its own chunk.

- [ ] **Step 7: Check the service worker and the browser.**
  - Run `grep -c "speed.cloudflare" dist/sw.js`. Expected: `0`, so there's no runtime-caching rule for it.
  - Run `npm run preview` and open `/tools/speed-test` in both themes. Confirm:
    - nothing is requested from speed.cloudflare.com before Start;
    - test requests show in the network panel as from the network, not from the ServiceWorker or the cache;
    - the number moves during download;
    - Stop halts traffic;
    - the results look right next to speed.cloudflare.com on the same machine (within roughly ±30%).

- [ ] **Step 8: Commit.** `git add src/tools/speed-test docs/superpowers/specs/2026-12-01-a-tools-design.md AGENTS.md scripts/check-dist.mjs && git commit -m "feat(speed-test): tool UI and second network exception"`
