import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePref, useFavourites, useRecents, useTheme } from './prefs'

afterEach(() => {
  vi.restoreAllMocks()
  document.documentElement.classList.remove('dark')
})

describe('prefs', () => {
  it('persists a value and shares it between hook instances', () => {
    const a = renderHook(() => usePref('k', 1))
    const b = renderHook(() => usePref('k', 1))
    act(() => a.result.current[1](5))
    expect(b.result.current[0]).toBe(5)
    expect(localStorage.getItem('a-tools:k')).toBe('5')
  })
  it('falls back to the initial value when the stored JSON is corrupt', () => {
    localStorage.setItem('a-tools:k', '{not json')
    expect(renderHook(() => usePref('k', 1)).result.current[0]).toBe(1)
  })
  it('falls back when the stored value has the wrong shape', () => {
    localStorage.setItem('a-tools:favourites', '{"a":1}')
    expect(renderHook(() => useFavourites()).result.current.favourites).toEqual([])
  })
  it('keeps working in memory when storage throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    const h = renderHook(() => usePref('k', 1))
    expect(() => act(() => h.result.current[1](2))).not.toThrow()
    expect(h.result.current[0]).toBe(2)
  })
  it('toggles favourites', () => {
    const h = renderHook(() => useFavourites())
    act(() => h.result.current.toggle('base64'))
    expect(h.result.current.isFavourite('base64')).toBe(true)
    act(() => h.result.current.toggle('base64'))
    expect(h.result.current.favourites).toEqual([])
  })
  it('keeps the last 8 distinct recents, most recent first', () => {
    const h = renderHook(() => useRecents())
    act(() => {
      for (const s of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'b']) h.result.current.push(s)
    })
    expect(h.result.current.recents).toEqual(['b', 'i', 'h', 'g', 'f', 'e', 'd', 'c'])
  })
  it('defaults to the dark theme when none is stored', () => {
    const h = renderHook(() => useTheme())
    expect(h.result.current.theme).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
  it('defaults to the dark theme when the stored value is unknown', () => {
    localStorage.setItem('a-tools:theme', '"purple"')
    expect(renderHook(() => useTheme()).result.current.theme).toBe('dark')
  })
  it('applies the dark class for theme "dark" and removes it for "light"', () => {
    const h = renderHook(() => useTheme())
    act(() => h.result.current.setTheme('dark'))
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    act(() => h.result.current.setTheme('light'))
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('does not loop with an object initial when storage reads throw', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const h = renderHook(() => usePref('k', { a: 1 }))
    expect(h.result.current[0]).toEqual({ a: 1 })
  })
  it('picks up external localStorage changes and clear() on the next snapshot', () => {
    const h = renderHook(() => usePref('k', 1))
    expect(h.result.current[0]).toBe(1)
    localStorage.setItem('a-tools:k', '7')
    h.rerender()
    expect(h.result.current[0]).toBe(7)
    localStorage.clear()
    h.rerender()
    expect(h.result.current[0]).toBe(1)
  })
  it('drops the in-memory value on unmount after a failed write', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    const a = renderHook(() => usePref('k', 1))
    act(() => a.result.current[1](2))
    expect(a.result.current[0]).toBe(2)
    a.unmount()
    spy.mockRestore()
    expect(renderHook(() => usePref('k', 1)).result.current[0]).toBe(1)
  })
  it('restores storage as the source after a successful write following a failure', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    const h = renderHook(() => usePref('k', 1))
    act(() => h.result.current[1](2))
    spy.mockRestore()
    act(() => h.result.current[1](3))
    expect(localStorage.getItem('a-tools:k')).toBe('3')
    expect(h.result.current[0]).toBe(3)
  })
  it('follows matchMedia changes when theme is "system"', () => {
    const original = window.matchMedia
    let matches = false
    const listeners = new Set<() => void>()
    window.matchMedia = ((query: string) => ({
      get matches() {
        return matches
      },
      media: query,
      addEventListener: (_: string, l: () => void) => listeners.add(l),
      removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    })) as unknown as typeof window.matchMedia
    try {
      localStorage.setItem('a-tools:theme', '"system"')
      renderHook(() => useTheme())
      expect(document.documentElement.classList.contains('dark')).toBe(false)
      matches = true
      act(() => listeners.forEach((l) => l()))
      expect(document.documentElement.classList.contains('dark')).toBe(true)
      matches = false
      act(() => listeners.forEach((l) => l()))
      expect(document.documentElement.classList.contains('dark')).toBe(false)
    } finally {
      window.matchMedia = original
    }
  })
})
