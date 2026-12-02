import { useState } from 'react'
import { Award, Bell, CircleHelp, ClipboardList, Layers, LogOut, ScanLine, Settings, User, Wrench } from 'lucide-react'
import { AppShell, useToast, type ShellNavItem } from '@/shared/components/AppShell'
import { type TechnicianPage } from './types'
import { AssessmentInbox } from './pages/AssessmentInboxPage'
import { TechnicianScanner } from './pages/ScanItemPage'
import { ItemRecordSkeleton } from './components/ItemRecordSkeleton'
import { AssessmentRecord } from './pages/AssessmentRecordPage'
import { RepairsBoard } from './pages/RepairsPage'
import { RecyclingBatches } from './pages/RecyclingBatchesPage'

type TechKey = TechnicianPage | 'Assessment rules' | 'Preferences'
const NAV: ShellNavItem<TechKey>[] = [{ key: 'Assessment Inbox', label: 'Assessment Inbox', icon: ClipboardList }, { key: 'Scan Item', label: 'Scan Item', icon: ScanLine }, { key: 'Repairs', label: 'Repairs', icon: Wrench }, { key: 'Recycling Batches', label: 'Recycling Batches', icon: Layers }]

export function TechnicianApp({ onSignOut }: { onSignOut: () => void }) {
  const [page, setPage] = useState<TechnicianPage>('Assessment Inbox')
  const [record, setRecord] = useState(false)
  const [loading, setLoading] = useState(false)
  const { toast, notify, clear } = useToast()
  const navigate = (next: TechKey) => { if (next === 'Assessment rules' || next === 'Preferences') return; setPage(next); setRecord(false); window.scrollTo({ top: 0 }) }
  const openRecord = () => { setLoading(true); setRecord(false); window.setTimeout(() => { setLoading(false); setRecord(true) }, 650) }
  return <AppShell<TechKey>
    shellClass="technician-shell min-[768px]:max-[900px]:[&_.bottom-nav]:h-[70px] min-[768px]:max-[900px]:[&_.bottom-nav]:border-t min-[768px]:max-[900px]:[&_.bottom-nav]:border-[var(--border)] min-[768px]:max-[900px]:[&_.bottom-nav_button]:flex-1 min-[768px]:max-[900px]:[&_.bottom-nav_button]:border-0 min-[768px]:max-[900px]:[&_.bottom-nav_button]:text-[var(--muted)] min-[768px]:max-[900px]:[&_.bottom-nav_button]:flex min-[768px]:max-[900px]:[&_.bottom-nav_button]:items-center min-[768px]:max-[900px]:[&_.bottom-nav_button]:justify-center min-[768px]:max-[900px]:[&_.bottom-nav_button]:flex-col min-[768px]:max-[900px]:[&_.bottom-nav_button]:gap-1 min-[768px]:max-[900px]:[&_.bottom-nav_button]:text-[13px] min-[768px]:max-[900px]:[&_.bottom-nav_button.active]:text-[var(--primary)]" mainClass="max-w-[1400px] max-[900px]:pb-[90px]"
    user={{ name: 'Lim', caption: 'Assessment Technician' }}
    navItems={NAV} footerItems={[{ key: 'Assessment rules', label: 'Assessment rules', icon: CircleHelp, navigable: false }, { key: 'Preferences', label: 'Preferences', icon: Settings, navigable: false }]}
    active={page} onNavigate={navigate} onSignOut={onSignOut}
    topbarActions={<button className="icon-button bell-button"><Bell /><i>4</i></button>}
    profileMenu={() => <><button><User /> Profile</button><button><Award /> 7 assessed today</button><i /><button className="danger-text" onClick={onSignOut}><LogOut /> Sign out</button></>}
    bottomNav={{ keys: ['Assessment Inbox', 'Scan Item', 'Repairs', 'Recycling Batches'] }}
    toast={toast} onToastClose={clear}>
    {loading && <ItemRecordSkeleton />}
    {!loading && record && <AssessmentRecord onBack={() => { setRecord(false); setPage('Assessment Inbox') }} notify={notify} />}
    {!loading && !record && page === 'Assessment Inbox' && <AssessmentInbox onAssess={openRecord} onScan={() => navigate('Scan Item')} />}
    {!loading && !record && page === 'Scan Item' && <TechnicianScanner onScanned={openRecord} />}
    {!loading && !record && page === 'Repairs' && <RepairsBoard onOpen={openRecord} />}
    {!loading && !record && page === 'Recycling Batches' && <RecyclingBatches notify={notify} />}
  </AppShell>
}
