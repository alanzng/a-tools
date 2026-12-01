import { useEffect, type ReactNode } from 'react'
import { Globe, ShieldCheck, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useFavourites } from './prefs'
import type { ToolDescriptor } from './types'

export function ToolPage({
  tool,
  network,
  children,
}: {
  tool: ToolDescriptor
  /** Host the tool contacts when the user clicks. Omit for tools that never touch the network. */
  network?: string
  children: ReactNode
}) {
  const { isFavourite, toggle } = useFavourites()
  const favourite = isFavourite(tool.slug)
  const favouriteLabel = favourite ? 'Remove from favourites' : 'Add to favourites'

  useEffect(() => {
    document.title = `${tool.name} · a-tools`
  }, [tool.name])

  return (
    <div className="flex flex-col gap-3">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-lg font-semibold">{tool.name}</h1>
          <p className="mt-0.5 text-muted-foreground">{tool.description}</p>
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            {network ? (
              <>
                <Globe aria-hidden className="size-3 shrink-0" />
                {`Contacts ${network}, only when you click`}
              </>
            ) : (
              <>
                <ShieldCheck aria-hidden className="size-3 shrink-0 text-primary" />
                Runs in your browser. Nothing is sent.
              </>
            )}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={favouriteLabel}
          title={favouriteLabel}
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
