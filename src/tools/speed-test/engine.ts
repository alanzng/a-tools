import type { ToolError } from '@/kit'
import {
  EMPTY_RESULT,
  PLAN,
  START_STEP,
  afterSample,
  jitter,
  median,
  nextSize,
  parseServerTiming,
  percentile,
  speedMbps,
  type Phase,
  type PhasePlan,
  type SpeedResult,
} from './logic'

// The only network code in the speed test. Requests go to Cloudflare's public speed-test
// endpoints, and only after the user clicks Start (see AGENTS.md, network exceptions).
export const ORIGIN = 'https://speed.cloudflare.com'

export interface Timing {
  requestStart: number
  responseStart: number
  responseEnd: number
}

export interface Progress {
  phase: Phase
  liveMbps: number | null
  result: SpeedResult
}

export interface EngineDeps {
  fetch: typeof fetch
  now: () => number
  timing: (url: string) => Timing | null
  signal: AbortSignal
  onProgress: (p: Progress) => void
}

export interface RunOutcome {
  result: SpeedResult
  error: ToolError | null
}

class HttpError extends Error {}

/** How one request ended. `cut` = stopped by the phase cap after making progress. */
type Ended = 'ok' | 'failed' | 'offline' | 'stalled' | 'cut' | 'aborted'

/** At most one live download report per this many ms, to keep React off the reading thread. */
const LIVE_REPORT_MS = 100

const NETWORK_ERROR = 'Speed test needs a network connection'
const badResponse = (phase: Phase) => `speed.cloudflare.com did not respond as expected (${phase})`
const timedOut = (phase: Phase) => `Speed test timed out (${phase})`

const validTiming = (t: Timing | null): t is Timing =>
  t !== null && t.responseStart > 0 && t.responseEnd > t.responseStart && t.requestStart > 0

/** For TTFB only: a 0-byte body can end in the same (coarsened) instant it starts. */
const validTtfb = (t: Timing | null): t is Timing =>
  t !== null && t.requestStart > 0 && t.responseStart >= t.requestStart

