import { CATEGORY_ORDER, type Category, type ToolDescriptor } from '@/kit'

/** Key: glob path, e.g. '../tools/base64/index.ts'. */
export type ToolModules = Record<string, { default: ToolDescriptor }>

export interface Registry {
  tools: ToolDescriptor[]
  byCategory: Array<{ category: Category; tools: ToolDescriptor[] }>
  get(slug: string): ToolDescriptor | undefined
  search(query: string): ToolDescriptor[]
}

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function folderOf(path: string): string | undefined {
  return /\/tools\/([^/]+)\//.exec(path)?.[1]
}

export function validateModules(modules: ToolModules): string[] {
  const problems: string[] = []
  const seen = new Map<string, string>()
  for (const [path, mod] of Object.entries(modules)) {
    const d = mod.default as ToolDescriptor | undefined
    if (!d) {
      problems.push(`${path}: no default export`)
      continue
    }
    if (d.slug !== folderOf(path)) {
      problems.push(`${path}: slug "${d.slug}" does not match its folder "${folderOf(path)}"`)
    }
    if (!KEBAB.test(d.slug ?? '')) problems.push(`${path}: slug "${d.slug}" is not lowercase kebab-case`)
    const first = seen.get(d.slug)
    if (first) problems.push(`${path}: duplicate slug "${d.slug}" (also in ${first})`)
    else seen.set(d.slug, path)
    if (!d.name?.trim()) problems.push(`${path}: name is empty`)
    if (!d.description?.trim()) problems.push(`${path}: description is empty`)
    if (!(CATEGORY_ORDER as readonly string[]).includes(d.category)) {
      problems.push(`${path}: unknown category "${d.category}"`)
    }
    if (!d.icon) problems.push(`${path}: icon is missing`)
    if (!d.component) problems.push(`${path}: component is missing`)
  }
  return problems
}

function inOrder(word: string, text: string): boolean {
  let i = 0
  for (const ch of text) if (ch === word[i] && ++i === word.length) return true
  return false
}

function scoreWord(word: string, t: ToolDescriptor): number {
  const name = t.name.toLowerCase()
  const keywords = t.keywords.map((k) => k.toLowerCase())
  const scores = [0]
  if (name.startsWith(word)) scores.push(100)
  if (name.split(/\s+/).some((w) => w.startsWith(word))) scores.push(80)
  if (name.includes(word)) scores.push(60)
  if (keywords.some((k) => k.startsWith(word))) scores.push(50)
  if (keywords.some((k) => k.includes(word))) scores.push(40)
  if (t.description.toLowerCase().includes(word)) scores.push(20)
  if (inOrder(word, name)) scores.push(10)
  return Math.max(...scores)
}

export function buildRegistry(modules: ToolModules): Registry {
  const tools = Object.values(modules)
    .map((m) => m.default)
    .sort((a, b) => a.name.localeCompare(b.name))
  const bySlug = new Map(tools.map((t) => [t.slug, t]))
  const byCategory = CATEGORY_ORDER.map((category) => ({
    category,
    tools: tools.filter((t) => t.category === category),
  })).filter((g) => g.tools.length > 0)

  return {
    tools,
    byCategory,
    get: (slug) => bySlug.get(slug),
    search(query) {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean)
      if (words.length === 0) return []
      const scored: Array<{ tool: ToolDescriptor; score: number }> = []
      for (const tool of tools) {
        let total = 0
        for (const w of words) {
          const s = scoreWord(w, tool)
          if (s === 0) {
            total = 0
            break
          }
          total += s
        }
        if (total > 0) scored.push({ tool, score: total })
      }
      return scored
        .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
        .map((s) => s.tool)
    },
  }
}
