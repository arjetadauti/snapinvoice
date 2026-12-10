import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { api, ApiError, type Role, type User } from './api'
import { Loading } from './components/ui'

type Office = { name: string; country: string; accountingProgram: string }
type AuthState = {
  user: User | null
  office: Office | null
  loading: boolean
  /** true right after the user clicked Sign out: don't remember the page they were on */
  signedOut: boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [office, setOffice] = useState<Office | null>(null)
  const [loading, setLoading] = useState(true)
  const [signedOut, setSignedOut] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const me = await api.get<{ user: User; office: Office }>('/api/auth/me')
      setUser(me.user)
      setOffice(me.office)
      setSignedOut(false)
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) console.error(e)
      setUser(null)
      setOffice(null)
    } finally {
      setLoading(false)
    }
  }, [])

  const signOut = useCallback(async () => {
    await api.post('/api/auth/signout').catch(() => undefined)
    setSignedOut(true)
    setUser(null)
    setOffice(null)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return <AuthContext.Provider value={{ user, office, loading, signedOut, refresh, signOut }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

/** Signed-out visitors are sent to the sign-in page; pages a role can't open are not shown. */
export function RequireAuth({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading, signedOut } = useAuth()
  const location = useLocation()
  if (loading) return <Loading />
  if (!user) {
    const next = signedOut ? '' : `?next=${encodeURIComponent(location.pathname)}`
    return <Navigate to={`/signin${next}`} replace />
  }
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="panel">
        <h1>Not available for your role</h1>
        <p>This page is only for: {roles.map((r) => (r === 'OWNER' ? 'office owners' : 'accountants')).join(', ')}.</p>
      </div>
    )
  }
  return <>{children}</>
}
