import { Button, useToolOption } from '@/kit'
import { describeCron } from './describe'
import tool from './index'
import { parseCron } from './parse'

export const EXAMPLES = ['*/15 * * * *', '0 9 * * 1-5', '0 0 1 * *', '30 2 * * 0'] as const

const FIELDS = [
  ['minute', '0-59'],
  ['hour', '0-23'],
  ['day of month', '1-31'],
  ['month', '1-12 or JAN-DEC'],
  ['day of week', '0-7 or SUN-SAT (0 and 7 = Sunday)'],
] as const

const OPERATORS = [
  ['*', 'any value', null],
  [',', 'list, e.g. 1,15', null],
  ['-', 'range, e.g. 1-5', null],
  ['/', 'step, e.g.', '*/15'],
] as const

function caption(expression: string): string {
  const parsed = parseCron(expression)
  return parsed.ok ? describeCron(parsed.value) : ''
}

export function SyntaxHint({ onPick }: { onPick(expression: string): void }) {
  const [open, setOpen] = useToolOption(tool.slug, 'syntaxOpen', false)
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="text-sm">
      <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Syntax</summary>
      <div className="mt-2 flex flex-col gap-3 border border-border bg-card p-2">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {FIELDS.map(([name, range], i) => (
            <div key={name} className="contents">
              <dt className="font-semibold">
                {i + 1}. {name}
              </dt>
              <dd className="text-muted-foreground">{range}</dd>
            </div>
          ))}
        </dl>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {OPERATORS.map(([op, meaning, code]) => (
            <div key={op} className="contents">
              <dt className="font-semibold">{op}</dt>
              <dd className="text-muted-foreground">
                {meaning} {code ? <code>{code}</code> : null}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-muted-foreground">Shortcuts: @yearly @monthly @weekly @daily @hourly</p>
        <ul className="flex flex-col gap-1">
          {EXAMPLES.map((expression) => (
            <li key={expression}>
              <Button variant="ghost" aria-label={'Use ' + expression} onClick={() => onPick(expression)} className="h-auto w-full justify-start gap-4 py-1">
                <span className="font-mono">{expression}</span>
                <span className="text-muted-foreground">{caption(expression)}</span>
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  )
}
