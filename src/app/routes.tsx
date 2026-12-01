import type { RouteObject } from 'react-router'
import type { Registry } from '@/registry/registry'
import { AppLayout } from './AppLayout'
import { HomePage } from './HomePage'
import { NotFoundPage } from './NotFoundPage'
import { ToolRoute } from './ToolRoute'

export function appRoutes(registry: Registry): RouteObject[] {
  return [
    {
      path: '/',
      element: <AppLayout registry={registry} />,
      children: [
        { index: true, element: <HomePage registry={registry} /> },
        { path: 'tools/:slug', element: <ToolRoute registry={registry} /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ]
}
