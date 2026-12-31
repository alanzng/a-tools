import { VenetianMask } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'id-pseudonym',
  name: 'ID Pseudonym',
  description: 'Encrypt UUIDs to opaque IDs with a secret, or decrypt them back.',
  category: 'crypto',
  keywords: ['uuid', 'id', 'pseudonym', 'encrypt', 'decrypt', 'aes', 'secret', 'user id', 'anonymize'],
  icon: VenetianMask,
  component: () => import('./Tool'),
}

export default tool
