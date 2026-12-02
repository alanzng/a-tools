# AGENTS.md

Guidance for coding agents working in this repository. Read `README.md` for the user-facing overview. This file covers how to work in the code without breaking its guarantees.

## What this is

a-tools is a personal, browser-only developer toolbox: a static React single-page app that is installable and works offline as a PWA. There is no backend. Everything a tool does happens in the browser.

- **Stack:** React 19, Vite, TypeScript (strict, `noUncheckedIndexedAccess`), Tailwind v4, shadcn/ui ("base-nova" style, which uses Base UI primitives, not Radix), React Router, vite-plugin-pwa, Vitest with Testing Library.
- **Requirements:** Node 22 or newer, and npm.
- **Spec (binding):** `docs/superpowers/specs/2026-12-01-a-tools-design.md`. If code and spec disagree, the spec wins, or update the spec deliberately.
- **v1 plan:** `docs/superpowers/plans/2026-12-01-a-tools-v1.md`.

## Commands

```sh
npm ci                   # install (CI uses this)
npm run dev              # dev server (no service worker)
npm test                 # vitest run
npm run lint             # eslint
npm run build            # tsc -b && vite build
npm run check-dist       # checks an existing dist/ (manifest, precache, chunking, stray URLs)
npm run verify           # lint + test + build + check-dist; this is what CI runs
npm run new-tool <slug>  # scaffold a tool
npm run update-bot-ranges  # refresh ip-lookup crawler ranges (manual, needs network)
npm run icons            # regenerate PWA icons from public/logo.svg
```

Run `npm run verify` before you call any change done. CI (`.github/workflows/ci.yml`) runs it on Node 22 and the current LTS, then repeats the build and `check-dist` with `A_TOOLS_BASE=/a-tools/`. Pushing a version tag (`v*`, e.g. `v1.2.0`) deploys to GitHub Pages at https://alanzng.github.io/a-tools/ via `.github/workflows/deploy.yml`, which builds with `A_TOOLS_BASE=/a-tools/` and publishes `index.html` as `404.html` for deep links. Tag only a commit that is green on `main`.

## Layout

```
src/
  main.tsx        entry: router, service-worker registration (production only)
  index.css       Tailwind + theme tokens (:root = light, .dark = dark)
  app/            shell: layout, sidebar, home, tool route, palette, theme toggle, swUpdate
  kit/            the only thing tools may import (@/kit barrel)
  registry/       discovers src/tools/*/index.ts via import.meta.glob; validate + search
  tools/<slug>/   one folder per tool
  components/ui/  generated shadcn components (owned code)
  test/           test setup (jsdom stubs)
scripts/          new-tool generator, check-dist
```

## Hard rules

- **Nothing leaves the browser.** No runtime network requests: no fetch to remote APIs, no analytics, no CDN fonts or scripts, no web fonts. `check-dist` fails on any unexpected URL in `dist/`. Allowlist a URL there only if it is an inert string that is never fetched, and add a comment saying why. **Two exceptions,** each only on an explicit click:
  - `ip-lookup` fetches `https://ipwho.is` when the user clicks Look up or My IP;
  - `speed-test` sends generated test data to and from `https://speed.cloudflare.com` when the user clicks Start.

  No other tool may make network requests; adding another exception is a deliberate spec change.
- **Tool content is never persisted or logged.** Input and output text live in plain `useState`. Only preferences go to `localStorage`, through `src/kit/prefs.ts` (keys prefixed `a-tools:`), and per-tool options use `useToolOption`. Never `console.log` tool input. Production suppresses React's console logging of caught tool errors.
- **One folder per tool.** Adding a tool must need no edit outside `src/tools/<slug>/`. The registry finds it automatically, and the registry invariant tests check that the slug matches the folder name and every field is filled.
- **Import boundaries, enforced by ESLint.** A tool imports only from `@/kit`, its own folder (`./…`) and npm packages. It never imports from another tool, `@/app`, `@/registry`, `@/components`, `@/lib`, `@/test`, or deep kit paths such as `@/kit/prefs`. The kit never imports from `@/app`, `@/registry` or `@/tools`. If a second tool needs something, move it into the kit (the JSON formatter moved to `src/kit/json.ts` this way). Do not add things to the kit speculatively.
- **Start-up cost must not grow with tools.** Descriptors (`index.ts`) are eager and must stay tiny. A tool's UI and its dependencies load only through `component: () => import('./Tool')`. `check-dist` asserts that tool code stays out of the entry chunk.

