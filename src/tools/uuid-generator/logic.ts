export type UuidVersion = 'v4' | 'v7'

export function clampCount(n: number): number {
  if (Number.isNaN(n)) return 1
  return Math.min(100, Math.max(1, Math.floor(n)))
}

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'))

function formatBytes(b: Uint8Array): string {
  const h = Array.from(b, (x) => HEX[x]).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// Built from getRandomValues, not crypto.randomUUID, which exists only on secure origins (HTTPS or localhost).
function uuidV4(): string {
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  b[6] = (b[6]! & 0x0f) | 0x40 // version 0100
  b[8] = (b[8]! & 0x3f) | 0x80 // variant 10
  return formatBytes(b)
}

function uuidV7(nowMs: number): string {
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  // 48-bit big-endian Unix milliseconds (division, since bit ops are 32-bit).
  let t = Math.max(0, Math.floor(nowMs)) % 2 ** 48
  for (let i = 5; i >= 0; i--) {
    b[i] = t % 256
    t = Math.floor(t / 256)
  }
  b[6] = (b[6]! & 0x0f) | 0x70 // version 0111
  b[8] = (b[8]! & 0x3f) | 0x80 // variant 10
  return formatBytes(b)
}

export function generateUuids(version: UuidVersion, count: number, nowMs: number = Date.now()): string[] {
  const n = clampCount(count)
  return Array.from({ length: n }, () => (version === 'v7' ? uuidV7(nowMs) : uuidV4()))
}

export function formatUuid(id: string, opts: { upper: boolean; hyphens: boolean }): string {
  const s = opts.hyphens ? id : id.replace(/-/g, '')
  return opts.upper ? s.toUpperCase() : s
}
