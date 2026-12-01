// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SOURCES, buildBots, fetchJson } from './update-bot-ranges.mjs'

const src = (bot: string) => ({ operator: 'Op', bot, urls: [`https://example.test/${bot}.json`] })
const body = (creationTime: string, ...prefixes: Record<string, string>[]) => ({
  creationTime,
  prefixes,
})

describe('buildBots', () => {
  it('builds lists in source order', () => {
    const data = buildBots([
      {
        source: src('A'),
        bodies: [body('2026-11-01T00:00:00.000000', { ipv4Prefix: '1.2.3.0/24' }, { ipv6Prefix: '2001:db8::/32' })],
      },
      { source: src('B'), bodies: [body('2026-11-20T10:00:00', { ipv4Prefix: '5.6.7.0/24' })] },
    ])
    expect(data.lists.map((l) => l.bot)).toEqual(['A', 'B'])
    expect(data.lists[0]).toMatchObject({ v4: ['1.2.3.0/24'], v6: ['2001:db8::/32'], updated: '2026-11-01' })
    expect(data.lists[1]).toMatchObject({ v4: ['5.6.7.0/24'], v6: [] })
    expect(data.updated).toBe('2026-11-20')
  })

  it("merges and de-duplicates a label's URLs", () => {
    const source = { operator: 'Op', bot: 'A', urls: ['https://example.test/a1.json', 'https://example.test/a2.json'] }
    const data = buildBots([
      {
        source,
        bodies: [
          body('2026-11-01T00:00:00', { ipv4Prefix: '1.2.3.0/24' }),
          body('2026-11-05T00:00:00', { ipv4Prefix: '1.2.3.0/24' }),
        ],
      },
    ])
    expect(data.lists[0]?.v4).toEqual(['1.2.3.0/24'])
    expect(data.lists[0]?.updated).toBe('2026-11-05')
  })

  it('keeps host-bit prefixes as published', () => {
    const data = buildBots([{ source: src('A'), bodies: [body('2026-11-01T00:00:00', { ipv4Prefix: '66.249.66.1/27' })] }])
    expect(data.lists[0]?.v4).toEqual(['66.249.66.1/27'])
  })

  it('rejects a body without prefixes', () => {
    expect(() => buildBots([{ source: src('A'), bodies: [{}] }])).toThrow('https://example.test/A.json')
  })

  it('rejects an empty list', () => {
    expect(() => buildBots([{ source: src('A'), bodies: [body('2026-11-01T00:00:00')] }])).toThrow(
      'https://example.test/A.json',
    )
  })

  it.each(['1.2.3.4/33', '1.2.3/24', '::1/129', 'zz::/16', '1.2.3.4', 'fe80::1%eth0/64'])('rejects malformed CIDR %s', (cidr) => {
    const prefix = cidr.includes(':') ? { ipv6Prefix: cidr } : { ipv4Prefix: cidr }
    expect(() => buildBots([{ source: src('A'), bodies: [body('2026-11-01T00:00:00', prefix)] }])).toThrow(
      'https://example.test/A.json',
    )
  })

  it('rejects a bodies/urls count mismatch, naming the bot', () => {
    const source = { operator: 'Op', bot: 'Mismatch', urls: ['https://example.test/m1.json', 'https://example.test/m2.json'] }
    expect(() =>
      buildBots([{ source, bodies: [body('2026-11-01T00:00:00', { ipv4Prefix: '1.2.3.0/24' })] }]),
    ).toThrow('Mismatch')
  })
})

describe('fetchJson', () => {
  const URL_ = 'https://example.test/x.json'
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('names the URL when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed', { cause: new Error('ENOTFOUND') })))
    await expect(fetchJson(URL_)).rejects.toThrow(`${URL_}: ENOTFOUND`)
  })

  it('names the URL on a non-2xx response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 503 })))
    await expect(fetchJson(URL_)).rejects.toThrow(`${URL_}: HTTP 503`)
  })

  it('names the URL on a non-JSON body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 200 })))
    await expect(fetchJson(URL_)).rejects.toThrow(`${URL_}: response is not JSON`)
  })

  it('returns parsed JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"a":1}', { status: 200 })))
    await expect(fetchJson(URL_)).resolves.toEqual({ a: 1 })
  })
})

describe('SOURCES', () => {
  it('matches the spec', () => {
    expect(SOURCES).toHaveLength(12)
    expect(SOURCES.map((s) => s.bot)).toEqual([
      'Googlebot',
      'Google special crawler',
      'Google user-triggered fetcher',
      'Bingbot',
      'Applebot',
      'DuckDuckBot / DuckAssistBot',
      'GPTBot',
      'ChatGPT-User',
      'OAI-SearchBot',
      'PerplexityBot',
      'Perplexity-User',
      'CCBot',
    ])
    expect(SOURCES.find((s) => s.bot === 'Google user-triggered fetcher')?.urls).toHaveLength(2)
    expect(SOURCES.find((s) => s.bot.startsWith('DuckDuckBot'))?.urls).toHaveLength(2)
    expect(SOURCES.flatMap((s) => s.urls)).toHaveLength(14)
    for (const s of SOURCES) for (const u of s.urls) expect(u.startsWith('https://')).toBe(true)
  })
})