## Adding or changing a tool

1. Run `npm run new-tool <slug>`. The slug is lowercase kebab-case. This generates `index.ts`, `Tool.tsx`, `logic.ts`, `logic.test.ts` and `Tool.test.tsx`.
2. `logic.ts` is pure: no React, and it never throws for bad input. It returns `Result<T>` (`ok(value)` / `err(message, { line, column }?)` from `@/kit`). Positions are 1-based.
3. `Tool.tsx` uses `ToolPage`, with `Panels` (side by side at 720px and wider) or `Stack`, `TextInput`, `TextOutput` (which has its own copy button), `Option*` controls and the kit `Button`. The tool's behaviour must follow these rules:
   - output updates live as you type;
   - empty input gives empty output and no error;
   - an error shows inline via the `error` prop;
   - the main input has `autoFocus`.
4. Tests come first. Write `logic.test.ts` (normal, empty and malformed input, plus non-ASCII where text is involved). `Tool.test.tsx` is a smoke test using `userEvent`. The generated `MemoryRouter` wrapper isn't needed.
5. Check whether the new descriptor's category exists in the `Category` union in `src/kit/types.ts`. Adding a category is a deliberate edit to that union.

## Style and theming

- **Look:** "Dense terminal" (spec section 9). The default theme is dark: monospace everywhere, tight spacing, 3px radius, one green accent. A light theme is also available.
- **Colours:** use tokens only (`bg-card`, `text-muted-foreground`, `bg-primary`, `bg-sidebar-accent` …). Never hard-code colours in components.
- **Contrast:** `src/app/tokens.test.ts` checks WCAG AA (4.5:1) for token pairs in both themes. If you change a token or start using a new text/background pair, add it there.
- **Pre-paint theme script:** the script in `index.html` must stay in sync with `useTheme` in `src/kit/prefs.ts`, which uses the same key and the same default (dark). `src/app/prePaintTheme.test.ts` runs the real script.
- **No category colours.** They were removed when the style changed; categories show as headings only.

## Gotchas

- **`shadcn add` generator bug:** `npx shadcn@latest add …` currently writes `import { cn } from "cn"` and adds a bogus `cn` npm dependency. Rewrite the import to `@/lib/utils` and uninstall `cn`. Also remove any web-font import it adds.
- **TypeScript is pinned to ~6.0** because typescript-eslint doesn't yet support 7.
- **Service worker updates** (`src/app/swUpdate.ts`): an update reloads only on the next in-app navigation, never while a page is open or hidden, so typed input is never wiped. Keep it that way.
- **Never use `JSON.parse` + `JSON.stringify` to display JSON.** It alters big numbers. Use `formatJson` from `@/kit`, which copies tokens verbatim.
- **Test environment:** `src/test/setup.ts` stubs `matchMedia`, `ResizeObserver` and `scrollIntoView`, and clears `localStorage` after each test. Browser-only stubs are guarded so `// @vitest-environment node` works. jest-dom's `toHaveValue` doesn't accept `expect.stringContaining`; read `.value` instead. Await async UI (such as clipboard reads) with `waitFor` / `findBy*`.
- **Base path:** `A_TOOLS_BASE` must start and end with `/`. Pass it to `check-dist` as well as `build`.
- **Bundle size warning:** Vite warns that the entry chunk is over 500 kB. That is the framework baseline (React, router, Base UI, cmdk) and is accepted. Tool chunks must stay separate.

## Working conventions

- Make small, focused commits. Do not commit `dist/`, `.superpowers/` or `.env` files.
- Don't add dependencies casually. Any new runtime dependency must be bundled, work offline, and be imported only by the tool that needs it.
- Before claiming done, run `npm run verify`. UI changes also need a look in a real browser in both themes (`npm run build && npm run preview`).
