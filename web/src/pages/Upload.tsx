import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { api, ApiError } from '../api'
import { Empty, ErrorBox, Loading } from '../components/ui'
import { useApi } from '../useApi'

// Flow 1, step 2: the page the client business opens from its personal link.
// No account: the secret link is the access. It never shows extracted numbers.

type Data = {
  business: { name: string }
  office: { name: string }
  uploads: { id: string; uploadedAt: string; status: string }[]
}

const MAX_FILES = 10
const MAX_BYTES = 10 * 1024 * 1024
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

export function Upload() {
  const { token = '' } = useParams()
  const { state, reload } = useApi<Data>(`/api/upload/${token}`)
  const [files, setFiles] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const urls = files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : ''))
    setPreviews(urls)
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u))
  }, [files])

  function add(list: FileList | null) {
    if (!list) return
    setDone('')
    const incoming = Array.from(list)
    const bad = incoming.find((f) => !ACCEPTED.includes(f.type))
    if (bad) return setError(`"${bad.name}" is not a photo (JPG, PNG, WEBP) or a PDF.`)
    const big = incoming.find((f) => f.size > MAX_BYTES)
    if (big) return setError(`"${big.name}" is larger than 10 MB.`)
    if (files.length + incoming.length > MAX_FILES) return setError(`You can send at most ${MAX_FILES} documents at once.`)
    setError('')
    setFiles([...files, ...incoming])
  }

  async function send(e: FormEvent) {
    e.preventDefault()
    if (files.length === 0) return setError('Take a photo or choose a file first.')
    setBusy(true)
    setError('')
    try {
      const body = new FormData()
      files.forEach((f) => body.append('files', f))
      const res = await api.post<{ message: string }>(`/api/upload/${token}`, body)
      setDone(res.message)
      setFiles([])
      void reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sending failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (state.status === 'loading') return <Loading />
  if (state.status === 'error')
    return (
      <section className="panel narrow">
        <h1>Upload invoices</h1>
        <ErrorBox message={state.message} onRetry={state.code === 404 ? undefined : reload} />
      </section>
    )

  const { business, office, uploads } = state.data
  return (
    <section className="narrow">
      <div className="panel">
        <h1>{business.name}</h1>
        <p className="muted">Send your invoices and receipts to {office.name}. Photograph each document flat, in good light.</p>

        <form onSubmit={send}>
          <div className="pick-row">
            <label className="btn btn-primary">
              Take photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={(e) => {
                  add(e.target.files)
                  e.target.value = ''
                }}
              />
            </label>
            <label className="btn">
              Choose files
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                multiple
                hidden
                onChange={(e) => {
                  add(e.target.files)
                  e.target.value = ''
                }}
              />
            </label>
          </div>

          {files.length > 0 && (
            <ul className="thumbs">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`}>
                  {previews[i] ? <img src={previews[i]} alt={f.name} /> : <div className="pdf">PDF</div>}
                  <span title={f.name}>{f.name}</span>
                  <button type="button" className="btn btn-small" onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          {error && <ErrorBox message={error} />}
          {done && (
            <div className="alert alert-ok" role="status">
              {done}
            </div>
          )}
          <button className="btn btn-primary btn-block" disabled={busy || files.length === 0}>
            {busy ? 'Sending…' : files.length > 0 ? `Send ${files.length} document${files.length > 1 ? 's' : ''}` : 'Send'}
          </button>
        </form>
      </div>

      <h2>What you sent</h2>
      {uploads.length === 0 ? (
        <Empty title="Nothing sent yet." />
      ) : (
        <ul className="sent-list">
          {uploads.map((u) => (
            <li key={u.id}>
              <span>{new Date(u.uploadedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span>
              <span className="muted">{u.status}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
