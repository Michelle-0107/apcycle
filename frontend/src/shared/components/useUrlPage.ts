import { useCallback, useEffect, useState } from 'react'
import { readUrlParam, updateUrlParams } from '@/lib/urlState'

/**
 * Stores the active role page in the `?page=` query param so refreshing
 * or using browser Back/Forward keeps the user on the current page.
 */
export function useUrlPage(defaultPage: string): [string, (next: string) => void] {
  const [page, setPage] = useState<string>(() => readUrlParam('page') || defaultPage)

  useEffect(() => {
    const sync = () => setPage(readUrlParam('page') || defaultPage)
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [defaultPage])

  const set = useCallback(
    (next: string) => {
      setPage(next)
      updateUrlParams({ page: next === defaultPage ? null : next }, 'push')
    },
    [defaultPage],
  )

  return [page, set]
}
