import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { registerSW } from 'virtual:pwa-register'
import { appRoutes } from '@/app/routes'
import { deferReload } from '@/app/swUpdate'
import { registry } from '@/registry'
import './index.css'

// BASE_URL is '/' or '/sub/path/'; the router wants no trailing slash except at the root.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'
const router = createBrowserRouter(appRoutes(registry), { basename })

createRoot(document.getElementById('root')!, {
  // A crashing tool shows its error inline (ToolErrorBoundary); in production, keep it, and any tool input
  // it may quote, out of the console. Development keeps React's default logging; uncaught errors always do.
  onCaughtError: import.meta.env.DEV ? undefined : () => {},
}).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)

// Offline support: the service worker precaches the shell and every tool chunk. An update takes over at once
// (registerType 'autoUpdate'), but the page reloads only when that cannot wipe a tool's input.
if (import.meta.env.PROD) registerSW({ immediate: true, onNeedReload: deferReload(router) })
