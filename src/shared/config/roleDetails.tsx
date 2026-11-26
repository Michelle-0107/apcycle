import {
  FileText,
  Home,
  PackageCheck,
  QrCode,
  Recycle,
  ScanLine,
  Settings,
  ShieldCheck,
  User,
  Users,
  Wrench,
} from 'lucide-react'
import type { Role } from '../../types/index'

export const roleDetails: Record<Role, { caption: string; icon: typeof User; menu: { label: string; icon: typeof Home }[] }> = {
  'Campus User': {
    caption: 'Student / Staff',
    icon: User,
    menu: [
      { label: 'Overview', icon: Home },
      { label: 'My items', icon: PackageCheck },
      { label: 'Register item', icon: QrCode },
      { label: 'Drop-off points', icon: Recycle },
    ],
  },
  Collector: {
    caption: 'Collection team',
    icon: Recycle,
    menu: [
      { label: 'Overview', icon: Home },
      { label: 'Scan handover', icon: ScanLine },
      { label: 'Collections', icon: PackageCheck },
      { label: 'Batches', icon: FileText },
    ],
  },
  Technician: {
    caption: 'Assessment team',
    icon: Wrench,
    menu: [
      { label: 'Overview', icon: Home },
      { label: 'Assessments', icon: ShieldCheck },
      { label: 'Repairs', icon: Wrench },
      { label: 'Scan item', icon: ScanLine },
    ],
  },
  Admin: {
    caption: 'System administrator',
    icon: ShieldCheck,
    menu: [
      { label: 'Overview', icon: Home },
      { label: 'Users', icon: Users },
      { label: 'All items', icon: PackageCheck },
      { label: 'Reports', icon: FileText },
      { label: 'Settings', icon: Settings },
    ],
  },
}
