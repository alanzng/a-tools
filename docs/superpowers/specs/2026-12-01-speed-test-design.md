# Speed Test — design

Date: 2026-12-01. Size: small change (one new tool folder, plus a second deliberate exception to the offline rule). Binding parent spec: `2026-12-01-a-tools-design.md`.

## Intent

The owner wants an internet speed test like fast.com. You open it, press a button, and you see how fast your connection is: a big download number, with latency and upload below it. It answers "is my connection slow right now?" without leaving the toolbox.

a-tools is a static site with no server of its own, so the test has to run against a third-party endpoint. That makes this the second tool that uses the network.

## Goals

- A **Start** button runs one test: latency first, then download, then upload.
- While the test runs, a large live number shows the current phase's speed in Mbps (download, then upload), the way fast.com does. A status line names the phase.
- The final results:
  - **Download** (Mbps);
  - **Upload** (Mbps);
  - **Latency** (ms, unloaded, the median);
  - **Jitter** (ms);
  - **Server**: the Cloudflare location code the test reached (`cf-meta-colo`, e.g. `SIN`);
  - **Data used**: the total MB sent and received.
- **Stop** cancels the test at any point. Results measured so far stay visible, and phases that didn't finish show `—`.

## Non-goals

- Choosing a server. The owner considered it and dropped it. Cloudflare routes to the nearest location (anycast), and the tool just reports which one it reached.
- Loaded latency / bufferbloat, packet loss, and a history of past tests.
- Matching fast.com's or speedtest.net's numbers exactly. Different servers give different results.
- Showing city names for location codes. That would need a lookup table, so the code is shown as is.

## Anti-goals

- Any network request you didn't start with a click. Opening the tool, or opening the app, sends nothing. In particular, the test does **not** start automatically, unlike fast.com.
- Running unbounded. A test has a hard cap on time and on data (see Measurement), so a fast connection can't burn hundreds of MB.
- Persisting or logging results. They live in `useState` and are gone when you leave the page.
- Leaving requests running after Stop, after navigating away, or after unmounting.
- Letting the service worker cache test traffic. A cached response would report a fake speed.

## Approaches considered

- **A. Cloudflare's speed-test endpoints at `speed.cloudflare.com` (picked).** These are the endpoints speed.cloudflare.com itself uses. They give download, upload and latency from one provider. I probed them on 2026-12-01:
  - `GET /__down?bytes=N` returns N bytes, with `Access-Control-Allow-Origin: *`, `Timing-Allow-Origin: *`, and the `cf-meta-*` and `server-timing` headers exposed;
  - `POST /__up` accepts a body, and its CORS preflight allows `POST` and `content-type`.
  The cost is a second network exception. Cloudflare sees the user's IP and the test traffic. These endpoints are public but not a documented, versioned API, so they could change. The origin is one constant in the tool folder.
- B. fast.com's own backend (Netflix servers). This gives the closest match to fast.com's numbers. But the token has to be scraped from their JavaScript, there's no public API, and it's mostly download only. Rejected.
- C. A large test file hosted on our own GitHub Pages site. This adds no third party. But it measures only to GitHub's CDN, it can't measure upload, it bloats every deploy, and the service worker would get in the way. Rejected.
- Server choice through LibreSpeed's public server list was explored. Only some of those servers allow cross-site requests, and each one is another third-party host. The owner dropped server choice.

The owner picked A, without server choice, and with click-to-start.

## Measurement (my call)

The approach is modelled loosely on Cloudflare's own open-source test (`@cloudflare/speedtest`), simplified. All tunable numbers live in one exported `PLAN` constant in `logic.ts`.

**Requests in general**

- Every request uses `cache: 'no-store'` and adds a unique `&r=<counter>` query parameter.
- Requests run one at a time (sequentially). This is simpler, and it's good enough for a personal tool; parallel streams are a non-goal for v1.
- Each request has a per-request timeout (the builder picks it, ~15 s), and the whole run has an overall cap (~30 s).

**Latency**

