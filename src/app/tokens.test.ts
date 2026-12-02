import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.resolve(import.meta.dirname, '../..')
const read = (file: string) => readFileSync(path.join(root, file), 'utf8')
const css = read('src/index.css')

function body(selector: string): string {
  const start = css.indexOf(`\n${selector} {`)
  return css.slice(start, css.indexOf('}', start))
}

function block(selector: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of body(selector).matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1] as string] = m[2] as string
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
  ['--sidebar-accent-foreground', '--sidebar-accent'],
  ['--foreground', '--muted'], ['--muted-foreground', '--muted'],
  ['--success', '--background'], ['--destructive', '--background'],
]

describe.each(['light', 'dark'])('%s theme', (mode) => {
  const theme = tokens[mode] ?? {}
  it.each(PAIRS)('%s on %s meets 4.5:1', (fg, bg) => {
    expect(contrast(theme[fg] ?? '', theme[bg] ?? '')).toBeGreaterThanOrEqual(4.5)
  })
})

/** `fg` drawn at `alpha` over `bg`, as Tailwind's `bg-x/NN` renders it. */
function mix(fg: string, bg: string, alpha: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16)
  return `#${[1, 3, 5]
    .map((i) => Math.round(ch(fg, i) * alpha + ch(bg, i) * (1 - alpha)).toString(16).padStart(2, '0'))
    .join('')}`
}

// Text diff tints: text on a tinted row or word sits on the token mixed over the card.
const TINTS: Array<[string, string, number]> = [
  ['--foreground', '--destructive', 0.25], ['--foreground', '--success', 0.25],
  ['--destructive', '--destructive', 0.08], ['--success', '--success', 0.08],
  ['--foreground', '--destructive', 0.08], ['--foreground', '--success', 0.08],
  ['--muted-foreground', '--destructive', 0.08], ['--muted-foreground', '--success', 0.08],
]

describe.each(['light', 'dark'])('%s theme tints', (mode) => {
  const theme = tokens[mode] ?? {}
  it.each(TINTS)('%s on %s at %s over card meets 4.5:1', (fg, tint, alpha) => {
    const bg = mix(theme[tint] ?? '', theme['--card'] ?? '', alpha)
    expect(contrast(theme[fg] ?? '', bg)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('dense terminal style', () => {
  it('has no per-category colours', () => {
    expect(css).not.toMatch(/--(color-)?cat-/)
  })

  it('uses the system monospace stack for body text and headings', () => {
    const theme = body('@theme inline')
    const font = (name: string) => theme.match(new RegExp(`--font-${name}:\\s*([^;]+);`))?.[1]
    expect(font('mono')).toBe(`ui-monospace, 'SF Mono', Menlo, Consolas, monospace`)
    expect(font('sans')).toBe(font('mono'))
    expect(font('heading')).toBe(font('mono'))
  })

  it('gives the PWA and browser chrome the dark background', () => {
    const background = tokens.dark?.['--background']
    expect(read('index.html')).toContain(`<meta name="theme-color" content="${background}" />`)
    const config = read('vite.config.ts')
    expect(config).toContain(`theme_color: '${background}'`)
    expect(config).toContain(`background_color: '${background}'`)
  })
})
