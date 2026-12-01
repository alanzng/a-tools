import { KeyRound } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'jwt-decoder',
  name: 'JWT Decoder',
  description: 'Paste a token to inspect its header and payload.',
  category: 'web',
  keywords: ['jwt', 'token', 'bearer', 'claims', 'auth', 'json web token'],
  icon: KeyRound,
  component: () => import('./Tool'),
}

export default tool