export async function runSpeedTest(deps: EngineDeps): Promise<RunOutcome> {
  const { now } = deps
  const run = new AbortController()
  const stopRun = () => run.abort()
  if (deps.signal.aborted) run.abort()
  deps.signal.addEventListener('abort', stopRun)
  const overall = setTimeout(stopRun, PLAN.overallMs)
  const runStart = now()

  const result: SpeedResult = { ...EMPTY_RESULT }
  let error: ToolError | null = null
  let counter = 0
  const bodies = new Map<number, Uint8Array<ArrayBuffer>>()

  let lastLiveReport = Number.NEGATIVE_INFINITY
  const url = (path: string, query = '') => `${ORIGIN}${path}?${query}r=${++counter}`
  const runOver = () => run.signal.aborted || now() - runStart >= PLAN.overallMs
  const report = (phase: Phase, liveMbps: number | null) =>
    deps.onProgress({ phase, liveMbps, result: { ...result } })
  const setError = (message: string) => {
    error ??= { message }
  }

  /**
   * Runs one request with a stall timer (reset by `touch`) and an optional phase deadline.
   * `progressed` tells a deadline cut apart from a request that never got anywhere.
   */
  async function attempt(
    deadlineMs: number | null,
    work: (signal: AbortSignal, touch: () => void) => Promise<void>,
  ): Promise<Ended> {
    const req = new AbortController()
    let reason: 'stall' | 'cut' | null = null
    let progressed = false
    const onRun = () => req.abort()
    run.signal.addEventListener('abort', onRun)
    let stall = setTimeout(() => ((reason = 'stall'), req.abort()), PLAN.stallMs)
    const touch = () => {
      progressed = true
      clearTimeout(stall)
      stall = setTimeout(() => ((reason = 'stall'), req.abort()), PLAN.stallMs)
    }
    const cut =
      deadlineMs === null ? null : setTimeout(() => ((reason = 'cut'), req.abort()), Math.max(0, deadlineMs))
    try {
      if (run.signal.aborted) return 'aborted'
      await work(req.signal, touch)
      return 'ok'
    } catch (e) {
      if (run.signal.aborted) return 'aborted'
      if (reason === 'cut') return progressed ? 'cut' : 'stalled'
      if (reason === 'stall') return 'stalled'
      if (e instanceof HttpError) return 'failed'
      return 'offline'
    } finally {
      clearTimeout(stall)
      if (cut) clearTimeout(cut)
      run.signal.removeEventListener('abort', onRun)
    }
  }

  /** Sets the phase error when no sample succeeded. */
  function judge(phase: Phase, ended: Ended[]) {
    const tried = ended.filter((e) => e !== 'aborted')
    if (tried.length === 0 || tried.some((e) => e === 'ok' || e === 'cut')) return
    setError(tried.every((e) => e === 'stalled') ? timedOut(phase) : badResponse(phase))
  }

  async function measureLatency(): Promise<'continue' | 'offline'> {
    report('latency', null)
    const samples: number[] = []
    const ended: Ended[] = []
    for (let i = 0; i < PLAN.latencyCount && !runOver(); i++) {
      const u = url('/__down', 'bytes=0&')
      let sample: number | null = null
      const e = await attempt(null, async (signal) => {
        const t0 = now()
        const res = await deps.fetch(u, { cache: 'no-store', signal })
        const t1 = now()
        await res.arrayBuffer()
        if (!res.ok) throw new HttpError()
        result.colo ??= res.headers.get('cf-meta-colo')
        const t = deps.timing(u)
        const ttfb = validTtfb(t) ? t.responseStart - t.requestStart : t1 - t0
        sample = Math.max(0, ttfb - (parseServerTiming(res.headers.get('server-timing')) ?? 0))
      })
      if (e === 'offline' && i === 0) {
        setError(NETWORK_ERROR)
        return 'offline'
      }
      ended.push(e)
      if (sample !== null) samples.push(sample)
    }
    judge('latency', ended)
    const kept = samples.length > 1 ? samples.slice(1) : samples
    result.latencyMs = median(kept)
    result.jitterMs = jitter(kept)
    return 'continue'
  }

  async function measureTransfer(kind: 'download' | 'upload') {
    const plan: PhasePlan = kind === 'download' ? PLAN.download : PLAN.upload
    report(kind, null)
    const phaseStart = now()
    const speeds: number[] = []
    const ended: Ended[] = []
    let state = START_STEP
    for (;;) {
      if (runOver()) break
      const size = nextSize(plan, { ...state, elapsedMs: now() - phaseStart })
      if (size === 'done') break
      const t0 = now()
      const remaining = plan.phaseMs - (t0 - phaseStart)
      const e =
        kind === 'download'
          ? await download(size, phaseStart + plan.phaseMs, remaining, speeds)
          : await upload(size, remaining, speeds)
      ended.push(e)
      if (e === 'aborted' || e === 'cut') break
      state = afterSample(plan, state, { bytes: size, ms: now() - t0, failed: e !== 'ok' })
    }
    judge(kind, ended)
    const mbps = percentile(speeds, PLAN.percentile)
    if (kind === 'download') result.downloadMbps = mbps
    else result.uploadMbps = mbps
  }

  async function download(size: number, phaseEnd: number, remaining: number, speeds: number[]) {
    const u = url('/__down', `bytes=${size}&`)
    let headersAt = 0
    let lastAt = 0
    let read = 0
    let cutByClock = false
    const e = await attempt(remaining, async (signal, touch) => {
      const res = await deps.fetch(u, { cache: 'no-store', signal })
      if (!res.ok || !res.body) {
        await res.body?.cancel()
        throw new HttpError()
      }
      headersAt = now()
      lastAt = headersAt
      // 0-byte latency responses expose no cf-meta-colo; real downloads and uploads do.
      result.colo ??= res.headers.get('cf-meta-colo')
      const window: { t: number; bytes: number }[] = [{ t: headersAt, bytes: 0 }]
      const reader = res.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        touch()
        read += value.byteLength
        result.bytesUsed += value.byteLength
        lastAt = now()
        window.push({ t: lastAt, bytes: read })
        while (window.length > 2 && (window[1]?.t ?? lastAt) <= lastAt - PLAN.liveWindowMs) window.shift()
        const first = window[0] ?? { t: headersAt, bytes: 0 }
        if (lastAt - lastLiveReport >= LIVE_REPORT_MS) {
          lastLiveReport = lastAt
          report('download', speedMbps(read - first.bytes, lastAt - first.t))
        }
        if (lastAt >= phaseEnd) {
          cutByClock = true
          await reader.cancel()
          break
        }
      }
    })
    const ended: Ended = cutByClock ? 'cut' : e
    if (ended === 'ok' || ended === 'cut') {
      const t = ended === 'ok' ? deps.timing(u) : null
      const ms = validTiming(t) ? t.responseEnd - t.responseStart : lastAt - headersAt
      if (ms >= PLAN.minSampleMs) {
        const s = speedMbps(read, ms)
        if (s !== null) speeds.push(s)
      }
    }
    return ended
  }

  async function upload(size: number, remaining: number, speeds: number[]) {
    const u = url('/__up')
    let body = bodies.get(size)
    if (!body) {
      body = new Uint8Array(size)
      bodies.set(size, body)
    }
    const payload = body
    const e = await attempt(remaining, async (signal) => {
      const t0 = now()
      const res = await deps.fetch(u, {
        method: 'POST',
        body: payload,
        cache: 'no-store',
        signal, // no headers: keeps the POST a simple CORS request, so no preflight per upload
      })
      const t1 = now()
      await res.arrayBuffer()
      if (!res.ok) throw new HttpError()
      result.colo ??= res.headers.get('cf-meta-colo')
      // Wall clock only: __up's server-timing dur covers receiving the body, so subtracting it
      // would remove most of the transfer and inflate the speed.
      const ms = t1 - t0
      const s = speedMbps(size, ms)
      if (s !== null && ms >= PLAN.minSampleMs) speeds.push(s)
      report('upload', s)
    })
    if (e !== 'failed' && e !== 'offline') result.bytesUsed += size
    return e
  }

  try {
    if ((await measureLatency()) === 'offline') return { result: { ...result }, error }
    await measureTransfer('download')
    await measureTransfer('upload')
    return { result: { ...result }, error }
  } finally {
    clearTimeout(overall)
    deps.signal.removeEventListener('abort', stopRun)
  }
}

export function browserDeps(signal: AbortSignal, onProgress: (p: Progress) => void): EngineDeps {
  return {
    fetch: (input, init) => globalThis.fetch(input, init),
    now: () => performance.now(),
    timing: (u) => {
      const entry = performance.getEntriesByName(u, 'resource').at(-1) as PerformanceResourceTiming | undefined
      performance.clearResourceTimings()
      return entry
        ? { requestStart: entry.requestStart, responseStart: entry.responseStart, responseEnd: entry.responseEnd }
        : null
    },
    signal,
    onProgress,
  }
}
