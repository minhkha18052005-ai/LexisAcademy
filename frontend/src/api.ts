export const AUTH_SESSION_EXPIRED_EVENT = 'auth:session-expired'

export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const hasBearerToken = new Headers(init?.headers).has('Authorization')
  const response = await fetch(input, init)

  if (
    response.status === 401 &&
    hasBearerToken &&
    typeof window !== 'undefined'
  ) {
    window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT))
  }

  return response
}
