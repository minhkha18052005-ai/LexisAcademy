export type CalendarClass = {
  id: string
  code: string
  name: string
  courseName: string
  startDate: string
  endDate: string
  weekday: number | null
  startTime: string | null
  endTime: string | null
  roomName: string | null
  teacherName?: string | null
  status?: 'PLANNED' | 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
  childId?: string
  childName?: string
}

export type CalendarView = 'month' | 'week' | 'day'

export type ScheduledOccurrence = {
  dateKey: string
  trainingClass: CalendarClass
}

function toDateKey(value: Date) {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`
}

function dateFromKey(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.slice(0, 10))
  if (!match) return null
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return toDateKey(date) === value.slice(0, 10) ? date : null
}

function addDays(date: Date, amount: number) {
  const next = new Date(date)
  next.setUTCDate(next.getUTCDate() + amount)
  return next
}

export function getCalendarDates(anchorDate: Date, view: CalendarView): string[] {
  const anchor = new Date(Date.UTC(
    anchorDate.getUTCFullYear(),
    anchorDate.getUTCMonth(),
    anchorDate.getUTCDate(),
  ))

  if (view === 'day') return [toDateKey(anchor)]

  if (view === 'week') {
    const mondayOffset = (anchor.getUTCDay() + 6) % 7
    const monday = addDays(anchor, -mondayOffset)
    return Array.from({ length: 7 }, (_, index) => toDateKey(addDays(monday, index)))
  }

  const firstOfMonth = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1))
  const lastOfMonth = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0))
  const firstOffset = (firstOfMonth.getUTCDay() + 6) % 7
  const lastOffset = (lastOfMonth.getUTCDay() + 6) % 7
  const firstVisible = addDays(firstOfMonth, -firstOffset)
  const visibleDayCount = firstOffset + lastOfMonth.getUTCDate() + (6 - lastOffset)
  return Array.from({ length: visibleDayCount }, (_, index) => toDateKey(addDays(firstVisible, index)))
}

export function shiftCalendarAnchor(anchorDate: Date, view: CalendarView, amount: number) {
  const next = new Date(Date.UTC(
    anchorDate.getUTCFullYear(),
    anchorDate.getUTCMonth(),
    anchorDate.getUTCDate(),
  ))
  if (view === 'month') {
    next.setUTCDate(1)
    next.setUTCMonth(next.getUTCMonth() + amount)
  } else {
    next.setUTCDate(next.getUTCDate() + amount * (view === 'week' ? 7 : 1))
  }
  return next
}

export function getScheduledOccurrences(
  classes: CalendarClass[],
  dateKeys: string[],
): ScheduledOccurrence[] {
  const visibleDates = new Set(dateKeys)
  const results: ScheduledOccurrence[] = []

  for (const trainingClass of classes) {
    if (
      !trainingClass.weekday || trainingClass.weekday < 1 || trainingClass.weekday > 7 ||
      !trainingClass.startTime || !trainingClass.endTime
    ) continue

    const startDate = dateFromKey(trainingClass.startDate)
    const endDate = dateFromKey(trainingClass.endDate)
    if (!startDate || !endDate || startDate > endDate) continue

    for (const dateKey of dateKeys) {
      if (dateKey < toDateKey(startDate) || dateKey > toDateKey(endDate)) continue
      const date = dateFromKey(dateKey)
      if (!date) continue
      const weekday = date.getUTCDay() === 0 ? 7 : date.getUTCDay()
      if (weekday === trainingClass.weekday && visibleDates.has(dateKey)) {
        results.push({ dateKey, trainingClass })
      }
    }
  }

  return results.sort((left, right) =>
    left.dateKey.localeCompare(right.dateKey) ||
    (left.trainingClass.startTime ?? '').localeCompare(right.trainingClass.startTime ?? '') ||
    left.trainingClass.code.localeCompare(right.trainingClass.code, 'vi'),
  )
}

export function getCalendarTitle(anchorDate: Date, view: CalendarView) {
  const date = new Date(Date.UTC(
    anchorDate.getUTCFullYear(),
    anchorDate.getUTCMonth(),
    anchorDate.getUTCDate(),
  ))
  if (view === 'month') {
    return new Intl.DateTimeFormat('vi-VN', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date)
  }
  if (view === 'week') {
    const mondayOffset = (date.getUTCDay() + 6) % 7
    const firstDate = addDays(date, -mondayOffset)
    const lastDate = addDays(firstDate, 6)
    const firstYear = firstDate.getUTCFullYear()
    const lastYear = lastDate.getUTCFullYear()
    const firstMonth = firstDate.getUTCMonth()
    const lastMonth = lastDate.getUTCMonth()
    const firstDay = firstDate.getUTCDate()
    const lastDay = lastDate.getUTCDate()
    const firstMonthLabel = new Intl.DateTimeFormat('vi-VN', {
      month: 'long', timeZone: 'UTC',
    }).format(firstDate)
    if (firstYear !== lastYear) {
      return `${firstDay} tháng ${firstMonth + 1}, ${firstYear} – ${lastDay} tháng ${lastMonth + 1}, ${lastYear}`
    }
    if (firstMonth !== lastMonth) {
      return `${firstDay} tháng ${firstMonth + 1} – ${lastDay} tháng ${lastMonth + 1}, ${lastYear}`
    }
    return `${firstDay}–${lastDay} ${firstMonthLabel}, ${firstYear}`
  }
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(date)
}
