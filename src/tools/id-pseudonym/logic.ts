import { err, ok, type Result } from '@/kit'

export type Mode = 'encrypt' | 'decrypt'

type Bytes = Uint8Array<ArrayBuffer>

const IV = new Uint8Array(16)
const HEX_32 = /^[0-9a-f]{32}$/i
const HYPHENATED = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True when Web Crypto is usable (it needs a secure context). */
export function cryptoAvailable(): boolean {
  return typeof globalThis.crypto?.subtle?.encrypt === 'function'
}

function fromHex(hex: string): Bytes {
  return Uint8Array.from({ length: hex.length / 2 }, (_, i) => Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16))
}

function toHex(bytes: Bytes): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** The 16 bytes of a UUID written plain, as 32 hex characters, `{braced}` or as `urn:uuid:…`. */
function parseUuid(text: string): Bytes | null {
  const bare = text.replace(/^urn:uuid:/i, '').replace(/^\{(.*)\}$/, '$1')
  if (HYPHENATED.test(bare)) return fromHex(bare.replaceAll('-', ''))
  return HEX_32.test(bare) ? fromHex(bare) : null
}

function formatUuid(bytes: Bytes): string {
  return toHex(bytes).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

async function importKey(secret: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  return crypto.subtle.importKey('raw', hash, 'AES-CBC', false, ['encrypt', 'decrypt'])
}

/** One raw AES block: with a zero IV, the first CBC block equals plain AES. */
async function encryptBlock(key: CryptoKey, block: Bytes): Promise<Bytes> {
  const out = await crypto.subtle.encrypt({ name: 'AES-CBC', iv: IV }, key, block)
  return new Uint8Array(out).slice(0, 16)
}

/** Appends a block that decrypts to sixteen 0x10 bytes (a full PKCS#7 pad), leaving exactly D(block). */
async function decryptBlock(key: CryptoKey, block: Bytes): Promise<Bytes> {
  const both = new Uint8Array(32)
  both.set(block)
  both.set(await encryptBlock(key, block.map((b) => b ^ 0x10)), 16)
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: IV }, key, both))
}

/**
 * Converts one ID per line. Returns exactly one result per input line, blank lines as `ok('')`,
 * and never rejects. A wrong secret cannot be detected: it decrypts to a different UUID.
 */
export async function convertLines(input: string, secret: string, mode: Mode): Promise<Array<Result<string>>> {
  const key = await importKey(secret).catch(() => null)

  const convert = async (raw: string, index: number): Promise<Result<string>> => {
    const text = raw.trim()
    if (text === '') return ok('')
    const at = { line: index + 1, column: raw.length - raw.trimStart().length + 1 }
    if (!key) return err('Conversion failed', at)
    try {
      if (mode === 'encrypt') {
        const block = parseUuid(text)
        return block ? ok(toHex(await encryptBlock(key, block))) : err('Not a valid UUID', at)
      }
      return HEX_32.test(text)
        ? ok(formatUuid(await decryptBlock(key, fromHex(text))))
        : err('Not an encrypted ID (expected 32 hex characters)', at)
    } catch {
      return err('Conversion failed', at)
    }
  }

  return Promise.all(input.split(/\r?\n/).map(convert))
}
