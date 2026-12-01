import { useId } from 'react'
import { ClipboardPaste, Eraser } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ErrorNote } from './ErrorNote'
import type { ToolError } from './result'

interface TextInputProps {
  label: string
  value: string
  onChange(v: string): void
  placeholder?: string
  autoFocus?: boolean
  rows?: number
  error?: ToolError | null
}

export function TextInput({
  label,
  value,
  onChange,
  placeholder,
  autoFocus,
  rows = 10,
  error,
}: TextInputProps) {
  const id = useId()

  const paste = async () => {
    try {
      onChange(await navigator.clipboard.readText())
    } catch {
      // Permission denied or clipboard unavailable: nothing to paste.
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="overflow-hidden rounded-xl border border-border bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
        <div className="flex items-center justify-between gap-2 border-b border-border bg-muted px-2 py-0.5">
          <label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
            {label}
          </label>
          <div className="flex items-center gap-0.5">
            <Button type="button" variant="ghost" size="xs" onClick={paste}>
              <ClipboardPaste aria-hidden />
              Paste
            </Button>
            <Button type="button" variant="ghost" size="xs" onClick={() => onChange('')}>
              <Eraser aria-hidden />
              Clear
            </Button>
          </div>
        </div>
        <Textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          rows={rows}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          className="field-sizing-fixed resize-y rounded-none border-0 bg-transparent px-2 py-1.5 font-mono text-xs/5 focus-visible:ring-0 md:text-xs/5 dark:bg-transparent"
        />
      </div>
      {error ? <ErrorNote error={error} /> : null}
    </div>
  )
}
