import { useUrlPage } from '@/shared/components/useUrlPage'
import { AppShell, type Page } from '@/shared/components/AppShell'
import { OpsPoints } from '@/shared/components/OpsPoints'
import { Monitor, ArrowDownToLine, Recycle, Wallet } from 'lucide-react'
import { UnifiedWorkbench } from './pages/UnifiedWorkbench'
import { ReceiveHandover } from './pages/ReceiveHandover'
import { RecyclingBatches } from './pages/RecyclingBatches'
export function TechnicianApp() {
  const [page, set] = useUrlPage('Unified Workbench')
  const pages: Page[] = [
    [
      'Unified Workbench',
      Monitor,
      <UnifiedWorkbench />,
      'Inspect, repair and close assigned items in SLA order.',
    ],
    [
      'Receive Handover',
      ArrowDownToLine,
      <ReceiveHandover />,
      'Confirm physical receipt to start the calendar SLA.',
    ],
    ['Recycling Batches', Recycle, <RecyclingBatches />],
    ['Ops Points & Payouts', Wallet, <OpsPoints />],
  ]
  return <AppShell {...{ pages, page, set }} />
}
