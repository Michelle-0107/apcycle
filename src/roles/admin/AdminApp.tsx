import { lazy, Suspense, useState } from 'react'
import { Bell, CircleHelp, FileText, Gift, Home, Layers, Leaf, LogOut, MapPin, Settings, User, Users } from 'lucide-react'
import { AppShell, useToast, type ShellNavItem } from '@/shared/components/AppShell'
import { type AdminPage } from './types'
import { UsersStaff } from './pages/UsersStaffPage'
import { BoothsAdmin } from './pages/BoothsPage'
import { AdminBatches } from './pages/RecyclingBatchesPage'
import { RewardsAdmin } from './pages/RewardsPage'
import { ReportsAdmin } from './pages/ReportsPage'
import { AdminGuideModal, AdminSettingsModal } from './components/AdminUtilityModals'

const AdminDashboard = lazy(() =>
  import('./pages/DashboardPage').then(({ AdminDashboard }) => ({ default: AdminDashboard })),
)
const EnvironmentalImpact = lazy(() =>
  import('./pages/EnvironmentalImpactPage').then(({ EnvironmentalImpact }) => ({ default: EnvironmentalImpact })),
)

type AdminKey = AdminPage | 'Admin guide' | 'System settings'
const NAV: ShellNavItem<AdminKey>[] = [
  { key: 'Dashboard', label: 'Dashboard', icon: Home }, { key: 'Environmental Impact', label: 'Environmental Impact', icon: Leaf }, { key: 'Users & Staff', label: 'Users & Staff', icon: Users },
  { key: 'Booths', label: 'Booths', icon: MapPin }, { key: 'Recycling Batches', label: 'Recycling Batches', icon: Layers }, { key: 'Rewards', label: 'Rewards', icon: Gift }, { key: 'Reports', label: 'Reports', icon: FileText },
]

export function AdminApp({ onSignOut }: { onSignOut: () => void }) {
  const [page, setPage] = useState<AdminPage>('Dashboard')
  const [utility, setUtility] = useState<'guide' | 'settings' | null>(null)
  const { toast, notify, clear } = useToast()
  const navigate = (next: AdminKey) => { if (next === 'Admin guide' || next === 'System settings') { setUtility(next === 'Admin guide' ? 'guide' : 'settings'); return } setPage(next); window.scrollTo({ top: 0 }) }
  return <AppShell<AdminKey>
    shellClass="admin-shell" mainClass="max-w-[1500px]"
    user={{ name: 'Sarah Tan', caption: 'System Administrator' }}
    navItems={NAV} footerItems={[{ key: 'Admin guide', label: 'Admin guide', icon: CircleHelp, navigable: false, onClick: () => setUtility('guide') }, { key: 'System settings', label: 'System settings', icon: Settings, navigable: false, onClick: () => setUtility('settings') }]}
    active={page} onNavigate={navigate} onSignOut={onSignOut}
    topbarActions={<button className="icon-button bell-button"><Bell /><i>6</i></button>}
    profileMenu={(close) => <><button><User /> Profile</button><button onClick={() => { close(); setUtility('settings') }}><Settings /> System settings</button><i /><button className="danger-text" onClick={onSignOut}><LogOut /> Sign out</button></>}
    bottomNav={{ keys: ['Dashboard', 'Users & Staff', 'Recycling Batches', 'Reports'], more: true, moreKeys: ['Environmental Impact', 'Booths', 'Rewards'] }}
    overlays={<><AdminGuideModal open={utility === 'guide'} onClose={() => setUtility(null)} />{utility === 'settings' && <AdminSettingsModal onClose={() => setUtility(null)} notify={notify} />}</>}
    toast={toast} onToastClose={clear}>
    <Suspense fallback={<div role="status">Loading page…</div>}>
      {page === 'Dashboard' && <AdminDashboard notify={notify} />}
      {page === 'Environmental Impact' && <EnvironmentalImpact />}
      {page === 'Users & Staff' && <UsersStaff notify={notify} />}
      {page === 'Booths' && <BoothsAdmin notify={notify} />}
      {page === 'Recycling Batches' && <AdminBatches notify={notify} />}
      {page === 'Rewards' && <RewardsAdmin notify={notify} />}
      {page === 'Reports' && <ReportsAdmin notify={notify} />}
    </Suspense>
  </AppShell>
}
