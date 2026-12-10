import { useEffect, useState } from 'react'

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Keeps an overlay mounted briefly while its CSS exit animation plays.
 * Follows React 19 render-derived presence (no synchronous setState inside effects).
 */
export function useAnimatedPresence(open: boolean, exitDurationMs = 175) {
  const [keptMounted, setKeptMounted] = useState(open)

  if (open && !keptMounted) {
    setKeptMounted(true)
  }

  useEffect(() => {
    if (open || !keptMounted) return
    const delay = prefersReducedMotion() ? 0 : exitDurationMs
    const timer = window.setTimeout(() => {
      setKeptMounted(false)
    }, delay)
    return () => window.clearTimeout(timer)
  }, [open, keptMounted, exitDurationMs])

  return {
    rendered: open || keptMounted,
    exiting: !open && keptMounted,
  }
}
