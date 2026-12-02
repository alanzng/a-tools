# a-tools

Nice tools for developers with great UX.

**Use it:** https://alanzng.github.io/a-tools/

a-tools is a personal toolbox of small developer utilities (JWT decoder, Base64, URL encode/decode, JSON formatter, hash generator, UUID generator, Unix timestamp converter, IP lookup). It is a static single-page app: everything runs in the browser, it works offline once loaded, and it can be installed as an app window (PWA).

Stack: React, Vite, TypeScript (strict), Tailwind CSS, shadcn/ui, React Router, vite-plugin-pwa, Vitest.

## Requirements

- Node 22 or newer
- npm

## Commands

```sh
npm install       # install dependencies
npm run dev       # dev server with hot reload (no service worker)
npm run verify    # lint, tests, production build, then checks on dist/
npm run preview   # serve the production build from dist/ (run a build first)
```

Also available: `npm test`, `npm run lint`, `npm run build`, `npm run check-dist` (checks an existing `dist/`), `npm run icons` (regenerates the PWA icons in `public/` from `public/logo.svg`) and `npm run update-bot-ranges` (manually refreshes the ip-lookup crawler ranges, needs network).

The build output in `dist/` is plain static files. Deep links such as `/tools/jwt-decoder` need the host to serve `index.html` for unknown paths. `vite dev` and `vite preview` already do this, and so does the service worker once it is installed.

## Adding a tool

```sh
npm run new-tool my-tool    # slug must be lowercase kebab-case
```

This creates `src/tools/my-tool/` with five files:

| File | Purpose |
|------|---------|
| `index.ts` | Descriptor: slug, name, description, category, keywords, icon, and the lazy `component` import. Loaded at start-up, so keep it small. |
| `Tool.tsx` | The tool's UI, built on `ToolPage` from the kit. Loaded only when the tool is opened. |
| `logic.ts` | Pure functions, no React. Return a `Result` instead of throwing. |
| `logic.test.ts` | Unit tests for the logic: normal, empty and malformed input. |
| `Tool.test.tsx` | Render smoke test. |

The tool shows up in the sidebar, home page and command palette with no other edits. The registry tests check that every descriptor is complete and that its slug matches the folder name.

**Import rule:** a tool imports only from `@/kit`, its own folder and npm packages. Never from another tool, `@/app`, `@/registry` or `@/components`. ESLint enforces this. If a second tool needs something private to the first one, move it into `src/kit/`.

## Privacy

Nothing leaves the browser. The app makes no network requests at runtime: no analytics, no CDN fonts or scripts, no remote APIs. Everything is bundled. The one exception is the IP Lookup tool: it sends a request to ipwho.is only when you click Look up or My IP, which reveals the address you looked up (or, for My IP, your own IP) to ipwho.is. `npm run check-dist` fails the build check if any unexpected URL appears in `dist/`.

Tool input and output are never stored or logged. `localStorage` holds preferences only, all under keys starting with `a-tools:`: favourites, recently used tools, theme, sidebar state, and per-tool options that are not content (such as the JSON indent size).

## Hosting under a sub-path

By default the app is built for the site root (`/`). To host it under a sub-path, set `A_TOOLS_BASE` at build time. It must start and end with `/`:

```sh
A_TOOLS_BASE=/a-tools/ npm run build
A_TOOLS_BASE=/a-tools/ npm run check-dist
```

This one setting drives the Vite `base`, the router basename, and the PWA manifest's `start_url` and `scope`, as well as the service worker's navigation fallback.

## Deployment

The live site is **https://alanzng.github.io/a-tools/**.

`.github/workflows/deploy.yml` publishes it when you push a version tag such as `v1.2.0` (`git tag v1.2.0 && git push origin v1.2.0`, or create a release on GitHub). You can also run it by hand from the Actions tab. It builds with `A_TOOLS_BASE=/<repo-name>/` and runs `npm run verify`. It also copies `index.html` to `404.html`, because GitHub Pages has no fallback for single-page apps. The copy lets a first visit to a deep link, such as `/a-tools/tools/jwt-decoder`, load the app.

One-time setup: in the repository's Settings → Pages, set **Source** to **GitHub Actions**. In Settings → Environments → `github-pages`, the deployment branches and tags rule must allow the tag pattern `v*`.
