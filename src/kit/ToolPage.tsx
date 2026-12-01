import { useEffect, type ReactNode } from 'react'
import { Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useFavourites } from './prefs'
import { CATEGORIES, type ToolDescriptor } from './types'

export function ToolPage({ tool, children }: { tool: ToolDescriptor; children: ReactNode }) {
  const { isFavourite, toggle } = useFavourites()
  const favourite = isFavourite(tool.slug)
  const category = CATEGORIES[tool.category]

  useEffect(() => {
    document.title = `${tool.name} · a-tools`
  }, [tool.name])

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: `var(${category.colorVar})` }}
            />
            <h1 className="font-heading text-xl font-semibold">{tool.name}</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{tool.description}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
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
