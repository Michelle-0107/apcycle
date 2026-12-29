import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

export interface BoundedSelectOption {
  value: string
  label: string
}

export interface BoundedSelectProps {
  id?: string
  ariaLabel?: string
  listboxLabel?: string
  value: string
  options: readonly BoundedSelectOption[]
  placeholder?: string
  disabled?: boolean
  onChange: (value: string) => void
  triggerClassName?: string
  leadingIcon?: ReactNode
  compact?: boolean
  minMenuWidth?: number
}

interface PopoverPos {
  left: number
  width: number
  top?: number
  bottom?: number
  maxHeight: number
}

export function BoundedSelect({
  id,
  ariaLabel,
  listboxLabel = 'Options',
  value,
  options,
  placeholder = 'Select...',
  disabled = false,
  onChange,
  triggerClassName = '',
  leadingIcon,
  compact = false,
  minMenuWidth = 0,
}: BoundedSelectProps) {
  const autoId = useId()
  const triggerId = id ?? autoId
  const listboxId = `${triggerId}-listbox`

  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])

  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<PopoverPos | null>(null)
  const [activeIndex, setActiveIndex] = useState(-1)

  const selectedIndex = options.findIndex((o) => o.value === value)
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined

  const closePopover = useCallback((restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus({ preventScroll: true })
      })
    }
  }, [])

  const openPicker = useCallback(() => {
    if (disabled) return
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)
    setOpen(true)
  }, [disabled, selectedIndex])

  const selectOption = useCallback(
    (nextValue: string) => {
      onChange(nextValue)
      closePopover(true)
    },
    [onChange, closePopover],
  )

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const compact = window.innerWidth < 768
    const edgeMargin = 8
    const gap = 6
    const topSafe = compact ? 64 : 12
    const bottomSafe = compact ? 76 : 12

    if (rect.bottom < topSafe || rect.top > window.innerHeight - bottomSafe) {
      setOpen(false)
      return
    }

    const maxPopoverHeight = compact ? 240 : 280
    const spaceBelow = window.innerHeight - rect.bottom - bottomSafe - gap
    const spaceAbove = rect.top - topSafe - gap
    const flipUp = spaceBelow < 150 && spaceAbove > spaceBelow
    const maxHeight = Math.max(
      96,
      Math.min(maxPopoverHeight, flipUp ? spaceAbove : spaceBelow),
    )

    const width = Math.min(Math.max(rect.width, minMenuWidth), window.innerWidth - edgeMargin * 2)
    const left = Math.max(
      edgeMargin,
      Math.min(rect.left, window.innerWidth - width - edgeMargin),
    )

    setPos(
      flipUp
        ? {
            left,
            width,
            bottom: window.innerHeight - rect.top + gap,
            maxHeight,
          }
        : {
            left,
            width,
            top: rect.bottom + gap,
            maxHeight,
          },
    )
  }, [minMenuWidth])

  // Keep anchored popover positioned cleanly on open, resize, and external scroll.
  useLayoutEffect(() => {
    if (!open) return
    if (disabled) {
      setOpen(false)
      return
    }
    updatePosition()

    const onResize = () => updatePosition()
    const onScroll = (event: Event) => {
      const target = event.target
      if (target instanceof Node && popoverRef.current?.contains(target)) return
      const trigger = triggerRef.current
      if (target instanceof HTMLElement && trigger && target.contains(trigger)) {
        const bounds = target.getBoundingClientRect()
        const rect = trigger.getBoundingClientRect()
        if (rect.bottom <= bounds.top || rect.top >= bounds.bottom) {
          setOpen(false)
          return
        }
      }
      updatePosition()
    }

    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, disabled, updatePosition])

  // Outside-click / tap and keyboard navigation.
  useEffect(() => {
    if (!open) return

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false)
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        closePopover(true)
      } else if (e.key === 'Tab') {
        setOpen(false)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIndex((prev) => (options.length ? (prev + 1) % options.length : -1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIndex((prev) =>
          options.length ? (prev - 1 + options.length) % options.length : -1,
        )
      } else if (e.key === 'Home') {
        e.preventDefault()
        if (options.length) setActiveIndex(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        if (options.length) setActiveIndex(options.length - 1)
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (activeIndex >= 0 && options[activeIndex]) {
          e.preventDefault()
          selectOption(options[activeIndex].value)
        }
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    // Handle Escape before a containing drawer or modal dismisses itself.
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open, activeIndex, options, closePopover, selectOption])

  // Keep highlighted option visible inside the scrollable listbox.
  useEffect(() => {
    if (!open || activeIndex < 0) return
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex])

  const handleTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled || e.defaultPrevented) return
    if (
      !open &&
      (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ')
    ) {
      e.preventDefault()
      openPicker()
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => (open ? closePopover(false) : openPicker())}
        onKeyDown={handleTriggerKeyDown}
        className={`relative min-w-0 pl-3 pr-8 rounded-lg border text-left flex items-center justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/25 focus-visible:border-[#1D4ED8] disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed ${
          compact
            ? 'h-9 max-w-full text-[12px]'
            : `w-full h-10 border-slate-300 bg-white text-[13px] ${selectedOption ? 'text-[#0F172A]' : 'text-slate-500'}`
        } ${triggerClassName}`}
      >
        {leadingIcon && <span aria-hidden="true" className="mr-2 flex shrink-0 text-slate-500">{leadingIcon}</span>}
        <span className="min-w-0 flex-1 truncate">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && pos &&
        createPortal(
          <div
            ref={popoverRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel ?? listboxLabel}
            style={{
              position: 'fixed',
              left: pos.left,
              width: pos.width,
              top: pos.top,
              bottom: pos.bottom,
              maxHeight: pos.maxHeight,
            }}
            className="apcycle-app z-[70] overflow-x-hidden overflow-y-auto overscroll-contain ap-scroll rounded-xl border border-slate-200 bg-white py-1 shadow-xl text-sm text-[#0F172A] ap-pop-in"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value
              const isActive = idx === activeIndex
              return (
                <button
                  key={opt.value}
                  ref={(el) => {
                    optionRefs.current[idx] = el
                  }}
                  type="button"
                  role="option"
                  value={opt.value}
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectOption(opt.value)}
                  className={`w-full min-h-[42px] px-3.5 py-2.5 text-left text-[13px] leading-snug flex items-center justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-blue-50 text-[#1D4ED8] font-semibold'
                      : isActive
                        ? 'bg-slate-100 text-[#0F172A]'
                        : 'text-[#0F172A] hover:bg-slate-50 active:bg-slate-100'
                  }`}
                >
                  <span className="min-w-0 flex-1 whitespace-normal break-words">{opt.label}</span>
                  {isSelected && <Check aria-hidden="true" className="w-4 h-4 shrink-0 text-[#1D4ED8]" />}
                </button>
              )
            })}
          </div>,
          document.body,
        )}
    </>
  )
}
