const TOKEN_KEY = 'panel_token'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** Chamada à API. Envia o token e converte erros em ApiError com mensagem legível. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body) headers.set('Content-Type', 'application/json')

  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(`/api/v1${path}`, { ...init, headers })

  if (response.status === 401) {
    setToken(null)
    throw new ApiError('Sessão expirada. Entre novamente.', 401)
  }

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const message =
      body?.errors?.[0]?.message ?? body?.message ?? `Erro ${response.status} na requisição.`
    throw new ApiError(message, response.status)
  }
  return body as T
}
