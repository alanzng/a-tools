import { Globe } from 'lucide-react'
import type { ToolDescriptor } from '@/kit'

const tool: ToolDescriptor = {
  slug: 'ip-lookup',
  name: 'IP Lookup',
  description: 'Inspect an IP address and look up its location and network.',
  category: 'web',
  keywords: ['ip', 'geo', 'geolocation', 'asn', 'isp', 'whois', 'location'],
  icon: Globe,
  component: () => import('./Tool'),
}

export default tool
