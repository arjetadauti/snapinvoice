import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { api, ApiError } from '../api'
import { useAuth } from '../auth'
import { ErrorBox, SelectField, TextField } from '../components/ui'

const empty = { name: '', email: '', password: '', officeName: '', country: '', accountingProgram: '' }

export function SignUp() {
  const { user, refresh } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState(empty)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/app" replace />
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  function check() {
    const f: Record<string, string> = {}
    if (form.name.trim().length < 2) f.name = 'Enter your full name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) f.email = 'Enter a valid email address.'
    if (form.password.length < 10) f.password = 'Use at least 10 characters.'
    if (form.officeName.trim().length < 2) f.officeName = 'Enter the name of your accounting office.'
    if (!form.country) f.country = 'Choose Kosovo or North Macedonia.'
    if (!form.accountingProgram) f.accountingProgram = 'Choose your accounting program.'
    return f
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const found = check()
    setErrors(found)
    setMessage('')
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      await api.post('/api/auth/signup', form)
      await refresh()
      navigate('/app', { replace: true })
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Sign-up failed.')
      if (err instanceof ApiError) setErrors(err.fields)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-card panel">
      <h1>Create your office account</h1>
      <p className="muted">Free for 30 days, up to 200 documents. No card needed.</p>
      <form onSubmit={submit} noValidate>
        {message && <ErrorBox message={message} />}
        <TextField id="name" label="Your name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />
        <TextField id="email" label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
        <TextField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={set('password')}
          error={errors.password}
          hint="At least 10 characters."
        />
        <TextField id="officeName" label="Accounting office name" value={form.officeName} onChange={set('officeName')} error={errors.officeName} />
        <div className="row-2">
          <SelectField
            id="country"
            label="Country"
            value={form.country}
            onChange={set('country')}
            error={errors.country}
            options={[
              { value: '', label: 'Choose…' },
              { value: 'XK', label: 'Kosovo' },
              { value: 'MK', label: 'North Macedonia' },
            ]}
          />
          <SelectField
            id="accountingProgram"
            label="Accounting program"
            value={form.accountingProgram}
            onChange={set('accountingProgram')}
            error={errors.accountingProgram}
            options={[
              { value: '', label: 'Choose…' },
              { value: 'WINGK', label: 'WinGK' },
              { value: 'FINANCA5', label: 'Financa 5' },
              { value: 'ALPHA', label: 'Alpha' },
              { value: 'BILANC', label: 'Bilanc' },
              { value: 'OTHER_EXCEL', label: 'Other / Excel' },
            ]}
          />
        </div>
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className="muted">
        Already have an account? <Link to="/signin">Sign in</Link>
      </p>
    </div>
  )
}
