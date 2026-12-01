import { buildRegistry, type Registry, type ToolModules } from './registry'

export const toolModules: ToolModules = import.meta.glob('../tools/*/index.ts', { eager: true })

export const registry: Registry = buildRegistry(toolModules)
