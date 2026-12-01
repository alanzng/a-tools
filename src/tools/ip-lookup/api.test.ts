import { afterEach, describe, expect, it, vi } from 'vitest'
import { err, ok } from '@/kit'
import { IPWHOIS_URL, lookup } from './api'

function stubFetch(impl: () => Promise<unknown>) {
  const fn = vi.fn(impl)
  vi.stubGlobal('fetch', fn)
  return fn
}

function response(body: string, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: () => Promise.resolve(body) }
}

describe('lookup', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('fetches the address', async () => {
    const raw = '{"success":true,"ip":"8.8.8.8"}'
    const fetchFn = stubFetch(() => Promise.resolve(response(raw)))
    const { signal } = new AbortController()
    const result = await lookup('8.8.8.8', signal)
    expect(fetchFn).toHaveBeenCalledWith('https://ipwho.is/8.8.8.8', { signal })
    expect(result).toEqual(ok({ raw, data: { success: true, ip: '8.8.8.8' } }))
  })

  it('fetches my IP when ip is null', async () => {
    const fetchFn = stubFetch(() => Promise.resolve(response('{}')))
    const { signal } = new AbortController()
    await lookup(null, signal)
    expect(IPWHOIS_URL).toBe('https://ipwho.is/')
    expect(fetchFn).toHaveBeenCalledWith('https://ipwho.is/', { signal })
  })

  it('reports offline', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    const result = await lookup('8.8.8.8', new AbortController().signal)
    expect(result).toEqual(err('Lookup needs a network connection'))
  })

  it('reports rate limiting', async () => {
    stubFetch(() => Promise.resolve(response('', 429)))
    const result = await lookup('8.8.8.8', new AbortController().signal)
    expect(result).toEqual(err('Rate limited by ipwho.is, try again later'))
  })

  it('reports other HTTP errors', async () => {
    stubFetch(() => Promise.resolve(response('', 503)))
    const result = await lookup('8.8.8.8', new AbortController().signal)
    expect(result).toEqual(err('ipwho.is returned HTTP 503'))
  })

  it('rejects a non-JSON body', async () => {
    stubFetch(() => Promise.resolve(response('<html>')))
    const result = await lookup('8.8.8.8', new AbortController().signal)
    expect(result).toEqual(err('Unexpected response from ipwho.is'))
  })

  it('resolves to an error when aborted', async () => {
    stubFetch(() => Promise.reject(new DOMException('', 'AbortError')))
    const result = await lookup('8.8.8.8', new AbortController().signal)
    expect(result.ok).toBe(false)
  })
})
