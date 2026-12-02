import { useId } from 'react'
import type { DiffResult, Row, Side } from './logic'

const TINT = {
  left: { row: 'bg-destructive/8', word: 'bg-destructive/25', marker: 'text-destructive', glyph: '−', word_: 'removed' },
  right: { row: 'bg-success/8', word: 'bg-success/25', marker: 'text-success', glyph: '+', word_: 'added' },
} as const

function Cell({ side, at, row }: { side: Side | null; at: 'left' | 'right'; row: Row }) {
  const border = at === 'right' ? 'border-l border-border' : ''
  if (!side) return <div className={`min-w-0 ${border}`} />
  const marked = row.kind !== 'same'
  const t = TINT[at]
  return (
    <div className={`flex min-w-0 gap-1.5 px-2 ${border} ${marked ? t.row : ''}`}>
      <span className="w-[4ch] shrink-0 text-right text-muted-foreground tabular-nums select-none">
        {side.line}
      </span>
      <span className={`w-[1ch] shrink-0 select-none ${marked ? t.marker : ''}`}>
        {marked ? (
          <>
            <span aria-hidden>{t.glyph}</span>
            <span className="sr-only">{t.word_}</span>
          </>
        ) : null}
      </span>
      <span className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
        {side.segments
          ? side.segments.map((s, i) =>
              s.changed ? (
                <mark key={i} className={`rounded-sm text-foreground ${t.word}`}>
                  {s.text}
                </mark>
              ) : (
                <span key={i}>{s.text}</span>
              ),
            )
          : side.text}
      </span>
    </div>
  )
}

export function DiffView({ result }: { result: DiffResult }) {
  const labelId = useId()
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border bg-muted px-2 py-0.5">
        <span id={labelId} className="text-xs font-semibold text-muted-foreground">
          Diff
        </span>
      </div>
      <section
        role="region"
        aria-labelledby={labelId}
        tabIndex={0}
        className="max-h-[75dvh] overflow-auto py-1.5 font-mono text-xs/5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div className="grid grid-cols-2">
          {result.rows.map((row, i) => (
            <div key={i} className="contents">
              <Cell side={row.left} at="left" row={row} />
              <Cell side={row.right} at="right" row={row} />
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
