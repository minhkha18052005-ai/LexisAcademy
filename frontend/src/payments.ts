import { apiFetch } from './api.ts'
export type PaymentStatus =
  | 'PENDING'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUNDED'

export type StudentPayment = {
  id: string
  amount: string
  currency: string
  provider: string
  status: PaymentStatus
  createdAt: string
  paidAt: string | null
  enrollment: {
    id: string
    trainingClass: {
      code: string
      name: string
      course: {
        code: string
        name: string
      }
    }
  }
}

async function readPaymentError(response: Response, fallback: string) {
  const result = (await response.json().catch(() => null)) as
    | { message?: string | string[] }
    | null

  if (Array.isArray(result?.message)) {
    return result.message.join(', ')
  }

  return typeof result?.message === 'string' ? result.message : fallback
}

export async function getMyPayments(
  accessToken: string,
): Promise<StudentPayment[]> {
  const response = await apiFetch('/api/payments', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  if (!response.ok) {
    throw new Error(
      await readPaymentError(response, 'Không thể tải lịch sử thanh toán'),
    )
  }

  const result = (await response.json().catch(() => null)) as unknown

  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách thanh toán không hợp lệ')
  }

  return result as StudentPayment[]
}

export async function createPayment(
  accessToken: string,
  enrollmentId: string,
): Promise<StudentPayment> {
  const response = await apiFetch('/api/payments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ enrollmentId }),
  })

  if (!response.ok) {
    throw new Error(
      await readPaymentError(response, 'Không thể tạo phiếu thanh toán'),
    )
  }

  return (await response.json()) as StudentPayment
}

export type VnpayBankCode = 'VNPAYQR' | 'VNBANK' | 'INTCARD'

export async function createVnpayPayment(
  accessToken: string,
  enrollmentId: string,
  bankCode?: VnpayBankCode,
): Promise<{ paymentId: string; paymentUrl: string }> {
  const response = await apiFetch('/api/payments/vnpay/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(bankCode ? { enrollmentId, bankCode } : { enrollmentId }),
  })

  if (!response.ok) {
    throw new Error(
      await readPaymentError(response, 'Không thể khởi tạo thanh toán VNPAY'),
    )
  }

  const result = (await response.json().catch(() => null)) as
    | { paymentId?: unknown; paymentUrl?: unknown }
    | null
  if (
    typeof result?.paymentId !== 'string' ||
    typeof result.paymentUrl !== 'string'
  ) {
    throw new Error('Máy chủ trả về liên kết thanh toán không hợp lệ')
  }

  return { paymentId: result.paymentId, paymentUrl: result.paymentUrl }
}

export async function getVnpayAvailability(
  accessToken: string,
): Promise<boolean> {
  const response = await apiFetch('/api/payments/vnpay/availability', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) return false
  const result = (await response.json().catch(() => null)) as { enabled?: unknown } | null
  return result?.enabled === true
}

export type VietqrConfig =
  | { enabled: false }
  | {
      enabled: true
      bankBin: string
      bankName: string
      accountNumber: string
      accountName: string
      template: 'compact2' | 'compact' | 'qr_only' | 'print'
    }

export async function getVietqrConfig(
  accessToken: string,
): Promise<VietqrConfig> {
  const response = await apiFetch('/api/payments/vietqr/config', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) return { enabled: false }
  const result = (await response.json().catch(() => null)) as Record<string, unknown> | null
  if (
    result?.enabled === true &&
    typeof result.bankBin === 'string' &&
    typeof result.bankName === 'string' &&
    typeof result.accountNumber === 'string' &&
    typeof result.accountName === 'string'
  ) {
    const template =
      result.template === 'compact' ||
      result.template === 'qr_only' ||
      result.template === 'print'
        ? result.template
        : 'compact2'
    return {
      enabled: true,
      bankBin: result.bankBin,
      bankName: result.bankName,
      accountNumber: result.accountNumber,
      accountName: result.accountName,
      template,
    }
  }
  return { enabled: false }
}

export function buildVietqrTransferInfo(payment: {
  id: string
  enrollment: { trainingClass: { code: string } }
}): string {
  const safeClassCode = payment.enrollment.trainingClass.code
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 18)
  const shortId = payment.id
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(-8)
  return `LEXIS ${safeClassCode || 'HOCPHI'} ${shortId}`.trim().slice(0, 50)
}

export function buildVietqrImageUrl(
  config: Extract<VietqrConfig, { enabled: true }>,
  amountVnd: string | number,
  transferInfo: string,
): string {
  const numericAmount = Math.max(0, Math.round(Number(amountVnd) || 0))
  const params = new URLSearchParams()
  if (numericAmount > 0) {
    params.set('amount', String(numericAmount))
  }
  params.set('addInfo', transferInfo)
  params.set('accountName', config.accountName)
  return `https://img.vietqr.io/image/${encodeURIComponent(config.bankBin)}-${encodeURIComponent(config.accountNumber)}-${encodeURIComponent(config.template)}.png?${params.toString()}`
}

export async function reconcileVnpayPayment(
  accessToken: string,
  paymentId: string,
): Promise<void> {
  const response = await apiFetch(
    `/api/payments/vnpay/${encodeURIComponent(paymentId)}/reconcile`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  )
  if (!response.ok) {
    throw new Error(await readPaymentError(response, 'Không thể đối soát giao dịch VNPAY'))
  }
}

