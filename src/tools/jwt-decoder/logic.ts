import { err, formatJson, ok, type Result } from '@/kit'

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

interface DecodedPart {
  /** The parsed value, used for validation and time claims. */
  value: unknown
  /** The JSON re-indented token by token, so numbers keep every digit as written. */
  json: string
}

function decodePart(part: string, name: 'header' | 'payload'): Result<DecodedPart> {
  const text = decodeBase64Url(part)
  if (text === null) return err(`The ${name} is not valid Base64URL text.`)
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return err(`The ${name} is not valid JSON.`)
  }
  const json = formatJson(text, '2')
  return json.ok ? ok({ value, json: json.value }) : json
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
    header: header.value.value,
    payload: payload.value.value,
    headerJson: header.value.json,
    payloadJson: payload.value.json,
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

/** The payload's `sub` as text to copy, or undefined when there is nothing that copies faithfully. */
export function subjectClaim(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return undefined
  const sub = (payload as Record<string, unknown>).sub
  if (typeof sub === 'string') return sub === '' ? undefined : sub
  // Larger or fractional numbers may already have lost digits in JSON.parse.
  if (typeof sub === 'number' && Number.isSafeInteger(sub)) return String(sub)
  return undefined
}
