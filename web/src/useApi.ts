import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from './api'
import type { Async } from './components/ui'

/** GET a URL and track loading, error and data. `reload` fetches again. */
export function useApi<T>(url: string) {
  const [state, setState] = useState<Async<T>>({ status: 'loading' })
  const load = useCallback(async () => {
    setState({ status: 'loading' })
    try {
      setState({ status: 'ok', data: await api.get<T>(url) })
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, 'ERROR', 'Something went wrong.')
      setState({ status: 'error', message: err.message, code: err.status })
    }
  }, [url])
  useEffect(() => {
    void load()
  }, [load])
  return { state, reload: load, setState }
}
