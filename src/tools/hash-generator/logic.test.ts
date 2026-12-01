import { md5 } from 'js-md5'
import { describe, expect, it, vi } from 'vitest'
import { hashText, shaAvailable } from './logic'

describe('hashText', () => {
  it('matches the standard test vectors for "abc"', async () =>
    expect(await hashText('abc')).toEqual({
      'MD5': '900150983cd24fb0d6963f7d28e17f72',
      'SHA-1': 'a9993e364706816aba3e25717850c26c9cd0d89d',
      'SHA-256': 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      'SHA-512':
        'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    }))

  it('hashes the empty string', async () => {
    const h = await hashText('')
    expect(h['MD5']).toBe('d41d8cd98f00b204e9800998ecf8427e')
    expect(h['SHA-256']).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
  })

  it('hashes non-ASCII text as UTF-8 bytes, identically in MD5 and SHA', async () => {
    const bytes = new TextEncoder().encode('Việt 🚀')
    const expectedSha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
    const h = await hashText('Việt 🚀')
    expect(h['SHA-256']).toBe(expectedSha)
    expect(h['MD5']).toBe(md5(bytes))
  })

  it('still returns MD5 when a SHA digest fails', async () => {
    const spy = vi.spyOn(crypto.subtle, 'digest').mockRejectedValue(new Error('nope'))
    try {
      expect(await hashText('abc')).toEqual({
        'MD5': '900150983cd24fb0d6963f7d28e17f72',
        'SHA-1': '',
        'SHA-256': '',
        'SHA-512': '',
      })
    } finally {
      spy.mockRestore()
    }
  })
})

describe('shaAvailable', () => {
  it('is true when Web Crypto is present', () => expect(shaAvailable()).toBe(true))

  it('is false when crypto.subtle is undefined', () => {
    vi.stubGlobal('crypto', { subtle: undefined })
    try {
      expect(shaAvailable()).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
