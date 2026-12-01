import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { EngineDeps, RunOutcome } from './engine'
import { EMPTY_RESULT, type SpeedResult } from './logic'
import Tool from './Tool'

interface Run {
  deps: EngineDeps
  finish: (o: RunOutcome) => void
}
const runs: Run[] = []

vi.mock('./engine', async (importOriginal) => {
  const real = await importOriginal<typeof import('./engine')>()
  return {
    ...real,
    runSpeedTest: vi.fn(
      (deps: EngineDeps) =>
        new Promise<RunOutcome>((resolve) => {
          runs.push({ deps, finish: resolve })
        }),
    ),
  }
})
const { runSpeedTest } = await import('./engine')

const fetchSpy = vi.fn()
beforeEach(() => {
  runs.length = 0
  vi.mocked(runSpeedTest).mockClear()
  fetchSpy.mockReset()
  vi.stubGlobal('fetch', fetchSpy)
})
afterEach(() => vi.unstubAllGlobals())

const FULL: SpeedResult = {
  downloadMbps: 480,
  uploadMbps: 41,
  latencyMs: 12,
  jitterMs: 2,
  colo: 'SIN',
  bytesUsed: 212e6,
}
const button = (name: string) => screen.getByRole('button', { name })
const row = (label: string) =>
  screen.getAllByText(label).find((e) => e.tagName === 'DT')?.nextElementSibling?.textContent
const big = () => screen.getByTestId('big-number').textContent

const last = () => runs.at(-1)!
const finish = async (o: RunOutcome, r = last()) => {
  await act(async () => r.finish(o))
}
const progress = (p: Parameters<EngineDeps['onProgress']>[0], r = last()) => {
  act(() => r.deps.onProgress(p))
}

it('fetches nothing on mount and focuses Start', () => {
  render(<Tool />)
  expect(button('Start')).toHaveFocus()
  expect(
    screen.getByText(
      'Sends test data to speed.cloudflare.com (Cloudflare sees your IP). Uses up to ~350 MB.',
    ),
  ).toBeInTheDocument()
  expect(fetchSpy).not.toHaveBeenCalled()
  expect(runSpeedTest).not.toHaveBeenCalled()
})

it('start → live number → done with results', async () => {
  render(<Tool />)
  await userEvent.click(button('Start'))
  expect(button('Stop')).toBeInTheDocument()
  progress({ phase: 'latency', liveMbps: null, result: EMPTY_RESULT })
  expect(screen.getByRole('status')).toHaveTextContent('Measuring latency…')
  progress({ phase: 'download', liveMbps: 487.2, result: { ...EMPTY_RESULT, latencyMs: 12 } })
  expect(big()).toContain('487')
  expect(big()).toContain('Mbps')
  expect(screen.getByRole('status')).toHaveTextContent('Download…')
  await finish({ result: FULL, error: null })
  expect(big()).toContain('480')
  expect(row('Download')).toBe('480 Mbps')
  expect(row('Upload')).toBe('41 Mbps')
  expect(row('Latency')).toBe('12 ms')
  expect(row('Jitter')).toBe('2 ms')
  expect(row('Server')).toBe('SIN')
  expect(row('Data used')).toBe('212 MB')
  expect(button('Run again')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('status')).toHaveTextContent('Done. Download 480 Mbps, upload 41 Mbps.')
})

it('labels the big number with the phase it measures', async () => {
  render(<Tool />)
  await userEvent.click(button('Start'))
  progress({ phase: 'upload', liveMbps: 40, result: EMPTY_RESULT })
  expect(screen.getByRole('status')).toHaveTextContent('Step 3 of 3')
  expect(screen.getByTestId('big-number').previousElementSibling).toHaveTextContent('Upload')
  await finish({ result: FULL, error: null })
  expect(screen.getByTestId('big-number').previousElementSibling).toHaveTextContent('Download')
})

it('stop aborts and shows partial results with dashes', async () => {
  render(<Tool />)
  await userEvent.click(button('Start'))
  const r = last()
  await userEvent.click(button('Stop'))
  expect(r.deps.signal.aborted).toBe(true)
  await finish({ result: { ...FULL, uploadMbps: null }, error: null }, r)
  expect(row('Upload')).toBe('—')
  expect(button('Run again')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('shows the error with partial results', async () => {
  render(<Tool />)
  await userEvent.click(button('Start'))
  await finish({
    result: { ...EMPTY_RESULT, downloadMbps: 100, latencyMs: 9 },
    error: { message: 'speed.cloudflare.com did not respond as expected (upload)' },
  })
  expect(screen.getByRole('alert')).toHaveTextContent(
    'speed.cloudflare.com did not respond as expected (upload)',
  )
  expect(big()).toContain('100')
  expect(row('Upload')).toBe('—')
})

it('shows a dash in the big number when there is no download result', async () => {
  render(<Tool />)
  await userEvent.click(button('Start'))
  await finish({ result: EMPTY_RESULT, error: { message: 'Speed test needs a network connection' } })
  expect(big()).toContain('—')
  expect(button('Run again')).toBeInTheDocument()
})

it('run again clears old results', async () => {
  render(<Tool />)
  await userEvent.click(button('Start'))
  const first = last()
  await finish({ result: FULL, error: { message: 'old error' } }, first)
  await userEvent.click(button('Run again'))
  expect(runs).toHaveLength(2)
  expect(screen.queryByText('480 Mbps')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  progress({ phase: 'upload', liveMbps: 999, result: FULL }, first)
  expect(screen.queryByText('999')).toBeNull()
  await finish({ result: FULL, error: null }, first)
  expect(button('Stop')).toBeInTheDocument()
})

it('aborts the run on unmount', async () => {
  const { unmount } = render(<Tool />)
  await userEvent.click(button('Start'))
  const r = last()
  unmount()
  expect(r.deps.signal.aborted).toBe(true)
})
