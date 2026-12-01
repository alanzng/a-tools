import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'

type Status = 'idle' | 'copied' | 'failed'

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [status, setStatus] = useState<Status>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const flash = (next: Status) => {
    setStatus(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setStatus('idle'), 1500)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      flash('copied')
    } catch {
      flash('failed')
    }
  }

  const text = status === 'copied' ? 'Copied' : status === 'failed' ? 'Copy failed' : label
  return (
    <Button type="button" variant="ghost" size="xs" disabled={value === ''} onClick={copy}>
      {status === 'copied' ? <Check aria-hidden className="text-success" /> : <Copy aria-hidden />}
      <span aria-live="polite">{text}</span>
    </Button>
  )
}
