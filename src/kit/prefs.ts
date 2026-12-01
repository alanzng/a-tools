import { useCallback, useEffect, useSyncExternalStore } from 'react'

const PREFIX = 'a-tools:'

interface Store {
  raw: string | null | undefined
  value: unknown
  hasValue: boolean
  /** Used only while storage access throws. Dropped when the last subscriber leaves. */
  memory: { value: unknown } | null
  listeners: Set<() => void>
}

const stores = new Map<string, Store>()

function getStore(key: string): Store {
  let s = stores.get(key)
  if (!s) {
    s = { raw: null, value: undefined, hasValue: false, memory: null, listeners: new Set() }
    stores.set(key, s)
  }
  return s
}

function readRaw(key: string): string | null | undefined {
  try {
    return localStorage.getItem(PREFIX + key)
  } catch {
    return undefined
  }
}

/** Snapshot: localStorage is the source of truth; re-parse only when the raw string changed. */
function snapshot<T>(key: string, initial: T, isValid?: (v: unknown) => v is T): T {
  const s = getStore(key)
  if (s.memory) return s.memory.value as T
  const raw = readRaw(key)
  if (raw === undefined) {
    // Storage unavailable: cache `initial` so the snapshot stays referentially stable.
    if (!s.hasValue) {
      s.raw = undefined
      s.value = initial
      s.hasValue = true
    }
    return s.value as T
  }
  if (s.hasValue && s.raw === raw) return s.value as T
  let value: T = initial
  if (raw !== null) {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!isValid || isValid(parsed)) value = parsed as T
    } catch {
      value = initial
    }
  }
  s.raw = raw
  s.value = value
  s.hasValue = true
  return value
}

function subscribe(key: string, listener: () => void): () => void {
  const s = getStore(key)
  s.listeners.add(listener)
  return () => {
    s.listeners.delete(listener)
    if (s.listeners.size === 0) {
      // Nobody is watching: drop everything cached so a later mount starts from storage.
      s.memory = null
      s.hasValue = false
      s.value = undefined
      s.raw = null
    }
  }
}

function write(key: string, value: unknown): void {
  const s = getStore(key)
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
    s.memory = null
  } catch {
    s.memory = { value }
  }
  s.listeners.forEach((l) => l())
}

export function usePref<T>(
  key: string,
  initial: T,
  isValid?: (v: unknown) => v is T,
): [T, (next: T | ((prev: T) => T)) => void] {
  const value = useSyncExternalStore(
    useCallback((l: () => void) => subscribe(key, l), [key]),
    () => snapshot(key, initial, isValid),
  )
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = snapshot(key, initial, isValid)
      write(key, typeof next === 'function' ? (next as (p: T) => T)(prev) : next)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  )
  return [value, set]
}

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string')

const EMPTY: string[] = []

export function useFavourites() {
  const [favourites, setFavourites] = usePref<string[]>('favourites', EMPTY, isStringArray)
  const isFavourite = useCallback((slug: string) => favourites.includes(slug), [favourites])
  const toggle = useCallback(
    (slug: string) =>
      setFavourites((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug])),
    [setFavourites],
  )
  return { favourites, isFavourite, toggle }
}

const MAX_RECENTS = 8

export function useRecents() {
  const [recents, setRecents] = usePref<string[]>('recents', EMPTY, isStringArray)
  const push = useCallback(
    (slug: string) =>
      setRecents((prev) => [slug, ...prev.filter((s) => s !== slug)].slice(0, MAX_RECENTS)),
    [setRecents],
  )
  return { recents, push }
}

export function useToolOption<T>(slug: string, name: string, initial: T): [T, (next: T) => void] {
  const [value, set] = usePref<T>(`tool:${slug}:${name}`, initial)
  return [value, set]
}

export type Theme = 'light' | 'dark' | 'system'

const isTheme = (v: unknown): v is Theme => v === 'light' || v === 'dark' || v === 'system'

/** Dark unless the person has chosen otherwise. Mirrored by the pre-paint script in index.html. */
export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void } {
  const [theme, setTheme] = usePref<Theme>('theme', 'dark', isTheme)
  useEffect(() => {
    const root = document.documentElement
    if (theme !== 'system') {
      root.classList.toggle('dark', theme === 'dark')
      return
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => root.classList.toggle('dark', mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
  return { theme, setTheme }
}
