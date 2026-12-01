import type { ToolError } from './result'

export function ErrorNote({ error }: { error: ToolError }) {
  const where =
    error.line !== undefined && error.column !== undefined
      ? `Line ${error.line}, column ${error.column}: `
      : ''
  return (
    <p
      role="alert"
      className="rounded-lg border border-destructive/40 bg-destructive/10 px-2 py-1.5 text-destructive"
    >
      {where}
      {error.message}
    </p>
  )
}