export type PendingOfflinePayment = {
  id: string
  amount: string
  currency: string
  status: 'PENDING'
  createdAt: string
  enrollment: {
    student: {
      id: string
      fullName: string
      email: string
    }
    trainingClass: {
      code: string
      name: string
      course: {
        code: string
        name: string
      }
    }
  }
}

export type PendingOfflinePaymentPage = {
  items: PendingOfflinePayment[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type PendingOfflinePaymentsQuery = {
  q?: string
  createdFrom?: string
  createdTo?: string
  page: number
  pageSize: number
}

export async function getPendingOfflinePayments(
  accessToken: string,
): Promise<PendingOfflinePayment[]> {
  const response = await apiFetch('/api/payments/pending', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  if (!response.ok) {
    throw new Error(
      await readPaymentError(response, 'Không thể tải phiếu đang chờ'),
    )
  }

  const result = (await response.json().catch(() => null)) as unknown

  if (!Array.isArray(result)) {
    throw new Error('Máy chủ trả về danh sách phiếu không hợp lệ')
  }

  return result as PendingOfflinePayment[]
}

export async function getPendingOfflinePaymentsPage(
  accessToken: string,
  query: PendingOfflinePaymentsQuery,
): Promise<PendingOfflinePaymentPage> {
  const params = new URLSearchParams()
  if (query.q) params.set('q', query.q)
  if (query.createdFrom) params.set('createdFrom', query.createdFrom)
  if (query.createdTo) params.set('createdTo', query.createdTo)
  params.set('page', String(query.page))
  params.set('pageSize', String(query.pageSize))
  const response = await apiFetch(`/api/payments/pending?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!response.ok) {
    throw new Error(await readPaymentError(response, 'Không thể tải phiếu đang chờ'))
  }

  const result: unknown = await response.json().catch(() => null)
  if (
    !result ||
    typeof result !== 'object' ||
    !Array.isArray((result as PendingOfflinePaymentPage).items) ||
    !Number.isInteger((result as PendingOfflinePaymentPage).total) ||
    !Number.isInteger((result as PendingOfflinePaymentPage).page) ||
    !Number.isInteger((result as PendingOfflinePaymentPage).pageSize) ||
    !Number.isInteger((result as PendingOfflinePaymentPage).totalPages)
  ) {
    throw new Error('Máy chủ trả về danh sách phiếu không hợp lệ')
  }

  return result as PendingOfflinePaymentPage
}

export type VnpayAttempt = {
  id: string
  amount: string
  currency: string
  provider: 'VNPAY'
  status: 'PENDING' | 'SUCCESS' | 'FAILED'
  createdAt: string
  paidAt: string | null
  enrollment: {
    student: { id: string; fullName: string; email: string }
    trainingClass: {
      code: string
      name: string
      course: { code: string; name: string }
    }
  }
}

export type VnpayAttemptPage = {
  items: VnpayAttempt[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export async function getVnpayAttemptsPage(
  accessToken: string,
  query: { page: number; pageSize: number; q?: string },
): Promise<VnpayAttemptPage> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  })
  if (query.q) params.set('q', query.q)
  const response = await apiFetch(`/api/payments/vnpay-attempts?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(await readPaymentError(response, 'Không thể tải trạng thái VNPAY'))
  }

  const result = await response.json().catch(() => null) as unknown
  if (
    !result ||
    typeof result !== 'object' ||
    !Array.isArray((result as VnpayAttemptPage).items) ||
    !Number.isInteger((result as VnpayAttemptPage).total) ||
    !Number.isInteger((result as VnpayAttemptPage).page) ||
    !Number.isInteger((result as VnpayAttemptPage).pageSize) ||
    !Number.isInteger((result as VnpayAttemptPage).totalPages)
  ) {
    throw new Error('Máy chủ trả về danh sách giao dịch VNPAY không hợp lệ')
  }
  return result as VnpayAttemptPage
}

export async function recordOfflinePayment(
  accessToken: string,
  paymentId: string,
): Promise<void> {
  const response = await apiFetch(
    `/api/payments/${encodeURIComponent(paymentId)}/record-offline`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  )

  if (!response.ok) {
    throw new Error(
      await readPaymentError(response, 'Không thể ghi nhận thanh toán'),
    )
  }
}

export type TuitionBreakdown = {
  baseTuition: number
  adjustmentTotal: number
  paidAmount: number
  remainingAmount: number
}

export function computeTuitionBreakdown(
  enrollment: {
    tuitionAtEnrollment?: string | number | null
    tuitionAdjustments?: { amount: string | number }[]
  } | null | undefined,
  enrollmentPayments: { amount: string | number; status: string }[],
): TuitionBreakdown | null {
  if (!enrollment || enrollment.tuitionAtEnrollment == null) return null
  const baseTuition = Number(enrollment.tuitionAtEnrollment)
  if (!Number.isFinite(baseTuition)) return null

  const adjustmentTotal = (enrollment.tuitionAdjustments ?? []).reduce(
    (sum, item) => {
      const value = Number(item.amount)
      return Number.isFinite(value) ? sum + value : sum
    },
    0,
  )

  const paidAmount = enrollmentPayments.reduce((sum, payment) => {
    if (payment.status !== 'SUCCESS') return sum
    const value = Number(payment.amount)
    return Number.isFinite(value) ? sum + value : sum
  }, 0)

  const finalTuition = Math.max(0, baseTuition + adjustmentTotal)
  const remainingAmount = Math.max(0, finalTuition - paidAmount)

  return {
    baseTuition,
    adjustmentTotal,
    paidAmount,
    remainingAmount,
  }
}
