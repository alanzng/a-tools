import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CATEGORY_ORDER } from '@/kit'

const css = readFileSync(path.resolve(import.meta.dirname, '../index.css'), 'utf8')

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {`)
  const body = css.slice(start, css.indexOf('}', start))
  const out: Record<string, string> = {}
  for (const m of body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1] as string] = m[2] as string
  return out
}

const tokens: Record<string, Record<string, string>> = {
  light: block(':root'),
  dark: block('.dark'),
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

const PAIRS = [
  ['--foreground', '--background'], ['--foreground', '--card'], ['--sidebar-foreground', '--sidebar'],
  ['--muted-foreground', '--background'], ['--muted-foreground', '--card'], ['--muted-foreground', '--sidebar'],
  ['--primary-foreground', '--primary'], ['--primary', '--card'], ['--success', '--card'], ['--destructive', '--card'],
]

describe.each(['light', 'dark'])('%s theme', (mode) => {
  const theme = tokens[mode] ?? {}
  it.each(PAIRS)('%s on %s meets 4.5:1', (fg, bg) => {
    expect(contrast(theme[fg] ?? '', theme[bg] ?? '')).toBeGreaterThanOrEqual(4.5)
  })
  it('defines a colour for every category', () => {
    for (const c of CATEGORY_ORDER) expect(theme[`--cat-${c}`]).toMatch(/^#[0-9a-f]{6}$/i)
  })
})
