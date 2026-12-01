import { useEffect, useId } from 'react'
import { Link } from 'react-router'
import { Star } from 'lucide-react'
import { CATEGORIES, useFavourites, type ToolDescriptor } from '@/kit'
import type { Registry } from '@/registry/registry'
import { Button } from '@/components/ui/button'
import { knownTools } from './knownTools'

function ToolCard({ tool }: { tool: ToolDescriptor }) {
  const Icon = tool.icon
  const { isFavourite, toggle } = useFavourites()
  const favourite = isFavourite(tool.slug)
  return (
    <li className="relative">
      <Link
        to={`/tools/${tool.slug}`}
        className="flex h-full flex-col gap-1 rounded-xl border bg-card p-2.5 pr-10 text-card-foreground outline-none transition-colors hover:border-ring focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="flex items-center gap-2">
          <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
            <Icon aria-hidden className="size-3.5" />
          </span>
          <span className="font-heading font-semibold">{tool.name}</span>
        </span>
        <span className="text-xs text-muted-foreground">{tool.description}</span>
      </Link>
      {/* A sibling of the link, not inside it: interactive content may not nest in an <a>. */}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={favourite ? `Remove ${tool.name} from favourites` : `Add ${tool.name} to favourites`}
        aria-pressed={favourite}
        onClick={() => toggle(tool.slug)}
        className="absolute top-1.5 right-1.5"
      >
        <Star aria-hidden className={favourite ? 'fill-current' : undefined} />
      </Button>
    </li>
  )
}

function Section({ title, tools }: { title: string; tools: ToolDescriptor[] }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="font-heading text-sm font-semibold">
        {title}
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
        {tools.map((tool) => (
          <ToolCard key={tool.slug} tool={tool} />
        ))}
      </ul>
    </section>
  )
}

export function HomePage({ registry }: { registry: Registry }) {
  const { favourites } = useFavourites()
  const favouriteTools = knownTools(registry, favourites)

  useEffect(() => {
    document.title = 'a-tools'
  }, [])

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="font-heading text-lg font-bold">a-tools</h1>
        <p className="mt-0.5 text-muted-foreground">
          Small developer tools that run entirely in your browser. Press ⌘K or Ctrl+K to find one.
        </p>
      </header>
      {registry.tools.length === 0 && <p className="text-muted-foreground">No tools yet.</p>}
      {favouriteTools.length > 0 && <Section title="Favourites" tools={favouriteTools} />}
      {registry.byCategory.map(({ category, tools }) => (
        <Section key={category} title={CATEGORIES[category].label} tools={tools} />
      ))}
    </div>
  )
}
