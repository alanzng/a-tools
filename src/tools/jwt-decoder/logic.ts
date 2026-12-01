import { err, ok, type Result } from '@/kit'

export interface DecodedJwt {
  header: unknown
  payload: unknown
  headerJson: string
  payloadJson: string
  signature: string
}

export interface TimeClaim {
  name: 'exp' | 'iat' | 'nbf'
  seconds: number
  date: Date
}

export type TokenStatus = 'expired' | 'not-yet-valid' | 'active' | 'no-expiry'

function cleanToken(input: string): string {
  let t = input.trim().replace(/^bearer\s+/i, '').trim()
  t = t.replace(/^(["'])(.*)\1$/s, '$2')
  return t.replace(/\s+/g, '')
}

function decodeBase64Url(part: string): string | null {
  const body = part.replace(/=+$/, '')
  if (!/^[A-Za-z0-9_-]+$/.test(body) || body.length % 4 === 1) return null
  try {
    const bin = atob(body.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

function decodePart(part: string, name: 'header' | 'payload'): Result<unknown> {
  const text = decodeBase64Url(part)
  if (text === null) return err(`The ${name} is not valid Base64URL text.`)
  try {
    return ok(JSON.parse(text) as unknown)
  } catch {
    return err(`The ${name} is not valid JSON.`)
  }
}

export function decodeJwt(token: string): Result<DecodedJwt> {
  const parts = cleanToken(token).split('.')
  const [h, p, signature] = parts
  if (parts.length !== 3 || h === undefined || p === undefined || signature === undefined) {
    return err(`A JWT has three parts separated by dots, but found ${parts.length}.`)
  }
  const header = decodePart(h, 'header')
  if (!header.ok) return header
  const payload = decodePart(p, 'payload')
  if (!payload.ok) return payload
  return ok({
    header: header.value,
    payload: payload.value,
    headerJson: JSON.stringify(header.value, null, 2),
    payloadJson: JSON.stringify(payload.value, null, 2),
    signature,
  })
}

function claimSeconds(payload: unknown, name: string): number | undefined {
  if (typeof payload !== 'object' || payload === null) return undefined
  const v = (payload as Record<string, unknown>)[name]
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}

export function timeClaims(payload: unknown): TimeClaim[] {
  const claims: TimeClaim[] = []
  for (const name of ['exp', 'iat', 'nbf'] as const) {
    const seconds = claimSeconds(payload, name)
    if (seconds === undefined) continue
    const date = new Date(seconds * 1000)
    if (Number.isNaN(date.getTime())) continue
    claims.push({ name, seconds, date })
  }
  return claims
}

export function tokenStatus(payload: unknown, now: Date): TokenStatus {
  const t = now.getTime() / 1000
  const exp = claimSeconds(payload, 'exp')
  const nbf = claimSeconds(payload, 'nbf')
  if (exp !== undefined && exp <= t) return 'expired'
  if (nbf !== undefined && nbf > t) return 'not-yet-valid'
  return exp !== undefined ? 'active' : 'no-expiry'
}
