export type EmptyStateKind =
  | 'classes'
  | 'assignments'
  | 'notifications'
  | 'materials'
  | 'schedule'
  | 'search'

function EmptyIllustration({ kind }: { kind: EmptyStateKind }) {
  switch (kind) {
    case 'classes':
      return (
        <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="10" y="14" width="44" height="30" rx="6" stroke="currentColor" strokeWidth="2" />
          <path d="M20 50h24M32 44v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M22 25h20M22 32h13" stroke="var(--brand-primary)" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case 'assignments':
      return (
        <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="15" y="10" width="34" height="44" rx="6" stroke="currentColor" strokeWidth="2" />
          <path d="M24 23h16M24 31h16M24 39h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="45" cy="45" r="8" fill="var(--surface)" stroke="var(--brand-primary)" strokeWidth="2" />
          <path d="M42 45l2 2 4-4" stroke="var(--brand-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'notifications':
      return (
        <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path d="M20 38V28a12 12 0 1 1 24 0v10l4 5H16l4-5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M27 47a5 5 0 0 0 10 0" stroke="var(--brand-primary)" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case 'materials':
      return (
        <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path d="M14 17a5 5 0 0 1 5-5h11l5 5h10a5 5 0 0 1 5 5v25a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V17Z" stroke="currentColor" strokeWidth="2" />
          <path d="M23 31h18M23 38h12" stroke="var(--brand-primary)" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case 'schedule':
      return (
        <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="12" y="16" width="40" height="36" rx="6" stroke="currentColor" strokeWidth="2" />
          <path d="M12 26h40M22 11v8M42 11v8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="25" cy="36" r="2.5" fill="var(--brand-primary)" />
          <circle cx="35" cy="36" r="2.5" fill="currentColor" opacity="0.35" />
          <circle cx="25" cy="44" r="2.5" fill="currentColor" opacity="0.35" />
        </svg>
      )
    default:
      return (
        <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="29" cy="29" r="14" stroke="currentColor" strokeWidth="2" />
          <path d="M39.5 39.5L51 51" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M24 29h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
        </svg>
      )
  }
}

export function EmptyState({
  kind = 'search',
  title,
  description,
  compact = false,
}: {
  kind?: EmptyStateKind
  title: string
  description?: string
  compact?: boolean
}) {
  return (
    <div className={`v2-empty-state${compact ? ' is-compact' : ''}`}>
      <span className="v2-empty-illustration">
        <EmptyIllustration kind={kind} />
      </span>
      <strong className="v2-empty-title">{title}</strong>
      {description && <p className="v2-empty-desc">{description}</p>}
    </div>
  )
}
