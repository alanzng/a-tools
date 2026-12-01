// Manual refresh of the bundled crawler IP ranges used by the ip-lookup tool.
// Run with `npm run update-bot-ranges` (needs network). Never run at build or in CI.
// This file is the only place the source URLs live; crawler-ranges.json holds none.
import fs from 'node:fs'
import path from 'node:path'
import { isIPv4, isIPv6 } from 'node:net'
import { fileURLToPath } from 'node:url'

const G = 'https://developers.google.com/static/search/apis/ipranges/'

export const SOURCES = [
  { operator: 'Google', bot: 'Googlebot', urls: [`${G}googlebot.json`] },
  { operator: 'Google', bot: 'Google special crawler', urls: [`${G}special-crawlers.json`] },
  {
    operator: 'Google',
    bot: 'Google user-triggered fetcher',
    urls: [`${G}user-triggered-fetchers.json`, `${G}user-triggered-fetchers-google.json`],
  },
  { operator: 'Microsoft', bot: 'Bingbot', urls: ['https://www.bing.com/toolbox/bingbot.json'] },
  { operator: 'Apple', bot: 'Applebot', urls: ['https://search.developer.apple.com/applebot.json'] },
  {
    operator: 'DuckDuckGo',
    bot: 'DuckDuckBot / DuckAssistBot',
    urls: ['https://duckduckgo.com/duckduckbot.json', 'https://duckduckgo.com/duckassistbot.json'],
  },
  { operator: 'OpenAI', bot: 'GPTBot', urls: ['https://openai.com/gptbot.json'] },
  { operator: 'OpenAI', bot: 'ChatGPT-User', urls: ['https://openai.com/chatgpt-user.json'] },
  { operator: 'OpenAI', bot: 'OAI-SearchBot', urls: ['https://openai.com/searchbot.json'] },
  { operator: 'Perplexity', bot: 'PerplexityBot', urls: ['https://www.perplexity.com/perplexitybot.json'] },
  { operator: 'Perplexity', bot: 'Perplexity-User', urls: ['https://www.perplexity.com/perplexity-user.json'] },
  { operator: 'Common Crawl', bot: 'CCBot', urls: ['https://index.commoncrawl.org/ccbot.json'] },
]

function validCidr(value, family) {
  if (typeof value !== 'string') return false
  const parts = value.split('/')
  if (parts.length !== 2) return false
  const [addr, len] = parts
  if (addr.includes('%')) return false
  if (!/^\d+$/.test(len)) return false
  const n = Number(len)
  return family === 4 ? isIPv4(addr) && n <= 32 : isIPv6(addr) && n <= 128
}

const sortUnique = (set) => [...set].sort()

export function buildBots(fetched) {
  const lists = fetched.map(({ source, bodies }) => {
    const v4 = new Set()
    const v6 = new Set()
    let updated = ''
    if (bodies.length !== source.urls.length)
      throw new Error(`${source.bot}: expected ${source.urls.length} bodies, got ${bodies.length}`)
    bodies.forEach((body, i) => {
      const url = source.urls[i]
      const fail = (msg) => {
        throw new Error(`${url}: ${msg}`)
      }
      if (!body || typeof body !== 'object' || !Array.isArray(body.prefixes)) fail('missing prefixes array')
      if (typeof body.creationTime !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(body.creationTime))
        fail('missing or invalid creationTime')
      if (body.prefixes.length === 0) fail('empty prefix list')
      for (const p of body.prefixes) {
        if (p && typeof p.ipv4Prefix === 'string') {
          if (!validCidr(p.ipv4Prefix, 4)) fail(`malformed IPv4 prefix "${p.ipv4Prefix}"`)
          v4.add(p.ipv4Prefix)
        } else if (p && typeof p.ipv6Prefix === 'string') {
          if (!validCidr(p.ipv6Prefix, 6)) fail(`malformed IPv6 prefix "${p.ipv6Prefix}"`)
          v6.add(p.ipv6Prefix)
        } else fail(`unrecognised prefix entry ${JSON.stringify(p)}`)
      }
      const date = body.creationTime.slice(0, 10)
      if (date > updated) updated = date
    })
    if (!updated) throw new Error(`${source.urls[0]}: no data`)
    return { operator: source.operator, bot: source.bot, updated, v4: sortUnique(v4), v6: sortUnique(v6) }
  })
  const updated = lists.reduce((m, l) => (l.updated > m ? l.updated : m), '')
  return { updated, lists }
}

export async function fetchJson(url) {
  let res
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  } catch (e) {
    throw new Error(`${url}: ${e?.cause?.message ?? e?.message ?? e}`, { cause: e })
  }
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`${url}: response is not JSON`)
  }
}

async function main() {
  const fetched = []
  for (const source of SOURCES) {
    const bodies = []
    for (const url of source.urls) bodies.push(await fetchJson(url))
    fetched.push({ source, bodies })
  }
  const data = buildBots(fetched)
  const out = path.join(process.cwd(), 'src/tools/ip-lookup/crawler-ranges.json')
  fs.writeFileSync(out, JSON.stringify(data, null, 2) + '\n')
  for (const l of data.lists) console.log(`${l.bot}: ${l.v4.length} v4, ${l.v6.length} v6, updated ${l.updated}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message)
    process.exit(1)
  })
}
