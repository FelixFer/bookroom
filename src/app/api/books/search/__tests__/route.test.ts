import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/prisma', () => ({ prisma: {} }))

import { GET } from '@/app/api/books/search/route'

describe('book search route', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    ['missing q', 'http://localhost/api/books/search', 400],
    ['blank q', 'http://localhost/api/books/search?q=%20', 400],
  ])('rejects %s', async (_label, url, status) => {
    const response = await GET(new Request(url))
    expect(response.status).toBe(status)
  })

  it('returns a bad gateway for an upstream failure response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))

    const response = await GET(new Request('http://localhost/api/books/search?q= Dune '))
    expect(response.status).toBe(502)
  })

  it('returns a bad gateway when fetch throws', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network')))

    const response = await GET(new Request('http://localhost/api/books/search?q=Dune'))
    expect(response.status).toBe(502)
  })

  it('maps upstream docs and defaults missing docs to an empty list', async () => {
    const fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue({ docs: [{ key: '/works/1', title: 'Dune' }] }),
    }).mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue({}),
    })
    vi.stubGlobal('fetch', fetch)

    const first = await GET(new Request('http://localhost/api/books/search?q=Dune'))
    const second = await GET(new Request('http://localhost/api/books/search?q=Dune'))
    expect(await first.json()).toEqual({ docs: [{ key: '/works/1', title: 'Dune' }] })
    expect(await second.json()).toEqual({ docs: [] })
    expect(fetch.mock.calls[0][0]).toContain('q=Dune')
  })
})
