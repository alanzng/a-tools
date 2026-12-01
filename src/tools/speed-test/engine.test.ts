// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ORIGIN, runSpeedTest, type EngineDeps, type Progress, type Timing } from './engine'
import { PLAN } from './logic'

type Kind = 'latency' | 'down' | 'up'
type Fault = number | 'reject' | 'hang' | undefined

interface NetOptions {
  downMbps: number
  upMbps: number
  rttMs: number
  fail?: (kind: Kind, nth: number) => Fault
  timing?: (url: string) => Timing | null
  onProgress?: (p: Progress, ctl: AbortController) => void
}

const CHUNK = 64 * 1024

/** A virtual network: every request advances a virtual clock by RTT plus transfer time. */
function fakeNet(o: NetOptions) {
  let t = 0
  const calls: { url: string; init: RequestInit | undefined }[] = []
  const counts: Record<Kind, number> = { latency: 0, down: 0, up: 0 }
  const ctl = new AbortController()
  // Mirrors the real service (probed 2026-12-02): 0-byte responses carry no readable
  // cf-meta-colo, and __up's worker dur covers receiving the whole body.
  const headers = {
    'cf-meta-colo': 'SIN',
    'server-timing': 'cfSpeedWorker;dur=2',
  }
  const latencyHeaders = { 'server-timing': 'cfSpeedWorker;dur=2' }

  const fetchFake = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input)
    calls.push({ url, init })
    const u = new URL(url)
    const bytes = Number(u.searchParams.get('bytes') ?? 0)
    const kind: Kind = u.pathname === '/__up' ? 'up' : bytes === 0 ? 'latency' : 'down'
    const fault = o.fail?.(kind, counts[kind]++)
    const signal = init?.signal
    return new Promise<Response>((resolve, reject) => {
      const abort = () => reject(new DOMException('aborted', 'AbortError'))
      if (signal?.aborted) return abort()
      signal?.addEventListener('abort', abort)
      if (fault === 'hang') return
      if (fault === 'reject') return reject(new TypeError('Failed to fetch'))
      t += o.rttMs
      if (typeof fault === 'number') return resolve(new Response('', { status: fault, headers }))
      if (kind === 'up') {
        const size = (init?.body as Uint8Array).byteLength
        const receiveMs = (size * 8) / (o.upMbps * 1e3)
        t += receiveMs
        const upHeaders = { ...headers, 'server-timing': `cfSpeedWorker;dur=${receiveMs}` }
        return resolve(new Response('', { status: 200, headers: upHeaders }))
      }
      let left = bytes
      const body = new ReadableStream<Uint8Array>(
        {
          pull(c) {
            if (left <= 0) return c.close()
            const n = Math.min(CHUNK, left)
            left -= n
            t += (n * 8) / (o.downMbps * 1e3)
            c.enqueue(new Uint8Array(n))
          },
        },
        { highWaterMark: 0 },
      ) // pull only on read, so time advances as the engine reads
      resolve(
        new Response(body, { status: 200, headers: kind === 'latency' ? latencyHeaders : headers }),
      )
    })
  }

  const progress: Progress[] = []
  const deps: EngineDeps = {
    fetch: fetchFake as typeof fetch,
    now: () => t,
    timing: o.timing ?? (() => null),
    signal: ctl.signal,
    onProgress: (p) => {
      progress.push(p)
      o.onProgress?.(p, ctl)
    },
  }
  return { deps, calls, progress, ctl, clock: () => t }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('runSpeedTest', () => {
  it('happy path: measures all three and reports colo', async () => {
    const { deps } = fakeNet({ downMbps: 100, upMbps: 20, rttMs: 12 })
    const { result, error } = await runSpeedTest(deps)
    expect(error).toBeNull()
    expect(result.downloadMbps!).toBeGreaterThan(90)
    expect(result.downloadMbps!).toBeLessThan(110)
    expect(result.uploadMbps!).toBeGreaterThan(17)
    expect(result.uploadMbps!).toBeLessThan(23)
    expect(result.latencyMs!).toBeGreaterThanOrEqual(9)
    expect(result.latencyMs!).toBeLessThanOrEqual(12)
    expect(result.jitterMs).toBe(0)
    expect(result.colo).toBe('SIN')
    expect(result.bytesUsed).toBeGreaterThan(0)
    expect(result.bytesUsed).toBeLessThanOrEqual(350e6)
  })

  it('every request is no-store with a unique r, GET for down, POST for up', async () => {
    const { deps, calls } = fakeNet({ downMbps: 100, upMbps: 20, rttMs: 5 })
    await runSpeedTest(deps)
    expect(new Set(calls.map((c) => c.url)).size).toBe(calls.length)
    expect(calls.every((c) => c.init?.cache === 'no-store' && c.url.startsWith(`${ORIGIN}/`))).toBe(
      true,
    )
    expect(calls.every((c) => new URL(c.url).searchParams.has('r'))).toBe(true)
    const ups = calls.filter((c) => c.url.includes('/__up'))
    expect(ups.length).toBeGreaterThan(0)
    expect(ups.every((c) => c.init?.method === 'POST')).toBe(true)
    expect(
      calls
        .filter((c) => c.url.includes('/__down'))
        .every((c) => (c.init?.method ?? 'GET') === 'GET'),
    ).toBe(true)
  })

  it('reports download progress with a live number', async () => {
    const { deps, progress } = fakeNet({ downMbps: 100, upMbps: 20, rttMs: 5 })
    await runSpeedTest(deps)
    const live = progress.filter((p) => p.phase === 'download' && p.liveMbps !== null)
    expect(live.length).toBeGreaterThan(0)
    expect(live.at(-1)!.liveMbps!).toBeGreaterThan(80)
    expect(progress.some((p) => p.phase === 'latency')).toBe(true)
    expect(progress.some((p) => p.phase === 'upload')).toBe(true)
  })

  it('offline: first request rejects → network error, nothing else fetched', async () => {
    const { deps, calls } = fakeNet({
      downMbps: 100,
      upMbps: 20,
      rttMs: 5,
      fail: () => 'reject',
    })
    const { result, error } = await runSpeedTest(deps)
    expect(error?.message).toBe('Speed test needs a network connection')
    expect(calls).toHaveLength(1)
    expect(result.downloadMbps).toBeNull()
  })

  it('a single 500 is skipped', async () => {
    const { deps } = fakeNet({
      downMbps: 100,
      upMbps: 20,
      rttMs: 5,
      fail: (kind, n) => (kind === 'down' && n === 2 ? 500 : undefined),
    })
    const { result, error } = await runSpeedTest(deps)
    expect(error).toBeNull()
    expect(result.downloadMbps).not.toBeNull()
  })

  it('upload all failing keeps download and reports the phase', async () => {
    const { deps } = fakeNet({
      downMbps: 100,
      upMbps: 20,
      rttMs: 5,
      fail: (kind) => (kind === 'up' ? 500 : undefined),
    })
    const { result, error } = await runSpeedTest(deps)
    expect(result.downloadMbps).not.toBeNull()
    expect(result.uploadMbps).toBeNull()
    expect(error?.message).toBe('speed.cloudflare.com did not respond as expected (upload)')
  })

  it('all latency failing reports latency and still measures download', async () => {
    const { deps } = fakeNet({
      downMbps: 100,
      upMbps: 20,
      rttMs: 5,
      fail: (kind) => (kind === 'latency' ? 503 : undefined),
    })
    const { result, error } = await runSpeedTest(deps)
    expect(error?.message).toBe('speed.cloudflare.com did not respond as expected (latency)')
    expect(result.latencyMs).toBeNull()
    expect(result.downloadMbps).not.toBeNull()
  })

  it('stop mid-download: no error, latency kept, upload null', async () => {
    const { deps, calls } = fakeNet({
      downMbps: 100,
      upMbps: 20,
      rttMs: 5,
      onProgress: (p, ctl) => {
        if (p.phase === 'download' && p.liveMbps !== null) ctl.abort()
      },
    })
    const { result, error } = await runSpeedTest(deps)
    expect(error).toBeNull()
    expect(result.latencyMs).not.toBeNull()
    expect(result.uploadMbps).toBeNull()
    expect(calls.some((c) => c.url.includes('/__up'))).toBe(false)
  })

  it('an already-aborted signal fetches nothing', async () => {
    const { deps, calls, ctl } = fakeNet({
      downMbps: 100,
      upMbps: 20,
      rttMs: 5,
    })
    ctl.abort()
    const { error } = await runSpeedTest(deps)
    expect(error).toBeNull()
    expect(calls).toHaveLength(0)
  })

  it('phase cap ends download normally and counts cut-off bytes', async () => {
    // At 10 Mbps: 8×100 kB + 6×1 MB complete (~5.4 s), then a 10 MB request is cut at 10 s.
    const completed = 8 * 1e5 + 6 * 1e6
    const { deps, progress } = fakeNet({ downMbps: 10, upMbps: 20, rttMs: 5 })
    const { result, error } = await runSpeedTest(deps)
    expect(error).toBeNull()
    expect(result.downloadMbps!).toBeGreaterThan(9)
    expect(result.downloadMbps!).toBeLessThan(11)
    const lastDown = progress.filter((p) => p.phase === 'download').at(-1)!
    expect(lastDown.result.bytesUsed).toBeGreaterThan(completed + 1e6)
    expect(lastDown.result.bytesUsed).toBeLessThan(completed + 1e7)
  })

  it('slow link stays within the caps', async () => {
    const { deps, clock } = fakeNet({ downMbps: 1, upMbps: 0.5, rttMs: 30 })
    const { result, error } = await runSpeedTest(deps)
    expect(error).toBeNull()
    expect(result.downloadMbps!).toBeGreaterThan(0.8)
    expect(result.downloadMbps!).toBeLessThan(1.2)
    expect(result.uploadMbps!).toBeGreaterThan(0.4)
    expect(result.uploadMbps!).toBeLessThan(0.6)
    expect(clock()).toBeLessThan(PLAN.overallMs + PLAN.stallMs)
  })

  it('falls back to wall clock when timing is zeroed', async () => {
    const { deps } = fakeNet({
      downMbps: 50,
      upMbps: 10,
      rttMs: 8,
      timing: () => ({ requestStart: 0, responseStart: 0, responseEnd: 0 }),
    })
    const { result, error } = await runSpeedTest(deps)
    expect(error).toBeNull()
    for (const v of [result.downloadMbps, result.uploadMbps, result.latencyMs, result.jitterMs]) {
      expect(v).not.toBeNull()
      expect(Number.isFinite(v)).toBe(true)
    }
  })

  it('uses Resource Timing when it is valid', async () => {
    // Timing says every download body took 1 ms for its bytes; wall clock would say 100 Mbps.
    const { deps } = fakeNet({
      downMbps: 100,
      upMbps: 20,
      rttMs: 5,
      timing: (url) =>
        url.includes('/__down') && !url.includes('bytes=0&')
          ? { requestStart: 100, responseStart: 105, responseEnd: 205 }
          : null,
    })
    const { result } = await runSpeedTest(deps)
    // 100 kB in 100 ms = 8 Mbps … 25 MB in 100 ms = 2000 Mbps: far from the wall-clock 100.
    expect(result.downloadMbps!).toBeGreaterThan(500)
  })

  it('uploads are simple CORS requests (no content-type header, so no preflight)', async () => {
    const { deps, calls } = fakeNet({ downMbps: 100, upMbps: 20, rttMs: 5 })
    await runSpeedTest(deps)
    const ups = calls.filter((c) => c.url.includes('/__up'))
    expect(ups.length).toBeGreaterThan(0)
    expect(ups.every((c) => c.init?.headers === undefined)).toBe(true)
  })

  it('latency uses Resource Timing even when a 0-byte response ends as it starts', async () => {
    const { deps } = fakeNet({
      downMbps: 100,
      upMbps: 20,
      rttMs: 12,
      timing: (url) =>
        url.includes('bytes=0&')
          ? { requestStart: 100, responseStart: 105, responseEnd: 105 }
          : null,
    })
    const { result } = await runSpeedTest(deps)
    // Resource Timing TTFB 5 ms − server dur 2 ms = 3 ms; wall clock would give 12 − 2 = 10 ms.
    expect(result.latencyMs).toBe(3)
  })

  it('throttles download progress to one report per 100 ms', async () => {
    const times: number[] = []
    const net = fakeNet({
      downMbps: 100,
      upMbps: 20,
      rttMs: 5,
      onProgress: (p) => {
        if (p.phase === 'download' && p.liveMbps !== null) times.push(net.clock())
      },
    })
    await runSpeedTest(net.deps)
    expect(times.length).toBeGreaterThan(10)
    for (let i = 1; i < times.length; i++)
      expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(100)
  })

  it('a stalled phase reports timed out', async () => {
    vi.useFakeTimers()
    const { deps, calls } = fakeNet({
      downMbps: 100,
      upMbps: 20,
      rttMs: 5,
      fail: (kind) => (kind === 'up' ? 'hang' : undefined),
    })
    const done = runSpeedTest(deps)
    for (let i = 0; i < 1e6 && !calls.some((c) => c.url.includes('/__up')); i++)
      await Promise.resolve()
    expect(calls.some((c) => c.url.includes('/__up'))).toBe(true)
    await vi.advanceTimersByTimeAsync(PLAN.overallMs + PLAN.stallMs)
    const { result, error } = await done
    expect(error?.message).toBe('Speed test timed out (upload)')
    expect(result.downloadMbps).not.toBeNull()
    expect(result.uploadMbps).toBeNull()
  })
})
