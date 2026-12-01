// Pure helpers for the speed test: stats, formatting, server-timing parsing,
// and the step-up planner that decides the next request size. Never throws.

export type Phase = 'latency' | 'download' | 'upload'

export interface SpeedResult {
  downloadMbps: number | null
  uploadMbps: number | null
  latencyMs: number | null
  jitterMs: number | null
  colo: string | null
  bytesUsed: number
}

export const EMPTY_RESULT: SpeedResult = {
  downloadMbps: null,
  uploadMbps: null,
  latencyMs: null,
  jitterMs: null,
  colo: null,
  bytesUsed: 0,
}

export interface PhasePlan {
  sizes: readonly (readonly [bytes: number, count: number])[]
  phaseMs: number
  maxBytes: number
}

export const PLAN = {
  latencyCount: 20,
  download: {
    sizes: [
      [1e5, 8],
      [1e6, 6],
      [1e7, 4],
      [2.5e7, 2],
      [1e8, 1],
    ],
    phaseMs: 10_000,
    maxBytes: 250e6,
  },
  upload: {
    sizes: [
      [1e5, 8],
      [1e6, 6],
      [1e7, 4],
      [2.5e7, 2],
      [5e7, 1],
    ],
    phaseMs: 10_000,
    maxBytes: 100e6,
  },
  stepUpBelowMs: 1000,
  minSampleMs: 10,
  stallMs: 15_000,
  overallMs: 30_000,
  percentile: 0.9,
  liveWindowMs: 500,
} as const satisfies {
  latencyCount: number
  download: PhasePlan
  upload: PhasePlan
  [k: string]: unknown
}

export function median(xs: readonly number[]): number | null {
  return percentile(xs, 0.5)
}

/** Linear-interpolated percentile, p in [0, 1]. */
export function percentile(xs: readonly number[], p: number): number | null {
  if (xs.length === 0) return null
  const sorted = [...xs].sort((a, b) => a - b)
  const pos = (sorted.length - 1) * p
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  const a = sorted[lo] ?? 0
  const b = sorted[hi] ?? a
  return a + (b - a) * (pos - lo)
}

/** Mean absolute difference between consecutive samples. */
export function jitter(xs: readonly number[]): number | null {
  if (xs.length < 2) return null
  let sum = 0
  for (let i = 1; i < xs.length; i++) sum += Math.abs((xs[i] ?? 0) - (xs[i - 1] ?? 0))
  return sum / (xs.length - 1)
}

export function speedMbps(bytes: number, ms: number): number | null {
  if (!Number.isFinite(ms) || ms <= 0 || !Number.isFinite(bytes)) return null
  return (bytes * 8) / (ms * 1000)
}

export function formatSpeed(mbps: number | null): { value: string; unit: 'Mbps' | 'Gbps' } | null {
  if (mbps === null || !Number.isFinite(mbps)) return null
  if (mbps === 0) return { value: '0', unit: 'Mbps' }
  const rounded = Number(mbps.toPrecision(3))
  if (rounded >= 1000) return { value: (rounded / 1000).toPrecision(3), unit: 'Gbps' }
  return { value: String(rounded), unit: 'Mbps' }
}

export function formatMs(ms: number | null): string {
  return ms === null || !Number.isFinite(ms) ? '—' : `${Math.round(ms)} ms`
}

export function formatMB(bytes: number): string {
  return `${Math.round(bytes / 1e6)} MB`
}

/** Sums every `dur=` in a Server-Timing header; null if there is none. */
export function parseServerTiming(header: string | null): number | null {
  if (!header) return null
  let total: number | null = null
  for (const m of header.matchAll(/(?:^|;)\s*dur=([0-9.]+)/g)) {
    const v = Number(m[1])
    if (Number.isFinite(v)) total = (total ?? 0) + v
  }
  return total
}

export interface StepState {
  step: number
  doneInStep: number
  elapsedMs: number
  bytes: number
  stopped: boolean
}

export const START_STEP: StepState = { step: 0, doneInStep: 0, elapsedMs: 0, bytes: 0, stopped: false }

export function nextSize(plan: PhasePlan, s: StepState): number | 'done' {
  if (s.stopped || s.elapsedMs >= plan.phaseMs || s.bytes >= plan.maxBytes) return 'done'
  const current = plan.sizes[s.step]
  if (!current) return 'done'
  const [size] = current
  return s.bytes + size > plan.maxBytes ? 'done' : size
}

export function afterSample(
  plan: PhasePlan,
  s: StepState,
  sample: { bytes: number; ms: number; failed: boolean },
): StepState {
  const next: StepState = {
    ...s,
    bytes: s.bytes + sample.bytes,
    elapsedMs: s.elapsedMs + sample.ms,
    doneInStep: s.doneInStep + 1,
  }
  if (sample.failed && s.step > 0) return { ...next, stopped: true }
  const count = plan.sizes[s.step]?.[1] ?? 0
  if (next.doneInStep < count) return next
  const fast = !sample.failed && sample.ms < PLAN.stepUpBelowMs
  if (fast && s.step + 1 < plan.sizes.length) return { ...next, step: s.step + 1, doneInStep: 0 }
  return { ...next, stopped: true }
}
