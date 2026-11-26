import { useState } from 'react'
import { useAppState } from '../../../state/AppContext'
import type { NotificationType } from '../../../data/types'
import { timeAgo } from '../../../lib/format'
import {
  AlertTriangle,
  Bell,
  Gift,
  Users,
  Wrench,
} from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { PageHeading } from '../../../shared/components/PageHeading'
import { Tabs } from '../../../shared/components/Tabs'

export const NOTIFICATION_ICONS: Record<NotificationType, typeof Bell> = { items: Wrench, queue: Users, rewards: Gift }

export function NotificationsScreen() {
  const { data, markAllNotificationsRead, markNotificationRead } = useAppState()
  const [filter, setFilter] = useState('All')
  const list = data.notifications.filter((n) => filter === 'All' || n.type === filter.toLowerCase())
  return <>
    <PageHeading title="Notifications" description="Everything that's happened with your items, queue and rewards." action={<Button variant="ghost" onClick={() => markAllNotificationsRead()}>Mark all as read</Button>} />
    <Tabs tabs={['All', 'Items', 'Queue', 'Rewards']} active={filter} onChange={setFilter} />
    <Card className="notification-page">
      {list.map((n) => {
        const Icon = n.severity === 'warning' ? AlertTriangle : NOTIFICATION_ICONS[n.type]
        return <div className={n.read ? '' : 'unread'} key={n.id} onClick={() => { if (!n.read) markNotificationRead(n.id) }}><span className={`notification-type ${n.type}`}><Icon /></span><p><strong>{n.title}</strong><span>{n.body}</span><small>{timeAgo(n.createdAt)}</small></p>{!n.read && <i />}</div>
      })}
      {!list.length && <div className="empty-state"><Bell size={28} /><strong>You’re all caught up</strong><span>New updates will appear here.</span></div>}
    </Card>
  </>
}
