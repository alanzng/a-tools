import { CircleAlert } from 'lucide-react'
import type { ToolError } from './result'

export function ErrorNote({
  error,
  id,
  onLocate,
}: {
  error: ToolError
  id?: string
  /** When given, offers a button that moves the cursor to the error's position. */
  onLocate?: () => void
}) {
  const where =
    error.line !== undefined && error.column !== undefined
      ? `Line ${error.line}, column ${error.column}: `
      : ''
  return (
    <div
      id={id}
      role="alert"
      className="flex items-start gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 px-2 py-1.5 text-destructive"
    >
      <CircleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {where}
        {error.message}
      </p>
      {onLocate ? (
        <button
          type="button"
          onClick={onLocate}
          className="shrink-0 rounded-sm px-1 text-xs font-semibold underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:py-1.5"
        >
          Go to error
        </button>
      ) : null}
    </div>
  )
}
