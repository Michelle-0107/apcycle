import { Check, Copy } from 'lucide-react'
import { useState } from 'react'

function fallbackCopy(text: string): boolean {
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.focus()
    el.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(el)
    return ok
  } catch {
    return false
  }
}

export function CopyIdButton({
  id,
  value,
  label,
  onCopied,
  compact,
  className = '',
}: {
  id?: string
  value?: string
  label?: string
  onCopied?: (msg: string, tone?: 'info' | 'error') => void
  compact?: boolean
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  const target = value ?? id ?? ''
  const isCompact = compact ?? (value !== undefined && id === undefined)

  const handleCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    let ok = false
    try {
      await navigator.clipboard.writeText(String(target))
      ok = true
    } catch {
      ok = fallbackCopy(String(target))
    }
    if (ok) {
      setCopied(true)
      onCopied?.(`${label || 'ID'} copied`, 'info')
      window.setTimeout(() => setCopied(false), 1200)
    } else {
      onCopied?.('Unable to copy text', 'error')
    }
  }

  if (isCompact) {
    return (
      <button
        type="button"
        onClick={handleCopy}
        title={copied ? 'Copied' : `Copy ${label || target}`}
        aria-label={`Copy ${label || target}`}
        className={`inline-flex items-center justify-center w-6 h-6 ap-copy rounded-md transition shrink-0 ${
          copied
            ? 'bg-emerald-50 text-emerald-600'
            : 'text-slate-500 hover:text-[#1D4ED8] hover:bg-blue-50'
        } ${className}`}
      >
        {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? 'Copied' : `Copy ${label || target}`}
      className={`inline-flex items-center gap-1.5 border-0 bg-transparent p-0 font-mono text-xs font-bold text-[#1D4ED8] hover:text-[#1E40AF] tabular-nums transition-colors ${className}`}
    >
      <span>{target}</span>
      {copied ? (
        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
      ) : (
        <Copy className="w-3 h-3 ap-copy shrink-0" />
      )}
    </button>
  )
}
