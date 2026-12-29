import { validEmail } from '@/lib/accountIdentity'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, Plus, Search } from 'lucide-react'
import { api, mockMode } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { CopyIdButton } from '@/shared/components/CopyIdButton'
import { RoleLabel, StandingBadge } from '../components/AdminBadges'
import { PasskeyGateModal } from '../components/PasskeyGateModal'
import { AdminDrawer } from '../components/AdminDrawer'
import { getTechCustodySummary } from '../components/adminMetrics'
import { AccountDetailPage } from './AccountDetailPage'
import type { AdminNavPayload } from './DashboardPage'

const STATUS_TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'INVITED', label: 'Invited' },
  { key: 'DEACTIVATED', label: 'Inactive' },
  { key: 'SUSPENDED', label: 'Suspended' },
  { key: 'BANNED', label: 'Banned' },
] as const

export function Accounts({
  initialAccountId,
  go,
}: {
  initialAccountId?: string
  go?: (page: string, payload?: AdminNavPayload) => void
}) {
  const { data, run, pending } = useWorkspace()
  const [statusTab, setStatusTab] = useState<string>('ALL')
  const [roleFilter, setRoleFilter] = useState<string>('ALL')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(initialAccountId ?? null)
  const [inviteStep, setInviteStep] = useState<'details' | 'passkey' | null>(null)
  const [inviteRole, setInviteRole] = useState<'TECHNICIAN' | 'COLLECTOR' | 'ADMIN'>('TECHNICIAN')
  const [inviteName, setInviteName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [lastInvite, setLastInvite] = useState<{ email: string; token: string; url: string } | null>(
    null,
  )

  const email = inviteEmail.trim()
  const normalizedEmail = email.toLowerCase()
  const inviteError =
    !email
      ? ''
      : !validEmail(normalizedEmail)
        ? 'Enter a valid email address.'
        : data.accounts.some((account) => account.email.toLowerCase() === normalizedEmail)
          ? 'An account already uses this email address.'
          : ''

  async function sendInvite(input: Parameters<typeof api.admin.invite>[0]) {
    let failure: unknown
    const ok = await run(async () => {
      try {
        const res = await api.admin.invite(input)
        if (import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && res.demoToken) {
          const url = `${window.location.origin}/?view=activate&email=${encodeURIComponent(res.email)}&token=${encodeURIComponent(res.demoToken)}`
          setLastInvite({ email: res.email, token: res.demoToken, url })
        }
        setInviteName('')
        setInviteEmail('')
        setInviteStep(null)
      } catch (error) {
        failure = error
        throw error
      }
    }, 'Staff invitation created')
    if (input.role === 'ADMIN' && failure) throw failure
    return ok
  }

  const consumedAccountRef = useRef<string>('')

  useEffect(() => {
    if (!initialAccountId || consumedAccountRef.current === initialAccountId) return
    consumedAccountRef.current = initialAccountId
    setSelectedId(initialAccountId)
  }, [initialAccountId])

  const selectedAccount = data.accounts.find((a) => a.id === selectedId)
  if (selectedAccount) {
    return (
      <AccountDetailPage
        account={selectedAccount}
        onBack={() => setSelectedId(null)}
        go={go}
      />
    )
  }

  const counts: Record<string, number> = {
    ALL: data.accounts.length,
    ACTIVE: 0,
    INVITED: 0,
    DEACTIVATED: 0,
    SUSPENDED: 0,
    BANNED: 0,
  }
  for (const a of data.accounts) {
    counts[a.status] = (counts[a.status] ?? 0) + 1
  }

  const q = search.trim().toLowerCase()
  const filtered = data.accounts.filter((a) => {
    if (statusTab !== 'ALL' && a.status !== statusTab) return false
    if (roleFilter !== 'ALL' && a.role !== roleFilter) return false
    if (q) {
      const hay = `${a.name} ${a.email} ${a.accountCode} ${RoleLabel(a.role, a.email)}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const workloadInfo = (id: string, role: string, status: string): { primary: string; secondary?: string } => {
    if (status === 'INVITED' || status === 'DEACTIVATED') return { primary: '—' }
    if (role === 'TECHNICIAN') {
      const n = data.items.filter(
        (i) =>
          i.ownerTechId === id &&
          ['INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH'].includes(i.status),
      ).length
      const pending = data.handovers
        .filter((h) => h.status === 'AWAITING' && h.assignedTechId === id)
        .reduce((total, h) => total + h.items.length, 0)
      return {
        primary: `${n + pending} Open ${n + pending === 1 ? 'Item' : 'Items'}`,
        secondary: pending ? `${pending} awaiting receipt` : undefined,
      }
    }
    if (role === 'COLLECTOR') {
      const n = data.slots.filter(
        (s) =>
          s.collectorId === id &&
          !['COMPLETED', 'TEMPORARILY_CLOSED'].includes(s.status),
      ).length
      return { primary: n > 0 ? `${n} Upcoming Slots` : 'No Upcoming Slots' }
    }
    return { primary: '—' }
  }

  return (
    <div className="space-y-5 max-w-[1156px]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-[24px] sm:text-[30px]/[38px] font-bold text-[#0F172A] tracking-[-0.02em]">
          Accounts &amp; Moderation
        </h1>
        <button
          type="button"
          onClick={() => setInviteStep('details')}
          className="inline-flex items-center justify-center gap-2 h-[44px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[14px] font-semibold transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          Invite Staff
        </button>
      </div>

      {import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && lastInvite && (
        <div
          role="status"
          className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-[13px] text-blue-950 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="font-bold text-[#1D4ED8]">
              Mock Staff Invite Created · {lastInvite.email}
            </div>
            <div className="text-[12px] text-slate-700 font-mono break-all">
              Token: <strong>{lastInvite.token}</strong> · Link: {lastInvite.url}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <CopyIdButton value={lastInvite.url} label="Invite link" />
            <button
              type="button"
              onClick={() => setLastInvite(null)}
              className="h-8 px-3 rounded-lg border border-blue-200 bg-white hover:bg-blue-100 text-[12px] font-semibold text-[#1D4ED8]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Status Underline Tabs */}
      <div className="overflow-x-auto no-scrollbar border-b border-[#E2E8F0]">
        <div role="tablist" aria-label="Filter accounts by status" className="flex items-center gap-6 min-w-max">
          {STATUS_TABS.map((t) => {
            const active = statusTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusTab(t.key)}
                className={`relative pb-2.5 text-[14px] inline-flex items-center gap-2 whitespace-nowrap ${
                  active
                    ? 'font-semibold text-[#0F172A]'
                    : 'font-medium text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`inline-flex items-center justify-center min-w-[24px] h-[20px] px-1.5 rounded-[6px] text-[12px] font-semibold tabular-nums ${
                    active ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  {counts[t.key] ?? 0}
                </span>
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[#1D4ED8]" />
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Search & Role Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or account code..."
            className="w-full h-[42px] pl-10 pr-3 rounded-[8px] border border-[#E2E8F0] focus:border-[#1D4ED8] bg-white text-[13.5px] text-[#0F172A] placeholder:text-[#64748B] outline-none"
          />
        </div>
        <div className="relative w-full sm:w-[172px] shrink-0">
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full h-[42px] pl-3.5 pr-8 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-medium text-[#0F172A] appearance-none cursor-pointer"
          >
            <option value="ALL">All roles</option>
            <option value="ADMIN">Admin</option>
            <option value="TECHNICIAN">Unified Technician</option>
            <option value="COLLECTOR">Collector</option>
            <option value="CAMPUS_USER">Campus User</option>
          </select>
          <ChevronDown className="w-4 h-4 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
        </div>
      </div>

      {filtered.length === 0 ? (
        <section className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center space-y-1.5">
          <h3 className="text-[16px] font-semibold text-[#0F172A]">No matching accounts found</h3>
          <p className="text-[14px] text-[#64748B]">Try adjusting your search or filters.</p>
        </section>
      ) : (
        <section className="bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[12px] font-semibold text-[#475569]">
                  <th className="py-3.5 pl-4 pr-3 whitespace-nowrap">User</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Role &amp; Account Code</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Standing</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Strikes</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Workload</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Points</th>
                  <th className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-[13.5px]">
                {filtered.map((u) => {
                  const isOps = u.role === 'TECHNICIAN' || u.role === 'COLLECTOR'
                  const isProtectedTech = getTechCustodySummary(u, data).isProtected
                  const workload = workloadInfo(u.id, u.role, u.status)
                  return (
                    <tr
                      key={u.id}
                      onClick={() => setSelectedId(u.id)}
                      className="hover:bg-[#F8FAFC] cursor-pointer transition"
                    >
                      <td className="py-3.5 pl-4 pr-3 max-w-[205px] xl:max-w-[245px]">
                        <div className="font-semibold text-[#0F172A] truncate" title={u.name}>{u.name}</div>
                        <div className="text-[12px] text-[#64748B] mt-0.5 truncate" title={u.email}>{u.email}</div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-medium text-[#0F172A]">{RoleLabel(u.role, u.email)}</div>
                        <div className="text-[12px] text-[#64748B] tabular-nums mt-0.5">
                          <span className="font-semibold text-[#334155] whitespace-nowrap">{u.accountCode}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <StandingBadge account={u} isProtectedTech={isProtectedTech} />
                      </td>
                      <td className="py-3.5 px-3 tabular-nums font-semibold whitespace-nowrap">
                        {u.role !== 'CAMPUS_USER' ? (
                          <span className="text-[#94A3B8] font-normal">—</span>
                        ) : (
                          <span
                            className={
                              (u.strikeCount ?? 0) >= 3
                                ? 'text-[#B91C1C]'
                                : (u.strikeCount ?? 0) > 0
                                  ? 'text-[#C2410C]'
                                  : 'text-[#64748B]'
                            }
                          >
                            {u.strikeCount ?? 0} / 5
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-[13px] font-medium text-[#334155] whitespace-nowrap">
                        <div>{workload.primary}</div>
                        {workload.secondary && (
                          <div className="text-[11.5px] font-medium text-[#64748B] mt-0.5">
                            {workload.secondary}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                        {isOps
                          ? `${u.opsPointsBalance} Ops pts`
                          : u.role === 'ADMIN'
                            ? '—'
                            : u.status === 'BANNED'
                              ? 'Voided'
                              : `${u.ecoPoints} pts`}
                      </td>
                      <td
                        className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(u.id)}
                          aria-label={`View ${u.name}`}
                          className="inline-flex items-center gap-0.5 text-[13px] font-semibold text-[#1D4ED8] hover:underline"
                        >
                          {u.status === 'DEACTIVATED'
                            ? 'Reactivate'
                            : u.status === 'INVITED'
                              ? 'Manage'
                              : 'Details'}
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Invite Staff Drawer (v3: Collector / Technician / Admin, self-activation) */}
      <AdminDrawer
        open={inviteStep === 'details'}
        onClose={() => setInviteStep(null)}
        title="Invite Staff Account"
        subtitle="Creates an INVITED account awaiting self-activation"
        footer={
          <>
            <button
              type="button"
              onClick={() => setInviteStep(null)}
              className="h-[42px] px-4 rounded-[8px] border border-[#E2E8F0] bg-white text-[13.5px] font-semibold text-[#0F172A]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pending || !inviteName.trim() || !email || !!inviteError}
              onClick={() => {
                if (inviteRole === 'ADMIN') setInviteStep('passkey')
                else void sendInvite({ name: inviteName.trim(), email, role: inviteRole })
              }}
              className="h-[42px] px-5 rounded-[8px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold disabled:opacity-50"
            >
              Send Invite
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">Role</label>
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as 'TECHNICIAN' | 'COLLECTOR' | 'ADMIN')}
              className="w-full h-[44px] rounded-[8px] border border-[#64748B] bg-white px-3 text-[14px] text-[#0F172A]"
            >
              <option value="TECHNICIAN">Unified Technician</option>
              <option value="COLLECTOR">Collector</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5">Full Name</label>
            <input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="e.g. Amir Hakim"
              className="w-full h-[42px] rounded-[8px] border border-[#64748B] px-3 text-[14px] text-[#0F172A]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-bold text-[#0F172A] mb-1.5" htmlFor="invite-email">Email address</label>
            <input
              type="email"
              id="invite-email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              aria-invalid={!!inviteError}
              placeholder="amir.hakim@gmail.com"
              className="w-full h-[42px] rounded-[8px] border border-[#64748B] px-3 text-[14px] text-[#0F172A]"
            />
            {inviteError && <p role="alert" className="text-sm text-red-700">{inviteError}</p>}
          </div>
          <div className="rounded-[10px] bg-[#EFF6FF] border border-[#DBEAFE] p-3.5 text-[12.5px] text-[#1E40AF]">
            Personal and work emails are accepted for all staff roles. Invitees set their own password using the activation link. Collectors begin with 75 / 75 Deposit Stake points.
          </div>
        </div>
      </AdminDrawer>
      {inviteStep === 'passkey' && (
        <PasskeyGateModal
          title="Invite Admin"
          subtitle={`Confirm the Admin invitation for ${email}.`}
          actionLabel="Send Invite"
          requireReason={false}
          onCancel={() => setInviteStep('details')}
          onSubmit={({ passkey }) =>
            sendInvite({ name: inviteName.trim(), email, role: 'ADMIN', passkey })
          }
        />
      )}
    </div>
  )
}
