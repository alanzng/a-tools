import { describe, expect, it } from 'vitest'
import {
  START_STEP,
  afterSample,
  formatMB,
  formatMs,
  formatSpeed,
  jitter,
  median,
  nextSize,
  parseServerTiming,
  percentile,
  speedMbps,
  type PhasePlan,
  type StepState,
} from './logic'

describe('stats', () => {
  it('median: empty → null, odd, even', () => {
    expect(median([])).toBeNull()
    expect(median([3, 1, 2])).toBe(2)
    expect(median([1, 2, 3, 4])).toBe(2.5)
  })
  it('percentile: p90 of 1..10 interpolates', () => {
    expect(percentile([10, 1, 2, 3, 4, 5, 6, 7, 8, 9], 0.9)).toBeCloseTo(9.1)
  })
  it('percentile: single sample and empty', () => {
    expect(percentile([5], 0.9)).toBe(5)
    expect(percentile([], 0.9)).toBeNull()
  })
  it('jitter: mean consecutive diff', () => {
    expect(jitter([10, 12, 11, 15])).toBeCloseTo(7 / 3)
    expect(jitter([10])).toBeNull()
  })
  it('speedMbps: 1 MB in 80 ms is 100 Mbps; ms <= 0 is null', () => {
    expect(speedMbps(1e6, 80)).toBeCloseTo(100)
    expect(speedMbps(1e6, 0)).toBeNull()
    expect(speedMbps(1e6, -1)).toBeNull()
    expect(speedMbps(1e6, Number.NaN)).toBeNull()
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
    expect(formatMs(12.4)).toBe('12 ms')
    expect(formatMs(null)).toBe('—')
    expect(formatMB(212_400_000)).toBe('212 MB')
  })
})

describe('parseServerTiming', () => {
  it('missing or malformed → null', () => {
    expect(parseServerTiming(null)).toBeNull()
    expect(parseServerTiming('cfL4;desc="x"')).toBeNull()
  })
  it('sums every dur', () => {
    expect(parseServerTiming('cfSpeedEdge;dur=4, cfSpeedWorker;dur=23')).toBe(27)
  })
})

describe('planner', () => {
  const plan: PhasePlan = {
    sizes: [
      [100, 2],
      [1000, 1],
    ],
    phaseMs: 10_000,
    maxBytes: 10_000,
  }
  const step = (s: StepState, ms: number, failed = false) =>
    afterSample(plan, s, { bytes: nextSize(plan, s) as number, ms, failed })

  it('repeats a size, then steps up when fast', () => {
    let s = START_STEP
    expect(nextSize(plan, s)).toBe(100)
    s = step(s, 50)
    expect(nextSize(plan, s)).toBe(100)
    s = step(s, 50)
    expect(nextSize(plan, s)).toBe(1000)
  })
  it('stops instead of stepping up when the last request was slow', () => {
    let s = step(START_STEP, 50)
    s = step(s, 1500)
    expect(nextSize(plan, s)).toBe('done')
  })
  it('stops after the last step', () => {
    let s = step(START_STEP, 50)
    s = step(s, 50)
    s = step(s, 50)
    expect(nextSize(plan, s)).toBe('done')
  })
  it('stops at the time cap', () => {
    expect(nextSize(plan, { ...START_STEP, elapsedMs: 10_000 })).toBe('done')
  })
  it('stops when the next size would pass the byte cap', () => {
    expect(nextSize(plan, { ...START_STEP, bytes: 9_950 })).toBe('done')
  })
  it('a failed sample above step 0 stops the phase; at step 0 it is skipped', () => {
    expect(nextSize(plan, step(START_STEP, 5, true))).toBe(100)
    expect(
      nextSize(plan, afterSample(plan, { ...START_STEP, step: 1 }, { bytes: 0, ms: 5, failed: true })),
    ).toBe('done')
  })
})
