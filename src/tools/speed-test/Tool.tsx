import { useEffect, useRef, useState } from 'react'
import { Button, ErrorNote, Stack, ToolPage, type ToolError } from '@/kit'
import { browserDeps, runSpeedTest, type Progress } from './engine'
import tool from './index'
import { EMPTY_RESULT, formatMB, formatMs, formatSpeed, type Phase, type SpeedResult } from './logic'

type Status = 'idle' | 'running' | 'done'

const PHASE_LINE: Record<Phase, string> = {
  latency: 'Measuring latency…',
  download: 'Download…',
  upload: 'Upload…',
}

const speedText = (mbps: number | null) => {
  const f = formatSpeed(mbps)
  return f ? `${f.value} ${f.unit}` : '—'
}

export default function Tool() {
  const [status, setStatus] = useState<Status>('idle')
  const [phase, setPhase] = useState<Phase | null>(null)
  const [live, setLive] = useState<number | null>(null)
  const [result, setResult] = useState<SpeedResult>(EMPTY_RESULT)
  const [error, setError] = useState<ToolError | null>(null)
  const current = useRef<AbortController | null>(null)

  useEffect(() => () => current.current?.abort(), [])

  const start = async () => {
    current.current?.abort()
    const controller = new AbortController()
    current.current = controller
    setStatus('running')
    setPhase(null)
    setLive(null)
    setResult(EMPTY_RESULT)
    setError(null)

    const onProgress = (p: Progress) => {
      if (current.current !== controller) return
      setPhase(p.phase)
      if (p.phase !== 'latency') setLive(p.liveMbps)
      setResult(p.result)
    }
    const outcome = await runSpeedTest(browserDeps(controller.signal, onProgress))
    if (current.current !== controller) return
    current.current = null
    setResult(outcome.result)
    setError(outcome.error)
    setPhase(null)
    setStatus('done')
  }

  const stop = () => current.current?.abort()

  const shown = status === 'running' ? live : status === 'done' ? result.downloadMbps : null
  const formatted = formatSpeed(shown)

  const rows: [string, string][] = [
    ['Download', speedText(result.downloadMbps)],
    ['Upload', speedText(result.uploadMbps)],
    ['Latency', formatMs(result.latencyMs)],
    ['Jitter', formatMs(result.jitterMs)],
    ['Server', result.colo ?? '—'],
    ['Data used', status === 'idle' ? '—' : formatMB(result.bytesUsed)],
  ]

  return (
    <ToolPage tool={tool}>
      <Stack>
        <p className="text-sm text-muted-foreground">
          Sends test data to speed.cloudflare.com (Cloudflare sees your IP). Uses up to ~350 MB.
        </p>
        {status !== 'idle' ? (
          <div className="flex flex-col gap-1 py-2">
            <p data-testid="big-number" aria-live="polite" className="flex items-baseline gap-2">
              <span className="text-5xl font-semibold text-primary">{formatted?.value ?? '—'}</span>
              <span className="text-muted-foreground">{formatted?.unit ?? 'Mbps'}</span>
            </p>
            <p role="status" className="min-h-5 text-sm text-muted-foreground">
              {status === 'running' && phase ? PHASE_LINE[phase] : ''}
            </p>
          </div>
        ) : null}
        <div>
          {status === 'running' ? (
            <Button variant="outline" onClick={stop}>
              Stop
            </Button>
          ) : (
            <Button autoFocus onClick={() => void start()}>
              {status === 'idle' ? 'Start' : 'Run again'}
            </Button>
          )}
        </div>
        {error ? <ErrorNote error={error} /> : null}
        {status !== 'idle' ? (
          <dl className="grid w-fit grid-cols-[auto_auto] gap-x-6 gap-y-1 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="font-semibold text-muted-foreground">{label}</dt>
                <dd className="text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Stack>
    </ToolPage>
  )
}
