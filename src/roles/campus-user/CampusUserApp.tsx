import { GuideScreen } from './pages/GuidePage'
import {LeaderboardPage} from './pages/LeaderboardPage'
import { useState } from 'react'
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
  const [page, set] = useState('Dashboard'),
    { data } = useWorkspace()
  const pages: Page[] = [
    ['Dashboard', Home, <DashboardPage go={set} />, 'Welcome back, ' + data.me.name],
    [
      'Book Slot',
      CalendarDays,
      <BookSlot />,
      'Atrium Booth A · Monday, Wednesday and Friday · MYT',
    ],
    ['Live Queue', ScanLine, <LiveQueue />],
    ['My Items', Package, <MyItemsPage />],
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
              strike. Each strike expires after six months.
            </li>
            <li>
              Track your APC labels in My Items. Points arrive when inspection or repair closes.
            </li>
            <li>Show a reward pickup QR to an administrator to collect your reward.</li>
          </ol>
        </Panel>
      </>,
    ],
    [
      'Notifications',
      Bell,
      <NotificationsPage />,
    ],
    ['Profile', User, <ProfilePage go={set} />],['Account Status', User, <ProfilePage status go={set} />],
  ]
  return <AppShell {...{ pages, page, set }} />
}
