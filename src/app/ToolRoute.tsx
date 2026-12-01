import { Suspense, lazy, useEffect, useReducer, type ComponentType, type LazyExoticComponent } from 'react'
import { useParams } from 'react-router'
import { useRecents, type ToolDescriptor } from '@/kit'
import type { Registry } from '@/registry/registry'
import { NotFoundPage } from './NotFoundPage'
import { ToolErrorBoundary } from './ToolErrorBoundary'

/** One lazy component per slug, so revisiting a tool reuses its loaded chunk. */
const lazyTools = new Map<string, LazyExoticComponent<ComponentType>>()

function lazyTool(tool: ToolDescriptor): LazyExoticComponent<ComponentType> {
  let component = lazyTools.get(tool.slug)
  if (!component) {
    component = lazy(tool.component)
    lazyTools.set(tool.slug, component)
  }
  return component
}

function ToolSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading tool" className="flex animate-pulse flex-col gap-5">
      <div className="h-7 w-48 rounded-lg bg-muted" />
      <div className="h-4 w-80 max-w-full rounded-lg bg-muted" />
      <div className="h-64 rounded-2xl bg-muted" />
    </div>
  )
}

export function ToolRoute({ registry }: { registry: Registry }) {
  const { slug = '' } = useParams()
  const tool = registry.get(slug)
  const { push } = useRecents()
  const [, rerender] = useReducer((n: number) => n + 1, 0)

  useEffect(() => {
    if (tool) push(tool.slug)
  }, [tool, push])

  if (!tool) return <NotFoundPage />

  const Tool = lazyTool(tool)
  return (
    <ToolErrorBoundary
      key={tool.slug}
      onReset={() => {
        // A failed chunk load stays rejected inside its lazy wrapper; drop it so "Reload tool" retries.
        lazyTools.delete(tool.slug)
        rerender()
      }}
    >
      <Suspense fallback={<ToolSkeleton />}>
        {/* eslint-disable-next-line react-hooks/static-components -- cached per slug in lazyTools, so its identity is stable across renders */}
        <Tool />
      </Suspense>
    </ToolErrorBoundary>
  )
}
