import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { api, setUnauthorizedHandler, tokenStore } from '../api/client'
import type { Role, User } from '../api/types'

interface AuthState {
  /** null while logged out; undefined while a stored token is being checked */
  user: User | null | undefined
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null | undefined>(tokenStore.get() ? undefined : null)

  const clearSession = useCallback(() => {
    tokenStore.clear()
    queryClient.clear() // never show one user's cached data to the next user
    setUser(null)
  }, [queryClient])

  useEffect(() => {
    // Any 401 on an authenticated call (revoked token, access removed) ends the session.
    setUnauthorizedHandler(clearSession)
    if (tokenStore.get()) {
      api.me().then(setUser).catch(clearSession)
    }
  }, [clearSession])

  const value = useMemo<AuthState>(
    () => ({
      user,
      login: async (username, password) => {
        const result = await api.login(username, password)
        tokenStore.set(result.token)
        setUser(result.user)
      },
      logout: async () => {
        await api.logout().catch(() => {}) // log out locally even if the call fails
        clearSession()
      },
    }),
    [user, clearSession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}

// What each role may do. The API enforces the same rules; this only decides
// what the UI offers.
export const can = {
  operateStock: (role: Role) => role === 'technician' || role === 'admin',
  viewDashboard: (role: Role) => role === 'auditor' || role === 'admin',
  manageUsers: (role: Role) => role === 'admin',
}
