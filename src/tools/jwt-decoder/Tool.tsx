import { useState } from 'react'
import { CopyButton, JsonOutput, Panels, Stack, TextInput, TextOutput, ToolPage, relativeTime, useNow } from '@/kit'
import tool from './index'
import { decodeJwt, subjectClaim, timeClaims, tokenStatus, type TokenStatus } from './logic'

const BADGES: Record<TokenStatus, { text: string; className: string }> = {
  expired: { text: 'Expired', className: 'text-destructive' },
  'not-yet-valid': { text: 'Not yet valid', className: 'text-destructive' },
  active: { text: 'Active', className: 'text-success' },
  'no-expiry': { text: 'No expiry (exp) claim', className: 'text-muted-foreground' },
}

export default function Tool() {
  const [input, setInput] = useState('')
  const now = useNow(30_000)

  const result = input.trim() === '' ? null : decodeJwt(input)
  const decoded = result?.ok ? result.value : null
  const claims = decoded ? timeClaims(decoded.payload) : []
  const sub = decoded ? subjectClaim(decoded.payload) : undefined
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
          {badge ? (
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-xs font-semibold text-muted-foreground">Status</span>
                <span className={`font-semibold ${badge.className}`}>{badge.text}</span>
              </div>
              {sub !== undefined ? (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-xs font-semibold text-muted-foreground">sub</span>
                  <span className="min-w-0 font-mono text-foreground [overflow-wrap:anywhere]">{sub}</span>
                  <CopyButton value={sub} label="Copy sub" />
                </div>
              ) : null}
            </div>
          ) : null}
          <JsonOutput label="Header" value={decoded?.headerJson ?? ''} rows={5} />
          <div className="flex flex-col gap-2">
            <JsonOutput label="Payload" value={decoded?.payloadJson ?? ''} rows={8} />
            {claims.length > 0 ? (
              <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
                {claims.map((c) => (
                  <li key={c.name} className="flex flex-wrap gap-x-2">
                    <span className="font-mono font-semibold text-foreground">{c.name}</span>
                    <span>{c.date.toISOString().replace('T', ' ').replace('.000Z', ' UTC')}</span>
                    <span>{c.date.toLocaleString()}</span>
                    <span>({relativeTime(c.date, now)})</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="flex flex-col gap-1">
            <TextOutput label="Signature" value={decoded?.signature ?? ''} rows={2} />
            {decoded ? (
              <p className="text-xs text-muted-foreground">
                Decoded only. The signature is not verified, so do not trust these claims yet.
              </p>
            ) : null}
          </div>
        </Stack>
      </Panels>
    </ToolPage>
  )
}
