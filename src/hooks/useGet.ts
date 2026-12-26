'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { getApiErrorMessage, getJson } from '@/lib/api'

export const useGet = <TResponse, TData = TResponse>(
  url: string | null,
  select?: (res: TResponse) => TData,
  refetchEvent?: string | string[],
) => {
  const [data, setData] = useState<TData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fetchedUrl, setFetchedUrl] = useState<string | null>(null)
  const selectRef = useRef(select)
  const controllerRef = useRef<AbortController | null>(null)
  const eventKey = Array.isArray(refetchEvent) ? refetchEvent.join(',') : (refetchEvent ?? '')

  useEffect(() => {
    selectRef.current = select
  })

  const refetch = useCallback(() => {
    if (!url) return
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setError(null)
    getJson<TResponse>(url, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return
        const pick = selectRef.current
        setData(pick ? pick(res) : (res as unknown as TData))
        setFetchedUrl(url)
      })
      .catch((err: unknown) => {
        if (axios.isCancel(err) || controller.signal.aborted) return
        setError(getApiErrorMessage(err, 'Failed to load data'))
        setFetchedUrl(url)
      })
  }, [url])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refetch()
    const events = eventKey ? eventKey.split(',') : []
    events.forEach((event) => window.addEventListener(event, refetch))

    return () => {
      controllerRef.current?.abort()
      events.forEach((event) => window.removeEventListener(event, refetch))
    }
  }, [url, eventKey, refetch])

  const loading = url !== null && fetchedUrl !== url

  return { data, loading, error, refetch }
}
