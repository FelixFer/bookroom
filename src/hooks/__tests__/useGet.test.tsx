// @vitest-environment jsdom

import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getJson } = vi.hoisted(() => ({ getJson: vi.fn() }))
vi.mock('@/lib/api', () => ({ getJson }))

import { useGet } from '@/hooks/useGet'

describe('useGet', () => {
  beforeEach(() => {
    getJson.mockReset()
  })

  it('fetches data, applies select, and tracks loading', async () => {
    let resolveFetch: ((value: { items: string[] }) => void) | undefined
    getJson.mockImplementation(() => new Promise((resolve) => {
      resolveFetch = resolve
    }))
    const { result } = renderHook(() => useGet(
      '/books',
      (response: { items: string[] }) => response.items.length,
    ))

    expect(result.current.loading).toBe(true)
    expect(result.current.data).toBeNull()
    await act(async () => {
      resolveFetch?.({ items: ['one', 'two'] })
    })
    await waitFor(() => expect(result.current.data).toBe(2))
    expect(result.current.loading).toBe(false)
    expect(getJson).toHaveBeenCalledWith('/books')
  })

  it('does not fetch for a null URL', () => {
    const { result } = renderHook(() => useGet(null))

    expect(result.current.loading).toBe(false)
    expect(result.current.data).toBeNull()
    expect(getJson).not.toHaveBeenCalled()
  })

  it.each([
    ['book-updated', 'book-updated'],
    [['book-updated', 'note-updated'], 'note-updated'],
  ])('refetches on configured event %s and removes listeners', async (events, triggered) => {
    getJson.mockResolvedValue({ value: 1 })
    const addListener = vi.spyOn(window, 'addEventListener')
    const removeListener = vi.spyOn(window, 'removeEventListener')
    const { unmount } = renderHook(() => useGet('/books', undefined, events))
    await waitFor(() => expect(getJson).toHaveBeenCalledTimes(1))

    await act(async () => {
      window.dispatchEvent(new Event(triggered))
    })
    await waitFor(() => expect(getJson).toHaveBeenCalledTimes(2))
    expect(addListener).toHaveBeenCalledWith(triggered, expect.any(Function))

    unmount()
    expect(removeListener).toHaveBeenCalledWith(triggered, expect.any(Function))
    addListener.mockRestore()
    removeListener.mockRestore()
  })

  it('swallows fetch failures, logs them, and clears loading', async () => {
    const failure = new Error('fetch failed')
    getJson.mockRejectedValue(failure)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useGet('/books'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(error).toHaveBeenCalledWith(failure)
    error.mockRestore()
  })
})
