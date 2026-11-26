import React, { type ReactNode } from 'react'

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
    <button className={`button button--${variant} button--${size} ${full ? 'button--full' : ''} ${className}`} {...props}>
      {loading ? <span className="spinner" /> : icon}
      {children}
    </button>
  )
}
