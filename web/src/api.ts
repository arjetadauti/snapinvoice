// Small wrapper around fetch: sends JSON, includes the sign-in cookie,
// and turns API errors into ApiError with the server's message.

export type Role = 'OWNER' | 'ACCOUNTANT'
export type User = { id: string; officeId: string; role: Role; name: string; email: string }

export class ApiError extends Error {
  status: number
  code: string
  fields: Record<string, string>
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields ?? {}
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    const isForm = body instanceof FormData
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body === undefined || isForm ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Could not reach SnapInvoice. Check your connection and that the server is running.')
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const e = data?.error
    throw new ApiError(res.status, e?.code ?? 'ERROR', e?.message ?? `Request failed (${res.status}).`, e?.fields)
  }
  return data as T
}

export const api = {
  get: <T>(url: string) => request<T>('GET', url),
  post: <T>(url: string, body: unknown = {}) => request<T>('POST', url, body),
}

export const ROLE_LABEL: Record<Role, string> = { OWNER: 'Office owner', ACCOUNTANT: 'Accountant' }

export const STATUS_LABEL: Record<string, string> = {
  PROCESSING: 'Being read',
  NEEDS_REVIEW: 'To check',
  WAITING_FOR_CLIENT: 'Question to client',
  APPROVED: 'Approved',
  DUPLICATE: 'Possible duplicate',
  FAILED: 'To check',
}
