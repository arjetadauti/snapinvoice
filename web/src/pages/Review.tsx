import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { api, ApiError, STATUS_LABEL } from '../api'
import { ErrorBox, Loading, SelectField, TextField } from '../components/ui'
import { useApi } from '../useApi'

type Fields = {
  type: string
  supplierName: string
  supplierTaxNumber: string
  invoiceNumber: string
  invoiceDate: string
  currency: string
  netAmount: string
  vatAmount: string
  totalAmount: string
}
type FieldName = keyof Fields
type Doc = {
  id: string
  status: string
  client: { id: string; name: string }
  period: { year: number; month: number; status: string }
  fields: { [K in FieldName]: string | null }
  confidence: Partial<Record<FieldName, number>>
  lowConfidenceFields: FieldName[]
  extractionNote: string | null
  partner: { name: string; partnerCode: string | null } | null
  pages: { pageNumber: number; mimeType: string }[]
  approvedAt: string | null
  approvedBy: string | null
}

const LABELS: Record<FieldName, string> = {
  type: 'Document type',
  supplierName: 'Supplier name',
  supplierTaxNumber: 'Supplier tax number',
  invoiceNumber: 'Invoice number',
  invoiceDate: 'Invoice date',
  currency: 'Currency',
  netAmount: 'Net amount',
  vatAmount: 'VAT amount',
  totalAmount: 'Total',
}
const MONEY = /^-?\d{1,12}(\.\d{1,2})?$/
const toCents = (v: string) => (MONEY.test(v) ? Math.round(Number(v) * 100) : null)

function checkFields(f: Fields): Partial<Record<FieldName, string>> {
  const e: Partial<Record<FieldName, string>> = {}
  if (f.supplierName.trim().length < 2) e.supplierName = 'Enter the supplier name.'
  if (!/^[0-9A-Za-z-]{6,20}$/.test(f.supplierTaxNumber.trim())) e.supplierTaxNumber = 'Enter the tax number: 6 to 20 digits or letters.'
  if (!f.invoiceNumber.trim()) e.invoiceNumber = 'Enter the invoice number.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.invoiceDate)) e.invoiceDate = 'Enter the invoice date.'
  else if (new Date(f.invoiceDate) > new Date()) e.invoiceDate = "The invoice date can't be in the future."
  if (!/^[A-Za-z]{3}$/.test(f.currency.trim())) e.currency = 'Use a 3-letter code, e.g. EUR or MKD.'
  for (const k of ['netAmount', 'vatAmount', 'totalAmount'] as const) {
    if (!MONEY.test(f[k].trim())) e[k] = 'Enter a number, e.g. 1234.50 (dot for decimals).'
  }
  return e
}

