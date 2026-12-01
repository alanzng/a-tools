export interface ToolError {
  message: string
  line?: number
  column?: number
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: ToolError }

export function ok<T>(value: T): Result<T> {
  return { ok: true, value }
}

export function err(message: string, at?: { line: number; column: number }): Result<never> {
  return { ok: false, error: at ? { message, line: at.line, column: at.column } : { message } }
}
