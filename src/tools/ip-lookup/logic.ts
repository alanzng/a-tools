import { err, ok, type Result } from '@/kit'

export type IpKind =
  | 'public'
  | 'private'
  | 'loopback'
  | 'link-local'
  | 'cgnat'
  | 'multicast'
  | 'documentation'
  | 'unspecified'
  | 'reserved'

export interface ParsedIp {
  version: 4 | 6
  /** Dotted IPv4, or RFC 5952 compressed lowercase IPv6. */
  canonical: string
  kind: IpKind
  /** Canonical, except IPv4-mapped IPv6 uses the inner IPv4. */
  lookupAddress: string
}

const INVALID = 'not a valid IPv4 or IPv6 address'

export function isLookupable(kind: IpKind): boolean {
  return kind === 'public'
}

/** Parses dotted IPv4 into 4 octets, or null. */
function parseV4(text: string): number[] | null {
  const parts = text.split('.')
  if (parts.length !== 4) return null
  const out: number[] = []
  for (const p of parts) {
    if (!/^(0|[1-9][0-9]{0,2})$/.test(p)) return null
    const n = Number(p)
    if (n > 255) return null
    out.push(n)
  }
  return out
}

// [base, prefix length, kind]; base is a 32-bit unsigned value.
const V4_RULES: ReadonlyArray<readonly [number, number, IpKind]> = [
  [0x00000000, 32, 'unspecified'],
  [0x00000000, 8, 'reserved'],
  [0x0a000000, 8, 'private'],
  [0x64400000, 10, 'cgnat'],
  [0x7f000000, 8, 'loopback'],
  [0xa9fe0000, 16, 'link-local'],
  [0xac100000, 12, 'private'],
  [0xc0000000, 24, 'reserved'],
  [0xc0000200, 24, 'documentation'],
  [0xc0a80000, 16, 'private'],
  [0xc6120000, 15, 'reserved'],
  [0xc6336400, 24, 'documentation'],
  [0xcb007100, 24, 'documentation'],
  [0xe0000000, 4, 'multicast'],
  [0xf0000000, 4, 'reserved'],
]

function classifyV4(octets: number[]): IpKind {
  const [a = 0, b = 0, c = 0, d = 0] = octets
  const value = ((a * 256 + b) * 256 + c) * 256 + d
  let best: IpKind = 'public'
  let bestLen = -1
  for (const [base, len, kind] of V4_RULES) {
    const size = 2 ** (32 - len)
    if (Math.floor(value / size) === Math.floor(base / size) && len > bestLen) {
      best = kind
      bestLen = len
    }
  }
  return best
}

/** Parses IPv6 into 8 groups, or null. */
function parseV6(text: string): number[] | null {
  if (!/^[0-9a-fA-F:.]+$/.test(text)) return null
  let work = text
  const lastColon = work.lastIndexOf(':')
  const lastPart = work.slice(lastColon + 1)
  if (lastPart.includes('.')) {
    const tail = parseV4(lastPart)
    if (!tail) return null
    const [a = 0, b = 0, c = 0, d = 0] = tail
    work =
      work.slice(0, lastColon + 1) +
      (a * 256 + b).toString(16) +
      ':' +
      (c * 256 + d).toString(16)
  } else if (work.includes('.')) {
    return null
  }
  const halves = work.split('::')
  if (halves.length > 2) return null
  const toGroups = (s: string): number[] | null => {
    if (s === '') return []
    const out: number[] = []
    for (const g of s.split(':')) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null
      out.push(parseInt(g, 16))
    }
    return out
  }
  const head = toGroups(halves[0] ?? '')
  if (!head) return null
  if (halves.length === 1) {
    return head.length === 8 ? head : null
  }
  const rest = toGroups(halves[1] ?? '')
  if (!rest) return null
  const missing = 8 - head.length - rest.length
  if (missing < 1) return null
  return [...head, ...Array<number>(missing).fill(0), ...rest]
}

function compressV6(groups: number[]): string {
  let bestStart = -1
  let bestLen = 0
  for (let i = 0; i < 8; ) {
    if (groups[i] !== 0) {
      i++
      continue
    }
    let j = i
    while (j < 8 && groups[j] === 0) j++
    if (j - i > bestLen) {
      bestStart = i
      bestLen = j - i
    }
    i = j
  }
  const hex = groups.map((g) => g.toString(16))
  if (bestLen < 2) return hex.join(':')
  return (
    hex.slice(0, bestStart).join(':') +
    '::' +
    hex.slice(bestStart + bestLen).join(':')
  )
}

