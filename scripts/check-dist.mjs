// Checks the production build in dist/. Run after `npm run build`.
// Exits 1 and lists every failure; prints nothing but a summary when all checks pass.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const dist = path.resolve(import.meta.dirname, '..', 'dist')
const base = process.env.A_TOOLS_BASE ?? '/'

// Inert URL strings that are never fetched at runtime, plus the user-triggered exceptions marked below. Matched by prefix, at a path boundary
// (so "https://react.dev/errors" allows "https://react.dev/errors/418" but not "https://react.dev/errorsX").
const URL_ALLOWLIST = [
  'http://www.w3.org', // XML/SVG/MathML/XLink namespace URIs in React DOM and logo.svg
  'https://www.w3.org', // same, https spelling
  'https://react.dev/errors', // React's minified error links
  'https://reactrouter.com', // React Router docs links in warnings
  'https://radix-ui.com', // Radix docs links in warnings
  'https://tailwindcss.com', // Tailwind licence comment in the CSS
  'https://base-ui.com', // Base UI production error/docs links
  'http://localhost', // React Router's internal base for URL parsing, never requested
  'https://bit.ly/wb-precache', // Workbox runtime: link inside a console.warn message
  'https://ipwho.is', // ip-lookup: user-triggered runtime request, sent only when the user clicks Look up / My IP (see AGENTS.md)
  'https://speed.cloudflare.com', // speed-test: user-triggered runtime requests, only after Start (see AGENTS.md)
  'http://ip-api.com/json', // ip-lookup: link target opened in a new tab, never fetched
  'http://edns.ip-api.com/json', // ip-lookup: link target opened in a new tab, never fetched
  'https://github.com/syntax-tree/hast-util-to-jsx-runtime', // markdown-preview: docs link in react-markdown's error messages, never fetched
]
const isAllowed = (url) => URL_ALLOWLIST.some((entry) => url === entry || url.startsWith(`${entry}/`))

const TEXT_EXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt', '.map'])
const failures = []
const fail = (msg) => failures.push(msg)

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

/** Maps a URL or path from the build (absolute under base, or relative) to a dist-relative path. */
function toDistPath(url) {
  if (url.startsWith(base)) return url.slice(base.length)
  return url.replace(/^\.?\//, '')
}

if (!existsSync(dist)) {
  console.error('dist/ does not exist. Run `npm run build` first.')
  process.exit(1)
}

const files = walk(dist)
const rel = (f) => path.relative(dist, f).split(path.sep).join('/')

// 1. Service worker and manifest exist.
const swPath = path.join(dist, 'sw.js')
const manifestPath = path.join(dist, 'manifest.webmanifest')
if (!existsSync(swPath)) fail('dist/sw.js is missing')
if (!existsSync(manifestPath)) fail('dist/manifest.webmanifest is missing')

// 2. Manifest content.
if (existsSync(manifestPath)) {
  let m
  try {
    m = JSON.parse(readFileSync(manifestPath, 'utf8'))
  } catch (e) {
    fail(`manifest.webmanifest is not valid JSON: ${e.message}`)
  }
  if (m) {
    if (m.name !== 'a-tools') fail(`manifest name is ${JSON.stringify(m.name)}, expected "a-tools"`)
    if (m.short_name !== 'a-tools') fail(`manifest short_name is ${JSON.stringify(m.short_name)}, expected "a-tools"`)
    if (m.display !== 'standalone') fail(`manifest display is ${JSON.stringify(m.display)}, expected "standalone"`)
    if (m.start_url !== base) fail(`manifest start_url is ${JSON.stringify(m.start_url)}, expected "${base}"`)
    if (m.scope !== base) fail(`manifest scope is ${JSON.stringify(m.scope)}, expected "${base}"`)
    const icons = Array.isArray(m.icons) ? m.icons : []
    const has = (pred, label) => {
      const icon = icons.find(pred)
      if (!icon) return fail(`manifest has no ${label} icon`)
      if (!existsSync(path.join(dist, toDistPath(icon.src)))) fail(`manifest ${label} icon ${icon.src} is not in dist/`)
    }
    const sized = (s) => (i) => String(i.sizes ?? '').split(/\s+/).includes(s)
    has(sized('192x192'), '192x192')
    has(sized('512x512'), '512x512')
    has((i) => String(i.purpose ?? '').split(/\s+/).includes('maskable'), 'maskable')
  }
}

// 3. Every JS and CSS asset is precached.
if (existsSync(swPath)) {
  const sw = readFileSync(swPath, 'utf8')
  const precached = new Set([...sw.matchAll(/"?url"?\s*:\s*"([^"]+)"/g)].map((match) => toDistPath(match[1])))
  for (const f of files.map(rel)) {
    if (f.startsWith('assets/') && /\.(js|css)$/.test(f) && !precached.has(f)) fail(`${f} is not in the service worker precache list`)
  }
}

// 4. Tool code is split out of the entry chunk.
const indexHtml = existsSync(path.join(dist, 'index.html')) ? readFileSync(path.join(dist, 'index.html'), 'utf8') : ''
const entrySrc = indexHtml.match(/<script[^>]*type="module"[^>]*src="([^"]+)"/)?.[1]
if (!entrySrc) {
  fail('dist/index.html has no module entry script')
} else {
  const entry = toDistPath(entrySrc)
  const entryPath = path.join(dist, entry)
  if (!existsSync(entryPath)) {
    fail(`entry script ${entry} is not in dist/`)
  } else {
    // Each tool's lazy `import('./Tool')` becomes its own chunk, named after the module.
    const toolChunks = files.map(rel).filter((f) => /^assets\/Tool-[^/]+\.js$/.test(f))
    if (toolChunks.length < 7) fail(`expected at least 7 tool chunks (assets/Tool-*.js), found ${toolChunks.length}`)
    const code = readFileSync(entryPath, 'utf8')
    for (const marker of ['three parts', 'Leading zeros are not allowed']) {
      if (code.includes(marker)) fail(`entry script ${entry} contains tool logic (${JSON.stringify(marker)})`)
    }
  }
}

// 5. No URLs outside the allowlist.
for (const f of files) {
  if (!TEXT_EXT.has(path.extname(f))) continue
  const text = readFileSync(f, 'utf8')
  for (const [url] of text.matchAll(/https?:\/\/[^\s"'`<>()\\,;]+/g)) {
    if (!isAllowed(url)) fail(`${rel(f)} contains URL ${url}`)
  }
}

if (failures.length) {
  console.error(`check-dist: ${failures.length} failure(s) (base ${base})`)
  for (const msg of failures) console.error(`  - ${msg}`)
  process.exit(1)
}
console.log(`check-dist: OK (base ${base}, ${files.length} files)`)
