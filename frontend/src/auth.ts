export type AuthUser = {
  id: string
  fullName: string
  email: string
  phone: string | null
  role: string
}

export type LoginResponse = {
  access_token: string
  user: AuthUser
}

async function requestAuthApi(path: string, body: object) {
  try {
    return await fetch(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        'Không thể kết nối máy chủ. Hãy kiểm tra backend và proxy API đang chạy.',
        { cause: error },
      )
    }
    throw error
  }
}

export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const response = await requestAuthApi('/api/auth/login', { email, password })

  const result = (await response.json().catch(() => null)) as
    | (LoginResponse & { message?: string | string[] })
    | null

  if (!response.ok) {
    const message = Array.isArray(result?.message)
      ? result.message.join(', ')
      : result?.message

    throw new Error(message || 'Đăng nhập thất bại')
  }

  if (!result?.access_token || !result.user) {
    throw new Error('Máy chủ trả về dữ liệu đăng nhập không hợp lệ')
  }

  return result
}export type RegisterInput = {
  fullName: string
  email: string
  password: string
  phone?: string
}

export async function register(input: RegisterInput): Promise<void> {
  const response = await requestAuthApi('/api/users/register', input)

  const result = (await response.json().catch(() => null)) as
    | { message?: string | string[] }
    | null

  if (!response.ok) {
    const message = Array.isArray(result?.message)
      ? result.message.join(', ')
      : result?.message

    throw new Error(message || 'Không thể tạo tài khoản')
  }
}
