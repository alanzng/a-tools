import { useEffect, useId, useRef, useState } from 'react'
import { ClipboardPaste, Eraser, Undo2 } from 'lucide-react'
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
  /** One-line field: renders an `<input>`, so Enter never inserts a line break. */
  singleLine?: boolean
  /** Called on Enter in a single-line field. */
  onSubmit?(): void
}

/** 16px below md so iOS does not zoom the page on focus; dense 12px from md up. */
export const fieldText = 'font-mono text-base/6 md:text-xs/5'

/**
 * Multi-line fields grow with their content from `rows` lines up to most of the viewport, then
 * scroll. Long input uses the page's height instead of hiding in a fixed 10-line box, and the
 * field never grows so tall that it becomes a second page-length scroll area. In a flex column
 * the field also stretches, so side-by-side panels stay the same height.
 */
export const multiLineField = `field-sizing-content max-h-[75dvh] min-h-0 flex-1 resize-y rounded-none border-0 bg-transparent px-2 py-1.5 focus-visible:ring-0 dark:bg-transparent ${fieldText}`

/** Minimum height of a growing field: `rows` lines plus its vertical padding. */
export const rowsHeight = (rows: number) => ({ minHeight: `calc(${rows}lh + 0.75rem)` })

/** Keeps grammar-checker extensions (Grammarly) from overlaying or rewriting code and data. */
export const noGrammarCheck = {
  'data-gramm': 'false',
  'data-gramm_editor': 'false',
  'data-enable-grammarly': 'false',
} as const

/** UTF-16 offset of a 1-based line and column (column counted in code points). */
export function offsetOf(text: string, line: number, column: number): number {
  const lines = text.split('\n')
  let offset = 0
  for (let i = 0; i < line - 1 && i < lines.length; i++) offset += (lines[i] ?? '').length + 1
  const head = Array.from(lines[line - 1] ?? '').slice(0, Math.max(0, column - 1)).join('')
  return Math.min(text.length, offset + head.length)
}

export function TextInput({
  label,
  value,
  onChange,
  placeholder,
  autoFocus,
  rows = 10,
  error,
  singleLine,
  onSubmit,
}: TextInputProps) {
  const id = useId()
  const errorId = useId()
  const field = useRef<HTMLTextAreaElement & HTMLInputElement>(null)
  const [pasteFailed, setPasteFailed] = useState(false)
  // What Clear removed, so one click can bring it back. Dropped as soon as the user edits again.
  const [cleared, setCleared] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const edit = (v: string) => {
    setCleared(null)
    onChange(v)
  }

  const paste = async () => {
    try {
      edit(await navigator.clipboard.readText())
    } catch {
      // Permission denied or clipboard unavailable: say so, keyboard paste still works.
      setPasteFailed(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setPasteFailed(false), 2500)
    }
  }

  const clear = () => {
    if (value !== '') setCleared(value)
    onChange('')
    field.current?.focus()
  }

  const undo = () => {
    if (cleared === null) return
    edit(cleared)
    field.current?.focus()
  }

  const goToError =
    error?.line !== undefined && error.column !== undefined
      ? () => {
          const el = field.current
          if (!el) return
          const at = offsetOf(value, error.line ?? 1, error.column ?? 1)
          el.focus()
          el.setSelectionRange(at, Math.min(value.length, at + 1))
        }
      : undefined

  const shared = {
    id,
    value,
    placeholder,
    autoFocus,
    spellCheck: false,
    autoComplete: 'off',
    ...noGrammarCheck,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? errorId : undefined,
  } as const

  const canUndo = cleared !== null && value === ''

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
        <div className="flex items-center justify-between gap-2 border-b border-border bg-muted px-2 py-0.5">
          <label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
            {label}
          </label>
          <div className="flex items-center gap-0.5">
            <Button type="button" variant="ghost" size="xs" onClick={paste}>
              <ClipboardPaste aria-hidden />
              <span aria-live="polite">{pasteFailed ? 'Paste blocked, use ⌘V / Ctrl+V' : 'Paste'}</span>
            </Button>
            {canUndo ? (
              <Button type="button" variant="ghost" size="xs" onClick={undo}>
                <Undo2 aria-hidden />
                Undo clear
              </Button>
            ) : (
              <Button type="button" variant="ghost" size="xs" onClick={clear} disabled={value === ''}>
                <Eraser aria-hidden />
                Clear
              </Button>
            )}
          </div>
        </div>
        {singleLine ? (
          <input
            {...shared}
            ref={field}
            type="text"
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && onSubmit) {
                e.preventDefault()
                onSubmit()
              }
            }}
            className={`h-9 w-full min-w-0 bg-transparent px-2 outline-none placeholder:text-muted-foreground md:h-8 ${fieldText}`}
          />
        ) : (
          <Textarea
            {...shared}
            ref={field}
            onChange={(e) => edit(e.target.value)}
            rows={rows}
            style={rowsHeight(rows)}
            className={multiLineField}
          />
        )}
      </div>
      {error ? <ErrorNote id={errorId} error={error} onLocate={goToError} /> : null}
    </div>
  )
}
