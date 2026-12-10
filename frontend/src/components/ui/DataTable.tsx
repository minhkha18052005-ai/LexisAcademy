import { useEffect, useRef, useState, type ReactNode } from 'react'
import { EmptyState } from './EmptyState'
import { EllipsisIcon } from './Icons'

export type CompactColumn<T> = {
  key: string
  header: string
  align?: 'left' | 'right' | 'center'
  width?: string
  render: (row: T) => ReactNode
}

export type RowMenuAction = {
  label: string
  onClick: () => void
  destructive?: boolean
  disabled?: boolean
}

export function RowActionMenu({
  label = 'Thao tác',
  actions,
}: {
  label?: string
  actions: RowMenuAction[]
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (actions.length === 0) return null

  return (
    <div className="v2-row-menu-wrap" ref={wrapRef} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="v2-btn v2-btn-icon v2-btn-ghost"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        onClick={() => setOpen((prev) => !prev)}
      >
        <EllipsisIcon />
      </button>
      {open && (
        <div className="v2-row-menu" role="menu">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              className={`v2-row-menu-item${action.destructive ? ' is-destructive' : ''}`}
              disabled={action.disabled}
              onClick={() => {
                setOpen(false)
                action.onClick()
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function TableSkeleton({
  rows = 6,
  cols = 5,
  label = 'Đang tải dữ liệu…',
}: {
  rows?: number
  cols?: number
  label?: string
}) {
  return (
    <div className="v2-table-wrap" role="status" aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}</span>
      <table className="v2-compact-table">
        <thead>
          <tr>
            {Array.from({ length: cols }).map((_, idx) => (
              <th key={idx}><span className="v2-skel-bar is-short" /></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, rIdx) => (
            <tr key={rIdx}>
              {Array.from({ length: cols }).map((_, cIdx) => (
                <td key={cIdx}>
                  <span className={`v2-skel-bar${cIdx === 0 ? ' is-short' : cIdx === cols - 1 ? ' is-xs' : ''}`} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function CompactDataTable<T>({
  columns,
  rows,
  rowKey,
  rowClassName,
  onRowClick,
  isLoading = false,
  isRefreshing = false,
  emptyTitle = 'Chưa có dữ liệu',
  emptyDescription = 'Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.',
  ariaLabel,
  page,
  totalPages,
  totalItems,
  pageSize,
  pageSizeOptions = [10, 20, 50],
  onPageChange,
  onPageSizeChange,
}: {
  columns: CompactColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string
  rowClassName?: string
  onRowClick?: (row: T) => void
  isLoading?: boolean
  isRefreshing?: boolean
  emptyTitle?: string
  emptyDescription?: string
  ariaLabel?: string
  page?: number
  totalPages?: number
  totalItems?: number
  pageSize?: number
  pageSizeOptions?: number[]
  onPageChange?: (nextPage: number) => void
  onPageSizeChange?: (nextSize: number) => void
}) {
  if (isLoading && rows.length === 0) {
    return <TableSkeleton cols={columns.length} rows={6} />
  }

  if (!isLoading && rows.length === 0) {
    return (
      <EmptyState
        kind="search"
        title={emptyTitle}
        description={emptyDescription}
      />
    )
  }

  const showPagination =
    typeof page === 'number' &&
    typeof totalPages === 'number' &&
    typeof onPageChange === 'function'

  const startIndex =
    typeof page === 'number' && typeof pageSize === 'number'
      ? (page - 1) * pageSize + 1
      : 1
  const endIndex =
    typeof page === 'number' && typeof pageSize === 'number' && typeof totalItems === 'number'
      ? Math.min(page * pageSize, totalItems)
      : rows.length

  return (
    <div className={`v2-table-shell${isRefreshing ? ' is-refreshing' : ''}`}>
      <div className="v2-table-wrap">
        <table className="v2-compact-table" aria-label={ariaLabel}>
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  style={{ textAlign: col.align ?? 'left', width: col.width }}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const cls = [rowClassName, onRowClick ? 'is-clickable' : ''].filter(Boolean).join(' ')
              return (
                <tr
                  key={rowKey(row)}
                  className={cls || undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    style={{ textAlign: col.align ?? 'left', width: col.width }}
                  >
                    {col.render(row)}
                  </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {showPagination && (
        <nav className="v2-table-pagination" aria-label="Phân trang bảng dữ liệu">
          <div className="v2-table-pagination-meta">
            <span>
              {typeof totalItems === 'number'
                ? `Hiển thị ${startIndex}–${endIndex} / ${totalItems.toLocaleString('vi-VN')} bản ghi`
                : `Trang ${page} / ${Math.max(totalPages, 1)}`}
            </span>
            {typeof pageSize === 'number' && onPageSizeChange && (
              <label className="v2-table-pagesize">
                <span>Hiển thị</span>
                <select
                  value={pageSize}
                  onChange={(e) => onPageSizeChange(Number(e.target.value))}
                  aria-label="Số dòng mỗi trang"
                >
                  {pageSizeOptions.map((size) => (
                    <option key={size} value={size}>{size} dòng</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="v2-table-pagination-actions">
            <button
              type="button"
              className="v2-btn v2-btn-secondary v2-btn-sm"
              disabled={isRefreshing || page <= 1}
              onClick={() => onPageChange(Math.max(1, page - 1))}
            >
              Trang trước
            </button>
            <span className="v2-table-page-indicator">
              {page} / {Math.max(totalPages, 1)}
            </span>
            <button
              type="button"
              className="v2-btn v2-btn-secondary v2-btn-sm"
              disabled={isRefreshing || page >= totalPages}
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            >
              Trang sau
            </button>
          </div>
        </nav>
      )}
    </div>
  )
}
