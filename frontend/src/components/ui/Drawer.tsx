import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useAnimatedPresence } from './useAnimatedPresence'

type DrawerProps = {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  width?: 'md' | 'lg'
  footer?: ReactNode
  children: ReactNode
}

export function Drawer({
  open,
  title,
  subtitle,
  onClose,
  width = 'md',
  footer,
  children,
}: DrawerProps) {
  const titleId = useId()
  const drawerRef = useRef<HTMLElement>(null)
  const pointerDownOnBackdropRef = useRef(false)
  const onCloseRef = useRef(onClose)
  const { rendered, exiting } = useAnimatedPresence(open, 185)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    drawerRef.current?.focus({ preventScroll: true })
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      previousFocus?.focus({ preventScroll: true })
    }
  }, [open])

  if (!rendered) return null

  return (
    <div
      className={`v2-drawer-backdrop${exiting ? ' is-exiting' : ''}`}
      role="presentation"
      onPointerDown={(event) => {
        pointerDownOnBackdropRef.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && pointerDownOnBackdropRef.current) {
          onClose()
        }
        pointerDownOnBackdropRef.current = false
      }}
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        className={`v2-drawer v2-drawer-${width}${exiting ? ' is-exiting' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="v2-drawer-header">
          <div className="v2-drawer-title-group">
            <h3 id={titleId}>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            className="v2-btn v2-btn-icon v2-btn-ghost"
            type="button"
            aria-label="Đóng ngăn chi tiết"
            title="Đóng (Esc)"
            onClick={onClose}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="v2-drawer-body">{children}</div>
        {footer && <div className="v2-drawer-footer">{footer}</div>}
      </aside>
    </div>
  )
}
