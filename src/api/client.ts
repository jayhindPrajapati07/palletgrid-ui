// Thin wrapper around fetch: adds the auth token, parses JSON and turns every
// failure into an ApiError with a message the UI can show directly.

import type {
  Dashboard,
  LoadPalletInput,
  LocationCell,
  PalletWithTrip,
  Role,
  Shuttle,
  ShuttleActivity,
  User,
} from './types'

declare const __API_BASE_URL__: string
export const API_BASE_URL = __API_BASE_URL__

const TOKEN_KEY = 'palletgrid.token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  status: number
  /** Per-field validation messages, e.g. { quantity: "Ensure this value..." } */
  fieldErrors: Record<string, string>

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

// The auth context registers a handler so an expired/revoked token logs the user out.
let onUnauthorized: () => void = () => {}
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

function toApiError(status: number, body: unknown): ApiError {
  if (body && typeof body === 'object') {
    const data = body as Record<string, unknown>
    if (typeof data.detail === 'string') return new ApiError(status, data.detail)
    // DRF validation errors: { field: ["message", ...] }
    const fieldErrors: Record<string, string> = {}
    for (const [field, value] of Object.entries(data)) {
      fieldErrors[field] = Array.isArray(value) ? value.join(' ') : String(value)
    }
    const general = fieldErrors.non_field_errors ?? 'Please correct the highlighted fields.'
    return new ApiError(status, general, fieldErrors)
  }
  return new ApiError(status, `The server returned an unexpected error (HTTP ${status}).`)
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = tokenStore.get()
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Token ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')
  }

  if (response.status === 204) return undefined as T
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized()
    throw toApiError(response.status, data)
  }
  return data as T
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>('POST', '/api/auth/login/', { username, password }),
  logout: () => request<void>('POST', '/api/auth/logout/'),
  me: () => request<User>('GET', '/api/auth/me/'),

  locations: () => request<LocationCell[]>('GET', '/api/locations/'),
  loadPallet: (input: LoadPalletInput) => request<PalletWithTrip>('POST', '/api/pallets/load/', input),
  unloadPallet: (code: string) => request<PalletWithTrip>('POST', `/api/locations/${code}/unload/`),
  shuttle: () => request<Shuttle>('GET', '/api/shuttle/'),
  shuttleActivity: () => request<ShuttleActivity[]>('GET', '/api/shuttle/activity/'),
  chargeShuttle: () => request<Shuttle>('POST', '/api/shuttle/charge/'),
  dashboard: () => request<Dashboard>('GET', '/api/dashboard/'),

  users: () => request<User[]>('GET', '/api/users/'),
  createUser: (input: { username: string; password: string; role: Role }) =>
    request<User>('POST', '/api/users/', input),
  updateUser: (id: number, changes: { role?: Role; is_active?: boolean }) =>
    request<User>('PATCH', `/api/users/${id}/`, changes),
  setPassword: (id: number, password: string) =>
    request<void>('POST', `/api/users/${id}/set-password/`, { password }),
}
