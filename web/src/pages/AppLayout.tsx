import { Link, Outlet, useNavigate } from 'react-router'
import { ROLE_LABEL } from '../api'
import { useAuth } from '../auth'
import { Logo } from '../Logo'

export function AppLayout() {
  const { user, office, signOut } = useAuth()
  const navigate = useNavigate()
  return (
    <div className="page">
      <header className="header">
        <Link to="/app" className="logo-link" aria-label="SnapInvoice home">
          <Logo />
        </Link>
        {user && (
          <div className="userbar">
            <span>
              <strong>{user.name}</strong> · {ROLE_LABEL[user.role]}
              {office && <span className="muted"> · {office.name}</span>}
            </span>
            <button
              type="button"
              className="btn btn-small"
              onClick={async () => {
                await signOut()
                navigate('/signin', { replace: true })
              }}
              aria-label="Sign out"
            >
              Sign out
            </button>
          </div>
        )}
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  )
}

export function PublicLayout() {
  return (
    <div className="page">
      <header className="header">
        <Link to="/" className="logo-link" aria-label="SnapInvoice home">
          <Logo />
        </Link>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  )
}
