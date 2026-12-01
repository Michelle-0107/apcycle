import { useState } from 'react'
import { Modal } from '@/shared/components/Modal'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'

const guideSections = [
  ['Monitor campus operations', 'Use Dashboard and Environmental Impact to review collection volume, recovery outcomes and environmental metrics.'],
  ['Manage users and staff', 'Create and edit accounts, assign roles and deactivate access when necessary.'],
  ['Manage collection booths', 'Configure booth locations, operating schedules and QR access.'],
  ['Manage recycling batches', 'Review recyclable items, schedule pickup, confirm handover and record recycling proof.'],
  ['Configure rewards and reports', 'Maintain point rules, tiers, catalogue stock and redemptions. Generate and export operational reports.'],
]
export function AdminGuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Modal open={open} title="Admin guide" onClose={onClose} actions={<Button onClick={onClose}>Got it</Button>}>
    <div className="admin-guide-content">
      <p>Quick reference for managing the APCycle system.</p>
      {guideSections.map(([title, description], i) => <div className="admin-guide-row" key={title}>
        <span>{String(i + 1).padStart(2, '0')}</span><div><h3>{title}</h3><p>{description}</p></div>
      </div>)}
      <p className="admin-guide-note">Keep account changes and recycling records accurate for the audit trail.</p>
    </div>
  </Modal>
}

const notificationOptions = [
  ['operational', 'Operational alerts', 'Booth activity, pending assessments and overdue repairs.'],
  ['recycling', 'Recycling batch updates', 'Pickup schedules, handovers and completion updates.'],
  ['rewards', 'Reward and redemption alerts', 'New reward redemptions and low catalogue stock.'],
] as const
const defaults = { systemName: 'APCycle', timezone: 'Asia/Kuala_Lumpur', operational: true, recycling: true, rewards: true }
type Settings = typeof defaults
const storageKey = 'apcycle.admin.settings.v1'
function readSettings(): Settings {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '{}')
    return {
      systemName: typeof stored.systemName === 'string' ? stored.systemName : defaults.systemName,
      timezone: defaults.timezone,
      operational: typeof stored.operational === 'boolean' ? stored.operational : true,
      recycling: typeof stored.recycling === 'boolean' ? stored.recycling : true,
      rewards: typeof stored.rewards === 'boolean' ? stored.rewards : true,
    }
  } catch { return { ...defaults } }
}
// Front-end preferences only. Integration with server notification delivery is intentionally left to the backend.
export function AdminSettingsModal({ onClose, notify }: { onClose: () => void; notify: (message: string) => void }) {
  const [draft, setDraft] = useState<Settings>(readSettings)
  const [error, setError] = useState('')
  function save() {
    if (!draft.systemName.trim()) { setError('Enter a system name.'); return }
    try { localStorage.setItem(storageKey, JSON.stringify({ ...draft, systemName: draft.systemName.trim() })) }
    catch { setError('Settings could not be saved in this browser.'); return }
    onClose(); notify('Local preferences saved')
  }
  return <Modal open title="System settings" onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save}>Save changes</Button></>}>
    <div className="admin-settings-content">
      <p>Manage application preferences and administrative notifications.</p>
      <h3>General</h3>
      <Field label="System name" value={draft.systemName} onChange={e => { setDraft({ ...draft, systemName: e.target.value }); setError('') }} error={error} />
      <label className="field"><span className="text-[14px] font-semibold">Time zone</span><select className="input" value={draft.timezone} onChange={e => setDraft({ ...draft, timezone: e.target.value })}><option value="Asia/Kuala_Lumpur">Asia/Kuala_Lumpur (UTC+08:00)</option></select></label>
      <hr/><h3>Notifications</h3>
      {notificationOptions.map(([key, title, description]) => <div className="admin-setting-row" key={key}>
        <div><strong>{title}</strong><small>{description}</small></div>
        <button type="button" role="switch" aria-label={title} aria-checked={draft[key]} className="admin-setting-switch" onClick={() => setDraft(previous => ({ ...previous, [key]: !previous[key] }))}/>
      </div>)}
    </div>
  </Modal>
}
