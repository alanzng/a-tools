export interface BotSource {
  operator: string
  bot: string
  urls: string[]
}
export interface BotList {
  operator: string
  bot: string
  updated: string
  v4: string[]
  v6: string[]
}
export interface BotsData {
  updated: string
  lists: BotList[]
}
export const SOURCES: BotSource[]
export function buildBots(fetched: { source: BotSource; bodies: unknown[] }[]): BotsData
export function fetchJson(url: string): Promise<unknown>
