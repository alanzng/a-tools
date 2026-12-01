import { render } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { appRoutes } from '@/app/routes'
import type { Registry } from '@/registry/registry'

export type Router = ReturnType<typeof createMemoryRouter>

/** Renders the whole shell (layout, sidebar, palette, routes) for `registry`, starting at `path`. */
export function renderApp(registry: Registry, path = '/'): { user: UserEvent; router: Router } {
  const router = createMemoryRouter(appRoutes(registry), { initialEntries: [path] })
  const user = userEvent.setup()
  render(<RouterProvider router={router} />)
  return { user, router }
}
