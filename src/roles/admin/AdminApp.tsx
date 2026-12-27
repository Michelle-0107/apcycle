import { notificationTarget } from '@/lib/notificationTarget'
import { useWorkspace } from '@/state/AppContext'
import { useState } from 'react'
import { useUrlPage } from '@/shared/components/useUrlPage'
import { AppShell, type Page } from '@/shared/components/AppShell'
import {
  Bell,
  BookOpen,
  Boxes,
  Calendar,
  ChartLine,
  FileText,
  Gift,
  House,
  Settings2,
  Users,
} from 'lucide-react'
import { DashboardPage, type AdminNavPayload } from './pages/DashboardPage'
import { EnvironmentalImpactPage } from './pages/EnvironmentalImpactPage'
import { ReportsPage } from './pages/ReportsPage'
import { Accounts } from './pages/Accounts'
import { Schedule } from './pages/Schedule'
import { Operations } from './pages/Operations'
import { RewardsLedger } from './pages/RewardsLedger'
import { SystemSettings } from './pages/SystemSettings'
import { NotificationsPage } from './pages/NotificationsPage'
import { GuidePage } from './pages/GuidePage'

export function AdminApp() {
  const [page, setPage] = useUrlPage('Executive Dashboard')
  const [navPayload, setNavPayload] = useState<AdminNavPayload | undefined>()

  const go = (next: string, payload?: AdminNavPayload) => {
    setNavPayload(payload)
    setPage(next)
  }

  const {data} = useWorkspace()
  if (data.me.status === 'DEACTIVATED') return (
    <AppShell pages={[['Ops Points & Payouts', FileText, <p>This Admin account is deactivated. Admin accounts have no earnings or payouts.</p>]]} page="Ops Points & Payouts" set={setPage} />
  )
  const pages: Page[] = [
    [
      'Executive Dashboard',
      House,
      <DashboardPage go={go} />,
      'Atrium Booth A · Operations at a glance',
    ],
    [
      'Environmental Impact',
      ChartLine,
      <EnvironmentalImpactPage go={go} />,
      '5-material recovery & diversion trends',
    ],
    [
      'Reports & Export',
      FileText,
      <ReportsPage initialSelection={navPayload?.reportPeriod} />,
      'Printable A4 sustainability reports',
    ],
    [
      'Accounts & Moderation',
      Users,
      <Accounts initialAccountId={navPayload?.accountId} go={go} />,
      'Campus Users, Collectors & Technicians',
    ],
    [
      'Schedule Oversight',
      Calendar,
      <Schedule initialSlotId={navPayload?.slotId} go={go} />,
      'Atrium Booth A · All times in MYT',
    ],
    [
      'Operations & Audits',
      Boxes,
      <Operations
        initialTab={navPayload?.opsTab}
        initialBatchId={navPayload?.batchId}
        go={go}
      />,
      'Reassignment, Batches & Audit Logs',
    ],
    [
      'Rewards & Ledger',
      Gift,
      <RewardsLedger
        key={`${navPayload?.rewardsTab ?? 'default'}-${navPayload?.ledgerRole ?? ''}-${navPayload?.ledgerUserId ?? ''}-${navPayload?.ledgerSearch ?? ''}`}
        initialTab={navPayload?.rewardsTab}
        initialLedgerRole={navPayload?.ledgerRole}
        initialUserId={navPayload?.ledgerUserId}
        initialSearch={navPayload?.ledgerSearch}
      />,
      'Digital Vouchers, Points & Staff Payouts',
    ],
    [
      'System Settings & Rates',
      Settings2,
      <SystemSettings go={go} />,
      'Live point rates, SLAs & recyclers',
    ],
    ['Notifications', Bell, <NotificationsPage go={go} />],
    ['Admin Guide', BookOpen, <GuidePage />],
  ]

  return <AppShell pages={pages} page={page} set={(next) => go(next)} onNotification={n => {
    const target = notificationTarget('ADMIN', n)
    if (target) go(target.page, target.payload)
  }} />
}
