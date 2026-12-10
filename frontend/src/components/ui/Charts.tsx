import { useState, type ReactNode } from 'react'

export type ChartTone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'violet'

function toneColor(tone: ChartTone = 'primary'): string {
  switch (tone) {
    case 'success': return 'var(--success)'
    case 'warning': return 'var(--warning)'
    case 'danger': return 'var(--danger)'
    case 'neutral': return 'var(--text-muted)'
    case 'violet': return '#7c3aed'
    default: return 'var(--brand-primary)'
  }
}

/* 1. UserAvatar — Consistent deterministic initial avatar (never assigns fake real-person photos) */
const AVATAR_PALETTES = [
  { bg: 'var(--brand-soft)', fg: 'var(--brand-primary)' },
  { bg: 'var(--success-soft)', fg: 'var(--success)' },
  { bg: 'var(--warning-soft)', fg: 'var(--warning)' },
  { bg: 'color-mix(in srgb, #7c3aed 12%, var(--surface))', fg: '#7c3aed' },
  { bg: 'var(--surface-muted)', fg: 'var(--text-secondary)' },
]

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function UserAvatar({
  name,
  size = 'md',
}: {
  name: string
  size?: 'sm' | 'md' | 'lg'
}) {
  let hash = 0
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_PALETTES.length
  }
  const palette = AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length]
  return (
    <span
      className={`v2-avatar is-${size}`}
      style={{ backgroundColor: palette.bg, color: palette.fg }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  )
}

/* 2. ProgressRing — Animated SVG circular progress (shows '—' when percent is null) */
export function ProgressRing({
  percent,
  label,
  sublabel,
  size = 76,
  strokeWidth = 7,
  tone = 'primary',
  onClick,
}: {
  percent: number | null
  label: string
  sublabel?: string
  size?: number
  strokeWidth?: number
  tone?: ChartTone
  onClick?: () => void
}) {
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = percent === null ? 0 : Math.max(0, Math.min(100, Math.round(percent)))
  const offset = circumference - (clamped / 100) * circumference
  const color = percent === null ? 'var(--border-strong)' : toneColor(tone)

  const content = (
    <>
      <div className="v2-ring-wrap" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
          <circle
            className="v2-ring-track"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={strokeWidth}
          />
          {percent !== null && (
            <circle
              className="v2-ring-value"
              cx={size / 2}
              cy={size / 2}
              r={radius}
              strokeWidth={strokeWidth}
              stroke={color}
              strokeDasharray={circumference}
              strokeDashoffset={offset}
            />
          )}
        </svg>
        <span className="v2-ring-text">
          {percent === null ? '—' : `${clamped}%`}
        </span>
      </div>
      <div className="v2-ring-copy">
        <strong>{label}</strong>
        {sublabel && <span>{sublabel}</span>}
      </div>
    </>
  )

  if (onClick) {
    return (
      <button type="button" className="v2-ring-card is-interactive" onClick={onClick}>
        {content}
      </button>
    )
  }

  return <div className="v2-ring-card">{content}</div>
}

/* 3. CapacityBar / ProgressBar */
export function CapacityBar({
  current,
  max,
  label,
  unit = '',
  tone,
}: {
  current: number
  max: number
  label?: string
  unit?: string
  tone?: ChartTone
}) {
  const hasCapacity = max > 0
  const pct = hasCapacity ? Math.min(100, Math.round((current / max) * 100)) : 0
  const resolvedTone: ChartTone = tone ?? (
    !hasCapacity ? 'neutral' : pct >= 95 ? 'danger' : pct >= 75 ? 'warning' : 'primary'
  )

  return (
    <div className="v2-cap-bar">
      <div className="v2-cap-bar-head">
        {label && <span className="v2-cap-label">{label}</span>}
        <span className="v2-cap-nums">
          {current.toLocaleString('vi-VN')}/{max.toLocaleString('vi-VN')}{unit ? ` ${unit}` : ''}
          {hasCapacity ? ` (${pct}%)` : ''}
        </span>
      </div>
      <div className="v2-cap-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Tiến độ'}>
        <span
          className="v2-cap-fill"
          style={{ width: `${pct}%`, backgroundColor: toneColor(resolvedTone) }}
        />
      </div>
    </div>
  )
}

