import { Fingerprint } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'uuid-generator',
  name: 'UUID Generator',
  description: 'Generate version 4 or version 7 UUIDs.',
  category: 'generators',
  keywords: ['uuid', 'guid', 'v4', 'v7', 'random', 'id', 'identifier'],
  icon: Fingerprint,
  component: () => import('./Tool'),
}

export default tool
