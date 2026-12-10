import { apiFetch } from './api.ts'
type ApiMessage = { message?: string | string[] } | null

export type MyProfile = {
  id: string
  fullName: string
  email: string
  phone: string | null
  role: string
}

export async function updateMyProfile(
  accessToken: string,
  input: { fullName: string; phone: string | null },
): Promise<MyProfile> {
  const response = await apiFetch('/api/users/me', {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })

  const result = (await response.json().catch(() => null)) as
    | (MyProfile & ApiMessage)
    | null
  if (!response.ok) {
    const message = Array.isArray(result?.message)
      ? result.message.join(', ')
      : result?.message
    throw new Error(message || 'Không thể cập nhật hồ sơ')
  }

  if (
    !result ||
    typeof result.id !== 'string' ||
    typeof result.fullName !== 'string' ||
    typeof result.email !== 'string' ||
    !(typeof result.phone === 'string' || result.phone === null) ||
    typeof result.role !== 'string'
  ) {
    throw new Error('Máy chủ trả về hồ sơ không hợp lệ')
  }
  return result
}

export async function changePassword(
  accessToken: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const response = await apiFetch('/api/users/me/password', {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ currentPassword, newPassword }),
  })

  const result = (await response.json().catch(() => null)) as ApiMessage
  if (!response.ok) {
    const message = Array.isArray(result?.message)
      ? result.message.join(', ')
      : result?.message
    throw new Error(message || 'Không thể đổi mật khẩu')
  }
}
