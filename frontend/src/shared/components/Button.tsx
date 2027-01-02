import React, { type ReactNode } from 'react'

const VARIANT_CLASSES: Record<'primary' | 'secondary' | 'ghost' | 'danger', string> = {
  primary: 'button--primary text-[#fff] bg-[var(--primary)] hover:bg-[var(--primary-hover)] shadow-none hover:transform-none transition-[background-color,color] duration-200',
  secondary: 'button--secondary bg-[#fff] hover:bg-[var(--bench)]',
  ghost: 'button--ghost bg-transparent hover:bg-[#F1F5F9]',
  danger: 'button--danger bg-[var(--signal)] text-[#fff]',
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'button--sm min-h-[34px] py-1.5 whitespace-nowrap px-3 text-[14px]',
  md: 'button--md whitespace-normal min-h-11 lg:min-h-[42px] py-2.5 lg:py-2 px-4 text-[13px]',
  lg: 'button--lg whitespace-normal min-h-12 py-2.5 px-[22px] text-[15px]',
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading,
  full,
  icon,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  full?: boolean
  icon?: ReactNode
}) {
  return (
    <button
      className={`button border border-transparent inline-flex items-center justify-center gap-2 leading-snug text-center [&>svg]:shrink-0 rounded-[var(--r-control)] font-semibold disabled:!bg-[#F1F5F9] disabled:!text-[#94A3B8] disabled:!border disabled:!border-[#E2E8F0] disabled:!shadow-none disabled:!opacity-100 disabled:!cursor-not-allowed disabled:!transform-none disabled:[&_svg]:!text-[#94A3B8] ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${full ? 'button--full w-full' : ''} ${className}`}
      {...props}
    >
      {loading ? <span className="spinner" /> : icon}
      {children}
    </button>
  )
}
