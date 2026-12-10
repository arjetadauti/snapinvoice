import { Link } from 'react-router'
import { useAuth } from '../auth'
import { Empty, ErrorBox, Loading } from '../components/ui'
import { useApi } from '../useApi'

type ClientRow = { id: string; name: string; taxNumber: string; toReview: number; processing: number; approved: number }

export function Clients() {
  const { user } = useAuth()
  const { state, reload } = useApi<{ clients: ClientRow[] }>('/api/clients')
  const isOwner = user?.role === 'OWNER'

  return (
    <section>
      <div className="title-row">
        <h1>Client businesses</h1>
        {isOwner && (
          <Link className="btn btn-primary" to="/app/clients/new">
            Add client business
          </Link>
        )}
      </div>
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <ErrorBox message={state.message} onRetry={reload} />}
      {state.status === 'ok' && state.data.clients.length === 0 && (
        <Empty title="No client businesses yet.">
          {isOwner
            ? 'Add your first client business. SnapInvoice creates a personal upload link you send to them.'
            : 'The office owner hasn’t assigned any client businesses to you yet.'}
        </Empty>
      )}
      {state.status === 'ok' && state.data.clients.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Business</th>
                <th>Tax number</th>
                <th className="num">To check</th>
                <th className="num">Being read</th>
                <th className="num">Approved</th>
              </tr>
            </thead>
            <tbody>
              {state.data.clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link to={`/app/clients/${c.id}`}>{c.name}</Link>
                  </td>
                  <td>{c.taxNumber}</td>
                  <td className="num">{c.toReview > 0 ? <span className="pill pill-warn">{c.toReview}</span> : 0}</td>
                  <td className="num">{c.processing}</td>
                  <td className="num">{c.approved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
