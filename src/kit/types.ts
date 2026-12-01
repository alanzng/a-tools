import type { ComponentType } from 'react'
import type { LucideIcon } from 'lucide-react'

export const CATEGORY_ORDER = [
  'encoding',
  'formatting',
  'generators',
  'converters',
  'crypto',
  'web',
] as const

export type Category = (typeof CATEGORY_ORDER)[number]

export const CATEGORIES: Record<Category, { label: string; colorVar: string }> = {
  encoding: { label: 'Encoding', colorVar: '--cat-encoding' },
  formatting: { label: 'Formatting', colorVar: '--cat-formatting' },
  generators: { label: 'Generators', colorVar: '--cat-generators' },
  converters: { label: 'Converters', colorVar: '--cat-converters' },
  crypto: { label: 'Crypto', colorVar: '--cat-crypto' },
  web: { label: 'Web', colorVar: '--cat-web' },
}

export type ToolIcon = LucideIcon

export interface ToolDescriptor {
  slug: string
  name: string
  description: string
  category: Category
  keywords: string[]
  icon: ToolIcon
  component: () => Promise<{ default: ComponentType }>
}
