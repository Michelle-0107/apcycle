import {
  Recycle,
  ShieldCheck,
  User,
  Wrench,
} from 'lucide-react'
import type { Role } from '../../types/index'

export const roleDetails: Record<Role, { caption: string; icon: typeof User }> = {
  'Campus User': {
    caption: 'Student / Staff',
    icon: User,
  },
  Collector: {
    caption: 'Collection team',
    icon: Recycle,
  },
  Technician: {
    caption: 'Assessment team',
    icon: Wrench,
  },
  Admin: {
    caption: 'System administrator',
    icon: ShieldCheck,
  },
}
