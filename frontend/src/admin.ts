import { apiFetch } from './api.ts'
export type AdminOverview = {
  accounts: {
    total: number
    active: number
    inactive: number
    byRole: Array<{ role: string; total: number; active: number }>
  }
  activeCourses: number
  classes: {
    total: number
    planned: number
    open: number
    inProgress: number
    completed: number
    cancelled: number
  }
  operations: {
    pendingEnrollments: number
    pendingPayments: number
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function hasCounts(value: unknown, fields: string[]): value is Record<string, unknown> {
  return isRecord(value) && fields.every((field) => isNonNegativeInteger(value[field]))
}

function isAdminOverview(value: unknown): value is AdminOverview {
  if (!isRecord(value) || !hasCounts(value.accounts, ['total', 'active', 'inactive']) ||
    !hasCounts(value.classes, ['total', 'planned', 'open', 'inProgress', 'completed', 'cancelled']) ||
    !hasCounts(value.operations, ['pendingEnrollments', 'pendingPayments']) ||
    !isNonNegativeInteger(value.activeCourses)) {
    return false
  }

  return Array.isArray(value.accounts.byRole) && value.accounts.byRole.every((item) =>
    isRecord(item) && typeof item.role === 'string' &&
    isNonNegativeInteger(item.total) && isNonNegativeInteger(item.active) && item.active <= item.total)
}

export type AdminAccount = {
  id: string
  fullName: string
  email: string
  phone: string | null
  role: string
  isActive: boolean
  createdAt: string
}

export type AdminAccountRole = 'ADMIN' | 'TRAINING_STAFF' | 'TEACHER' | 'PARENT' | 'STUDENT'

export type AdminAccountsPage = {
  items: AdminAccount[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type AdminAccountsQuery = {
  q?: string
  role?: AdminAccountRole
  status?: 'active' | 'inactive'
  createdFrom?: string
  createdTo?: string
  sortBy?: 'fullName' | 'email' | 'role' | 'createdAt' | 'isActive'
  sortOrder?: 'asc' | 'desc'
  page: number
  pageSize: number
}

export type AdminAuditLog = {
  id: string
  actorRole: string | null
  httpMethod: string
  route: string
  statusCode: number
  createdAt: string
  actor: { fullName: string; email: string } | null
}

export type CreateAdminAccountInput = {
  fullName: string
  email: string
  password: string
  phone?: string
  role: AdminAccountRole
  studentIds?: string[]
}

export async function getAdminOverview(accessToken: string): Promise<AdminOverview> {
  const response = await apiFetch('/api/admin/overview', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'message' in result
      ? result.message
      : undefined
    throw new Error(
      Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string' && message
          ? message
          : 'Không thể tải tổng quan quản trị',
    )
  }
  if (!isAdminOverview(result)) {
    throw new Error('Máy chủ trả về số liệu tổng quan quản trị không hợp lệ')
  }
  return result
}

export async function getAdminAuditLogs(accessToken: string): Promise<AdminAuditLog[]> {
  const response = await apiFetch('/api/admin/audit-logs?limit=100', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'message' in result
      ? result.message
      : undefined
    throw new Error(
      Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string' && message
          ? message
          : 'Không thể tải nhật ký thao tác',
    )
  }
  return result as AdminAuditLog[]
}

export async function getAdminAccounts(accessToken: string): Promise<AdminAccount[]> {
  const response = await apiFetch('/api/admin/accounts', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'message' in result
      ? result.message
      : undefined
    throw new Error(
      Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string' && message
          ? message
          : 'Không thể tải danh sách tài khoản',
    )
  }
  return result as AdminAccount[]
}

export async function getAdminAccountsPage(
  accessToken: string,
  query: AdminAccountsQuery,
): Promise<AdminAccountsPage> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }

  const response = await apiFetch(`/api/admin/accounts?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'message' in result
      ? result.message
      : undefined
    throw new Error(
      Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string' && message
          ? message
          : 'Không thể tải danh sách tài khoản',
    )
  }

  if (!isRecord(result) || !Array.isArray(result.items) ||
    !isNonNegativeInteger(result.total) || !isNonNegativeInteger(result.page) ||
    !isNonNegativeInteger(result.pageSize) || !isNonNegativeInteger(result.totalPages)) {
    throw new Error('Máy chủ trả về danh sách tài khoản phân trang không hợp lệ')
  }

  return result as AdminAccountsPage
}

export async function createAdminAccount(
  accessToken: string,
  input: CreateAdminAccountInput,
): Promise<AdminAccount> {
  const response = await apiFetch('/api/admin/accounts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'message' in result
      ? result.message
      : undefined
    throw new Error(
      Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string' && message
          ? message
          : 'Không thể tạo tài khoản',
    )
  }
  return result as AdminAccount
}

export async function setAdminAccountActive(
  accessToken: string,
  accountId: string,
  isActive: boolean,
): Promise<AdminAccount> {
  const response = await apiFetch(`/api/admin/accounts/${encodeURIComponent(accountId)}/status`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ isActive }),
  })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'message' in result
      ? result.message
      : undefined
    throw new Error(
      Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string' && message
          ? message
          : 'Không thể cập nhật trạng thái tài khoản',
    )
  }
  return result as AdminAccount
}
