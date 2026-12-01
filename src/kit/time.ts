import { useEffect, useState } from 'react'

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 86400],
  ['month', 30 * 86400],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
]

/** "in 3 hours", "2 days ago", "now". Picks the largest whole unit. */
export function relativeTime(date: Date, now: Date): string {
  const diff = (date.getTime() - now.getTime()) / 1000
  const abs = Math.abs(diff)
  const [unit, size] = UNITS.find(([, s]) => abs >= s) ?? ['second', 1]
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(Math.round(diff / size), unit)
}

/** The current time, refreshed every `intervalMs` while mounted. */
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
