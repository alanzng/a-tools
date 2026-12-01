import type { ToolDescriptor } from '@/kit'
import type { Registry } from '@/registry/registry'

/** Stored slugs (favourites, recents) as tools, in order, skipping duplicates and tools that no longer exist. */
export function knownTools(registry: Registry, slugs: readonly string[]): ToolDescriptor[] {
  return [...new Set(slugs)].flatMap((slug) => registry.get(slug) ?? [])
}
