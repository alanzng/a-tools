import { useEffect, useState } from 'react'
import { useMatch, useNavigate } from 'react-router'
import { CATEGORIES, useRecents, type ToolDescriptor } from '@/kit'
import type { Registry } from '@/registry/registry'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { knownTools } from './knownTools'
import { usePalette } from './paletteContext'

function ToolItem({ tool, value, onSelect }: { tool: ToolDescriptor; value: string; onSelect: () => void }) {
  const Icon = tool.icon
  return (
    <CommandItem value={value} onSelect={onSelect} className="gap-2.5 py-2">
      <Icon aria-hidden className="text-muted-foreground" />
      <span
        aria-hidden
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: `var(${CATEGORIES[tool.category].colorVar})` }}
      />
      <span className="shrink-0 font-medium">{tool.name}</span>
      <span className="truncate text-xs text-muted-foreground">{tool.description}</span>
    </CommandItem>
  )
}

/** Mounted only while the dialog is open, so every opening starts with an empty query. */
function PaletteBody({ registry, onOpenTool }: { registry: Registry; onOpenTool: (slug: string) => void }) {
  const [query, setQuery] = useState('')
  const { recents } = useRecents()
  // Leave out the open tool, so Cmd/Ctrl+K then Enter returns to the previous one.
  const currentSlug = useMatch('/tools/:slug')?.params.slug
  const recentTools = knownTools(registry, recents).filter((tool) => tool.slug !== currentSlug)
  const results = query.trim() ? registry.search(query) : []

  return (
    <Command shouldFilter={false} label="Search tools">
      <CommandInput value={query} onValueChange={setQuery} placeholder="Search tools…" />
      <CommandList className="max-h-96">
        {query.trim() ? (
          <>
            <CommandEmpty>No tools found.</CommandEmpty>
            {results.map((tool) => (
              <ToolItem key={tool.slug} tool={tool} value={tool.slug} onSelect={() => onOpenTool(tool.slug)} />
            ))}
          </>
        ) : (
          <>
            {recentTools.length > 0 && (
              <CommandGroup heading="Recent">
                {recentTools.map((tool) => (
                  <ToolItem
                    key={tool.slug}
                    tool={tool}
                    value={`recent:${tool.slug}`}
                    onSelect={() => onOpenTool(tool.slug)}
                  />
                ))}
              </CommandGroup>
            )}
            <CommandGroup heading="All tools">
              {registry.tools.map((tool) => (
                <ToolItem
                  key={tool.slug}
                  tool={tool}
                  value={`all:${tool.slug}`}
                  onSelect={() => onOpenTool(tool.slug)}
                />
              ))}
            </CommandGroup>
            <CommandEmpty>No tools yet.</CommandEmpty>
          </>
        )}
      </CommandList>
    </Command>
  )
}

export function CommandPalette({ registry }: { registry: Registry }) {
  const { open, setOpen } = usePalette()
  const navigate = useNavigate()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((o) => !o)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [setOpen])

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Search tools"
      description="Type to find a tool, then press Enter to open it."
      className="sm:max-w-xl"
    >
      <PaletteBody
        registry={registry}
        onOpenTool={(slug) => {
          setOpen(false)
          void navigate(`/tools/${slug}`)
        }}
      />
    </CommandDialog>
  )
}