/* 4. DonutChart — Interactive SVG Donut with center total, hover tooltip, clickable legend/slices */
export type DonutSlice = {
  id: string
  label: string
  value: number
  tone: ChartTone
  onClick?: () => void
}

export function DonutChart({
  title,
  slices,
  centerLabel = 'Tổng',
  unit = '',
  emptyText = 'Chưa có dữ liệu.',
  size = 152,
}: {
  title?: string
  slices: DonutSlice[]
  centerLabel?: string
  unit?: string
  emptyText?: string
  size?: number
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const validSlices = slices.filter((s) => s.value > 0)
  const total = validSlices.reduce((sum, s) => sum + s.value, 0)

  if (total === 0) {
    return (
      <div className="v2-chart-empty" role="note">
        {title && <strong>{title}</strong>}
        <span>{emptyText}</span>
      </div>
    )
  }

  const strokeWidth = 22
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const sliceGeometry = validSlices.reduce<Array<{ slice: DonutSlice; dash: number; dashOffset: number; end: number }>>(
    (acc, slice) => {
      const start = acc.length > 0 ? acc[acc.length - 1].end : 0
      const fraction = slice.value / total
      const dash = Math.max(0, fraction * circumference - (validSlices.length > 1 ? 2 : 0))
      const dashOffset = -start * circumference
      acc.push({ slice, dash, dashOffset, end: start + fraction })
      return acc
    },
    [],
  )

  const activeSlice = validSlices.find((s) => s.id === hoveredId) ?? null

  return (
    <div className="v2-donut-layout">
      <div className="v2-donut-svg-wrap" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={title ?? 'Biểu đồ phân bố'}>
          <circle
            className="v2-ring-track"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={strokeWidth}
          />
          {sliceGeometry.map(({ slice, dash, dashOffset }) => {
            const isActive = hoveredId === slice.id
            return (
              <circle
                key={slice.id}
                className={`v2-donut-slice${slice.onClick ? ' is-clickable' : ''}${isActive ? ' is-hovered' : ''}`}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                strokeWidth={isActive ? strokeWidth + 3 : strokeWidth}
                stroke={toneColor(slice.tone)}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={dashOffset}
                onMouseEnter={() => setHoveredId(slice.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={slice.onClick}
              />
            )
          })}
        </svg>
        <div className="v2-donut-center">
          <strong>
            {activeSlice
              ? activeSlice.value.toLocaleString('vi-VN')
              : total.toLocaleString('vi-VN')}
          </strong>
          <span>
            {activeSlice
              ? `${Math.round((activeSlice.value / total) * 100)}%`
              : `${centerLabel}${unit ? ` (${unit})` : ''}`}
          </span>
        </div>
      </div>

      <ul className="v2-chart-legend">
        {slices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0
          const isActive = hoveredId === slice.id
          return (
            <li
              key={slice.id}
              className={`v2-legend-item${isActive ? ' is-active' : ''}`}
              onMouseEnter={() => setHoveredId(slice.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              {slice.onClick ? (
                <button type="button" className="v2-legend-btn" onClick={slice.onClick}>
                  <span className="v2-legend-dot" style={{ backgroundColor: toneColor(slice.tone) }} />
                  <span className="v2-legend-label">{slice.label}</span>
                  <span className="v2-legend-val">
                    {slice.value.toLocaleString('vi-VN')} <small>({pct}%)</small>
                  </span>
                </button>
              ) : (
                <div className="v2-legend-row">
                  <span className="v2-legend-dot" style={{ backgroundColor: toneColor(slice.tone) }} />
                  <span className="v2-legend-label">{slice.label}</span>
                  <span className="v2-legend-val">
                    {slice.value.toLocaleString('vi-VN')} <small>({pct}%)</small>
                  </span>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/* 5. HorizontalBarChart — Ranked horizontal bars with drill-down & tabular values */
export type BarItem = {
  id: string
  label: string
  sublabel?: string
  value: number
  displayValue?: string
  tone?: ChartTone
  onClick?: () => void
}

export function HorizontalBarChart({
  items,
  maxValue,
  emptyText = 'Chưa có dữ liệu.',
}: {
  items: BarItem[]
  maxValue?: number
  emptyText?: string
}) {
  if (items.length === 0) {
    return <div className="v2-chart-empty" role="note"><span>{emptyText}</span></div>
  }
  const peak = maxValue ?? Math.max(...items.map((item) => item.value), 1)

  return (
    <div className="v2-hbar-list">
      {items.map((item) => {
        const widthPct = Math.max(0, Math.min(100, Math.round((item.value / peak) * 100)))
        const inner = (
          <>
            <div className="v2-hbar-head">
              <span className="v2-hbar-label">
                {item.label}
                {item.sublabel && <small>{item.sublabel}</small>}
              </span>
              <strong className="v2-hbar-val">
                {item.displayValue ?? item.value.toLocaleString('vi-VN')}
              </strong>
            </div>
            <div className="v2-hbar-track">
              <span
                className="v2-hbar-fill"
                style={{ width: `${widthPct}%`, backgroundColor: toneColor(item.tone ?? 'primary') }}
              />
            </div>
          </>
        )
        return item.onClick ? (
          <button key={item.id} type="button" className="v2-hbar-item is-clickable" onClick={item.onClick}>
            {inner}
          </button>
        ) : (
          <div key={item.id} className="v2-hbar-item">
            {inner}
          </div>
        )
      })}
    </div>
  )
}

/* 6. StackedBarChart — Multi-segment stacked bar (never double-counts total) */
export type StackedSegment = {
  id: string
  label: string
  value: number
  tone: ChartTone
  displayValue?: string
}

export function StackedBarChart({
  segments,
  emptyText = 'Chưa có dữ liệu.',
  onSegmentClick,
}: {
  segments: StackedSegment[]
  emptyText?: string
  onSegmentClick?: (segment: StackedSegment) => void
}) {
  const total = segments.reduce((sum, seg) => sum + Math.max(0, seg.value), 0)
  if (total === 0) {
    return <div className="v2-chart-empty" role="note"><span>{emptyText}</span></div>
  }

  return (
    <div className="v2-stacked-wrap">
      <div className="v2-stacked-bar" role="img" aria-label="Biểu đồ thanh xếp chồng">
        {segments.filter((s) => s.value > 0).map((seg) => {
          const pct = (seg.value / total) * 100
          return (
            <button
              key={seg.id}
              type="button"
              className="v2-stacked-seg"
              style={{ width: `${pct}%`, backgroundColor: toneColor(seg.tone) }}
              title={`${seg.label}: ${seg.displayValue ?? seg.value.toLocaleString('vi-VN')} (${Math.round(pct)}%)`}
              onClick={onSegmentClick ? () => onSegmentClick(seg) : undefined}
              disabled={!onSegmentClick}
            />
          )
        })}
      </div>
      <div className="v2-stacked-legend">
        {segments.map((seg) => {
          const pct = Math.round((seg.value / total) * 100)
          return (
            <div key={seg.id} className="v2-stacked-legend-item">
              <span className="v2-legend-dot" style={{ backgroundColor: toneColor(seg.tone) }} />
              <span>{seg.label}</span>
              <strong>{seg.displayValue ?? seg.value.toLocaleString('vi-VN')}</strong>
              <small>({pct}%)</small>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* 7. LineChart — Clean SVG line+area chart with hover tooltip (requires >=2 real points) */
export type LinePoint = {
  id: string
  label: string
  value: number
  displayValue?: string
  sublabel?: string
}

export function LineChart({
  points,
  unit = '',
  minY = 0,
  maxY,
  tone = 'primary',
  emptyText = 'Cần tối thiểu 2 mốc dữ liệu để vẽ xu hướng.',
  height = 170,
}: {
  points: LinePoint[]
  unit?: string
  minY?: number
  maxY?: number
  tone?: ChartTone
  emptyText?: string
  height?: number
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)
  if (points.length < 2) {
    return <div className="v2-chart-empty" role="note"><span>{emptyText}</span></div>
  }

  const width = 520
  const padL = 36
  const padR = 18
  const padT = 16
  const padB = 30
  const plotW = width - padL - padR
  const plotH = height - padT - padB
  const peak = maxY ?? Math.max(...points.map((p) => p.value), minY + 1)
  const span = Math.max(peak - minY, 1)

  const coords = points.map((pt, idx) => {
    const x = padL + (idx / (points.length - 1)) * plotW
    const y = padT + plotH - ((pt.value - minY) / span) * plotH
    return { ...pt, x, y }
  })

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ')
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
  const color = toneColor(tone)
  const active = hoveredIdx !== null ? coords[hoveredIdx] : null

  return (
    <div className="v2-line-chart-wrap">
      {active && (
        <div className="v2-chart-tooltip" role="status">
          <strong>{active.label}</strong>
          <span>{active.displayValue ?? `${active.value}${unit ? ` ${unit}` : ''}`}</span>
          {active.sublabel && <small>{active.sublabel}</small>}
        </div>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} className="v2-line-svg" role="img" aria-label="Biểu đồ xu hướng">
        {[0, 0.5, 1].map((ratio) => {
          const y = padT + plotH * (1 - ratio)
          const val = Math.round((minY + span * ratio) * 10) / 10
          return (
            <g key={ratio}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} className="v2-chart-gridline" />
              <text x={padL - 6} y={y + 4} textAnchor="end" className="v2-chart-axis-text">
                {val}
              </text>
            </g>
          )
        })}
        <path d={areaPath} fill={color} className="v2-line-area" />
        <path d={linePath} stroke={color} className="v2-line-stroke" />
        {coords.map((c, idx) => (
          <g
            key={c.id}
            className="v2-line-point-group"
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <circle cx={c.x} cy={c.y} r={hoveredIdx === idx ? 5.5 : 3.8} fill={color} className="v2-line-dot" />
            <circle cx={c.x} cy={c.y} r={14} fill="transparent" />
            <text x={c.x} y={height - 8} textAnchor="middle" className="v2-chart-axis-text">
              {c.label.length > 10 ? `${c.label.slice(0, 9)}…` : c.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

/* 8. FunnelChart — Stage-by-stage conversion funnel */
export type FunnelStage = {
  id: string
  label: string
  count: number
  tone?: ChartTone
  onClick?: () => void
}

export function FunnelChart({
  stages,
  emptyText = 'Chưa có dữ liệu phễu.',
}: {
  stages: FunnelStage[]
  emptyText?: string
}) {
  const maxCount = Math.max(...stages.map((s) => s.count), 0)
  const totalCount = stages.reduce((sum, s) => sum + s.count, 0)
  if (stages.length === 0 || maxCount === 0) {
    return <div className="v2-chart-empty" role="note"><span>{emptyText}</span></div>
  }

  return (
    <div className="v2-funnel-list">
      {stages.map((stage) => {
        const widthPct = Math.max(8, Math.round((stage.count / maxCount) * 100))
        const sharePct = totalCount > 0 ? Math.round((stage.count / totalCount) * 100) : 0
        const body = (
          <>
            <div className="v2-funnel-meta">
              <span className="v2-funnel-label">{stage.label}</span>
              <span className="v2-funnel-nums">
                <strong>{stage.count.toLocaleString('vi-VN')}</strong>
                <small>({sharePct}%)</small>
              </span>
            </div>
            <div className="v2-funnel-track">
              <span
                className="v2-funnel-bar"
                style={{ width: `${widthPct}%`, backgroundColor: toneColor(stage.tone ?? 'primary') }}
              />
            </div>
          </>
        )
        return stage.onClick ? (
          <button key={stage.id} type="button" className="v2-funnel-item is-clickable" onClick={stage.onClick}>
            {body}
          </button>
        ) : (
          <div key={stage.id} className="v2-funnel-item">
            {body}
          </div>
        )
      })}
    </div>
  )
}

/* 9. ActivityTimeline — Visual chronological timeline with icons & click-to-inspect */
export type TimelineItem = {
  id: string
  title: string
  meta: string
  time: string
  tone?: ChartTone
  badge?: string
  icon?: ReactNode
  onClick?: () => void
}

export function ActivityTimeline({
  items,
  emptyText = 'Chưa có hoạt động gần đây.',
}: {
  items: TimelineItem[]
  emptyText?: string
}) {
  if (items.length === 0) {
    return <div className="v2-chart-empty" role="note"><span>{emptyText}</span></div>
  }
  return (
    <ol className="v2-timeline">
      {items.map((item) => (
        <li key={item.id} className="v2-timeline-item">
          <span className="v2-timeline-dot" style={{ backgroundColor: toneColor(item.tone ?? 'primary') }}>
            {item.icon}
          </span>
          {item.onClick ? (
            <button type="button" className="v2-timeline-card is-clickable" onClick={item.onClick}>
              <div className="v2-timeline-top">
                <strong>{item.title}</strong>
                {item.badge && <span className="v2-timeline-badge">{item.badge}</span>}
              </div>
              <div className="v2-timeline-bottom">
                <span>{item.meta}</span>
                <time>{item.time}</time>
              </div>
            </button>
          ) : (
            <div className="v2-timeline-card">
              <div className="v2-timeline-top">
                <strong>{item.title}</strong>
                {item.badge && <span className="v2-timeline-badge">{item.badge}</span>}
              </div>
              <div className="v2-timeline-bottom">
                <span>{item.meta}</span>
                <time>{item.time}</time>
              </div>
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}

/* 10. RatingDistributionChart — Real 1-5 star breakdown */
export function RatingDistributionChart({
  ratings,
  emptyText = 'Chưa có đánh giá nào.',
}: {
  ratings: number[]
  emptyText?: string
}) {
  if (ratings.length === 0) {
    return <div className="v2-chart-empty" role="note"><span>{emptyText}</span></div>
  }
  const avg = ratings.reduce((s, r) => s + r, 0) / ratings.length
  const counts = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: ratings.filter((r) => Math.round(r) === star).length,
  }))

  return (
    <div className="v2-rating-dist">
      <div className="v2-rating-score">
        <strong>{avg.toFixed(1)}</strong>
        <span className="v2-rating-stars" aria-label={`Trung bình ${avg.toFixed(1)} trên 5 sao`}>
          {'★'.repeat(Math.round(avg))}{'☆'.repeat(5 - Math.round(avg))}
        </span>
        <small>{ratings.length} đánh giá</small>
      </div>
      <div className="v2-rating-bars">
        {counts.map(({ star, count }) => {
          const pct = Math.round((count / ratings.length) * 100)
          return (
            <div key={star} className="v2-rating-row">
              <span className="v2-rating-star-lbl">{star} ★</span>
              <div className="v2-hbar-track">
                <span className="v2-hbar-fill" style={{ width: `${pct}%`, backgroundColor: star >= 4 ? 'var(--success)' : star === 3 ? 'var(--warning)' : 'var(--danger)' }} />
              </div>
              <span className="v2-rating-count">{count}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
