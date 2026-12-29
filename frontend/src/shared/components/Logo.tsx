export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <div
      className={`logo flex items-center gap-[10px] text-[21px] font-extrabold leading-none tracking-[-0.02em] ${
        light ? 'logo--light text-[#fff]' : 'text-[var(--solder)]'
      }`}
    >
      <img
        className="logo-mark block w-9 h-9 flex-none rounded-[8px] object-contain"
        src={`${import.meta.env.BASE_URL}images/apcycle-logo.png`}
        alt=""
        aria-hidden="true"
      />
      {!compact && <span className="inline-flex items-center leading-none">APCycle</span>}
    </div>
  )
}
