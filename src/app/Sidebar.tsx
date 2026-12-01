import { useId, type CSSProperties } from 'react'
import { Link, NavLink } from 'react-router'
import { ChevronDown, Search, Star } from 'lucide-react'
import { CATEGORIES, CATEGORY_ORDER, useFavourites, usePref, type Category, type ToolDescriptor } from '@/kit'
import type { Registry } from '@/registry/registry'
import { cn } from '@/lib/utils'
import { knownTools } from './knownTools'
import { usePalette } from './paletteContext'
import { ThemeToggle } from './ThemeToggle'

const NO_CATEGORIES: Category[] = []

const isCategoryList = (v: unknown): v is Category[] =>
  Array.isArray(v) && v.every((c) => (CATEGORY_ORDER as readonly unknown[]).includes(c))

const groupLabel = 'px-2.5 text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase'

function ToolLink({ tool, onNavigate }: { tool: ToolDescriptor; onNavigate?: () => void }) {
  return (
    <li>
      <NavLink
        to={`/tools/${tool.slug}`}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            'group/tool flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            isActive ? 'bg-primary font-semibold text-primary-foreground' : 'hover:bg-primary/10',
          )
        }
      >
        <span
          aria-hidden
          className="size-2 shrink-0 rounded-full bg-(--dot) group-aria-[current=page]/tool:bg-primary-foreground"
          style={{ '--dot': `var(${CATEGORIES[tool.category].colorVar})` } as CSSProperties}
        />
        <span className="truncate">{tool.name}</span>
      </NavLink>
    </li>
  )
}

export function Sidebar({ registry, onNavigate }: { registry: Registry; onNavigate?: () => void }) {
  const { setOpen } = usePalette()
  const { favourites } = useFavourites()
  const [collapsed, setCollapsed] = usePref<Category[]>('sidebar:collapsed', NO_CATEGORIES, isCategoryList)
  const favouriteTools = knownTools(registry, favourites)
  const id = useId()

  const toggle = (category: Category) =>
    setCollapsed((prev) => (prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]))

  return (
    <nav aria-label="Tools" className="flex h-full flex-col gap-4 bg-sidebar p-4 text-sidebar-foreground">
      <Link
        to="/"
        onClick={onNavigate}
        className="self-start rounded-md px-1 font-heading text-lg font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        a-tools
      </Link>

      <button
        type="button"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={() => {
          onNavigate?.()
          setOpen(true)
        }}
        className="flex items-center gap-2 rounded-lg border border-sidebar-border bg-card px-2.5 py-1.5 text-sm text-muted-foreground outline-none hover:border-ring focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Search aria-hidden className="size-4" />
        <span className="flex-1 text-left">Search…</span>
        <kbd aria-hidden className="rounded border border-sidebar-border px-1 font-sans text-[0.65rem]">
          ⌘K
        </kbd>
      </button>

      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1">
        {favouriteTools.length > 0 && (
          <div role="group" aria-labelledby={`${id}-favourites`} className="flex flex-col gap-1">
            <div id={`${id}-favourites`} className={cn(groupLabel, 'flex items-center gap-1')}>
              <Star aria-hidden className="size-3" />
              Favourites
            </div>
            <ul className="flex flex-col gap-0.5">
              {favouriteTools.map((tool) => (
                <ToolLink key={tool.slug} tool={tool} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        )}

        {registry.byCategory.map(({ category, tools }) => {
          const isCollapsed = collapsed.includes(category)
          const listId = `${id}-${category}`
          return (
            <div key={category} className="flex flex-col gap-1">
              <button
                type="button"
                aria-expanded={!isCollapsed}
                aria-controls={listId}
                onClick={() => toggle(category)}
                className={cn(
                  groupLabel,
                  'flex items-center gap-1 rounded-md py-0.5 text-left outline-none hover:text-sidebar-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                )}
              >
                <ChevronDown aria-hidden className={cn('size-3 transition-transform', isCollapsed && '-rotate-90')} />
                {CATEGORIES[category].label}
              </button>
              <ul id={listId} hidden={isCollapsed} className="flex flex-col gap-0.5">
                {tools.map((tool) => (
                  <ToolLink key={tool.slug} tool={tool} onNavigate={onNavigate} />
                ))}
              </ul>
            </div>
          )
        })}
      </div>

      <ThemeToggle />
    </nav>
  )
}
