import { useEffect, type ReactNode } from 'react'
import { Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useFavourites } from './prefs'
import type { ToolDescriptor } from './types'

export function ToolPage({ tool, children }: { tool: ToolDescriptor; children: ReactNode }) {
  const { isFavourite, toggle } = useFavourites()
  const favourite = isFavourite(tool.slug)

  useEffect(() => {
    document.title = `${tool.name} · a-tools`
  }, [tool.name])

  return (
    <div className="flex flex-col gap-3">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-lg font-semibold">{tool.name}</h1>
          <p className="mt-0.5 text-muted-foreground">{tool.description}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={favourite ? 'Remove from favourites' : 'Add to favourites'}
          aria-pressed={favourite}
          onClick={() => toggle(tool.slug)}
        >
          <Star aria-hidden className={favourite ? 'fill-current' : undefined} />
        </Button>
      </header>
      {children}
    </div>
  )
}
