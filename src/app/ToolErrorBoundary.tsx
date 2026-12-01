import { Component, type ReactNode } from 'react'
import { RotateCcw, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Props {
  children: ReactNode
  /** Called before the boundary resets, e.g. to drop a failed lazy import so it is retried. */
  onReset?: () => void
}

interface State {
  error: unknown
  hasError: boolean
}

/** Keeps a crashing tool inside its own panel so the rest of the shell keeps working. */
export class ToolErrorBoundary extends Component<Props, State> {
  state: State = { error: undefined, hasError: false }

  static getDerivedStateFromError(error: unknown): State {
    return { error, hasError: true }
  }

  reset = () => {
    this.props.onReset?.()
    this.setState({ error: undefined, hasError: false })
  }

  render() {
    if (!this.state.hasError) return this.props.children
    const { error } = this.state
    const message = error instanceof Error ? error.message : String(error)
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl border border-destructive/30 bg-card p-6">
        <h1 className="flex items-center gap-2 font-heading text-xl font-semibold">
          <TriangleAlert aria-hidden className="size-5 text-destructive" />
          This tool crashed
        </h1>
        <p className="font-mono text-sm break-all text-destructive">{message}</p>
        <p className="text-sm text-muted-foreground">The rest of a-tools still works. Reloading the tool starts it fresh.</p>
        <Button type="button" onClick={this.reset}>
          <RotateCcw aria-hidden />
          Reload tool
        </Button>
      </div>
    )
  }
}