- 20 × `GET /__down?bytes=0`.
- Each sample is the request's time to first byte (Resource Timing `responseStart − requestStart`), minus the server's processing time from `server-timing` (`dur`) when it's present. If Resource Timing isn't available, wall-clock time stands in.
- The first sample is dropped (it pays for connection setup).
- **Latency** is the median of the remaining samples.
- **Jitter** is the mean absolute difference between consecutive samples.
- **Server** comes from the `cf-meta-colo` header of the first download or upload response that has it. 0-byte latency responses don't expose it: they send `colo`, which the browser can't read. (Found in the owner's first browser run, 2026-12-02.)

**Download**

- The sizes go up step by step: 100 kB, 1 MB, 10 MB, 25 MB, 100 MB. Each size repeats a few times; the builder picks the count, roughly 3–8 for small sizes and fewer for large ones.
- The test moves on to the next larger size only while requests finish in under ~1 s.
- The phase stops at ~10 s or ~250 MB, whichever comes first.
- Each request's speed = bits / (`responseEnd − responseStart`).
- The **result** is the 90th percentile of the per-request speeds, ignoring requests that took under 10 ms. Those are too short to measure.
- The **live number** comes from reading the body as a stream and reporting the bytes per unit of time over a short sliding window. This keeps the big number moving during a long request.

**Upload**

- It works like download, using `POST /__up` with sizes 100 kB, 1 MB, 10 MB, 25 MB, 50 MB.
- The body is a buffer of zeros, created once per size. It isn't random, because nothing sensitive is in it and the test doesn't need it random.
- The phase stops at ~10 s or ~100 MB.
- The timing is the plain wall-clock time of the request. Don't subtract the server's `dur`: for `__up` it covers receiving the body (a 5 MB probe reported 591 ms of a 708 ms total), so subtracting it inflated uploads several-fold. Resource Timing is less reliable for uploads. The result is the 90th percentile, as for download.
- The live number updates per finished request. `fetch` gives no upload progress, which is acceptable.

**Data used** is the sum of the bytes actually transferred in both directions.

**Caps, deadlines and failures (my calls, settled after review)**

- **Caps end the test normally.** Reaching the time or data cap of a phase, or the overall cap, is never an error.
  - Reaching a phase cap aborts the request in flight and moves on to the next phase.
  - Reaching the overall cap aborts the request in flight and ends the test with what it has.
  - Phases that never ran show `—`.
- **A request cut off by a cap:**
  - its bytes count toward the live number and **Data used**;
  - for download, its partial timing counts as a sample if it ran for at least 10 ms;
  - for upload, it doesn't count as a sample.
- **Per-request timeout means a stall,** not a slow request. A request that receives no bytes (download) or no response (upload, latency) for ~15 s counts as a failed sample. The caps above still apply, so the ~350 MB / ~30 s bounds hold.
- **Failed samples are dropped, not fatal.** A non-2xx response, a stall or a rejected fetch on one request skips that sample. The phase goes on, and a larger size that fails (e.g. 413) stops the step-up for that phase.
  - A phase reports an error only if **every** sample in it failed.
  - The test then continues to the next phase, unless the failure was a rejected fetch on the very first latency request (offline), which ends the run.
- **The engine returns partial results with an error.** `runSpeedTest` resolves to `{ result: Partial<SpeedResult>, error: ToolError | null }`, not to a plain `Result`, because partial results and an error can appear together.

## Behaviour

- **Idle:** the tool shows the Start button (focused on open, standing in for the usual "main input has autoFocus" rule), a one-line note — "Sends test data to speed.cloudflare.com (Cloudflare sees your IP). Uses up to ~350 MB." — and no numbers.
- **Running:** the button becomes **Stop**. The big number shows the current speed, and the phase line reads `Measuring latency…`, `Download…` or `Upload…`.
- **Done:** the big number shows the final download speed. A results table shows all the values. The button reads **Run again**.
- **Errors** show inline (`ErrorNote`), and partial results stay visible:
  - offline (the first request was rejected) → "Speed test needs a network connection";
  - every sample of a phase failed → "speed.cloudflare.com did not respond as expected (<phase>)";
  - every sample of a phase stalled → "Speed test timed out (<phase>)".
- **Ended early:** after Stop, an error, or a phase with no usable samples, the screen is in the same "Done" state as a full run. The big number shows the download result, or `—` if there is none. Missing values show `—`, and the button reads **Run again**.
- **Stop and unmount:** both abort everything through a single `AbortController`. Aborting doesn't show an error.
- **Offline:** the tool still opens (precached). Only Start reports the network error.
- **Units:** speeds in Mbps (decimal: 1 Mbps = 10⁶ bit/s). They're shown with 3 significant figures, or as Gbps from 1000 Mbps up. Latency and jitter are shown in whole ms, and data used in MB.

### Sketch

```
Speed Test
Sends test data to speed.cloudflare.com (Cloudflare sees your IP). Uses up to ~350 MB.

           487  Mbps
           Download…

[ Stop ]

Download   487 Mbps     Latency   12 ms
Upload       —          Jitter     2 ms
Server     SIN          Data used  212 MB
```

## Code shape

- **`logic.ts`** is pure and never throws:
  - `PLAN`;
  - `median`, `percentile`, `jitter`;
  - `speedMbps(bytes, ms)`;
  - `formatSpeed`, `formatMs`, `formatMB`;
  - `parseServerTiming(header) → number | null`;
  - `nextSize(state)`, the step-up and stop decision, which takes the sizes done so far and the elapsed time and bytes and returns the next size or `done`.
- **`engine.ts`:** `runSpeedTest({ fetch, now, getTiming, signal, onProgress }) → Promise<{ result: Partial<SpeedResult>; error: ToolError | null }>`.
  - `fetch`, the clock and the Resource Timing lookup are injected, so the engine can be tested without a network.
  - It's the only place that touches the network, and the only place the origin constant `https://speed.cloudflare.com` lives.
  - It clears the Resource Timing entries it reads, so the buffer doesn't fill up.
- **`Tool.tsx`:** `ToolPage` + `Stack`, the kit `Button`, the big-number display and the results table. It uses tokens only, with `text-primary` for the big number.
- **Tests:**
  - `logic.test.ts` covers the stats (empty input, a single sample, outliers), formatting edge cases (0, under 1 Mbps, Gbps), `parseServerTiming` (missing, malformed, several entries), and `nextSize` (step-up, the time cap, the byte cap);
  - `engine.test.ts` uses a fake fetch and clock. It covers:
    - the happy path;
    - abort mid-phase (no error, partial result);
    - offline (rejected fetch);
    - a single 500 that gets skipped;
    - a phase where every request fails, so the error comes back with the other phases' results;
    - the phase cap and the overall cap, where the run ends normally and the bytes cut off by a cap count toward Data used;
    - a stall that times out;
  - `Tool.test.tsx` stubs the engine or fetch. It checks that Start → Stop → result renders, and that nothing is fetched on mount.
- **Descriptor:** slug `speed-test`, name `Speed Test`, category `web`, icon `Gauge` (lucide). Keywords: speed, internet, bandwidth, download, upload, latency, ping, mbps, fast.

## Changes outside the tool folder (the rule exception)

- **The parent spec** (anti-goals and section 3 constraints) and **the AGENTS.md "Nothing leaves the browser" rule** change from "one exception" to two named exceptions:
  - `ip-lookup` → `https://ipwho.is`;
  - `speed-test` → `https://speed.cloudflare.com`.
  Both only on an explicit click. Any further exception is still a deliberate spec change.
- **`scripts/check-dist.mjs` allowlist:** add `'https://speed.cloudflare.com'`, with a comment that it's speed-test's user-triggered runtime request. Update the "the ONE runtime request" wording on the ipwho.is entry.
- **Service worker:** the current Workbox setup is precache-only, so cross-origin test requests go straight to the network. Verify this in the built `sw.js`, and in the browser's network panel in a preview build. If a runtime-caching rule ever matches them, exclude them.

## Left to the builder

- The exact repeat counts, timeouts and sliding-window length, within the bounds above.
- The layout and sizes of the big number and the results table, within the dense-terminal style.
- Whether the live upload number interpolates or steps per request.
