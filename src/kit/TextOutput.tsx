import { useId } from 'react'
import { Textarea } from '@/components/ui/textarea'
import { CopyButton } from './CopyButton'
import { jsonSegments } from './jsonSegments'
import { fieldText, multiLineField, noGrammarCheck, rowsHeight } from './TextInput'

export function TextOutput({
  label,
  value,
  rows = 10,
  wrap = true,
}: {
  label: string
  value: string
  rows?: number
  /**
   * `false` keeps each line on one row and scrolls sideways inside the box instead, for
   * structured text (formatted JSON, code) whose indentation a soft wrap would break.
   */
  wrap?: boolean
}) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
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
        wrap={wrap ? 'soft' : 'off'}
        style={rowsHeight(rows)}
        spellCheck={false}
        autoComplete="off"
        {...noGrammarCheck}
        className={`${multiLineField} ${wrap ? '' : 'overflow-x-auto whitespace-pre'}`}
      />
    </div>
  )
}

/** Above this many characters JSON is shown without key colours, so huge output stays fast. */
const HIGHLIGHT_LIMIT = 200_000

/**
 * Read-only formatted JSON with object keys in the accent colour. Same frame, sizing and copy
 * button as TextOutput; lines never wrap, so indentation stays intact and long lines scroll.
 */
export function JsonOutput({ label, value, rows = 10 }: { label: string; value: string; rows?: number }) {
  const labelId = useId()
  const body =
    value.length > HIGHLIGHT_LIMIT
      ? value
      : jsonSegments(value).map((s, i) =>
          s.key ? (
            <span key={i} className="text-primary">
              {s.text}
            </span>
          ) : (
            s.text
          ),
        )
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted px-2 py-0.5">
        <span id={labelId} className="text-xs font-semibold text-muted-foreground">
          {label}
        </span>
        <CopyButton value={value} />
      </div>
      <pre
        // A focusable, labelled region rather than a textbox: there is no caret, so screen
        // readers should read it in browse mode instead of switching to focus mode.
        tabIndex={0}
        role="region"
        aria-labelledby={labelId}
        onKeyDown={(e) => {
          // Without a caret, Ctrl/Cmd+A would select the whole page; keep it to the JSON.
          if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'a') {
            e.preventDefault()
            window.getSelection()?.selectAllChildren(e.currentTarget)
          }
        }}
        style={rowsHeight(rows)}
        className={`${multiLineField} overflow-auto whitespace-pre outline-none`}
      >
        {body}
      </pre>
    </div>
  )
}

/**
 * One labelled value on a single row (label · value · copy), for short results such as a hash
 * or a timestamp. Long values wrap instead of scrolling sideways.
 */
export function ValueOutput({ label, value }: { label: string; value: string }) {
  const id = useId()
  return (
    <div className="grid min-w-0 grid-cols-[1fr_auto] items-center gap-x-2 rounded-xl border border-border bg-card py-0.5 pr-0.5 pl-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 sm:grid-cols-[7rem_1fr_auto]">
      <label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
        {label}
      </label>
      <Textarea
        id={id}
        value={value}
        readOnly
        rows={1}
        spellCheck={false}
        autoComplete="off"
        {...noGrammarCheck}
        className={`order-last col-span-2 min-h-0 min-w-0 resize-none rounded-none border-0 bg-transparent px-0 pt-0 pb-1 [overflow-wrap:anywhere] focus-visible:ring-0 sm:order-none sm:col-span-1 sm:py-1 dark:bg-transparent ${fieldText}`}
      />
      <CopyButton value={value} />
    </div>
  )
}
