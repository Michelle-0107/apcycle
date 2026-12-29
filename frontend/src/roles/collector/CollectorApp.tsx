import { useUrlPage } from '@/shared/components/useUrlPage'
import { BoothGuide } from './pages/BoothGuide'
import { AppShell, type Page } from '@/shared/components/AppShell'
import { OpsPoints } from '@/shared/components/OpsPoints'
import { CalendarDays, Monitor, PackageCheck, Boxes, Wallet, BookOpen } from 'lucide-react'
import { DutySchedule } from './pages/DutySchedule'
import { LiveBooth } from './pages/LiveBooth'
import { CounterCollection } from './pages/CounterCollection'
import { CollectedItems } from './pages/CollectedItems'
export function CollectorApp() {
  const [page, set] = useUrlPage('Duty Schedule')
  const pages: Page[] = [
    [
      'Duty Schedule',
      CalendarDays,
      <DutySchedule go={set} />,
      'Atrium Booth A · Monday, Wednesday and Friday · MYT',
    ],
    [
      'Live Booth & Queue',
      Monitor,
      <LiveBooth go={set} />,
      'Manage arrivals and call the next visitor.',
    ],
    ['Counter Collection', PackageCheck, <CounterCollection go={set} />],
    ['Collected Items', Boxes, <CollectedItems />],
    ['Ops Points & Payouts', Wallet, <OpsPoints />],
    [
      'Booth Guide',
      BookOpen,
      <BoothGuide/>,
    ],
  ]
  return <AppShell {...{ pages, page, set }} />
}
