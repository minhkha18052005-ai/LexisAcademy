import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  getSearchTargetPage,
  searchGlobally,
  searchResultTypeLabel,
  type GlobalSearchPage,
  type GlobalSearchRole,
} from './globalSearchData'
import { BookIcon, ClassIcon, UserIcon } from './components/ui/Icons'
import type { PortalFeature, PortalPage } from './portalFeatures'

type Props = {
  accessToken: string
  role: GlobalSearchRole
  features?: readonly PortalFeature[]
  onNavigate: (page: PortalPage) => void
}

function normalizeVietnamese(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim()
}

function isEditableTarget(target: EventTarget | null) {
  return target instanceof HTMLElement && (
    target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  )
}

export default function GlobalSearch({ accessToken, role, features = [], onNavigate }: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [results, setResults] = useState<GlobalSearchPage | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [retryKey, setRetryKey] = useState(0)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const wasOpenRef = useRef(false)
  const normalizedQuery = query.trim()
  const normSearch = normalizeVietnamese(normalizedQuery)
  const matchedFeatures = normSearch.length >= 1
    ? features
        .filter((f) => {
          const hay = normalizeVietnamese(`${f.title} ${f.description} ${f.group} ${f.page}`)
          return hay.includes(normSearch)
        })
        .slice(0, 6)
    : []

  useEffect(() => {
    const openSearch = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !isEditableTarget(event.target)) {
        event.preventDefault()
        setIsOpen(true)
      }
    }
    window.addEventListener('keydown', openSearch)
    return () => window.removeEventListener('keydown', openSearch)
  }, [])

  useEffect(() => {
    if (!isOpen) {
      if (wasOpenRef.current) triggerRef.current?.focus()
      wasOpenRef.current = false
      return
    }

    wasOpenRef.current = true
    inputRef.current?.focus()
    const previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleDialogKeys = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setIsOpen(false)
        return
      }
      if (event.key !== 'Tab') return
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable?.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', handleDialogKeys)
    return () => {
      window.removeEventListener('keydown', handleDialogKeys)
      document.body.style.overflow = previousBodyOverflow
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    if (normalizedQuery.length < 2) {
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setIsLoading(true)
      setError('')
      searchGlobally(accessToken, normalizedQuery, page, 8, controller.signal)
        .then(setResults)
        .catch((caughtError: unknown) => {
          if (caughtError instanceof DOMException && caughtError.name === 'AbortError') return
          setError(caughtError instanceof Error ? caughtError.message : 'Không thể tìm kiếm dữ liệu')
          setResults(null)
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoading(false)
        })
    }, 220)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [accessToken, isOpen, normalizedQuery, page, retryKey])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (normalizedQuery.length >= 2) {
      setPage(1)
      setRetryKey((current) => current + 1)
    }
  }

  function handleDialogKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      setIsOpen(false)
    }
  }

  function openTarget(pageToOpen: PortalPage) {
    setIsOpen(false)
    onNavigate(pageToOpen)
  }

  return (
    <>
      <button
        ref={triggerRef}
        className="global-search-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-label="Tìm kiếm toàn hệ thống (Ctrl+K)"
        onClick={() => setIsOpen(true)}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" />
        </svg>
        <span>Tìm kiếm</span>
        <kbd>Ctrl K</kbd>
      </button>

      {isOpen && createPortal((
        <div
          className="global-search-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsOpen(false)
          }}
        >
          <section
            ref={dialogRef}
            className="global-search-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="global-search-title"
            onKeyDown={handleDialogKeyDown}
          >
            <div className="global-search-heading">
              <div>
                <p className="eyebrow">TÌM KIẾM THEO QUYỀN TRUY CẬP</p>
                <h2 id="global-search-title">Tìm kiếm toàn hệ thống</h2>
              </div>
              <button className="global-search-close" type="button" aria-label="Đóng tìm kiếm" onClick={() => setIsOpen(false)}>
                ×
              </button>
            </div>

            <form className="global-search-form" onSubmit={handleSubmit}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" />
              </svg>
              <input
                ref={inputRef}
                autoComplete="off"
                type="search"
                value={query}
                maxLength={100}
                placeholder="Tên, mã lớp, khóa học hoặc học viên…"
                aria-label="Nội dung tìm kiếm"
                onChange={(event) => {
                  const value = event.target.value
                  setQuery(value)
                  setPage(1)
                  if (value.trim().length < 2) {
                    setResults(null)
                    setError('')
                    setIsLoading(false)
                  }
                }}
              />
              {query && <button type="button" onClick={() => { setQuery(''); setPage(1); setResults(null); setError(''); setIsLoading(false); inputRef.current?.focus() }}>Xóa</button>}
            </form>

            <div className="global-search-results" aria-live="polite" aria-busy={isLoading}>
              {matchedFeatures.length > 0 && (
                <>
                  <div className="global-search-meta">
                    <span>Chức năng nhanh ({matchedFeatures.length})</span>
                  </div>
                  <ul className="global-search-list" style={{ marginBottom: 8 }}>
                    {matchedFeatures.map((feature) => (
                      <li key={`feature:${feature.page}`}>
                        <button
                          type="button"
                          className="global-search-result"
                          onClick={() => openTarget(feature.page)}
                        >
                          <span className="global-search-result-icon" aria-hidden="true">
                            <BookIcon />
                          </span>
                          <span className="global-search-result-copy">
                            <span className="global-search-result-type">Chức năng</span>
                            <strong>{feature.title}</strong>
                            <span>{feature.description}</span>
                          </span>
                          <span className="global-search-result-action">Mở ngay <span aria-hidden="true">→</span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {normalizedQuery.length < 2 ? (
                matchedFeatures.length === 0 ? (
                  <p className="global-search-hint">Nhập tên chức năng (ví dụ: điểm danh, học phí, lịch học) hoặc ít nhất 2 ký tự để tìm lớp, khóa học, học viên.</p>
                ) : null
              ) : isLoading ? (
                <p className="global-search-hint">Đang tìm kiếm dữ liệu…</p>
              ) : error ? (
                <div className="global-search-message is-error" role="alert">
                  <span>{error}</span>
                  <button type="button" onClick={() => setRetryKey((current) => current + 1)}>Thử lại</button>
                </div>
              ) : results && results.total === 0 ? (
                matchedFeatures.length === 0 ? (
                  <p className="global-search-hint">Không tìm thấy kết quả phù hợp trong phạm vi tài khoản này.</p>
                ) : null
              ) : results ? (
                <>
                  <div className="global-search-meta">
                    <span>{results.total} kết quả</span>
                    {results.totalPages > 1 && <span>Trang {results.page}/{results.totalPages}</span>}
                  </div>
                  <ul className="global-search-list">
                    {results.items.map((item) => {
                      const target = getSearchTargetPage(item, role)
                      return (
                        <li key={`${item.type}:${item.id}`}>
                          <button
                            type="button"
                            className="global-search-result"
                            disabled={!target}
                            onClick={() => target && openTarget(target)}
                          >
                            <span className="global-search-result-icon" aria-hidden="true">
                              {item.type === 'class' ? <ClassIcon /> : item.type === 'course' ? <BookIcon /> : <UserIcon />}
                            </span>
                            <span className="global-search-result-copy">
                              <span className="global-search-result-type">{searchResultTypeLabel(item.type)}</span>
                              <strong>{item.title}</strong>
                              <span>{item.subtitle}</span>
                            </span>
                            <span className="global-search-result-action">Mở danh sách <span aria-hidden="true">→</span></span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  {results.totalPages > 1 && (
                    <div className="global-search-pagination">
                      <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Trang trước</button>
                      <span>{page} / {results.totalPages}</span>
                      <button type="button" disabled={page >= results.totalPages} onClick={() => setPage((current) => current + 1)}>Trang sau</button>
                    </div>
                  )}
                </>
              ) : null}
            </div>

            <div className="global-search-footer"><kbd>Esc</kbd> đóng · <kbd>Enter</kbd> tìm kiếm · Kết quả chỉ hiển thị dữ liệu trong phạm vi vai trò của bạn</div>
          </section>
        </div>
      ), document.body)}
    </>
  )
}
