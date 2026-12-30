import { updateUrlParams } from './urlState'

const preference = 'apcycle.hybrid.demoEnabled'

function readDemoPreference() {
  try {
    return localStorage.getItem(preference) !== 'false'
  } catch {
    return true
  }
}

// Keep one provider per document, including while another tab is switching.
export const hybridDemo = import.meta.env.VITE_DATA_MODE === 'hybrid' && readDemoPreference()

function reloadProvider() {
  updateUrlParams({ view: null, action: null, page: null, email: null, token: null, code: null }, 'replace')
  window.location.reload()
}

export function switchHybridMode() {
  if (import.meta.env.VITE_DATA_MODE !== 'hybrid') return
  try {
    localStorage.setItem(preference, String(!hybridDemo))
  } catch {
    window.alert('Unable to save the demo setting. Allow browser storage and try again.')
    return
  }
  reloadProvider()
}

export function syncHybridTabs() {
  const sync = () => {
    if (readDemoPreference() !== hybridDemo) reloadProvider()
  }
  window.addEventListener('storage', (event) => {
    if (event.key === preference || event.key === null) sync()
  })
  window.addEventListener('pageshow', sync)
}
