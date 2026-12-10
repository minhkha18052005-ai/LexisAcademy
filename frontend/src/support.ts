import { apiFetch } from './api.ts'

export type SupportRole = 'ADMIN' | 'TRAINING_STAFF' | 'TEACHER' | 'STUDENT' | 'PARENT'
export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_ON_USER' | 'RESOLVED' | 'CLOSED'
export type SupportTicketCategory = 'ACCOUNT' | 'TRAINING' | 'CLASS_SCHEDULE' | 'ATTENDANCE' | 'PAYMENT' | 'LEARNING' | 'OTHER'

export type SupportMessage = {
  id: string
  body: string
  isInternal: boolean
  isSystemEvent: boolean
  createdAt: string
  sender: { id: string; fullName: string; role: SupportRole }
}

export type SupportTicket = {
  id: string
  subject: string
  category: SupportTicketCategory
  status: SupportTicketStatus
  requesterId: string
  assigneeId: string | null
  resolvedAt: string | null
  createdAt: string
  updatedAt: string
  requester: { id: string; fullName: string; role: SupportRole }
  assignee: { id: string; fullName: string; role: SupportRole } | null
  _count?: { messages: number }
  messages?: SupportMessage[]
}

export type SupportTicketInput = { subject: string; category: SupportTicketCategory; body: string }

async function request<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(`/api/support/tickets${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body && { 'Content-Type': 'application/json' }),
      ...init.headers,
    },
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { message?: string | string[] } | null
    const message = Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message
    throw new Error(message || 'Không thể xử lý yêu cầu hỗ trợ')
  }
  return await response.json() as T
}

export function getSupportTickets(token: string, query: { page?: number; pageSize?: number; status?: SupportTicketStatus; search?: string } = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, String(value))
  return request<{ items: SupportTicket[]; total: number; page: number; pageSize: number; totalPages: number }>(`${params.size ? `?${params}` : ''}`, token)
}

export function getSupportTicket(token: string, ticketId: string) {
  return request<SupportTicket>(`/${encodeURIComponent(ticketId)}`, token)
}

export function createSupportTicket(token: string, input: SupportTicketInput) {
  return request<SupportTicket>('', token, { method: 'POST', body: JSON.stringify(input) })
}

export function addSupportMessage(token: string, ticketId: string, body: string, isInternal = false) {
  return request<{ ticket: SupportTicket; message: SupportMessage }>(`/${encodeURIComponent(ticketId)}/messages`, token, {
    method: 'POST', body: JSON.stringify({ body, isInternal }),
  })
}

export function updateSupportStatus(token: string, ticketId: string, status: SupportTicketStatus) {
  return request<SupportTicket>(`/${encodeURIComponent(ticketId)}/status`, token, {
    method: 'PATCH', body: JSON.stringify({ status }),
  })
}
