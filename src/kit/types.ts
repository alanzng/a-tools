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

export const CATEGORIES: Record<Category, { label: string }> = {
  encoding: { label: 'Encoding' },
  formatting: { label: 'Formatting' },
  generators: { label: 'Generators' },
  converters: { label: 'Converters' },
  crypto: { label: 'Crypto' },
  web: { label: 'Web' },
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
