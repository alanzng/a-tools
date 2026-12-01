import { md5 } from 'js-md5'

export const ALGORITHMS = ['MD5', 'SHA-1', 'SHA-256', 'SHA-512'] as const
export type Algorithm = (typeof ALGORITHMS)[number]

function toHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** True when Web Crypto can compute the SHA digests (it needs a secure context). */
export function shaAvailable(): boolean {
  return typeof globalThis.crypto?.subtle?.digest === 'function'
}

/**
 * Lowercase hex digests of the UTF-8 bytes of `text`. Never rejects. MD5 does not use Web Crypto,
 * so if Web Crypto is missing or fails, only the SHA fields are ''.
 */
export async function hashText(text: string): Promise<Record<Algorithm, string>> {
  const bytes = new TextEncoder().encode(text)
  const result: Record<Algorithm, string> = {
    'MD5': md5(bytes),
    'SHA-1': '',
    'SHA-256': '',
    'SHA-512': '',
  }
  try {
    const digest = async (a: 'SHA-1' | 'SHA-256' | 'SHA-512') =>
      toHex(await crypto.subtle.digest(a, bytes))
    const [sha1, sha256, sha512] = await Promise.all([
      digest('SHA-1'),
      digest('SHA-256'),
      digest('SHA-512'),
    ])
    result['SHA-1'] = sha1
    result['SHA-256'] = sha256
    result['SHA-512'] = sha512
  } catch {
    // leave the SHA fields empty
  }
  return result
}
