import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The inline script in index.html that sets the theme class before first paint.
const html = readFileSync(path.resolve(import.meta.dirname, '../../index.html'), 'utf8')
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? ''

function run(stored: string | null, prefersDark = false) {
  if (stored !== null) localStorage.setItem('a-tools:theme', stored)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: prefersDark, media: query }) as MediaQueryList)
  new Function(script)()
  return document.documentElement.classList.contains('dark')
}

describe('pre-paint theme script', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.documentElement.classList.remove('dark')
  })

  it('is present', () => expect(script).toContain('a-tools:theme'))
  it('defaults to dark when nothing is stored', () => expect(run(null)).toBe(true))
  it('defaults to dark when the stored value is corrupt', () => expect(run('{not json')).toBe(true))
  it('defaults to dark when the stored value is unknown', () => expect(run('"purple"')).toBe(true))
  it('applies an explicit light theme', () => expect(run('"light"', true)).toBe(false))
  it('applies an explicit dark theme', () => expect(run('"dark"')).toBe(true))
  it('follows the system for an explicit "system"', () => {
    expect(run('"system"', false)).toBe(false)
    document.documentElement.classList.remove('dark')
    expect(run('"system"', true)).toBe(true)
  })
})