function classifyV6(groups: number[]): IpKind {
  let v = 0n
  for (const g of groups) v = (v << 16n) | BigInt(g)
  if (v === 0n) return 'unspecified'
  if (v === 1n) return 'loopback'
  const top = (n: number) => v >> BigInt(128 - n)
  if (top(8) === 0xffn) return 'multicast'
  if (top(10) === 0x3fan) return 'link-local' // fe80::/10
  if (top(7) === 0x7en) return 'private' // fc00::/7
  if (top(32) === 0x20010db8n) return 'documentation'
  if (top(20) === 0x3fff0n) return 'documentation' // 3fff::/20 (RFC 9637)
  if (top(48) === 0x200100020000n) return 'reserved' // 2001:2::/48 benchmarking
  if (top(3) === 0x1n) return 'public' // 2000::/3
  return 'reserved'
}

export function parseIp(text: string): Result<ParsedIp> {
  const t = text.trim()
  const v4 = parseV4(t)
  if (v4) {
    return ok({
      version: 4,
      canonical: v4.join('.'),
      kind: classifyV4(v4),
      lookupAddress: v4.join('.'),
    })
  }
  const v6 = t.includes(':') ? parseV6(t) : null
  if (!v6) return err(INVALID)
  const groups = v6
  const isMapped =
    groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff
  if (isMapped) {
    const hi = groups[6] ?? 0
    const lo = groups[7] ?? 0
    const inner = [hi >> 8, hi & 255, lo >> 8, lo & 255]
    const dotted = inner.join('.')
    return ok({
      version: 6,
      canonical: `::ffff:${dotted}`,
      kind: classifyV4(inner),
      lookupAddress: dotted,
    })
  }
  const canonical = compressV6(groups)
  return ok({
    version: 6,
    canonical,
    kind: classifyV6(groups),
    lookupAddress: canonical,
  })
}

/** Numeric value of a plain address (no prefix length), or null if invalid. */
export function addressValue(
  address: string,
): { version: 4 | 6; value: bigint } | null {
  const t = address.trim()
  const v4 = parseV4(t)
  if (v4) {
    return { version: 4, value: v4.reduce((acc, o) => acc * 256n + BigInt(o), 0n) }
  }
  const v6 = t.includes(':') ? parseV6(t) : null
  if (!v6) return null
  return { version: 6, value: v6.reduce((acc, g) => acc * 65536n + BigInt(g), 0n) }
}

export interface LookupRow {
  label: string
  value: string
}

export interface LookupResult {
  ip: string
  rows: LookupRow[]
}

const UNEXPECTED = 'Unexpected response from ipwho.is'

function obj(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

/** Maps an ipwho.is response to display rows. Never exposes URLs. */
export function toLookupRows(data: unknown): Result<LookupResult> {
  const d = obj(data)
  if (!d) return err(UNEXPECTED)
  if (d.success === false) return err(str(d.message) || UNEXPECTED)
  const ip = str(d.ip)
  if (d.success !== true || !ip) return err(UNEXPECTED)

  const rows: LookupRow[] = []
  const add = (label: string, value: string) => {
    if (value) rows.push({ label, value })
  }

  const emoji = str(obj(d.flag)?.emoji)
  const place = [str(d.city), str(d.region), str(d.country)]
    .filter(Boolean)
    .join(', ')
  add('Location', [place, emoji].filter(Boolean).join(' '))
  add('Continent', str(d.continent))
  add('Postal', str(d.postal))
  if (typeof d.latitude === 'number' && typeof d.longitude === 'number') {
    add('Coordinates', `${d.latitude.toFixed(4)}, ${d.longitude.toFixed(4)}`)
  }
  const tz = obj(d.timezone)
  const tzId = str(tz?.id)
  const utc = str(tz?.utc)
  add('Timezone', tzId && utc ? `${tzId} (UTC${utc})` : tzId)
  const conn = obj(d.connection)
  add('ISP', str(conn?.isp))
  add('Org', str(conn?.org))
  if (typeof conn?.asn === 'number') add('ASN', `AS${conn.asn}`)
  add('Domain', str(conn?.domain))

  return ok({ ip, rows })
}
