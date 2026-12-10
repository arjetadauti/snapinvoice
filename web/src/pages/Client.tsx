import { Link, useParams } from 'react-router'
import { STATUS_LABEL } from '../api'
import { Empty, ErrorBox, Loading } from '../components/ui'
import { UploadLink } from '../components/UploadLink'
import { useApi } from '../useApi'

type Doc = {
  id: string
  status: string
  supplierName: string | null
  invoiceNumber: string | null
  invoiceDate: string | null
  totalAmount: string | null
  currency: string | null
  uploadedAt: string
}
type Data = { client: { id: string; name: string; taxNumber: string }; uploadToken: string | null; documents: Doc[] }

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB')

export function Client() {
  const { id = '' } = useParams()
  const { state, reload } = useApi<Data>(`/api/clients/${id}`)

  if (state.status === 'loading') return <Loading />
  if (state.status === 'error')
    return (
      <section>
        <p>
          <Link to="/app">← All clients</Link>
        </p>
        <ErrorBox message={state.message} onRetry={state.code === 404 ? undefined : reload} />
      </section>
    )

  const { client, uploadToken, documents } = state.data
  const pending = documents.filter((d) => d.status !== 'APPROVED')
  return (
    <section>
      <p>
        <Link to="/app">← All clients</Link>
      </p>
      <div className="title-row">
        <div>
          <h1>{client.name}</h1>
          <div className="muted">Tax number {client.taxNumber}</div>
        </div>
        <button type="button" className="btn btn-small" onClick={reload}>
          Refresh
        </button>
      </div>
      {uploadToken && <UploadLink token={uploadToken} />}

      {documents.length === 0 ? (
        <Empty title="No documents yet.">When the business uploads invoices through their link, they appear here.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Supplier</th>
                <th>Invoice no.</th>
                <th>Date</th>
                <th className="num">Total</th>
                <th>Uploaded</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {documents.map((d) => (
                <tr key={d.id}>
                  <td>
                    <span className={`pill pill-${d.status.toLowerCase()}`}>{STATUS_LABEL[d.status] ?? d.status}</span>
                  </td>
                  <td>{d.supplierName ?? <span className="muted">Not read yet</span>}</td>
                  <td>{d.invoiceNumber ?? '–'}</td>
                  <td>{d.invoiceDate ? fmtDate(d.invoiceDate) : '–'}</td>
                  <td className="num">{d.totalAmount ? `${Number(d.totalAmount).toFixed(2)} ${d.currency ?? ''}` : '–'}</td>
                  <td>{fmtDate(d.uploadedAt)}</td>
                  <td>
                    {d.status !== 'PROCESSING' && (
                      <Link className="btn btn-small" to={`/app/documents/${d.id}`}>
                        {d.status === 'APPROVED' ? 'View' : 'Check'}
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {documents.length > 0 && pending.length === 0 && <p className="muted">Everything is checked.</p>}
    </section>
  )
}
