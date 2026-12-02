import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BadgeCheck, ExternalLink } from 'lucide-react'
import {
  Button,
  ErrorNote,
  Stack,
  TextInput,
  TextOutput,
  ToolPage,
  formatJson,
  type ToolError,
} from '@/kit'
import { lookup } from './api'
import { BOTS, matchCrawler } from './bots'
import tool from './index'
import { isLookupable, parseIp, toLookupRows, type LookupResult } from './logic'

interface Loaded {
  result: LookupResult
  json: string
}

const KIND_NAMES = {
  public: 'Public',
  private: 'Private',
  loopback: 'Loopback',
  'link-local': 'Link-local',
  cgnat: 'Carrier-grade NAT',
  multicast: 'Multicast',
  documentation: 'Documentation',
  unspecified: 'Unspecified',
  reserved: 'Reserved',
} as const

const KIND_LABELS = {
  ...KIND_NAMES,
  public: 'public',
  private: 'private',
  loopback: 'loopback',
  'link-local': 'link-local',
  cgnat: 'carrier-grade NAT',
  multicast: 'multicast',
  documentation: 'documentation',
  unspecified: 'unspecified',
  reserved: 'reserved',
} as const

const linkClass =
  'inline-flex items-center gap-1 rounded-sm text-foreground underline underline-offset-2 outline-none hover:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50'

function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className={linkClass} href={href} target="_blank" rel="noreferrer">
      {children}
      <ExternalLink aria-hidden className="size-3" />
      <span className="sr-only">{', opens in a new tab'}</span>
    </a>
  )
}

export default function Tool() {
  const [input, setInput] = useState('')
  const [pending, setPending] = useState<AbortController | null>(null)
  const [response, setResponse] = useState<Loaded | null>(null)
  const [lookupError, setLookupError] = useState<ToolError | null>(null)

  const pendingRef = useRef<AbortController | null>(null)
  useEffect(() => {
    pendingRef.current = pending
  }, [pending])
  useEffect(() => () => pendingRef.current?.abort(), [])

  const blank = input.trim() === ''
  const parsed = blank ? null : parseIp(input)
  const ip = parsed?.ok ? parsed.value : null
  const crawler = ip && isLookupable(ip.kind) ? matchCrawler(ip) : null
  const canLookup = ip !== null && isLookupable(ip.kind) && pending === null

  const shown = (() => {
    if (!response || !ip) return null
    const r = parseIp(response.result.ip)
    return r.ok && r.value.lookupAddress === ip.lookupAddress ? response : null
  })()

  const edit = (v: string) => {
    pending?.abort()
    setPending(null)
    setLookupError(null)
    setInput(v)
  }

  const run = async (address: string | null) => {
    const controller = new AbortController()
    setPending(controller)
    setLookupError(null)
    setResponse(null)
    const res = await lookup(address, controller.signal)
    if (controller.signal.aborted) return
    setPending(null)
    if (!res.ok) {
      setLookupError(res.error)
      return
    }
    const rows = toLookupRows(res.value.data)
    if (!rows.ok) {
      setLookupError(rows.error)
      return
    }
    const echoed = parseIp(rows.value.ip)
    if (!echoed.ok || (address !== null && echoed.value.lookupAddress !== address)) {
      setLookupError({ message: 'Unexpected response from ipwho.is' })
      return
    }
    const json = formatJson(res.value.raw, '2')
    setResponse({ result: rows.value, json: json.ok ? json.value : res.value.raw })
    if (address === null) setInput(rows.value.ip)
  }

  return (
    <ToolPage tool={tool} network="ipwho.is">
      <Stack>
        <div className="flex min-w-0 flex-col gap-3">
          <TextInput
            label="IP address"
            value={input}
            onChange={edit}
            autoFocus
            singleLine
            onSubmit={() => {
              if (canLookup && ip) void run(ip.lookupAddress)
            }}
            placeholder="8.8.8.8 or 2001:4860:4860::8888"
            error={parsed && !parsed.ok ? parsed.error : null}
          />
          {ip ? (
            <p className="text-sm text-muted-foreground">
              {`IPv${ip.version} · ${KIND_LABELS[ip.kind]} · ${ip.canonical}`}
            </p>
          ) : null}
          {crawler ? (
            <span
              title={`List updated ${crawler.updated}`}
              className="flex w-fit items-center gap-1 rounded-sm bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground"
            >
              <BadgeCheck aria-hidden className="size-3.5 shrink-0" />
              {`Verified crawler: ${crawler.bot} (${crawler.operator})`}
            </span>
          ) : ip && isLookupable(ip.kind) ? (
            <p className="text-xs text-muted-foreground">
              {`Not in known crawler lists (updated ${BOTS.updated})`}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={!canLookup} onClick={() => ip && void run(ip.lookupAddress)}>
              Look up
            </Button>
            <Button variant="outline" disabled={pending !== null} onClick={() => void run(null)}>
              My IP
            </Button>
            {canLookup && ip ? (
              <OutLink href={`http://ip-api.com/json/${ip.lookupAddress}?fields=66846719`}>Open in ip-api</OutLink>
            ) : null}
            <OutLink href="http://edns.ip-api.com/json">DNS check</OutLink>
          </div>
          {ip && !isLookupable(ip.kind) ? (
            <p className="text-sm text-muted-foreground">
              {KIND_NAMES[ip.kind]} addresses have no public location data.
            </p>
          ) : null}
          {pending ? (
            <p role="status" className="text-sm text-muted-foreground">
              Looking up…
            </p>
          ) : null}
          {lookupError ? <ErrorNote error={lookupError} /> : null}
          {shown ? (
            <>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                {shown.result.rows.map((row) => (
                  <div key={row.label} className="contents">
                    <dt className="font-semibold text-muted-foreground">{row.label}</dt>
                    <dd className="text-foreground">{row.value}</dd>
                  </div>
                ))}
              </dl>
              <TextOutput label="Raw JSON" value={shown.json} rows={12} wrap={false} />
            </>
          ) : null}
        </div>
      </Stack>
    </ToolPage>
  )
}
