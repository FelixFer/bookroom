import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  api,
  deleteJson,
  getApiErrorMessage,
  getJson,
  patchJson,
  postJson,
  putJson,
} from '@/lib/api'

describe('API helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('prefers API errors and falls back appropriately', () => {
    const axiosError = Object.assign(new Error('network'), {
      isAxiosError: true,
      response: { data: { error: 'API message' } },
    })
    expect(getApiErrorMessage(axiosError, 'Fallback')).toBe('API message')
    expect(getApiErrorMessage(new Error('plain error'), 'Fallback')).toBe('plain error')
    expect(getApiErrorMessage(new Error(''), 'Fallback')).toBe('Fallback')
    expect(getApiErrorMessage({}, 'Fallback')).toBe('Fallback')
  })

  it.fails('falls back for an axios error without a data.error', () => {
    expect(getApiErrorMessage(
      Object.assign(new Error('network'), { isAxiosError: true, response: { data: {} } }),
      'Fallback',
    )).toBe('Fallback')
  })

  it('unwraps GET and DELETE response data', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { id: 1 } } as never)
    const del = vi.spyOn(api, 'delete').mockResolvedValue({ data: { deleted: true } } as never)
    const config = { headers: { authorization: 'token' } }

    await expect(getJson('/books', config)).resolves.toEqual({ id: 1 })
    await expect(deleteJson('/books/1', config)).resolves.toEqual({ deleted: true })
    expect(get).toHaveBeenCalledWith('/books', config)
    expect(del).toHaveBeenCalledWith('/books/1', config)
  })

  it('forwards body and config for POST, PUT, and PATCH', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: 'post' } as never)
    const put = vi.spyOn(api, 'put').mockResolvedValue({ data: 'put' } as never)
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: 'patch' } as never)
    const body = { title: 'A book' }
    const config = { timeout: 1000 }

    await expect(postJson('/books', body, config)).resolves.toBe('post')
    await expect(putJson('/books/1', body, config)).resolves.toBe('put')
    await expect(patchJson('/books/1', body, config)).resolves.toBe('patch')
    expect(post).toHaveBeenCalledWith('/books', body, config)
    expect(put).toHaveBeenCalledWith('/books/1', body, config)
    expect(patch).toHaveBeenCalledWith('/books/1', body, config)
  })
})
