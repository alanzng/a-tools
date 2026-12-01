import { err, ok, type Result } from '@/kit'

export function encodeBase64(text: string, opts: { urlSafe: boolean }): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  const standard = btoa(binary)
  return opts.urlSafe
    ? standard.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    : standard
}

export function decodeBase64(input: string): Result<string> {
  const body = input.replace(/\s+/g, '').replace(/={1,2}$/, '')
  const bad = /[^A-Za-z0-9+/_-]/u.exec(body) // u: quote a whole code point, never half a surrogate pair
  if (bad) return err(`Invalid Base64 character "${bad[0]}".`)
  if (body.length % 4 === 1) return err('Invalid Base64 length.')
  const standard = body.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(standard.padEnd(Math.ceil(standard.length / 4) * 4, '='))
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  try {
    return ok(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    return err('Decoded bytes are not valid UTF-8 text.')
  }
}
