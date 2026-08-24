// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useSubmit } from '@/hooks/useSubmit'

describe('useSubmit', () => {
  it('clears errors and toggles loading on success', async () => {
    let resolveAction: (() => void) | undefined
    const action = vi.fn(() => new Promise<void>((resolve) => {
      resolveAction = resolve
    }))
    const { result } = renderHook(() => useSubmit(action))

    let submission: Promise<void>
    act(() => {
      submission = result.current.handleSubmit()
    })
    expect(result.current.loading).toBe(true)
    expect(result.current.error).toBeNull()

    await act(async () => {
      resolveAction?.()
      await submission
    })
    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBeNull()
  })

  it('sets the API error message and clears loading after failure', async () => {
    const action = vi.fn().mockRejectedValue(new Error('Request failed'))
    const { result } = renderHook(() => useSubmit(action, 'Fallback'))

    await act(async () => {
      await result.current.handleSubmit()
    })

    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBe('Request failed')
  })

  it('prevents default form submission when an event is supplied', async () => {
    const action = vi.fn().mockResolvedValue(undefined)
    const { result } = renderHook(() => useSubmit(action))
    const preventDefault = vi.fn()

    await act(async () => {
      await result.current.handleSubmit({ preventDefault } as never)
    })

    expect(preventDefault).toHaveBeenCalledOnce()
    expect(action).toHaveBeenCalledOnce()
  })

  it('exposes setError and clears an existing error on resubmit', async () => {
    const action = vi.fn().mockResolvedValue(undefined)
    const { result } = renderHook(() => useSubmit(action))

    act(() => result.current.setError('Old error'))
    expect(result.current.error).toBe('Old error')
    await act(async () => {
      await result.current.handleSubmit()
    })
    expect(result.current.error).toBeNull()
  })
})
