import { Wrench } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import type { Category, ToolDescriptor } from '@/kit'
import { buildRegistry, validateModules } from './registry'

function tool(
  slug: string,
  name: string,
  category: Category,
  keywords: string[] = [],
  description = 'd',
): ToolDescriptor {
  return {
    slug,
    name,
    description,
    category,
    keywords,
    icon: Wrench,
    component: () => Promise.resolve({ default: () => null }),
  }
}

const mods = {
  '../tools/jwt-decoder/index.ts': {
    default: tool('jwt-decoder', 'JWT Decoder', 'web', ['token', 'bearer'], 'Inspect a JSON Web Token'),
  },
  '../tools/base64/index.ts': { default: tool('base64', 'Base64', 'encoding', ['encode', 'decode']) },
  '../tools/json-formatter/index.ts': {
    default: tool('json-formatter', 'JSON Formatter', 'formatting', ['pretty', 'minify']),
  },
}
const r = buildRegistry(mods)

describe('registry', () => {
  it('sorts tools by name', () =>
    expect(r.tools.map((t) => t.slug)).toEqual(['base64', 'json-formatter', 'jwt-decoder']))
  it('groups by category in the fixed order and omits empty ones', () =>
    expect(r.byCategory.map((g) => g.category)).toEqual(['encoding', 'formatting', 'web']))
  it('looks up by slug', () => {
    expect(r.get('base64')?.name).toBe('Base64')
    expect(r.get('nope')).toBeUndefined()
  })
  it('returns nothing for a blank query', () => expect(r.search('  ')).toEqual([]))
  it('ranks a name match above a description match', () =>
    expect(r.search('json')[0]?.slug).toBe('json-formatter'))
  it('finds a tool by keyword', () =>
    expect(r.search('bearer').map((t) => t.slug)).toEqual(['jwt-decoder']))
  it('matches letters in order within the name', () =>
    expect(r.search('b64').map((t) => t.slug)).toContain('base64'))
  it('requires every word to match', () => expect(r.search('json zzz')).toEqual([]))
  it('is case-insensitive', () => expect(r.search('JWT')[0]?.slug).toBe('jwt-decoder'))
})

describe('validateModules', () => {
  it('reports duplicate slugs, slug/folder mismatches and empty fields', () => {
    const problems = validateModules({
      '../tools/a/index.ts': { default: tool('a', 'A', 'web') },
      '../tools/b/index.ts': { default: tool('a', 'B', 'web') },
      '../tools/c/index.ts': { default: { ...tool('c', '', 'web'), keywords: [] } },
      '../tools/d/index.ts': { default: tool('d', 'D', 'nope' as Category) },
    })
    expect(problems.length).toBeGreaterThanOrEqual(4)
  })
  it('accepts valid modules', () => expect(validateModules(mods)).toEqual([]))
})
