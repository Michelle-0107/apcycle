

export function StatusBadge({ children }: { children: string }) {
  const key = children.toLowerCase().replaceAll(' ', '-')
  return <span className={`status status--${key}`}>{children}</span>
}
