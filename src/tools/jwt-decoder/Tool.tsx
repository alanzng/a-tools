import { useEffect, useState } from 'react'
import { Panels, Stack, TextInput, TextOutput, ToolPage } from '@/kit'
import tool from './index'
import { decodeJwt, timeClaims, tokenStatus, type TokenStatus } from './logic'

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 86400],
  ['month', 30 * 86400],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
]

function relative(date: Date, now: Date): string {
  const diff = (date.getTime() - now.getTime()) / 1000
  const abs = Math.abs(diff)
  const [unit, size] = UNITS.find(([, s]) => abs >= s) ?? ['second', 1]
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(
    Math.round(diff / size),
    unit,
  )
}

const BADGES: Partial<Record<TokenStatus, { text: string; className: string }>> = {
  expired: { text: 'Expired', className: 'text-destructive' },
  'not-yet-valid': { text: 'Not yet valid', className: 'text-destructive' },
  active: { text: 'Active', className: 'text-success' },
}

export default function Tool() {
  const [input, setInput] = useState('')
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  const result = input.trim() === '' ? null : decodeJwt(input)
  const decoded = result?.ok ? result.value : null
  const claims = decoded ? timeClaims(decoded.payload) : []
  const badge = decoded ? BADGES[tokenStatus(decoded.payload, now)] : undefined

  return (
    <ToolPage tool={tool}>
      <Panels>
        <TextInput
          label="Token"
          value={input}
          onChange={setInput}
          placeholder="eyJhbGciOi..."
          autoFocus
          error={result && !result.ok ? result.error : null}
        />
        <Stack>
          <TextOutput label="Header" value={decoded?.headerJson ?? ''} rows={5} />
          <div className="flex flex-col gap-2">
            {badge ? (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-xs font-semibold text-muted-foreground">Status</span>
                <span className={`font-semibold ${badge.className}`}>{badge.text}</span>
              </div>
            ) : null}
            <TextOutput label="Payload" value={decoded?.payloadJson ?? ''} rows={8} />
            {claims.length > 0 ? (
              <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
                {claims.map((c) => (
                  <li key={c.name} className="flex flex-wrap gap-x-2">
                    <span className="font-mono font-semibold text-foreground">{c.name}</span>
                    <span>{c.date.toISOString().replace('T', ' ').replace('.000Z', ' UTC')}</span>
                    <span>{c.date.toLocaleString()}</span>
                    <span>({relative(c.date, now)})</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <TextOutput label="Signature" value={decoded?.signature ?? ''} rows={2} />
        </Stack>
      </Panels>
    </ToolPage>
  )
}
