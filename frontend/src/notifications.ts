import { apiFetch } from './api.ts'
import type { PortalPage } from './portalFeatures.ts'

export const NOTIFICATIONS_CHANGED_EVENT = 'notifications:changed'

export type NotificationType =
  | 'ENROLLMENT_REQUESTED'
  | 'ENROLLMENT_CONFIRMED'
  | 'ENROLLMENT_REJECTED'
  | 'ENROLLMENT_CANCELLED'
  | 'PAYMENT_REQUESTED'
  | 'PAYMENT_RECORDED'
  | 'ATTENDANCE_UPDATED'
  | 'GRADE_UPDATED'
  | 'CLASS_ASSIGNMENT_UPDATED'
  | 'LEAVE_REQUESTED'
  | 'LEAVE_APPROVED'
  | 'LEAVE_REJECTED'
  | 'CLASS_TRANSFER_REQUESTED'
  | 'CLASS_TRANSFER_DECIDED'
  | 'LEARNING_MATERIAL_PUBLISHED'
  | 'ASSIGNMENT_PUBLISHED'
  | 'ASSIGNMENT_SUBMITTED'
  | 'QUIZ_PUBLISHED'
  | 'QUIZ_SUBMITTED'
  | 'CLASS_SESSION_UPDATED'
  | 'CLASS_SESSION_CANCELLED'
  | 'SESSION_CHANGE_REQUESTED'
  | 'SESSION_CHANGE_DECIDED'
  | 'MAKEUP_REQUESTED'
  | 'MAKEUP_DECIDED'
  | 'MAKEUP_COMPLETED'
  | 'SUPPORT_TICKET_CREATED'
  | 'SUPPORT_TICKET_UPDATED'

export type NotificationItem = {
  id: string
  type: NotificationType
  title: string
  message: string
  href: string | null
  readAt: string | null
  createdAt: string
}

export type NotificationPage = {
  items: NotificationItem[]
  total: number
  unreadCount: number
  page: number
  pageSize: number
  totalPages: number
}

export type NotificationPreference = {
  type: NotificationType
  enabled: boolean
}

async function request<T>(path: string, accessToken: string, init?: RequestInit): Promise<T> {
  const response = await apiFetch(path, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body && { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  })
  const result = await response.json().catch(() => null) as T | { message?: string | string[] } | null
  if (!response.ok) {
    const apiMessage = result && typeof result === 'object' && 'message' in result
      ? result.message
      : undefined
    const message = typeof apiMessage === 'string'
      ? apiMessage
      : Array.isArray(apiMessage)
        ? apiMessage.join(', ')
        : 'Không thể hoàn tất thao tác với thông báo.'
    throw new Error(message)
  }
  if (result === null) throw new Error('Máy chủ trả về dữ liệu thông báo không hợp lệ.')
  return result as T
}

export function getNotifications(
  accessToken: string,
  page = 1,
  pageSize = 20,
  unreadOnly = false,
): Promise<NotificationPage> {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    unreadOnly: String(unreadOnly),
  })
  return request(`/api/notifications?${params}`, accessToken)
}

export async function markNotificationRead(accessToken: string, id: string) {
  const result = await request<{ id: string; readAt: string | null }>(
    `/api/notifications/${encodeURIComponent(id)}/read`,
    accessToken,
    { method: 'PATCH' },
  )
  announceChanged()
  return result
}

export async function markAllNotificationsRead(accessToken: string) {
  const result = await request<{ updatedCount: number }>(
    '/api/notifications/read-all',
    accessToken,
    { method: 'PATCH' },
  )
  announceChanged()
  return result
}

export function getNotificationPreferences(accessToken: string) {
  return request<NotificationPreference[]>('/api/notifications/preferences', accessToken)
}

export async function updateNotificationPreference(
  accessToken: string,
  preference: NotificationPreference,
) {
  const result = await request<NotificationPreference[]>(
    '/api/notifications/preferences',
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({ preferences: [preference] }),
    },
  )
  announceChanged()
  return result
}

export function notificationTarget(
  href: string | null,
  allowedPages: readonly PortalPage[],
): PortalPage | null {
  if (!href || !/^#[a-z0-9-]{1,80}$/.test(href)) return null
  const requested = href.slice(1)
  return allowedPages.find((page) => page === requested) ?? null
}

function announceChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT))
  }
}
