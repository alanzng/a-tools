import { describe, expect, it } from 'vitest'
import { BOTS, matchCrawler, type BotsData } from './bots'
import { addressValue, parseIp } from './logic'

const p = (s: string) => {
  const r = parseIp(s)
  if (!r.ok) throw new Error(`bad ip ${s}`)
  return r.value
}

const list = (bot: string, v4: string[], v6: string[] = []) => ({
  operator: 'Op',
  bot,
  updated: '2026-12-01',
  v4,
  v6,
})

const FIX: BotsData = {
  updated: '2026-12-01',
  lists: [
    {
      operator: 'Google',
      bot: 'Googlebot',
      updated: '2026-12-01',
      v4: ['66.249.64.0/19'],
      v6: ['2001:4860:4801:10::/64'],
    },
    {
      operator: 'OpenAI',
      bot: 'GPTBot',
      updated: '2026-12-01',
      v4: ['66.249.66.0/24', '20.15.240.64/28'],
      v6: [],
    },
    { operator: 'Other', bot: 'Wide', updated: '2026-12-01', v4: ['66.0.0.0/8'], v6: ['::/0'] },
  ],
}

describe('matchCrawler', () => {
  it('matches the most specific prefix', () => {
    expect(matchCrawler(p('66.249.66.1'), FIX)?.bot).toBe('GPTBot')
    expect(matchCrawler(p('66.249.64.1'), FIX)?.bot).toBe('Googlebot')
    expect(matchCrawler(p('66.1.1.1'), FIX)?.bot).toBe('Wide')
  })

  it('tie goes to the earlier list', () => {
    const d: BotsData = {
      updated: '2026-12-01',
      lists: [list('First', ['10.0.0.0/24']), list('Second', ['10.0.0.0/24'])],
    }
    expect(matchCrawler(p('10.0.0.5'), d)?.bot).toBe('First')
  })

  it('prefix edges', () => {
    expect(matchCrawler(p('20.15.240.64'), FIX)?.bot).toBe('GPTBot')
    expect(matchCrawler(p('20.15.240.79'), FIX)?.bot).toBe('GPTBot')
    expect(matchCrawler(p('20.15.240.80'), FIX)).toBeNull()
    const d: BotsData = { updated: '2026-12-01', lists: [list('One', ['1.2.3.4/32'])] }
    expect(matchCrawler(p('1.2.3.4'), d)?.bot).toBe('One')
    expect(matchCrawler(p('1.2.3.5'), d)).toBeNull()
  })

  it('/0 matches everything of its version', () => {
    const d: BotsData = { updated: '2026-12-01', lists: [list('All', ['0.0.0.0/0'])] }
    expect(matchCrawler(p('8.8.8.8'), d)?.bot).toBe('All')
  })

  it('/128 matches exactly one address', () => {
    const d: BotsData = { updated: '2026-12-01', lists: [list('One6', [], ['2001:db8::1/128'])] }
    expect(matchCrawler(p('2001:db8::1'), d)?.bot).toBe('One6')
    expect(matchCrawler(p('2001:db8::2'), d)).toBeNull()
  })

  it('/64 excludes the address one step outside', () => {
    const d: BotsData = { updated: '2026-12-01', lists: [list('Net6', [], ['2001:4860:4801:10::/64'])] }
    expect(matchCrawler(p('2001:4860:4801:10:ffff:ffff:ffff:ffff'), d)?.bot).toBe('Net6')
    expect(matchCrawler(p('2001:4860:4801:11::'), d)).toBeNull()
    expect(matchCrawler(p('2001:4860:4801:f::ffff'), d)).toBeNull()
  })

  it('masks host bits', () => {
    const d: BotsData = { updated: '2026-12-01', lists: [list('Host', ['66.249.66.1/27'])] }
    expect(matchCrawler(p('66.249.66.0'), d)?.bot).toBe('Host')
    expect(matchCrawler(p('66.249.66.31'), d)?.bot).toBe('Host')
    expect(matchCrawler(p('66.249.66.32'), d)).toBeNull()
  })

  it('matches IPv6', () => {
    expect(matchCrawler(p('2001:4860:4801:10::5'), FIX)?.bot).toBe('Googlebot')
  })

  it('matches IPv4-mapped by inner address', () => {
    expect(matchCrawler(p('::ffff:66.249.66.1'), FIX)?.bot).toBe('GPTBot')
  })

  it('versions never cross-match', () => {
    const v6only: BotsData = { updated: '2026-12-01', lists: [list('V6', [], ['::/0'])] }
    const v4only: BotsData = { updated: '2026-12-01', lists: [list('V4', ['0.0.0.0/0'])] }
    expect(matchCrawler(p('8.8.8.8'), v6only)).toBeNull()
    expect(matchCrawler(p('2001:db8::1'), v4only)).toBeNull()
  })

  it('skips invalid prefixes', () => {
    const d: BotsData = {
      updated: '2026-12-01',
      lists: [list('Ok', ['nonsense', '1.2.3.4/40', '66.249.66.0/24'])],
    }
    expect(matchCrawler(p('66.249.66.1'), d)?.bot).toBe('Ok')
  })
})

describe('addressValue', () => {
  it('parses addresses', () => {
    expect(addressValue('1.2.3.4')).toEqual({ version: 4, value: 16909060n })
    expect(addressValue('::1')).toEqual({ version: 6, value: 1n })
    expect(addressValue('nope')).toBeNull()
  })
})

describe('real data smoke', () => {
  it('loads and matches its own first range', () => {
    const first = BOTS.lists[0]
    expect(first?.bot).toBe('Googlebot')
    expect(BOTS.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const base = first?.v4[0]?.split('/')[0] ?? ''
    expect(matchCrawler(p(base))?.bot).toBe('Googlebot')
  })
})
