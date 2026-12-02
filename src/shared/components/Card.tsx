import { type ReactNode } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card rounded-[var(--r-panel)] border border-[var(--border)] shadow-[0_4px_18px_rgba(37,52,75,0.035)] ${className}`}>{children}</section>
}
