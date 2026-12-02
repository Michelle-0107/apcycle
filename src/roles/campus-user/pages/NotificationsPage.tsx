import { useState } from 'react'
import { useAppState } from '@/state/AppContext'
import type { NotificationType } from '@/types'
import { timeAgo } from '@/lib/format'
import {
  AlertTriangle,
  Bell,
  Gift,
  Users,
  Wrench,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { PageHeading } from '@/shared/components/PageHeading'
import { Tabs } from '@/shared/components/Tabs'

export const NOTIFICATION_ICONS: Record<NotificationType, typeof Bell> = { items: Wrench, queue: Users, rewards: Gift }

export function NotificationsScreen() {
  const { data, markAllNotificationsRead, markNotificationRead } = useAppState()
  const [filter, setFilter] = useState('All')
  const list = data.notifications.filter((n) => filter === 'All' || n.type === filter.toLowerCase())
  const typeTone: Record<NotificationType, string> = {
    items: 'text-[#1E40AF] bg-[#EEF2F7]',
    queue: 'text-[var(--accent)] bg-[#e3f5f3]',
    rewards: 'text-[var(--primary)] bg-[var(--primary-light)]',
  }
  return <>
    <PageHeading title="Notifications" description="Everything that's happened with your items, queue and rewards." action={<Button variant="ghost" onClick={() => markAllNotificationsRead()}>Mark all as read</Button>} />
    <Tabs tabs={['All', 'Items', 'Queue', 'Rewards']} active={filter} onChange={setFilter} />
    <Card className="notification-page mt-[17px] overflow-hidden [&>div]:min-h-[82px] [&>div]:py-[14px] [&>div]:px-[18px] [&>div]:flex [&>div]:items-start [&>div]:gap-[13px] [&>div]:border-b [&>div]:border-[var(--border)] [&>div:last-child]:border-b-0 [&>div]:relative max-[767px]:[&>div]:py-[14px] max-[767px]:[&>div]:px-4 max-[767px]:[&>div]:min-h-0 [&_p]:m-0 [&_p]:flex [&_p]:flex-col [&_p]:gap-[5px] [&_p]:pr-5 [&_strong]:text-[14px] [&_p_span]:text-[var(--muted)] [&_p_span]:text-[13px] [&_small]:text-[#64748B] [&_small]:text-[13px]">
      {list.map((n) => {
        const Icon = n.severity === 'warning' ? AlertTriangle : NOTIFICATION_ICONS[n.type]
        return <div className={n.read ? 'cursor-default' : 'unread cursor-pointer bg-[#f9fcf9]'} key={n.id} onClick={() => { if (!n.read) markNotificationRead(n.id) }}><span className={`notification-type ${n.type} w-[39px] h-[39px] flex-none grid place-items-center rounded-[9px] [&_svg]:w-[18px] ${typeTone[n.type]}`}><Icon /></span><p><strong>{n.title}</strong><span>{n.body}</span><small>{timeAgo(n.createdAt)}</small></p>{!n.read && <i className="w-[7px] h-[7px] rounded-full bg-[var(--primary)] absolute right-[17px] top-5" />}</div>
      })}
      {!list.length && <div className="empty-state"><Bell size={28} /><strong>You’re all caught up</strong><span>New updates will appear here.</span></div>}
    </Card>
  </>
}
