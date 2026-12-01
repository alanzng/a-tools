import { useId } from 'react'
import { Link, NavLink } from 'react-router'
import { ChevronDown, Search, Star } from 'lucide-react'
import { CATEGORIES, CATEGORY_ORDER, useFavourites, usePref, type Category, type ToolDescriptor } from '@/kit'
import type { Registry } from '@/registry/registry'
import { cn } from '@/lib/utils'
import { knownTools } from './knownTools'
import { usePalette } from './paletteContext'
import { ThemeToggle } from './ThemeToggle'

/** Show the shortcut the way this platform writes it. */
const SHORTCUT =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K'

const NO_CATEGORIES: Category[] = []

const isCategoryList = (v: unknown): v is Category[] =>
  Array.isArray(v) && v.every((c) => (CATEGORY_ORDER as readonly unknown[]).includes(c))

const groupLabel = 'px-2 text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase'

function ToolLink({ tool, onNavigate }: { tool: ToolDescriptor; onNavigate?: () => void }) {
  return (
    <li>
      <NavLink
        to={`/tools/${tool.slug}`}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            'flex items-center rounded-lg px-2 py-1 outline-none pointer-coarse:py-2.5 focus-visible:ring-3 focus-visible:ring-ring/50',
            isActive ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground' : 'hover:bg-border/50',
          )
        }
      >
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
    <nav aria-label="Tools" className="flex h-full flex-col gap-2.5 bg-sidebar p-2.5 text-sidebar-foreground">
      <Link
        to="/"
        onClick={onNavigate}
        className="self-start rounded-md px-1 font-heading text-base font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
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
        className="flex items-center gap-2 rounded-lg border border-sidebar-border bg-card px-2 py-1 text-muted-foreground pointer-coarse:py-2 outline-none hover:border-ring focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Search aria-hidden className="size-3.5" />
        <span className="flex-1 text-left">Search…</span>
        <kbd aria-hidden className="rounded border border-sidebar-border px-1 font-sans text-[0.65rem] pointer-coarse:hidden">
          {SHORTCUT}
        </kbd>
      </button>

      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-1">
        {favouriteTools.length > 0 && (
          <div role="group" aria-labelledby={`${id}-favourites`} className="flex flex-col gap-0.5">
            <div id={`${id}-favourites`} className={cn(groupLabel, 'flex items-center gap-1')}>
              <Star aria-hidden className="size-3" />
              Favourites
            </div>
            <ul className="flex flex-col">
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
            <div key={category} className="flex flex-col gap-0.5">
              <button
                type="button"
                aria-expanded={!isCollapsed}
                aria-controls={listId}
                onClick={() => toggle(category)}
                className={cn(
                  groupLabel,
                  'flex min-h-6 items-center gap-1 rounded-md pointer-coarse:min-h-10 text-left outline-none hover:text-sidebar-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                )}
              >
                <ChevronDown aria-hidden className={cn('size-3 transition-transform', isCollapsed && '-rotate-90')} />
                {CATEGORIES[category].label}
              </button>
              <ul id={listId} hidden={isCollapsed} className="flex flex-col">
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
