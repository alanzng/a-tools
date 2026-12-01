import { err, ok, type Result } from '@/kit'

// The only network code in a-tools: a lookup request to ipwho.is.
export const IPWHOIS_URL = 'https://ipwho.is/'

export interface LookupResponse {
  /** Body text verbatim, for display through formatJson. */
  raw: string
  data: unknown
}

export async function lookup(
  ip: string | null,
  signal: AbortSignal,
): Promise<Result<LookupResponse>> {
  const url = ip === null ? IPWHOIS_URL : IPWHOIS_URL + encodeURIComponent(ip)
  let response: Response
  try {
    response = await fetch(url, { signal })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return err('Lookup cancelled')
    return err('Lookup needs a network connection')
  }
  if (response.status === 429) return err('Rate limited by ipwho.is, try again later')
  if (!response.ok) return err(`ipwho.is returned HTTP ${response.status}`)
  try {
    const raw = await response.text()
    return ok({ raw, data: JSON.parse(raw) as unknown })
  } catch {
    return err('Unexpected response from ipwho.is')
  }
}
