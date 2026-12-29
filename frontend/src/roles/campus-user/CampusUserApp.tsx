import { useState } from 'react'
import { GuideScreen } from './pages/GuidePage'
import {LeaderboardPage} from './pages/LeaderboardPage'
import { useUrlPage } from '@/shared/components/useUrlPage'
import { useWorkspace } from '@/state/AppContext'

import { Panel } from '@/shared/components/Controls'
import { AppShell, type Page } from '@/shared/components/AppShell'
import { NotificationsPage } from './pages/NotificationsPage'
import {
  Home,
  CalendarDays,
  ScanLine,
  Package,
  Gift,
  Trophy,
  BookOpen,
  Bell,
  User,
} from 'lucide-react'
import { BookSlot } from './pages/BookSlot'
import { LiveQueue } from './pages/LiveQueue'
import { MyItemsPage } from './pages/MyItemsPage'
import { ProfilePage } from './pages/ProfilePage'
import { RewardsPage } from './pages/RewardsPage'
import { DashboardPage } from './pages/DashboardPage'
export function CampusUserApp() {
  const [page, set] = useUrlPage('Dashboard'),
    { data } = useWorkspace()
  const [selectedItemId, setSelectedItemId] = useState('')
  const openItem = (id: string) => {
    setSelectedItemId(id)
    set('My Items')
  }
  const pages: Page[] = [
    ['Dashboard', Home, <DashboardPage go={set} onOpenItem={openItem} />, 'Welcome back, ' + data.me.name],
    [
      'Book Slot',
      CalendarDays,
      <BookSlot go={set} />,
      'Atrium Booth A · Monday, Wednesday and Friday · MYT',
    ],
    ['Live Queue', ScanLine, <LiveQueue />],
    ['My Items', Package, <MyItemsPage initialItemId={selectedItemId} onItemConsumed={() => setSelectedItemId('')} />],
    ['Rewards', Gift, <RewardsPage />],
    [
      'Leaderboard',
      Trophy,
      <LeaderboardPage />,
    ],
    [
      'Collection Guide',
      BookOpen,
      <>
        <GuideScreen /><Panel title="Recycling on campus">
          <ol className="grid gap-3">
            <li>Book one to five devices or join the normal queue on arrival at Atrium Booth A.</li>
            <li>
              Back up your files, sign out and bring your devices to the booth. Flag damaged
              batteries to the collector.
            </li>
            <li>
              Scan the rotating booth code. Three priority skips or two normal skips result in one
              strike. All active strikes reset together 6 months after your latest strike (or
              unsuspension date, paused during suspension).
            </li>
            <li>
              Track your APC labels in My Items. Eco-Points and Reward Points arrive together 1:1
              when Technician inspection or repair closes.
            </li>
            <li>
              Redeem Reward Points for digital campus vouchers &amp; passes and show the voucher QR
              at participating campus outlets before it expires.
            </li>
          </ol>
        </Panel>
      </>,
    ],
    [
      'Notifications',
      Bell,
      <NotificationsPage go={set} />,
    ],
    ['Profile', User, <ProfilePage go={set} />],['Account Status', User, <ProfilePage status go={set} />],
  ]
  return <AppShell {...{ pages, page, set }} />
}
