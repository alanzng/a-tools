import { KeyRound } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'secret-generator',
  name: 'Secret Generator',
  description: 'Generate strong random API keys and secrets.',
  category: 'generators',
  keywords: ['secret', 'api key', 'key', 'password', 'token', 'random', 'generate', 'strong'],
  icon: KeyRound,
  component: () => import('./Tool'),
}

export default tool
