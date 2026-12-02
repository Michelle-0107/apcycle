

export function Tabs({ tabs, active, onChange }: { tabs: string[]; active: string; onChange: (tab: string) => void }) {
  return (
    <div className="tabs flex gap-[3px] border-b border-[var(--border)] overflow-x-auto flex-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((tab) => {
        const isActive = active === tab
        return (
          <button
            key={tab}
            type="button"
            className={`h-[41px] px-[14px] flex-none border-0 border-b-2 border-solid bg-transparent text-[14px] whitespace-nowrap cursor-pointer ${isActive ? 'active font-semibold text-[#3865B3] border-b-[var(--primary)]' : 'border-b-transparent text-[var(--muted)]'}`}
            onClick={() => onChange(tab)}
          >
            {tab}
          </button>
        )
      })}
    </div>
  )
}
