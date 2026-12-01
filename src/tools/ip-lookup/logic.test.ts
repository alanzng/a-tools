import { describe, expect, it } from 'vitest'
import { err } from '@/kit'
import { isLookupable, parseIp, toLookupRows, type IpKind } from './logic'
import { GOOGLE } from './fixtures'

const parsed = (input: string) => {
  const r = parseIp(input)
  if (!r.ok) throw new Error(`expected ok for ${input}: ${r.error}`)
  return r.value
}
const MSG = 'not a valid IPv4 or IPv6 address'

describe('parseIp', () => {
  it.each<[string, string, IpKind]>([
    ['8.8.8.8', '8.8.8.8', 'public'],
    ['10.1.2.3', '10.1.2.3', 'private'],
    ['172.16.0.1', '172.16.0.1', 'private'],
    ['172.31.255.255', '172.31.255.255', 'private'],
    ['192.168.1.1', '192.168.1.1', 'private'],
    ['172.32.0.1', '172.32.0.1', 'public'],
    ['127.0.0.1', '127.0.0.1', 'loopback'],
    ['169.254.1.1', '169.254.1.1', 'link-local'],
    ['100.64.0.1', '100.64.0.1', 'cgnat'],
    ['100.127.255.255', '100.127.255.255', 'cgnat'],
    ['100.128.0.1', '100.128.0.1', 'public'],
    ['224.0.0.1', '224.0.0.1', 'multicast'],
    ['192.0.2.1', '192.0.2.1', 'documentation'],
    ['198.51.100.1', '198.51.100.1', 'documentation'],
    ['203.0.113.1', '203.0.113.1', 'documentation'],
    ['0.0.0.0', '0.0.0.0', 'unspecified'],
    ['172.15.255.255', '172.15.255.255', 'public'],
    ['100.63.255.255', '100.63.255.255', 'public'],
    ['198.19.255.255', '198.19.255.255', 'reserved'],
    ['198.20.0.0', '198.20.0.0', 'public'],
    ['223.255.255.255', '223.255.255.255', 'public'],
    ['0.1.2.3', '0.1.2.3', 'reserved'],
    ['240.0.0.1', '240.0.0.1', 'reserved'],
    ['255.255.255.255', '255.255.255.255', 'reserved'],
    ['198.18.0.1', '198.18.0.1', 'reserved'],
    ['192.0.0.1', '192.0.0.1', 'reserved'],
  ])('classifies IPv4 %s', (input, canonical, kind) => {
    expect(parsed(input)).toEqual({
      version: 4,
      canonical,
      kind,
      lookupAddress: canonical,
    })
  })

  it.each<[string, string, IpKind]>([
    ['2001:4860:4860::8888', '2001:4860:4860::8888', 'public'],
    ['::1', '::1', 'loopback'],
    ['::', '::', 'unspecified'],
    ['fd12:3456::1', 'fd12:3456::1', 'private'],
    ['fe80::1', 'fe80::1', 'link-local'],
    ['ff02::1', 'ff02::1', 'multicast'],
    ['2001:db8::1', '2001:db8::1', 'documentation'],
    ['4000::1', '4000::1', 'reserved'],
    ['3fff::1', '3fff::1', 'documentation'],
    ['2001:2::1', '2001:2::1', 'reserved'],
    ['2001:4860::1', '2001:4860::1', 'public'],
  ])('classifies IPv6 %s', (input, canonical, kind) => {
    expect(parsed(input)).toEqual({
      version: 6,
      canonical,
      kind,
      lookupAddress: canonical,
    })
  })

  it.each([
    ['2001:0DB8:0000:0000:0000:0000:0000:0001', '2001:db8::1'],
    ['2001:db8:0:0:1:0:0:1', '2001:db8::1:0:0:1'],
    ['2001:db8:0:1:1:1:1:1', '2001:db8:0:1:1:1:1:1'],
    ['0:0:0:0:0:0:0:0', '::'],
  ])('canonicalises IPv6 per RFC 5952: %s', (input, canonical) => {
    expect(parsed(input).canonical).toBe(canonical)
  })

  it('classifies IPv4-mapped IPv6 by the inner address', () => {
    expect(parsed('::ffff:8.8.8.8')).toEqual({
      version: 6,
      canonical: '::ffff:8.8.8.8',
      kind: 'public',
      lookupAddress: '8.8.8.8',
    })
    expect(parsed('::FFFF:10.0.0.1').kind).toBe('private')
  })

  it('trims surrounding whitespace', () => {
    expect(parsed('  8.8.8.8\n').canonical).toBe('8.8.8.8')
  })

  it.each([
    '256.1.1.1',
    '1.2.3',
    '1.2.3.4.5',
    '010.0.0.1',
    '1..2.3',
    '2001:db8:::1',
    '1::2::3',
    '12345::1',
    '1:2:3:4:5:6:7:8:9',
    'abc',
    '١٢٣.1.1.1',
  ])('rejects malformed input %s', (input) => {
    expect(parseIp(input)).toEqual(err(MSG))
  })

  it.each(['1.2.3.4:443', '1.2.3.4/24', 'fe80::1%eth0', '[::1]'])(
    'rejects ports, prefixes and zone ids: %s',
    (input) => {
      expect(parseIp(input)).toEqual(err(MSG))
    },
  )

  it('rejects empty input', () => {
    expect(parseIp('')).toEqual(err(MSG))
    expect(parseIp('   ')).toEqual(err(MSG))
  })
})

