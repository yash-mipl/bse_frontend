import { env } from '@/config/env'
import type { ApiError } from '@/types'

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown
  /** Fired immediately after the HTTP response arrives, before JSON body parsing. */
  onResponseReceived?: (receivedAtMs: number) => void
}

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, onResponseReceived, ...rest } = options

  const response = await fetch(`${env.apiBaseUrl}${endpoint}`, {
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    ...rest,
  })

  // Capture as soon as the response is received, before any body/JSON processing.
  onResponseReceived?.(Date.now())

  if (!response.ok) {
    const error: ApiError = {
      message: `Request failed: ${response.statusText}`,
      status: response.status,
    }

    try {
      const payload = (await response.json()) as { message?: string; error?: string }
      if (payload.message) error.message = payload.message
      else if (payload.error) error.message = payload.error
    } catch {
      // Response body is not JSON — keep default message
    }

    throw error
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}

export const api = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'GET' }),

  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'POST', body }),

  put: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'PUT', body }),

  patch: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'PATCH', body }),

  delete: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'DELETE' }),
}
