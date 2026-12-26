import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { api, subscribeScope, watchQueue } from '@/services'
import { ApiError } from '@/services/contract'
import type { PendingPhoto } from '@/types'

type Scope = { actor: string; formId: string; requestGen: number }
type Preview = Scope & { version: number; photo: string; photoName: string }
type Update = Scope & { row?: PendingPhoto; name?: string }

export function photoReducer(state: Preview, action: Update): Preview {
  const { actor, formId, requestGen, row, name } = action
  if (!row) return { actor, formId, requestGen, version: -1, photo: '', photoName: '' }
  if (
    actor !== state.actor ||
    formId !== state.formId ||
    requestGen !== state.requestGen ||
    row.formId !== formId ||
    !Number.isSafeInteger(row.version) ||
    row.version <= state.version
  )
    return state
  const photo = row.url ?? row.savedUrl ?? ''
  return {
    ...state,
    version: row.version,
    photo,
    photoName: photo ? (row.url ? name || 'phone_sync.jpg' : 'intake_photo.jpg') : '',
  }
}

export function usePendingPhoto(actor: string, formId: string, editing = false) {
  const generation = useRef(0)
  const scope = useMemo(() => ({ actor, formId, requestGen: 0 }), [actor, formId])
  const active = useRef<Scope | null>(null)
  const writing = useRef<{ scope: Scope; version: number } | null>(null)
  const [state, dispatch] = useReducer(photoReducer, {
    ...scope,
    version: -1,
    photo: '',
    photoName: '',
  })
  const [photoNotice, setPhotoNotice] = useState('')
  const [writingVersion, setWritingVersion] = useState<number>()
  const [syncFailure, setSyncFailure] = useState('')
  const [offline, setOffline] = useState(false)
  const current = () => active.current === scope && Boolean(formId)

  useLayoutEffect(() => {
    scope.requestGen = ++generation.current
    active.current = scope
    dispatch({ ...scope })
    setPhotoNotice('')
    setSyncFailure('')
    setWritingVersion(undefined)
    return () => {
      active.current = null
    }
  }, [scope])

  const sync = async () => {
    if (!current()) return
    const request = { ...scope }
    const row = await api.collector.getPendingPhoto({ formId })
    if (!current() || request.requestGen !== generation.current || row.formId !== formId) return
    // Older servers may omit the atomically paired saved preview.
    if (editing && row.url === null && row.savedUrl === undefined) {
      const fresh = await api.shared.dashboard()
      const item = fresh.items.find((i) => i.id === formId && i.status === 'RECEIVED')
      if (!item || fresh.me.id !== actor) throw Error('Item is no longer editable.')
      row.savedUrl = item.photo
    }
    if (!current() || request.requestGen !== generation.current) return
    dispatch({ ...request, row })
    setSyncFailure('')
  }

  const syncError = (error: unknown) => {
    if (!current()) return
    setSyncFailure((error as Error).message || 'Photo sync failed.')
  }

  useEffect(() => {
    if (!formId) return
    return watchQueue(sync, syncError, subscribeScope({ topic: 'pending-photo', formId }), {
      intervalMs: 2000,
      versioned: true,
      onStateChange: (connected) => setOffline(!connected),
    })
  }, [scope, editing])

  const resync = async (conflict = true) => {
    if (!current()) return
    if (conflict)
      setPhotoNotice('Photo changed on another device. Review the latest preview before saving.')
    setSyncFailure('Refreshing photo…')
    try {
      await sync()
    } catch (error) {
      syncError(error)
    }
  }

  const handlePhotoChange = async (url: string, name: string) => {
    if (
      !current() ||
      (writing.current?.scope === scope && writing.current.version === state.version) ||
      state.version < 0
    )
      return
    const operation = { scope, version: state.version }
    writing.current = operation
    setWritingVersion(state.version)
    setPhotoNotice('')
    const request = { ...scope }
    const input = { formId, expectedVersion: state.version }
    try {
      const row = url
        ? await api.collector.uploadPendingPhoto({ ...input, photo: url })
        : await api.collector.clearPendingPhoto(input)
      if (current()) dispatch({ ...request, row, name })
    } catch (error) {
      if (!current() || writing.current !== operation) return
      if (
        error instanceof ApiError &&
        error.status === 409 &&
        error.code === 'PHOTO_VERSION_CONFLICT'
      )
        await resync()
      else setPhotoNotice((error as Error).message)
    } finally {
      if (writing.current === operation) {
        writing.current = null
        if (current()) setWritingVersion(undefined)
      }
    }
  }
  const ready = state.actor === actor && state.formId === formId && state.version >= 0
  return {
    photo: ready ? state.photo : '',
    photoName: state.photoName,
    photoNotice:
      syncFailure ||
      photoNotice ||
      (offline ? 'Live connection lost. Checking for photo updates.' : ''),
    setPhotoNotice,
    expectedVersion: state.version,
    photoBusy: writingVersion === state.version || !ready || Boolean(syncFailure),
    handlePhotoChange,
    resync,
    current,
  }
}