describe('parseIp mapped hex form', () => {
  it('canonicalises hex-form mapped addresses to dotted form', () => {
    const v = parsed('::ffff:808:808')
    expect(v.canonical).toBe('::ffff:8.8.8.8')
    expect(v.kind).toBe('public')
    expect(v.lookupAddress).toBe('8.8.8.8')
  })
})

describe('isLookupable', () => {
  it('is true only for public', () => {
    const kinds: IpKind[] = ['public', 'private', 'loopback', 'link-local',
      'cgnat', 'multicast', 'documentation', 'unspecified', 'reserved']
    for (const k of kinds) expect(isLookupable(k)).toBe(k === 'public')
  })
})

describe('toLookupRows', () => {
  const BAD = 'Unexpected response from ipwho.is'
  const rowsOf = (data: unknown) => {
    const r = toLookupRows(data)
    if (!r.ok) throw new Error('expected ok')
    return r.value
  }

  it('maps a full response', () => {
    const v = rowsOf(GOOGLE)
    expect(v.ip).toBe('8.8.8.8')
    expect(v.rows).toEqual([
      { label: 'Location', value: 'San Jose, California, United States 🇺🇸' },
      { label: 'Continent', value: 'North America' },
      { label: 'Postal', value: '95025' },
      { label: 'Coordinates', value: '37.3394, -121.8950' },
      { label: 'Timezone', value: 'America/Los_Angeles (UTC-08:00)' },
      { label: 'ISP', value: 'Google LLC' },
      { label: 'Org', value: 'Google LLC' },
      { label: 'ASN', value: 'AS15169' },
      { label: 'Domain', value: 'google.com' },
    ])
  })

  it('never exposes the flag image URL', () => {
    for (const row of rowsOf(GOOGLE).rows) expect(row.value).not.toContain('http')
  })

  it('omits missing or empty fields', () => {
    const noCity: Record<string, unknown> = { ...GOOGLE, postal: '', connection: {} }
    delete noCity.city
    const v = rowsOf(noCity)
    const labels = v.rows.map((r) => r.label)
    for (const l of ['Postal', 'ISP', 'Org', 'ASN', 'Domain']) {
      expect(labels).not.toContain(l)
    }
    expect(v.rows[0]).toEqual({
      label: 'Location',
      value: 'California, United States 🇺🇸',
    })
  })

  it('uses just the timezone id when utc is missing', () => {
    const v = rowsOf({ ...GOOGLE, timezone: { id: 'America/Los_Angeles' } })
    expect(v.rows.find((r) => r.label === 'Timezone')?.value).toBe('America/Los_Angeles')
  })

  it('keeps non-ASCII names', () => {
    const v = rowsOf({ ...GOOGLE, city: 'Hồ Chí Minh' })
    expect(v.rows[0]?.value).toContain('Hồ Chí Minh')
  })

  it('reports a service failure', () => {
    expect(toLookupRows({ success: false, message: 'Invalid IP address' })).toEqual(
      err('Invalid IP address'),
    )
    expect(toLookupRows({ success: false })).toEqual(err(BAD))
  })

  it('rejects unexpected shapes', () => {
    for (const bad of [null, [], 'x', { success: true }]) {
      expect(toLookupRows(bad)).toEqual(err(BAD))
    }
  })
})
