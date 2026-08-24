import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prisma } = vi.hoisted(() => ({
  prisma: {
    userBook: {
      findUnique: vi.fn(),
    },
  },
}))

vi.mock('@/lib/prisma', () => ({ prisma }))
vi.mock('next-auth/next', () => ({ getServerSession: vi.fn() }))

import { getServerSession } from 'next-auth/next'
import {
  err,
  findOwnedUserBook,
  ok,
  parseBody,
  requireAuth,
  toUserBookItem,
} from '@/lib/server-utils'

describe('server utilities', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('creates successful and error JSON responses', async () => {
    const success = ok({ value: 1 })
    const failure = err('Nope')
    const custom = err('Nope', 422)

    expect(success.status).toBe(200)
    expect(await success.json()).toEqual({ value: 1 })
    expect(failure.status).toBe(400)
    expect(await failure.json()).toEqual({ error: 'Nope' })
    expect(custom.status).toBe(422)
  })

  it('parses JSON objects and rejects invalid payloads', async () => {
    const valid = await parseBody<{ name: string }>(
      new Request('http://localhost', {
        method: 'POST',
        body: JSON.stringify({ name: 'Alice' }),
      }),
    )
    expect(valid.body).toEqual({ name: 'Alice' })
    expect(valid.response).toBeNull()

    for (const value of ['not json', null, 'str', 42]) {
      const request = value === 'not json'
        ? new Request('http://localhost', { method: 'POST', body: value })
        : new Request('http://localhost', {
            method: 'POST',
            body: JSON.stringify(value),
          })
      const result = await parseBody(request)
      expect(result.body).toBeNull()
      expect(result.response?.status).toBe(400)
      expect(await result.response?.json()).toEqual({ error: 'Invalid payload' })
    }

    const arrayResult = await parseBody(new Request('http://localhost', {
      method: 'POST',
      body: JSON.stringify(['an', 'array']),
    }))
    expect(arrayResult.body).toEqual(['an', 'array'])
    expect(arrayResult.response).toBeNull()
  })

  it('returns the authenticated user id or null', async () => {
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: 'user-1' } } as never)
    await expect(requireAuth()).resolves.toBe('user-1')

    for (const session of [null, {}, { user: {} }]) {
      vi.mocked(getServerSession).mockResolvedValue(session as never)
      await expect(requireAuth()).resolves.toBeNull()
    }
  })

  it('finds owned books and returns not-found or forbidden responses', async () => {
    prisma.userBook.findUnique.mockResolvedValueOnce(null)
    const missing = await findOwnedUserBook('book-1', 'user-1')
    expect(missing.userBook).toBeNull()
    expect(missing.response?.status).toBe(404)

    prisma.userBook.findUnique.mockResolvedValueOnce({ id: 'book-1', userId: 'other' })
    const forbidden = await findOwnedUserBook('book-1', 'user-1')
    expect(forbidden.userBook).toBeNull()
    expect(forbidden.response?.status).toBe(403)

    const owned = { id: 'book-1', userId: 'user-1' }
    prisma.userBook.findUnique.mockResolvedValueOnce(owned)
    await expect(findOwnedUserBook('book-1', 'user-1')).resolves.toEqual({
      userBook: owned,
      response: null,
    })
  })

  it('flattens a user book and serializes its update date', () => {
    const book = {
      id: 'user-book-1',
      status: 'READING',
      bookmarkSlot: 2,
      rating: 4,
      notes: 'Notes',
      favorite: true,
      updatedAt: new Date('2026-08-24T12:34:56.000Z'),
      book: { id: 'book-1', title: 'Title', author: 'Author', coverUrl: null },
    }
    expect(toUserBookItem(book)).toEqual({
      id: 'user-book-1',
      bookId: 'book-1',
      title: 'Title',
      author: 'Author',
      coverUrl: null,
      status: 'READING',
      bookmarkSlot: 2,
      rating: 4,
      notes: 'Notes',
      favorite: true,
      updatedAt: '2026-08-24T12:34:56.000Z',
    })
    expect(toUserBookItem({ ...book, updatedAt: 'already-iso' } as never).updatedAt).toBe('already-iso')
  })
})
