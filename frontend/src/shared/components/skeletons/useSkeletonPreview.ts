import { useEffect, useState } from 'react'

function isSkeletonPreviewActive(): boolean {
  if (!import.meta.env.DEV || typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('skeleton') === '1'
}

/**
 * Dev-only helper to preview loading skeletons via `?skeleton=1`.
 * Always returns `false` in production builds.
 */
export function useSkeletonPreview(): boolean {
  const [active, setActive] = useState(isSkeletonPreviewActive)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const sync = () => setActive(isSkeletonPreviewActive())
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  return active
}
