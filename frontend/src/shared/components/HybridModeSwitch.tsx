import { hybridDemo, switchHybridMode } from '@/lib/dataMode'

export function HybridModeSwitch({ workspace, retry }: { workspace: boolean; retry?: () => void }) {
  return (
    <div className={workspace
      ? 'fixed right-3 bottom-[calc(80px+env(safe-area-inset-bottom))] lg:bottom-4 z-30 print:hidden'
      : 'flex items-center justify-end gap-3 bg-slate-100 px-3 py-1 text-sm text-slate-800 print:hidden'}>
      {retry && (
        <>
          <span role="status">API session unavailable</span>
          <button type="button" className="border-0 bg-transparent text-blue-800 underline" onClick={retry}>
            Retry
          </button>
        </>
      )}
      <button
        type="button"
        role="switch"
        aria-label="Use demo data"
        aria-checked={hybridDemo}
        onClick={switchHybridMode}
        className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-solid border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
      >
        <span className={hybridDemo ? 'size-2 rounded-full bg-amber-500' : 'size-2 rounded-full bg-emerald-600'} />
        {hybridDemo ? 'Demo ON' : 'Demo OFF'}
      </button>
    </div>
  )
}
