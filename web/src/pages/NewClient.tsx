import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, ApiError } from '../api'
import { ErrorBox, TextField } from '../components/ui'
import { UploadLink } from '../components/UploadLink'

type Created = { client: { id: string; name: string }; uploadToken: string }

export function NewClient() {
  const [form, setForm] = useState({ name: '', taxNumber: '', vatRegistered: false, contactEmail: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState<Created | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const f: Record<string, string> = {}
    if (form.name.trim().length < 2) f.name = 'Enter the business name.'
    if (!/^[0-9A-Za-z-]{6,20}$/.test(form.taxNumber.trim())) f.taxNumber = 'Enter the tax number (NUI or EDB): 6 to 20 digits or letters.'
    if (form.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail)) f.contactEmail = 'Enter a valid email address.'
    setErrors(f)
    setMessage('')
    if (Object.keys(f).length) return
    setBusy(true)
    try {
      setCreated(await api.post<Created>('/api/clients', form))
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Could not add the business.')
      if (err instanceof ApiError) setErrors(err.fields)
    } finally {
      setBusy(false)
    }
  }

  if (created) {
    return (
      <section className="panel narrow">
        <h1>{created.client.name} is added</h1>
        <p>Send this link to the business. They open it on their phone and photograph their invoices. No account or password needed.</p>
        <UploadLink token={created.uploadToken} />
        <div className="actions">
          <Link className="btn btn-primary" to={`/app/clients/${created.client.id}`}>
            Open {created.client.name}
          </Link>
          <Link className="btn" to="/app">
            Back to all clients
          </Link>
        </div>
      </section>
    )
  }

  return (
    <section className="panel narrow">
      <p>
        <Link to="/app">← All clients</Link>
      </p>
      <h1>Add a client business</h1>
      <form onSubmit={submit} noValidate>
        {message && <ErrorBox message={message} />}
        <TextField id="name" label="Business name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} />
        <TextField
          id="taxNumber"
          label="Tax number (NUI / EDB)"
          inputMode="numeric"
          value={form.taxNumber}
          onChange={(e) => setForm({ ...form, taxNumber: e.target.value })}
          error={errors.taxNumber}
        />
        <TextField
          id="contactEmail"
          label="Contact email (optional)"
          type="email"
          value={form.contactEmail}
          onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
          error={errors.contactEmail}
        />
        <label className="check">
          <input type="checkbox" checked={form.vatRegistered} onChange={(e) => setForm({ ...form, vatRegistered: e.target.checked })} />
          The business is registered for VAT
        </label>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Adding…' : 'Add business and create upload link'}
        </button>
      </form>
    </section>
  )
}
