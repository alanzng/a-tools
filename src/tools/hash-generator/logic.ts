import { md5 } from 'js-md5'

export const ALGORITHMS = ['MD5', 'SHA-1', 'SHA-256', 'SHA-512'] as const
export type Algorithm = (typeof ALGORITHMS)[number]

function toHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Lowercase hex digests of the UTF-8 bytes of `text`. Never rejects: on failure every digest is ''. */
export async function hashText(text: string): Promise<Record<Algorithm, string>> {
  const bytes = new TextEncoder().encode(text)
  try {
    const digest = async (a: 'SHA-1' | 'SHA-256' | 'SHA-512') =>
      toHex(await crypto.subtle.digest(a, bytes))
    const [sha1, sha256, sha512] = await Promise.all([
      digest('SHA-1'),
      digest('SHA-256'),
      digest('SHA-512'),
    ])
    return { 'MD5': md5(bytes), 'SHA-1': sha1, 'SHA-256': sha256, 'SHA-512': sha512 }
  } catch {
    return { 'MD5': '', 'SHA-1': '', 'SHA-256': '', 'SHA-512': '' }
  }
}
