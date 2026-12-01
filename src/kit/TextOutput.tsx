import { useId } from 'react'
import { Textarea } from '@/components/ui/textarea'
import { CopyButton } from './CopyButton'

export function TextOutput({
  label,
  value,
  rows = 10,
}: {
  label: string
  value: string
  rows?: number
}) {
  const id = useId()
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted px-2 py-0.5">
        <label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
          {label}
        </label>
        <CopyButton value={value} />
      </div>
      <Textarea
        id={id}
        value={value}
        readOnly
        rows={rows}
        spellCheck={false}
        autoComplete="off"
        className="field-sizing-fixed resize-y rounded-none border-0 bg-transparent px-2 py-1.5 font-mono text-xs/5 focus-visible:ring-0 md:text-xs/5 dark:bg-transparent"
      />
    </div>
  )
}
