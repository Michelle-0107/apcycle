import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { notificationTarget } from '@/lib/notificationTarget'
import { useState } from 'react'
import { Bell, CheckCheck } from 'lucide-react'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { isQueueNotification, midnight, myt } from '@/lib/format'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { Pill } from '@/shared/components/Pill'
import { displayText, notificationMessage } from '@/shared/components/referenceLabels'

export function NotificationsPage({go}: {go: (page: string) => void}) {
  const { data, run, unread, pending } = useWorkspace()
  const [filter, setFilter] = useState<'All' | 'Unread'>('All')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const notifications = data.notifications.filter((n) => !isQueueNotification(n))
  const selected = notifications.find(n => n.id === selectedId)
  const target = selected && notificationTarget(data.me.role, selected)
  const list = notifications.filter((n) => filter === 'All' || !n.read)
  const todayKey = midnight(useAuthoritativeNow())

  return (
    <div className="max-w-[820px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
          Notifications
        </h1>
        <button
          type="button"
          disabled={!unread || data.me.status !== 'ACTIVE' || pending}
          onClick={() => run(api.shared.read, 'All notifications marked as read')}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[12.5px] font-semibold text-[#334155]"
        >
          <CheckCheck className="w-4 h-4 text-[#1D4ED8]" />
          Mark all as read
        </button>
      </div>

      <div className="inline-flex items-center gap-1 bg-slate-100/90 p-1 rounded-lg">
        {(['All', 'Unread'] as const).map((f) => {
          const count = f === 'All' ? notifications.length : unread
          return (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-semibold transition-all ${
                filter === f
                  ? 'bg-white text-[#1D4ED8] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {f}
              <span className="px-1.5 rounded-full bg-slate-200/80 text-[11px] font-bold tabular-nums text-slate-700">
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {list.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200/90 py-12 text-center text-[13px] text-slate-500">
          No notifications match this filter.
        </div>
      ) : (
        (['Today', 'Earlier'] as const).map((label) => {
          const group = list.filter((n) => (midnight(Date.parse(n.at)) === todayKey) === (label === 'Today'))
          if (!group.length) return null
          return (
            <section key={label} className="space-y-2">
              <h2 className="text-[11.5px] font-bold uppercase tracking-wider text-slate-500">
                {label}
              </h2>
              <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white divide-y divide-slate-100 shadow-[0_1px_3px_rgba(15,30,54,0.04)]">
                {group.map((n) => {
                  return (
                    <button
                      key={n.id}
                      type="button"
                      disabled={pending && !n.read}
                      onClick={() => {
                        setSelectedId(n.id)
                        if (!n.read && data.me.status === 'ACTIVE') void run(() => api.shared.read({ id: n.id }), '')
                      }}
                      className={`w-full text-left flex gap-3 px-4 py-3.5 hover:bg-slate-50/75 transition-colors ${
                        !n.read ? 'border-l-[3px] border-l-[#1D4ED8] bg-blue-50/30' : ''
                      }`}
                    >
                      <div className="w-9 h-9 shrink-0 rounded-lg bg-blue-50 text-[#1D4ED8] flex items-center justify-center mt-0.5">
                        <Bell className="w-4 h-4" />
                        {!n.read && <span className="sr-only">Unread</span>}
                      </div>
                      <div className="grow min-w-0">
                        <div className="flex flex-wrap justify-between gap-2">
                          <span
                            className={`text-[13px] ${
                              !n.read ? 'font-bold text-[#0F172A]' : 'font-semibold text-slate-700'
                            }`}
                          >
                            {displayText(n.title, data)}
                          </span>
                          <span className="text-[11.5px] text-slate-500 tabular-nums">
                            {myt(n.at)}
                          </span>
                        </div>
                        {n.message !== n.title && (
                          <p className="mt-0.5 text-[12.5px] text-[#64748B] truncate">
                            {notificationMessage(n, data)}
                          </p>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            </section>
          )
        })
      )}

      {selected && (
        <CenteredModal
          title={displayText(selected.title, data)}
          subtitle={`${myt(selected.at)} MYT`}
          headerBadge={<Pill tone={selected.read ? 'slate' : 'blue'}>{selected.read ? 'Read' : 'New'}</Pill>}
          onRequestClose={() => setSelectedId(null)}
          footer={
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="w-full h-10 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-[13.5px] text-[#334155]"
            >
              Close
            </button>
          }
        >
          <p className="text-[13.5px] text-[#334155] leading-relaxed">{notificationMessage(selected, data)}</p>
          {target && <button type="button" className="text-blue-700 underline" onClick={() => go(target.page)}>Open {target.page}</button>}
        </CenteredModal>
      )}
    </div>
  )
}
