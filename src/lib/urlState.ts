export function readUrlParam(key: string): string | null {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get(key)
}

export function getUrlPathname(): string {
  if (typeof window === 'undefined') return ''
  return window.location.pathname.replace(/\/+$/, '')
}

/**
 * Updates only the specified query parameters while preserving unrelated params
 * (such as `?skeleton=1` or `?loginTheme=v2`). SSR-safe.
 */
export function updateUrlParams(
  patch: Record<string, string | null | undefined>,
  mode: 'push' | 'replace' = 'push',
): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if ('view' in patch && /^\/(reset-password|reset|verify-email|verify|activate|invite)\/?$/i.test(url.pathname))
    url.pathname = '/'
  for (const [key, value] of Object.entries(patch)) {
    if (value == null || value === '') {
      url.searchParams.delete(key)
    } else {
      url.searchParams.set(key, value)
    }
  }
  const next = `${url.pathname}${url.search}${url.hash}`
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (next === current) return
  if (mode === 'replace') {
    window.history.replaceState(window.history.state, '', next)
  } else {
    window.history.pushState(window.history.state, '', next)
  }
}