export function Review() {
  const { id = '' } = useParams()
  const { state, reload, setState } = useApi<{ document: Doc }>(`/api/documents/${id}`)
  const [fields, setFields] = useState<Fields | null>(null)
  const [confirmed, setConfirmed] = useState<FieldName[]>([])
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const doc = state.status === 'ok' ? state.data.document : null
  useEffect(() => {
    if (!doc) return
    const f = doc.fields
    setFields({
      type: f.type ?? 'INVOICE',
      supplierName: f.supplierName ?? '',
      supplierTaxNumber: f.supplierTaxNumber ?? '',
      invoiceNumber: f.invoiceNumber ?? '',
      invoiceDate: f.invoiceDate ?? '',
      currency: f.currency ?? '',
      netAmount: f.netAmount ?? '',
      vatAmount: f.vatAmount ?? '',
      totalAmount: f.totalAmount ?? '',
    })
    setConfirmed([])
    setErrors({})
  }, [doc])

  if (state.status === 'loading') return <Loading label="Loading document…" />
  if (state.status === 'error')
    return (
      <section>
        <p>
          <Link to="/app">← All clients</Link>
        </p>
        <ErrorBox message={state.message} onRetry={state.code === 404 ? undefined : reload} />
      </section>
    )
  if (!doc || !fields) return <Loading />

  const approved = doc.status === 'APPROVED'
  const low = new Set(doc.lowConfidenceFields)
  const net = toCents(fields.netAmount)
  const vat = toCents(fields.vatAmount)
  const total = toCents(fields.totalAmount)
  const sumOk = net !== null && vat !== null && total !== null ? Math.abs(net + vat - total) <= 2 : null

  const set = (k: FieldName) => (e: { target: { value: string } }) => {
    setFields({ ...fields, [k]: e.target.value })
    setErrors({ ...errors, [k]: undefined })
  }

  async function approve(e: FormEvent) {
    e.preventDefault()
    if (!fields) return
    const found = checkFields(fields)
    for (const k of low) if (!confirmed.includes(k) && !found[k]) found[k] = 'Check this field against the photo and tick Confirmed.'
    if (!found.totalAmount && sumOk === false) found.totalAmount = `Net + VAT = ${((net! + vat!) / 100).toFixed(2)}. Fix the amounts.`
    setErrors(found)
    setMessage(Object.keys(found).length ? 'Fix the highlighted fields before approving.' : '')
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      const res = await api.post<{ document: Doc }>(`/api/documents/${id}/approve`, { ...fields, confirmedFields: confirmed })
      setState({ status: 'ok', data: res })
      setMessage('')
    } catch (err) {
      if (err instanceof ApiError) {
        setMessage(err.message)
        setErrors(err.fields as Partial<Record<FieldName, string>>)
      } else setMessage('Could not approve the document.')
    } finally {
      setBusy(false)
    }
  }

  const field = (k: FieldName, extra: Record<string, unknown> = {}) => {
    const isLow = low.has(k) && !approved
    return (
      <div className={isLow ? 'low-confidence' : ''} key={k}>
        <TextField id={k} label={LABELS[k]} value={fields[k]} onChange={set(k)} error={errors[k]} disabled={approved} {...extra} />
        {isLow && (
          <label className="check confirm">
            <input
              type="checkbox"
              checked={confirmed.includes(k)}
              onChange={(e) => {
                setConfirmed(e.target.checked ? [...confirmed, k] : confirmed.filter((c) => c !== k))
                setErrors({ ...errors, [k]: undefined })
              }}
            />
            Confirmed: I checked this against the photo
          </label>
        )}
      </div>
    )
  }

  const page = doc.pages[0]
  const fileUrl = `/api/documents/${doc.id}/pages/1`
  return (
    <section>
      <p>
        <Link to={`/app/clients/${doc.client.id}`}>← {doc.client.name}</Link>
      </p>
      <div className="title-row">
        <h1>Check document</h1>
        <span className={`pill pill-${doc.status.toLowerCase()}`}>{STATUS_LABEL[doc.status] ?? doc.status}</span>
      </div>

      <div className="review">
        <div className="review-photo">
          {!page ? (
            <div className="state empty">No file.</div>
          ) : page.mimeType === 'application/pdf' ? (
            <object data={fileUrl} type="application/pdf" aria-label="Original document">
              <a href={fileUrl} target="_blank" rel="noreferrer">
                Open the PDF
              </a>
            </object>
          ) : (
            <a href={fileUrl} target="_blank" rel="noreferrer" title="Open full size">
              <img src={fileUrl} alt="Original invoice photo" />
            </a>
          )}
        </div>

        <form className="review-form panel" onSubmit={approve} noValidate>
          {approved ? (
            <div className="alert alert-ok" role="status">
              Approved by {doc.approvedBy} and saved in {String(doc.period.month).padStart(2, '0')}/{doc.period.year}.
              {doc.partner && (
                <>
                  {' '}
                  Supplier: {doc.partner.partnerCode ? `partner code ${doc.partner.partnerCode}` : 'New partner (no code yet)'}.
                </>
              )}
            </div>
          ) : (
            <>
              {doc.extractionNote && <div className="alert alert-info">{doc.extractionNote}</div>}
              {doc.status === 'DUPLICATE' && (
                <div className="alert alert-warn">This looks like an invoice that is already approved. Check the invoice number.</div>
              )}
              {low.size > 0 && (
                <div className="alert alert-warn">
                  SnapInvoice is not sure about {low.size} field{low.size > 1 ? 's' : ''} (orange). Check {low.size > 1 ? 'them' : 'it'} against the photo.
                </div>
              )}
            </>
          )}
          {message && <ErrorBox message={message} />}

          <SelectField
            id="type"
            label={LABELS.type}
            value={fields.type}
            onChange={set('type')}
            disabled={approved}
            options={[
              { value: 'INVOICE', label: 'Invoice' },
              { value: 'RECEIPT', label: 'Receipt / fiscal coupon' },
              { value: 'CREDIT_NOTE', label: 'Credit note' },
              { value: 'OTHER', label: 'Other' },
            ]}
          />
          {field('supplierName')}
          {field('supplierTaxNumber', { inputMode: 'numeric' })}
          <div className="row-2">
            {field('invoiceNumber')}
            {field('invoiceDate', { type: 'date' })}
          </div>
          <div className="row-2">
            {field('netAmount', { inputMode: 'decimal' })}
            {field('vatAmount', { inputMode: 'decimal' })}
          </div>
          <div className="row-2">
            {field('totalAmount', { inputMode: 'decimal' })}
            {field('currency', { maxLength: 3 })}
          </div>
          {!approved && sumOk !== null && (
            <p className={sumOk ? 'sum ok' : 'sum bad'}>
              {sumOk ? '✓ Net + VAT = total' : `✗ Net + VAT = ${((net! + vat!) / 100).toFixed(2)}, not ${fields.totalAmount}`}
            </p>
          )}
          {!approved && (
            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Approving…' : 'Approve'}
            </button>
          )}
          {approved && (
            <Link className="btn btn-primary btn-block" to={`/app/clients/${doc.client.id}`}>
              Back to {doc.client.name}
            </Link>
          )}
        </form>
      </div>
    </section>
  )
}
