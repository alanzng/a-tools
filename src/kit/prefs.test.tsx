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
  it('applies the dark class for theme "dark" and removes it for "light"', () => {
    const h = renderHook(() => useTheme())
    act(() => h.result.current.setTheme('dark'))
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    act(() => h.result.current.setTheme('light'))
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
})
