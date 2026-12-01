import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { registerSW } from 'virtual:pwa-register'
import { appRoutes } from '@/app/routes'
import { registry } from '@/registry'
import './index.css'

// BASE_URL is '/' or '/sub/path/'; the router wants no trailing slash except at the root.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'
const router = createBrowserRouter(appRoutes(registry), { basename })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)

// Offline support: the service worker precaches the shell and every tool chunk.
if (import.meta.env.PROD) registerSW({ immediate: true })
